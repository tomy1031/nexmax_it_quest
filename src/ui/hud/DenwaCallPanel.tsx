import { useCallback, useEffect, useRef, useState } from "react";
import type { DengonCall } from "@/content/schema";
import { liveAvailable, openLive, type LiveConn, type LiveEvent } from "@/lib/ai/live";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { hasSpeechTranscript, requestsReplay } from "@/lib/talk-feedback";
import {
  CALL_REPLAYS_BEFORE_TEXT,
  judgeCallTurn,
  useCallNotes,
  type CallJudge,
} from "@/lib/denwa-call";
import { speakJa, speechAudible, stopSpeak } from "@/lib/speak";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

/** live: Gemini Live の 声 / speech: ブラウザの 声 / text: 声が 出ない（字で 読む） */
type Mode = "live" | "speech" | "text";
/** ring: 鳴って いる / connecting: つないで いる / caller: 相手が 話して いる / you: 学生の 番 / talking: マイクが 開いて いる / judging: 聞きとり中 / end: 切れた */
type Phase = "ring" | "connecting" | "caller" | "you" | "talking" | "judging" | "end";

interface LogLine {
  who: "caller" | "me";
  text: string;
  /** 相手の 文なら、何番目の 番の 文か（字を 見せるか どうかを 番ごとに 決める）。 */
  turn: number;
}

/**
 * 電話の 上級（台本の panel "dengon"、mode「call:id」。docs/design/09_チケットと朝礼.md §11-7）。
 * 相手（Aoba 青山店の 店長）が 伝言を 声で 言う。キーが あれば Gemini Live（src/lib/ai/live.ts。e2e は にせの 相手）、
 * 無ければ ブラウザの 声（src/lib/speak.ts）。相手の 文は はじめ 字を かくす（聞く 練習）。
 * 「もう 一度 聞く」を 2回 押すと「字を 見る」が 出る（見たら ヒントの 段として 記録）。
 * 学生は 言う（Live の とき）か 書いて 答える。選択式に しない（必ず守るルール3）。決まりは src/lib/denwa-call.ts。
 * 右の メモ帳に 書いた ことは、次の 伝言メモの 画面の 左に 出る（アプリが 書いた 答えは 出さない）。
 */
export function DenwaCallPanel({ call, onDone }: { call: DengonCall; onDone: () => void }) {
  const nickname = useGame((s) => s.profile.nickname || s.profile.name) || t("ticket.you");
  const notes = useCallNotes((s) => s.text);

  const [mode, setMode] = useState<Mode>("text");
  const [phase, setPhase] = useState<Phase>("ring");
  const [turn, setTurn] = useState(0);
  const [log, setLog] = useState<LogLine[]>([]);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [replays, setReplays] = useState<Record<number, number>>({});
  const [draft, setDraft] = useState("");
  const [heard, setHeard] = useState("");
  const [result, setResult] = useState<CallJudge | null>(null);
  const [note, setNote] = useState<"liveFail" | "noVoice" | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [notHeard, setNotHeard] = useState(false);

  const conn = useRef<LiveConn | null>(null);
  const modeRef = useRef<Mode>("text");
  const phaseRef = useRef<Phase>("ring");
  const turnRef = useRef(0);
  const heardRef = useRef("");
  const judgeTimer = useRef<number | null>(null);
  const logBox = useRef<HTMLOListElement>(null);

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const setModeBoth = (m: Mode) => {
    modeRef.current = m;
    setMode(m);
  };

  // ステージに 入る たびに、前の 電話の メモを 消す
  useEffect(() => {
    useCallNotes.setState({ text: "" });
  }, []);
  useEffect(
    () => () => {
      conn.current?.close();
      conn.current = null;
      stopSpeak();
      if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
    },
    [],
  );
  useEffect(() => {
    const el = logBox.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length, revealed]);

  /** 相手が 言い おわった。学生の 番か、電話が 切れるか。 */
  const afterCaller = useCallback(
    (i: number) => {
      if (call.turns[i]?.you) setPhaseBoth("you");
      else {
        setPhaseBoth("end");
        conn.current?.close();
        conn.current = null;
        playSfx("pi");
      }
    },
    [call],
  );

  /** i 番目の 番の 相手の 文を 言う（はじめて でも、もう 一度 でも 同じ）。 */
  const speakTurn = useCallback(
    (i: number) => {
      const lines = call.turns[i]?.lines ?? [];
      if (lines.length === 0) {
        afterCaller(i);
        return;
      }
      setPhaseBoth("caller");
      const m = modeRef.current;
      if (m === "live" && conn.current) {
        conn.current.prompt(
          `Now say exactly these sentences to the new employee, slowly and clearly, then stop and wait: 「${lines.join(" ")}」`,
        );
      } else if (m === "speech") {
        setSpeaking(true);
        speakJa(lines.join(" "), {
          onEnd: () => {
            setSpeaking(false);
            if (phaseRef.current === "caller" && turnRef.current === i) afterCaller(i);
          },
        });
      } else {
        afterCaller(i);
      }
    },
    [call, afterCaller],
  );

  /** i 番目の 番へ（相手の 文を 記録に 足して、言って もらう）。 */
  const goTurn = useCallback(
    (i: number) => {
      turnRef.current = i;
      setTurn(i);
      setResult(null);
      setDraft("");
      setHeard("");
      heardRef.current = "";
      const lines = call.turns[i]?.lines ?? [];
      setLog((l) => [...l, ...lines.map((text) => ({ who: "caller" as const, text, turn: i }))]);
      speakTurn(i);
    },
    [call, speakTurn],
  );

  /** 学生の 答え（言った・書いた 文）を 見る。 */
  const answer = useCallback(
    (text: string, kind: "speak" | "write") => {
      if (phaseRef.current !== (kind === "speak" ? "judging" : "you")) return;
      if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
      const you = call.turns[turnRef.current]?.you;
      if (!you) return;
      const missed = kind === "speak" && !hasSpeechTranscript(text);
      setNotHeard(missed);
      if (missed) {
        setResult(null);
        setPhaseBoth("you");
        return;
      }
      // 聞き返しは失敗にしない。同じ会話を再生し、相手の言葉があるときだけ数える。
      const i = turnRef.current;
      if (call.turns[i]?.lines.length && requestsReplay(text)) {
        setResult(null);
        if (kind === "write") setDraft("");
        setReplays((r) => ({ ...r, [i]: (r[i] ?? 0) + 1 }));
        speakTurn(i);
        return;
      }
      const r = judgeCallTurn(text, you);
      setResult(r);
      // 先生の 画面へ: 1回 答えるごとに 1行（する ことの 名前 = label、言った・書いた 文 = answer）
      logAnswer({
        kind,
        itemId: `denwa:${call.id}:${turnRef.current}`,
        label: you.task,
        answer: text.trim(),
        result: r.ok ? "ok" : "ng",
      });
      if (!r.ok) {
        playSfx("ng");
        setPhaseBoth("you");
        return;
      }
      playSfx("ok");
      setLog((l) => [...l, { who: "me", text: text.trim(), turn: turnRef.current }]);
      const next = turnRef.current + 1;
      setPhaseBoth("caller");
      window.setTimeout(() => goTurn(next), 700);
    },
    [call, goTurn, speakTurn],
  );

  /** Live が 切れた・つながらない → ブラウザの 声（無ければ 字）で 続ける。 */
  const fallBack = useCallback(() => {
    if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
    setSpeaking(false);
    conn.current?.close();
    conn.current = null;
    setNote("liveFail");
    setModeBoth(speechAudible() ? "speech" : "text");
    if (phaseRef.current === "caller") speakTurn(turnRef.current);
    else if (phaseRef.current === "talking" || phaseRef.current === "judging") setPhaseBoth("you");
  }, [speakTurn]);

  const onEvent = useCallback(
    (e: LiveEvent) => {
      switch (e.type) {
        case "heard":
          heardRef.current += e.text;
          setHeard(heardRef.current);
          return;
        case "speaking":
          setSpeaking(e.on);
          return;
        case "turn":
          if (phaseRef.current === "caller") afterCaller(turnRef.current);
          else if (phaseRef.current === "judging") {
            // 聞きとった 文字が 返事より あとに 届く ことが あるので、少し 待ってから 見る
            if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
            judgeTimer.current = window.setTimeout(() => answer(heardRef.current, "speak"), 500);
          }
          return;
        case "closed":
          conn.current = null;
          if (phaseRef.current !== "end") fallBack();
          return;
        default:
          return;
      }
    },
    [afterCaller, answer, fallBack],
  );

  /** 受話器を 取る（キーが あれば Gemini Live に つなぐ。ボタンを 押した ときに つなぐので、音が 鳴らせる）。 */
  const pickUp = async () => {
    playSfx("ok");
    const audible = speechAudible();
    if (liveAvailable(useSettings.getState().geminiKey)) {
      setPhaseBoth("connecting");
      try {
        conn.current = await openLive({
          apiKey: useSettings.getState().geminiKey,
          system: call.persona,
          voice: call.voice,
          onEvent,
        });
        setModeBoth("live");
      } catch {
        setNote("liveFail");
        setModeBoth(audible ? "speech" : "text");
      }
    } else {
      setModeBoth(audible ? "speech" : "text");
      if (!audible) setNote("noVoice");
    }
    goTurn(0);
  };

  const replay = () => {
    if (phaseRef.current !== "you") return;
    setReplays((r) => ({ ...r, [turn]: (r[turn] ?? 0) + 1 }));
    setResult(null);
    speakTurn(turn);
  };

  const showText = () => {
    const next = new Set(revealed).add(turn);
    setRevealed(next);
    // 字を 見た 回数を ヒントの 段に する（先生の 画面の 💡。段は 上がるだけ）
    usePlay.setState((s) => ({ hintLevel: Math.max(s.hintLevel, Math.min(next.size, 3)) }));
  };

  const micStart = () => {
    if (phaseRef.current !== "you" || !conn.current) return;
    heardRef.current = "";
    setHeard("");
    setResult(null);
    setNotHeard(false);
    conn.current.talkStart();
    setPhaseBoth("talking");
  };
  const micEnd = () => {
    if (phaseRef.current !== "talking" || !conn.current) return;
    conn.current.talkEnd();
    setPhaseBoth("judging");
    // 返事が 来ない ときも 止まらない ように
    if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
    judgeTimer.current = window.setTimeout(() => answer(heardRef.current, "speak"), 9000);
  };

  const you = call.turns[turn]?.you;
  const hasLines = (call.turns[turn]?.lines.length ?? 0) > 0;
  const count = replays[turn] ?? 0;
  const canShow =
    mode !== "text" && hasLines && count >= CALL_REPLAYS_BEFORE_TEXT && !revealed.has(turn);
  const shown = (i: number) => mode === "text" || revealed.has(i);
  const live = mode === "live";
  const yourTurn = phase === "you" || phase === "talking" || phase === "judging";

  return (
    <div
      className="pop flex h-[min(96vh,var(--panel-h),700px)] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#c9d6e3] bg-white text-[#1f2328] shadow-2xl"
      data-testid="call"
      data-phase={phase}
      data-mode={mode}
      data-turn={turn}
    >
      <header className="flex items-center gap-3 bg-[#1d3557] px-4 py-2 text-white">
        <span aria-hidden className="text-2xl">
          📞
        </span>
        <span className="text-lg font-extrabold">
          <RubyText text={t("denwaAdv.title")} />
        </span>
        <span className="font-mono text-lg font-bold" data-testid="call-number">
          {call.callerNo}
        </span>
        <span className="rounded-full bg-white/15 px-3 py-0.5 text-sm font-extrabold">
          <RubyText
            text={
              phase === "ring"
                ? t("denwaAdv.ringing")
                : phase === "connecting"
                  ? t("denwaAdv.connecting")
                  : phase === "end"
                    ? t("denwaAdv.ended")
                    : t("denwaAdv.talking")
            }
          />
        </span>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* 左: 電話の やりとり（相手の 文は はじめ 字を かくす） */}
        <section className="flex min-h-0 flex-col border-r border-[#d0d7de] bg-[#f6f8fa]">
          {phase === "ring" || phase === "connecting" ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
              <span aria-hidden className={`text-7xl ${phase === "ring" ? "animate-bounce" : ""}`}>
                ☎️
              </span>
              <p className="font-mono text-2xl font-extrabold">{call.callerNo}</p>
              <button
                type="button"
                className="btn btn-primary min-h-14 px-8 text-xl"
                disabled={phase !== "ring"}
                onClick={() => void pickUp()}
                data-testid="call-pickup"
              >
                <span aria-hidden>📞</span> <RubyText text={t("denwaAdv.pickup")} />
              </button>
            </div>
          ) : (
            <ol
              ref={logBox}
              className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-3"
              data-testid="call-log"
            >
              {log.map((l, i) =>
                l.who === "caller" ? (
                  <li key={i} className="flex items-start gap-2">
                    <span className="shrink-0 rounded-full bg-[#2f5d50] px-2 py-0.5 text-xs font-extrabold text-white">
                      <RubyText text={call.caller} />
                    </span>
                    {shown(l.turn) ? (
                      <span
                        className="rounded-2xl rounded-tl-sm bg-[#e6f2ec] px-3 py-0.5 text-lg leading-[2] font-bold"
                        data-testid="call-line"
                      >
                        <GlossText text={l.text} />
                      </span>
                    ) : (
                      <span
                        className="flex items-center gap-1 rounded-2xl rounded-tl-sm bg-[#dfe7e3] px-3 py-1.5 text-lg font-bold text-[#2f5d50]"
                        data-testid="call-line-hidden"
                        aria-label={t("denwaAdv.hidden")}
                      >
                        <span aria-hidden>🔊</span>
                        <span aria-hidden className="tracking-[0.3em]">
                          {"•".repeat(Math.min(12, Math.max(4, Math.round(l.text.length / 2))))}
                        </span>
                      </span>
                    )}
                  </li>
                ) : (
                  <li key={i} className="flex items-start justify-end gap-2">
                    <span
                      className="rounded-2xl rounded-tr-sm bg-[#fff1c9] px-3 py-0.5 text-lg leading-[2] font-bold"
                      data-testid="call-me"
                    >
                      {l.text}
                    </span>
                    <span className="shrink-0 rounded-full bg-[#c05a2b] px-2 py-0.5 text-xs font-extrabold text-white">
                      <RubyText text={nickname} />
                    </span>
                  </li>
                ),
              )}
              {(phase === "caller" || speaking) && (
                <li className="text-sm font-extrabold text-[#2f5d50]" data-testid="call-speaking">
                  🔊 <RubyText text={t("denwaAdv.listening")} />
                </li>
              )}
            </ol>
          )}
          {note && (
            <p
              className="border-t border-[#d0d7de] bg-[#fff4e5] px-3 py-1 text-sm font-extrabold"
              data-testid="call-note"
            >
              <RubyText text={t(note === "liveFail" ? "denwaAdv.liveFail" : "denwaAdv.noVoice")} />
            </p>
          )}
        </section>

        {/* 右: メモ帳（聞きながら 自分で 書く。次の 伝言メモの 画面に 出る） */}
        <section className="flex min-h-0 flex-col gap-2 bg-[#eef1f4] p-3">
          <p className="font-extrabold text-[#5b4a8b]">
            ✏️ <RubyText text={t("denwaAdv.notes")} />
          </p>
          <textarea
            className="input min-h-0 w-full flex-1 resize-none !bg-[repeating-linear-gradient(#fffbe8_0,#fffbe8_2.1rem,#e9dcae_2.1rem,#e9dcae_2.2rem)] font-mono !text-lg !leading-[2.2rem]"
            value={notes}
            maxLength={300}
            onChange={(e) => useCallNotes.setState({ text: e.target.value })}
            data-testid="call-notes"
          />
          <p className="text-sm font-bold text-[#57606a]">
            <RubyText text={t("denwaAdv.notesHint")} />
          </p>
        </section>
      </div>

      <footer className="flex min-h-[5.5rem] flex-col gap-1.5 border-t-2 border-[#d0d7de] bg-[#f6f8fa] px-4 py-2">
        {phase === "end" ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-lg font-extrabold text-[#1f7a4d]">
              📴 <RubyText text={t("denwaAdv.ended")} />
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onDone}
              data-testid="call-done"
            >
              <RubyText text={t("hud.next")} />
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {you && yourTurn && (
                <p className="font-extrabold" data-testid="call-task">
                  <RubyText text={t("denwaAdv.yourTurn")} />
                  {"："}
                  <GlossText text={you.task} />
                </p>
              )}
              <span className="ml-auto flex items-center gap-2">
                {hasLines && mode !== "text" && phase !== "ring" && (
                  <button
                    type="button"
                    className="btn btn-sub !px-3 !py-1 text-sm"
                    disabled={phase !== "you"}
                    onClick={replay}
                    data-testid="call-replay"
                    data-count={count}
                  >
                    🔁 <RubyText text={t("denwaAdv.replay")} />
                  </button>
                )}
                {canShow && (
                  <button
                    type="button"
                    className="btn btn-sub !px-3 !py-1 text-sm"
                    onClick={showText}
                    data-testid="call-show-text"
                  >
                    👀 <RubyText text={t("denwaAdv.showText")} />
                  </button>
                )}
              </span>
            </div>
            {notHeard && (
              <p
                className="text-sm font-bold text-[#57606a]"
                role="status"
                data-testid="call-recognition"
              >
                <RubyText text={t("talk.feedback.recognition")} />
              </p>
            )}
            {result && (
              <p className="font-extrabold" data-testid="call-verdict" data-ok={String(result.ok)}>
                <span className={result.ok ? "text-[#1f7a4d]" : "text-[#b03a2e]"}>
                  <RubyText text={result.ok ? t("denwaAdv.ok") : t("denwaAdv.ng")} />
                </span>{" "}
                {result.fix && <GlossText text={result.fix} />}
              </p>
            )}
            {live && heard && (phase === "judging" || (result && !result.ok)) && (
              <p className="text-sm font-bold text-[#57606a]" data-testid="call-heard">
                <RubyText text={t("denwaAdv.heard")} />
                {"："}
                {heard}
              </p>
            )}
            <div className="flex items-end gap-2">
              <textarea
                className="input min-h-0 flex-1 resize-none !py-1"
                rows={1}
                maxLength={80}
                aria-label={t("denwaAdv.write")}
                value={draft}
                disabled={phase !== "you"}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (draft.trim()) answer(draft, "write");
                  }
                }}
                data-testid="call-input"
              />
              <button
                type="button"
                className="btn btn-primary"
                disabled={phase !== "you" || !draft.trim()}
                onClick={() => answer(draft, "write")}
                data-testid="call-send"
              >
                <RubyText text={t("denwaAdv.send")} />
              </button>
              {live && (
                <button
                  type="button"
                  className={`btn !px-4 ${phase === "talking" ? "animate-pulse !bg-[#d94f61] text-white" : "btn-sky"}`}
                  disabled={phase !== "you" && phase !== "talking"}
                  onClick={() => (phase === "talking" ? micEnd() : micStart())}
                  data-testid="call-mic"
                >
                  🎤{" "}
                  <RubyText
                    text={phase === "talking" ? t("denwaAdv.micStop") : t("denwaAdv.mic")}
                  />
                </button>
              )}
            </div>
          </>
        )}
      </footer>
    </div>
  );
}

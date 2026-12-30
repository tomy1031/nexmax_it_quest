import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_URL } from "@/lib/env";
import type { DengonCall } from "@/content/schema";
import { liveAvailable, openLive, type LiveConn, type LiveEvent } from "@/lib/ai/live";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { hasSpeechTranscript, requestsReplay, TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import {
  CALL_REPLAYS_BEFORE_TEXT,
  dialOk,
  judgeCallTurn,
  useCallNotes,
  type CallJudge,
} from "@/lib/denwa-call";
import { speakJa, speechAudible, stopSpeak } from "@/lib/speak";
import { useGame, useSettings } from "@/lib/store";
import { fill, t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { StuckModel } from "@/ui/hud/StuckModel";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic } from "@/ui/EmojiPic";

/** live: Gemini Live の 声 / speech: ブラウザの 声 / text: 声が 出ない（字で 読む） */
type Mode = "live" | "speech" | "text";
/** ring: 鳴って いる / connecting: つないで いる / caller: 相手が 話して いる / you: 学生の 番 / talking: マイクが 開いて いる / judging: 聞きとり中 / end: 切れた */
type Phase = "ring" | "connecting" | "caller" | "you" | "talking" | "judging" | "end";

/** 人が 代わる ときに 待つ 時間（保留の 音楽の 長さ）。 */
const HOLD_MS = 2600;

interface LogLine {
  who: "caller" | "me";
  text: string;
  /** 相手の 文なら、何番目の 番の 文か（字を 見せるか どうかを 番ごとに 決める）。 */
  turn: number;
  /** 相手の 名前（お店の 人 → 店長 と 代わる ことが ある）。 */
  by?: string;
}

/**
 * 電話の 上級（台本の panel "dengon"、mode「call:id」。docs/design/09_チケットと朝礼.md §11-7）。
 * 相手（Aoba 青山店の 店長）が 伝言を 声で 言う。キーが あれば Gemini Live（src/lib/ai/live.ts。e2e は にせの 相手）、
 * 無ければ ブラウザの 声（src/lib/speak.ts）。相手の 文は はじめ 字を かくす（聞く 練習）。
 * 「もう 一度 聞く」を 2回 押すと「字を 見る」が 出る（見たら ヒントの 段として 記録）。
 * 学生は 言う（Live の とき）か 書いて 答える。選択式に しない（必ず守るルール3）。決まりは src/lib/denwa-call.ts。
 * 右の メモ帳に 書いた ことは、次の 伝言メモの 画面の 左に 出る（アプリが 書いた 答えは 出さない）。
 * 同じ ところで 3回 だめなら、見本を 見て 進める（StuckModel）。
 * dial が ある 電話（§11-8）は 自分から かける: 右の メモ（prep）を 見て 番号を 打つ → お店の 人 → 店長 → 自分が 切る。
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
  /** 今の 番（か 番号を 打つ 所）で だめだった 回数。 */
  const [fails, setFails] = useState(0);
  const [number, setNumber] = useState("");
  const [dialNg, setDialNg] = useState(false);

  const conn = useRef<LiveConn | null>(null);
  const modeRef = useRef<Mode>("text");
  const phaseRef = useRef<Phase>("ring");
  const turnRef = useRef(0);
  const heardRef = useRef("");
  const judgeTimer = useRef<number | null>(null);
  const nextTimer = useRef<number | null>(null);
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
      if (nextTimer.current) window.clearTimeout(nextTimer.current);
    },
    [],
  );
  useEffect(() => {
    const el = logBox.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length, revealed, phase, fails]);

  // afterCaller と goTurn は 互いに 呼び合う（人が 代わる とき）ので、goTurn は ここから 呼ぶ
  const goTurnRef = useRef<(i: number) => void>(() => undefined);

  /** 相手が 言い おわった。学生の 番か、人が 代わるか（保留の 音楽）、電話が 切れるか。 */
  const afterCaller = useCallback(
    (i: number) => {
      if (call.turns[i]?.you) setPhaseBoth("you");
      else if (i < call.turns.length - 1) {
        if (nextTimer.current) return;
        playSfx("hold");
        nextTimer.current = window.setTimeout(() => {
          nextTimer.current = null;
          goTurnRef.current(i + 1);
        }, HOLD_MS);
      } else {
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
      const by = call.turns[i]?.by;
      const speaker = call.dial ? `You are now ${by ? `「${by}」` : `「${call.caller}」`}. ` : "";
      if (m === "live" && conn.current) {
        conn.current.prompt(
          `${speaker}Now say exactly these sentences to the new employee, slowly and clearly, then stop and wait: 「${lines.join(" ")}」`,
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
      setFails(0);
      heardRef.current = "";
      const lines = call.turns[i]?.lines ?? [];
      const by = call.turns[i]?.by ?? call.caller;
      setLog((l) => [
        ...l,
        ...lines.map((text) => ({ who: "caller" as const, text, turn: i, by })),
      ]);
      speakTurn(i);
    },
    [call, speakTurn],
  );
  useEffect(() => {
    goTurnRef.current = goTurn;
  }, [goTurn]);

  /** 学生の 文を 残して、次の 番へ。 */
  const accept = useCallback(
    (text: string) => {
      setLog((l) => [...l, { who: "me", text, turn: turnRef.current }]);
      const next = turnRef.current + 1;
      setPhaseBoth("caller");
      nextTimer.current = window.setTimeout(() => {
        nextTimer.current = null;
        goTurn(next);
      }, 700);
    },
    [goTurn],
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
        setFails((n) => n + 1);
        setPhaseBoth("you");
        return;
      }
      playSfx("ok");
      accept(text.trim());
    },
    [call, accept, speakTurn],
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

  /** 自分から かける: 番号を 見て、合って いれば つなぐ。 */
  const dial = (typed: string) => {
    if (phaseRef.current !== "ring" || !call.dial || !typed.trim()) return;
    const ok = dialOk(typed, call);
    logAnswer({
      kind: "write",
      itemId: `denwa:${call.id}:dial`,
      label: call.dial.task,
      answer: typed.trim(),
      result: ok ? "ok" : "ng",
    });
    setDialNg(!ok);
    if (ok) void pickUp();
    else {
      playSfx("ng");
      setFails((n) => n + 1);
    }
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
  const model = you ? fill(you.model, { nickname }) : "";
  const stuck = fails >= TALK_STUCK_AFTER;
  const shown = (i: number) => mode === "text" || revealed.has(i);
  const live = mode === "live";
  const yourTurn = phase === "you" || phase === "talking" || phase === "judging";

  return (
    <div
      className="pop laptop text-ink flex h-[min(96vh,var(--panel-h),700px)] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="call"
      data-phase={phase}
      data-mode={mode}
      data-turn={turn}
    >
      <PanelHead icon="📞" title={t("denwaAdv.title")}>
        {/* 自分から かける ときは、番号を 打って つながってから 出す */}
        {(!call.dial || (phase !== "ring" && phase !== "connecting")) && (
          <span className="font-mono text-lg font-bold" data-testid="call-number">
            {call.callerNo}
          </span>
        )}
        <span className="rounded-full bg-white/15 px-3 pt-2.5 pb-1 text-sm leading-tight font-extrabold">
          <RubyText
            text={
              phase === "ring"
                ? t(call.dial ? "denwaAdv.dialReady" : "denwaAdv.ringing")
                : phase === "connecting"
                  ? t("denwaAdv.connecting")
                  : phase === "end" && !call.hangup
                    ? t("denwaAdv.ended")
                    : t("denwaAdv.talking")
            }
          />
        </span>
      </PanelHead>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] max-md:auto-rows-max max-md:grid-cols-1 max-md:overflow-y-auto">
        {/* 左: 電話の やりとり（相手の 文は はじめ 字を かくす） */}
        <section className="flex min-h-0 flex-col">
          {call.dial && phase === "ring" ? (
            <form
              className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto p-4"
              onSubmit={(e) => {
                e.preventDefault();
                dial(number);
              }}
              data-testid="call-dial"
            >
              <img
                src={`${BASE_URL}img/words/denwa.webp`}
                alt=""
                className="mt-auto h-40 w-40 rounded-[2.4rem] object-cover shadow-[var(--lift)]"
              />
              <p className="text-2xl leading-snug font-extrabold">
                <GlossText text={call.dial.task} />
              </p>
              <input
                className="input w-80! text-center font-mono !text-2xl font-extrabold"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                maxLength={16}
                autoFocus
                aria-label={t("denwaAdv.dialLabel")}
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                data-testid="call-dial-input"
              />
              {dialNg && (
                <p className="say-ng text-lg" role="status" data-testid="call-dial-ng">
                  <RubyText text={call.dial.fix} />
                </p>
              )}
              {stuck ? (
                <StuckModel
                  lines={[call.callerNo]}
                  onSkip={() => {
                    setNumber(call.callerNo);
                    void pickUp();
                  }}
                  testid="call-dial"
                />
              ) : null}
              <button
                type="submit"
                className="btn btn-primary mb-auto min-h-16 px-12 text-2xl"
                disabled={!number.trim()}
                data-testid="call-dial-go"
              >
                <BtnIcon name="phone" />
                <RubyText text={t("denwaAdv.dial")} />
              </button>
            </form>
          ) : phase === "ring" || phase === "connecting" ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
              <img
                src={`${BASE_URL}img/words/denwa.webp`}
                alt=""
                className={`h-48 w-48 rounded-[2.4rem] object-cover shadow-[var(--lift)] ${phase === "ring" ? "animate-bounce" : ""}`}
              />
              <p className="font-mono text-2xl font-extrabold">{call.callerNo}</p>
              {!call.dial && (
                <button
                  type="button"
                  className="btn btn-primary min-h-16 px-12 text-2xl"
                  disabled={phase !== "ring"}
                  onClick={() => void pickUp()}
                  data-testid="call-pickup"
                >
                  <BtnIcon name="phone" />
                  <RubyText text={t("denwaAdv.pickup")} />
                </button>
              )}
            </div>
          ) : (
            <ol
              ref={logBox}
              className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4"
              data-testid="call-log"
            >
              {log.map((l, i) =>
                l.who === "caller" ? (
                  <li key={i} className="flex items-start gap-2">
                    <span className="shrink-0 rounded-full bg-[#2f5d50] px-3 pt-2.5 pb-1 text-sm leading-tight font-extrabold text-white">
                      <RubyText text={l.by ?? call.caller} />
                    </span>
                    {shown(l.turn) ? (
                      <span
                        className="rounded-[1.3rem] rounded-tl-sm bg-white px-4 pt-1.5 pb-0.5 text-xl leading-[1.9] font-bold shadow-[var(--lift-s)]"
                        data-testid="call-line"
                      >
                        <GlossText text={l.text} />
                      </span>
                    ) : (
                      <span
                        className="flex items-center gap-1 rounded-[1.3rem] rounded-tl-sm bg-white px-4 py-2 text-lg font-bold text-[#2f5d50] shadow-[var(--lift-s)]"
                        data-testid="call-line-hidden"
                        aria-label={t("denwaAdv.hidden")}
                      >
                        <span aria-hidden>
                          <EmojiPic ch="🔊" />
                        </span>
                        <span aria-hidden className="tracking-[0.3em]">
                          {"•".repeat(Math.min(12, Math.max(4, Math.round(l.text.length / 2))))}
                        </span>
                      </span>
                    )}
                  </li>
                ) : (
                  <li key={i} className="flex items-start justify-end gap-2">
                    <span
                      className="rounded-[1.3rem] rounded-tr-sm bg-[#d3f0df] px-4 pt-1.5 pb-0.5 text-xl leading-[1.9] font-bold shadow-[var(--lift-s)]"
                      data-testid="call-me"
                    >
                      {l.text}
                    </span>
                    <span className="shrink-0 rounded-full bg-[#c05a2b] px-3 pt-2.5 pb-1 text-sm leading-tight font-extrabold text-white">
                      <RubyText text={nickname} />
                    </span>
                  </li>
                ),
              )}
              {(phase === "caller" || speaking) && (
                <li className="text-sm font-extrabold text-[#2f5d50]" data-testid="call-speaking">
                  <EmojiPic ch="🔊" /> <RubyText text={t("denwaAdv.listening")} />
                </li>
              )}
            </ol>
          )}
          {note && (
            <p
              className="mx-5 mb-2 rounded-full bg-[#ffeeb8] px-4 pt-2.5 pb-1 text-sm leading-tight font-extrabold"
              data-testid="call-note"
            >
              <RubyText text={t(note === "liveFail" ? "denwaAdv.liveFail" : "denwaAdv.noVoice")} />
            </p>
          )}
        </section>

        {/* 右: メモ帳（聞きながら 自分で 書く。次の 伝言メモの 画面に 出る） */}
        <section className="flex min-h-0 flex-col gap-2 px-5 pt-4 pb-2">
          {/* 自分から かける: 3D の 机と 同じ メモ（番号・用件・答え） */}
          {call.prep && (
            <div className="sticky-note mt-1 shrink-0 px-4 pt-4 pb-2" data-testid="call-prep">
              <p className="text-lg leading-snug font-black text-[#8a3b22]">
                <EmojiPic ch="📌" /> <RubyText text={call.prep.title} />
              </p>
              <ul className="text-lg leading-[2] font-bold">
                {call.prep.lines.map((l) => (
                  <li key={l}>
                    <GlossText text={l} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-lg font-black text-[#17697a]">
            <EmojiPic ch="✏️" /> <RubyText text={t("denwaAdv.notes")} />
          </p>
          <textarea
            className="input min-h-0 w-full flex-1 resize-none !bg-[repeating-linear-gradient(#fffdf3_0,#fffdf3_2.1rem,#cfe3e6_2.1rem,#cfe3e6_2.2rem)] font-mono !text-lg !leading-[2.2rem]"
            value={notes}
            maxLength={300}
            onChange={(e) => useCallNotes.setState({ text: e.target.value })}
            data-testid="call-notes"
          />
          <p className="text-sm font-bold text-[#6b5a4a]">
            <RubyText text={t("denwaAdv.notesHint")} />
          </p>
        </section>
      </div>

      {/* 自分から かける 電話は、つながるまで 話す 所を 出さない（番号を 打つ 所と まぎれない） */}
      <footer
        className="flex min-h-[5.5rem] flex-col gap-2 px-5 pt-2 pb-4"
        hidden={Boolean(call.dial) && phase === "ring"}
      >
        {phase === "end" ? (
          <div className="flex items-center justify-between gap-3">
            <p className="say-ok text-lg">
              <EmojiPic ch="📴" /> <RubyText text={call.hangup?.text ?? t("denwaAdv.ended")} />
            </p>
            <button
              type="button"
              className="btn btn-primary min-h-14 px-8 text-xl"
              onClick={onDone}
              data-testid="call-done"
            >
              <BtnIcon name={call.hangup ? "phone" : "next"} />
              <RubyText text={call.hangup?.button ?? t("hud.next")} />
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {you && yourTurn && (
                <p className="text-lg font-extrabold" data-testid="call-task">
                  <RubyText text={t("denwaAdv.yourTurn")} />
                  {"："}
                  <GlossText text={you.task} />
                </p>
              )}
              <span className="ml-auto flex items-center gap-2">
                {hasLines && mode !== "text" && phase !== "ring" && (
                  <button
                    type="button"
                    className="btn btn-sub min-h-11! px-4! text-base"
                    disabled={phase !== "you"}
                    onClick={replay}
                    data-testid="call-replay"
                    data-count={count}
                  >
                    <BtnIcon name="speaker" />
                    <RubyText text={t("denwaAdv.replay")} />
                  </button>
                )}
                {canShow && (
                  <button
                    type="button"
                    className="btn btn-sub min-h-11! px-4! text-base"
                    onClick={showText}
                    data-testid="call-show-text"
                  >
                    <BtnIcon name="eyes" />
                    <RubyText text={t("denwaAdv.showText")} />
                  </button>
                )}
              </span>
            </div>
            {notHeard && (
              <p
                className="text-sm font-bold text-[#6b5a4a]"
                role="status"
                data-testid="call-recognition"
              >
                <RubyText text={t("talk.feedback.recognition")} />
              </p>
            )}
            {result && (
              <p
                className={`text-lg ${result.ok ? "say-ok" : "say-ng"}`}
                data-testid="call-verdict"
                data-ok={String(result.ok)}
              >
                <span className="font-black">
                  <RubyText text={result.ok ? t("denwaAdv.ok") : t("denwaAdv.ng")} />
                </span>{" "}
                {result.fix && <GlossText text={result.fix} />}
              </p>
            )}
            {live && heard && (phase === "judging" || (result && !result.ok)) && (
              <p className="text-sm font-bold text-[#6b5a4a]" data-testid="call-heard">
                <RubyText text={t("denwaAdv.heard")} />
                {"："}
                {heard}
              </p>
            )}
            {stuck && you && phase === "you" && (
              <StuckModel
                lines={[model]}
                onSkip={() => {
                  setResult(null);
                  accept(model);
                }}
                testid="call"
              />
            )}
            <div className="flex items-end gap-2">
              <textarea
                className="input min-h-14! flex-1 resize-none text-xl"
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
                className="btn btn-primary min-h-14 px-8 text-xl"
                disabled={phase !== "you" || !draft.trim()}
                onClick={() => answer(draft, "write")}
                data-testid="call-send"
              >
                <BtnIcon name="send" />
                <RubyText text={t("denwaAdv.send")} />
              </button>
              {live && (
                <button
                  type="button"
                  className={`btn min-h-14 px-5! text-lg ${phase === "talking" ? "btn-coral animate-pulse" : "btn-primary"}`}
                  disabled={phase !== "you" && phase !== "talking"}
                  onClick={() => (phase === "talking" ? micEnd() : micStart())}
                  data-testid="call-mic"
                >
                  <BtnIcon name={phase === "talking" ? "stop" : "mic"} />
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

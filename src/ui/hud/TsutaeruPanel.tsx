import { useCallback, useEffect, useRef, useState } from "react";
import type { RenrakuWay, ShitsumonField } from "@/content/schema";
import { liveAvailable, openLive, type LiveConn, type LiveEvent } from "@/lib/ai/live";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  judgeRenraku,
  renrakuFixOne,
  tellItem,
  useRenraku,
  VOICE_TRIES_BEFORE_MODEL,
  waysOf,
} from "@/lib/renraku";
import type { ShitsumonJudgeResult, ShitsumonStatus } from "@/lib/shitsumon";
import { voiceProfileFor } from "@/lib/speaker-voices";
import { speakText } from "@/lib/speak-text";
import { useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { looksJapanese } from "@/lib/voice-check";
import { questEvents } from "@/stages/events";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { StuckModel } from "@/ui/hud/StuckModel";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

/**
 * 先輩に 伝える（台本の panel "tsutaeru"、mode は content/renraku.json の id。docs/design/19_案件の構成.md §3）。
 * 伝え方は 学生が 選ぶ（上下の 印は 付けない）。3つとも 同じ 判定（要る 中身が 入って いるか）で 見る。
 *   voice: 型を 見ないで 声で 言う ／ kata: 型を 見て 声で 言う ／ write: 型の わくを うめて 書く
 * - 声が つながらない（キーが 無い・マイクが 無い・切れた）ときは、自動で「書く」に 切りかえる。
 * - 声で 3回 言えなかった ときは、見本を 見せて いっしょに 読む 形で 通す（答えの 記録は「おしい」）。
 * - 選んだ 伝え方と、言った・書いた 文は 答えの 記録（logAnswer）に 残す。先生が 見て、次に 声を すすめられる。
 * 3D の 相手が 見える ように、画面の 下に 出す（画面を 暗くしない）。
 * 伝え終わると「renraku:told-<id>」の 出来事が 出る（3D の 場面が 使える）。
 */
export function TsutaeruPanel({ id, onDone }: { id: string; onDone: () => void }) {
  const item = tellItem(id);
  const tell = item.tell;
  const ways = waysOf(item);
  const [way, setWay] = useState<RenrakuWay | null>(ways.length === 1 ? ways[0]! : null);
  const [autoNote, setAutoNote] = useState(false);
  const [passed, setPassed] = useState(false);
  const [replyShown, setReplyShown] = useState(false);
  const replyRef = useRef<HTMLDivElement>(null);
  // 書く 欄が 多い ときも、返事と「つぎへ」が 画面の 中に 見える ように する
  useEffect(() => {
    if (replyShown) replyRef.current?.scrollIntoView({ block: "end" });
  }, [replyShown]);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const who = t(`speaker.${tell.to}` as UiKey);
  const title = tell.title ?? t("renraku.tell.title", { who });

  const choose = (w: RenrakuWay, auto = false) => {
    setWay(w);
    setAutoNote(auto);
    // 選んだ 伝え方を 残す（正解の ない 入力。自動で 書くに なった ときは 残さない）
    if (!auto)
      logInput({
        kind: "choice",
        itemId: `tsutaeru:${item.id}:way`,
        label: t("renraku.pick"),
        answer: t(`renraku.way.${w}` as UiKey),
      });
  };

  const pass = (w: RenrakuWay, text: string) => {
    setPassed(true);
    playSfx("ok");
    useRenraku.setState((s) => ({ told: { ...s.told, [item.id]: { way: w, text } } }));
    questEvents.emit(`renraku:told-${item.id}`);
    timer.current = window.setTimeout(() => setReplyShown(true), 700);
  };

  return (
    <div
      className="pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center p-3 sm:p-5"
      data-testid="tsutaeru"
      data-way={way ?? ""}
      data-passed={String(passed)}
    >
      <div className="glass-rainbow pop text-ink relative flex max-h-[calc(var(--panel-h)-0.5rem)] w-full max-w-4xl flex-col gap-3 overflow-y-auto rounded-[2.2rem] px-5 pt-5 pb-5 sm:px-7">
        {/* 相手と、何が あったか */}
        <div className="flex flex-col items-start gap-3 sm:flex-row">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
              <span className="name-tag bg-[#c65a2b] pt-3 pb-1">
                <span aria-hidden>
                  <EmojiPic ch="🗣️" />
                </span>
                &nbsp;
                <RubyText text={title} />
              </span>
            </p>
            <p
              className="text-ink mt-1 rounded-[1.6rem] rounded-tl-sm bg-white px-5 pt-2 text-xl leading-[2.1] font-extrabold shadow-[var(--lift-s)] sm:text-2xl"
              data-hint-target="renraku-situation"
              data-testid="tsutaeru-situation"
            >
              <span aria-hidden>
                <EmojiText text={item.persona ? "💬" : "⚠️"} />{" "}
              </span>
              <GlossText text={tell.situation} />
            </p>
          </div>
          {tell.ladder && !passed && <HintLadder ladder={tell.ladder} className="shrink-0" />}
        </div>

        {!way && !passed && <WayPick ways={ways} onPick={(w) => choose(w)} />}
        {way === "write" && (
          <TellWrite
            id={item.id}
            title={title}
            context={tell.context}
            fields={tell.fields}
            autoNote={autoNote}
            model={tell.skip ? tell.model : undefined}
            done={passed}
            onPass={(text) => pass("write", text)}
            onBack={ways.length > 1 && !passed ? () => setWay(null) : undefined}
          />
        )}
        {(way === "voice" || way === "kata") && (
          <TellVoice
            key={way}
            id={item.id}
            way={way}
            to={tell.to}
            persona={item.persona}
            title={title}
            context={tell.context}
            fields={tell.fields}
            model={tell.model}
            reply={tell.reply}
            done={passed}
            onPass={(text) => pass(way, text)}
            onFallback={() => choose("write", true)}
            onBack={ways.length > 1 && !passed ? () => setWay(null) : undefined}
          />
        )}

        {passed && (
          <div ref={replyRef} className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1">
              {replyShown ? (
                <div
                  className="rounded-[1.5rem] rounded-tl-md bg-white px-5 py-2 shadow-[var(--lift-s)]"
                  data-testid="tsutaeru-reply"
                >
                  <p className="flex items-center justify-between gap-2 text-sm font-extrabold text-[#2e6c78]">
                    <RubyText text={who} />
                    <SpeakButton text={tell.reply.join(" ")} who={tell.to} variant="icon" />
                  </p>
                  {tell.reply.map((l, i) => (
                    <p key={i} className="text-lg leading-[2.05] font-bold">
                      <GlossText text={l} />
                    </p>
                  ))}
                </div>
              ) : (
                <p className="text-cocoa text-sm font-bold">
                  <RubyText text={t("renraku.waiting", { who })} />
                </p>
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              disabled={!replyShown}
              onClick={onDone}
              data-testid="tsutaeru-next"
            >
              <RubyText text={t("hud.next")} /> <BtnIcon name="next" end />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const WAY_ICON: Record<RenrakuWay, string> = { voice: "🎤", kata: "📋", write: "✏️" };

/** 伝え方を 選ぶ（3つは 同じ 大きさ・同じ 色。上下の 印を 付けない）。 */
function WayPick({ ways, onPick }: { ways: RenrakuWay[]; onPick: (w: RenrakuWay) => void }) {
  return (
    <div
      className="cream-box flex flex-col gap-2 rounded-[1.6rem] px-5 pt-4 pb-4"
      data-testid="tsutaeru-pick"
    >
      <p className="text-lg font-extrabold">
        <RubyText text={t("renraku.pick")} />
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {ways.map((w) => (
          <button
            key={w}
            type="button"
            className="pick-card min-h-24 flex-col items-center justify-center gap-0.5 px-4"
            onClick={() => onPick(w)}
            data-testid={`tsutaeru-way-${w}`}
          >
            <span className="text-lg font-extrabold">
              <span aria-hidden>
                <EmojiText text={WAY_ICON[w]} />
              </span>{" "}
              <RubyText text={t(`renraku.way.${w}` as UiKey)} />
            </span>
            <span className="text-sm font-bold opacity-80">
              <RubyText text={t(`renraku.wayNote.${w}` as UiKey)} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

const MARK: Record<ShitsumonStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const MARK_COLOR: Record<ShitsumonStatus, string> = {
  ok: "text-[#1f7a4d]",
  partial: "text-[#8a5a00]",
  missing: "text-[#b03a2e]",
};

/** 判定の 1行（はっきり 書いて、次に する こと 1つ）。 */
export function RenrakuVerdict({
  result,
  fields,
  testId,
  failKey = "renraku.fail",
}: {
  result: ShitsumonJudgeResult;
  fields: readonly ShitsumonField[];
  testId: string;
  failKey?: UiKey;
}) {
  const fix = renrakuFixOne(result, fields);
  const fixText = fix ? (fix.item.impolite ? t("shitsumon.politeFix") : fix.item.fix) : null;
  return (
    <div className="min-w-0 flex-1 basis-56" aria-live="polite">
      <p className="font-extrabold">
        <span
          className={`inline-block text-lg ${result.passed ? "say-ok" : "say-ng"}`}
          data-testid={`${testId}-verdict`}
          data-ok={String(result.passed)}
        >
          <RubyText text={result.passed ? t("renraku.pass") : t(failKey)} />
        </span>{" "}
        <span hidden data-testid={`${testId}-source`} data-source={result.source} />
      </p>
      {!result.passed && fixText && (
        <p
          className="rounded-2xl bg-[#ffeeb8] px-4 pt-3 pb-1.5 text-lg leading-snug font-extrabold text-[#7a3f10]"
          data-testid={`${testId}-fix`}
        >
          <RubyText text={t("renraku.fixLead")} /> <GlossText text={fixText} />
        </p>
      )}
    </div>
  );
}

/** 型の わくを うめて 書く 1行（ラベル・入れる 所・型・○△✕）。 */
export function RenrakuRow({
  field,
  value,
  onChange,
  status,
  disabled,
  testId,
  onEnter,
  free = false,
}: {
  field: ShitsumonField;
  value: string;
  onChange: (v: string) => void;
  status?: ShitsumonStatus;
  disabled?: boolean;
  testId: string;
  onEnter?: () => void;
  /** 型を 出さないで、広い 欄に 自分の 言葉で 書く（docs/design/32_1人で進める仕事.md）。 */
  free?: boolean;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-2 py-1 ${free ? "" : "sm:flex-nowrap"}`}>
      {/* 左: 部分の 名前と 型（型は 入れる 所の 横に いつも 見える） */}
      <span
        className={`flex w-full shrink-0 flex-col leading-tight ${free ? "" : "sm:w-[12.5rem]"}`}
      >
        <span className={`font-extrabold text-[#17697a] ${free ? "pt-1 text-lg" : "text-sm"}`}>
          <GlossText text={field.label} />
        </span>
        {!free && (
          <span className="text-sm leading-[1.9] font-bold text-[#6b5a4a]">
            <RubyText text={t("renraku.kata")} />
            {"："}
            <RubyText text={field.frame} />
          </span>
        )}
      </span>
      <input
        type="text"
        lang="ja"
        className="input min-w-0 flex-1 !bg-white !py-1 text-lg"
        maxLength={120}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) onEnter?.();
        }}
        aria-label={field.label}
        data-testid={`${testId}-input-${field.id}`}
      />
      <span
        className={`w-8 shrink-0 text-center font-extrabold ${status ? MARK_COLOR[status] : ""}`}
        data-testid={`${testId}-item-${field.id}`}
        data-status={status ?? ""}
      >
        {status && <span className="text-2xl">{MARK[status]}</span>}
      </span>
    </div>
  );
}

// ── 書く ──

export function TellWrite({
  id,
  itemId = `tsutaeru:${id}:write`,
  heading = t("renraku.way.write"),
  title,
  context,
  fields,
  autoNote,
  model,
  done,
  onPass,
  onBack,
  free,
}: {
  id: string;
  /** 答えの 記録の 名前（AIに 頼む 文など、先輩に 伝える 画面の 外で 使う とき）。 */
  itemId?: string;
  heading?: string;
  title: string;
  context: string;
  fields: readonly ShitsumonField[];
  autoNote: boolean;
  /** 3回 伝わらなかった ときに 出す 見本（あれば「つぎへ 進む」も 出る）。 */
  model?: readonly string[];
  done: boolean;
  onPass: (text: string) => void;
  onBack?: () => void;
  free?: boolean;
}) {
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.id, ""])),
  );
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [fails, setFails] = useState(0);
  const filled = Object.values(texts).some((v) => v.trim());
  // 足りない ときの「次は」の 文と「これで 伝える」が、画面の 中に 見える ように する
  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result && !result.passed) foot.current?.scrollIntoView?.({ block: "nearest" });
  }, [result]);

  const check = async () => {
    if (checking || done || !filled) return;
    setChecking(true);
    const res = await judgeRenraku(useSettings.getState().geminiKey, context, fields, texts);
    setChecking(false);
    setResult(res);
    const text = fields
      .map((f) => (texts[f.id] ?? "").trim())
      .filter(Boolean)
      .join(" ");
    logAnswer({
      kind: "write",
      itemId,
      label: title,
      answer: text,
      result: res.passed ? "ok" : "ng",
      judge: res.source,
    });
    if (res.passed) onPass(text);
    else {
      setFails((n) => n + 1);
      playSfx("ng");
    }
  };

  return (
    <div
      className="cream-box flex flex-col gap-1 rounded-[1.6rem] px-5 pt-4 pb-4"
      data-testid="tsutaeru-write"
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="inline-flex items-center gap-2 rounded-full bg-[#a8620c] px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
          <span aria-hidden>
            <EmojiPic ch="✏️" />
          </span>
          <RubyText text={heading} />
        </p>
        {autoNote && (
          <span className="text-cocoa text-sm font-bold" data-testid="tsutaeru-auto-write">
            <RubyText text={t("renraku.autoWrite")} />
          </span>
        )}
        {onBack && (
          <button
            type="button"
            className="btn btn-sub ml-auto min-h-11 px-4 text-base"
            onClick={onBack}
            data-testid="tsutaeru-back"
          >
            <BtnIcon name="again" />
            <RubyText text={t("renraku.backPick")} />
          </button>
        )}
      </div>
      {fields.map((f) => (
        <RenrakuRow
          key={f.id}
          field={f}
          value={texts[f.id] ?? ""}
          disabled={done}
          onChange={(v) => {
            setTexts((p) => ({ ...p, [f.id]: v }));
            if (result && !result.passed) setResult(null);
          }}
          onEnter={() => void check()}
          status={result?.items[f.id]?.status}
          free={free}
          testId="tsutaeru"
        />
      ))}
      {model && !done && fails >= TALK_STUCK_AFTER && (
        <StuckModel lines={model} onSkip={() => onPass(model.join(" "))} testid="tsutaeru" />
      )}
      <div ref={foot} className="flex flex-wrap items-center gap-3 pt-1">
        {checking && (
          <p className="flex-1 font-extrabold">
            <RubyText text={t("renraku.checking")} />
          </p>
        )}
        {!checking && result && (
          <RenrakuVerdict result={result} fields={fields} testId="tsutaeru" />
        )}
        {!done && (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
            disabled={checking || !filled}
            onClick={() => void check()}
            data-testid="tsutaeru-send"
          >
            <BtnIcon name="send" />
            <RubyText text={t("renraku.send")} />
          </button>
        )}
      </div>
    </div>
  );
}

// ── 声で 言う（型を 見ない ／ 型を 見る） ──

type VoiceStatus = "connecting" | "ready";
type VoicePhase = "listen" | "talking" | "judging" | "partner";

function TellVoice({
  id,
  way,
  to,
  persona,
  title,
  context,
  fields,
  model,
  reply,
  done,
  onPass,
  onFallback,
  onBack,
}: {
  id: string;
  way: "voice" | "kata";
  to: string;
  /** 声の 相手が だれか（英語。無ければ 会社の 先輩）。 */
  persona?: string;
  title: string;
  context: string;
  fields: readonly ShitsumonField[];
  model: readonly string[];
  reply: readonly string[];
  done: boolean;
  onPass: (text: string) => void;
  onFallback: () => void;
  onBack?: () => void;
}) {
  const [status, setStatus] = useState<VoiceStatus>("connecting");
  const [phase, setPhase] = useState<VoicePhase>("listen");
  const [heard, setHeard] = useState("");
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [unclear, setUnclear] = useState(false);
  const [fails, setFails] = useState(0);
  const together = fails >= VOICE_TRIES_BEFORE_MODEL;
  const conn = useRef<LiveConn | null>(null);
  const heardRef = useRef("");
  const phaseRef = useRef<VoicePhase>("listen");
  const judgeTimer = useRef<number | undefined>(undefined);
  const busyRef = useRef(false);
  const doneRef = useRef(done);
  doneRef.current = done;
  const fallbackRef = useRef(onFallback);
  fallbackRef.current = onFallback;

  const setPhaseBoth = (p: VoicePhase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  /** 相手が 返事を 声で 言う（字幕は 画面の 返事の 吹き出し）。 */
  const sayReply = useCallback(() => {
    conn.current?.prompt(
      `Now say exactly this to the new employee in Japanese, then stop: 「${speakText(reply.join(""))}」`,
    );
  }, [reply]);

  const judge = useCallback(async () => {
    window.clearTimeout(judgeTimer.current);
    if (phaseRef.current !== "judging") return;
    const said = heardRef.current.trim();
    const kind = "speak" as const;
    if (!said) {
      setUnclear(true);
      setResult(null);
      setFails((n) => n + 1);
      setPhaseBoth("listen");
      return;
    }
    setUnclear(false);
    // 見本を いっしょに 読む ときは、日本語で 読めて いれば 通す（記録は「おしい」）
    if (together && looksJapanese(said)) {
      setResult(null);
      logAnswer({
        kind,
        itemId: `tsutaeru:${id}:${way}`,
        label: title,
        answer: said,
        result: "part",
      });
      setPhaseBoth("partner");
      sayReply();
      onPass(said);
      return;
    }
    const texts = Object.fromEntries(fields.map((f) => [f.id, said]));
    // 答えを 見て いる 間は、遅れて 来た 文字や 区切りで もう一度 見ない
    busyRef.current = true;
    const res = await judgeRenraku(useSettings.getState().geminiKey, context, fields, texts, {
      spoken: true,
    });
    busyRef.current = false;
    setResult(res);
    logAnswer({
      kind,
      itemId: `tsutaeru:${id}:${way}`,
      label: title,
      answer: said,
      result: res.passed ? "ok" : "ng",
      judge: res.source,
    });
    if (res.passed) {
      setPhaseBoth("partner");
      sayReply();
      onPass(said);
    } else {
      playSfx("ng");
      setFails((n) => n + 1);
      setPhaseBoth("listen");
    }
  }, [together, fields, context, id, way, title, onPass, sayReply]);
  const judgeRef = useRef(judge);
  judgeRef.current = judge;

  /** この 発言の 区切り（turn）が もう 来たか。 */
  const turnRef = useRef(false);
  /** 判定までの 時間を 決めなおす。前の タイマーは 必ず 消す（残ると、次の 発言の 途中で 早く 見て しまう）。 */
  const judgeSoon = useCallback((ms: number) => {
    window.clearTimeout(judgeTimer.current);
    if (phaseRef.current !== "judging" || busyRef.current) return;
    judgeTimer.current = window.setTimeout(() => void judgeRef.current(), ms);
  }, []);

  // つなぐ（キーが 無い・つながらない ときは 書くに 切りかえる）
  useEffect(() => {
    const key = useSettings.getState().geminiKey;
    if (!liveAvailable(key)) {
      fallbackRef.current();
      return;
    }
    let alive = true;
    const onEvent = (e: LiveEvent) => {
      switch (e.type) {
        case "heard":
          heardRef.current += e.text;
          setHeard(heardRef.current);
          // 文字が 区切り（turn）の あとに 遅れて 来た ときは、続きを 少し 待ってから 見る
          if (turnRef.current) judgeSoon(400);
          return;
        case "turn":
          turnRef.current = true;
          // まだ 文字が 来て いない ときは、すぐに「聞こえない」と しないで、もう少し 待つ
          judgeSoon(heardRef.current.trim() ? 400 : 2000);
          return;
        case "closed":
          if (!doneRef.current) fallbackRef.current();
          return;
        default:
          return;
      }
    };
    const system = [
      persona ??
        `You are ${to === "hendy" ? "Hendy" : "a senior colleague"}, a kind senior at a Japanese IT company.`,
      persona
        ? "A foreign customer who is a beginner in Japanese (JLPT N5) will tell you something important."
        : "A new employee who is a beginner in Japanese (JLPT N5) will tell you something important.",
      'After each thing they say, reply with only "hai" (yes) in Japanese and nothing else.',
      "When you are told to say a sentence, say exactly that sentence in Japanese and nothing else.",
    ].join(" ");
    // 少し 後で つなぐ（開発の 二重の 実行で 2回 つながない。すぐ 閉じた ときは つながない）
    const opener = window.setTimeout(() => {
      openLive({ apiKey: key, system, voice: voiceProfileFor(to).geminiVoice, onEvent })
        .then((c) => {
          if (!alive) {
            c.close();
            return;
          }
          conn.current = c;
          setStatus("ready");
        })
        .catch(() => {
          if (alive) fallbackRef.current();
        });
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(opener);
      window.clearTimeout(judgeTimer.current);
      conn.current?.close();
      conn.current = null;
    };
  }, [to, persona, judgeSoon]);

  const start = useCallback(() => {
    if (status !== "ready" || phaseRef.current !== "listen" || doneRef.current) return;
    window.clearTimeout(judgeTimer.current);
    turnRef.current = false;
    heardRef.current = "";
    setHeard("");
    setResult(null);
    setUnclear(false);
    conn.current?.talkStart();
    setPhaseBoth("talking");
  }, [status]);
  const stop = useCallback(() => {
    if (phaseRef.current !== "talking") return;
    turnRef.current = false;
    conn.current?.talkEnd();
    setPhaseBoth("judging");
    // 返事の 区切り（turn）が 来ない ときも 先へ 進む
    judgeSoon(6000);
  }, []);
  const toggle = () => (phaseRef.current === "talking" ? stop() : start());

  // スペースを 押して いる 間 話す
  useEffect(() => {
    const isField = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA";
    };
    const down = (e: KeyboardEvent) => {
      if (e.key !== " " || isField(e)) return;
      e.preventDefault();
      if (!e.repeat) start();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== " " || isField(e)) return;
      e.preventDefault();
      stop();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [start, stop]);

  const showKata = way === "kata" && !together;
  return (
    <div
      className="cream-box flex flex-col gap-2 rounded-[1.6rem] px-5 pt-4 pb-4"
      data-testid="tsutaeru-voice"
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="inline-flex items-center gap-2 rounded-full bg-[#a8620c] px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
          <span aria-hidden>
            <EmojiText text={WAY_ICON[way]} />
          </span>
          <RubyText text={t(`renraku.way.${way}` as UiKey)} />
        </p>
        {!done && (
          <span className="ml-auto flex flex-wrap gap-2">
            {onBack && (
              <button
                type="button"
                className="btn btn-sub min-h-11 px-4 text-base"
                onClick={onBack}
                data-testid="tsutaeru-back"
              >
                <BtnIcon name="again" />
                <RubyText text={t("renraku.backPick")} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-sub min-h-11 px-4 text-base"
              onClick={onFallback}
              data-testid="tsutaeru-to-write"
            >
              <BtnIcon name="pencil" />
              <RubyText text={t("renraku.toWrite")} />
            </button>
          </span>
        )}
      </div>

      {/* 型（型を 見て 言う ときだけ） */}
      {showKata && (
        <ol
          className="paper-card flex flex-col gap-0.5 px-4 pt-3 pb-1.5"
          data-testid="tsutaeru-kata"
        >
          {fields.map((f) => (
            <li key={f.id} className="flex flex-wrap items-baseline gap-x-3 text-lg font-bold">
              <span className="text-sm font-extrabold text-[#17697a]">
                <GlossText text={f.label} />
              </span>
              <RubyText text={f.frame} />
            </li>
          ))}
        </ol>
      )}

      {/* 3回 言えなかった とき: 見本を いっしょに 読む */}
      {together && !done && (
        <div
          className="paper-card flex flex-col gap-1 px-4 pt-3 pb-1.5"
          data-testid="tsutaeru-together"
        >
          <p className="text-sm font-extrabold text-[#17697a]">
            <RubyText text={t("renraku.together")} />
          </p>
          {model.map((l, i) => (
            <p key={i} className="flex items-center gap-2 text-lg font-bold">
              <SpeakButton text={l} who="me" variant="icon" />
              <RubyText text={l} />
            </p>
          ))}
        </div>
      )}

      {!done && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={`btn ${phase === "talking" ? "btn-coral" : "btn-primary"} min-h-14 px-6 text-lg`}
            disabled={status !== "ready" || phase === "judging" || phase === "partner"}
            onClick={toggle}
            data-testid="tsutaeru-mic"
            data-phase={phase}
          >
            <BtnIcon
              name={status === "connecting" ? "clock" : phase === "talking" ? "stop" : "mic"}
            />
            <RubyText
              text={
                status === "connecting"
                  ? t("renraku.connecting")
                  : phase === "talking"
                    ? t("renraku.micStop")
                    : t("renraku.mic")
              }
            />
          </button>
          <span className="text-cocoa text-sm font-bold">
            <RubyText text={t("renraku.micHelp")} />
          </span>
        </div>
      )}

      {heard && (
        <p className="text-lg font-bold" data-testid="tsutaeru-heard">
          <span className="text-sm font-extrabold text-[#6b5a4a]">
            <RubyText text={t("renraku.heard")} />
            {"："}
          </span>
          <GlossText text={heard} />
        </p>
      )}
      {phase === "judging" && (
        <p className="font-extrabold">
          <RubyText text={t("renraku.checking")} />
        </p>
      )}
      {unclear && phase === "listen" && (
        <p
          className="rounded-2xl bg-[#ffeeb8] px-4 pt-3 pb-1.5 text-lg leading-snug font-extrabold text-[#7a3f10]"
          data-testid="tsutaeru-unclear"
        >
          <RubyText text={t("renraku.unclear")} />
        </p>
      )}
      {result && phase !== "judging" && (
        <RenrakuVerdict result={result} fields={fields} testId="tsutaeru" />
      )}
    </div>
  );
}

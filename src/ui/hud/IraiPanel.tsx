import { useEffect, useMemo, useRef, useState } from "react";
import type { IraiFieldId } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import {
  fieldOf,
  IRAI,
  judgeHatena,
  judgeMemo,
  MEMO_FIELDS,
  rightChip,
  useIrai,
  type FieldMiss,
} from "@/lib/irai";
import { speakJa } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { HintLadder } from "@/ui/hud/HintLadder";
import { Avatar } from "@/ui/hud/NMChat";

/** 見出しの 帯（こい 青。字は 白）。 */
const BAND = "#2f5f8f";
const RED = "#b03a2e";
const GREEN = "#1f7a4d";
/** 進む（水色）。次に 押す 所。 */
const CYAN = "#1aa6c9";

/** 欄の 絵（docs/design/12_1日目の流れ.md §7-1「何を📦・どこに📍・いつまで🕐・OK✅」）。 */
const FIELD_ICON: Record<IraiFieldId, string> = { nani: "📦", doko: "📍", itsu: "🕐", ok: "✅" };

type Mode = "kiku" | "hatena" | "memo" | "tanaka" | "ai";
const TITLE: Record<Mode, UiKey> = {
  kiku: "irai.title.kiku",
  hatena: "irai.title.memo",
  memo: "irai.title.memo",
  tanaka: "irai.title.tanaka",
  ai: "irai.title.ai",
};
const HELP: Record<Mode, UiKey> = {
  kiku: "irai.help.kiku",
  hatena: "irai.help.hatena",
  memo: "irai.help.memo",
  tanaka: "irai.help.tanaka",
  ai: "irai.help.ai",
};
const ICON: Record<Mode, string> = { kiku: "👂", hatena: "📋", memo: "📋", tanaka: "💬", ai: "🤖" };

/**
 * 先輩の 小さな 依頼（台本の panel "irai"。docs/design/12_1日目の流れ.md §5-3）。データは content/irai.json。
 * - kiku: ヘンディさんの 依頼を 聞くか 読む。画面の 見本を 見る。
 * - hatena: 下書きの メモの 欄に「？」を 置く（分からない 所に 気づく 謎解き。3段の ヒント）。
 * - memo: 質問して 聞いた 答えの 札で メモを うめる。間違えた 欄は、音声か 文で 答えを 確かめ直す。
 * - tanaka: 田中さん（登場人物で ない 人）の 先月の チャット（聞かずに 作って、作り直した）。
 * - ai: AI に「依頼の 文だけ」か「4つの メモ」の どちらを わたすか（遊び心の 1手。§5-3 に 理由）。
 * 質問の 文は ここでは 書かない（声か 書く 会話 = TalkPanel。選択式に しない）。
 */
export function IraiPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const m: Mode = (["kiku", "hatena", "memo", "tanaka", "ai"] as const).includes(mode as Mode)
    ? (mode as Mode)
    : "kiku";
  return (
    <div
      className="pop text-ink flex max-h-[min(96vh,var(--panel-h))] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#cddcf0] bg-[#fffdf7] shadow-2xl"
      data-testid="irai"
      data-mode={m}
    >
      <header className="flex items-center gap-3 px-4 py-2 text-white" style={{ background: BAND }}>
        <span aria-hidden className="text-2xl">
          {ICON[m]}
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={t(TITLE[m])} />
        </span>
      </header>
      <p className="border-b border-[#d6e2f0] bg-[#eef4fb] px-4 py-1 text-lg font-extrabold">
        <RubyText text={m === "ai" ? IRAI.ai.ask : t(HELP[m])} />
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {m === "kiku" && <Kiku onDone={onDone} />}
        {m === "hatena" && <Hatena onDone={onDone} />}
        {m === "memo" && <Memo onDone={onDone} />}
        {m === "tanaka" && <Tanaka onDone={onDone} />}
        {m === "ai" && <Ai onDone={onDone} />}
      </div>
    </div>
  );
}

// ── 共通の 部品 ──

function NextButton({ onDone, testid = "irai-next" }: { onDone: () => void; testid?: string }) {
  return (
    <button
      type="button"
      className="btn btn-primary pop min-h-12 self-end px-6 text-lg"
      onClick={onDone}
      data-testid={testid}
    >
      <RubyText text={t("irai.next")} /> ▶
    </button>
  );
}

function Feedback({ ok, text }: { ok: boolean; text: string }) {
  return (
    <div
      className="pop rounded-xl border-2 bg-white px-3 py-2"
      style={{ borderColor: ok ? GREEN : RED }}
      role="status"
      data-testid="irai-fb"
      data-ok={ok ? "1" : "0"}
    >
      <p className="text-lg font-extrabold" style={{ color: ok ? GREEN : RED }}>
        {ok ? "✓ " : "✕ "}
        <RubyText text={text} />
      </p>
    </div>
  );
}

/** 小さな ごほうび（紙ふぶき 1秒ちょっと）。 */
function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        cx: `${Math.round(Math.cos(i * 0.9) * (60 + (i % 4) * 22))}px`,
        cy: `${Math.round(-40 - ((i * 37) % 70))}px`,
        rot: `${(i * 67) % 360}deg`,
        color: ["#f5bf3b", "#66c2e0", "#f39ab8", "#8fd18b", "#b69cf0"][i % 5],
      })),
    [],
  );
  return (
    <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2">
      {bits.map((b, i) => (
        <span
          key={i}
          className="cheer-confetti absolute block h-2.5 w-1.5 rounded-[2px]"
          style={
            {
              background: b.color,
              "--cx": b.cx,
              "--cy": b.cy,
              "--rot": b.rot,
              animationDelay: `${(i % 3) * 60}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

/** 「準備 OK」の スタンプ（ぽんと 押される）。 */
function Stamp({ text, testid }: { text: string; testid?: string }) {
  return (
    <span
      className="pop absolute top-2 right-3 rotate-[-10deg] rounded-lg border-[3px] px-2 py-0.5 text-lg font-extrabold"
      style={{ borderColor: GREEN, color: GREEN, background: "rgb(255 255 255 / 0.85)" }}
      data-testid={testid}
    >
      <RubyText text={text} />
    </span>
  );
}

/** ヘンディさんの 依頼の 文（聞いた あと）。🔊 で もう一度。 */
function RequestQuote() {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-[#eef4fb] p-2" data-testid="irai-quote">
      <Avatar who="hendy" />
      <p className="min-w-0 flex-1 text-lg leading-[2.2] font-extrabold">
        <GlossText text={`「${IRAI.request}」`} />
      </p>
      <SpeakButton text={IRAI.request} who="hendy" variant="icon" />
    </div>
  );
}

/**
 * 画面の 見本（作り物の 社内の お知らせの 画面）。
 * glow = 「どこ？」の 候補 3つを 光らせる。button = 足した ボタンの 場所。onButton = ボタンを 押せる。form = 書く 画面を 出す。
 */
function Portal({
  glow = false,
  button,
  onButton,
  form = false,
}: {
  glow?: boolean;
  button?: string | null;
  onButton?: () => void;
  form?: boolean;
}) {
  const p = IRAI.portal;
  const spot = (id: string) => p.spots.find((s) => s.id === id);
  const btn = (at: string) =>
    button === at ? (
      <button
        type="button"
        className={`pop rounded-lg px-3 py-1 text-base font-extrabold text-white shadow ${onButton ? "animate-pulse" : ""}`}
        style={{ background: onButton ? CYAN : "#2f6fb5" }}
        disabled={!onButton}
        onClick={onButton}
        data-testid={`irai-portal-button-${at}`}
      >
        <RubyText text={p.button} />
      </button>
    ) : null;
  const glowAt = (at: string) =>
    glow ? (
      <span
        className="hint-wiggle inline-flex items-center gap-1 rounded-full border-2 border-dashed border-[#e0a21c] bg-[#fff6d8] px-2 text-sm font-extrabold text-[#8a5a00]"
        data-testid={`irai-spot-${at}`}
      >
        ？ <RubyText text={spot(at)?.label ?? ""} />
      </span>
    ) : null;
  return (
    <div
      className="relative overflow-hidden rounded-xl border-2 border-[#c9d3df] bg-white shadow-sm"
      data-testid="irai-portal"
    >
      {/* ブラウザの 上の 帯 */}
      <div className="flex items-center gap-1.5 bg-[#e6e9ee] px-2 py-1">
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
          <span key={c} className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
        ))}
        <span className="ml-2 rounded bg-white px-2 text-xs font-bold text-[#57606a]">
          portal.local/news
        </span>
      </div>
      <div className="grid grid-cols-[4.5rem_1fr]">
        {/* 左の メニュー */}
        <div className="flex flex-col items-center gap-2 bg-[#2f4a6b] py-3 text-xl">
          <span aria-hidden>🏠</span>
          <span aria-hidden className="rounded-lg bg-white/25 px-1">
            📢
          </span>
          <span aria-hidden>📅</span>
          {glowAt("hidari")}
          {btn("hidari")}
        </div>
        <div className="flex min-h-[13rem] flex-col gap-1.5 p-3">
          <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#e6e9ee] pb-1.5">
            <span className="text-xl font-extrabold">
              📢 <RubyText text={p.title} />
            </span>
            <span className="ml-auto flex items-center gap-2">
              {glowAt("migiue")}
              {btn("migiue")}
            </span>
          </div>
          {p.items.map((it, i) => (
            <p
              key={it}
              className="flex items-center gap-2 rounded-lg bg-[#f6f8fa] px-2 text-base font-bold"
            >
              <span className="text-sm text-[#57606a]">{`4/${1 + i}`}</span>
              <RubyText text={it} />
            </p>
          ))}
          <div className="mt-auto flex items-center gap-2 pt-1">
            {glowAt("shita")}
            {btn("shita")}
          </div>
        </div>
      </div>
      {form && (
        <div
          className="pop absolute inset-x-6 top-10 bottom-4 flex flex-col gap-2 rounded-xl border-2 border-[#2f6fb5] bg-white p-3 shadow-xl"
          data-testid="irai-portal-form"
        >
          <p className="text-lg font-extrabold">
            ✏️ <RubyText text={p.form} />
          </p>
          <span className="h-7 rounded-lg border-2 border-[#d0d7de]" />
          <span className="h-14 rounded-lg border-2 border-[#d0d7de]" />
          <span className="self-end rounded-lg bg-[#1f883d] px-4 py-1 text-sm font-extrabold text-white">
            OK
          </span>
        </div>
      )}
    </div>
  );
}

/** 依頼メモ（チケットの 形。4つの 欄）。row で 欄の 右側を 決める。 */
function MemoCard({
  row,
  onRow,
  selected,
  marks = {},
  stamp,
  side,
  followUp,
}: {
  row: (id: IraiFieldId) => React.ReactNode;
  /** 行の 右の 外に 置く 物（🔊。行の ボタンの 中に ボタンを 入れない）。 */
  side?: (id: IraiFieldId) => React.ReactNode;
  followUp?: (id: IraiFieldId) => React.ReactNode;
  onRow?: (id: IraiFieldId) => void;
  selected?: IraiFieldId | null;
  marks?: Partial<Record<IraiFieldId, "ok" | "ng">>;
  stamp?: boolean;
}) {
  return (
    <div
      className="relative rounded-2xl border-2 border-[#c9a36a] bg-[#fffaf0] p-3 shadow-sm"
      data-testid="irai-memo"
    >
      <p className="mb-2 flex items-center gap-2 text-lg font-extrabold text-[#7a5418]">
        📋 <RubyText text={t("irai.memoTitle")} />
        <span className="text-sm font-bold text-[#8c7a5e]">#9</span>
      </p>
      <ul className="flex flex-col gap-2">
        {IRAI.fields.map((f) => {
          const mark = marks[f.id];
          const on = selected === f.id;
          const inner = (
            <>
              <span aria-hidden className="hidden shrink-0 text-2xl sm:inline">
                {FIELD_ICON[f.id]}
              </span>
              <span className="w-16 shrink-0 text-left text-base font-extrabold break-words text-[#7a5418] sm:w-28">
                <RubyText text={f.label} />
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-left break-words">
                {row(f.id)}
              </span>
              {mark && (
                <span
                  className="text-xl font-extrabold"
                  style={{ color: mark === "ok" ? GREEN : RED }}
                  data-testid={`irai-mark-${f.id}`}
                >
                  {mark === "ok" ? "✓" : "✕"}
                </span>
              )}
            </>
          );
          const cls = `flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-xl border-2 px-2 py-1 ${
            mark === "ng"
              ? "border-[#e0a49c] bg-[#fdf0ee]"
              : on
                ? "border-[#1aa6c9] bg-[#e8f8fd]"
                : "border-[#ead9bb] bg-white"
          }`;
          return (
            <li key={f.id} className="min-w-0" data-hint-target={`irai-field-${f.id}`}>
              <div className="flex items-center gap-1.5">
                {onRow ? (
                  <button
                    type="button"
                    className={`${cls} transition hover:-translate-y-0.5 ${on ? "ring-2 ring-[#1aa6c9]" : ""}`}
                    onClick={() => onRow(f.id)}
                    aria-pressed={on}
                    data-testid={`irai-field-${f.id}`}
                  >
                    {inner}
                  </button>
                ) : (
                  <div className={cls} data-testid={`irai-field-${f.id}`}>
                    {inner}
                  </div>
                )}
                {side?.(f.id)}
              </div>
              {followUp?.(f.id)}
            </li>
          );
        })}
      </ul>
      {stamp && <Stamp text={t("irai.ready")} testid="irai-ready" />}
    </div>
  );
}

/** 欄に 置く「？」の 札。 */
function HatenaTag() {
  return (
    <span className="pop inline-grid h-9 w-9 shrink-0 rotate-[-6deg] place-items-center rounded-lg bg-[#e0a21c] text-xl font-extrabold text-white shadow">
      ？
    </span>
  );
}

// ── kiku: 依頼を 聞く ──

function Kiku({ onDone }: { onDone: () => void }) {
  const [heard, setHeard] = useState(false);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<number | null>(null);
  const stopReading = useRef<ReturnType<typeof speakJa>>(undefined);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
      stopReading.current?.();
    },
    [],
  );
  const showRequest = () => {
    playSfx("click");
    setHeard(true);
  };
  const listen = () => {
    playSfx("click");
    setPlaying(true);
    const done = () => {
      setPlaying(false);
      setHeard(true);
    };
    // 声が 出ない 端末でも 止まらない ように、少し たったら 字を 出す
    timer.current = window.setTimeout(done, 6000);
    stopReading.current = speakJa(IRAI.request, {
      who: "hendy",
      onEnd: () => {
        if (timer.current) window.clearTimeout(timer.current);
        done();
      },
    });
  };
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-start gap-3">
          <Avatar who="hendy" />
          <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border-2 border-[#cddcf0] bg-white p-3">
            <p className="text-sm font-extrabold text-[#2f5f8f]">
              <RubyText text={t("speaker.hendy")} />
            </p>
            {heard ? (
              <p
                className="glow-in text-xl leading-[2.3] font-extrabold"
                data-testid="irai-request"
              >
                <GlossText text={IRAI.request} />
              </p>
            ) : (
              <p
                aria-hidden
                className={`text-3xl font-extrabold tracking-widest text-[#b8c6d8] ${playing ? "animate-pulse" : ""}`}
              >
                • • • • •
              </p>
            )}
          </div>
        </div>
        {!playing && heard ? (
          <SpeakButton text={IRAI.request} who="hendy" className="self-start" />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-primary min-h-12 px-5 text-lg"
              onClick={listen}
              disabled={playing}
              data-testid="irai-listen"
            >
              🔊 <RubyText text={t("irai.listen")} />
            </button>
            {!heard && (
              <button
                type="button"
                className="btn btn-ghost min-h-12 px-4 text-lg"
                onClick={showRequest}
                data-testid="irai-read-request"
              >
                <RubyText text={t("irai.readRequest")} />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <Portal />
        {heard && <NextButton onDone={onDone} />}
      </div>
    </div>
  );
}

/** 前の 結果は 取って おくが、直した 欄には 再チェックまで 〇・✕を つけない。 */
function CheckedFieldHelp({
  miss,
  changed,
  answer,
}: {
  miss: FieldMiss;
  changed: boolean;
  answer?: string;
}) {
  return (
    <div
      className="mt-1 rounded-lg border border-[#e2c4a6] bg-white px-3 py-1.5 text-base leading-loose font-bold text-[#63401a]"
      data-testid={"irai-field-help-" + miss.field}
    >
      <p>
        {changed && <RubyText text={t("irai.lastCheck")} />} <RubyText text={miss.text} />
      </p>
      {answer && (
        <details>
          <summary className="min-h-10 cursor-pointer text-[#2f5f8f]">
            <RubyText text={t("irai.readAnswer")} />
          </summary>
          <p
            className="border-t border-[#ead9bb] py-1"
            data-testid={"irai-field-answer-" + miss.field}
          >
            <GlossText text={answer} />
          </p>
        </details>
      )}
    </div>
  );
}

// ── hatena: 足りない 所を さがす ──

function Hatena({ onDone }: { onDone: () => void }) {
  const [placed, setPlaced] = useState<Set<IraiFieldId>>(() => new Set());
  const [checked, setChecked] = useState<{
    placed: ReadonlySet<IraiFieldId>;
    result: ReturnType<typeof judgeHatena>;
  } | null>(null);
  const fb = checked?.result;
  const ok = fb?.ok === true;
  const toggle = (id: IraiFieldId) => {
    if (ok) return;
    playSfx("click");
    setPlaced((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const check = () => {
    const r = judgeHatena(placed);
    setChecked({ placed, result: r });
    playSfx(r.ok ? "ok" : "ng");
    if (r.ok) useIrai.setState({ hatena: true });
  };
  const marks: Partial<Record<IraiFieldId, "ok" | "ng">> = {};
  const changed = (id: IraiFieldId) => checked?.placed.has(id) !== placed.has(id);
  const edited = checked !== null && IRAI.fields.some((f) => changed(f.id));
  if (fb)
    for (const f of IRAI.fields) {
      if (!changed(f.id)) marks[f.id] = fb.misses.some((x) => x.field === f.id) ? "ng" : "ok";
    }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <RequestQuote />
        <Portal glow={!ok} />
        {!ok && <HintLadder ladder={IRAI.hatena.ladder} />}
      </div>
      <div className="relative flex min-w-0 flex-col gap-3">
        <MemoCard
          onRow={ok ? undefined : toggle}
          marks={marks}
          followUp={(id) => {
            const miss = fb?.misses.find((x) => x.field === id);
            return miss ? <CheckedFieldHelp miss={miss} changed={changed(id)} /> : null;
          }}
          row={(id) => {
            const f = fieldOf(id);
            return (
              <>
                {f.draft ? (
                  <span className="text-lg font-bold">
                    <RubyText text={f.draft} />
                  </span>
                ) : (
                  <span className="h-1 flex-1 border-b-2 border-dashed border-[#d9c7a6]" />
                )}
                {placed.has(id) && <HatenaTag />}
              </>
            );
          }}
        />
        {fb && (
          <Feedback
            ok={fb.ok}
            text={fb.ok ? IRAI.hatena.ok : t(edited ? "irai.checkAgain" : "irai.wrongLook")}
          />
        )}
        {!ok && (
          <button
            type="button"
            className="btn btn-primary min-h-12 self-end px-6 text-lg"
            disabled={placed.size === 0}
            onClick={check}
            data-testid="irai-check"
          >
            <RubyText text={t("irai.check")} />
          </button>
        )}
        {ok && (
          <>
            <Confetti />
            <NextButton onDone={onDone} />
          </>
        )}
      </div>
    </div>
  );
}

// ── memo: 依頼メモを うめる ──

function Memo({ onDone }: { onDone: () => void }) {
  const [slots, setSlots] = useState<Partial<Record<IraiFieldId, string>>>({});
  const [sel, setSel] = useState<IraiFieldId | null>(MEMO_FIELDS[0] ?? null);
  const [checked, setChecked] = useState<{
    slots: typeof slots;
    result: ReturnType<typeof judgeMemo>;
  } | null>(null);
  const fb = checked?.result;
  const ok = fb?.ok === true;
  const used = new Set(Object.values(slots));
  const full = MEMO_FIELDS.every((f) => slots[f]);

  const pickRow = (id: IraiFieldId) => {
    if (ok || !MEMO_FIELDS.includes(id)) return;
    playSfx("click");
    setSel(id);
  };
  const pickChip = (chipId: string) => {
    if (ok) return;
    playSfx("click");
    const target = sel ?? MEMO_FIELDS.find((f) => !slots[f]) ?? null;
    if (!target) return;
    const next = { ...slots };
    // 同じ 札が ほかの 欄に あれば はずす
    for (const f of MEMO_FIELDS) if (next[f] === chipId) delete next[f];
    next[target] = chipId;
    setSlots(next);
    setSel(MEMO_FIELDS.find((f) => !next[f]) ?? null);
  };
  const check = () => {
    const r = judgeMemo(slots, t("irai.wrongField"));
    setChecked({ slots, result: r });
    playSfx(r.ok ? "ok" : "ng");
    if (r.ok) useIrai.setState({ memo: true });
  };
  const marks: Partial<Record<IraiFieldId, "ok" | "ng">> = {};
  const changed = (id: IraiFieldId) => checked?.slots[id] !== slots[id];
  const edited = checked !== null && MEMO_FIELDS.some(changed);
  if (fb)
    for (const f of MEMO_FIELDS) {
      if (!changed(f)) marks[f] = fb.misses.some((x) => x.field === f) ? "ng" : "ok";
    }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="relative flex min-w-0 flex-col gap-3">
        <MemoCard
          onRow={ok ? undefined : pickRow}
          selected={ok ? null : sel}
          marks={marks}
          stamp={ok}
          followUp={(id) => {
            const miss = fb?.misses.find((x) => x.field === id);
            return miss ? (
              <CheckedFieldHelp miss={miss} changed={changed(id)} answer={fieldOf(id).answer} />
            ) : null;
          }}
          row={(id) => {
            const f = fieldOf(id);
            if (f.known)
              return (
                <span className="text-lg font-bold">
                  <RubyText text={f.draft ?? ""} />
                </span>
              );
            const chip = IRAI.memo.chips.find((c) => c.id === slots[id]);
            return (
              <>
                {chip ? (
                  <span className="pop max-w-full min-w-0 rounded-lg bg-[#fff1c9] px-2 text-lg font-extrabold">
                    <RubyText text={chip.text} />
                  </span>
                ) : (
                  <HatenaTag />
                )}
              </>
            );
          }}
          side={(id) => {
            // ヘンディさんの 答えを もう一度 聞く
            const answer = fieldOf(id).answer;
            return answer ? (
              <SpeakButton text={answer} who="hendy" variant="icon" testid={`irai-answer-${id}`} />
            ) : (
              <span className="w-8 shrink-0" />
            );
          }}
        />
        {ok && <Confetti />}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap gap-2" data-testid="irai-chips">
          {IRAI.memo.chips.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`min-h-12 rounded-xl border-2 border-[#e0c68e] bg-white px-3 text-lg font-extrabold shadow-sm transition hover:-translate-y-0.5 disabled:opacity-40 ${used.has(c.id) ? "opacity-40" : ""}`}
              disabled={ok}
              onClick={() => pickChip(c.id)}
              data-testid={`irai-chip-${c.id}`}
            >
              {FIELD_ICON[c.field]} <RubyText text={c.text} />
            </button>
          ))}
        </div>
        <GlossChips texts={IRAI.memo.chips.map((c) => c.text)} />
        {fb && (
          <Feedback
            ok={fb.ok}
            text={fb.ok ? IRAI.memo.ok : t(edited ? "irai.checkAgain" : "irai.wrongLook")}
          />
        )}
        {!ok && (
          <button
            type="button"
            className="btn btn-primary min-h-12 self-end px-6 text-lg"
            disabled={!full}
            onClick={check}
            data-testid="irai-check"
          >
            <RubyText text={t("irai.check")} />
          </button>
        )}
        {ok && <NextButton onDone={onDone} />}
      </div>
    </div>
  );
}

// ── tanaka: 田中さんの 話 ──

function Tanaka({ onDone }: { onDone: () => void }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div
        className="overflow-hidden rounded-xl border-2 border-[#d0d7de] bg-white"
        data-testid="irai-tanaka-log"
      >
        <p className="bg-[#1b2a5c] px-3 py-1 text-base font-extrabold text-white">
          # portal-dev · <RubyText text={t("irai.lastMonth")} />
        </p>
        <ol className="flex flex-col gap-2 p-3">
          {IRAI.tanaka.log.map((l, i) => (
            <li key={i} className="flex items-start gap-2">
              {l.who === "hendy" ? (
                <Avatar who="hendy" />
              ) : (
                <span
                  aria-hidden
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#57606a] text-xl font-extrabold text-white"
                >
                  T
                </span>
              )}
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#57606a]">
                  <RubyText text={t(`speaker.${l.who}` as UiKey)} />
                </p>
                <p className="text-lg leading-[2.1] font-bold">
                  <GlossText text={l.text} />
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <LoginMock />
        <NextButton onDone={onDone} />
      </div>
    </div>
  );
}

/** 田中さんが 作った ログインの 画面（ボタンは 下。ほしかった のは 上）。 */
function LoginMock() {
  return (
    <div
      className="relative flex flex-col items-center gap-2 rounded-xl border-2 border-[#c9d3df] bg-[#f6f8fa] p-4"
      data-testid="irai-tanaka-mock"
    >
      <span className="w-full rounded-lg border-2 border-dashed border-[#2d9b5a] py-1 text-center text-2xl font-extrabold text-[#2d9b5a]">
        ？
      </span>
      <span className="text-2xl">🔐</span>
      <span className="h-6 w-3/4 rounded border-2 border-[#d0d7de] bg-white" />
      <span className="h-6 w-3/4 rounded border-2 border-[#d0d7de] bg-white" />
      <span className="rounded-lg bg-[#2f6fb5] px-4 py-1 text-sm font-extrabold text-white">
        Login
      </span>
      <span className="relative mt-3 rounded-lg bg-[#7a8796] px-4 py-1 text-sm font-extrabold text-white">
        ＋
        <span className="absolute -top-3 -right-4 text-2xl font-extrabold" style={{ color: RED }}>
          ✕
        </span>
      </span>
    </div>
  );
}

// ── ai: AI に たのむ ──

type AiPhase = "pick" | "working" | "result" | "done";

function Ai({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<AiPhase>("pick");
  const [given, setGiven] = useState<"short" | "memo" | null>(null);
  const [tried, setTried] = useState<Set<"short" | "memo">>(() => new Set());
  const nickname = useGame((s) => s.profile.nickname);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );
  const give = (what: "short" | "memo") => {
    playSfx("click");
    setGiven(what);
    setTried((p) => new Set(p).add(what));
    setPhase("working");
    timer.current = window.setTimeout(() => {
      setPhase("result");
      playSfx(what === "memo" ? "ok" : "ng");
      useIrai.setState({ ai: what });
    }, 1100);
  };
  const right = given === "memo";
  const card = (what: "short" | "memo") => {
    const miss = tried.has(what) && what === "short";
    return (
      <button
        type="button"
        className={`flex min-w-0 flex-1 flex-col gap-2 rounded-2xl border-[3px] bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 disabled:hover:translate-y-0 ${
          miss ? "border-[#e0a49c] opacity-60" : "border-[#9fd6e6]"
        }`}
        disabled={phase !== "pick" || miss}
        onClick={() => give(what)}
        data-testid={`irai-ai-${what}`}
      >
        <span className="text-lg font-extrabold" style={{ color: BAND }}>
          {what === "short" ? "💬" : "📋"}{" "}
          <RubyText text={t(what === "short" ? "irai.ai.short" : "irai.ai.memo")} />
          {miss && <span style={{ color: RED }}> ✕</span>}
        </span>
        {what === "short" ? (
          <span className="text-lg leading-[2.1] font-bold break-keep">
            <RubyText text={IRAI.request} />
          </span>
        ) : (
          <span className="flex flex-col">
            {IRAI.fields.map((f) => (
              <span key={f.id} className="text-base leading-[2.1] font-bold">
                {FIELD_ICON[f.id]}{" "}
                <RubyText text={f.known ? (f.draft ?? "") : (rightChip(f.id)?.text ?? "")} />
              </span>
            ))}
          </span>
        )}
      </button>
    );
  };
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-base leading-loose font-bold" data-testid="irai-ai-local-only">
          <RubyText text={t("irai.ai.localOnly")} />
        </p>
        <div className="flex flex-wrap gap-3 [&>button]:basis-44">
          {card("short")}
          {card("memo")}
        </div>
        <GlossChips texts={[IRAI.request, ...IRAI.fields.map((f) => f.draft)]} />
        {phase === "working" && (
          <p className="animate-pulse text-lg font-extrabold" data-testid="irai-ai-working">
            🤖 <RubyText text={t("irai.ai.working")} />
          </p>
        )}
        {(phase === "result" || phase === "done") && given && (
          <>
            <div className="pop flex items-start gap-2 rounded-xl bg-[#f1ecfc] p-2">
              <span aria-hidden className="text-3xl">
                🤖
              </span>
              <p className="text-lg leading-[2.1] font-bold" data-testid="irai-ai-say">
                <RubyText text={right ? IRAI.ai.right : IRAI.ai.wrong} />
              </p>
            </div>
            <Feedback ok={right} text={right ? IRAI.ai.ok : IRAI.ai.ng} />
            {!right && (
              <button
                type="button"
                className="btn btn-primary min-h-12 self-end px-6 text-lg"
                onClick={() => {
                  playSfx("click");
                  setPhase("pick");
                  setGiven(null);
                }}
                data-testid="irai-ai-again"
              >
                <RubyText text={t("irai.ai.again")} />
              </button>
            )}
          </>
        )}
      </div>
      <div className="relative flex min-w-0 flex-col gap-3">
        <Portal
          button={
            phase === "result" || phase === "done" ? (right ? IRAI.portal.right : "shita") : null
          }
          onButton={
            phase === "result" && right
              ? () => {
                  playSfx("ok");
                  setPhase("done");
                }
              : undefined
          }
          form={phase === "done"}
        />
        {phase === "done" && (
          <>
            <Stamp text={IRAI.ai.done} testid="irai-ai-done" />
            <Confetti />
            <p className="text-lg font-extrabold" style={{ color: GREEN }}>
              <RubyText text={t("irai.ai.praise", { name: nickname || t("ticket.you") })} />
            </p>
            <AiTransferPractice />
            <NextButton onDone={onDone} />
          </>
        )}
      </div>
    </div>
  );
}

/** 選んだ 人だけの 追加練習。入力は この 画面だけで、通信・採点・進級条件に 使わない。 */
function AiTransferPractice() {
  return (
    <details
      className="rounded-xl border-2 border-[#cddcf0] bg-white p-3"
      data-testid="irai-ai-practice"
    >
      <summary className="cursor-pointer text-lg font-extrabold text-[#2f5f8f]">
        <RubyText text={t("irai.ai.practice.title")} />
      </summary>
      <p className="mt-2 text-base leading-loose font-bold">
        <GlossText text={t("irai.ai.practice.case")} />
      </p>
      <label className="mt-2 block text-base leading-loose font-bold">
        <GlossText text={t("irai.ai.practice.ask")} />
        <textarea
          rows={2}
          className="w-full rounded-lg border-2 border-[#9cb4ce] bg-white p-2 text-base"
          data-testid="irai-ai-practice-text"
        />
      </label>
      <p className="text-sm leading-loose font-bold">
        <RubyText text={t("irai.ai.practice.local")} />
      </p>
      <details className="mt-1 text-base leading-loose font-bold">
        <summary className="cursor-pointer text-[#2f5f8f]">
          <RubyText text={t("irai.ai.practice.readExample")} />
        </summary>
        <p data-testid="irai-ai-practice-example">
          <GlossText text={t("irai.ai.practice.example")} />
        </p>
      </details>
    </details>
  );
}

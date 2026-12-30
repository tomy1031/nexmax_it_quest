import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { MarineStep } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import {
  commas,
  judgeSort,
  MARINE,
  MARINE_STUCK_AFTER,
  marineWork,
  readMarineNumber,
  canOpenLater,
  sortModel,
  sortSummary,
  useMarine,
  useMarineLive,
  type Placed,
} from "@/lib/marine";
import { logMarine } from "@/lib/marine-log";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { KikiMemo } from "@/ui/hud/KikiMemo";
import { MarineMihon } from "@/ui/hud/MarineMihon";
import {
  MarineAsk,
  MarineBtn,
  MarineFoot,
  MarineLead,
  MarineModel,
  MarineVerdict,
  WriteBox,
  type MarineV,
} from "@/ui/hud/MarineParts";
import { MarineLeft } from "@/ui/hud/marine-left";
import { MarinePoker } from "@/ui/hud/MarinePoker";
import { MarineDoc, MarineView } from "@/ui/hud/MarineViews";
import { GlossChips } from "@/ui/GlossChips";
import { EmojiText } from "@/ui/EmojiPic";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";

/**
 * 受託：要件定義の 後半と 見積もりの 作業の 画面（台本の panel "marine"、mode は content/marine.json の works の id。
 * docs/design/19_案件の構成.md §19・§20）。左に 資料（自分が 書いた 物から 作る）、右に する ことを 1つずつ。
 * - 判定は ぼかさない（正解・不正解を 書き、次に する ことを 1つ 添える）。何回でも やり直せる。
 * - 3回 うまく いかない 時は、見本を 見せて「つぎへ」を 出す（授業を 止めない）。記録には そのまま 残す。
 * - 3D の 板（src/stages/juta/MarineBoard.tsx）は useMarineLive と 保存を 読んで 同じ 物を 出す。
 */
export function MarinePanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const work = marineWork(mode);
  const [i, setI] = useState(0);
  const step = work.steps[i]!;
  // 最後が「見る」だけの 手順か、印を 押す 手順なら、そこで できあがり（できた 物を そのまま 見せる）
  const finished = step.kind === "show" && (i === work.steps.length - 1 || Boolean(step.stamp));
  useEffect(() => {
    if (finished && work.gives) useMarine.getState().give(work.gives);
  }, [finished, work]);
  const next = () => {
    if (i + 1 < work.steps.length) {
      setI(i + 1);
      return;
    }
    if (work.gives) useMarine.getState().give(work.gives);
    useMarineLive.setState({ sort: null });
    onDone();
  };
  return (
    <div
      className="pop text-ink laptop flex max-h-[var(--panel-h)] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="marine"
      data-mode={work.id}
      data-step={step.id}
    >
      <PanelHead icon={work.icon} title={work.title}>
        <span className="ml-auto shrink-0 rounded-full bg-white/20 px-3.5 py-0.5 text-lg font-extrabold whitespace-nowrap">
          {i + 1} / {work.steps.length}
        </span>
      </PanelHead>
      <Step key={`${work.id}:${step.id}`} work={work.id} step={step} onNext={next} />
    </div>
  );
}

/** 1つの 手順（生活の ステージの 作業 KurashiPanel でも 使う。左の 資料は MarineLeft で 替えられる）。 */
export function Step({
  work,
  step,
  onNext,
}: {
  work: string;
  step: MarineStep;
  onNext: () => void;
}) {
  switch (step.kind) {
    case "quiz":
      return <Quiz work={work} step={step} onNext={onNext} />;
    case "sort":
      return <Sort work={work} step={step} onNext={onNext} />;
    case "write":
      return <Write work={work} step={step} onNext={onNext} />;
    case "number":
      return <NumberIn work={work} step={step} onNext={onNext} />;
    case "show":
      return <Show step={step} onNext={onNext} />;
    case "mihon":
      return <MarineMihon work={work} step={step} onNext={onNext} />;
    case "poker":
      return <MarinePoker work={work} step={step} onNext={onNext} />;
  }
}

type Of<K extends MarineStep["kind"]> = Extract<MarineStep, { kind: K }>;
interface P<K extends MarineStep["kind"]> {
  work: string;
  step: Of<K>;
  onNext: () => void;
}

/** 箱が 4つ ある 分け方か（はじめの 箱を 低くして、PC で 4つとも 見える ように する）。 */
const hasFour = (step: Of<"sort">) => step.columns.filter((c) => !c.later).length >= 4;
/** 右を 広く する 分け方か（カードを 横に 2まい 並べて、置く 箱が 下の 帯に かくれない ように する）。 */
const isWide = (step: MarineStep) =>
  step.kind === "sort" && (hasFour(step) || (Boolean(step.doc) && step.cards.length >= 5));

/** 左に 資料、右に する こと。資料が 無い 手順は 1つの 列。 */
function Frame({ step, children }: { step: MarineStep; children: React.ReactNode }) {
  const other = useContext(MarineLeft);
  const left = other ? (
    other(step)
  ) : step.doc ? (
    <MarineDoc id={step.doc} />
  ) : step.listen ? (
    <KikiMemo id={step.listen} />
  ) : step.view ? (
    <MarineView id={step.view} />
  ) : null;
  return (
    <div
      className={`grid min-h-0 flex-1 grid-cols-1 overflow-y-auto ${left ? `lg:overflow-hidden ${isWide(step) ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3.1fr)]" : "lg:grid-cols-2"}` : ""}`}
    >
      {left && (
        <section className="pretty-scroll px-4 pt-3 pb-5 lg:min-h-0 lg:overflow-y-auto">
          {left}
        </section>
      )}
      <section className="pretty-scroll flex flex-col gap-2.5 px-4 pt-3 pb-4 lg:min-h-0 lg:overflow-y-auto">
        {children}
      </section>
    </div>
  );
}

// ── 読む 確認 ──

function Quiz({ work, step, onNext }: P<"quiz">) {
  const [v, setV] = useState<MarineV | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [fails, setFails] = useState(0);
  const pick = (i: number) => {
    if (v?.ok) return;
    const ok = i === step.answer;
    const o = step.options[i]!;
    logMarine("choice", `${work}:${step.id}`, step.ask, o.text, ok);
    setPicked(i);
    setV({ ok, text: ok ? step.ok : (o.fix ?? step.fix) });
    if (!ok) setFails((n) => n + 1);
    playSfx(ok ? "ok" : "ng");
  };
  const stuck = !v?.ok && fails >= MARINE_STUCK_AFTER;
  return (
    <>
      <MarineLead text={step.lead} done={v?.ok} />
      <Frame step={step}>
        <MarineAsk text={step.ask} />
        {step.options.map((o, i) => (
          <button
            key={o.text}
            type="button"
            className={`pick-card px-5 text-left text-lg leading-[1.9] ${picked === i && v ? (v.ok ? "border-[#3fb58a] bg-[#e2f6ea]" : "border-[#e0705c] bg-[#ffe9e4]") : ""}`}
            onClick={() => pick(i)}
            data-testid={`marine-option-${i}`}
          >
            <RubyText text={o.text} />
          </button>
        ))}
        <GlossChips texts={step.options.map((o) => o.text)} ask={step.ask} />
        {v && <MarineVerdict {...v} />}
        {stuck && <MarineModel text={step.options[step.answer]!.text} />}
        <MarineFoot>
          {step.ladder && !v?.ok && <HintLadder ladder={step.ladder} />}
          {(v?.ok || stuck) && <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />}
        </MarineFoot>
      </Frame>
    </>
  );
}

// ── カードを 列に 分ける ──

function Sort({ work, step: raw, onNext }: P<"sort">) {
  // compare の ある 分け方: 1回目は 資料を 出さないで、自分で 考える。決めた あとに 資料と 比べて 直す
  const [compared, setCompared] = useState(false);
  const step = useMemo(
    () => (raw.compare && !compared ? { ...raw, doc: undefined } : raw),
    [raw, compared],
  );
  const key = `${work}:${step.id}`;
  const [placed, setPlaced] = useState<Placed>({});
  const [sel, setSel] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, "ok" | "ng"> | null>(null);
  const [v, setV] = useState<MarineV | null>(null);
  const [fails, setFails] = useState(0);
  const [done, setDone] = useState(false);
  // はじめは 出さない 列（置けない カードだけに なってから、学生が ボタンで 出す）
  const later = step.columns.find((c) => c.later)?.later;
  const [opened, setOpened] = useState(false);
  const columns = opened ? step.columns : step.columns.filter((c) => !c.later);
  const openLater = () => {
    if (!later) return;
    const ok = canOpenLater(step, placed);
    if (ok) {
      setOpened(true);
      setMarks(null);
    }
    logMarine("choice", `${key}:later`, step.lead, later.button, ok);
    setV({ ok, text: ok ? later.ok : later.early });
    playSfx(ok ? "ok" : "ng");
  };
  // 画面が 小さい 時: 結果と「つぎへ」が 見える 所まで 動かす
  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (v) foot.current?.scrollIntoView({ block: "nearest" });
  }, [v]);
  // 3D の 板にも 同じ 様子を 出す
  useEffect(() => {
    useMarineLive.setState({ sort: { key, placed } });
  }, [key, placed]);

  const drop = (col: string) => {
    if (!sel || done) return;
    setPlaced((p) => ({ ...p, [sel]: col }));
    setSel(null);
    setMarks(null);
    setV(null);
    playSfx("card");
  };
  const decide = () => {
    const r = judgeSort(step, placed);
    if (r.missing) return;
    logMarine("choice", key, step.lead, sortSummary(step, placed), r.ok);
    setCompared(true);
    // どの 箱でも よい 分け方（自分の 考えを 出す だけ）には、○を 付けない
    setMarks(step.cards.every((c) => c.to.length === step.columns.length) ? null : r.marks);
    if (r.ok) {
      useMarine.getState().setSort(key, placed);
      setDone(true);
      setV({ ok: true, text: step.ok });
      playSfx("ok");
    } else {
      setFails((n) => n + 1);
      setV({
        ok: false,
        text: r.allIn
          ? t("marine.allIn", { who: r.allIn.who, text: r.allIn.text })
          : raw.compare && !compared
            ? raw.compare
            : r.fix,
      });
      playSfx("ng");
    }
  };
  /** 3回 うまく いかない 時: 見本の 置き方を 見せて 先へ。 */
  const model = () => {
    const m = sortModel(step);
    setOpened(true);
    setPlaced(m);
    setMarks(judgeSort(step, m).marks);
    useMarine.getState().setSort(key, m);
    setDone(true);
    setV({ ok: true, text: t("marine.sortModel") });
  };
  const pool = step.cards.filter((c) => !placed[c.id]);
  // 箱が 4つ 横に ならぶ 時（PC）は 1つが 細いので、置いた カードは 絵と 字を 同じ 行に する
  const slim = (id: string) => hasFour(step) && Boolean(placed[id]);
  const card = (c: (typeof step.cards)[number]) => (
    <button
      key={c.id}
      type="button"
      aria-pressed={sel === c.id}
      className={`pick-card items-center gap-2 px-2.5 pt-1.5 pb-1 text-left text-base leading-[1.7] ${placed[c.id] ? "max-sm:flex-col max-sm:items-start max-sm:gap-0" : ""} ${slim(c.id) ? "lg:block lg:px-2 lg:leading-[1.6]" : ""} ${marks?.[c.id] === "ng" ? "border-[#e0705c] bg-[#ffe9e4]" : marks?.[c.id] === "ok" ? "border-[#3fb58a] bg-[#e2f6ea]" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        if (!done) setSel(sel === c.id ? null : c.id);
      }}
      data-testid={`marine-card-${c.id}`}
      data-mark={marks?.[c.id] ?? ""}
    >
      <span
        aria-hidden
        className={`shrink-0 text-[1.7rem] leading-none ${slim(c.id) ? "lg:mr-1 lg:text-xl" : ""}`}
      >
        <EmojiText text={c.icon} />
      </span>
      <span className="pt-1">
        {marks?.[c.id] === "ng" ? "✕ " : marks?.[c.id] === "ok" ? "○ " : ""}
        <RubyText text={c.text} />
      </span>
    </button>
  );
  return (
    <>
      <MarineLead text={step.lead} done={done} />
      <Frame step={step}>
        {!done && pool.length > 0 && (
          <div
            className="cream-box flex flex-wrap gap-2 rounded-[var(--r-box)] p-2.5"
            data-testid="marine-pool"
          >
            <p className="w-full px-1 text-base leading-[1.8] font-extrabold text-[#5c463a]">
              <RubyText text={t(sel ? "marine.pickCol" : "marine.pickCard")} />
            </p>
            {pool.map(card)}
          </div>
        )}
        {later && !opened && !done && (
          <button
            type="button"
            className="btn btn-sub self-start px-5 pt-2.5 pb-1.5 text-base leading-snug"
            onClick={openLater}
            data-testid="marine-later"
          >
            <BtnIcon name="clock" /> <RubyText text={later.button} />
          </button>
        )}
        <div
          className={`grid gap-2.5 ${columns.length === 3 ? "grid-cols-3" : hasFour(step) ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2"}`}
        >
          {columns.map((col) => (
            <div
              key={col.id}
              role="button"
              tabIndex={0}
              className={`relative flex cursor-pointer ${hasFour(step) ? "min-h-28 lg:min-h-18" : "min-h-28"} flex-col gap-2 rounded-[var(--r-box)] border-[3px] p-2 pb-2.5 text-left ${sel ? "border-dashed border-[#f0ae22]" : "border-transparent"}`}
              style={{ background: `color-mix(in srgb, ${col.color} 13%, #fffaf0)` }}
              onClick={() => drop(col.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter") drop(col.id);
              }}
              data-testid={`marine-col-${col.id}`}
            >
              <span
                className="rounded-full px-3 pt-2 text-center text-base leading-[1.8] font-extrabold text-white"
                style={{ background: col.color }}
              >
                <EmojiText text={col.icon} /> <RubyText text={col.label} />
              </span>
              {step.cards.filter((c) => placed[c.id] === col.id).map(card)}
              {!Object.values(placed).includes(col.id) && (
                <span
                  aria-hidden
                  className={`pointer-events-none grid flex-1 place-items-center text-4xl leading-none opacity-30 ${hasFour(step) ? "lg:hidden" : ""}`}
                >
                  <EmojiText text={col.icon} />
                </span>
              )}
            </div>
          ))}
        </div>
        <GlossChips texts={step.cards.map((c) => c.text)} />
        {v && <MarineVerdict {...v} />}
        <MarineFoot>
          {step.ladder && !done && <HintLadder ladder={step.ladder} />}
          {done ? (
            <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />
          ) : (
            <>
              <MarineBtn
                onClick={decide}
                testId="marine-check"
                label="marine.decide"
                disabled={pool.length > 0}
              />
              {fails >= MARINE_STUCK_AFTER && (
                <MarineBtn onClick={model} testId="marine-rescue" label="marine.showModel" sub />
              )}
            </>
          )}
        </MarineFoot>
        <div ref={foot} aria-hidden />
      </Frame>
    </>
  );
}

// ── 1文を 書く ──

function Write({ work, step, onNext }: P<"write">) {
  return (
    <>
      <MarineLead text={step.lead} />
      <Frame step={step}>
        <WriteBox
          id={`${work}:${step.id}`}
          ask={step.ask}
          frame={step.frame}
          hints={step.hints}
          rule={step.rule}
          ok={step.ok}
          model={step.model}
          onPass={onNext}
        >
          {step.ladder && <HintLadder ladder={step.ladder} />}
        </WriteBox>
      </Frame>
    </>
  );
}

// ── 数字を 計算して 入れる ──

function NumberIn({ work, step, onNext }: P<"number">) {
  const [text, setText] = useState("");
  const [v, setV] = useState<MarineV | null>(null);
  const [fails, setFails] = useState(0);
  const check = () => {
    const n = readMarineNumber(text);
    const ok = n === step.answer;
    logMarine("write", `${work}:${step.id}`, step.ask, text, ok);
    setV({ ok, text: ok ? step.ok : n === null ? t("marine.onlyNumber") : step.fix });
    playSfx(ok ? "ok" : "ng");
    if (!ok) setFails((x) => x + 1);
  };
  const stuck = !v?.ok && fails >= MARINE_STUCK_AFTER;
  return (
    <>
      <MarineLead text={step.lead} done={v?.ok} />
      <Frame step={step}>
        <MarineAsk text={step.ask} />
        <label className="flex items-center gap-3 px-1 py-1 text-2xl font-black">
          <input
            className="input w-64 text-right text-3xl font-black tabular-nums"
            inputMode="decimal"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (v && !v.ok) setV(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !v?.ok && text.trim()) check();
            }}
            disabled={v?.ok}
            maxLength={16}
            aria-label={step.ask}
            data-testid="marine-input"
          />
          <RubyText text={step.unit} />
        </label>
        {v && <MarineVerdict {...v} />}
        {stuck && <MarineModel text={`${step.shiki} ＝ ${commas(step.answer)}${step.unit}`} />}
        <MarineFoot>
          {step.ladder && !v?.ok && <HintLadder ladder={step.ladder} />}
          {v?.ok ? (
            <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />
          ) : (
            <>
              <MarineBtn
                onClick={check}
                testId="marine-check"
                label="youken.check"
                disabled={!text.trim()}
              />
              {stuck && <MarineBtn onClick={onNext} testId="marine-rescue" label="hud.next" sub />}
            </>
          )}
        </MarineFoot>
      </Frame>
    </>
  );
}

// ── 見る だけ ──

function Show({ step, onNext }: { step: Of<"show">; onNext: () => void }) {
  useEffect(() => {
    if (step.stamp) playSfx("ok");
  }, [step.stamp]);
  // 棒の 図は、作る 日 → 管理 → 設計 → テストの 順に のびる（3D の 板も 同じ）
  useEffect(() => {
    if (step.view !== "bou") return;
    const ids = ["make", ...MARINE.money.rates.map((r) => r.id)];
    const timers = ids.map((_, i) =>
      setTimeout(() => useMarineLive.setState({ bars: ids.slice(0, i + 1) }), 300 + i * 700),
    );
    return () => {
      timers.forEach(clearTimeout);
      useMarineLive.setState({ bars: ids });
    };
  }, [step.view]);
  return (
    <>
      <MarineLead text={step.lead} done={Boolean(step.stamp)} />
      <Frame step={step}>
        {step.stamp && (
          <p
            className="pop mx-auto my-4 rotate-[-8deg] rounded-[1.6rem] border-[6px] border-[#d2453a] px-8 pt-4 pb-1 text-4xl leading-[1.9] font-black text-[#d2453a]"
            data-testid="marine-goui"
          >
            <RubyText text={step.stamp} />
          </p>
        )}
        <p className="paper-card px-4 pt-2.5 pb-1.5 text-xl leading-[2.2] font-extrabold">
          <GlossText text={step.text} />
        </p>
        <MarineFoot>
          <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />
        </MarineFoot>
      </Frame>
    </>
  );
}

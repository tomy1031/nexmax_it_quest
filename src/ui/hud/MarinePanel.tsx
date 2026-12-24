import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { MarineStep } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import {
  commas,
  gamenList,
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
  withMine,
  type Placed,
} from "@/lib/marine";
import { logMarine } from "@/lib/marine-log";
import { t } from "@/lib/t";
import { useYoukenMemo } from "@/lib/youken";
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
import { GamenThumb, MarineDoc, MarineView, TsunagariZu } from "@/ui/hud/MarineViews";
import { GlossChips } from "@/ui/GlossChips";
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
  // 最後が「見る」だけの 手順なら、そこで できあがり（できた 物を そのまま 見せる）
  const finished = i === work.steps.length - 1 && step.kind === "show";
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
      className="pop text-ink flex max-h-[var(--panel-h)] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#e6d4b3] bg-[#fffdf8] shadow-2xl"
      data-testid="marine"
      data-mode={work.id}
      data-step={step.id}
    >
      <header className="work-head flex items-center gap-3 px-4 py-1.5 text-white">
        <span aria-hidden className="text-2xl">
          {work.icon}
        </span>
        <span className="text-lg font-extrabold">
          <RubyText text={work.title} />
        </span>
        <span className="ml-auto shrink-0 rounded-full bg-white/20 px-3 text-base font-extrabold whitespace-nowrap">
          {i + 1} / {work.steps.length}
        </span>
      </header>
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
    case "araidashi":
      return <Araidashi work={work} step={step} onNext={onNext} />;
    case "map":
      return <Tsunagu work={work} step={step} onNext={onNext} />;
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
      className={`grid min-h-0 flex-1 grid-cols-1 overflow-y-auto ${left ? "lg:grid-cols-2 lg:overflow-hidden" : ""}`}
    >
      {left && <section className="p-3 lg:min-h-0 lg:overflow-y-auto">{left}</section>}
      <section className="flex flex-col gap-2 bg-[#fffaf0] p-3 lg:min-h-0 lg:overflow-y-auto">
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
            className={`rounded-2xl border-2 px-4 pt-1.5 pb-0.5 text-left text-lg leading-[2] font-extrabold ${picked === i && v ? (v.ok ? "border-[#1f7a55] bg-[#e5f5ec]" : "border-[#a3352c] bg-[#fde8e6]") : "border-[#c9d6e3] bg-white hover:border-[#1d3a5f]"}`}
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
  // 準備で 書いた 自分の 質問の カード（だれに 聞くか）
  const memo = useYoukenMemo((s) => s.shitsumon);
  const step = useMemo(() => withMine(raw, memo), [raw, memo]);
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
    setMarks(r.marks);
    if (r.ok) {
      useMarine.getState().setSort(key, placed);
      setDone(true);
      setV({ ok: true, text: step.ok });
      playSfx("ok");
    } else {
      setFails((n) => n + 1);
      setV({
        ok: false,
        text: r.allIn ? t("marine.allIn", { who: r.allIn.who, text: r.allIn.text }) : r.fix,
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
  const card = (c: (typeof step.cards)[number]) => (
    <button
      key={c.id}
      type="button"
      className={`rounded-xl border-2 px-2 pt-2 text-left text-base leading-[1.9] font-extrabold ${marks?.[c.id] === "ng" ? "border-[#b03a2e] bg-[#fde8e6]" : marks?.[c.id] === "ok" ? "border-[#1f7a4d] bg-[#e6f6ec]" : sel === c.id ? "border-[#e08a1e] bg-[#fff3c4]" : "border-[#e2cfae] bg-white"}`}
      onClick={(e) => {
        e.stopPropagation();
        if (!done) setSel(sel === c.id ? null : c.id);
      }}
      data-testid={`marine-card-${c.id}`}
      data-mark={marks?.[c.id] ?? ""}
    >
      {marks?.[c.id] === "ng" ? "✕ " : marks?.[c.id] === "ok" ? "○ " : ""}
      {c.icon} <RubyText text={c.text} />
    </button>
  );
  return (
    <>
      <MarineLead text={step.lead} done={done} />
      <Frame step={step}>
        {!done && pool.length > 0 && (
          <div
            className="flex flex-wrap gap-1.5 rounded-2xl border-2 border-dashed border-[#d9c49a] bg-white p-2"
            data-testid="marine-pool"
          >
            <p className="w-full text-sm leading-[1.8] font-bold text-[#6e5648]">
              <RubyText text={t(sel ? "marine.pickCol" : "marine.pickCard")} />
            </p>
            {pool.map(card)}
          </div>
        )}
        {later && !opened && !done && (
          <button
            type="button"
            className="btn min-h-11 self-start border-[#7a4a9c] px-4 text-base font-extrabold"
            onClick={openLater}
            data-testid="marine-later"
          >
            🤔 <RubyText text={later.button} />
          </button>
        )}
        <div
          className="grid gap-1.5"
          style={{
            gridTemplateColumns: `repeat(${columns.length === 3 ? 3 : 2}, minmax(0, 1fr))`,
          }}
        >
          {columns.map((col) => (
            <div
              key={col.id}
              role="button"
              tabIndex={0}
              className={`flex min-h-24 cursor-pointer flex-col gap-1.5 rounded-2xl border-[3px] bg-white p-1.5 text-left ${sel ? "border-[#f0b44c]" : "border-[#d9dde3]"}`}
              onClick={() => drop(col.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter") drop(col.id);
              }}
              data-testid={`marine-col-${col.id}`}
            >
              <span
                className="rounded-lg px-2 pt-2 text-center text-base leading-[1.9] font-extrabold text-white"
                style={{ background: col.color }}
              >
                {col.icon} <RubyText text={col.label} />
              </span>
              {step.cards.filter((c) => placed[c.id] === col.id).map(card)}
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
  const grow = () => {
    const bar = step.bar;
    if (bar) useMarineLive.setState((s) => ({ bars: [...new Set([...s.bars, bar])] }));
  };
  const check = () => {
    const n = readMarineNumber(text);
    const ok = n === step.answer;
    logMarine("write", `${work}:${step.id}`, step.ask, text, ok);
    setV({ ok, text: ok ? step.ok : n === null ? t("marine.onlyNumber") : step.fix });
    playSfx(ok ? "ok" : "ng");
    if (ok) grow();
    else setFails((x) => x + 1);
  };
  const stuck = !v?.ok && fails >= MARINE_STUCK_AFTER;
  return (
    <>
      <MarineLead text={step.lead} done={v?.ok} />
      <Frame step={step}>
        <MarineAsk text={step.ask} />
        <label className="flex items-center gap-3 rounded-xl bg-white p-2 text-xl font-extrabold">
          <input
            className="w-56 rounded-xl border-2 border-[#c9d6e3] bg-white px-3 py-2 text-right text-2xl font-black"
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
              {stuck && (
                <MarineBtn
                  onClick={() => {
                    grow();
                    onNext();
                  }}
                  testId="marine-rescue"
                  label="hud.next"
                  sub
                />
              )}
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
  return (
    <>
      <MarineLead text={step.lead} done={Boolean(step.stamp)} />
      <Frame step={step}>
        {step.stamp && (
          <p
            className="pop mx-auto my-4 rotate-[-8deg] rounded-3xl border-[6px] border-[#c0392b] bg-white px-8 pt-4 pb-1 text-4xl leading-[1.9] font-black text-[#c0392b]"
            data-testid="marine-goui"
          >
            <RubyText text={step.stamp} />
          </p>
        )}
        <p className="rounded-2xl bg-white px-3 py-2 text-xl leading-[2.2] font-extrabold">
          <GlossText text={step.text} />
        </p>
        <MarineFoot>
          <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />
        </MarineFoot>
      </Frame>
    </>
  );
}

// ── 要件の 行から 画面を 出す ──

function Araidashi({ work, step, onNext }: P<"araidashi">) {
  const [i, setI] = useState(0);
  const [got, setGot] = useState<string[]>([]);
  const [pick, setPick] = useState<string[]>([]);
  const [v, setV] = useState<MarineV | null>(null);
  const [fails, setFails] = useState(0);
  const row = step.rows[i];
  const pool = gamenList({ got: [] });
  const labelOf = (id: string) => pool.find((g) => g.id === id)?.label ?? id;
  const same = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((x) => b.includes(x));
  const take = () => {
    if (!row) return;
    setGot((g) => [...new Set([...g, ...row.answers])]);
    setPick([]);
    setV(null);
    setFails(0);
    setI(i + 1);
  };
  const check = () => {
    if (!row) return;
    const ok = same(pick, row.answers);
    logMarine("choice", `${work}:${step.id}:${row.id}`, row.ask, pick.map(labelOf).join("、"), ok);
    const part =
      !ok && pick.length < row.answers.length && pick.every((x) => row.answers.includes(x));
    setV({
      ok,
      text: ok
        ? t("marine.gamenOk", { name: row.answers.map(labelOf).join(t("marine.dot")) })
        : part
          ? t("marine.gamenMore", { n: row.answers.length - pick.length })
          : row.fix,
    });
    if (!ok) setFails((n) => n + 1);
    playSfx(ok ? "ok" : "ng");
  };
  const stuck = !v?.ok && fails >= MARINE_STUCK_AFTER;
  return (
    <>
      <MarineLead text={row ? step.lead : step.ok} done={!row} />
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[1.5fr_1fr] lg:overflow-hidden">
        <section className="flex flex-col gap-2 p-3 lg:min-h-0 lg:overflow-y-auto">
          {row ? (
            <>
              <p className="rounded-xl border-l-8 border-[#3a64a0] bg-[#eef4fb] px-3 pt-2 text-lg leading-[2] font-extrabold">
                📋 <RubyText text={`「${row.line}」`} />
              </p>
              <MarineAsk text={row.ask} />
              <div className="grid grid-cols-2 gap-1.5" data-hint-target="marine-view">
                {pool.map((g) => {
                  const on = pick.includes(g.id);
                  const has = got.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={has || v?.ok}
                      className={`flex items-center gap-2 rounded-xl border-[3px] px-2 py-0.5 text-left ${on ? "border-[#e08a1e] bg-[#fff3c4]" : has ? "border-[#bfe0cc] bg-[#eef8f1] opacity-70" : "border-[#c9d6e3] bg-white"}`}
                      onClick={() => {
                        setPick((p) => (on ? p.filter((x) => x !== g.id) : [...p, g.id]));
                        setV(null);
                      }}
                      data-testid={`marine-gamen-${g.id}`}
                    >
                      <GamenThumb g={g} />
                      <span className="text-base leading-[2] font-extrabold">
                        {has ? "✅ " : ""}
                        <RubyText text={g.label} />
                      </span>
                    </button>
                  );
                })}
              </div>
              <GlossChips texts={pool.map((g) => g.label)} ask={row.ask} />
              {v && <MarineVerdict {...v} />}
              {stuck && <MarineModel text={row.answers.map(labelOf).join(t("marine.dot"))} />}
              <MarineFoot>
                {step.ladder && !v?.ok && <HintLadder ladder={step.ladder} />}
                {v?.ok ? (
                  <MarineBtn onClick={take} testId="marine-next" label="hud.next" />
                ) : (
                  <>
                    <MarineBtn
                      onClick={check}
                      testId="marine-check"
                      label="marine.decide"
                      disabled={pick.length === 0}
                    />
                    {stuck && (
                      <MarineBtn onClick={take} testId="marine-rescue" label="hud.next" sub />
                    )}
                  </>
                )}
              </MarineFoot>
            </>
          ) : (
            <MarineFoot>
              <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />
            </MarineFoot>
          )}
        </section>
        <aside className="flex flex-col gap-1.5 bg-[#fffaf0] p-3 lg:min-h-0 lg:overflow-y-auto">
          <p className="text-lg leading-[2] font-black" data-testid="marine-gamen-count">
            🖼️ <RubyText text={t("marine.gamen", { n: got.length })} />
          </p>
          {got.map((id, k) => (
            <div
              key={id}
              className="pop flex items-center gap-2 rounded-xl border-2 border-[#1f7a55] bg-white px-2"
            >
              <GamenThumb g={pool.find((g) => g.id === id)!} size={44} />
              <span className="text-base leading-[2] font-extrabold">
                {k + 1}. <RubyText text={labelOf(id)} />
              </span>
            </div>
          ))}
        </aside>
      </div>
    </>
  );
}

// ── つながりの 図に 置く ──

function Tsunagu({ work, step, onNext }: P<"map">) {
  const free = MARINE.tsunagari.slots.filter(
    (s) => !s.fixed && !MARINE.gamen.find((g) => g.id === s.id)?.from,
  );
  const fixed = Object.fromEntries(
    MARINE.tsunagari.slots.filter((s) => s.fixed).map((s) => [s.id, s.id]),
  );
  const [placed, setPlaced] = useState<Record<string, string>>(fixed);
  const [sel, setSel] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, "ok" | "ng">>({});
  const [v, setV] = useState<MarineV | null>(null);
  const [fails, setFails] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    useMarineLive.setState({ placed: Object.keys(placed).filter((k) => placed[k] === k) });
  }, [placed]);
  const cards = free.map((s) => MARINE.gamen.find((g) => g.id === s.id)!);
  /** 先に 登録する 3つの 枠は、どの 順でも よい（同じ 仕事の 枠）。 */
  const regs = ["staff", "shisetsu", "kata"];
  const fits = (slot: string, card: string) =>
    slot === card || (regs.includes(slot) && regs.includes(card));
  const put = (slot: string) => {
    if (done) return;
    if (!sel) {
      // 置いた カードを 押すと もどる
      if (placed[slot])
        setPlaced((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== slot)));
      return;
    }
    setPlaced((p) => ({
      ...Object.fromEntries(Object.entries(p).filter(([, c]) => c !== sel)),
      [slot]: sel,
    }));
    setSel(null);
    setMarks({});
    setV(null);
    playSfx("card");
  };
  const finish = (p: Record<string, string>, text: string) => {
    // 登録の 3枚は、どの 順でも 正しい。図は 決まった 並びで 残す
    setPlaced({ ...p, ...Object.fromEntries(free.map((s) => [s.id, s.id])) });
    setMarks({});
    setDone(true);
    setV({ ok: true, text });
  };
  const check = () => {
    const m = Object.fromEntries(
      free.map((s) => [s.id, fits(s.id, placed[s.id] ?? "") ? ("ok" as const) : ("ng" as const)]),
    );
    const ok = Object.values(m).every((x) => x === "ok");
    logMarine(
      "choice",
      `${work}:${step.id}`,
      step.lead,
      free.map((s) => MARINE.gamen.find((g) => g.id === placed[s.id])?.label ?? "-").join(" → "),
      ok,
    );
    playSfx(ok ? "ok" : "ng");
    if (ok) finish(placed, step.ok);
    else {
      setMarks(m);
      setV({ ok: false, text: step.fix });
      setFails((n) => n + 1);
    }
  };
  const left = cards.filter((c) => !Object.values(placed).includes(c.id));
  return (
    <>
      <MarineLead text={step.lead} done={done} />
      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 lg:grid-cols-[2.1fr_1fr]">
        <TsunagariZu placed={placed} onSlot={done ? undefined : put} marks={marks} />
        <div className="flex flex-col gap-2">
          {!done && (
            <p className="text-base leading-[2] font-bold">
              <RubyText text={t(sel ? "marine.pickSlot" : "marine.pickCard")} />
            </p>
          )}
          {left.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`flex items-center gap-2 rounded-xl border-[3px] px-2 pt-2 text-left ${sel === g.id ? "border-[#e08a1e] bg-[#fff3c4]" : "border-[#c9d6e3] bg-white"}`}
              onClick={() => setSel(sel === g.id ? null : g.id)}
              data-testid={`marine-card-${g.id}`}
            >
              <GamenThumb g={g} size={40} />
              <span className="text-base leading-[2] font-extrabold">
                <RubyText text={g.label} />
              </span>
            </button>
          ))}
          <GlossChips texts={left.map((g) => g.label)} />
          {v && <MarineVerdict {...v} />}
          <MarineFoot>
            {step.ladder && !done && <HintLadder ladder={step.ladder} />}
            {done ? (
              <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />
            ) : (
              <>
                <MarineBtn
                  onClick={check}
                  testId="marine-check"
                  label="marine.decide"
                  disabled={left.length > 0}
                />
                {fails >= MARINE_STUCK_AFTER && (
                  <MarineBtn
                    onClick={() => finish(placed, t("marine.sortModel"))}
                    testId="marine-rescue"
                    label="marine.showModel"
                    sub
                  />
                )}
              </>
            )}
          </MarineFoot>
        </div>
      </div>
    </>
  );
}

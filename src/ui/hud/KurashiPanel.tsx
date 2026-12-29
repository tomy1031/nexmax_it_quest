import { useCallback, useState, type CSSProperties } from "react";
import type { KurashiDoc, KurashiField, KurashiStep, KurashiStepOf } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import {
  judgeField,
  judgeSeat,
  kurashiDocOf,
  kurashiWork,
  SEAT_COLS,
  type SeatCol,
} from "@/lib/kurashi";
import { MARINE_STUCK_AFTER } from "@/lib/marine";
import { logMarine } from "@/lib/marine-log";
import { t } from "@/lib/t";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { MarineLeft } from "@/ui/hud/marine-left";
import { Step } from "@/ui/hud/MarinePanel";
import {
  MarineAsk,
  MarineBtn,
  MarineFoot,
  MarineLead,
  MarineModel,
  MarineVerdict,
  type MarineV,
} from "@/ui/hud/MarineParts";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

/**
 * 生活の ステージ（国際郵便・台風・出張・年末調整）の 作業の 画面（台本の panel "kurashi"、mode は content/kurashi.json の
 * works の id。docs/design/25_生活のステージ2.md §4）。左に 紙・表の 資料、右に する ことを 1つずつ。
 * 選ぶ・分ける・1文 書く・数字の 手順は、受託の 作業（MarinePanel の Step）を そのまま 使う。
 * ここに あるのは、欄に 書く（form）・表の 行を 押す（pick）・席の 図（seat）だけ。
 * どれも 判定を はっきり 書き、3回 うまく いかない ときは 見本を 見せて 進める。
 */
export function KurashiPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const work = kurashiWork(mode);
  const [i, setI] = useState(0);
  const step = work.steps[i]!;
  const next = () => (i + 1 < work.steps.length ? setI(i + 1) : onDone());
  const left = useCallback((s: { doc?: string }) => {
    const doc = kurashiDocOf(s.doc);
    return doc && <DocTable doc={doc} />;
  }, []);
  return (
    <div
      className="pop text-ink clip-board flex max-h-[var(--panel-h)] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="kurashi"
      data-mode={work.id}
      data-step={step.id}
      data-kind={step.kind}
    >
      <PanelHead icon={work.icon} title={work.title} paper>
        {work.steps.length > 1 && (
          <span className="tag tag-teal ml-auto text-base">
            {i + 1} / {work.steps.length}
          </span>
        )}
      </PanelHead>
      <MarineLeft.Provider value={left}>
        <Body key={`${work.id}:${step.id}`} work={work.id} step={step} onNext={next} />
      </MarineLeft.Provider>
    </div>
  );
}

interface P<K extends KurashiStep["kind"]> {
  work: string;
  step: KurashiStepOf<K>;
  onNext: () => void;
}

function Body({ work, step, onNext }: { work: string; step: KurashiStep; onNext: () => void }) {
  switch (step.kind) {
    case "form":
      return <Form work={work} step={step} onNext={onNext} />;
    case "pick":
      return <Pick work={work} step={step} onNext={onNext} />;
    case "seat":
      return <Seat work={work} step={step} onNext={onNext} />;
    default:
      return <Step work={work} step={step} onNext={onNext} />;
  }
}

// ── 紙・表の 資料 ──

function DocTable({
  doc,
  marks,
  onPick,
}: {
  doc: KurashiDoc;
  marks?: Record<string, "ok" | "ng">;
  onPick?: (row: string) => void;
}) {
  const cols = Math.max(doc.head?.length ?? 0, ...doc.rows.map((r) => r.cells.length));
  const template = (doc.widths ?? Array.from({ length: cols }, () => 1))
    .map((w) => `minmax(0, ${w}fr)`)
    .join(" ");
  const line =
    "grid w-full items-center gap-x-3 gap-y-1 rounded-xl px-2.5 pt-2 pb-0.5 text-left max-sm:gap-x-1.5 max-sm:px-1.5";
  return (
    <div
      className="print-sheet px-3 pt-4 pb-3"
      style={{ "--band": doc.color } as CSSProperties}
      data-testid={`kurashi-doc-${doc.id}`}
      data-hint-target="kurashi-doc"
    >
      <p
        className="flex items-center gap-2 px-1.5 pb-1 text-2xl leading-snug font-black"
        style={{ color: doc.color }}
      >
        <span aria-hidden className="shrink-0 leading-none">
          <EmojiText text={doc.icon} />
        </span>
        <span className="min-w-0 pt-1.5">
          <RubyText text={doc.title} />
        </span>
      </p>
      {doc.head && (
        <div
          className={`${line} text-base leading-snug font-extrabold text-[#6b5a4a]`}
          style={{ gridTemplateColumns: template }}
        >
          {doc.head.map((h) => (
            <span key={h}>
              <RubyText text={h} />
            </span>
          ))}
        </div>
      )}
      {doc.rows.map((r, n) => {
        const mark = marks?.[r.id];
        const cls = `${line} leading-relaxed font-bold ${r.big ? "text-xl max-sm:text-base" : "text-lg max-sm:text-base"} ${mark === "ok" ? "bg-[#cdeedb]" : mark === "ng" ? "bg-[#ffdcd5]" : n % 2 ? "" : "bg-[#fbf3e0]"}`;
        const style = {
          gridTemplateColumns:
            r.cells.length === 1
              ? "minmax(0, 1fr)"
              : r.cells.length === cols
                ? template
                : undefined,
        };
        const cells = r.cells.map((c, i) => (
          <span key={i} className="[overflow-wrap:anywhere] break-keep">
            {i === 0 && mark ? (mark === "ok" ? "○ " : "✕ ") : ""}
            {onPick ? <RubyText text={c} /> : <GlossText text={c} />}
          </span>
        ));
        return onPick ? (
          <button
            key={r.id}
            type="button"
            className={`${cls} min-h-12 cursor-pointer hover:outline-4 hover:-outline-offset-2 hover:outline-[#ffcf4a]`}
            style={style}
            onClick={() => onPick(r.id)}
            data-testid={`kurashi-row-${r.id}`}
          >
            {cells}
          </button>
        ) : (
          <div key={r.id} className={cls} style={style}>
            {cells}
          </div>
        );
      })}
      {doc.note && (
        <p className="px-2 pt-2 text-base leading-snug font-bold text-[#5c463a]">
          <GlossText text={doc.note} />
        </p>
      )}
    </div>
  );
}

const Split = ({ left, children }: { left?: React.ReactNode; children: React.ReactNode }) => (
  <div
    className={`grid min-h-0 flex-1 grid-cols-1 overflow-y-auto ${left ? "lg:grid-cols-2 lg:overflow-hidden" : ""}`}
  >
    {left && <section className="px-4 pt-3 pb-5 lg:min-h-0 lg:overflow-y-auto">{left}</section>}
    <section className="flex flex-col gap-3 px-4 pt-3 pb-4 lg:min-h-0 lg:overflow-y-auto">
      {children}
    </section>
  </div>
);

// ── 欄に 自分で 書く ──

function Form({ work, step, onNext }: P<"form">) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [marks, setMarks] = useState<Record<string, { ok: boolean; fix: string }>>({});
  const [fails, setFails] = useState(0);
  const doc = kurashiDocOf(step.doc);
  const done = step.fields.every((f) => marks[f.id]?.ok);
  const stuck = !done && fails >= MARINE_STUCK_AFTER;
  const check = () => {
    const r = Object.fromEntries(step.fields.map((f) => [f.id, judgeField(f, vals[f.id] ?? "")]));
    const ok = Object.values(r).every((x) => x.ok);
    const text = step.fields.map((f) => `${f.label}: ${vals[f.id] ?? ""}`).join(" / ");
    logMarine("write", `${work}:${step.id}`, step.title, text, ok);
    setMarks(r);
    if (!ok) setFails((n) => n + 1);
    playSfx(ok ? "ok" : "ng");
  };
  const row = (f: KurashiField) => {
    const m = marks[f.id];
    return (
      <div key={f.id} className="paper-card px-3 pt-2 pb-2">
        <label className="flex flex-wrap items-center gap-2 text-lg leading-[1.9] font-extrabold">
          <span className="min-w-36">
            {m ? (m.ok ? "○ " : "✕ ") : ""}
            <RubyText text={f.label} />
          </span>
          <input
            className={`input min-h-12 min-w-0 flex-1 text-lg ${m ? (m.ok ? "border-[#3fb58a]! bg-[#e2f6ea]!" : "border-[#e0705c]! bg-[#ffe9e4]!") : ""}`}
            value={vals[f.id] ?? ""}
            onChange={(e) => {
              setVals((v) => ({ ...v, [f.id]: e.target.value }));
              if (m && !m.ok)
                setMarks((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== f.id)));
            }}
            disabled={done}
            inputMode={f.kind === "num" ? "numeric" : "text"}
            maxLength={60}
            autoComplete="off"
            aria-label={f.label}
            data-testid={`kurashi-in-${f.id}`}
            data-ok={m ? String(m.ok) : ""}
          />
        </label>
        {f.frame && !m && (
          <p className="text-base leading-[1.9] font-bold text-[#6b5a4a]">
            <RubyText text={f.frame} />
          </p>
        )}
        {m && !m.ok && (
          <p
            className="text-base leading-[1.9] font-extrabold text-[#8f2a20]"
            data-testid={`kurashi-fix-${f.id}`}
          >
            <RubyText text={m.fix} />
          </p>
        )}
        {stuck && m && !m.ok && <MarineModel text={f.model} />}
      </div>
    );
  };
  return (
    <>
      <MarineLead text={step.lead} done={done} />
      <Split left={doc && <DocTable doc={doc} />}>
        <MarineAsk text={step.title} />
        {step.fields.map(row)}
        {done && <MarineVerdict ok text={step.ok} />}
        {!done && Object.keys(marks).length > 0 && (
          <MarineVerdict ok={false} text={t("kurashi.formNg")} />
        )}
        <MarineFoot>
          {step.ladder && !done && <HintLadder ladder={step.ladder} />}
          {done ? (
            <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />
          ) : (
            <>
              <MarineBtn onClick={check} testId="marine-check" label="youken.check" />
              {stuck && <MarineBtn onClick={onNext} testId="marine-rescue" label="hud.next" sub />}
            </>
          )}
        </MarineFoot>
      </Split>
    </>
  );
}

// ── 表の 行を 押して さがす ──

function Pick({ work, step, onNext }: P<"pick">) {
  const [i, setI] = useState(0);
  const [v, setV] = useState<MarineV | null>(null);
  const [marks, setMarks] = useState<Record<string, "ok" | "ng">>({});
  const [fails, setFails] = useState(0);
  const doc = kurashiDocOf(step.doc);
  const target = step.targets[i]!;
  const pick = (row: string) => {
    if (v?.ok) return;
    const ok = row === target.row;
    logMarine("choice", `${work}:${step.id}`, target.ask, row, ok);
    setV({ ok, text: ok ? target.ok : target.fix });
    setMarks({ [row]: ok ? "ok" : "ng" });
    if (!ok) setFails((n) => n + 1);
    playSfx(ok ? "ok" : "ng");
  };
  const stuck = !v?.ok && fails >= MARINE_STUCK_AFTER;
  const next = () => {
    if (i + 1 >= step.targets.length) return onNext();
    setI(i + 1);
    setV(null);
    setMarks({});
    setFails(0);
  };
  const answer = doc?.rows.find((r) => r.id === target.row);
  return (
    <>
      <MarineLead text={step.lead} done={v?.ok} />
      <Split left={doc && <DocTable doc={doc} marks={marks} onPick={pick} />}>
        <MarineAsk text={target.ask} />
        <p className="text-base leading-[1.9] font-bold text-[#6b5a4a]">
          <RubyText text={t("kurashi.pickRow")} />
        </p>
        {v && <MarineVerdict {...v} />}
        {stuck && answer && <MarineModel text={answer.cells.join(" ")} />}
        <GlossChips texts={doc?.rows.flatMap((r) => r.cells) ?? []} ask={target.ask} />
        <MarineFoot>
          {step.ladder && !v?.ok && <HintLadder ladder={step.ladder} />}
          {(v?.ok || stuck) && <MarineBtn onClick={next} testId="marine-next" label="hud.next" />}
        </MarineFoot>
      </Split>
    </>
  );
}

// ── 席の 図 ──

function Seat({ work, step, onNext }: P<"seat">) {
  const [sel, setSel] = useState<string | null>(null);
  const [v, setV] = useState<MarineV | null>(null);
  const [fails, setFails] = useState(0);
  const doc = kurashiDocOf(step.doc);
  const pick = (row: number, col: SeatCol) => {
    if (v?.ok) return;
    const r = judgeSeat(step, col);
    logMarine("choice", `${work}:${step.id}`, step.ask, `${row}${col}`, r.ok);
    setSel(`${row}${col}`);
    setV(r);
    if (!r.ok) setFails((n) => n + 1);
    playSfx(r.ok ? "ok" : "ng");
  };
  const stuck = !v?.ok && fails >= MARINE_STUCK_AFTER;
  return (
    <>
      <MarineLead text={step.lead} done={v?.ok} />
      <Split left={doc && <DocTable doc={doc} />}>
        <MarineAsk text={step.ask} />
        <div
          className="paper-card mx-auto grid w-full max-w-md gap-1 p-2"
          data-testid="kurashi-seats"
          data-hint-target="kurashi-seats"
        >
          <div className="flex justify-between text-base leading-[1.9] font-extrabold">
            <span>
              <EmojiPic ch="🪟" /> <RubyText text={t("kurashi.seaSide")} />
            </span>
            <span>
              <EmojiPic ch="🗻" /> <RubyText text={t("kurashi.fujiSide")} />
            </span>
          </div>
          {step.rows.map((row) => (
            <div key={row} className="grid grid-cols-[repeat(3,1fr)_1.1fr_repeat(2,1fr)] gap-1">
              {SEAT_COLS.map((col) => {
                const id = `${row}${col}`;
                const taken = step.taken.includes(id);
                const on = sel === id;
                return (
                  <span key={col} className="contents">
                    {col === "D" && (
                      <span className="grid place-items-center text-lg font-black">{row}</span>
                    )}
                    <button
                      type="button"
                      disabled={taken}
                      className={`min-h-12 rounded-t-2xl rounded-b-lg border-3 text-lg font-black ${taken ? "border-transparent bg-[#e3ddd0] text-[#7a6c5e]" : on && v ? (v.ok ? "border-[#1f7a4d] bg-[#d6f2e1]" : "border-[#b03a2e] bg-[#fde8e6]") : "border-[#79b8c4] bg-[#dff3f3] hover:border-[#ffcf4a] hover:bg-[#fff3c4]"}`}
                      onClick={() => pick(row, col)}
                      aria-label={id}
                      data-testid={`kurashi-seat-${id}`}
                    >
                      {taken ? "✕" : col}
                    </button>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        {v && <MarineVerdict {...v} />}
        {stuck && <MarineModel text={`${step.col}`} />}
        <MarineFoot>
          {step.ladder && !v?.ok && <HintLadder ladder={step.ladder} />}
          {(v?.ok || stuck) && <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />}
        </MarineFoot>
      </Split>
    </>
  );
}

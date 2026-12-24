import { useCallback, useState } from "react";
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
import { RubyText } from "@/ui/RubyText";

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
      className="pop text-ink flex max-h-[var(--panel-h)] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#e6d4b3] bg-[#fffdf8] shadow-2xl"
      data-testid="kurashi"
      data-mode={work.id}
      data-step={step.id}
      data-kind={step.kind}
    >
      <header className="work-head flex items-center gap-3 px-4 py-1.5 text-white">
        <span aria-hidden className="text-2xl">
          {work.icon}
        </span>
        <span className="text-lg font-extrabold">
          <RubyText text={work.title} />
        </span>
        {work.steps.length > 1 && (
          <span className="ml-auto rounded-full bg-white/20 px-3 text-base font-extrabold">
            {i + 1} / {work.steps.length}
          </span>
        )}
      </header>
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
  const line = "grid w-full items-center gap-2 px-2 pt-1 text-left";
  return (
    <div
      className="overflow-hidden rounded-2xl border-2 bg-white"
      style={{ borderColor: doc.color }}
      data-testid={`kurashi-doc-${doc.id}`}
      data-hint-target="kurashi-doc"
    >
      <p
        className="px-3 pt-1.5 text-xl leading-[1.9] font-black text-white"
        style={{ background: doc.color }}
      >
        <span aria-hidden>{doc.icon}</span> <RubyText text={doc.title} />
      </p>
      {doc.head && (
        <div
          className={`${line} border-b-2 bg-[#f1f4f8] text-base leading-[1.9] font-extrabold`}
          style={{ gridTemplateColumns: template, borderColor: doc.color }}
        >
          {doc.head.map((h) => (
            <span key={h}>
              <RubyText text={h} />
            </span>
          ))}
        </div>
      )}
      {doc.rows.map((r) => {
        const mark = marks?.[r.id];
        const cls = `${line} border-b border-[#d9dfe7] leading-[2] font-bold ${r.big ? "text-xl" : "text-lg"} ${mark === "ok" ? "bg-[#e5f5ec]" : mark === "ng" ? "bg-[#fde8e6]" : ""}`;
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
            className={`${cls} min-h-11 cursor-pointer hover:bg-[#fff3c4]`}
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
        <p className="px-3 pt-1 text-base leading-[1.9] font-bold text-[#4a5563]">
          <GlossText text={doc.note} />
        </p>
      )}
    </div>
  );
}

const Split = ({ left, children }: { left?: React.ReactNode; children: React.ReactNode }) => (
  <div
    className={`grid min-h-0 flex-1 overflow-y-auto ${left ? "lg:grid-cols-2 lg:overflow-hidden" : ""}`}
  >
    {left && <section className="min-h-0 p-3 lg:overflow-y-auto">{left}</section>}
    <section className="flex min-h-0 flex-col gap-2 bg-[#fffaf0] p-3 lg:overflow-y-auto">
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
      <div key={f.id} className="rounded-xl bg-white px-2 pt-1 pb-1.5">
        <label className="flex flex-wrap items-center gap-2 text-lg leading-[1.9] font-extrabold">
          <span className="min-w-36">
            {m ? (m.ok ? "○ " : "✕ ") : ""}
            <RubyText text={f.label} />
          </span>
          <input
            className={`min-h-11 min-w-0 flex-1 rounded-xl border-2 px-3 text-lg font-bold ${m ? (m.ok ? "border-[#1f7a4d] bg-[#e6f6ec]" : "border-[#b03a2e] bg-[#fde8e6]") : "border-[#c9d6e3] bg-white"}`}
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
          <p className="text-base leading-[1.9] font-bold text-[#4a5563]">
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
        <p className="text-base leading-[1.9] font-bold text-[#6e5648]">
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
          className="mx-auto grid w-full max-w-md gap-1 rounded-2xl border-2 border-[#c9d6e3] bg-white p-2"
          data-testid="kurashi-seats"
          data-hint-target="kurashi-seats"
        >
          <div className="flex justify-between text-base leading-[1.9] font-extrabold">
            <span>
              🪟 <RubyText text={t("kurashi.seaSide")} />
            </span>
            <span>
              🗻 <RubyText text={t("kurashi.fujiSide")} />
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
                      className={`min-h-11 rounded-t-xl rounded-b-md border-2 text-lg font-black ${taken ? "border-[#c3c9d1] bg-[#d6dbe1] text-[#5f6873]" : on && v ? (v.ok ? "border-[#1f7a4d] bg-[#d6f2e1]" : "border-[#b03a2e] bg-[#fde8e6]") : "border-[#3a64a0] bg-[#eaf2fc] hover:bg-[#fff3c4]"}`}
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

import { useEffect, useRef, useState } from "react";
import shiryoJson from "@content/shiryo.json";
import type { ShiryoFile } from "@/content/schema";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  allGreen,
  blocksFor,
  KUMITATE,
  opOf,
  parseKumitateMode,
  rowsFor,
  runTable,
  type RowResult,
  type TestRow,
} from "@/lib/kumitate";
import { t, type UiKey } from "@/lib/t";
import { HintLadder } from "@/ui/hud/HintLadder";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";

const SHIRYO = shiryoJson as ShiryoFile;
const SPEC = SHIRYO.sections.find((s) => s.no === "3-2");
const BASE = import.meta.env.BASE_URL;

const yen = (n: number) => n.toLocaleString("ja-JP");
const blockOf = (id: string) => KUMITATE.blocks.find((b) => b.id === id);
const dayKey = (d: TestRow["day"]) => `kumitate.day.${d}` as UiKey;

function isFast(): boolean {
  return new URLSearchParams(window.location.search).get("fast") === "1";
}

type Verdict = { ok: boolean; text: string } | null;

/**
 * 組み立ての 画面（台本の panel "kumitate"。docs/design/19_案件の構成.md §9-3）。
 * コードは 書かない。決まりの ブロックを 順に 並べて ポイントの 計算を 作り、テストの 表を 上から 流す。
 *   build  … 章1。空の 所に ブロックを 3つ 並べる。赤い 行が あれば 仕様書 3-2 を 見て 直す
 *   kizuku … 章2。並べた 計算の まま、新しい 行（半額シール）が 来る。正しい ポイントが「？」で、決められない
 *   fix    … 章2。仕様書 1.4 の とおりに ブロックを 1つ 足して、全部 緑に する
 * 判定は 表の 全部の 行を 本当に 計算する（src/lib/kumitate.ts）。判定は ぼかさない。何回でも やり直せる。
 */
export function KumitatePanel({ mode: rawMode, onDone }: { mode: string; onDone: () => void }) {
  const mode = parseKumitateMode(rawMode);
  const step = KUMITATE[mode];
  const rows = rowsFor(mode);
  const start = blocksFor(mode);
  const editable = mode !== "kizuku";
  const [placed, setPlaced] = useState<string[]>(start.placed);
  const [results, setResults] = useState<RowResult[] | null>(null);
  const [shown, setShown] = useState(0);
  const [verdict, setVerdict] = useState<Verdict>(null);
  const [specOpen, setSpecOpen] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(timer.current), []);

  const palette = start.available.filter((id) => !placed.includes(id));
  const full = placed.length === start.available.length || !editable;
  const running = results !== null && shown < results.length;

  const touch = () => {
    // 並べかえたら、前の 結果は 消す（もう 一度 流す）
    setResults(null);
    setShown(0);
    setVerdict(null);
  };
  const add = (id: string) => {
    if (!editable || done || running) return;
    playSfx("click");
    setPlaced((p) => [...p, id]);
    touch();
  };
  const remove = (k: number) => {
    if (!editable || done || running) return;
    playSfx("click");
    setPlaced((p) => p.filter((_, i) => i !== k));
    touch();
  };
  const up = (k: number) => {
    if (!editable || done || running || k === 0) return;
    playSfx("click");
    setPlaced((p) => {
      const n = [...p];
      [n[k - 1], n[k]] = [n[k]!, n[k - 1]!];
      return n;
    });
    touch();
  };

  const run = () => {
    if (!full || running || done) return;
    const res = runTable(placed.map(opOf), rows);
    const ok = allGreen(res);
    const order = placed.map((id) => blockOf(id)?.text ?? id).join(" → ");
    if (mode === "kizuku")
      logInput({ kind: "task", itemId: `kumitate:${mode}:run`, label: step.lead, answer: order });
    else
      logAnswer({
        kind: "task",
        itemId: `kumitate:${mode}:run`,
        label: step.lead,
        answer: order,
        result: ok ? "ok" : "ng",
      });
    playSfx("click");
    setResults(res);
    setShown(0);
    setVerdict(null);
    // 表を 上から 1行ずつ 流す
    window.clearInterval(timer.current);
    let n = 0;
    timer.current = window.setInterval(
      () => {
        n += 1;
        setShown(n);
        if (n < res.length) return;
        window.clearInterval(timer.current);
        if (mode === "kizuku") {
          playSfx("ok");
          setVerdict({ ok: true, text: step.ok });
          setDone(true);
          return;
        }
        playSfx(ok ? "ok" : "ng");
        setVerdict({ ok, text: ok ? step.ok : step.ng });
        if (ok) setDone(true);
      },
      isFast() ? 60 : 320,
    );
  };

  const unknownShown = mode === "kizuku" && results !== null && shown >= results.length;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#3b2c23]/45 px-1 pt-[var(--hud-bar)] pb-1 sm:px-3 sm:pb-3"
      data-testid="kumitate"
      data-mode={mode}
      data-done={done ? "1" : undefined}
    >
      <div className="pop text-ink flex h-full max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#c9d1d9] bg-[#f6f8fa] shadow-2xl">
        {/* 上の 帯（こい 色の 上は 白い 字） */}
        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-[#24292f] px-4 py-2 text-white">
          <span aria-hidden className="text-2xl">
            🧩
          </span>
          <span className="text-lg font-extrabold">
            <RubyText text={t("kumitate.title")} />
          </span>
          <span className="font-mono text-sm font-bold">neonmall / point-app · points.js</span>
        </header>

        {/* 今 する こと と ヒント */}
        <div className="flex flex-wrap items-center gap-3 border-b-2 border-[#d0d7de] bg-white px-4 py-2">
          <p className="text-xl leading-[2.1] font-extrabold" data-testid="kumitate-lead">
            👉 <RubyText text={step.lead} />
          </p>
          {!done && <HintLadder key={mode} ladder={step.ladder} className="ml-auto" />}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            {/* 左: ブロックと 並べる 所・仕様書 */}
            <div className="flex min-w-0 flex-col gap-3">
              {editable && (
                <section className="flex flex-col gap-2 rounded-2xl border-2 border-[#d0d7de] bg-white p-3">
                  <h3 className="text-lg font-extrabold text-[#57606a]">
                    <RubyText text={t("kumitate.palette")} />
                  </h3>
                  <div className="flex flex-wrap gap-2" data-testid="kumitate-palette">
                    {palette.length === 0 && (
                      <p className="text-base font-bold text-[#57606a]">
                        <RubyText text={t("kumitate.paletteEmpty")} />
                      </p>
                    )}
                    {palette.map((id) => {
                      const b = blockOf(id)!;
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`flex min-h-12 items-center gap-2 rounded-xl border-2 px-3 text-lg font-extrabold shadow-sm transition hover:-translate-y-0.5 disabled:opacity-50 ${b.chapter2 ? "border-[#bf8700] bg-[#fff8c5]" : "border-[#0969da] bg-[#ddf4ff]"}`}
                          onClick={() => add(id)}
                          disabled={done || running}
                          data-testid={`kumitate-block-${id}`}
                        >
                          <span aria-hidden>{b.icon}</span>
                          <RubyText text={b.text} />
                        </button>
                      );
                    })}
                  </div>
                  <GlossChips texts={palette.map((id) => blockOf(id)?.text)} />
                </section>
              )}

              <section className="flex flex-col gap-1.5 rounded-2xl border-2 border-[#d0d7de] bg-white p-3">
                <h3 className="text-lg font-extrabold text-[#57606a]">
                  <RubyText text={t("kumitate.order")} />
                </h3>
                <p className="rounded-xl bg-[#eaeef2] px-3 pt-2 pb-1 text-lg leading-[2.1] font-extrabold">
                  🧾 <RubyText text={t("kumitate.startValue")} />
                </p>
                <ol className="flex flex-col gap-1.5" data-testid="kumitate-slots">
                  {Array.from({ length: start.available.length || placed.length }, (_, k) => {
                    const id = placed[k];
                    const b = id ? blockOf(id) : undefined;
                    return (
                      <li
                        key={k}
                        className={`flex min-h-12 items-center gap-2 rounded-xl border-2 px-2 ${b ? (b.chapter2 ? "border-[#bf8700] bg-[#fff8c5]" : "border-[#0969da] bg-[#ddf4ff]") : "border-dashed border-[#afb8c1] bg-[#f6f8fa]"}`}
                        data-testid={`kumitate-slot-${k}`}
                        data-block={id ?? ""}
                      >
                        <span className="w-7 shrink-0 text-center font-mono text-lg font-extrabold text-[#57606a]">
                          {k + 1}
                        </span>
                        {b ? (
                          <>
                            <span aria-hidden className="text-xl">
                              {b.icon}
                            </span>
                            <span className="min-w-0 flex-1 text-lg leading-[2] font-extrabold">
                              <RubyText text={b.text} />
                            </span>
                            {editable && !done && (
                              <>
                                <button
                                  type="button"
                                  className="grid h-10 w-10 place-items-center rounded-lg border-2 border-[#d0d7de] bg-white text-lg font-extrabold disabled:opacity-40"
                                  onClick={() => up(k)}
                                  disabled={k === 0 || running}
                                  aria-label={t("kumitate.up")}
                                  data-testid={`kumitate-up-${k}`}
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  className="grid h-10 w-10 place-items-center rounded-lg border-2 border-[#d0d7de] bg-white text-lg font-extrabold disabled:opacity-40"
                                  onClick={() => remove(k)}
                                  disabled={running}
                                  aria-label={t("kumitate.remove")}
                                  data-testid={`kumitate-remove-${k}`}
                                >
                                  ✕
                                </button>
                              </>
                            )}
                          </>
                        ) : (
                          <span className="text-base font-bold text-[#57606a]">
                            <RubyText text={t("kumitate.slotEmpty")} />
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <p className="rounded-xl bg-[#dafbe1] px-3 pt-2 pb-1 text-lg leading-[2.1] font-extrabold">
                  ⭐ <RubyText text={t("kumitate.endValue")} />
                </p>
              </section>

              {/* 仕様書 3-2（押すと 開く。fix では 1.4 で 増えた 1行も） */}
              <section
                className="flex flex-col gap-2 rounded-2xl border-2 border-[#d0d7de] bg-white p-3"
                data-hint-target="kumitate-spec"
              >
                <button
                  type="button"
                  className="btn btn-ghost min-h-12 self-start px-4 text-lg"
                  onClick={() => {
                    playSfx("page");
                    setSpecOpen((o) => !o);
                  }}
                  aria-expanded={specOpen}
                  data-testid="kumitate-spec-toggle"
                >
                  📄{" "}
                  <RubyText
                    text={t(mode === "fix" ? "kumitate.specOpen14" : "kumitate.specOpen")}
                  />
                </button>
                {specOpen && SPEC && (
                  <div className="flex items-start gap-3" data-testid="kumitate-spec">
                    <img
                      src={`${BASE}img/words/reji.webp`}
                      alt=""
                      className="h-20 w-20 shrink-0 rounded-xl object-cover"
                    />
                    <ul className="flex list-disc flex-col gap-1 pl-5">
                      {SPEC.lines.map((l) => (
                        <li key={l} className="text-lg leading-[2.1] font-extrabold">
                          <RubyText text={l} />
                        </li>
                      ))}
                      {mode === "fix" && SHIRYO.update && (
                        <li className="text-lg leading-[2.1] font-extrabold text-[#7a4b00]">
                          <span className="mr-1 rounded-full bg-[#bf8700] px-2 py-0.5 text-sm text-white">
                            {SHIRYO.update.file.version}
                          </span>
                          <RubyText text={SHIRYO.update.line} />
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </section>
            </div>

            {/* 右: テストの 表 */}
            <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border-2 border-[#d0d7de] bg-white">
              <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#d0d7de] bg-[#f6f8fa] px-3 py-1.5">
                <h3 className="text-lg font-extrabold">
                  🧪 <RubyText text={t("kumitate.table")} />
                </h3>
                <button
                  type="button"
                  className="ml-auto min-h-12 rounded-xl bg-[#1f883d] px-5 text-lg font-extrabold text-white hover:bg-[#1a7f37] disabled:opacity-50"
                  onClick={run}
                  disabled={!full || running || done}
                  data-testid="kumitate-run"
                >
                  ▶ <RubyText text={t("kumitate.run")} />
                </button>
              </div>
              {!full && (
                <p className="px-3 pt-2 text-base font-bold text-[#57606a]">
                  <RubyText text={t("kumitate.needAll")} />
                </p>
              )}
              <table className="w-full border-collapse text-left" data-testid="kumitate-table">
                <thead>
                  <tr className="border-b-2 border-[#d0d7de] text-base font-extrabold text-[#57606a]">
                    <th className="px-3 py-1">
                      <RubyText text={t("kumitate.colYen")} />
                    </th>
                    <th className="px-2 py-1">
                      <RubyText text={t("kumitate.colDay")} />
                    </th>
                    <th className="px-2 py-1">
                      <RubyText text={t("kumitate.colExpected")} />
                    </th>
                    <th className="px-2 py-1">
                      <RubyText text={t("kumitate.colResult")} />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const r = results && i < shown ? results[i] : undefined;
                    const isNew = row.id === KUMITATE.newRow.id;
                    return (
                      <tr
                        key={row.id}
                        className={`border-b border-[#eaeef2] ${r?.kind === "ok" ? "bg-[#dafbe1]" : r?.kind === "ng" ? "bg-[#ffebe9]" : r?.kind === "unknown" ? "bg-[#fff8c5]" : ""}`}
                        data-testid={`kumitate-row-${row.id}`}
                        data-result={r?.kind ?? ""}
                        data-hint-target={isNew ? "kumitate-new" : undefined}
                      >
                        <td className="px-3 py-1.5 text-lg font-extrabold">
                          {isNew && row.price !== undefined ? (
                            <span className="flex items-center gap-2">
                              <img
                                src={`${BASE}img/words/hangaku.webp`}
                                alt=""
                                className="h-10 w-10 shrink-0 rounded-lg object-cover"
                              />
                              <span className="flex flex-col leading-tight">
                                <span className="text-base text-[#57606a] line-through">
                                  <RubyText text={t("kumitate.yen", { n: yen(row.price) })} />
                                </span>
                                <RubyText text={t("kumitate.yen", { n: yen(row.yen) })} />
                              </span>
                            </span>
                          ) : (
                            <RubyText text={t("kumitate.yen", { n: yen(row.yen) })} />
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-lg font-extrabold">
                          <RubyText text={t(dayKey(row.day))} />
                        </td>
                        <td className="px-2 py-1.5 font-mono text-xl font-extrabold">
                          {row.expected === null ? "？" : row.expected}
                        </td>
                        <td className="px-2 py-1.5 text-lg font-extrabold">
                          {r?.kind === "ok" && <span className="text-[#1a7f37]">✔ {r.got}</span>}
                          {r?.kind === "ng" && <span className="text-[#b3261e]">✕ {r.got}</span>}
                          {r?.kind === "unknown" && (
                            <span className="text-base leading-[2] text-[#7a4b00]">
                              <RubyText
                                text={t("kumitate.both", {
                                  price: yen(row.price ?? row.yen),
                                  a: r.byPrice,
                                  paid: yen(row.yen),
                                  b: r.byPaid,
                                })}
                              />
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {rows.some((r) => r.id === KUMITATE.newRow.id) && KUMITATE.newRow.note && (
                <p className="px-3 py-2 text-base leading-[2] font-bold text-[#57606a]">
                  🏷️ <RubyText text={KUMITATE.newRow.note} />
                </p>
              )}
            </section>
          </div>
        </div>

        {/* 判定（ぼかさない）・次へ */}
        <footer className="flex min-h-[4.5rem] flex-wrap items-center gap-3 border-t-2 border-[#d0d7de] bg-white px-4 py-2">
          {verdict && (
            <p
              className={`rounded-2xl px-3 py-1.5 text-lg leading-[2] font-extrabold text-white ${verdict.ok ? "bg-[#1f7a55]" : "bg-[#a3352c]"}`}
              role="status"
              data-testid="kumitate-verdict"
              data-ok={verdict.ok}
            >
              <RubyText text={verdict.text} />
            </p>
          )}
          {unknownShown && (
            <p
              className="rounded-2xl bg-[#7a4b00] px-3 py-1.5 text-lg leading-[2] font-extrabold text-white"
              data-testid="kumitate-unknown"
            >
              <RubyText text={KUMITATE.kizuku.unknown} />
            </p>
          )}
          {done && (
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-14 px-6 text-xl"
              onClick={onDone}
              data-testid="kumitate-next"
            >
              <RubyText text={t(mode === "kizuku" ? "kumitate.reread" : "kumitate.next")} />
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

import { useState } from "react";
import type { MarineStepOf } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { MARINE, MARINE_STUCK_AFTER } from "@/lib/marine";
import { logMarine } from "@/lib/marine-log";
import { t } from "@/lib/t";
import { HintLadder } from "@/ui/hud/HintLadder";
import { MarineBtn, MarineLead, MarineVerdict } from "@/ui/hud/MarineParts";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";

/**
 * 試作の 画面を さわって、足りない 物を 見つける（docs/design/19_案件の構成.md §20-2）。
 * 1. 4つの 画面を 1か月の 仕事の 順に 1回ずつ さわる（本物の 計算は しない）。
 * 2. 要件定義書の 行と 比べて、試作に 無い 行を 押す（3つ）。
 * 3. 「見る 人」を スタッフに して、見えては いけない 物を 見つける（全員の 時給）。
 */
const m = MARINE.mihon;
const WAGE = [1200, 1250, 1200];
const HOURS = [8, 7, 8];
const DAYS = ["mon", "tue", "wed"] as const;

export function MarineMihon({
  work,
  step,
  onNext,
}: {
  work: string;
  step: MarineStepOf<"mihon">;
  onNext: () => void;
}) {
  const [tab, setTab] = useState(0);
  const [did, setDid] = useState<string[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [viewer, setViewer] = useState<"kanri" | "staff">("kanri");
  const [wage, setWage] = useState(false);
  const [fails, setFails] = useState(0);
  const [v, setV] = useState<{ ok: boolean; text: string } | null>(null);
  const cur = m.tabs[tab]!;
  const need = m.rows.filter((r) => r.found);
  const touched = did.length >= m.tabs.length;
  const compared = found.length >= need.length;
  const has = (id: string) => did.includes(id);

  const act = (id: string) => {
    if (cur.id !== id || has(id)) return;
    setDid((d) => [...d, id]);
    setV({ ok: true, text: m.tabs.find((x) => x.id === id)!.done });
    playSfx("found");
  };
  const row = (r: (typeof m.rows)[number]) => {
    if (!touched || compared || found.includes(r.id)) return;
    const ok = Boolean(r.found);
    logMarine("choice", `${work}:${step.id}:${r.id}`, t("marine.mihonCompare"), r.text, ok);
    setV({ ok, text: (ok ? r.found : r.where) ?? "" });
    playSfx(ok ? "ok" : "ng");
    if (ok) setFound((f) => [...f, r.id]);
    else setFails((n) => n + 1);
  };
  const seeWage = () => {
    if (!compared || viewer !== "staff" || wage) return;
    setWage(true);
    logMarine("choice", `${work}:${step.id}:mieru`, m.mieru, t("marine.mihonWage"), true);
    setV({ ok: true, text: m.mieruFound });
    playSfx("ok");
  };
  const lead = !touched
    ? has(cur.id)
      ? t("marine.mihonNextTab")
      : cur.todo
    : !compared
      ? t("marine.mihonCompareN", { n: need.length - found.length })
      : wage
        ? t("marine.mihonDone")
        : m.mieru;

  const cell = "border border-[#d9dde3] px-2 pt-2 text-base leading-[1.9] font-bold";
  const names = has("touroku") ? m.staff : m.staff.slice(0, 2);
  const op = (id: string, label: string) => (
    <button
      type="button"
      className="btn btn-primary mt-2 min-h-11 self-start px-5"
      onClick={() => act(id)}
      disabled={has(id)}
      data-testid={`marine-op-${id}`}
    >
      <RubyText text={label} />
    </button>
  );

  return (
    <>
      <MarineLead text={lead} done={wage} />
      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1.35fr_1fr] lg:overflow-hidden">
        {/* 左: 試作の 画面 */}
        <section className="flex min-h-0 flex-col p-3 lg:overflow-y-auto">
          <div className="flex min-h-[21rem] flex-col rounded-2xl border-[3px] border-[#5f7387] bg-white">
            <div className="flex flex-wrap items-center gap-2 rounded-t-xl bg-[#5f7387] px-3 pt-1 text-white">
              <span className="text-base leading-[1.9] font-extrabold">
                🧪 <RubyText text={t("marine.mihonTitle")} />
              </span>
              <span className="ml-auto flex items-center gap-1 pb-1">
                <span className="text-sm leading-[1.9] font-bold">
                  <RubyText text={t("marine.mihonViewer")} />
                </span>
                {(["kanri", "staff"] as const).map((x) => (
                  <button
                    key={x}
                    type="button"
                    className={`rounded-lg border-2 px-2 pt-1.5 text-sm leading-[1.8] font-extrabold ${viewer === x ? "border-white bg-white text-[#24426e]" : "border-white/60 bg-transparent text-white"} ${compared && !wage && viewer === "kanri" && x === "staff" ? "animate-pulse" : ""}`}
                    onClick={() => setViewer(x)}
                    data-testid={`marine-viewer-${x}`}
                  >
                    <RubyText
                      text={t(x === "kanri" ? "marine.viewerKanri" : "marine.viewerStaff")}
                    />
                  </button>
                ))}
              </span>
            </div>
            <div className="flex gap-1 border-b-2 border-[#d9dde3] bg-[#eef2f7] px-2 pt-1.5">
              {m.tabs.map((x, i) => (
                <button
                  key={x.id}
                  type="button"
                  className={`rounded-t-lg border-2 border-b-0 px-3 pt-2 text-base leading-[1.9] font-extrabold ${tab === i ? "border-[#5f7387] bg-white" : "border-transparent bg-[#dde5ee]"}`}
                  onClick={() => {
                    setTab(i);
                    setV(null);
                  }}
                  data-testid={`marine-tab-${x.id}`}
                >
                  {has(x.id) ? "✅ " : ""}
                  <RubyText text={x.label} />
                </button>
              ))}
            </div>
            <div className="flex flex-1 flex-col p-3" data-testid={`marine-screen-${cur.id}`}>
              {cur.id === "touroku" && (
                <>
                  <table className="w-full">
                    <tbody>
                      {names.map((n) => (
                        <tr key={n}>
                          <td className={cell}>
                            👤 <RubyText text={n} />
                          </td>
                        </tr>
                      ))}
                      {m.shisetsu.map((n) => (
                        <tr key={n}>
                          <td className={cell}>
                            🏢 <RubyText text={n} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {op("touroku", t("marine.mihonTouroku"))}
                </>
              )}
              {cur.id === "shift" && (
                <table className="w-full text-center">
                  <tbody>
                    <tr className="bg-[#eef2f7]">
                      <td className={cell} />
                      {DAYS.map((d) => (
                        <td key={d} className={cell}>
                          <RubyText text={t(`marine.${d}`)} />
                        </td>
                      ))}
                    </tr>
                    {names.map((n, r) => (
                      <tr key={n}>
                        <td className={cell}>
                          <RubyText text={n} />
                        </td>
                        {DAYS.map((d, c) => {
                          const empty = r === 0 && c === 1 && !has("shift");
                          return (
                            <td key={d} className={cell}>
                              {empty ? (
                                <button
                                  type="button"
                                  className="w-full rounded-lg border-2 border-dashed border-[#e08a1e] bg-[#fff3dc] py-1 font-black"
                                  onClick={() => act("shift")}
                                  aria-label={cur.todo}
                                  data-testid="marine-op-shift"
                                >
                                  ＋
                                </button>
                              ) : (
                                <span className="rounded-md bg-[#dbe6f4] px-2">
                                  <RubyText
                                    text={t((r + c) % 2 ? "marine.shiftNight" : "marine.shiftDay")}
                                  />
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {cur.id === "jisseki" && (
                <>
                  <table className="w-full">
                    <tbody>
                      {names.map((n, i) => (
                        <tr key={n}>
                          <td className={cell}>
                            <RubyText text={n} />
                          </td>
                          <td className={cell}>
                            {i > 0 || has("jisseki") ? (
                              <RubyText text={t("marine.hours", { n: HOURS[i]! })} />
                            ) : (
                              "－"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {op("jisseki", t("marine.mihonJisseki"))}
                </>
              )}
              {cur.id === "kyuyo" && (
                <>
                  <table className="w-full">
                    <tbody>
                      <tr className="bg-[#eef2f7]">
                        <td className={cell} />
                        <td className={cell}>
                          <RubyText text={t("marine.mihonWage")} />
                        </td>
                        <td className={cell}>
                          <RubyText text={t("marine.mihonHours")} />
                        </td>
                        <td className={cell}>
                          <RubyText text={t("marine.mihonPay")} />
                        </td>
                      </tr>
                      {names.map((n, i) => (
                        <tr key={n}>
                          <td className={cell}>
                            <RubyText text={n} />
                          </td>
                          <td className={cell}>
                            <button
                              type="button"
                              className={`rounded-md px-2 font-extrabold ${wage ? "bg-[#fde8e6] text-[#a3352c]" : ""}`}
                              onClick={seeWage}
                              data-testid={`marine-wage-${i}`}
                            >
                              <RubyText
                                text={t("youken.yen", { n: WAGE[i]!.toLocaleString("en-US") })}
                              />
                            </button>
                          </td>
                          <td className={cell}>{HOURS[i]}</td>
                          <td className={cell}>
                            {has("kyuyo") ? (WAGE[i]! * HOURS[i]!).toLocaleString("en-US") : "－"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {op("kyuyo", t("marine.mihonKyuyo"))}
                </>
              )}
            </div>
          </div>
        </section>
        {/* 右: 要件定義書の 行 */}
        <section className="flex min-h-0 flex-col gap-2 bg-[#fffaf0] p-3 lg:overflow-y-auto">
          <p className="text-lg leading-[2] font-black">
            📋 <RubyText text={t("marine.mihonRows")} />
          </p>
          <div className="flex flex-col gap-1.5" data-hint-target="marine-view">
            {m.rows.map((r) => {
              const hit = found.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`rounded-xl border-2 px-3 pt-2 text-left text-base leading-[2] font-extrabold ${hit ? "border-[#e08a1e] bg-[#fff3c4]" : touched && !compared ? "border-[#1d3a5f] bg-white" : "border-[#d9dde3] bg-white"}`}
                  disabled={!touched || compared}
                  onClick={() => row(r)}
                  data-testid={`marine-row-${r.id}`}
                  data-found={String(hit)}
                >
                  {hit ? "❓ " : t("marine.dot")}
                  <RubyText text={r.text} />
                </button>
              );
            })}
          </div>
          <GlossChips texts={m.rows.map((r) => r.text)} />
          {v && <MarineVerdict {...v} />}
          <div className="mt-auto flex flex-row-reverse flex-wrap items-start justify-end gap-2">
            {step.ladder && touched && !compared && <HintLadder ladder={step.ladder} />}
            {touched && !compared && fails >= MARINE_STUCK_AFTER && (
              <MarineBtn
                onClick={() => setFound(need.map((r) => r.id))}
                testId="marine-rescue"
                label="marine.showModel"
                sub
              />
            )}
            {wage && <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />}
          </div>
        </section>
      </div>
    </>
  );
}

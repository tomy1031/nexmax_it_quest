import { useState } from "react";
import type { MarineStepOf } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { MARINE, MARINE_STUCK_AFTER } from "@/lib/marine";
import { logMarine } from "@/lib/marine-log";
import { t } from "@/lib/t";
import { HintLadder } from "@/ui/hud/HintLadder";
import { MarineBtn, MarineFoot, MarineLead, MarineVerdict } from "@/ui/hud/MarineParts";
import { GlossChips } from "@/ui/GlossChips";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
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

  const cell = "border-b-2 border-[#eee4cd] px-3 pt-2.5 pb-0.5 text-lg leading-[1.8] font-bold";
  const names = has("touroku") ? m.staff : m.staff.slice(0, 2);
  const op = (id: string, label: string) => (
    <button
      type="button"
      className="btn btn-primary mt-3 self-start px-6 pt-2.5 pb-1.5 text-lg leading-snug"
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
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[1.35fr_1fr] lg:overflow-hidden">
        {/* 左: 試作の 画面 */}
        <section className="pretty-scroll flex flex-col px-4 pt-3 pb-4 lg:min-h-0 lg:overflow-y-auto">
          <div className="flex min-h-[21rem] flex-col overflow-hidden rounded-[var(--r-box)] bg-[#fffefa] shadow-[var(--lift-s)]">
            <div className="flex flex-wrap items-center gap-2 bg-[#3f6f7c] px-4 pt-1.5 pb-0.5 text-white">
              <span className="text-base leading-[1.9] font-extrabold">
                <EmojiPic ch="🧪" /> <RubyText text={t("marine.mihonTitle")} />
              </span>
              <span className="ml-auto flex items-center gap-1 pb-1">
                <span className="text-sm leading-[1.9] font-bold">
                  <RubyText text={t("marine.mihonViewer")} />
                </span>
                {(["kanri", "staff"] as const).map((x) => (
                  <button
                    key={x}
                    type="button"
                    className={`rounded-full border-2 px-3.5 pt-1.5 text-sm leading-[1.8] font-extrabold ${viewer === x ? "border-[#ffcf4a] bg-[#fff3c4] text-[#47352b]" : "border-white/50 bg-transparent text-white"} ${compared && !wage && viewer === "kanri" && x === "staff" ? "animate-pulse" : ""}`}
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
            <div className="flex gap-1.5 bg-[#d6eef0] px-3 pt-2">
              {m.tabs.map((x, i) => (
                <button
                  key={x.id}
                  type="button"
                  className={`rounded-t-[1rem] px-4 pt-2 text-base leading-[1.9] font-extrabold ${tab === i ? "bg-[#fffefa]" : "bg-[#b9dde1] text-[#33565e]"}`}
                  onClick={() => {
                    setTab(i);
                    setV(null);
                  }}
                  data-testid={`marine-tab-${x.id}`}
                >
                  <EmojiText text={has(x.id) ? "✅ " : ""} />
                  <RubyText text={x.label} />
                </button>
              ))}
            </div>
            <div
              className="flex flex-1 flex-col px-4 pt-2 pb-4"
              data-testid={`marine-screen-${cur.id}`}
            >
              {cur.id === "touroku" && (
                <>
                  <table className="w-full">
                    <tbody>
                      {names.map((n) => (
                        <tr key={n}>
                          <td className={cell}>
                            <EmojiPic ch="👤" className="text-2xl" /> <RubyText text={n} />
                          </td>
                        </tr>
                      ))}
                      {m.shisetsu.map((n) => (
                        <tr key={n}>
                          <td className={cell}>
                            <EmojiPic ch="🏢" className="text-2xl" /> <RubyText text={n} />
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
                    <tr className="bg-[#f7f1e2]">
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
                                  className="w-full rounded-[0.9rem] border-[3px] border-dashed border-[#f0ae22] bg-[#fff3c4] py-1 font-black"
                                  onClick={() => act("shift")}
                                  aria-label={cur.todo}
                                  data-testid="marine-op-shift"
                                >
                                  ＋
                                </button>
                              ) : (
                                <span className="inline-block rounded-full bg-[#cfe9ec] px-3 pt-1">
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
                      <tr className="bg-[#f7f1e2]">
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
                              className={`rounded-md px-2 font-extrabold ${wage ? "bg-[#ffe0da] text-[#9a2f22]" : ""}`}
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
        <section className="pretty-scroll flex flex-col gap-2.5 px-4 pt-3 pb-4 lg:min-h-0 lg:overflow-y-auto">
          <p className="text-xl leading-[1.8] font-black">
            <EmojiPic ch="📋" className="text-2xl" /> <RubyText text={t("marine.mihonRows")} />
          </p>
          <div className="flex flex-col gap-2" data-hint-target="marine-view">
            {m.rows.map((r) => {
              const hit = found.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  data-on={String(hit)}
                  className="pick-card min-h-0 px-4 pt-2 pb-0.5 text-left text-lg leading-[1.9]"
                  disabled={!touched || compared}
                  onClick={() => row(r)}
                  data-testid={`marine-row-${r.id}`}
                  data-found={String(hit)}
                >
                  <span>
                    <EmojiText text={hit ? "❓ " : t("marine.dot")} />
                    <RubyText text={r.text} />
                  </span>
                </button>
              );
            })}
          </div>
          <GlossChips texts={m.rows.map((r) => r.text)} />
          {v && <MarineVerdict {...v} />}
          <MarineFoot>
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
          </MarineFoot>
        </section>
      </div>
    </>
  );
}

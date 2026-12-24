import { useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { playSfx } from "@/lib/audio";
import {
  cleanPlan,
  happyoParts,
  loadMine,
  loadPlan,
  myCard,
  saveMine,
  savePlan,
  type HappyoPlan,
} from "@/lib/happyo";
import { t } from "@/lib/t";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/**
 * チームの 発表の「自分が 言う 文」の カード（第22週の 宿題。docs/design/04_ことばと読む補助.md §15）。/happyo
 * 1. 企画シート（教室で チームで 書いた 物）を 読む。2. 自分の 担当を 選ぶ。3. 自分の 文だけを 発表の 順に 出して 印刷する。
 * 文は 学生が 書いた 物だけ。AI が 文を 作る・直す・訳す 機能は 付けない。確かめるのは 教室（紙を 見ないで 言う）。
 */
export default function HappyoCardScreen() {
  const [, navigate] = useLocation();
  const [plan, setPlan] = useState<HappyoPlan | null>(() => loadPlan());
  const [mine, setMine] = useState<string[]>(() => loadMine());
  const [loadErr, setLoadErr] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const parts = useMemo(() => (plan ? happyoParts(plan) : []), [plan]);
  const card = useMemo(() => myCard(parts, new Set(mine)), [parts, mine]);

  const toggle = (id: string) => {
    playSfx("click");
    const next = mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id];
    setMine(next);
    saveMine(next);
  };

  const readFile = async (f: File) => {
    try {
      const got = cleanPlan(JSON.parse(await f.text()));
      if (!got) throw new Error("bad");
      savePlan(got);
      setPlan(got);
      setLoadErr(false);
    } catch {
      setLoadErr(true);
    }
  };

  return (
    <main
      className="bg-pastel-page pretty-scroll h-full overflow-y-auto print:h-auto print:overflow-visible print:bg-white print:bg-none"
      data-testid="happyo"
    >
      <div className="mx-auto flex w-full max-w-[980px] flex-col gap-4 px-4 pt-3 pb-10 md:px-6 print:max-w-none print:gap-2 print:p-0">
        <header className="relative flex min-h-[76px] flex-wrap items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            className="btn btn-ghost z-10 shrink-0 self-start px-4 py-2 text-sm md:self-center"
            onClick={() => {
              playSfx("click");
              navigate("/skits");
            }}
            data-testid="happyo-back"
          >
            ← <RubyText text={t("wset.back")} />
          </button>
          <div className="pointer-events-none order-last flex w-full justify-center md:absolute md:inset-x-0 md:top-0 md:order-none md:w-auto">
            <div className="relative flex h-[76px] min-w-[300px] items-start justify-center px-12 sm:px-[72px]">
              <img
                src={`${BASE}img/ui/ribbon-rainbow.webp`}
                alt=""
                className="absolute inset-0 h-full w-full drop-shadow-[0_4px_8px_rgba(74,52,38,0.16)]"
              />
              <h1 className="text-ink relative mt-[13px] text-[17px] leading-tight font-black whitespace-nowrap sm:text-[20px]">
                🎤 <RubyText text={t("happyo.title")} />
              </h1>
            </div>
          </div>
          <span className="hidden w-24 md:block" aria-hidden />
        </header>

        <p className="glass-rainbow text-ink rounded-[22px] px-4 py-2.5 text-sm leading-relaxed font-extrabold sm:text-base print:hidden">
          <RubyText text={t("happyo.lead")} />
        </p>

        <div className="glass flex flex-wrap items-center gap-3 rounded-[24px] px-4 py-3 print:hidden">
          <button
            type="button"
            className="btn btn-ghost px-4 py-2 text-base"
            onClick={() => file.current?.click()}
            data-testid="happyo-load"
          >
            <span aria-hidden>📂</span>
            <RubyText text={t("happyo.load")} />
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void readFile(f);
              e.target.value = "";
            }}
            data-testid="happyo-file"
          />
          {card.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost px-4 py-2 text-base"
              onClick={() => {
                playSfx("click");
                window.print();
              }}
              data-testid="happyo-print"
            >
              <span aria-hidden>🖨️</span>
              <RubyText text={t("wset.print")} />
            </button>
          )}
        </div>
        {loadErr && (
          <p className="font-extrabold text-[#c43a4b] print:hidden" data-testid="happyo-load-err">
            <RubyText text={t("happyo.loadErr")} />
          </p>
        )}

        {!plan ? (
          <p
            className="glass text-ink rounded-[22px] px-4 py-3 font-bold"
            data-testid="happyo-none"
          >
            <RubyText text={t("happyo.none")} />
          </p>
        ) : (
          <>
            <section
              className="glass-rainbow flex flex-col gap-2 rounded-[26px] px-5 py-4 print:hidden"
              data-testid="happyo-pick"
            >
              <h2 className="text-ink text-lg font-black">
                <RubyText text={t("happyo.pickTitle")} />
              </h2>
              <p className="text-cocoa text-sm font-bold">
                <RubyText text={t("happyo.pickHelp")} />
              </p>
              <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {parts.map((p, i) => {
                  const on = mine.includes(p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        className={`flex w-full items-start gap-2 rounded-2xl border-[3px] px-3 py-2 text-left ${on ? "border-[#2d6fb0] bg-[#eaf3fc]" : "border-[#e6d4b3] bg-white/85"}`}
                        aria-pressed={on}
                        onClick={() => toggle(p.id)}
                        data-testid={`happyo-part-${p.id}`}
                      >
                        <span className="text-cocoa w-6 shrink-0 pt-1 text-right font-black tabular-nums">
                          {i + 1}
                        </span>
                        <span aria-hidden className="pt-0.5 text-xl">
                          {on ? "☑" : "☐"}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="text-ink font-extrabold">
                            <RubyText text={p.title} />
                          </span>
                          <span className="text-cocoa truncate text-xs font-bold">
                            <RubyText text={p.lines[0] ?? ""} />
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <GlossChips texts={parts.flatMap((p) => [p.title, p.lines[0]])} />
            </section>

            <section
              className="flex flex-col gap-3 rounded-[26px] border-[3px] border-[#e6d4b3] bg-white px-5 py-4 print:border-[#4a3426] print:px-2"
              data-testid="happyo-card"
            >
              <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[#4a3426] pb-1">
                <h2 className="text-ink text-xl font-black">
                  <RubyText text={t("happyo.cardTitle", { team: plan.teamName })} />
                </h2>
                <p className="text-base font-bold">
                  <RubyText text={t("wset.printName")} />
                  <span className="inline-block w-48 border-b border-[#4a3426]" />
                </p>
              </div>
              {card.length === 0 ? (
                <p className="text-cocoa font-bold" data-testid="happyo-card-empty">
                  <RubyText text={t("happyo.cardEmpty")} />
                </p>
              ) : (
                <ol className="flex flex-col gap-3">
                  {card.map((c) => (
                    <li
                      key={c.part.id}
                      className="flex flex-col gap-1 rounded-2xl border-2 border-[#bcd6ef] px-3 py-2 print:break-inside-avoid print:border-[#4a3426]"
                      data-testid="happyo-item"
                      data-part={c.part.id}
                    >
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#2d6fb0] px-3 pt-2.5 pb-0.5 text-xs leading-tight font-extrabold text-white print:border print:border-[#4a3426] print:bg-white print:text-[#4a3426]">
                          <RubyText text={t("happyo.order", { n: c.order })} />
                        </span>
                        <span className="text-ink font-extrabold">
                          <RubyText text={c.part.title} />
                        </span>
                      </p>
                      {(c.order === 1 || c.cue) && (
                        <p className="text-cocoa text-sm font-bold" data-testid="happyo-cue">
                          <RubyText
                            text={c.cue ? t("happyo.cue", { line: c.cue }) : t("happyo.first")}
                          />
                        </p>
                      )}
                      {c.part.lines.map((line, j) => (
                        <p
                          key={j}
                          className="text-ink text-lg leading-[2] font-extrabold"
                          lang="ja"
                          data-testid="happyo-line"
                        >
                          <RubyText text={line} />
                        </p>
                      ))}
                    </li>
                  ))}
                </ol>
              )}
              <p className="text-cocoa text-sm font-bold">
                <RubyText text={`${t("happyo.printHow")} ${t("happyo.factNote")}`} />
              </p>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

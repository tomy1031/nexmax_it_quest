import { useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { GuideSay, ScreenHead } from "@/app/screen-parts";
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
import { EmojiPic } from "@/ui/EmojiPic";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { IconCheck } from "@/ui/icons";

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
        <ScreenHead
          onBack={() => navigate("/skits")}
          testid="happyo-back"
          icon="🎤"
          title={t("happyo.title")}
        />

        <GuideSay pose="guide" text={t("happyo.lead")} />

        <div className="flex flex-wrap items-center gap-2.5 px-1 print:hidden">
          <button
            type="button"
            className="btn btn-sub px-4 pt-2.5 pb-1.5 text-base leading-snug"
            onClick={() => file.current?.click()}
            data-testid="happyo-load"
          >
            <EmojiPic ch="📂" className="text-xl" />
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
              className="btn btn-sub px-4 pt-2.5 pb-1.5 text-base leading-snug"
              onClick={() => {
                playSfx("click");
                window.print();
              }}
              data-testid="happyo-print"
            >
              <EmojiPic ch="🖨️" className="text-xl" />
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
            className="glass text-ink rounded-[var(--r-box)] px-6 py-5 text-lg leading-loose font-bold"
            data-testid="happyo-none"
          >
            <RubyText text={t("happyo.none")} />
          </p>
        ) : (
          <>
            <section
              className="glass-rainbow flex flex-col gap-2 rounded-[var(--r-card)] px-5 pt-5 pb-5 print:hidden"
              data-testid="happyo-pick"
            >
              <h2 className="text-ink text-2xl leading-relaxed font-black">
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
                        className="pick-card h-full w-full items-center px-3 py-2.5 text-left"
                        aria-pressed={on}
                        onClick={() => toggle(p.id)}
                        data-testid={`happyo-part-${p.id}`}
                      >
                        <span
                          aria-hidden
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border-[3px] ${on ? "border-[var(--c-green)] bg-[var(--c-green)] text-white" : "border-[#d9c39d] bg-white"}`}
                        >
                          {on && <IconCheck className="h-5 w-5" />}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="text-ink text-lg leading-[1.8] font-extrabold">
                            {i + 1}.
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
              className="paper-lined flex flex-col gap-3 rounded-[var(--r-card)] border-4 border-white bg-[#fffefa] px-6 py-5 shadow-[var(--lift)] print:border print:border-[#4a3426] print:bg-white print:bg-none print:px-2 print:shadow-none"
              data-testid="happyo-card"
            >
              <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[#d9c39d] pb-1 print:border-[#4a3426]">
                <h2 className="text-ink text-2xl font-black">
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
                      className="flex flex-col gap-1 rounded-[var(--r-box)] bg-white px-4 py-3 shadow-[var(--lift-s)] print:break-inside-avoid print:border print:border-[#4a3426] print:shadow-none"
                      data-testid="happyo-item"
                      data-part={c.part.id}
                    >
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="tag tag-teal text-sm print:border print:border-[#4a3426] print:bg-white print:text-[#4a3426]">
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
                          className="text-ink text-xl leading-[2] font-extrabold print:text-lg"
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

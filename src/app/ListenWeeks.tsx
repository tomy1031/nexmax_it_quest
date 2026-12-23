import { useLocation } from "wouter";
import { kindOf, stageLabelOf } from "@/app/listen-labels";
import { playSfx } from "@/lib/audio";
import { useLineSaves } from "@/lib/listening/lines-store";
import { canPractice, lineBests, practiceWeeks } from "@/lib/listening/practice";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/** 文ごとの ％の 小さい 棒（緑 = 100％）。 */
function Bests({ bests }: { bests: number[] }) {
  return (
    <span className="flex w-full items-end gap-1" aria-hidden>
      {bests.map((b, i) => (
        <span key={i} className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#efe2c8]">
          <span
            className={`block h-full rounded-full ${b >= 100 ? "bg-[#1f9b6c]" : "bg-[#2d9ae8]"}`}
            style={{ width: `${b}%` }}
          />
        </span>
      ))}
    </span>
  );
}

/** 週ごとの 札（一覧の 画面と、宿題の 一覧で 使う）。 */
export function ListenWeeks() {
  const [, navigate] = useLocation();
  const stages = useGame((s) => s.stages);
  const progress = useLineSaves((s) => s.progress);
  return (
    <div className="flex flex-col gap-3" data-testid="listen-weeks">
      {practiceWeeks().map(({ week, files }) => (
        <section key={week} className="flex flex-col gap-2 md:flex-row" data-week={week}>
          <h2 className="h-fit w-fit shrink-0 rounded-full bg-[#2d6fb0] px-3 pt-2.5 pb-1 text-center text-sm leading-tight font-extrabold text-white md:mt-3 md:w-24">
            <RubyText text={t("listenList.week", { n: week })} />
          </h2>
          <ul className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
            {files.map((f) => {
              const open = canPractice(f, stages, progress);
              const bests = lineBests(f, progress[f.id]);
              const full = bests.filter((b) => b >= 100).length;
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    disabled={!open}
                    className={`glass flex h-full w-full flex-col items-start gap-1.5 rounded-[24px] border-[3px] px-4 py-3 text-left transition ${open ? "border-[#e6d4b3] hover:-translate-y-0.5" : "border-dashed border-[#d9c29a]"}`}
                    onClick={() => {
                      playSfx("click");
                      navigate(`/listen/${f.id}`);
                    }}
                    data-testid={`listen-open-${f.id}`}
                  >
                    <span className="flex w-full items-center gap-2">
                      <span aria-hidden className="text-xl">
                        {open ? "🎧" : "🔒"}
                      </span>
                      <span className="text-ink min-w-0 flex-1 text-lg leading-snug font-black">
                        <RubyText text={f.title} />
                      </span>
                      <span className="rounded-full bg-[#6e5648] px-2.5 pt-2 pb-0.5 text-xs leading-tight font-extrabold whitespace-nowrap text-white">
                        <RubyText text={kindOf(f)} />
                      </span>
                    </span>
                    {open ? (
                      <>
                        <Bests bests={bests} />
                        <span className="text-cocoa text-sm leading-relaxed font-bold">
                          <RubyText
                            text={
                              bests.some(Boolean)
                                ? t("listenList.full", { n: full, total: bests.length })
                                : t("listenList.new")
                            }
                          />
                        </span>
                      </>
                    ) : (
                      <span className="text-cocoa text-sm leading-relaxed font-bold">
                        <RubyText text={t("listenList.locked", { stage: stageLabelOf(f) })} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

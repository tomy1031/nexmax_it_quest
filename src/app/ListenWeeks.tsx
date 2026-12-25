import { useLocation } from "wouter";
import { kindOf, stageLabelOf } from "@/app/listen-labels";
import { Thumb } from "@/app/thumbs";
import { playSfx } from "@/lib/audio";
import { useLineSaves } from "@/lib/listening/lines-store";
import { canPractice, lineBests, practiceWeeks } from "@/lib/listening/practice";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { GameIcon } from "@/ui/GameIcon";
import { RubyText } from "@/ui/RubyText";

/** 文ごとの ％の 小さい 棒（緑 = 100％）。 */
function Bests({ bests }: { bests: number[] }) {
  return (
    <span className="flex w-full items-end gap-1" aria-hidden>
      {bests.map((b, i) => (
        <span key={i} className="h-3 flex-1 overflow-hidden rounded-full bg-[#eadfc8]">
          <span
            className={`block h-full rounded-full ${b >= 100 ? "bg-[var(--c-green)]" : "bg-[#4fb3d9]"}`}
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
    <div
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
      data-testid="listen-weeks"
    >
      {practiceWeeks().map(({ week, files }) => (
        <section key={week} className="contents" data-week={week}>
          <h2 className="sr-only">
            <RubyText text={t("listenList.week", { n: week })} />
          </h2>
          <ul className="contents">
            {files.map((f) => {
              const open = canPractice(f, stages, progress);
              const bests = lineBests(f, progress[f.id]);
              const full = bests.filter((b) => b >= 100).length;
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    disabled={!open}
                    className="pick-card h-full w-full items-center py-2.5 pr-4 pl-2.5 text-left disabled:bg-[#fffaeb]/85 disabled:opacity-100"
                    onClick={() => {
                      playSfx("click");
                      navigate(`/listen/${f.id}`);
                    }}
                    data-testid={`listen-open-${f.id}`}
                  >
                    <span className="relative shrink-0">
                      <Thumb
                        of="talks"
                        id={f.id}
                        className={`h-24 w-24 ${open ? "" : "opacity-75"}`}
                      />
                      {!open && (
                        <span className="absolute inset-0 grid place-items-center">
                          <GameIcon name="lock" className="h-11 w-11" />
                        </span>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                      <span className="flex flex-wrap gap-1.5" aria-hidden>
                        <span className="tag tag-teal px-2.5 text-xs">
                          <RubyText text={t("listenList.week", { n: week })} />
                        </span>
                        <span className="tag px-2.5 text-xs">
                          <RubyText text={kindOf(f)} />
                        </span>
                      </span>
                      <span className="text-ink text-lg leading-[1.75] font-black">
                        <RubyText text={f.title} />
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
                    </span>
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

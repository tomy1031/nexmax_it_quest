import { useState } from "react";
import { WATERFALL_MAP } from "@/app/library/games/waterfall/quest-art";
import { markOf, TAKI, type TakiMark } from "@/lib/taki";
import { useTaki } from "@/lib/taki-store";
import { t } from "@/lib/t";
import { playActions, usePlay } from "@/stages/play-store";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";

/**
 * かべの 滝の 地図を 大きく 見る 画面（docs/design/24_レクチャーの時間.md §3-5）。
 * いまの 段の 短い 説明が 開いて いる。ほかの 段も 押すと 読める。問題は 出さない。
 */
export function TakiMapView({ onClose }: { onClose: () => void }) {
  const stageId = usePlay((s) => s.stageId);
  const sectionId = usePlay((s) => s.sectionId);
  const team = useTaki((s) => s.team);
  const mark: TakiMark = markOf(stageId, sectionId) ?? { at: 0, from: null };
  const [open, setOpen] = useState(mark.at);
  return (
    <div
      className="glass-rainbow pop text-ink flex max-h-full w-full max-w-3xl flex-col gap-2 overflow-y-auto rounded-[30px] p-4"
      role="dialog"
      aria-labelledby="taki-map-title"
      data-testid="taki-map"
      data-at={TAKI.steps[mark.at]!.id}
    >
      <h2 id="taki-map-title" className="text-center text-2xl font-extrabold">
        <RubyText text={t("taki.mapTitle")} />
      </h2>
      {/* どの 仕事の 地図か（2つ目の 仕事で、印は はじめに もどる） */}
      {mark.page && (
        <p
          className="self-center rounded-full bg-[#1f6e94] px-3 pt-2 pb-0.5 text-base leading-tight font-extrabold text-white"
          data-testid="taki-map-page"
        >
          <RubyText text={mark.page} />
        </p>
      )}
      <div className="flex gap-3 sm:gap-4">
        <img
          src={WATERFALL_MAP}
          alt=""
          className="hidden w-36 self-start rounded-xl border-2 border-[#2f6e8f] [image-rendering:pixelated] sm:block"
        />
        <ol className="flex min-w-0 flex-1 flex-col gap-1.5">
          {TAKI.steps.map((s, i) => {
            const here = i === mark.at;
            const was = i === mark.from;
            return (
              <li key={s.id} className="cream-box rounded-2xl p-1">
                <button
                  type="button"
                  className={`flex min-h-11 w-full flex-wrap items-center gap-x-3 rounded-xl px-3 py-1 text-left text-lg font-extrabold ${here ? "bg-[#1f6e94] text-white" : "text-ink"}`}
                  aria-expanded={open === i}
                  onClick={() => setOpen(i)}
                  data-testid={`taki-step-${s.id}`}
                >
                  <span aria-hidden>{i + 1}</span>
                  <RubyText text={s.name} />
                  {here && (
                    <span className="rounded-full bg-white px-3 text-base text-[#1f5d7d]">
                      <RubyText text={t(mark.from === null ? "taki.mapHere" : "taki.mapBack")} />
                    </span>
                  )}
                  {was && (
                    <span className="rounded-full border-2 border-dashed border-[#1f6e94] px-3 text-base">
                      <RubyText text={t("taki.mapWas")} />
                    </span>
                  )}
                </button>
                {open === i && (
                  <div className="px-3 pt-1 pb-2 text-lg leading-[2.25] font-bold">
                    <p className="text-cocoa text-base">
                      <RubyText text={`${s.term}（${s.en}）`} />
                    </p>
                    {s.text.map((x) => (
                      <p key={x}>
                        <RubyText text={x} />
                      </p>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <GlossChips texts={TAKI.steps.map((s) => s.name)} />
      {team.length > 0 && (
        <p className="font-bold" data-testid="taki-map-team">
          <RubyText text={t("taki.mapTeam")} /> {team.join(" / ")}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary min-h-12 self-center px-8 text-lg"
        onClick={onClose}
        data-testid="taki-map-close"
      >
        <RubyText text={t("hud.close")} />
      </button>
    </div>
  );
}

/** かべの 地図を 台本の 外で 押した とき（台本は 待たない。WhyCard と 同じ 出し方）。 */
export function TakiMapCard() {
  const open = usePlay((s) => s.takiMap);
  if (!open) return null;
  return (
    <div className="pointer-events-auto absolute inset-0 z-[60] grid place-items-center overflow-y-auto bg-[#3b2c23]/45 p-3">
      <TakiMapView onClose={() => playActions.closeTakiMap()} />
    </div>
  );
}

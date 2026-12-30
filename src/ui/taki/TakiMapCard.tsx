import { useState } from "react";
import { WATERFALL_MAP } from "@/app/library/games/waterfall/quest-art";
import { markOf, TAKI, type TakiMark } from "@/lib/taki";
import { useTaki } from "@/lib/taki-store";
import { t } from "@/lib/t";
import { playActions, usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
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
      className="glass-rainbow pop text-ink flex max-h-full w-full max-w-4xl flex-col gap-2.5 overflow-y-auto rounded-[2.2rem] px-4 pt-3.5 pb-4 sm:px-6"
      role="dialog"
      aria-labelledby="taki-map-title"
      data-testid="taki-map"
      data-at={TAKI.steps[mark.at]!.id}
    >
      {/* 題と、どの 仕事の 地図か（2つ目の 仕事で、印は はじめに もどる）。1行に ならべて「とじる」まで 見える ように する */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <h2
          id="taki-map-title"
          className="work-head w-fit rounded-full! px-10 pt-3 pb-1 text-xl leading-snug font-extrabold text-white! [&_rt]:text-white"
        >
          <RubyText text={t("taki.mapTitle")} />
        </h2>
        {mark.page && (
          <p className="tag tag-teal text-base" data-testid="taki-map-page">
            <RubyText text={mark.page} />
          </p>
        )}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:gap-5">
        {/* 滝の 絵。段の 番号は 上から 1〜5（いまの 段だけ 大きく 光る） */}
        <div className="relative h-44 shrink-0 overflow-hidden rounded-[1.6rem] shadow-[var(--lift)] sm:h-auto sm:w-64">
          <img
            src={WATERFALL_MAP}
            alt=""
            className="absolute inset-0 h-full w-full object-cover [image-rendering:pixelated]"
          />
          {TAKI.steps.map((s, i) => (
            <span
              key={s.id}
              aria-hidden
              className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full font-black text-white ${i === mark.at ? "h-11 w-11 border-4 border-white bg-[#c14a38] text-xl" : "h-8 w-8 border-2 border-white bg-[#17697a] text-base"}`}
              style={{ left: `${i % 2 ? 72 : 28}%`, top: `${14 + i * 18}%` }}
            >
              {i + 1}
            </span>
          ))}
        </div>
        <ol className="flex min-w-0 flex-1 flex-col gap-2">
          {TAKI.steps.map((s, i) => {
            const here = i === mark.at;
            const was = i === mark.from;
            return (
              <li
                key={s.id}
                className={`rounded-[1.4rem] ${open === i ? "bg-white shadow-[var(--lift-s)]" : ""}`}
              >
                <button
                  type="button"
                  className={`pick-card w-full flex-wrap items-center gap-x-3 px-3 pt-2 pb-1 text-left text-xl leading-snug font-extrabold ${here ? "bg-[#1d7a86]! text-white! [&_rt]:text-white" : ""}`}
                  aria-expanded={open === i}
                  onClick={() => setOpen(i)}
                  data-testid={`taki-step-${s.id}`}
                >
                  <span
                    aria-hidden
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-lg ${here ? "bg-white text-[#17697a]" : "bg-[#17697a] text-white"}`}
                  >
                    {i + 1}
                  </span>
                  <RubyText text={s.name} />
                  {here && (
                    <span className="rounded-full bg-[#ffeeb8] px-3 pt-1 text-base text-[#7a3f10] [&_rt]:text-[#7a3f10]">
                      <RubyText text={t(mark.from === null ? "taki.mapHere" : "taki.mapBack")} />
                    </span>
                  )}
                  {was && (
                    <span className="rounded-full border-2 border-dashed border-[#17697a] px-3 pt-1 text-base">
                      <RubyText text={t("taki.mapWas")} />
                    </span>
                  )}
                </button>
                {open === i && (
                  <div className="px-5 pt-2 pb-3 text-lg leading-[1.95] font-bold">
                    <p className="text-base text-[#17697a]">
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
        className="btn btn-primary min-h-14 self-center px-12 text-xl"
        onClick={onClose}
        data-testid="taki-map-close"
      >
        <BtnIcon name="close" />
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
    <div className="veil pointer-events-auto absolute inset-0 z-[60] grid place-items-center overflow-y-auto p-3">
      <TakiMapView onClose={() => playActions.closeTakiMap()} />
    </div>
  );
}

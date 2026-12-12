import { useEffect, useRef } from "react";
import type { Season } from "@/lib/season";
import { t } from "@/lib/t";
import { areaProgress, type AreaTheme, type TownArea } from "@/three/town-layout";
import { GameIcon } from "@/ui/GameIcon";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/** クリアした 店の ネクマックス（academy と 同じ 絵。新しい 絵は 作らない）。 */
const NEXMAX_POSES = ["hello.webp", "cheer.webp", "guide.webp"] as const;

/**
 * ステージ選択の 縦型「全ステージ 一覧（順番）」（docs/design/10_ステージ選択と今後のステージ.md）。
 * 全ステージを エリアごとに 順番に 見渡せ、押すと そのエリアと ステージカードが 同時に 切り替わる。
 */
export function TownMap<Id extends string | number>({
  areas,
  activeArea,
  selected,
  onSelect,
  onSelectArea,
  night,
  season,
  onClose,
}: {
  areas: readonly TownArea<Id>[];
  activeArea: AreaTheme;
  selected: Id;
  onSelect: (id: Id) => void;
  onSelectArea: (area: AreaTheme) => void;
  /** 全部の 建物を クリアした（夜）。 */
  night: boolean;
  season: Season;
  onClose?: () => void;
}) {
  const areaRefs = useRef<Partial<Record<AreaTheme, HTMLDivElement | null>>>({});
  useEffect(() => {
    const el = areaRefs.current[activeArea];
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeArea]);

  let poseIdx = 0;
  return (
    <aside
      className={`game-card flex max-h-[500px] w-full flex-col overflow-hidden rounded-[26px] transition-colors duration-700 lg:w-[248px] lg:shrink-0 ${
        night ? "border-[#5a6cb0] bg-[#243160]/95 text-white" : ""
      }`}
      role="tablist"
      aria-label={t("select.townMap")}
      data-testid="town-map"
      data-night={night}
      data-season={season}
    >
      {/* ヘッダー */}
      <div
        className={`flex items-center justify-between gap-1.5 border-b px-3.5 py-2.5 ${
          night ? "border-[#3f4f8a] bg-[#1c2750]/85" : "border-[#ecdcc2] bg-[#fff5e2]/90"
        }`}
      >
        <div className="flex flex-col leading-tight">
          <span className={`text-sm font-extrabold ${night ? "text-white" : "text-ink"}`}>
            <RubyText text={t("select.stageList")} />
          </span>
          <span className={`text-[11px] font-bold ${night ? "text-[#cdd8ff]" : "text-cocoa"}`}>
            （<RubyText text={t("select.stageListSub")} />）
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {night && (
            <span aria-hidden className="text-base leading-none" data-testid="town-night">
              🌙
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="btn btn-sub px-2.5 py-1 text-xs"
              data-testid="town-map-close"
            >
              <RubyText text={t("hud.close")} />
            </button>
          )}
        </div>
      </div>

      {/* エリア別の 縦型タイムライン一覧（スクロール対応） */}
      <div className="pretty-scroll flex flex-1 flex-col gap-2 overflow-y-auto px-2.5 py-2">
        {areas.map((area) => {
          const isCurrentArea = area.id === activeArea;
          const prog = areaProgress(area);
          return (
            <div
              key={area.id}
              ref={(el) => {
                areaRefs.current[area.id] = el;
              }}
              className="flex flex-col gap-1"
            >
              <button
                type="button"
                onClick={() => onSelectArea(area.id)}
                className={`flex items-center justify-between gap-1 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-extrabold transition ${
                  isCurrentArea
                    ? "bg-[#235d6e] text-white shadow-xs"
                    : night
                      ? "bg-[#32427c] text-white hover:bg-[#3d4f92]"
                      : "text-ink bg-[#f3e7d1] hover:bg-[#ead9bc]"
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <img src={`${BASE}${area.iconImg}`} alt="" className="h-4 w-4 shrink-0" />
                  <RubyText text={t(area.badgeKey)} />
                </span>
                <span className="shrink-0 opacity-90">
                  {prog.done}/{prog.total}
                </span>
              </button>

              <div className="flex flex-col gap-1 pl-0.5">
                {area.spots.map((s) => {
                  const on = selected === s.id;
                  const pose = s.cleared ? NEXMAX_POSES[poseIdx++ % NEXMAX_POSES.length] : null;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      className={`relative flex w-full items-center gap-1.5 rounded-2xl border-2 px-2 py-1.5 text-left text-xs leading-tight font-extrabold transition-transform ${
                        s.isNew && !s.cleared ? "next-glow" : ""
                      } ${
                        on
                          ? "border-[#7cf2c0] bg-[linear-gradient(180deg,#2bb980,#1d8e61)] text-white shadow-sm"
                          : s.isNew && !s.cleared
                            ? "text-ink border-[#38bdf8] bg-[#effaff] hover:-translate-y-0.5"
                            : night
                              ? "border-[#3c4d87] bg-[#2f3e75] text-white hover:bg-[#3a4b88]"
                              : s.locked
                                ? "text-cocoa/85 border-[#e8dcc7] bg-[#f7f1e5] hover:bg-[#efe6d6]"
                                : "text-ink border-[#e7d6b8] bg-[#fffdf8] hover:-translate-y-0.5 hover:border-[#7cd6b0]"
                      }`}
                      onClick={() => onSelect(s.id)}
                      data-testid={`list-stage-tab-${s.id}`}
                      data-cleared={s.cleared}
                      data-next={s.isNew && !s.cleared}
                    >
                      {/* 状態バッジ（nanobanana アイコン / 番号） */}
                      <span
                        aria-hidden
                        className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-black ${
                          s.cleared
                            ? "bg-transparent"
                            : on
                              ? "bg-white text-[#1d8e61]"
                              : s.locked
                                ? "bg-transparent"
                                : "bg-[#5c463a] text-white"
                        }`}
                      >
                        {s.cleared ? (
                          <GameIcon name="check" className="h-5 w-5" />
                        ) : on ? (
                          "▶"
                        ) : s.locked ? (
                          <GameIcon name="lock" className="h-4 w-4" />
                        ) : (
                          (s.order ?? s.icon)
                        )}
                      </span>

                      <span className="min-w-0 flex-1 truncate">
                        <RubyText text={s.label} />
                      </span>

                      {/* クリアした 店の ネクマックス */}
                      {pose && (
                        <img
                          src={`${BASE}img/nexmax/${pose}`}
                          alt=""
                          aria-hidden
                          className="pointer-events-none -my-1 h-5 w-5 shrink-0"
                          data-testid={`town-nexmax-${s.id}`}
                        />
                      )}

                      {/* 上級の ある 店の 印（上級を クリアすると ✓） */}
                      {s.adv && (
                        <span
                          className={`flex shrink-0 items-center gap-0.5 rounded-full px-1 py-0.5 text-[10px] leading-none text-white ${
                            s.adv.cleared ? "bg-[#1f9b6c]" : "bg-[#c2410c]"
                          }`}
                          aria-label={t("select.townAdv")}
                          data-testid={`town-adv-${s.id}`}
                          data-cleared={s.adv.cleared}
                        >
                          <GameIcon name="fire" className="h-3 w-3" />
                          {s.adv.cleared && <span aria-hidden>✓</span>}
                        </span>
                      )}

                      {s.isNew && (
                        <span
                          aria-hidden
                          className="absolute -top-1 -right-1 grid h-4 w-4 place-items-center"
                        >
                          <GameIcon name="star" className="h-4 w-4" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

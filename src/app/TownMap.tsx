import type { Season } from "@/lib/season";
import { t } from "@/lib/t";
import type { TownRow } from "@/three/town-layout";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/** クリアした 店の ネクマックス（academy と 同じ 絵。新しい 絵は 作らない。3D の 町と 同じ 順）。 */
const NEXMAX_POSES = ["hello.webp", "cheer.webp", "guide.webp"] as const;

/**
 * ステージ選択の「町の 一覧」（右上。docs/design/00_全体設計.md §2.1）。
 * ステージは うしろの 3D の 町（src/three/HubTown.tsx）の 建物を 押して 選ぶ。
 * この 一覧は、3D の 町が 見えにくい 人の ための 小さい 札の 列で、押すと 3D の 建物と 同じ 動き（カードが 開く）。
 * 町の 様子（クリア ✓・かぎ・上級の 🔥・クリアした 店の ネクマックス・夜・季節）は、3D の 町と 同じ データから 出す。
 */
export function TownMap<Id extends string | number>({
  rows,
  selected,
  onSelect,
  night,
  season,
}: {
  rows: readonly TownRow<Id>[];
  selected: Id;
  onSelect: (id: Id) => void;
  /** 全部の 建物を クリアした（3D の 町も 夜）。 */
  night: boolean;
  season: Season;
}) {
  let poseIdx = 0;
  return (
    <div
      className={`relative flex flex-col gap-1 rounded-[20px] border-2 px-2 py-1.5 shadow transition-colors duration-700 ${
        night ? "border-[#3d4a7a] bg-[#2a3768]/95" : "border-[#e6d3b3] bg-[#fffaf0]/90"
      }`}
      role="tablist"
      aria-label={t("select.townMap")}
      data-testid="town-map"
      data-night={night}
      data-season={season}
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <span className={`text-xs font-extrabold ${night ? "text-white" : "text-cocoa"}`}>
          <RubyText text={t("town.hint")} />
        </span>
        {night && (
          <span aria-hidden className="text-sm leading-none" data-testid="town-night">
            🌙
          </span>
        )}
      </div>
      {rows.map((row) => (
        <div key={row.labelKey} className="flex flex-wrap items-center gap-1">
          <span className="grid min-w-10 place-items-center rounded-full bg-[#5a4636] px-1.5 py-0.5 text-xs font-extrabold text-white">
            <RubyText text={t(row.labelKey)} />
          </span>
          {row.spots.map((s) => {
            const on = selected === s.id;
            const pose = s.cleared ? NEXMAX_POSES[poseIdx++ % NEXMAX_POSES.length] : null;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={on}
                className={`relative flex items-center gap-0.5 rounded-full border-2 py-0.5 pr-2 pl-1 text-xs leading-tight font-extrabold whitespace-nowrap text-white shadow-sm transition hover:-translate-y-0.5 ${
                  on ? "border-[#7cf2c0] bg-[#1f7a55]" : "border-transparent bg-[#5a4636]"
                } ${s.locked ? "opacity-60" : ""}`}
                onClick={() => onSelect(s.id)}
                data-testid={`stage-tab-${s.id}`}
                data-cleared={s.cleared}
              >
                <span aria-hidden className="text-sm leading-none">
                  {s.locked ? "🔒" : s.icon}
                </span>
                <RubyText text={s.label} />
                {s.cleared && (
                  <span aria-hidden className="text-[#ffe27a]">
                    ✓
                  </span>
                )}
                {/* クリアした 店の ネクマックス */}
                {pose && (
                  <img
                    src={`${BASE}img/nexmax/${pose}`}
                    alt=""
                    aria-hidden
                    className="pointer-events-none -my-1 h-5 w-5"
                    data-testid={`town-nexmax-${s.id}`}
                  />
                )}
                {/* 上級の ある 店の 印（上級を クリアすると ✓） */}
                {s.adv && (
                  <span
                    className={`ml-0.5 flex items-center rounded-full px-1 leading-4 ${s.adv.cleared ? "bg-[#1f9b6c]" : "bg-[#c2410c]"}`}
                    aria-label={t("select.townAdv")}
                    data-testid={`town-adv-${s.id}`}
                    data-cleared={s.adv.cleared}
                  >
                    <span aria-hidden>🔥</span>
                    {s.adv.cleared && <span aria-hidden>✓</span>}
                  </span>
                )}
                {s.isNew && (
                  <span
                    aria-hidden
                    className="absolute -top-1 -right-1 grid h-3.5 w-3.5 place-items-center rounded-full bg-[#e25868] text-[9px] text-white"
                  >
                    ✦
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

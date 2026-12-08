import type { ReactNode } from "react";
import { currentSeason, type Season } from "@/lib/season";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/** 季節の 木の 色（src/lib/season.ts。3D の 町の 木と 同じ 考え: 春 桜・夏 緑・秋 イチョウ・冬 はだかの 木）。 */
const TREE: Record<Season, { crown: string | null; snow?: boolean }> = {
  spring: { crown: "#f6b8cc" },
  summer: { crown: "#5fbf6e" },
  autumn: { crown: "#f2b630" },
  winter: { crown: null, snow: true },
};

/** クリアした 店の 前に 立つ ネクマックス（academy と 同じ 絵。新しい 絵は 作らない）。 */
const NEXMAX_POSES = ["hello.webp", "cheer.webp", "guide.webp"] as const;

/**
 * ステージ選択の「町の 地図」（docs/design/07_好奇心と日本の生活.md §6「遊び心」）。
 * タブの かわりに、小さい 町の 建物（家と 駅・会社・食堂・居酒屋・コンビニ）を 押して ステージを 選ぶ。
 * クリアした 建物は 窓に 明かりが つく。まだ 開いて いない 建物は 色が うすく、かぎの 印が 出る。
 * 上の 通り = 仕事（ステージ 1〜3）／下の 通り = 生活。押した あとの カードは 今までと 同じ。
 *
 * 町が 育つ（07 の E1・A6。docs/design/00_全体設計.md「町の 地図が 育つ」）:
 * - 上級の ある 店（食堂・居酒屋）に 小さい 🔥。上級を クリアすると ✓。
 * - クリアした 店の 前に 小さい ネクマックスが 立つ。
 * - 木の 色は 季節（src/lib/season.ts）で かわる。
 * - 全部の 建物を クリアすると 夜に なり、空が 紺色に、全部の 窓に 明かりが つく。
 */
export type TownSpot<Id extends string | number> = {
  id: Id;
  /** 建物の 下の 札（ふりがなは RubyText が 付ける）。 */
  label: ReactNode;
  /** 屋根の 上の 印（絵文字 1つ。建物の 種類）。 */
  icon: string;
  /** 屋根と かべの 色。 */
  roof: string;
  wall: string;
  cleared: boolean;
  locked: boolean;
  isNew: boolean;
  /** 上級の ある 店だけ。cleared = 上級を クリアした。 */
  adv?: { cleared: boolean };
};

export function TownMap<Id extends string | number>({
  rows,
  selected,
  onSelect,
}: {
  rows: readonly { labelKey: UiKey; spots: readonly TownSpot<Id>[] }[];
  selected: Id;
  onSelect: (id: Id) => void;
}) {
  const season = currentSeason();
  const tree = TREE[season];
  const spots = rows.flatMap((r) => r.spots);
  // 全部 クリア → 夜（まだ 開いて いない 建物が あれば 昼の まま）
  const night = spots.length > 0 && spots.every((s) => s.cleared);
  let poseIdx = 0;
  return (
    <div
      className={`relative flex flex-col gap-1 overflow-hidden rounded-[24px] border-2 px-2.5 pt-1.5 pb-2 shadow transition-colors duration-700 ${
        night
          ? "border-[#3d4a7a] bg-[linear-gradient(180deg,#1f2a55_0%,#3a4a80_70%,#56689a_100%)]"
          : "border-[#e6d3b3] bg-[linear-gradient(180deg,#cfeeff_0%,#e4f6d8_100%)]"
      }`}
      role="tablist"
      aria-label={t("select.townMap")}
      data-testid="town-map"
      data-night={night}
      data-season={season}
    >
      {night && (
        <>
          {/* 夜の 空: 月と 星（建物の うしろ。字の 札は 屋根の 印と 重なるので 出さない） */}
          <span
            aria-hidden
            className="absolute top-1 right-3 text-base leading-none"
            data-testid="town-night"
          >
            🌙
          </span>
          {[
            [8, 6],
            [22, 14],
            [41, 4],
            [57, 12],
            [73, 5],
            [12, 52],
            [48, 50],
            [66, 56],
          ].map(([x, y]) => (
            <span
              key={`${x}-${y}`}
              aria-hidden
              className="absolute h-1 w-1 rounded-full bg-[#fff6c8] shadow-[0_0_4px_1px_#fff2a8]"
              style={{ left: `${x}%`, top: `${y}%` }}
            />
          ))}
        </>
      )}
      {rows.map((row) => (
        <div key={row.labelKey} className="relative flex items-end gap-1.5">
          {/* 通り（建物の 足もとの 道） */}
          <span
            aria-hidden
            className="absolute right-0 bottom-[22px] left-0 h-2 rounded-full bg-[#e9dcc3]"
          />
          <span className="relative z-10 mb-0.5 grid min-w-11 place-items-center self-end rounded-full bg-[#5a4636] px-1.5 py-0.5 text-xs font-extrabold text-white">
            <RubyText text={t(row.labelKey)} />
          </span>
          {row.spots.map((s, i) => {
            const on = selected === s.id;
            const pose = s.cleared ? NEXMAX_POSES[poseIdx++ % NEXMAX_POSES.length] : null;
            // 木は 1けん おきに（多すぎると 見にくい）
            const withTree = i % 2 === 0;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={on}
                className={`group relative z-10 flex min-w-0 flex-1 flex-col items-center transition hover:-translate-y-0.5 ${s.locked ? "opacity-70 saturate-50" : ""}`}
                onClick={() => onSelect(s.id)}
                data-testid={`stage-tab-${s.id}`}
                data-cleared={s.cleared}
              >
                <span
                  aria-hidden
                  className="relative z-10 -mb-1.5 text-lg leading-none drop-shadow"
                >
                  {s.locked ? "🔒" : s.icon}
                </span>
                {/* 屋根 */}
                <span
                  aria-hidden
                  className="h-3 w-[78%]"
                  style={{
                    background: s.roof,
                    clipPath: "polygon(12% 0, 88% 0, 100% 100%, 0 100%)",
                  }}
                />
                {/* かべ・窓（クリアで 明かり）・ドア */}
                <span
                  aria-hidden
                  className={`relative flex h-8 w-[68%] items-start justify-between rounded-b-md border-2 px-1.5 pt-1 ${on ? "border-[#1f7a55]" : "border-[#5a4636]"}`}
                  style={{ background: s.wall }}
                >
                  {[0, 1].map((w) => (
                    <span
                      key={w}
                      className={`h-3 w-3 rounded-[3px] border border-[#5a4636] ${s.cleared || night ? "bg-[#ffe27a] shadow-[0_0_8px_2px_#ffd23f]" : "bg-[#9fb3c8]"}`}
                    />
                  ))}
                  <span className="absolute bottom-0 left-1/2 h-3.5 w-3 -translate-x-1/2 rounded-t-[4px] bg-[#5a4636]" />
                </span>
                {/* 季節の 木（建物の 右うしろ） */}
                {withTree && (
                  <span
                    aria-hidden
                    className="absolute right-[1%] bottom-[24px] -z-10 flex flex-col items-center"
                    data-testid="town-tree"
                  >
                    {tree.crown ? (
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/10"
                        style={{ background: tree.crown }}
                      />
                    ) : (
                      // 冬: 葉の ない 枝に 雪
                      <span className="relative h-3.5 w-3.5">
                        <span className="absolute top-0.5 left-0 h-0.5 w-3.5 rotate-[-30deg] rounded bg-[#8a6a52]" />
                        <span className="absolute top-0.5 left-0 h-0.5 w-3.5 rotate-[30deg] rounded bg-[#8a6a52]" />
                        {tree.snow && (
                          <span className="absolute -top-0.5 left-0.5 h-1 w-2.5 rounded-full bg-white" />
                        )}
                      </span>
                    )}
                    <span className="h-2 w-1 bg-[#8a6a52]" />
                  </span>
                )}
                {/* クリアした 店の 前の ネクマックス */}
                {pose && (
                  <img
                    src={`${BASE}img/nexmax/${pose}`}
                    alt=""
                    aria-hidden
                    className="pointer-events-none absolute bottom-[19px] left-[2%] h-7 w-7 drop-shadow-[0_2px_2px_rgba(74,52,38,0.35)]"
                    data-testid={`town-nexmax-${s.id}`}
                  />
                )}
                {/* 上級の ある 店の 印（上級を クリアすると ✓） */}
                {s.adv && (
                  <span
                    className={`absolute top-1 left-0 z-20 flex items-center gap-0.5 rounded-full px-1 text-xs leading-5 font-extrabold text-white shadow ${s.adv.cleared ? "bg-[#1f9b6c]" : "bg-[#c2410c]"}`}
                    aria-label={t("select.townAdv")}
                    data-testid={`town-adv-${s.id}`}
                    data-cleared={s.adv.cleared}
                  >
                    <span aria-hidden>🔥</span>
                    {s.adv.cleared && <span aria-hidden>✓</span>}
                  </span>
                )}
                {/* 札（こい 色の 地に 白い 字） */}
                <span
                  className={`mt-0.5 max-w-full rounded-full px-2 py-0.5 text-sm leading-tight font-extrabold whitespace-nowrap text-white shadow ${on ? "bg-[#1f9d6b]" : "bg-[#5a4636]"}`}
                >
                  {s.label}
                </span>
                {s.isNew && (
                  <span className="absolute top-2 right-1 grid h-5 w-5 place-items-center rounded-full bg-[#e25868] text-xs text-white shadow">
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

import type { ReactNode } from "react";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * ステージ選択の「町の 地図」（docs/design/07_好奇心と日本の生活.md §6「遊び心」）。
 * タブの かわりに、小さい 町の 建物（家と 駅・会社・食堂・居酒屋・コンビニ）を 押して ステージを 選ぶ。
 * クリアした 建物は 窓に 明かりが つく。まだ 開いて いない 建物は 色が うすく、かぎの 印が 出る。
 * 上の 通り = 仕事（ステージ 1〜3）／下の 通り = 生活。押した あとの カードは 今までと 同じ。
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
  return (
    <div
      className="relative flex flex-col gap-1 overflow-hidden rounded-[24px] border-2 border-[#e6d3b3] bg-[linear-gradient(180deg,#cfeeff_0%,#e4f6d8_100%)] px-2.5 pt-1.5 pb-2 shadow"
      role="tablist"
      aria-label={t("select.townMap")}
      data-testid="town-map"
    >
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
          {row.spots.map((s) => {
            const on = selected === s.id;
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
                  {[0, 1].map((i) => (
                    <span
                      key={i}
                      className={`h-3 w-3 rounded-[3px] border border-[#5a4636] ${s.cleared ? "bg-[#ffe27a] shadow-[0_0_8px_2px_#ffd23f]" : "bg-[#9fb3c8]"}`}
                    />
                  ))}
                  <span className="absolute bottom-0 left-1/2 h-3.5 w-3 -translate-x-1/2 rounded-t-[4px] bg-[#5a4636]" />
                </span>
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

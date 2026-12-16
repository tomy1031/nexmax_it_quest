import { LINE, METRO, STATION } from "@/factory/signs";
import { RubyText } from "@/ui/RubyText";

/**
 * 路線図（画面の上に出すもの）。3D のかべの路線図と同じデータ（content/metro.json）。
 * 駅をクリックできる（路線図で調べる問題）。線は色とアルファベットの両方で見分けられる。
 */
export function RouteMap({
  onStation,
  marks = {},
  here,
  fit = false,
}: {
  onStation?: (id: string) => void;
  marks?: Record<string, "ok" | "ng">;
  here?: string;
  /** 高さの 決まった 箱に 入れる（箱の 高さに 合わせて 縮む）。 */
  fit?: boolean;
}) {
  const drawn = METRO.lines.filter((l) => l.stations.length > 0);
  return (
    <div
      // 高さの 決まった 箱の 中では、箱の 高さに 合わせて 縮む（下の 駅と 凡例が 切れない）。字も 図の 幅に 合わせる
      className={`text-ink @container relative mx-auto aspect-[16/10] ${fit ? "h-full max-w-full" : "w-full max-w-3xl"}`}
      data-testid="routemap"
    >
      <svg viewBox="0 0 100 62.5" className="absolute inset-0 h-full w-full" aria-hidden>
        {drawn.map((l) => (
          <polyline
            key={l.id}
            points={l.stations
              .map((id) => STATION[id])
              .filter(Boolean)
              .map((s) => `${s!.x},${(s!.y / 100) * 56 + 3}`)
              .join(" ")}
            fill="none"
            stroke={l.color}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        ))}
      </svg>
      {METRO.stations.map((s) => {
        const left = `${s.x}%`;
        const top = `${((s.y / 100) * 56 + 3) * 1.6}%`;
        const big = s.numbers.length > 1;
        const mark = marks[s.id];
        // 乗りかえの 駅（線が 上へ のびる）は、名前を 線の 左上に 出す（線・となりの 駅の 番号と 重ならない）
        const labelPos =
          s.label === "top" && big
            ? "right-full bottom-full mr-0.5 mb-0.5 text-right"
            : s.label === "left"
              ? "right-full mr-1.5 top-1/2 -translate-y-1/2 text-right"
              : s.label === "right"
                ? "left-full ml-1.5 top-1/2 -translate-y-1/2"
                : s.label === "top"
                  ? "bottom-full mb-1 left-1/2 -translate-x-1/2 text-center"
                  : "top-full mt-0.5 left-1/2 -translate-x-1/2 text-center";
        return (
          <button
            key={s.id}
            type="button"
            disabled={!onStation}
            onClick={() => onStation?.(s.id)}
            className="group absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left, top }}
            data-testid={`station-${s.id}`}
          >
            <span
              className={`border-ink block rounded-full border-2 ${big ? "h-4 w-4" : "h-3 w-3"} ${mark === "ok" ? "bg-leaf" : mark === "ng" ? "bg-coral" : s.id === here ? "bg-[#ff3b6b]" : "bg-white"} ${onStation ? "group-hover:scale-150" : ""} transition`}
            />
            <span
              className={`absolute text-[clamp(0.6rem,1.85cqw,0.875rem)] leading-tight font-extrabold whitespace-nowrap ${labelPos}`}
            >
              <RubyText text={s.name} />
              <span className="block text-[0.75em] font-bold text-slate-500">
                {s.numbers.join(" ")}
              </span>
            </span>
          </button>
        );
      })}
      <div
        className="absolute right-1 bottom-1 flex flex-col gap-1 rounded-xl bg-white/90 p-2 text-[clamp(0.65rem,1.85cqw,0.875rem)]"
        data-testid="routemap-legend"
      >
        {drawn.map((l) => (
          <span key={l.id} className="flex items-center gap-2 font-bold">
            <span
              className="grid h-6 w-6 place-items-center rounded-full border-[3px] bg-white text-xs font-black"
              style={{ borderColor: l.color, color: l.color }}
            >
              {l.letter}
            </span>
            <RubyText text={LINE[l.id]!.name} />
          </span>
        ))}
      </div>
    </div>
  );
}

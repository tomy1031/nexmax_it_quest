import { useEffect, useRef } from "react";
import { LINE, METRO, STATION } from "@/factory/signs";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import "./RouteMap.css";

const drawn = METRO.lines.filter((line) => line.stations.length > 0);

// SVG の線と HTML の駅で、余白を含めて同じ座標を使う。両方を同じ面ごとスクロールする。
const MAP_HEIGHT = 62.5;
const point = (station: (typeof METRO.stations)[number]) => ({
  x: station.x * 0.9 + 5,
  y: station.y * 0.52 + 4,
});

export function RouteMap({
  onStation,
  marks = {},
  here,
  fit = false,
  initialStation,
}: {
  onStation?: (id: string) => void;
  marks?: Record<string, "ok" | "ng">;
  here?: string;
  /** クイズの限られた高さを使うときは、縮めずに図だけ動かせるようにする。 */
  fit?: boolean;
  /** 最初の表示だけ、現在の駅の丸・名前・番号が見える位置にする。 */
  initialStation?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    let width = -1;
    const center = () => {
      if (scroll.clientWidth === width) return;
      width = scroll.clientWidth;
      scroll.scrollLeft = (scroll.scrollWidth - width) / 2;
      scroll.scrollTop = (scroll.scrollHeight - scroll.clientHeight) / 2;
    };
    if (initialStation) {
      // 表示のアニメーションの拡大率ではなく、スクロール面の座標で収める。
      let frame = 0;
      let cancelled = false;
      const stop = () => {
        cancelled = true;
        cancelAnimationFrame(frame);
      };
      const inputs = ["pointerdown", "wheel", "keydown"] as const;
      inputs.forEach((event) => scroll.addEventListener(event, stop, { passive: true }));
      void document.fonts.ready.then(() => {
        if (cancelled) return;
        frame = requestAnimationFrame(() => {
          center();
          const station = scroll.querySelector<HTMLElement>(
            `[data-testid="station-${initialStation}"]`,
          );
          const dot = station?.querySelector<HTMLElement>("[data-route-dot]");
          const label = station?.querySelector<HTMLElement>("[data-route-label]");
          if (station && dot && label) {
            const stationTop = station.offsetTop - station.offsetHeight / 2;
            const first = stationTop + Math.min(dot.offsetTop, label.offsetTop);
            const last =
              stationTop +
              Math.max(dot.offsetTop + dot.offsetHeight, label.offsetTop + label.offsetHeight);
            if (first < scroll.scrollTop || last > scroll.scrollTop + scroll.clientHeight) {
              scroll.scrollTop = (first + last - scroll.clientHeight) / 2;
            }
          }
          inputs.forEach((event) => scroll.removeEventListener(event, stop));
        });
      });
      return () => {
        stop();
        inputs.forEach((event) => scroll.removeEventListener(event, stop));
      };
    }
    center();
    const resize = new ResizeObserver(center);
    resize.observe(scroll);
    return () => resize.disconnect();
  }, [initialStation]);

  return (
    <div className={fit ? "it-route-map it-route-map--fit" : "it-route-map"}>
      <div
        ref={scrollRef}
        className="it-route-map__scroll"
        role="region"
        aria-label={t("menu.routemap")}
        tabIndex={0}
        data-testid="routemap-scroll"
      >
        <div className="it-route-map__canvas" data-testid="routemap">
          <svg
            viewBox={`0 0 100 ${MAP_HEIGHT}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            data-testid="routemap-lines"
            aria-hidden="true"
          >
            {drawn.map((line) => (
              <polyline
                key={line.id}
                points={line.stations
                  .map((id) => point(STATION[id]!))
                  .map(({ x, y }) => `${x},${y}`)
                  .join(" ")}
                fill="none"
                stroke={line.color}
                strokeWidth={1.6}
                strokeLinejoin="round"
              />
            ))}
          </svg>
          {METRO.stations.map((station) => {
            const { x, y } = point(station);
            const big = station.numbers.length > 1;
            const mark = marks[station.id];
            const label = station.label === "top" && big ? "corner" : station.label;
            return (
              <button
                key={station.id}
                type="button"
                disabled={!onStation}
                onClick={() => onStation?.(station.id)}
                className="it-route-map__station"
                style={{ left: `${x}%`, top: `${(y / MAP_HEIGHT) * 100}%` }}
                data-testid={`station-${station.id}`}
                aria-label={station.name}
              >
                <span
                  data-route-dot
                  className={`it-route-map__dot border-ink ${big ? "h-4 w-4" : "h-3 w-3"} ${mark === "ok" ? "bg-leaf" : mark === "ng" ? "bg-coral" : station.id === here ? "bg-[#ff3b6b]" : "bg-white"}`}
                />
                <span
                  className={`it-route-map__label it-route-map__label--${label}`}
                  data-route-label={station.id}
                >
                  <RubyText text={station.name} />
                  <span className="block text-[0.75em] font-bold text-slate-600">
                    {station.numbers.join(" ")}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="it-route-map__guide">
        <div className="it-route-map__legend" data-testid="routemap-legend">
          {drawn.map((line) => (
            <span key={line.id} className="inline-flex shrink-0 items-center gap-1 font-bold">
              <span
                className="grid h-6 w-6 place-items-center rounded-full border-2 bg-white text-sm font-black"
                style={{ borderColor: line.color, color: line.color }}
              >
                {line.letter}
              </span>
              <RubyText text={LINE[line.id]!.name} />
            </span>
          ))}
        </div>
        {fit && (
          <span className="it-route-map__move">
            <RubyText text={t("routemap.move")} />
          </span>
        )}
      </div>
    </div>
  );
}

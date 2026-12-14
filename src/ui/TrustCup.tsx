import { useEffect, useId, useState } from "react";
import { t } from "@/lib/t";
import { showTrustIn } from "@/lib/trust-cup-rules";
import { useTrustCup } from "@/lib/trust-cup";
import { usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";

/**
 * 信頼の コップ（docs/design/16_社長の話.md §5）。物の 絵なので SVG で 描く（人の 絵では ない。AGENTS.md ルール6）。
 * level は 0〜100（水の 高さ）。drop が 変わると、しずくが 落ちて 水面が ゆれる。
 */
export function TrustCup({
  level,
  size = 56,
  drop = 0,
  className,
}: {
  level: number;
  size?: number;
  /** 変わる たびに しずくを 1つ 落とす（0 は 落とさない）。 */
  drop?: number;
  className?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const v = Math.max(0, Math.min(100, level));
  // コップの 内がわ: 上 y=10・下 y=88（台形）。水の 上の 高さ
  const top = 88 - (78 * v) / 100;
  const at = (y: number) => 14 + ((y - 8) / 80) * 6; // 左の かべの x（下ほど 内がわ）
  const water = `M ${at(top)} ${top} L ${100 - at(top)} ${top} L ${100 - at(88)} 88 L ${at(88)} 88 Z`;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      overflow="visible"
      role="img"
      aria-label={`${t("cup.label")} ${v}%`}
      data-level={v}
    >
      <defs>
        <clipPath id={`cup${id}`}>
          <path d="M 14 8 L 86 8 L 80 90 Q 79 94 74 94 L 26 94 Q 21 94 20 90 Z" />
        </clipPath>
        <linearGradient id={`w${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fd3ff" />
          <stop offset="1" stopColor="#3f9be0" />
        </linearGradient>
      </defs>
      {/* ガラス */}
      <path
        d="M 14 8 L 86 8 L 80 90 Q 79 94 74 94 L 26 94 Q 21 94 20 90 Z"
        fill="#f4fbff"
        fillOpacity="0.85"
      />
      <g clipPath={`url(#cup${id})`}>
        {v > 0 && (
          <g key={drop} className={drop ? "cup-wave" : undefined}>
            <path d={water} fill={`url(#w${id})`} />
            <path
              d={`M 10 ${top} Q 30 ${top - 3} 50 ${top} T 90 ${top}`}
              stroke="#d6f0ff"
              strokeWidth="3"
              fill="none"
            />
          </g>
        )}
      </g>
      {/* ふちと 光 */}
      <path
        d="M 14 8 L 86 8 L 80 90 Q 79 94 74 94 L 26 94 Q 21 94 20 90 Z"
        fill="none"
        stroke="#6c8fae"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M 26 18 L 24 70"
        stroke="#ffffff"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.8"
      />
      {drop > 0 && (
        <path
          key={`d${drop}`}
          className="cup-drop"
          d="M 50 -14 Q 44 -4 50 0 Q 56 -4 50 -14 Z"
          fill="#3f9be0"
        />
      )}
    </svg>
  );
}

/** 時計（絵の 問題の 1まい。物の 絵）。time は "8:50"。 */
export function ClockFace({ time, size = 96 }: { time: string; size?: number }) {
  const [h, m] = time.split(":").map(Number) as [number, number];
  const hourA = (((h % 12) + m / 60) / 12) * Math.PI * 2;
  const minA = (m / 60) * Math.PI * 2;
  const hand = (a: number, len: number) => [50 + Math.sin(a) * len, 50 - Math.cos(a) * len];
  const [hx, hy] = hand(hourA, 22);
  const [mx, my] = hand(minA, 33);
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={time}>
      <circle cx="50" cy="50" r="46" fill="#fffdf6" stroke="#7fb8a4" strokeWidth="6" />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const big = i % 3 === 0;
        const [x1, y1] = hand(a, big ? 32 : 35);
        const [x2, y2] = hand(a, 40);
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#4a4f63"
            strokeWidth={big ? 4 : 2.5}
            strokeLinecap="round"
          />
        );
      })}
      <line
        x1="50"
        y1="50"
        x2={hx}
        y2={hy}
        stroke="#3a3f52"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <line
        x1="50"
        y1="50"
        x2={mx}
        y2={my}
        stroke="#3a3f52"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="50" cy="50" r="4.5" fill="#e2725b" />
    </svg>
  );
}

/**
 * 画面の はしの コップ（1週目の ステージの 間。社長の 話の「信頼 ゼロから」の 文で 出る）。
 * 水が 入ると、しずくが 落ちて「+1」が 浮かぶ。
 */
export function TrustCupHud() {
  const started = useTrustCup((s) => s.started);
  const level = useTrustCup((s) => s.level);
  const last = useTrustCup((s) => s.last);
  const stageId = usePlay((s) => s.stageId);
  // 「+1」は 1.6秒 だけ 出す（消えた 回の at を 覚える）
  const [hiddenAt, setHiddenAt] = useState<number | null>(null);
  useEffect(() => {
    if (!last) return;
    const id = window.setTimeout(() => setHiddenAt(last.at), 1600);
    return () => window.clearTimeout(id);
  }, [last]);
  if (!started || !showTrustIn(stageId)) return null;
  return (
    <div
      className="pop pointer-events-none absolute top-3 right-[156px] z-[24] flex items-center gap-1 rounded-full border-2 border-[#cfe6f7] bg-[#fffdf8]/92 py-0.5 pr-3 pl-1 shadow-md"
      data-testid="trust-cup"
      data-level={level}
    >
      <TrustCup level={level} size={44} drop={last?.at ?? 0} />
      <span className="text-ink text-sm leading-[2.1] font-extrabold">
        <RubyText text={t("cup.label")} />
      </span>
      {last && hiddenAt !== last.at && (
        <span
          key={last.at}
          className="float-up absolute -bottom-2 left-6 rounded-full bg-[#3f9be0] px-2 py-0.5 text-xs font-extrabold text-white shadow"
          data-testid="trust-cup-gain"
        >
          {t("cup.gain", { n: last.added })}
        </span>
      )}
    </div>
  );
}

import { clamp01, EASE, mix, tween } from "@/app/movie/film-time";
import { lightLine } from "@/app/movie/graphics/brushes";
import { type Path, track } from "@/app/movie/graphics/path";
import { GLOBE, globeAt, onMap, RISE, WINDOW } from "@/app/movie/graphics/part2-places";
import { comet } from "@/app/movie/graphics/part2-tools";
import { type Part, rng } from "@/app/movie/graphics/tools";
import { river } from "@/three/planet/quays";

/**
 * 地図が 町に なる（27.1〜35.7秒）。光の ペンが 川と 道を かく → 建物が 出る 足もとに 土の けむり →
 * 町が 丸まると、光が まわりを 回って 輪に なる。
 */
/** 道（経度・緯度）。quays.ts の 大通りと 同じ 所を 通る。 */
const street: [number, number][] = [
  [-118, 9],
  [-98, 6],
  [-75, 12],
  [-58, 6],
  [-48, -2],
  [-34, 2],
  [-20, 4],
  [-6, 6],
  [5, 3],
  [18, 5],
  [35, 7],
  [50, 3],
  [72, 8],
  [92, 13],
  [114, 6],
  [130, 4],
];
const loop: [number, number][] = [
  [18, 5],
  [22, 14],
  [18, 23],
  [6, 30],
  [-17, 36],
  [-28, 31],
  [-43, 14],
  [-48, -2],
  [-40, -12],
  [-40, -27],
];
const water = Array.from({ length: 49 }, (_, i): [number, number] => [
  120 - i * 5,
  river(120 - i * 5),
]);
/** 点の 間を なめらかに つなぐ（地図の 上で）。 */
const smooth = (pts: [number, number][]) => {
  const at = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))]!;
  return pts.slice(1).flatMap((_, i) =>
    Array.from({ length: 5 }, (_, k): [number, number] => {
      const s = k / 5;
      const f = (q: 0 | 1) => {
        const [a, b, c, d] = [at(i - 1)[q], at(i)[q], at(i + 1)[q], at(i + 2)[q]];
        return (
          0.5 *
          (2 * b +
            (c - a) * s +
            (2 * a - 5 * b + 4 * c - d) * s * s +
            (3 * b - a - 3 * c + d) * s ** 3)
        );
      };
      return [f(0), f(1)];
    }),
  );
};
const main = smooth(street);
/**
 * 1本の 光が、ノートの 左の はしから 大通りを 右へ かき、右の はしで おりかえして 川を 左へ かく
 * （part2-book.ts の 線の 続き）。環状の 道は、えんぴつの 線だけが 伸びる。
 */
export const STREET = 27.1;
/** 大通りを かき終わる・川を かきはじめる・川を かき終わる 秒。 */
const [BACK, RIVER] = [27.78, 27.9];
export const STREET_END = 28.62;
const along = (pts: [number, number][], u: number) => {
  const x = u * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(x));
  const [a, b] = [pts[i]!, pts[i + 1]!];
  return [mix(a[0], b[0], x - i), mix(a[1], b[1], x - i)] as const;
};
const onRoad = (t: number) => clamp01((t - STREET) / (BACK - STREET));
const onRiver = (t: number) => 1 - (1 - clamp01((t - RIVER) / (STREET_END - RIVER))) ** 1.5;
export function onStreet(t: number) {
  if (t >= RIVER) return onMap(t, ...along(water, onRiver(t)));
  if (t <= BACK) return onMap(t, ...along(main, onRoad(t)));
  // 右の はしで、丸く おりかえす
  const k = (t - BACK) / (RIVER - BACK);
  const [a, b] = [main.at(-1)!, water[0]!];
  return onMap(t, mix(a[0], b[0], k) + 9 * Math.sin(Math.PI * k), mix(a[1], b[1], k));
}
const roads = [
  { pts: main, go: onRoad, wide: 9 },
  { pts: water, go: onRiver, wide: 13 },
  { pts: smooth(loop), go: (t: number) => tween(t, 27.7, 0.8, "move"), wide: 8 },
];
const sketch: Part = {
  from: 27.1,
  to: 29.4,
  draw(ctx, t) {
    const gone = tween(t, 28.75, 0.5, "in");
    for (const [i, r] of roads.entries()) {
      const p: Path = track(r.pts.map(([lon, lat]) => onMap(t, lon, lat)));
      const k = r.go(t);
      // えんぴつの 線が のこる（あとから 立つ 町と 同じ 色）
      const n = Math.max(2, Math.ceil(p.length / 12));
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const [w, color] of [
        [r.wide, i === 1 ? "#8fb7cf" : "#9a8f9c"],
        [r.wide * 0.52, i === 1 ? "#cfe6ee" : "#f0e8da"],
      ] as const) {
        ctx.globalAlpha = 0.9 * (1 - gone);
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (let j = 0; j <= n * k; j += 1) {
          const at = p.at(j / n);
          ctx.lineTo(at.x, at.y);
        }
        if (k > 0) ctx.stroke();
      }
    }
  },
};

/** けむりを 出す 所（経度・緯度）と 大きさ。手前と 高い 建物の 足もとだけ。 */
const homes: [number, number, number][] = [
  [5, 40, 1.2],
  [6, 14, 0.9],
  [-22, 8, 1.1],
  [8, -10, 0.9],
  [-48, 28, 1],
  [32, 20, 1.05],
  [-26, -33, 0.9],
  [22, -44, 1.25],
  [54, 0, 1],
  [-64, -18, 1.05],
  [72, 12, 1],
];
/** 建物が 出る 波（film-planet.tsx の uGrow と 同じ 式）が とどく 秒。 */
const born = ([lon, lat]: readonly [number, number, number]) =>
  RISE + (2.2 * ((Math.hypot(lon, lat * 1.6) * Math.PI) / 180 / 3.6 + 0.1)) / 1.7;
const dust: Part = {
  from: RISE,
  to: 31,
  draw(ctx, t) {
    for (const [i, h] of homes.entries()) {
      const k = (t - born(h)) / 0.6;
      if (k <= 0 || k >= 1) continue;
      const at = onMap(t, h[0], h[1]);
      const r = at.size * 0.34 * h[2];
      const e = EASE.out(k);
      const q = rng(`d${i}`);
      // 地面の 輪
      ctx.globalAlpha = (1 - k) ** 1.4;
      ctx.strokeStyle = "#d3a566";
      ctx.lineWidth = r * 0.2 * (1 - e * 0.85);
      ctx.beginPath();
      ctx.ellipse(at.x, at.y, r * 1.75 * e, r * 0.6 * e, 0, 0, 7);
      ctx.stroke();
      // 足もとから 左右へ ころがる 丸い けむり。はしほど 小さい
      ctx.globalAlpha = 0.94;
      const puffs = [-1, 1].flatMap((side) =>
        [
          [0.72, -0.3, 0.27],
          [1.02, -0.02, 0.33],
          [1.4, 0.03, 0.2],
        ].map(([out, up, size]) => {
          const s = r * size! * (0.8 + 0.4 * q());
          return {
            x: at.x + side * r * out! * (0.45 + 0.85 * e),
            y: at.y + r * (up! - 0.2 * k) * 0.8,
            s: s * Math.min(1, k * 7) * (1 - EASE.in(k)),
          };
        }),
      );
      for (const [color, dx, dy, big] of [
        ["#e2c496", 0, 0, 1],
        ["#f8ecd3", -0.12, -0.16, 0.82],
      ] as const) {
        ctx.fillStyle = color;
        for (const p of puffs) {
          ctx.beginPath();
          ctx.arc(p.x + p.s * dx, p.y + p.s * dy, p.s * big, 0, 7);
          ctx.fill();
        }
      }
    }
  },
};

/* ---- 丸い 町の まわりの 輪 */
const [SPIN, CLOSE] = [31.35, 34.1];
/** 輪の 形。町の 大きさに 合わせる（建物の 外を 回る）。最後は 小さい 丸に なって、次の 場面の 窓に なる。 */
function orbit(t: number) {
  const c = globeAt(Math.min(t, GLOBE - 0.001));
  const k = tween(t, GLOBE - 0.55, 0.55, "move");
  return {
    x: mix(c.x, WINDOW[0], k),
    y: mix(c.y, WINDOW[1], k),
    rx: mix(c.r * 1.62, 150, k),
    ry: mix(c.r * 0.4, 150, k),
    hide: c.r * 1.13 * (1 - k),
    tilt: -0.2,
  };
}
const ringAt = (o: ReturnType<typeof orbit>, deg: number, far = 1) => {
  const a = (deg * Math.PI) / 180;
  const [x, y] = [Math.cos(a) * o.rx * far, Math.sin(a) * o.ry * far];
  return {
    x: o.x + x * Math.cos(o.tilt) - y * Math.sin(o.tilt),
    y: o.y + x * Math.sin(o.tilt) + y * Math.cos(o.tilt),
  };
};
/** 光の 頭の 角度。左の 外から 来て、1周半 する。 */
const turnAt = (t: number) => {
  const x = clamp01((t - SPIN) / (CLOSE - SPIN));
  // 輪が できた 後は、少しずつ 速く なって もう 半周
  const more = Math.max(0, t - CLOSE);
  return 175 - 560 * mix(EASE.move(x), x, 0.45) - more * (110 + 140 * more);
};
const ring: Part = {
  from: SPIN - 0.4,
  to: GLOBE + 0.05,
  draw(_, t, g) {
    const o = orbit(t);
    // 輪の 向こう側は、町に かくれる
    for (const c of [g.light, g.glow]) {
      c.save();
      c.beginPath();
      c.rect(0, 0, 1600, 900);
      c.moveTo(o.x + Math.cos(o.tilt) * o.hide, o.y + Math.sin(o.tilt) * o.hide);
      c.arc(o.x, o.y, o.hide, o.tilt, o.tilt + Math.PI, true);
      c.closePath();
      c.clip("evenodd");
    }
    // はじめは 画面の 外から 近づく
    // 輪が できた 後は、尾も 今の 輪の 上を 走る（輪が 小さく なる 時に、2重に 見えない ように）
    const same = tween(t, CLOSE, 0.5);
    const at = (q: number) =>
      ringAt(orbit(mix(q, t, same)), turnAt(q), 1 + 0.9 * (1 - tween(q, SPIN - 0.4, 0.9)));
    comet(g, at, {
      from: SPIN - 0.4,
      to: GLOBE,
      trail: 0.55,
      width: 15,
      sparks: 14,
      seed: "ring",
    });
    // 最後の 1周で 輪が 残る
    const k = tween(t, CLOSE - 0.9, 0.9, "move");
    if (k > 0) {
      const a = turnAt(CLOSE);
      const full = track(Array.from({ length: 97 }, (_, i) => ringAt(o, a + 360 * (1 - i / 96))));
      lightLine(g, full, {
        head: () => k,
        trail: "keep",
        width: 9 + 5 * (1 - tween(t, CLOSE, 0.6)),
        sparks: 0,
        seed: "full",
      });
    }
    for (const c of [g.light, g.glow]) c.restore();
  },
};

export const town = [sketch, dust, ring];

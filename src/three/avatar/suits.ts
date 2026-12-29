import { Color, MathUtils, Vector3, type BufferGeometry } from "three";
import type { SuitStyle } from "@/lib/store";
import { ARM, cuffRing, hand } from "@/three/avatar/body";
import {
  ball,
  cuts,
  detailNow,
  frontOf,
  grid,
  mirror,
  onBody,
  sheet,
  spline,
  tone,
  tube,
  type P2,
  type P3,
  type Paint,
  type Torso,
} from "@/three/avatar/form";
import { both, flap, neck, path2, soft } from "@/three/avatar/sew";
import { clothOf, type Cloth } from "@/three/avatar/tops-fabric";
import { limb, perch, stitch } from "@/three/avatar/tops-kit";
import {
  on,
  sides,
  type HairClear,
  type PartArgs,
  type PartTable,
  type Piece,
} from "@/three/avatar/types";

const { smoothstep, lerp } = MathUtils;
/** 遠くの 人・小さく 写る 人では、見えない 小さい かざりを はぶく。 */
export const far = () => detailNow() === "far";
/** 分ける 場所。着がえの 画面（close）では、広い 間に 1本 足して りんかくを なめらかに する。 */
const dense = (list: number[], wide = 0.07): number[] =>
  detailNow() === "close"
    ? list.flatMap((k, i) => (i && k - list[i - 1]! > wide ? [(k + list[i - 1]!) / 2, k] : [k]))
    : list;

/**
 * スーツ。上着は 前の はしから せなかの まん中までの 布 2まい（本当に 前が 開く）。
 * 下から: シャツ（浮き 0.002）→ ネクタイ → ベスト → 上着（0.008）→ えり（0.012）。
 * 前の はしの 線（edge）と すそ・えりの 形だけを 変えると、4つの 形に なる。
 */
const LIFT = 0.0085;

/** 正面の 点（横 x・高さ y）が ある 角度。 */
export const angleAt = (t: Torso, x: number, y: number) => Math.atan2(x, frontOf(t, x, y).z);
/** ふちだけ 暗い 色（ぬい目と 布の 厚みが 見える）。 */
export const edged = (hex: string, k: number, on: (u: number, v: number) => boolean): Paint => {
  const base = new Color(hex);
  const dark = new Color(tone(hex, k));
  return (_, u, v) => (on(u, v) ? dark : base);
};

/** 前の はしから せなかの 高さまで 上がる 割合。 */
const rise = (u: number) => 1 - (1 - Math.min(1, u / 0.36)) ** 2;
/** 上着の 左がわ 1まい: 前の はし edge（下 → 上）から せなかの まん中まで。 */
export function panel(
  t: Torso,
  edge: (v: number) => P2,
  low: (a: number) => number,
  color: string,
  under = false,
): BufferGeometry {
  return grid(
    (u, v) => {
      const [x, y0] = edge(v);
      // 下に なる 前は 少し 低い（せなかでは 同じ 高さに もどる）
      const lift = LIFT - (under ? 0.003 * (1 - smoothstep(u, 0.1, 0.5)) : 0);
      const a = lerp(angleAt(t, x, y0), Math.PI, u);
      const y = lerp(y0, lerp(low(a), 0.648, v), rise(u));
      return onBody(t, a, y, lift + 0.003 * (1 - smoothstep(y, 0.27, 0.33)));
    },
    0,
    0,
    {
      color: edged(color, 0.74, (u) => u < 0.001),
      exact: detailNow() === "close",
      us: dense([0, 0.022, 0.09, 0.18, 0.28, 0.38, 0.49, 0.6, 0.72, 0.86, 1]),
      vs: [0, 0.05, 0.13, 0.25, 0.42, 0.56, 0.7, 0.84, 0.94, 1],
      rim: 0.012,
      rims: "u0v0",
    },
  );
}

/** 帯の 点 [うちの 角度, 高さ, 浮き, そとの 角度, 高さ, 浮き]。前から うしろへ。 */
type Row = [number, number, number, number, number, number];
/** 首を まわる 布（えり）。rows を まっすぐ 結び、まん中を ふくらませる。 */
function around(t: Torso, rows: Row[], color: Paint, fat: number, rim = 0.009): BufferGeometry {
  const n = rows.length - 1;
  const close = detailNow() === "close";
  return grid(
    (u, v) => {
      const i = Math.min(n - 1, Math.floor(u * n + 1e-6));
      const k = u * n - i;
      const [p, q] = [rows[i]!, rows[i + 1]!];
      const at = (j: number) => lerp(p[j]!, q[j]!, k);
      return onBody(
        t,
        lerp(at(0), at(3), v),
        lerp(at(1), at(4), v),
        lerp(at(2), at(5), v) + fat * Math.sin(v * Math.PI),
      );
    },
    0,
    0,
    {
      color,
      exact: close,
      us: cuts(close ? n * 2 : n),
      vs: [0, 0.35, 0.72, 0.93, 1],
      flip: true,
      rim,
      rims: "u0v1",
    },
  );
}

interface Lapel {
  /** 折り目（下 → 上）と、外の ふち。 */
  roll: (v: number) => P2;
  outer: P2[];
  /** 上の えりの 前の はし: [きざみの 奥, とがった はし]。 */
  notch: [P2, P2];
}
/** ふちに そう 細い ぬい目（着がえの 画面だけ）。side = ふちから 内がわへの 長さ（まん中の 方が ＋）。 */
const pick = (
  t: Torso,
  edge: (v: number) => P2,
  color: string,
  side: number,
  lift: number,
  n: number,
) =>
  detailNow() === "close"
    ? stitch(
        (x, y, l) => frontOf(t, x, y, l),
        (v) => {
          const [x, y] = edge(v);
          return [x - side, y + side * 0.35];
        },
        n,
        tone(color, 1.4),
        { w: 0.0011, lift, fill: 0.55 },
      )
    : [];
/** 下の えり（ラペル）と 上の えり。間に V の きざみ。 */
function lapel(t: Torso, l: Lapel, color: string): BufferGeometry[] {
  const light = tone(color, 1.17);
  const rim = edged(light, 0.62, (u, v) => u > 0.999 || v > 0.999);
  const outer = path2(l.outer);
  const [g0, tip] = [l.roll(1), l.notch[1]];
  const at = ([x, y]: P2): [number, number] => [angleAt(t, x, y), y];
  const [a0, b0, c0] = [at(g0), at(l.notch[0]), at(tip)];
  return [
    flap(
      t,
      l.roll,
      outer,
      (u) => lerp(0.0095, 0.0125, u) + 0.0045 * Math.sin(u * Math.PI),
      rim,
      3,
      7,
      0.01,
    ),
    around(
      t,
      [
        [a0[0], a0[1], 0.0105, b0[0], b0[1], 0.0135],
        [a0[0] + 0.12, 0.617, 0.0095, c0[0], c0[1], 0.0145],
        // 横から 後ろは、外の ふちを 上着の 面に くっつける（下に すき間が できない）
        [0.86, 0.632, 0.0085, 1.16, 0.6, 0.0125],
        [1.2, 0.643, 0.008, 1.5, 0.604, 0.0108],
        [1.75, 0.6485, 0.008, 2, 0.61, 0.0098],
        [2.4, 0.65, 0.008, 2.55, 0.613, 0.0096],
        [Math.PI, 0.65, 0.008, Math.PI, 0.614, 0.0096],
      ],
      edged(tone(color, 1.1), 0.74, (u, v) => u < 0.001 || v > 0.999),
      0.0038,
      0.0055,
    ),
    ...pick(t, (v) => outer(lerp(0.06, 0.97, v)), color, 0.0036, 0.0148, 15),
  ];
}

/** 上着の 色に 合う ボタン（こい 服には 明るい 角の 色、明るい 服には こげ茶）。 */
function horn(hex: string): string {
  const s = { h: 0, s: 0, l: 0 };
  new Color(hex).getHSL(s, "srgb");
  return s.l < 0.42 ? "#d3a878" : "#7a4f34";
}
/** ボタン: まん中が 少し くぼんで 見える 丸（小さい 物は 分け方も 少ない）。 */
export function stud(t: Torso, x: number, y: number, r: number, color: string, lift: number) {
  const p = frontOf(t, x, y, lift);
  const [c, d] = [new Color(color), new Color(tone(color, 0.62))];
  const turn = Math.atan2(p.x, p.z);
  const close = detailNow() === "close";
  const cols = r < 0.006 ? 6 : r < 0.0085 ? (close ? 7 : 6) : close ? 10 : 7;
  const rows = r < 0.006 ? 2 : r < 0.0085 || !close ? 3 : 4;
  return ball([0, 0, 0], [r, r * 0.55, r], cols, rows, {
    color: (_, __, v) => (v < 0.4 ? d : v > 0.9 ? d : c),
  })
    .rotateX(Math.PI / 2)
    .rotateY(turn)
    .translate(p.x, p.y, p.z);
}
/** 服の 上の 小さい 布（四角・ななめ）。x0,y0 = 左下・w,h = 大きさ・up = 右が 上がる 高さ。 */
export const patch = (
  t: Torso,
  [x0, y0]: P2,
  [w, h]: P2,
  up: number,
  color: Paint,
  lift: number,
  rim = 0.006,
) =>
  flap(
    t,
    (v) => [x0, y0 + h * v],
    (v) => [x0 + w, y0 + up + h * v],
    () => lift,
    color,
    3,
    1,
    far() ? 0 : rim,
  );
/** むねの ポケット（線だけ）。cloth = ポケットから 低く のぞく 三角の 布の 色（ダブルだけ。ネクタイと 同じ 色）。 */
function chief(t: Torso, color: string, cloth?: string): BufferGeometry[] {
  return [
    ...(cloth
      ? [
          sheet(
            [
              [0.0665, 0.505],
              [0.0965, 0.511],
              [0.0805, 0.5265],
            ],
            (x, y) => frontOf(t, x, y, 0.0142),
            { color: cloth, thick: 0.005 },
          ),
        ]
      : []),
    patch(
      t,
      [0.0625, 0.4985],
      [0.0385, 0.0105],
      0.007,
      edged(tone(color, 1.12), 0.66, (_, v) => v < 0.001),
      0.0158,
      0.007,
    ),
  ];
}
/** こしの ポケットの ふた（左右）。 */
const pockets = (t: Torso, color: string, y: number, x = 0.066) =>
  both(() =>
    patch(
      t,
      [x, y],
      [0.05, 0.0175],
      0.005,
      edged(tone(color, 1.07), 0.62, (_, v) => v < 0.001),
      0.0135,
      0.007,
    ),
  );
/** せなかの まん中の 切れこみ（ベント）。 */
const vent = (t: Torso, color: string, low: number) =>
  far()
    ? []
    : [
        grid(
          (u, v) =>
            onBody(
              t,
              Math.PI + lerp(-0.022, 0.022, u) * lerp(1, 0.4, v),
              lerp(low + 0.002, 0.345, v),
              0.0097 + 0.003 * (1 - smoothstep(lerp(low, 0.345, v), 0.27, 0.33)),
            ),
          1,
          3,
          { color: tone(color, 0.6) },
        ),
      ];

// ── シャツと 首もと ──────────────────────────────────

/** シャツの 前: V の あいた 所を うめる 1まい。 */
const shirtFront = (t: Torso, shirt: string, from: number, w = 0.022) =>
  flap(
    t,
    (v) => [-lerp(w, 0.06, v), lerp(from, 0.652, v)],
    (v) => [lerp(w, 0.06, v), lerp(from, 0.652, v)],
    () => 0.0025,
    tone(shirt, 0.955),
    6,
    5,
    0,
  );
/** ふつうの シャツの えり（とがった 先が 前へ 下りる）。 */
const shirtCollar = (t: Torso, shirt: string) =>
  both(() =>
    collarTurn(
      t,
      [
        [0.075, 0.664, 0.004, 0.1, 0.632, 0.0105],
        [0.17, 0.665, 0.004, 0.385, 0.5925, 0.0135],
        [0.34, 0.667, 0.004, 0.56, 0.618, 0.0085],
        [0.66, 0.669, 0.004, 0.8, 0.636, 0.0065],
        [1.2, 0.671, 0.004, 1.3, 0.64, 0.006],
        [2.1, 0.672, 0.004, 2.1, 0.644, 0.005],
        [Math.PI, 0.672, 0.004, Math.PI, 0.645, 0.005],
      ],
      shirt,
    ),
  );
/** 大きく 開いた えり: 白い 先が 上着の えりの 上に かさなる。 */
const openCollar = (t: Torso, shirt: string) =>
  both(() =>
    collarTurn(
      t,
      [
        [0.09, 0.565, 0.0135, 0.5, 0.5405, 0.0235],
        [0.19, 0.5815, 0.0175, 0.68, 0.5675, 0.0245],
        [0.33, 0.602, 0.0195, 0.83, 0.59, 0.0245],
        [0.62, 0.635, 0.0165, 1.02, 0.611, 0.0225],
        [1.2, 0.662, 0.007, 1.5, 0.63, 0.0175],
        [2.2, 0.669, 0.005, 2.3, 0.637, 0.0105],
        [Math.PI, 0.67, 0.005, Math.PI, 0.638, 0.0105],
      ],
      shirt,
    ),
  );
/** えりの 布 1まい（上の はしの 高さは 首の 上へ まっすぐ 立てる）。 */
const collarTurn = (t: Torso, rows: Row[], shirt: string) => {
  // 首より 上は 体の 表が ないので、首の 太さの まま 上へ のばす
  const n = rows.length - 1;
  return grid(
    (u, v) => {
      const i = Math.min(n - 1, Math.floor(u * n + 1e-6));
      const k = u * n - i;
      const at = (j: number) => lerp(rows[i]![j]!, rows[i + 1]![j]!, k);
      const point = (a: number, y: number, l: number) => onBody(t, a, Math.min(y, 0.65), l).setY(y);
      const p = point(at(0), at(1), at(2)).lerp(point(at(3), at(4), at(5)), v);
      const r = Math.hypot(p.x, p.z) || 1;
      const fat = 0.0045 * Math.sin(Math.min(1, v * 1.25) * Math.PI);
      p.x += (p.x / r) * fat;
      p.z += (p.z / r) * fat;
      return p;
    },
    0,
    0,
    {
      color: edged(shirt, 0.86, (_, v) => v > 0.999),
      us: rows.map((_, i) => i / n),
      vs: [0, 0.35, 0.72, 0.95, 1],
      flip: true,
      rim: 0.006,
      rims: "u0v1",
    },
  );
};
/** 首の つけ根の はだ（えりの 開いた 服で、すき間を 見せない）。 */
export const nape = (t: Torso, skin: string, lift = 0.0048) =>
  grid((u, v) => onBody(t, u * Math.PI * 2, lerp(0.6, 0.656, v), lift), 16, far() ? 1 : 2, {
    loop: true,
    color: skin,
  });
/** むねの 上の はだ（前の 開いた 布の 下に しく。V の 形は 上の 布が 決める）。 */
export const bib = (t: Torso, skin: string, from: number, w = 0.05) =>
  flap(
    t,
    (v) => [-lerp(w, 0.05, v), lerp(from, 0.64, v)],
    (v) => [lerp(w, 0.05, v), lerp(from, 0.64, v)],
    () => 0.0035,
    skin,
    6,
    4,
    0,
  );
/** のどもとの はだ（開いた えりの V）。 */
const throat = (t: Torso, skin: string, from: number) =>
  flap(
    t,
    (v) => [-lerp(0.001, 0.056, v ** 0.82), lerp(from, 0.655, v)],
    (v) => [lerp(0.001, 0.056, v ** 0.82), lerp(from, 0.655, v)],
    () => 0.005,
    skin,
    4,
    5,
    0,
  );

/** ネクタイ: 結び目・えくぼ・同じ 色の ななめの 線。 */
function necktie(t: Torso, color: string, low: number): BufferGeometry[] {
  const lit = tone(color, 1.24);
  const top = 0.606;
  const half = (y: number) =>
    Math.min(lerp(0.0098, 0.0205, smoothstep(top - y, 0, 0.14)), 0.0035 + (y - low) * 0.32);
  const lift = (y: number) => lerp(-0.004, 0.0064, smoothstep(y - low, 0.006, 0.04));
  const bar = (y: number) => {
    const w = half(y) - 0.0006;
    return flap(
      t,
      (v) => [-w, y - 0.0075 + 0.0062 * v],
      (v) => [w, y + 0.0045 + 0.0062 * v],
      (u) => lift(y) + 0.0046 * Math.sin(u * Math.PI) + 0.0011,
      lit,
      4,
      1,
      0,
    );
  };
  const bars = [0.58, 0.557, 0.534, 0.511, 0.488, 0.465, 0.442].filter((y) => y > low + 0.03);
  return [
    flap(
      t,
      (v) => [-half(lerp(low, top, v)), lerp(low, top, v)],
      (v) => [half(lerp(low, top, v)), lerp(low, top, v)],
      (u, v) => lift(lerp(low, top, v)) + 0.0046 * Math.sin(u * Math.PI),
      color,
      4,
      7,
      0.005,
    ),
    ...(far() ? [] : bars.map(bar)),
    // 結び目（下が 細い 台形。下に えくぼの かげ）
    flap(
      t,
      (v) => [-lerp(0.0112, 0.0188, v), lerp(0.6, 0.634, v)],
      (v) => [lerp(0.0112, 0.0188, v), lerp(0.6, 0.634, v)],
      (u, v) => 0.0135 + 0.0062 * Math.sin(u * Math.PI) - 0.002 * v,
      edged(tone(color, 1.07), 0.7, (_, v) => v < 0.001),
      4,
      3,
      0.011,
    ),
  ];
}
/** ほそい リボン: 首もとで 小さく 結び、長い はしを 2本 たらす。 */
function ribbon(t: Torso, color: string): BufferGeometry[] {
  const lit = tone(color, 1.12);
  const k = frontOf(t, 0, 0.606, 0.015);
  const FRONT = () => new Vector3(0, 0, 1);
  // たれた 小さい 輪（ちょうネクタイに 見えない ように、下へ 向ける）
  const loop = () => {
    const p = (x: number, y: number, z = 0): P3 => [k.x + x, k.y + y, k.z + z];
    return tube(
      spline([
        p(0, 0.001),
        p(0.014, 0.009, 0.004),
        p(0.0275, 0.001, 0.001),
        p(0.026, -0.0125, 0),
        p(0.012, -0.0095, 0.003),
        p(0, -0.002),
      ]),
      () => [0.0024, 0.0048],
      detailNow() === "close" ? 10 : 8,
      detailNow() === "close" ? 6 : 4,
      FRONT,
      { color: lit },
    );
  };
  const tail = (s: number, low: number, sway: number) => {
    const mid = path2([
      [s * 0.0295 + sway, low],
      [s * 0.018 + sway, lerp(low, 0.606, 0.36)],
      [s * 0.0125, lerp(low, 0.606, 0.7)],
      [s * 0.002, 0.606],
    ]);
    return flap(
      t,
      (v) => [mid(v)[0] - 0.0052, mid(v)[1] + (v < 0.01 ? 0.006 * s : 0)],
      (v) => [mid(v)[0] + 0.0052, mid(v)[1] - (v < 0.01 ? 0.006 * s : 0)],
      (u) => 0.0135 + 0.0025 * Math.sin(u * Math.PI),
      color,
      2,
      detailNow() === "close" ? 6 : 4,
      0.004,
    );
  };
  return [
    tail(-1, 0.508, 0.002),
    tail(1, 0.522, 0),
    ...both(loop),
    ball([k.x, k.y, k.z + 0.003], [0.0072, 0.0082, 0.0062], 7, 4, { color: tone(color, 1.04) }),
  ];
}
/** 小さい スカーフ: 首を 1周 まいて、少し 横で 結ぶ。はしは 2まい とがって 開く。 */
function scarf(t: Torso, color: string): BufferGeometry[] {
  const pale = "#fff7ea";
  const x0 = 0.02;
  const ring = grid(
    (u, v) => {
      const a = u * Math.PI * 2;
      const front = 0.5 + 0.5 * Math.cos(a);
      const b = v * Math.PI * 2;
      // 前が 少し 下がる、ふっくらした 輪（ななめの しわ）
      const fat = 0.0095 + 0.0016 * Math.sin(3 * a + b);
      const y = 0.65 - 0.02 * front ** 1.5 + 0.0175 * Math.sin(b);
      return onBody(t, a, Math.min(y, 0.65), 0.0105 + fat * Math.cos(b)).setY(y);
    },
    18,
    7,
    { loop: true, color },
  );
  const k = frontOf(t, x0, 0.62, 0.021);
  const leaf = (tip: P2, wide: number, lift: number) => {
    const [dx, dy] = [tip[0] - x0, tip[1] - 0.614];
    const len = Math.hypot(dx, dy);
    const [ux, uy] = [dx / len, dy / len];
    const at = (s: number, w: number): P2 => [x0 + dx * s - uy * w, 0.614 + dy * s + ux * w];
    const w = (s: number) => wide * Math.sin(Math.min(1, s * 0.62 + 0.14) * Math.PI);
    const shape = (k: number, from: number): P2[] => [
      at(from, w(from) * k),
      at(0.45, w(0.45) * k),
      at(0.78, w(0.78) * k),
      at(1, 0),
      at(0.78, -w(0.78) * k),
      at(0.45, -w(0.45) * k),
      at(from, -w(from) * k),
    ];
    const put = (l: number) => (x: number, y: number) => frontOf(t, x, y, l);
    return [
      sheet(shape(1, 0), put(lift), { color: pale, thick: 0.004, split: 1 }),
      sheet(
        shape(0.72, 0).map(([x, y]): P2 => [lerp(x0, x, 0.88), lerp(0.614, y, 0.88)]),
        put(lift + 0.0016),
        { color, split: 1 },
      ),
    ];
  };
  return [
    ring,
    ...leaf([0.083, 0.558], 0.021, 0.0215),
    ...leaf([0.0, 0.535], 0.02, 0.0185),
    ball([k.x, k.y, k.z], [0.0135, 0.0145, 0.0105], 9, 6, { color: tone(color, 1.1) }),
  ];
}
/** 丸い 首の インナー: えりは 無く、むねの 上で 丸く あく 白い ニット。from = 下の はし。 */
const roundInner = (t: Torso, shirt: string, from: number) =>
  grid(
    (u, v) => {
      const x = lerp(-0.054, 0.054, u);
      const top = 0.553 + 0.056 * (Math.abs(x) / 0.054) ** 1.9;
      return frontOf(t, x * lerp(0.06, 1, v ** 0.8), lerp(from, top, v), 0.0044);
    },
    10,
    5,
    { color: edged(shirt, 0.9, (_, v) => v > 0.999), rim: 0.005, rims: "v1", vs: cuts(5, 0.05) },
  );
/** シャツ・えり・首もと（suitNeck）。low = V の いちばん 下。 */
function chest(a: PartArgs, low: number): BufferGeometry[] {
  const { t, shirt, tie, skin, neck: look } = a;
  const studs = (list: number[]) =>
    list
      .filter((y) => y > low + 0.012 && !far())
      .map((y) => stud(t, 0, y, 0.005, tone(shirt, 0.84), 0.004));
  const base = [neck(t, skin), shirtFront(t, shirt, low - 0.022)];
  switch (look) {
    case "open":
      return [
        ...base,
        nape(t, skin),
        throat(t, skin, 0.546),
        ...openCollar(t, shirt),
        ...studs([0.52, 0.487]),
      ];
    case "inner":
      return [
        neck(t, skin),
        nape(t, skin),
        bib(t, skin, 0.545, 0.024),
        roundInner(t, shirt, low - 0.004),
      ];
    case "scarf":
      return [...base, ...scarf(t, tie), ...studs([0.525, 0.49])];
    case "ribbon":
      return [...base, ...shirtCollar(t, shirt), ...ribbon(t, tie), ...studs([0.49])];
    default:
      return [...base, ...shirtCollar(t, shirt), ...necktie(t, tie, low - 0.012)];
  }
}

// ── 4つの 形 ────────────────────────────────────────

/** スーツの 布（ごく うすい ななめの 織り）。 */
const wool = (a: PartArgs): Cloth => clothOf(a, { weave: "twill", tile: 0.55 });
/** 体: fabric = 上着の 布・rest = シャツ・首もと・ボタン。 */
const torso = (a: PartArgs, fabric: BufferGeometry[], rest: BufferGeometry[]): Piece[] => {
  const [f, r] = [soft(fabric), soft(rest)];
  return [
    on("body", [f], { print: true, mat: wool(a).mat, sit: perch(f) }),
    on("body", [r], { sit: perch(r) }),
  ];
};
/** 袖: 肩の 丸い 布と、白い 袖口・小さい ボタン 3つ。 */
const suitArms = (a: PartArgs, color: string, button: string): Piece[] => [
  ...sides(
    "arm",
    () => [
      limb(
        [
          [0, 0],
          [0.03, -0.002],
          [0.1, 0.0005],
          [0.2, 0.002],
          [0.42, 0.0025],
          [0.68, 0.002],
          [0.95, 0.0015],
          [0.986, 0.0005, tone(color, 0.86)],
          [0.965, -0.006, tone(color, 0.6)],
        ],
        color,
      ),
    ],
    { print: true, mat: wool(a).mat },
  ),
  ...sides("arm", () => {
    const w = ARM(1);
    return [
      ...hand(a.skin),
      cuffRing([-0.0085, 0.012], 0.0352, 0.0012, a.shirt),
      ...(far() ? [] : [0.02, 0.0315, 0.043]).map((d) =>
        ball([w.x + 0.0285, w.y + d, w.z - 0.0265], [0.0048, 0.0048, 0.0035], 6, 2, {
          color: button,
        }),
      ),
    ];
  }),
];
/** 左右の 前を 重ねる。男の人は 自分の 左が 上、女の人は 右が 上。 */
export const fronts = (f: boolean, over: BufferGeometry, under: BufferGeometry) =>
  f ? [mirror(over), under] : [over, mirror(under)];

/** ボタン 2つ（男の人）・1つ（女の人）の スーツ。 */
function single(a: PartArgs): Piece[] {
  const { t, color, figure } = a;
  const f = figure === "f";
  const vee = f ? 0.448 : 0.43;
  const low = f ? 0.284 : 0.262;
  const button = horn(color);
  const edge = (out: number) =>
    path2([
      [0.05, low + 0.0015],
      [0.019, low + 0.0115],
      [0.004 + out * 0.4, low + 0.05],
      [out, lerp(low, vee, 0.62)],
      [out * 0.8, vee],
      [0.0135, lerp(vee, 0.606, 0.28)],
      [0.0255, lerp(vee, 0.606, 0.56)],
      [0.0355, lerp(vee, 0.606, 0.82)],
      [0.044, 0.613],
    ]);
  const roll = edge(-0.006);
  const side = f ? -1 : 1;
  return [
    ...torso(
      a,
      [
        ...fronts(
          f,
          panel(t, roll, () => low, color),
          panel(t, edge(0.004), () => low, color, true),
        ),
        ...vent(t, color, low),
        ...both2(() =>
          lapel(
            t,
            {
              roll: (v) => {
                const [x, y] = roll(lerp(0.535, 0.955, v));
                return [Math.max(0.002, x), y];
              },
              outer: [
                [0.011, vee + 0.002],
                [0.05, lerp(vee, 0.58, 0.32)],
                [0.074, lerp(vee, 0.58, 0.68)],
                [0.0875, 0.5815],
              ],
              notch: [
                [0.0615, 0.5965],
                [0.079, 0.6055],
              ],
            },
            color,
          ),
        ),
        ...chief(t, color),
        ...pockets(t, color, f ? 0.335 : 0.322),
        ...pick(t, (v) => roll(lerp(0.03, 0.44, v)), color, -0.0042, 0.0102, 13).map((g) =>
          f ? mirror(g) : g,
        ),
      ],
      [
        ...chest(a, vee),
        stud(t, -0.002 * side, vee - 0.013, 0.0102, button, 0.0115),
        ...(f ? [] : [stud(t, -0.002, vee - 0.065, 0.0102, button, 0.0115)]),
      ],
    ),
    ...suitArms(a, color, button),
  ];
}
/** 左右 両方（いくつかの 形を まとめて）。 */
const both2 = (make: () => BufferGeometry[]) => [...make(), ...make().map(mirror)];

/** ボタン 2れつ: 前が 深く かさなる。先の 上がった 大きい えり。 */
function double(a: PartArgs): Piece[] {
  const { t, color, figure } = a;
  const f = figure === "f";
  const low = f ? 0.276 : 0.258;
  const button = horn(color);
  const x0 = -0.049;
  const edge = path2([
    [x0 + 0.004, low + 0.001],
    [x0, low + 0.04],
    [x0, 0.35],
    [x0, 0.4],
    [x0 + 0.002, 0.44],
    [-0.027, 0.484],
    [0.0, 0.531],
    [0.025, 0.576],
    [0.044, 0.613],
  ]);
  const side = f ? -1 : 1;
  const wide = () =>
    lapel(
      t,
      {
        roll: (v) => edge(lerp(0.5, 0.965, v)),
        outer: [
          [-0.041, 0.4445],
          [0.012, 0.462],
          [0.062, 0.508],
          [0.103, 0.592],
        ],
        notch: [
          [0.066, 0.5925],
          [0.084, 0.607],
        ],
      },
      color,
    );
  const top = wide();
  // 下に なる 方の えりは、かさなる 所から 上だけ
  const under = lapel(
    t,
    {
      roll: (v) => edge(lerp(0.7, 0.965, v)),
      outer: [
        [0.004, 0.512],
        [0.038, 0.502],
        [0.073, 0.53],
        [0.103, 0.592],
      ],
      notch: [
        [0.066, 0.5925],
        [0.084, 0.607],
      ],
    },
    color,
  ).map((g) => mirror(g).scale(0.995, 1, 0.982));
  return [
    ...torso(
      a,
      [
        ...fronts(
          f,
          panel(t, edge, () => low, color),
          panel(t, edge, () => low, color, true),
        ),
        ...vent(t, color, low),
        ...(f ? [...top.map(mirror), ...under.map(mirror)] : [...top, ...under]),
        ...pockets(t, color, 0.322, 0.07),
        ...pick(t, (v) => edge(lerp(0.03, 0.42, v)), color, -0.0042, 0.0102, 13).map((g) =>
          f ? mirror(g) : g,
        ),
      ],
      [
        ...chest(a, 0.5),
        ...[0.415, 0.365, 0.315].flatMap((y) =>
          [-0.031, 0.031].map((x) => stud(t, x - 0.002 * side, y, 0.0102, button, 0.0115)),
        ),
        ...chief(t, color, tone(a.tie, 1.12)),
      ],
    ),
    ...suitArms(a, color, button),
  ];
}

/** ベストつき: 上着の 前を 開けて、中の ベストが 見える。 */
function three(a: PartArgs): Piece[] {
  const { t, color, figure } = a;
  const f = figure === "f";
  const low = f ? 0.276 : 0.26;
  const button = horn(color);
  const inner = tone(color, 1.2);
  const edge = path2([
    [0.094, low + 0.001],
    [0.068, low + 0.011],
    [0.056, low + 0.045],
    [0.0515, 0.36],
    [0.0475, 0.42],
    [0.0455, 0.475],
    [0.0445, 0.525],
    [0.0435, 0.57],
    [0.046, 0.613],
  ]);
  const vee = f ? 0.468 : 0.456;
  // ベスト: 前は 1まい。V の えり・すその とがった 先 2つ
  const vest = (s: 1 | -1) =>
    grid(
      (u, v) => {
        const x = lerp(s > 0 ? -0.004 : 0.004, 0.088, u);
        const w = Math.max(0, x);
        const hem = 0.3 - 0.028 * Math.exp(-(((w - 0.027) / 0.017) ** 2));
        const top = lerp(vee, 0.62, Math.min(1, (w / 0.047) ** 0.95));
        return frontOf(t, x, lerp(hem, top, v), s > 0 ? 0.0056 : 0.0036);
      },
      0,
      0,
      {
        color: edged(inner, 0.6, (u, v) => u < 0.001 || v < 0.001 || v > 0.999),
        us: [0, 0.03, 0.12, 0.22, 0.32, 0.44, 0.56, 0.75, 1],
        vs: [0, 0.03, 0.25, 0.5, 0.75, 0.97, 1],
        rim: 0.006,
        rims: "u0v0v1",
      },
    );
  return [
    ...torso(
      a,
      [
        ...both(() => panel(t, edge, () => low, color)),
        ...vent(t, color, low),
        ...fronts(f, vest(1), vest(-1)),
        ...both2(() =>
          lapel(
            t,
            {
              roll: (v) => edge(lerp(0.44, 0.965, v)),
              outer: [
                [0.054, 0.408],
                [0.083, 0.474],
                [0.0925, 0.53],
                [0.0945, 0.5825],
              ],
              notch: [
                [0.067, 0.596],
                [0.083, 0.606],
              ],
            },
            color,
          ),
        ),
        ...chief(t, color).map((g) => g.translate(0.014, 0, -0.006)),
        ...pockets(t, color, 0.318, 0.078),
      ],
      [
        ...(far() ? [] : [0, 1, 2, 3]).map((i) =>
          stud(t, 0, vee - 0.0165 - i * 0.0365, 0.0078, button, 0.0085),
        ),
        ...chest(a, vee),
      ],
    ),
    ...suitArms(a, color, button),
  ];
}

/** えりなし（女の人だけ）: 丸い 首もと・短い 上着。ふちどりの 帯と 金の ボタンが 見せ場。 */
function noCollar(a: PartArgs): Piece[] {
  const { t, color, shirt, skin, neck: look, tie } = a;
  const low = 0.298;
  const trim = tone(color, 1.55);
  const gold = "#e6bd6e";
  const R = 0.052;
  // 丸い 首もと: まん中から 肩へ 円く 上がる
  const edge = (x0: number) =>
    path2([
      [0.02, low + 0.001],
      [x0 + 0.003, low + 0.012],
      [x0, 0.35],
      [x0, 0.42],
      [x0, 0.495],
      [x0 + 0.004, 0.555],
      [x0 + 0.025, 0.5605],
      [0.0425, 0.5765],
      [R, 0.606],
    ]);
  const roll = edge(-0.002);
  /** 前の はし → 首もと → せなかの まん中（panel の はしと 同じ 線）。 */
  const brink = (k: number): P2 => {
    if (k < 0.62) {
      const [x, y] = roll(k / 0.62);
      return [angleAt(t, x, y), y];
    }
    const u = (k - 0.62) / 0.38;
    return [lerp(angleAt(t, R, 0.606), Math.PI, u), lerp(0.606, 0.648, rise(u))];
  };
  /** はしに そう 帯。w0〜w1 = はしから 服の 方へ 入る 長さ（− は 首の 方）。 */
  const binding = (from: number, w0: number, w1: number, lift: number, paint: string, fat = 0) =>
    grid(
      (u, v) => {
        const k = lerp(from, 1, v);
        const at = (q: number, l: number) => {
          const [a, y] = brink(MathUtils.clamp(q, 0, 1));
          return onBody(t, a, y, l);
        };
        const p = at(k, lift + fat * Math.sin(u * Math.PI));
        const along = at(k + 0.012, lift).sub(at(k - 0.012, lift));
        const inward = along.cross(at(k, lift + 0.01).sub(at(k, lift))).normalize();
        return p.addScaledVector(inward, lerp(w0, w1, u));
      },
      0,
      0,
      {
        exact: true,
        us: cuts(fat && !far() ? 4 : 1),
        vs: cuts(detailNow() === "close" ? (from ? 26 : 44) : from ? 10 : 18),
        color: paint,
        rim: fat ? 0 : 0.004,
        rims: "u1",
      },
    );
  const hemBand = both(() =>
    grid(
      (u, v) => {
        const a = lerp(0.17, Math.PI, u);
        return onBody(t, a, low + 0.001 + 0.0085 * v, 0.0135);
      },
      7,
      1,
      { color: trim, rim: 0.005, rims: "v0v1" },
    ),
  );
  const flat = (x: number, y: number, w: number, h: number) => [
    patch(t, [x, y], [w, h], 0.002, tone(color, 1.06), 0.0125, 0.007),
    ...(far()
      ? []
      : [
          patch(t, [x, y + h - 0.007], [w, 0.007], 0.002, trim, 0.0145, 0.003),
          stud(t, x + w / 2, y + h - 0.0125, 0.0052, gold, 0.0145),
        ]),
  ];
  const inside: BufferGeometry[] =
    look === "open" || look === "inner"
      ? [
          neck(t, skin),
          nape(t, skin, 0.002),
          bib(t, skin, 0.53),
          // 中の 白い 丸首: 首の 輪に そった 1本の 丸い ふち
          patch(t, [-0.013, 0.536], [0.026, 0.02], 0, shirt, 0.0046, 0),
          ...both(() => binding(0.392, -0.0105, 0.004, 0.006, shirt, 0.0062)),
        ]
      : look === "tie"
        ? chest(a, 0.53)
        : [
            neck(t, skin),
            nape(t, shirt, 0.002),
            shirtFront(t, shirt, 0.51, 0.055),
            ...(look === "scarf" ? scarf(t, tie) : [standCollar(t, shirt), ...ribbon(t, tie)]),
          ];
  return [
    ...torso(
      a,
      [
        ...fronts(
          true,
          panel(t, roll, () => low, color),
          panel(t, edge(0.004), () => low, color, true),
        ),
      ],
      [
        ...inside,
        // ふちどりは 上に なる 右の 前と、首もとの 左
        mirror(binding(0, 0, 0.0088, 0.0115, trim)),
        binding(0.392, 0, 0.0088, 0.0115, trim),
        ...hemBand,
        ...[0.52, 0.462, 0.404, 0.346].map((y) => stud(t, 0.0045, y, 0.0082, gold, 0.013)),
        ...both2(() => [...flat(0.04, 0.455, 0.045, 0.043), ...flat(0.038, 0.32, 0.058, 0.055)]),
      ],
    ),
    ...suitArms(a, color, gold),
  ];
}
/** 立った 白い えり（ブラウス）。 */
const standCollar = (t: Torso, shirt: string) =>
  grid(
    (u, v) => onBody(t, u * Math.PI * 2, 0.65, 0.0045 - 0.002 * v).setY(lerp(0.63, 0.668, v)),
    14,
    1,
    { loop: true, color: shirt, rim: 0.004, rims: "v1" },
  );

/** 長い 髪は えりの 外を 通る。 */
const HAIR: HairClear = { y: [0.44, 0.64], out: 0.021 };

/** スーツの 形（suitStyle）。首もと（a.neck = tie・ribbon・open・scarf）も 中で 作る。 */
export const SUITS: PartTable<SuitStyle> = {
  single: { make: single, clear: HAIR },
  double: { make: double, clear: HAIR },
  three: { make: three, clear: HAIR },
  noCollar: { make: noCollar, clear: HAIR },
};

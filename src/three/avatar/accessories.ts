import { Color, MathUtils, Matrix4, Vector3, type BufferGeometry } from "three";
import type { AccessoryStyle, HairStyle } from "@/lib/store";
import {
  detailNow,
  SKULL,
  atHeight,
  ball,
  disc,
  grid,
  place,
  spline,
  tone,
  tube,
  type P2,
  type P3,
  type Paint,
} from "@/three/avatar/form";
import { EAR, earScale } from "@/three/avatar/head";
import { glassMaterial, hairMaterial, hairPaint } from "@/three/avatar/materials";
import { TURN, even, heart, puff, star, type Outline } from "@/three/avatar/outline";
import { both } from "@/three/avatar/sew";
import { on, type PartArgs, type PartTable, type Piece } from "@/three/avatar/types";

/**
 * かざり（accessory）。髪に 付ける 物は、原点の 前（z が ＋）を 向けて 作り、a.onHair(角度, 高さ) の 行列で 置く
 * （どの 髪型でも 表面に 乗る。ぼうしの 時は ふちの 下へ 出る）。耳の 物は head.ts の EAR に 付ける。
 * 小さく 写っても 分かる ように、1つの 大きい 形に する（目安は 半径 5cm）。
 */
const { smoothstep, lerp } = MathUtils;
const RAD = Math.PI / 180;
const Z = () => new Vector3(0, 0, 1);
const mix = (a: string, b: string, k: number) => new Color(a).lerp(new Color(b), k);
/** 形の 中の 位置（まわす 角度は 度・時計回り）。 */
const move = (x: number, y: number, z = 0, turn = 0) =>
  new Matrix4().makeRotationZ(-turn * RAD).setPosition(x, y, z);
/** 髪の 上の 場所。まわり（wide m）の 束が 高い 時は、うまらない ように その 上へ 出す。 */
function seat(a: PartArgs, deg: number, y: number, wide: number): Matrix4 {
  const at = (d: number, h: number) =>
    new Vector3().setFromMatrixPosition(a.onHair(deg + d * (wide / 0.24) * 57.3, y + h * wide));
  const mid = at(0, 0);
  const out = mid.clone().normalize();
  const high = [-1, -0.5, 0.5, 1].flatMap((d) => [at(d, 0.35), at(d, -0.35)]);
  // まるい 頭では 横の 点は 低い（下がる 分を 足して くらべる）
  const over = high.map((p) => p.dot(out) - mid.length() + 0.1 * wide);
  return a.onHair(deg, y, Math.min(0.03, Math.max(0, ...over) * 0.9));
}
const onHair = (
  a: PartArgs,
  deg: number,
  y: number,
  geos: BufferGeometry[],
  turn = 0,
  wide = 0.045,
) => {
  const m = seat(a, deg, y, wide).multiply(move(0, 0, 0, turn));
  return on(
    "head",
    geos.map((g) => place(g, m)),
  );
};
/** つやの 小さい 光。 */
const gleam = (x: number, y: number, z: number, [w, h]: P2, turn: number, color = "#ffffff") =>
  place(
    disc((p, q) => new Vector3(p, q, 0), [w, h], color, { round: 8, rings: 1 }),
    move(x, y, z, turn),
  );
/** 葉っぱ: まん中の すじが 明るい。根もとが 原点、上へ のびる。 */
function leaf(long: number, wide: number, color: string, curl = 0.012): BufferGeometry {
  const lit = tone(color, 1.45);
  return grid(
    (u, v) => {
      const s = u * 2 - 1;
      const w = wide * Math.sin(Math.PI * v ** 0.8) ** 0.75;
      const z = 0.004 + 0.3 * w * (1 - Math.abs(s)) ** 0.5 + curl * Math.sin(v * 2.6);
      return new Vector3(s * w, v * long, Math.abs(s) === 1 ? z - 0.004 : z);
    },
    4,
    5,
    { color: (_, u) => mix(color, lit, Math.abs(u - 0.5) < 0.1 ? 1 : 0.15) },
  );
}

// ── 花・はっぱ ───────────────────────────────────────

/** 花: クリーム色の まるい 花びら 5まい（まん中が 黄色）と、はっぱ 2まい。 */
function flower(a: PartArgs): Piece[] {
  const petals = Array.from({ length: 5 }, (_, i) =>
    place(
      ball([0, 0.031, 0.009], [0.0245, 0.03, 0.0115], 9, 6, {
        color: (p) => mix("#ffc93c", "#fff8e6", smoothstep(Math.hypot(p.x, p.y), 0.012, 0.04)),
        // 花びらは 1まいずつ 少し ねじれて 重なる
        bend: (p) => new Vector3(p.x, p.y, p.z + p.x * 0.36 + 0.004 * smoothstep(p.y, 0, 0.03)),
      }),
      move(0, 0, 0, i * 72 + 8),
    ),
  );
  return [
    onHair(a, 47, 0.1, [
      ...petals,
      ball([0, 0, 0.0145], [0.0095, 0.0095, 0.0075], 8, 4, { color: "#f39a2b" }),
      place(leaf(0.05, 0.019, "#4fa45c"), move(0.03, -0.03, -0.002, 122)),
      place(leaf(0.046, 0.017, "#6cbf62"), move(0.042, -0.012, -0.002, 78)),
    ]),
  ];
}
/** さくらの 花の 形（花びらの 先が 2つに 分かれる）。 */
const sakuraLine = (r: number, n: number): Outline =>
  even(
    Array.from({ length: 200 }, (_, i): P2 => {
      const t = (i / 200) * TURN;
      const c = Math.abs(Math.cos(t * 2.5));
      const off = Math.atan2(Math.sin(t * 5), Math.cos(t * 5)) / 5;
      const q = r * (0.42 + 0.62 * c ** 0.62 - 0.2 * Math.exp(-((off / 0.1) ** 2)));
      return [Math.sin(t) * q, Math.cos(t) * q];
    }),
    n,
  );
function sakura(r: number, n: number, pollen = 5): BufferGeometry[] {
  // 花びらの さかいは 低く
  const groove = (x: number, y: number) => {
    const t = Math.atan2(x, y);
    return 0.35 + 0.65 * Math.abs(Math.cos(t * 2.5)) ** 0.5;
  };
  return [
    puff(
      sakuraLine(r, n),
      r * 0.27,
      (p) => {
        const d = Math.hypot(p.x, p.y) / r;
        return mix("#f0628e", "#ffd3e0", smoothstep(d, 0.05, 0.75)).multiplyScalar(
          1 - 0.1 * (1 - groove(p.x, p.y)),
        );
      },
      { dent: (x, y) => (Math.hypot(x, y) < 1e-5 ? 0.55 : groove(x, y)) },
    ),
    // しべ
    ...Array.from({ length: pollen }, (_, i) => {
      const t = ((i + 0.5) / 5) * TURN;
      const q = r * 0.25;
      return ball(
        [Math.sin(t) * q, Math.cos(t) * q, r * 0.25],
        [r * 0.065, r * 0.065, r * 0.065],
        5,
        3,
        { color: "#ffc83d" },
      );
    }),
    ball([0, 0, r * 0.18], [r * 0.12, r * 0.12, r * 0.1], 6, 3, { color: "#ffe08a" }),
  ];
}
/** さくらの ピン: 大きい 花と 小さい 花、花びら 1まい。 */
const sakuraPin = (a: PartArgs): Piece[] => [
  onHair(a, 42, 0.112, sakura(0.052, 40, detailNow() === "far" ? 0 : 5)),
  onHair(a, 59, 0.068, sakura(0.033, 30, 0), 20, 0.03),
];
/** はっぱの ピン: はっぱ 3まいと 赤い 実。 */
const leafPin = (a: PartArgs): Piece[] => [
  onHair(a, 47, 0.092, [
    place(leaf(0.078, 0.025, "#4c9b57"), move(0, 0.002, 0.004, -48)),
    place(leaf(0.08, 0.026, "#79c063"), move(0, 0.002, 0.007, 14)),
    place(leaf(0.066, 0.022, "#4c9b57"), move(0, 0.002, 0.004, 72)),
    ...(
      [
        [-0.012, -0.006, 0.0135],
        [0.013, -0.01, 0.0125],
        [0.001, -0.026, 0.0115],
      ] as const
    ).flatMap(([x, y, r]) => [
      ball([x, y, 0.014], [r, r, r], 9, 6, { color: "#e2453f" }),
      gleam(x - r * 0.35, y + r * 0.35, 0.0145 + r * 0.86, [r * 0.28, r * 0.2], 40),
    ]),
  ]),
];
/** 頭の 上の めばえ（大きい ふたば）。 */
const sprout = (a: PartArgs): Piece[] => {
  const stem = tube(
    spline([
      [0, 0, -0.012],
      [0.003, 0, 0.026],
      [0, 0, 0.056],
    ]),
    (t) => [lerp(0.0095, 0.006, t), lerp(0.0095, 0.006, t)],
    3,
    7,
    () => new Vector3(0, 1, 0),
    { color: "#58ab53" },
  );
  const leaves = both(() =>
    grid(
      (u, v) => {
        const s = u * 2 - 1;
        const w = 0.036 * Math.sin(Math.PI * v ** 0.72) ** 0.7;
        const x = 0.074 * Math.sin(v * 1.35);
        // まん中が くぼんだ 丸い 葉
        return new Vector3(x, s * w, 0.054 + 0.046 * v - 0.02 * v * v + 0.35 * w * s * s);
      },
      6,
      7,
      {
        rim: 0.007,
        rims: "u0u1v1",
        color: (_, u) => mix("#6fce63", "#b9ee8e", Math.abs(u - 0.5) < 0.1 ? 1 : 0.1),
      },
    ),
  );
  // 葉の うら
  const under = both(() =>
    grid(
      (u, v) => {
        const s = u * 2 - 1;
        const w = 0.035 * Math.sin(Math.PI * v ** 0.72) ** 0.7;
        return new Vector3(
          0.074 * Math.sin(v * 1.35),
          s * w,
          0.047 + 0.046 * v - 0.02 * v * v + 0.35 * w * s * s,
        );
      },
      4,
      5,
      { flip: true, color: "#4fae57" },
    ),
  );
  return [
    on(
      "head",
      [
        stem,
        // 葉の 表が 前からも 見える ように、前へ かたむける
        ...[...leaves, ...under].map((g) =>
          g.translate(0, 0, -0.054).rotateX(0.62).translate(0, 0, 0.056),
        ),
      ].map((g) => place(g, a.onHair(0, 0.217))),
    ),
  ];
};

// ── リボン・ピン ─────────────────────────────────────

/** リボン: ふっくら した 輪 2つ・結び目・たれる はし（白い ふちどり）。 */
function ribbon(a: PartArgs): Piece[] {
  const [main, dark, lit] = ["#ef5777", "#c93a5c", "#ff8fa6"];
  const loops = both(() =>
    ball([0.036, 0.003, 0.014], [0.036, 0.034, 0.019], 12, 9, {
      // 結び目へ 細く、そこに ひだ
      bend: (p) => {
        const k = (p.x / 0.036 + 1) / 2;
        const f = 1 + 0.12 * Math.sin((p.y / 0.034) * 7) * (1 - k);
        return new Vector3(p.x, p.y * lerp(0.3, 1.06, smoothstep(k, 0, 0.9)), p.z * f);
      },
      color: (p) => {
        const k = smoothstep(p.x, 0.008, 0.05);
        const crease = 0.5 + 0.5 * Math.sin((p.y / Math.max(0.01, p.x)) * 14);
        return mix(dark, main, k).lerp(new Color(lit), 0.4 * k * crease);
      },
    }),
  );
  const tails = both(() =>
    grid(
      (u, v) => {
        const s = u * 2 - 1;
        const w = lerp(0.008, 0.018, v);
        // 先は 三角の 切りこみ
        const end = v === 1 ? 0.011 * (Math.abs(s) - 0.5) : 0;
        return new Vector3(
          0.01 + 0.034 * v + s * w,
          -0.008 - 0.052 * v - end + s * w * 0.55,
          0.007 + 0.006 * Math.sin(v * 3) + 0.003 * (1 - s * s),
        );
      },
      4,
      3,
      {
        color: (_, u, v) => mix(dark, main, smoothstep(v, 0, 0.6) * (1 - 0.3 * Math.abs(u - 0.5))),
        rim: 0.005,
        flip: true,
      },
    ),
  );
  const knot = ball([0, 0.002, 0.021], [0.0145, 0.017, 0.013], 9, 6, { color: main, e: 0.85 });
  return [onHair(a, 50, 0.128, [...loops, ...tails, knot], -10)];
}
/** ふっくら した ピン（星・ハート）と つやの 光。 */
const badge = (line: Outline, r: number, low: string, high: string) => [
  puff(line, r * 0.42, (p) => mix(low, high, smoothstep(p.y, -0.7 * r, 0.8 * r))),
  gleam(-0.3 * r, 0.27 * r, r * 0.42, [r * 0.17, r * 0.08], -45),
];
/** ほしの ピン: 大きい 金の 星と、小さい 桃色の 星。 */
const starClip = (a: PartArgs): Piece[] => [
  onHair(a, 41, 0.112, badge(star(0.053, 0.56), 0.053, "#f7a823", "#ffe066"), -8),
  onHair(a, 59, 0.074, badge(star(0.035, 0.56), 0.035, "#f56f9b", "#ffb0c8"), 14, 0.03),
];
/** ハートの ピン: 大きい 赤と 小さい 桃色。 */
const heartClip = (a: PartArgs): Piece[] => [
  onHair(a, 42, 0.108, badge(heart(0.046), 0.046, "#d92f56", "#ff6b84"), -14),
  onHair(a, 59, 0.072, badge(heart(0.031), 0.031, "#ff8db0", "#ffc4d6"), 12, 0.03),
];
/** カラーピン: ぱちんと とめる 細い ピンを 2本。 */
function hairpins(a: PartArgs): Piece[] {
  const pin = (color: string, x: number, y: number) => {
    const lit = tone(color, 1.5);
    const shape = (w: number, h: number, high: number, paint: Paint) =>
      tube(
        (t) => new Vector3(lerp(-h, h, t), 0, 0.004 + 0.003 * Math.sin(t * Math.PI)),
        (t) => {
          const end = Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** 5));
          return [w * lerp(1, 0.55, t) * end + 0.0004, high * end + 0.0004];
        },
        0,
        8,
        Z,
        { color: paint, vs: [0, 0.03, 0.1, 0.3, 0.7, 0.92, 0.98, 1] },
      );
    return [shape(0.0165, 0.06, 0.0085, color), shape(0.0082, 0.044, 0.0108, lit)].map((g) =>
      place(g, move(x, y)),
    );
  };
  return [
    onHair(a, 44, 0.09, [...pin("#ff7f6b", -0.005, 0.0215), ...pin("#ffc53d", 0.007, -0.02)], 24),
  ];
}
/** ちょうちょ: 水色の 羽を 少し 上げて とまる。 */
function butterfly(a: PartArgs): Piece[] {
  const wing = (line: Outline, r: number, x: number, y: number) =>
    place(
      puff(
        line,
        0.0055,
        (p) => {
          const d = Math.hypot(p.x, p.y) / r;
          return mix("#9be3ff", "#3f7fe0", smoothstep(d, 0.1, 0.7)).lerp(
            new Color("#2c3f86"),
            smoothstep(d, 0.72, 0.95),
          );
        },
        { rows: 3 },
      ),
      move(x, y, 0),
    );
  const upper = even(
    Array.from({ length: 100 }, (_, i): P2 => {
      const t = (i / 100) * TURN;
      const [s, c] = [Math.sin(t), Math.cos(t)];
      const q = 0.034 * (1 + 0.42 * Math.exp(-(((t - 0.85) / 0.62) ** 2)));
      return [s * q, c * q];
    }),
    18,
  );
  const lower = even(
    Array.from({ length: 100 }, (_, i): P2 => {
      const t = (i / 100) * TURN;
      const q = 0.024 * (1 + 0.32 * Math.exp(-(((t - 2.5) / 0.5) ** 2)));
      return [Math.sin(t) * q, Math.cos(t) * q];
    }),
    15,
  );
  const wings = both(() => {
    const g = [wing(upper, 0.044, 0.033, 0.018), wing(lower, 0.03, 0.026, -0.024)];
    const dots = [
      gleam(0.055, 0.04, 0.0036, [0.0055, 0.0055], 0),
      gleam(0.034, -0.034, 0.0052, [0.0042, 0.0042], 0),
    ];
    const all = on("head", [...g, ...dots]).geo;
    // 羽を 起こす
    return place(all, new Matrix4().makeRotationY(-0.62).setPosition(0.003, 0, 0.007));
  });
  const feel = both(() =>
    tube(
      spline([
        [0.002, 0.026, 0.012],
        [0.01, 0.045, 0.018],
        [0.02, 0.055, 0.02],
      ]),
      (t) => [0.0018 + 0.0022 * smoothstep(t, 0.8, 1), 0.0018 + 0.0022 * smoothstep(t, 0.8, 1)],
      4,
      4,
      Z,
      { color: "#2c3f86" },
    ),
  );
  return [
    onHair(
      a,
      44,
      0.108,
      [
        ...wings,
        ...feel,
        ball([0, -0.001, 0.011], [0.0066, 0.03, 0.0075], 7, 6, { color: "#33468f" }),
      ],
      16,
    ),
  ];
}
/** かんざし: つまみ細工の 花と、ゆれる 花びらの かざり 3本。金の ぼう。 */
function kanzashi(a: PartArgs): Piece[] {
  const [deg, y] = [58, 0.105];
  const ring = (n: number, at: number, size: P3, z: number, low: string, high: string, from = 0) =>
    Array.from({ length: n }, (_, i) =>
      place(
        ball([0, at, z], size, 5, 3, {
          color: (p) => mix(low, high, smoothstep(p.y, -0.4 * size[1], size[1])),
          // つまんだ 布: まん中へ 細く とがる
          bend: (p) =>
            new Vector3(p.x * lerp(0.35, 1.05, smoothstep(p.y, -size[1], size[1] * 0.4)), p.y, p.z),
        }),
        move(0, 0, 0, from + (i * 360) / n),
      ),
    );
  const GOLD = "#e9b23f";
  const bloom = onHair(a, deg, y, [
    ...ring(
      detailNow() === "far" ? 6 : 8,
      0.034,
      [0.0165, 0.02, 0.0105],
      0.009,
      "#c92d45",
      "#f0637a",
    ),
    ...ring(5, 0.0165, [0.0115, 0.0125, 0.009], 0.017, "#ff9db0", "#ffe9ea", 30),
    ball([0, 0, 0.023], [0.0085, 0.0085, 0.007], 8, 4, { color: GOLD }),
    // 髪に さす ぼう
    tube(
      (t) => new Vector3(lerp(0.03, 0.092, t), lerp(0.02, 0.062, t), 0.013),
      () => [0.0042, 0.0042],
      2,
      6,
      Z,
      { color: GOLD },
    ),
    ball([0.094, 0.0634, 0.013], [0.0105, 0.0105, 0.0105], 7, 4, { color: "#e23b52" }),
  ]);
  // たれる かざり: 髪の 上を まっすぐ 下へ
  const strands = [-9, 0, 9].flatMap((d, i) => {
    const n = i === 1 ? 3 : 2;
    const pts = Array.from({ length: n + 1 }, (_, k) =>
      new Vector3().setFromMatrixPosition(a.onHair(deg + d, y - 0.034 - k * 0.031, 0.012)),
    );
    // 上の 点より 内がわへ 入らない（まっすぐ たれる）
    for (let k = 1; k <= n; k += 1) {
      const [p, q] = [pts[k - 1]!, pts[k]!];
      const r = Math.max(Math.hypot(p.x, p.z), Math.hypot(q.x, q.z));
      const h = Math.hypot(q.x, q.z);
      q.set((q.x * r) / h, pts[0]!.y - k * 0.031, (q.z * r) / h);
    }
    const out = (deg + d) * RAD;
    return [
      tube(
        spline(pts.map((p) => p.toArray())),
        () => [0.0017, 0.0017],
        3,
        3,
        (p) => new Vector3(p.x, 0, p.z),
        { color: GOLD },
      ),
      ...pts.slice(1).map((p, k) =>
        place(
          ball([0, 0, 0], [0.0098, 0.0135, 0.006], 5, 3, {
            color: k % 2 ? "#ffd7dd" : "#ee5a72",
            bend: (q) =>
              new Vector3(q.x * lerp(1.1, 0.4, smoothstep(q.y, -0.008, 0.0125)), q.y, q.z),
          }),
          new Matrix4().makeRotationY(out).setPosition(p),
        ),
      ),
    ];
  });
  return [bloom, on("head", strands)];
}

/** 輪（まん中が 原点・正面を 向く）。r は まわりの 位置 t（0〜1）で 太さを 変えられる。 */
const hoop = (
  R: number,
  r: number | ((t: number) => number),
  [around, round]: P2,
  color: Paint,
  wave: (t: number) => number = () => 0,
): BufferGeometry =>
  grid(
    (u, v) => {
      const [b, t] = [u * TURN, v * TURN];
      const k = typeof r === "number" ? r : r(v);
      const q = R + Math.cos(b) * k;
      return new Vector3(Math.sin(t) * q, Math.cos(t) * q, Math.sin(b) * k + wave(v));
    },
    round,
    around,
    { loop: true, color },
  );
/** 頭の 上に うく 光の 輪。上で 結んだ 髪（おだんご など）が あれば、その 上に うく。 */
function halo(a: PartArgs): Piece[] {
  const spots = [
    [0, 0.217],
    [180, 0.217],
    [180, 0.2],
    [150, 0.208],
    [-150, 0.208],
  ] as const;
  const top = Math.max(
    ...spots.map(([deg, y]) => new Vector3().setFromMatrixPosition(a.onHair(deg, y)).y),
  );
  const ring = hoop(
    0.1,
    0.0145,
    [26, 8],
    (p) => new Color(0.2 + 0.5 * smoothstep(p.z, 0, 0.0145), 1, 0),
  );
  ring.rotateX(-Math.PI / 2 + 0.24).translate(0, top + 0.07, -0.01);
  return [on("head", [ring], { mat: glassMaterial("#ffd24a") })];
}

// ── 耳 ──────────────────────────────────────────────

/** 耳の 物を 付ける 所。lobe = 耳たぶ・hole = 耳の 穴の あたり（どちらも 耳の 表）、geos = 髪から 出した 耳。 */
interface EarSpot {
  lobe: Vector3;
  hole: Vector3;
  geos: BufferGeometry[];
}
/** 耳が かくれる 髪では、髪を 耳に かけた ように、髪の 上へ 耳を 出す（髪に はりついた かざりに 見えない）。 */
function earSpot(a: PartArgs, side: 1 | -1): EarSpot {
  const y = EAR[1];
  const hair = (deg: number, h: number) =>
    new Vector3().setFromMatrixPosition(a.onHair(side * deg, h));
  const thick = hair(90, y).length() - atHeight(SKULL, 90 * RAD, y).length();
  if (thick < 0.01) {
    const x = side * EAR[0] * earScale(a.face);
    return {
      lobe: new Vector3(x + side * 0.02, y - 0.03, EAR[2] + 0.008),
      hole: new Vector3(x + side * 0.026, y + 0.002, EAR[2] + 0.008),
      geos: [],
    };
  }
  // 顔の わきの 髪の 上。まわりの 束に うまらない 所まで 出す
  const deg = 80;
  const far = [
    [deg - 8, y],
    [deg, y + 0.02],
    [deg, y],
    [deg, y - 0.025],
    [deg + 8, y],
  ].map(([d, h]) => {
    const p = hair(d!, h!);
    return Math.hypot(p.x, p.z);
  });
  const at = atHeight(SKULL, side * deg * RAD, y);
  const out = new Vector3(at.x, 0, at.z).normalize();
  const c = out
    .clone()
    .multiplyScalar(Math.max(...far) - 0.002)
    .setY(y);
  const turn = new Matrix4().makeRotationY(Math.atan2(out.x, out.z)).setPosition(c);
  const [skin, flush] = [new Color(a.skin), new Color(a.skin).lerp(new Color("#f0705a"), 0.32)];
  const geos = [
    // z が 外。耳たぶの ほうが 少し 細い
    ball([0, 0, 0], [0.03, 0.041, 0.025], 12, 8, {
      color: (p) =>
        skin
          .clone()
          .lerp(
            flush,
            1 - smoothstep(Math.hypot((p.x + side * 0.004) / 0.019, p.y / 0.027), 0.3, 1),
          ),
      bend: (p) => p.setX(p.x * lerp(0.8, 1.04, smoothstep(p.y, -0.04, 0.012))),
    }),
  ].map((g) => place(g, turn));
  const on1 = (h: number, z: number) =>
    out
      .clone()
      .multiplyScalar(z)
      .add(c)
      .setY(y + h);
  return { lobe: on1(-0.031, 0.018), hole: on1(0.002, 0.025), geos };
}
const ears = (make: (spot: EarSpot, side: 1 | -1) => BufferGeometry[]) => (a: PartArgs) => [
  on(
    "head",
    ([1, -1] as const).flatMap((s) => {
      const spot = earSpot(a, s);
      return [...spot.geos, ...make(spot, s)];
    }),
  ),
];
const GOLD = "#f2bd3a";
/** イヤリング: 金の 玉から さがる 大きい しんじゅ。 */
const earrings = ears(({ lobe: p }) => [
  ball([p.x, p.y, p.z], [0.0105, 0.0105, 0.0105], 8, 6, { color: GOLD }),
  ball([p.x, p.y - 0.034, p.z], [0.0195, 0.0205, 0.0195], 12, 8, {
    color: (q) => mix("#f1dcd2", "#fffdf8", smoothstep(q.y, -0.02, 0.008)),
  }),
  ball([p.x, p.y - 0.0145, p.z], [0.0068, 0.005, 0.0068], 6, 3, { color: GOLD }),
]);
/** わっかの ピアス: 大きい 金の 輪。 */
const hoops = ears(({ lobe: p }, s) => {
  const ring = hoop(
    0.031,
    (t) => lerp(0.0038, 0.0068, Math.sin(t * Math.PI)),
    [20, 6],
    (q) => mix("#d99a20", "#ffe07a", smoothstep(q.y, -0.03, 0.028)),
  );
  return [
    place(
      ring,
      new Matrix4()
        .makeRotationY(s * Math.min(1, Math.atan2(Math.abs(p.x), p.z)))
        .setPosition(p.x, p.y - 0.032, p.z),
    ),
    ball([p.x, p.y, p.z], [0.008, 0.008, 0.008], 7, 5, { color: GOLD }),
  ];
});
/** イヤホン: 白い 丸と、下へ のびる じく。 */
const earbuds = ears(({ hole: p }, s) => {
  const at = (x: number, y: number, z: number): P3 => [p.x + s * x, p.y + y, p.z + z];
  return [
    ball(at(0, 0, 0), [0.0145, 0.0185, 0.0185], 11, 7, { color: "#fdfdfb" }),
    ball(at(0.0115, 0.001, 0), [0.0045, 0.0085, 0.0085], 8, 3, { color: "#59b7e8" }),
    tube(
      spline([at(0.002, -0.004, 0.006), at(0.003, -0.028, 0.013), at(0.001, -0.052, 0.019)]),
      (t) => [0.0092 * (t > 0.97 ? 0.6 : 1), 0.0085 * (t > 0.97 ? 0.6 : 1)],
      0,
      8,
      () => new Vector3(s, 0, 0),
      {
        color: (q) => (q.y < p.y - 0.047 ? new Color("#b9c2cc") : new Color("#fdfdfb")),
        vs: [0, 0.5, 0.88, 0.9, 1],
      },
    ),
  ];
});
/** 耳に はさんだ えんぴつ（黄色・先が 前）。 */
function pencil(a: PartArgs): Piece[] {
  const L = 0.088;
  const r = 0.0118;
  // x = 前（先）へ。段の さかいは 2つ 重ねて、色を くっきり 分ける
  const rows: [x: number, r: number, color: string][] = [
    [-L, 0.0001, "#ef8a9c"],
    [-L, r * 0.86, "#ef8a9c"],
    [-L + 0.016, r * 0.98, "#ef8a9c"],
    [-L + 0.016, r * 1.06, "#c9d0d8"],
    [-L + 0.027, r * 1.06, "#c9d0d8"],
    [-L + 0.027, r, "#ffc22e"],
    [L - 0.03, r, "#ffc22e"],
    [L - 0.03, r * 0.98, "#f3d3a4"],
    [L - 0.0105, r * 0.36, "#f3d3a4"],
    [L - 0.0105, r * 0.36, "#4a4048"],
    [L, 0.0012, "#4a4048"],
  ];
  const body = grid(
    (u, v) => {
      const [x, k] = rows[Math.round(v * (rows.length - 1))]!;
      const t = u * TURN;
      return new Vector3(-x, Math.cos(t) * k, Math.sin(t) * k);
    },
    6,
    rows.length - 1,
    {
      loop: true,
      exact: true,
      flip: true,
      color: (_, u, v) =>
        new Color(rows[Math.round(v * (rows.length - 1))]![2]).multiplyScalar(
          Math.round(u * 6) % 2 ? 0.94 : 1,
        ),
    },
  );
  // 髪と 耳の いちばん 外を 通る
  const at = [66, 78, 90, 102, 112].map((d) => {
    const p = new Vector3().setFromMatrixPosition(a.onHair(d, 0.004));
    return p.length() * Math.cos((d - 86) * RAD);
  });
  const near = new Vector3().setFromMatrixPosition(a.onHair(86, 0.004)).length();
  const m = a.onHair(86, 0.004, Math.max(0, Math.max(...at) - near) + r * 0.7);
  return [on("head", [...earSpot(a, 1).geos, place(body, m.multiply(move(0.004, -0.005, 0, 14)))])];
}

/**
 * 髪を 結んだ 所 [頭の まん中から の 場所, 輪の じくの 向き, 輪の 半径, 左右 2つ か]。シュシュが ここに 付く。
 * 場所は hair/updo.ts・long.ts の ゴムと 同じ（髪型の 結び目を 動かしたら ここも 直す）。
 */
const KNOTS: Partial<Record<HairStyle, [at: P3, dir: P3, R: number, two?: true]>> = {
  ponytail: [[0.003, 0.101, -0.23], [0.08, 0.558, -0.826], 0.056],
  highpony: [[0, 0.213, -0.115], [0.001, 0.883, -0.469], 0.058],
  twin: [[0.225, 0.115, -0.088], [0.84, 0.44, -0.3], 0.052, true],
  bun: [[0, 0.233, -0.075], [0, 1, -0.32], 0.074],
  braid: [[0.001, 0.168, -0.181], [0.04, 0.73, -0.68], 0.052],
  twinbun: [[0.151, 0.202, -0.02], [0.166, 0.222, -0.022], 0.061, true],
  sidetail: [[0.217, 0.098, -0.091], [0.89, 0.39, -0.25], 0.056],
  lowpony: [[0.033, -0.111, -0.189], [0.43, -0.19, -0.88], 0.046],
  osage: [[0.181, -0.372, 0.094], [-0.28, -0.92, 0.28], 0.034, true],
  budtail: [[0.137, 0.21, -0.033], [0.152, 0.232, -0.036], 0.053, true],
  topknot: [[0, 0.238, -0.052], [0, 1, -0.16], 0.055],
  lowpuff: [[0.197, -0.087, -0.109], [0.92, -0.1, -0.37], 0.052, true],
  lowbuns: [[0.138, -0.116, -0.115], [0.75, -0.2, -0.62], 0.062, true],
  fishtail: [[0.167, -0.424, 0.099], [-0.27, -0.95, 0.14], 0.042],
  ringlet: [[0.234, 0.096, -0.074], [0.96, -0.19, -0.19], 0.05, true],
  messybun: [[0, 0.234, -0.07], [0, 1, -0.28], 0.086],
};
/** シュシュ: ひだの よった 布の 輪。結んで いない 髪では、横に 小さい 毛束を 作って 結ぶ。 */
function scrunchie(a: PartArgs): Piece[] {
  const puffy = (R: number, fat = 0.0235) =>
    hoop(
      R,
      (t) => fat * (1 + 0.24 * Math.sin(t * TURN * 9)),
      [27, 6],
      (p) => {
        const t = Math.atan2(p.x, p.y);
        return mix("#a183d8", "#cdb6f2", 0.5 + 0.5 * Math.sin(t * 9)).multiplyScalar(
          0.9 + 0.1 * smoothstep(p.z, -0.01, 0.012),
        );
      },
      (t) => 0.004 * Math.cos(t * TURN * 9),
    );
  const knot = KNOTS[a.hair];
  if (knot) {
    const [at, dir, R, two] = knot;
    const tie = () => {
      const d = new Vector3(...dir).normalize();
      const side = new Vector3(0, 1, 0).cross(d).normalize();
      const m = new Matrix4().makeBasis(side, d.clone().cross(side), d).setPosition(...at);
      return place(puffy(R, 0.029), m);
    };
    return [on("head", two ? both(tie) : [tie()])];
  }
  // 結んで いない 髪は、横の 高い 所の 髪を 少し 取って 結ぶ（長さ 8cm の 毛先が 3つに 分かれて たれる）
  const m = seat(a, 52, 0.142, 0.04).multiply(new Matrix4().makeRotationX(-0.28));
  const lock = (turn: number, long: number, wide: number) => {
    const [sx, cx] = [Math.sin(turn), Math.cos(turn)];
    // 輪から 出て、外へ 丸く たれる
    const at = (z: number, side: number, y: number): P3 => [
      side * sx,
      y + side * (cx - 1) * 0.4,
      z,
    ];
    return tube(
      spline([
        at(-0.022, 0, 0),
        at(0.026, 0.006, 0.002),
        at(0.064, 0.03, 0.01),
        at(0.056 + 0.62 * long, 0.068, 0.008),
        at(0.05 + 0.6 * long, 0.098, -0.036),
      ]),
      (t) => {
        const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.5) / 0.5) ** 2.2));
        const w = lerp(0.015, wide, smoothstep(t, 0.26, 0.55)) * end;
        return [w, w * 0.8];
      },
      0,
      8,
      () => new Vector3(0, 1, 0),
      {
        vs: [0, 0.25, 0.42, 0.58, 0.74, 0.88, 0.96, 1],
        color: (_, u) => hairPaint(0.9 + 0.1 * Math.cos(u * TURN * 2), 1),
      },
    );
  };
  const ring = place(puffy(0.029, 0.021), move(0, 0, 0.022));
  return [
    on("head", [place(ring, m)]),
    on(
      "head",
      [lock(0, 0.08, 0.026), lock(1.35, 0.07, 0.027), lock(-1.35, 0.07, 0.027)].map((g) =>
        place(g, m),
      ),
      { mat: hairMaterial(a.hairColor, a.hair2) },
    ),
  ];
}

export const ACCESSORIES: PartTable<AccessoryStyle> = {
  flower: { make: flower },
  sakuraPin: { make: sakuraPin },
  ribbon: { make: ribbon },
  starClip: { make: starClip },
  heartClip: { make: heartClip },
  hairpins: { make: hairpins },
  leafPin: { make: leafPin },
  butterfly: { make: butterfly },
  kanzashi: { make: kanzashi },
  scrunchie: { make: scrunchie },
  earrings: { make: earrings },
  hoops: { make: hoops },
  earbuds: { make: earbuds },
  pencil: { make: pencil },
  sprout: { make: sprout },
  halo: { make: halo },
};

import { MathUtils, Vector3 } from "three";
import type { HairStyle } from "@/lib/store";
import { SKULL, atHeight, onLump, tube, type P3 } from "@/three/avatar/form";
import { tall, twin, type HairDef } from "@/three/avatar/hair/design";
import {
  bang,
  bow,
  bundle,
  frame,
  lock,
  pair,
  shell,
  tied,
  type Edge,
} from "@/three/avatar/hair/tie";

/** かたより 長い 髪。道具と 数字の 意味は tie.ts。 */
const { smoothstep, lerp } = MathUtils;
const UP = new Vector3(0, 1, 0);

/** 頭から つづけて たれる 髪の 土台（つりがね）。low = 下の はし。 */
const bell = (low: number) => ({
  w: 0.246,
  front: 0.206,
  back: 0.236,
  top: 0.228,
  low,
  midF: -0.08,
  midB: -0.08,
  down: 3.2,
});
/** 顔の 横の 髪の ふくらみ: ほおの 高さで 外へ 出て、あごの 下で もどる（あごの 丸い 線が 見える）。 */
const cheeks = (p: Vector3, k = 0.11) => {
  const down = -p.y;
  const bulge = smoothstep(down, -0.05, 0.08) * (1 - smoothstep(down, 0.17, 0.32));
  return 1 + k * bulge * smoothstep(p.z, 0.0, 0.09);
};
/** 波の ずれ（束ごとに ちがう。束の さかいで なめらかに つなぐ）。 */
const PHASE = [0, 1.7, 0.5, 2.3, 1.1, 2.9, 0.3];
const phase = (lock: number) => {
  const i = Math.floor(lock);
  const at = (k: number) => PHASE[k % PHASE.length]!;
  return lerp(at(i), at(i + 1), smoothstep(lock - i, 0.7, 1));
};
/** たれる 髪の 仕上げ: 首の 方へ 細く して（slim）、横と 後ろに 波（wave）、毛先を 内がわ（curl > 0）か 外がわ（< 0）へ 丸める。 */
const drape =
  (o: { slim?: number; wave?: number; from?: number; curl?: number; end: number }) =>
  (p: Vector3, _: number, lock: number) => {
    const down = -p.y;
    const slim = cheeks(p) * (1 - (o.slim ?? 0.12) * smoothstep(down, 0.1, 0.36));
    const turn = 1 - (o.curl ?? 0) * smoothstep(down, o.end - 0.09, o.end) ** 1.5;
    let [kx, kz] = [slim * turn, (1 - 0.06 * smoothstep(down, 0.2, 0.36)) * turn];
    if (o.wave) {
      const k = o.wave * smoothstep(down, o.from ?? 0, (o.from ?? 0) + 0.14);
      const at = p.y * 30 + phase(lock);
      const w = Math.sin(at + 1.3);
      p.applyAxisAngle(UP, 0.075 * k * Math.sin(at + 3));
      kx += 0.065 * k * w;
      kz += 0.05 * k * w;
    }
    p.x *= kx;
    p.z *= kz;
  };
/** ひたいを 出して 左右へ 分けた 長い 髪の さかい（右半分）。y = 毛先の 高さ・n = 後ろの 束を 分ける 数。 */
const PARTED = (y: number, n = 4): Edge[] => [
  [0, 0.13, 0, { n: 2, gap: 1 }],
  [22, 0.115, 0, { n: 2, gap: 0.3 }],
  [53, 0.02, 0, { gap: 0, n: 3 }],
  [69, y + 0.018, 0.03, { n: 3, gap: 0.3, sq: 0.6 }],
  [87, y - 0.008, 0.036, { n }],
  [108, y + 0.012, 0.024, { n, gap: 0.5 }],
  [133, y - 0.012, 0.034, { n }],
  [160, y + 0.004, 0.026, { n, gap: 0.5 }],
];
const ROWS = [0, 0.08, 0.2, 0.33, 0.45, 0.56, 0.66, 0.75, 0.83, 0.9, 0.96, 1];
const WAVY = [0, 0.11, 0.26, 0.4, 0.5, 0.565, 0.625, 0.68, 0.735, 0.79, 0.845, 0.9, 0.95, 1];

// まっすぐな つやの ある 髪: 分け目は 横。毛先は 内がわへ 少し 丸まる
const long = tied((tip) => [
  shell(tip, {
    base: bell(-0.52),
    from: [160, 0.227],
    seam: [24, 0.165],
    locks: twin(PARTED(-0.36)),
    hang: 0.036,
    edge: 0.024,
    relief: 0.006,
    plump: 0.016,
    rows: ROWS,
    form: drape({ slim: 0.14, curl: 0.2, end: 0.42 }),
  }),
  bang(tip, 30, [-20, 0.074], 0.046),
  bang(tip, 12, [-52, 0.014], 0.05),
  bang(tip, 36, [56, 0.0], 0.044),
  ...frame(tip, 1, -0.31, 0.37),
  ...frame(tip, -1, -0.29, 0.37),
]);

// ひめカット: まっすぐ そろえた 前髪、ほおの 長さで 切った 横の 髪、長い 後ろ髪
const hime = tied((tip) => [
  shell(tip, {
    base: bell(-0.56),
    from: [180, 0.227],
    seam: [0, 0.165],
    locks: twin([
      [0, 0.12, 0, { n: 3 }],
      [46, 0.06, 0, { gap: 0, n: 4 }],
      [70, -0.02, 0, { gap: 0, n: 3 }],
      [79, -0.41, 0.012, { n: 4, gap: 0, sq: 1 }],
      [98, -0.415, 0.012, { n: 4, sq: 1 }],
      [122, -0.42, 0.012, { n: 4, sq: 1 }],
      [149, -0.42, 0.012, { n: 4, sq: 1 }],
    ]),
    hang: 0.036,
    edge: 0.024,
    relief: 0.006,
    plump: 0.013,
    rows: ROWS,
    form: drape({ slim: 0.13, end: 0.46 }),
  }),
  shell(tip, {
    from: [0, 0.213],
    open: true,
    lift: 0.004,
    root: 0.004,
    edge: 0.028,
    relief: 0.007,
    locks: [
      [-55, 0.052, 0.008, { n: 4, sq: 1 }],
      [-33, 0.05, 0.008, { n: 4, sq: 1 }],
      [-11, 0.05, 0.008, { n: 4, sq: 1 }],
      [11, 0.05, 0.008, { n: 4, sq: 1 }],
      [33, 0.05, 0.008, { n: 4, sq: 1 }],
      [55, 0.052, 0],
    ],
    rows: [0, 0.25, 0.5, 0.75, 0.93, 1],
  }),
  ...pair(() => [
    // ほおの 横で そろえた 太・中・細の 3束
    ...(
      [
        [79, 0.036, 0.05],
        [66, 0.031, 0.042],
        [57, 0.022, 0.035],
      ] as const
    ).map(([a, w, out], i) =>
      lock(tip, {
        at: [
          [a - 8, 0.13, 0.0],
          [a - 2, 0.075, out - 0.008],
          [a + 1, 0.0, out],
          [a + 1, -0.09, out + 0.004],
          [a - 2, -0.152 + 0.006 * i, out + 0.01],
        ],
        w,
        t: 0.02,
        belly: 0.3,
        blunt: 3,
        role: i ? "mesh" : "end",
      }),
    ),
  ]),
]);

// 胸までの ゆるい 波（学生の 女性）: 前髪は まん中で 分けて、横へ 丸く 流す
const longwave = tied((tip) => [
  shell(tip, {
    base: bell(-0.46),
    from: [180, 0.227],
    seam: [0, 0.165],
    locks: twin(PARTED(-0.325, 3)),
    hang: 0.036,
    edge: 0.024,
    relief: 0.009,
    plump: 0.028,
    rows: WAVY,
    form: drape({ wave: 1, curl: 0.06, end: 0.37 }),
  }),
  ...pair(() => [
    bang(tip, 20, [62, -0.03], 0.046, { lift: 0.034, rows: 7 }),
    bang(tip, 11, [50, 0.0], 0.034, { blunt: 0.7, lift: 0.016 }),
  ]),
  ...frame(tip, 1, -0.27, 0.35, 0.004),
  ...frame(tip, -1, -0.25, 0.35, 0.004),
]);

// カチューシャ: まるい 前髪、ふとい 布の 帯、かたで 外へ はねる 毛先
const headband = tied(
  (tip) => [
    shell(tip, {
      base: bell(-0.4),
      from: [180, 0.227],
      seam: [0, 0.165],
      locks: twin([
        [0, 0.12, 0, { n: 3 }],
        [52, 0.05, 0, { gap: 0, n: 3 }],
        [68, -0.225, 0.03, { n: 3, gap: 0.3 }],
        [88, -0.25, 0.034, { n: 4 }],
        [114, -0.238, 0.026, { n: 4 }],
        [146, -0.25, 0.032, { n: 4 }],
      ]),
      hang: 0.034,
      edge: 0.022,
      relief: 0.009,
      plump: 0.024,
      rows: ROWS,
      form: (p) => {
        const down = -p.y;
        const k =
          cheeks(p) -
          0.17 * smoothstep(down, 0.07, 0.2) +
          0.36 * smoothstep(down, 0.18, 0.3) ** 1.4;
        p.x *= k;
        p.z *= k;
      },
    }),
    bang(tip, -36, [-50, 0.026], 0.04),
    bang(tip, -13, [-20, 0.054], 0.042),
    bang(tip, 10, [10, 0.056], 0.04),
    bang(tip, 34, [42, 0.032], 0.044),
    ...frame(tip, 1, -0.24, 0.27),
    ...frame(tip, -1, -0.22, 0.27),
  ],
  () => [band("#f2a7b0")],
  "longwave",
);

/** こめかみから 後ろの リボンまで、頭に そう ねじりの 線（はじまりは 前髪の 下）。 */
const TWIST = (
  [
    [34, 0.178, -0.004],
    [52, 0.15, 0.008],
    [74, 0.122, 0.012],
    [104, 0.106, 0.013],
    [134, 0.106, 0.016],
    [160, 0.114, 0.018],
    [177, 0.118, 0.014],
  ] as P3[]
).map(([a, y, lift]) =>
  atHeight({ ...SKULL, ...bell(-0.48) }, (a * Math.PI) / 180, y, lift).toArray(),
);
// ハーフアップ: 横の 髪を ねじって 後ろで とめ、大きい リボン。下は ゆるい 波
const halfup = tied(
  (tip) => [
    shell(tip, {
      base: bell(-0.48),
      from: [180, 0.227],
      seam: [0, 0.165],
      locks: twin(PARTED(-0.34, 3)),
      hang: 0.036,
      edge: 0.022,
      relief: 0.008,
      plump: 0.024,
      rows: [0, 0.1, 0.25, 0.4, 0.54, 0.66, 0.78, 0.89, 1],
      form: drape({ wave: 0.6, from: 0.1, end: 0.39 }),
    }),
    bang(tip, -20, [-26, 0.056], 0.036),
    bang(tip, -2, [-4, 0.05], 0.04),
    bang(tip, 17, [22, 0.058], 0.036),
    ...pair(() => [
      bundle(tip, {
        at: TWIST,
        w: 0.03,
        t: 0.024,
        n: 3,
        twist: 520,
        root: 0.3,
        belly: 0.34,
        end: 0.7,
        fork: 0,
        rows: 7,
        role: "none",
      }),
    ]),
    ...frame(tip, 1, -0.28, 0.36).slice(0, 2),
    ...frame(tip, -1, -0.26, 0.36).slice(0, 2),
  ],
  () => [bow([0, 0.118, -0.262], [0, 0.15, -1], 0.118, "#e8746a", "#c9574f")],
  "longwave",
);

// 横 ロング: 分け目から ぜんぶ 左の かたの 前へ 流す。右の 耳は 出る
const FLOW: P3[] = [
  [0.09, -0.02, -0.165],
  [0.172, -0.095, -0.14],
  [0.232, -0.195, -0.03],
  [0.215, -0.3, 0.08],
  [0.225, -0.39, 0.105],
  [0.19, -0.475, 0.11],
];
const sidelong = tied((tip) => [
  shell(tip, {
    from: [150, -0.02],
    arch: 0.7,
    locks: [
      [-34, 0.128, 0.004, { n: 4 }],
      [-6, 0.122, 0.004, { n: 4 }],
      [24, 0.112, 0.006, { n: 4 }],
      [54, 0.02, 0, { n: 4 }],
      [74, -0.11, 0.02, { n: 5 }],
      [110, -0.13, 0.01, { n: 4 }],
      [150, -0.14, 0.01, { n: 4 }],
      [190, -0.14, 0.012, { n: 4 }],
      [222, -0.12, 0.012, { n: 4 }],
      [256, -0.02, 0.014, { n: 4, th: 0.017 }],
      [282, 0.02, 0.02, { n: 4, th: 0.017 }],
      [304, 0.06, 0.01, { n: 4 }],
    ],
    root: 0.024,
    edge: 0.022,
  }),
  bang(tip, -20, [22, 0.07], 0.05, { role: "mesh" }),
  bang(tip, -8, [56, 0.0], 0.052),
  bang(tip, -36, [-62, 0.01], 0.04),
  bundle(tip, {
    at: FLOW,
    w: 0.115,
    t: 0.085,
    n: 5,
    root: 0.8,
    belly: 0.3,
    end: 0.3,
    twist: 80,
    rows: 13,
    fork: 0.05,
  }),
  lock(tip, {
    at: [
      [46, 0.13, 0.0],
      [66, 0.03, 0.034],
    ],
    to: [
      [0.243, -0.1, 0.05],
      [0.205, -0.21, 0.12],
      [0.235, -0.3, 0.135],
      [0.2, -0.38, 0.14],
    ],
    w: 0.042,
    t: 0.03,
    rows: 11,
    blunt: 0.8,
  }),
  // ほおに そう 中くらいの 束と 細い 束
  lock(tip, {
    at: [
      [42, 0.14, 0.0],
      [58, 0.05, 0.03],
      [63, -0.03, 0.034],
      [62, -0.12, 0.044],
    ],
    to: [[0.182, -0.2, 0.135]],
    w: 0.024,
    t: 0.018,
    sides: 5,
    blunt: 0.75,
  }),
  lock(tip, {
    at: [
      [37, 0.14, 0.0],
      [51, 0.06, 0.028],
      [55, -0.02, 0.03],
      [54, -0.075, 0.036],
    ],
    w: 0.014,
    t: 0.012,
    sides: 5,
    blunt: 0.7,
  }),
]);

/** カチューシャの 帯: 耳の 上から 耳の 上まで、頭の 上を 通る ふっくらした 布。 */
function band(color: string) {
  const on = { ...SKULL, ...bell(-0.4) };
  // 髪の 面から 4mm だけ 出る。はしは 耳の 後ろの 髪の 中へ 入る
  const at = (t: number) => {
    const a = (t * 2 - 1) * 2;
    const end = smoothstep(Math.abs(a), 1.5, 1.8);
    const dir = new Vector3(Math.sin(a), Math.cos(a), 0.24 - 0.13 * Math.abs(a) - 0.14 * end);
    return onLump(on, dir, 0.017 - 0.06 * end);
  };
  return tube(
    at,
    (t) => [0.032 - 0.018 * smoothstep(Math.abs(t * 2 - 1), 0.5, 0.84), 0.0135],
    0,
    8,
    (p) => p,
    { color, exact: true, square: 2.6, vs: tall(Array.from({ length: 19 }, (_, i) => i / 18)) },
  );
}

export const LONG: Partial<Record<HairStyle, HairDef>> = {
  long,
  hime,
  longwave,
  headband,
  halfup,
  sidelong,
};

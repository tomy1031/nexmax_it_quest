import { FUWA } from "@/three/avatar/fuwa";
import { MathUtils, Vector3 } from "three";
import type { HairStyle, HairTip } from "@/lib/store";
import {
  SKULL,
  atHeight,
  detailNow,
  grid,
  onLump,
  sheet,
  spline,
  tube,
  type Lump,
  type P2,
  type P3,
} from "@/three/avatar/form";
import {
  BASE_SHADE,
  EAR_L,
  EAR_R,
  HAIRLINE,
  SHORN,
  around,
  both,
  cheek,
  hair,
  inLock,
  lay,
  tall,
  twin,
  type Curl,
  type HairDef,
  type Lock,
} from "@/three/avatar/hair/design";
import { hairPaint } from "@/three/avatar/materials";

/** 耳に かかる・あごまでの 髪と、個性的な 髪。数字の 意味は design.ts。 */

const { smoothstep, lerp } = MathUtils;
const RAD = Math.PI / 180;

/** 長い えりあしの 下に 入る 土台（束の すき間から はだが 見えない）。 */
const NAPE: Lock[] = [
  ...HAIRLINE,
  ...EAR_L,
  [122, -0.1, 0.02, { n: 4 }],
  [150, -0.165, 0.0, { n: 4 }],
  [180, -0.17, 0.0, { n: 4 }],
  [210, -0.165, 0.02, { n: 4 }],
  [238, -0.1, 0.02, { n: 4 }],
  ...EAR_R,
];
/** ボブの 土台: 横と 後ろを y まで 下ろす（前は 束を かさねる）。 */
const curtainOf = (y: number, tip = 0.014, front = y + 0.004): Lock[] =>
  twin([
    [0, 0.122, 0, { n: 4 }],
    [36, 0.112, 0, { n: 3 }],
    [60, 0.02, 0, { gap: 0.2, n: 4 }],
    [71, front, tip, { lean: -0.2, n: 5 }],
    [102, y, tip, { n: 5 }],
    [140, y - 0.004, tip, { n: 6 }],
  ]);
const ROUND: Partial<Lump> = {
  w: 0.241,
  front: 0.205,
  back: 0.23,
  top: 0.226,
  low: -0.215,
  midF: -0.05,
  midB: -0.05,
  down: 3.4,
};

// ボブ: あごの 長さで 内まき。前髪は 横へ 流す
const plainBob = hair({
  base: ROUND,
  crown: [14, 0.196],
  locks: curtainOf(-0.156),
  rows: 7,
  hang: 0.03,
  hem: { from: -0.02, to: -0.17, out: -0.012 },
  clumps: [
    ...cheek(-76, -0.134, -40),
    ...cheek(76, -0.134, 44),
    ...lay(
      { t: 0.036, curl: 7, bend: -8 },
      [-43, 0.03, 0.046],
      [-20, 0.052, 0.05, { mesh: true }],
      [6, 0.06, 0.05, { mesh: true }],
      [32, 0.046, 0.048],
    ),
  ],
  top: 0.02,
  edge: 0.02,
});
const bob = plainBob;

// ふわふわ: 首までの 大きい 波。毛先が 外へ ふわっと 広がる
const wavy = hair({
  base: { ...ROUND, w: 0.243, low: -0.3, midF: -0.07, midB: -0.07 },
  crown: [10, 0.196],
  locks: curtainOf(-0.2, 0.034),
  hang: 0.032,
  wave: 1.5,
  hem: { from: -0.1, to: -0.24, out: 0.03 },
  clumps: lay(
    { t: 0.038 },
    [-60, -0.02, 0.05, { curl: -12, bend: 10 }],
    [-34, 0.04, 0.056, { curl: 14 }],
    [-4, 0.054, 0.056, { curl: -13, mesh: true }],
    [28, 0.044, 0.056, { curl: 14, mesh: true }],
    [59, -0.02, 0.05, { curl: 12, bend: -10 }],
  ),
  top: 0.021,
  edge: 0.022,
});

// ウルフ: 上は 丸く かさなり、えりあしだけ 細く 長く 首に そう
const wolf = hair({
  crown: [8, 0.194],
  base: { w: 0.232, back: 0.212, top: 0.225 },
  locks: NAPE,
  rows: 5,
  clumps: [
    ...lay(
      { t: 0.038, sharp: 1.25, curl: 8 },
      [-60, -0.03, 0.044],
      [-37, 0.034, 0.048],
      [-12, 0.052, 0.048, { mesh: true }],
      [13, 0.046, 0.048, { mesh: true }],
      [38, 0.034, 0.046],
      [60, -0.03, 0.044],
    ),
    ...both(
      lay(
        { sharp: 1.2, t: 0.04, rows: 6 },
        [94, -0.014, 0.054, { out: 0.02 }],
        [130, -0.06, 0.064, { out: 0.012 }],
        [
          128,
          -0.175,
          0.046,
          { under: true, from: [130, 0.0], out: 0.028, curl: -12, root: 0.7, rows: 5 },
        ],
        [
          157,
          -0.196,
          0.054,
          { under: true, from: [157, -0.01], out: 0.022, curl: -6, root: 0.7, rows: 5 },
        ],
      ),
    ),
    [180, -0.075, 0.066, { t: 0.042, sharp: 1.2, rows: 6 }],
  ],
  top: 0.02,
  edge: 0.016,
});

// ながい ウルフ: まん中で 分けた 前髪・上は 丸く、えりあしは かたまで 長く 外へ はねる
const shaggy = hair({
  crown: [0, 0.198],
  base: { w: 0.236, back: 0.216, top: 0.226 },
  locks: NAPE,
  rows: 5,
  clumps: [
    ...both(
      lay(
        { sharp: 1.2, t: 0.04 },
        [32, 0.026, 0.046, { from: [3, 0.18], curl: 12, mesh: true, rows: 6 }],
        [56, -0.024, 0.048, { from: [6, 0.2], curl: 8, rows: 6 }],
        [78, -0.075, 0.05, { curl: 8, out: 0.024, rows: 4 }],
        [112, -0.08, 0.064, { out: 0.03, rows: 5 }],
        [150, -0.09, 0.068, { out: 0.024, rows: 4 }],
        [
          100,
          -0.2,
          0.06,
          { under: true, from: [112, -0.02], out: 0.055, curl: -8, root: 0.8, rows: 5 },
        ],
        [
          134,
          -0.245,
          0.074,
          { under: true, from: [138, -0.03], out: 0.05, curl: -8, root: 0.8, rows: 5 },
        ],
      ),
    ),
    [
      180,
      -0.26,
      0.08,
      { under: true, from: [180, -0.03], out: 0.04, root: 0.8, rows: 5, sharp: 1.1 },
    ],
  ],
  top: 0.02,
  edge: 0.016,
});

// 耳かけ: 片方の 髪を 耳に かけて、もう 片方は ほおに そわせる
const tucked = hair({
  base: { ...ROUND, w: 0.238 },
  crown: [-26, 0.194],
  locks: [
    [0, 0.128, 0, { n: 4 }],
    [36, 0.112, 0, { n: 3 }],
    [58, 0.05, 0, { n: 3 }],
    [80, 0.012, 0, { n: 4, gap: 0.4 }],
    [100, -0.02, 0, { n: 4, gap: 0.3 }],
    [112, -0.15, 0.014, { n: 6 }],
    [148, -0.156, 0.014, { n: 6 }],
    [186, -0.156, 0.014, { n: 6 }],
    [224, -0.156, 0.014, { n: 6 }],
    [260, -0.154, 0.014, { n: 5, lean: 0.2 }],
    [293, -0.15, 0, { gap: 0.2, n: 4 }],
    [302, 0.02, 0, { n: 3 }],
    [324, 0.112, 0, { n: 4 }],
  ],
  rows: 7,
  hang: 0.03,
  hem: { from: -0.02, to: -0.17, out: -0.01 },
  clumps: [
    // 分け目から 耳の 上を 通って 後ろへ
    ...lay(
      { t: 0.036, rows: 8, fall: 0.4 },
      [112, -0.05, 0.036, { from: [-18, 0.148], sag: -0.02, sharp: 1.2, mesh: true }],
      [116, -0.02, 0.042, { from: [-22, 0.178], sag: -0.02, sharp: 1.2 }],
    ),
    // ほおに そう 髪
    [-60, -0.136, 0.05, { from: [-24, 0.17], rows: 8, curl: 6, t: 0.04 }],
    [-44, 0.0, 0.046, { from: [-20, 0.16], curl: -10, t: 0.038 }],
  ],
  top: 0.02,
  edge: 0.02,
});

// ロブ: かたに つく 長さ。前が 長く 後ろが 短い、まっすぐな 線
const lob = hair({
  base: { ...ROUND, w: 0.238, front: 0.208, back: 0.222, low: -0.4, midF: -0.08, midB: -0.05 },
  crown: [20, 0.198],
  locks: [
    [0, 0.124, 0, { n: 4 }],
    [36, 0.108, 0, { n: 3 }],
    [60, 0.0, 0, { gap: 0.2, n: 4 }],
    [74, -0.262, 0.012, { n: 6 }],
    [100, -0.215, 0.006, { n: 5 }],
    [140, -0.17, 0.006, { n: 6 }],
    [180, -0.16, 0.006, { n: 6 }],
    [220, -0.17, 0.006, { n: 5 }],
    [260, -0.215, 0.012, { n: 6 }],
    [286, -0.262, 0, { gap: 0.2, n: 4 }],
    [300, 0.0, 0, { n: 3 }],
    [324, 0.108, 0, { n: 4 }],
  ],
  rows: 8,
  hang: 0.028,
  clumps: [
    ...cheek(-80, -0.235, 0, { rows: 9 }),
    [-50, 0.012, 0.044, { from: [18, 0.186], sag: 0.05, t: 0.042, curl: -6, mesh: true }],
    ...cheek(80, -0.235, 38, { rows: 9 }),
  ],
  top: 0.02,
  edge: 0.018,
});

/** 髪に とめる 細い ピン（角度・高さ・かたむき）。 */
const pin = (a: number, y: number, turn: number, color: string) => {
  const box: P2[] = [
    [-0.03, -0.007],
    [0.03, -0.007],
    [0.035, 0],
    [0.03, 0.007],
    [-0.03, 0.007],
    [-0.035, 0],
  ];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = atHeight(SKULL, (a * Math.PI) / 180, y);
  const D = at.clone().normalize();
  const S = new Vector3(0, 1, 0).cross(D).normalize();
  const U = D.clone().cross(S);
  return sheet(
    box,
    (px, py) =>
      onLump(
        SKULL,
        at
          .clone()
          .addScaledVector(S, px * c - py * s)
          .addScaledVector(U, px * s + py * c),
        0.05,
      ),
    { color, thick: 0.012 },
  );
};

// ヘアピン: 前髪を 横へ とめて、おでこを 出す。毛先は 外はね
const clipbob = hair({
  base: { ...ROUND, w: 0.236, back: 0.22 },
  crown: [-22, 0.196],
  locks: curtainOf(-0.13, 0.026),
  rows: 8,
  hang: 0.03,
  hem: { from: -0.06, to: -0.15, out: 0.042 },
  clumps: [
    ...lay(
      { t: 0.036, fall: 0.2 },
      [57, 0.012, 0.044, { from: [-16, 0.156], sag: 0.01, mesh: true }],
      [66, 0.03, 0.046, { from: [-18, 0.18] }],
      [-46, 0.03, 0.046, { from: [-20, 0.17] }],
    ),
    ...cheek(-74, -0.1, -40, { rows: 6 }),
    ...cheek(78, -0.1, 54, { rows: 6 }).slice(0, 2),
  ],
  hat: "bob",
  more: () => [pin(40, 0.086, -0.75, "#ffd257"), pin(46, 0.058, -0.75, "#ff8f7d")],
  top: 0.02,
  edge: 0.02,
});

// カーテンバング: まん中で 分けた 前髪が、ほおの 横で 外へ 丸く 流れる
const curtain = hair({
  base: { ...ROUND, w: 0.234, back: 0.22 },
  crown: [0, 0.2],
  locks: twin([
    [0, 0.122, 0, { n: 4 }],
    [32, 0.092, 0, { n: 4, gap: 0.2 }],
    [52, 0.0, 0, { gap: 0, n: 4 }],
    [64, -0.1, 0.02, { lean: -0.2, n: 5, gap: 0.4 }],
    [102, -0.12, 0.02, { n: 5 }],
    [140, -0.124, 0.02, { n: 6 }],
  ]),
  rows: 7,
  hang: 0.028,
  hem: { from: -0.02, to: -0.14, out: -0.012 },
  clumps: both(
    lay(
      { t: 0.042 },
      [53, -0.066, 0.046, { from: [3, 0.168], out: 0.03, curl: 14, bend: -4, rows: 8, mesh: true }],
      [62, -0.03, 0.052, { from: [5, 0.186], out: 0.022, curl: 11, t: 0.038 }],
      [76, -0.02, 0.05, { from: [8, 0.204], out: 0.02, curl: 8 }],
      [88, -0.11, 0.05, { out: 0.03, curl: 8 }],
    ),
  ),
  top: 0.02,
  edge: 0.018,
});

// みじかい ボブ: あごより 上で まっすぐ 切りそろえ、前髪は まゆより ずっと 上
const microbob = hair({
  base: { ...ROUND, w: 0.244, front: 0.208, back: 0.226, midF: -0.07, midB: -0.07, down: 4 },
  crown: [0, 0.2],
  locks: twin([
    [0, 0.072, 0.004, { n: 6, gap: 0.6, sq: 1 }],
    [25, 0.071, 0.004, { n: 6, gap: 0.6, sq: 1 }],
    [50, 0.066, 0, { n: 4, gap: 0.8 }],
    [62, -0.096, 0.004, { n: 6, gap: 0.7, sq: 1 }],
    [100, -0.1, 0.004, { n: 6, gap: 0.7, sq: 1 }],
    [142, -0.1, 0.004, { n: 6, gap: 0.7, sq: 1 }],
  ]),
  hang: 0.034,
  top: 0.02,
  edge: 0.026,
});

// 分け目の ボブ: 少し 横で 分けて おでこを 出し、両がわの 髪が ほおを 丸く つつんで、毛先は 内まき（山本社長）
/** 見本の 山本社長: 少し 横で 分けて おでこを 三角に 出し、両がわが 顔の ふちに かかって、あごの 下で 内へ まく。 */
const bossbob = hair({
  own: true,
  base: { ...ROUND, w: 0.224, front: 0.21, back: 0.222, low: -0.345, midF: -0.06, midB: -0.06 },
  crown: [16, 0.2],
  locks: [
    [-28, 0.104, 0, { n: 4 }],
    [0, 0.142, 0, { n: 4 }],
    [16, 0.156, 0, { n: 3 }],
    [32, 0.128, 0, { n: 3 }],
    [46, 0.05, 0, { gap: 0, n: 3 }],
    [48, -0.05, 0, { gap: 0, n: 3 }],
    [53, -0.15, 0, { gap: 0, n: 3 }],
    [57, -0.236, 0.004, { lean: -0.2, n: 7, gap: 0.3 }],
    [96, -0.25, 0.008, { n: 7, gap: 0.4 }],
    [140, -0.246, 0.008, { n: 6, gap: 0.4 }],
    [180, -0.244, 0.008, { n: 6, gap: 0.4 }],
    [220, -0.246, 0.008, { n: 6, gap: 0.4 }],
    [264, -0.25, 0.008, { n: 8, lean: 0.2, gap: 0.4 }],
    [303, -0.236, 0, { gap: 0, n: 3 }],
    [307, -0.15, 0, { gap: 0, n: 3 }],
    [312, -0.05, 0, { gap: 0, n: 3 }],
    [316, 0.04, 0, { gap: 0.4, n: 4 }],
  ],
  rows: 9,
  hang: 0.03,
  hem: { from: -0.11, to: -0.255, out: -0.034 },
  clumps: lay(
    { t: 0.037, rows: 12, sharp: 0.95 },
    // ほおに かかり、あごの 横で 内へ まく 束（左右）
    [-71, -0.246, 0.048, { from: [12, 0.2], curl: 17, bend: -10, fat: 0.66 }],
    [-55, -0.02, 0.03, { from: [15, 0.19], sag: 0.014, bend: -8, curl: -4, mesh: true }],
    [75, -0.246, 0.048, { from: [21, 0.2], curl: -17, bend: 8, fat: 0.66 }],
    // 上から 毛先まで つづく 流れ
    [-88, -0.236, 0.05, { from: [6, 0.21], curl: 14, bend: -8, fat: 0.6, t: 0.034 }],
    [-112, -0.24, 0.052, { from: [-4, 0.216], curl: 10, fat: 0.6, t: 0.033 }],
    [94, -0.236, 0.05, { from: [27, 0.21], curl: -14, bend: 6, fat: 0.6, t: 0.034 }],
    [120, -0.24, 0.052, { from: [38, 0.216], curl: -10, fat: 0.6, t: 0.033 }],
    [150, -0.236, 0.056, { from: [80, 0.222], fat: 0.6, t: 0.032 }],
    [-144, -0.236, 0.056, { from: [-50, 0.222], fat: 0.6, t: 0.032 }],
  ),
  top: 0.022,
  edge: 0.02,
});
const plainSidebob = hair({
  base: { ...ROUND, w: 0.243, front: 0.208, back: 0.228, low: -0.27, midF: -0.07, midB: -0.07 },
  crown: [17, 0.198],
  locks: [
    [0, 0.126, 0, { n: 3 }],
    [18, 0.138, 0, { n: 3 }],
    [42, 0.102, 0, { n: 3 }],
    [57, 0.02, 0, { gap: 0, n: 4 }],
    [66, -0.17, 0.012, { lean: -0.2, n: 6, gap: 0.4 }],
    [100, -0.2, 0.012, { n: 6 }],
    [140, -0.198, 0.012, { n: 6 }],
    [180, -0.198, 0.012, { n: 6 }],
    [220, -0.2, 0.012, { n: 6 }],
    [260, -0.2, 0.012, { n: 6, lean: 0.2, gap: 0.4 }],
    [294, -0.17, 0, { gap: 0, n: 4 }],
    [304, 0.02, 0, { n: 3 }],
    [322, 0.094, 0, { n: 4 }],
  ],
  rows: 8,
  hang: 0.032,
  hem: { from: -0.08, to: -0.21, out: -0.02 },
  clumps: lay(
    { t: 0.042, rows: 9, sharp: 0.9 },
    // 見る人の 左: 広い ほうの 前髪が、おでこを ななめに 通って ほおへ
    [-76, -0.18, 0.056, { from: [11, 0.194], curl: 16, bend: -10, out: 0.01 }],
    [-62, 0.0, 0.042, { from: [16, 0.182], sag: 0.02, bend: -4, curl: 8, mesh: true }],
    // 見る人の 右
    [80, -0.18, 0.056, { from: [22, 0.194], curl: -16, bend: 8, out: 0.01 }],
    [67, -0.02, 0.036, { from: [20, 0.178], bend: 6, curl: -8 }],
  ),
  top: 0.021,
  edge: 0.022,
});

const sidebob = FUWA ? bossbob : plainSidebob;

// パーマ: 上は ふんわり 高く、かたへ 落ちる ゆるい S の 波。毛先だけ 1回 まく
const perm = hair({
  crown: [8, 0.2],
  base: { ...ROUND, w: 0.236, back: 0.222, top: 0.234, low: -0.3, midF: -0.06, midB: -0.06 },
  locks: curtainOf(-0.17, 0.02),
  rows: 6,
  hang: 0.03,
  relief: 0.012,
  clumps: [
    ...lay(
      { t: 0.05, sharp: 0.85, wig: [6, 1.1] },
      [-46, 0.036, 0.05, { curl: -14 }],
      [-18, 0.056, 0.054, { curl: 10, mesh: true }],
      [14, 0.054, 0.054, { curl: -10, mesh: true }],
      [44, 0.036, 0.05, { curl: 14 }],
    ),
    // ゆるい S の 波の 束（毛先は 1回 外へ まく）
    ...both(
      lay(
        { t: 0.052, sharp: 0.8, wig: [7, 1.25], fat: 0.7, rows: 7 },
        [66, -0.13, 0.04, { from: [40, 0.18], curl: 12 }],
        [91, -0.176, 0.046, { from: [66, 0.17], curl: 14, wig: [-7, 1.25] }],
        [118, -0.186, 0.048, { from: [100, 0.16], curl: 14 }],
        [147, -0.19, 0.05, { from: [138, 0.16], curl: 12, wig: [-7, 1.25] }],
      ),
    ),
    [180, -0.194, 0.05, { from: [180, 0.15], t: 0.052, sharp: 0.8, wig: [6, 1.25], rows: 7 }],
  ],
  top: 0.026,
  edge: 0.02,
});

// くるくる: 大・中・小の うずが、向きを かえて かさなる
const curly = hair({
  crown: [0, 0.198],
  base: { w: 0.232, back: 0.21, top: 0.224 },
  locks: around("round"),
  rows: 4,
  curls: [
    // てっぺん 3つ
    [-60, 0.196, 0.058, 0.046, { turns: 1.2, at: 20 }],
    [62, 0.194, 0.056, 0.046, { turns: -1.2, at: 130 }],
    [178, 0.198, 0.06, 0.044, { turns: 1.2, at: 250 }],
    // 前髪（大 小 中 小 大）
    [-50, 0.092, 0.05, 0.05, { turns: -1.2, at: 40 }],
    [-25, 0.118, 0.043, 0.054, { turns: 1.1, at: 200 }],
    [0, 0.1, 0.052, 0.056, { turns: 1.25, at: 90 }],
    [24, 0.12, 0.04, 0.052, { turns: -1.1, at: 320 }],
    [47, 0.094, 0.052, 0.05, { turns: 1.2, at: 150 }],
    [8, 0.165, 0.052, 0.05, { turns: -1.15, at: 0 }],
    // 横と 後ろ
    ...(
      [
        [74, 0.128, 0.056],
        [86, 0.05, 0.052],
        [112, 0.088, 0.062],
        [122, 0.004, 0.056],
        [150, 0.112, 0.06],
        [152, 0.024, 0.06],
      ] as [number, number, number][]
    ).flatMap(([a, y, r], i): Curl[] => [
      [a, y, r, 0.05, { turns: i % 2 ? 1.2 : -1.2, at: i * 77 }],
      [-a - 3, y + 0.004, r * 0.94, 0.05, { turns: i % 2 ? -1.2 : 1.2, at: i * 77 + 50 }],
    ]),
    [180, -0.058, 0.056, 0.046, { turns: 1.1 }],
    [181, 0.078, 0.066, 0.05, { turns: 1.2, at: 120 }],
  ],
  top: 0.018,
  edge: 0.016,
});

// アフロ: 大きい まん丸に、小さい 丸の でこぼこ
const afro = hair({
  crown: [0, 0.3],
  base: {
    w: 0.3,
    front: 0.262,
    back: 0.276,
    top: 0.318,
    low: -0.21,
    midF: 0.08,
    midB: 0.05,
    plan: 2.1,
    up: 2.1,
    down: 2.1,
  },
  // はしも 小さい こぶの ならび（まっすぐな 線と 角を 作らない）
  locks: [
    [-46, 0.076, 0.012, { n: 5, sq: 0 }],
    [-24, 0.092, 0.012, { n: 5, sq: 0 }],
    [0, 0.096, 0.012, { n: 5, sq: 0 }],
    [24, 0.092, 0.012, { n: 5, sq: 0 }],
    [46, 0.07, 0.012, { n: 4, sq: 0 }],
    [62, 0.03, 0.012, { n: 4, sq: 0 }],
    [78, -0.02, 0.012, { n: 4, sq: 0 }],
    [106, -0.09, 0, { n: 6 }],
    [142, -0.125, 0, { n: 6 }],
    [180, -0.13, 0, { n: 6 }],
    [218, -0.125, 0, { n: 6 }],
    [254, -0.09, 0, { n: 6 }],
    [282, -0.02, 0.012, { n: 4, sq: 0 }],
    [298, 0.03, 0.012, { n: 4, sq: 0 }],
  ],
  rows: 9,
  hang: 0.05,
  tuck: 0.62,
  relief: 0,
  bumps: [86, 0.038],
  hat: "curly",
  top: 0.0,
  edge: 0.0,
});

/** モヒカンの 山 1つ: 頭の まん中の 線の 上（al = 真上からの 角度。− が 前）から 立ち、先は 後ろへ 流れて 細く 丸い。 */
const plume = (al: number, h: number, side: number, tip: HairTip, mesh: boolean) => {
  const dir = (a: number) => new Vector3(0, Math.cos(a * RAD), -Math.sin(a * RAD));
  const line = spline(
    (
      [
        [0, -0.03],
        [5, h * 0.4],
        [16, h * 0.88],
        [33, h],
      ] satisfies P2[]
    ).map(([back, lift]): P3 => {
      const p = onLump(SKULL, dir(al + back!), lift);
      p.x = side * 0.016 * (Math.max(0, lift!) / h) ** 2;
      return p.toArray();
    }),
  );
  return tube(
    line,
    (t) => {
      const k = Math.max(0.02, 1 - t ** 2.2) ** 0.66 * lerp(0.78, 1, smoothstep(t, 0, 0.42));
      return [0.058 * k * lerp(0.7, 1, h / 0.09), 0.068 * k * lerp(0.7, 1, h / 0.09)];
    },
    0,
    { far: 5, normal: 8, close: 10 }[detailNow()],
    () => new Vector3(1, 0, 0),
    {
      exact: true,
      vs: tall([0, 0.14, 0.3, 0.48, 0.66, 0.82, 0.94, 1]),
      color: (_, u, t) => {
        const deep =
          0.6 * (1 - smoothstep(t, 0.1, 0.55)) + 0.4 * Math.abs(Math.cos(u * 2 * Math.PI)) ** 4;
        const two = tip === "tips" ? smoothstep(t, 0.4, 0.85) : mesh ? smoothstep(t, 0.1, 0.4) : 0;
        return inLock(
          hairPaint(BASE_SHADE * (1.06 - 0.36 * deep), Math.max(0, 1 - 1.2 * deep), two),
          Math.round(al / 9),
        );
      },
    },
  );
};
// ソフトモヒカン: 横は みじかい かり上げ。ひたいから えり足まで、細い たてがみが 1列に ならぶ
const mohawk = hair({
  crown: [0, 0.2],
  locks: SHORN,
  relief: 0,
  shaved: true,
  fade: 1.4,
  hat: "buzz",
  extra: (tip) =>
    (
      [
        [-45, 0.058],
        [-26, 0.082],
        [-5, 0.09],
        [18, 0.082],
        [42, 0.07],
        [66, 0.056],
        [88, 0.04],
      ] satisfies P2[]
    ).map(([al, h], i) => plume(al!, h!, i % 2 ? 1 : -1, tip, tip === "mesh" && i % 2 === 1)),
  top: 0.008,
  edge: 0.0055,
});

/** 髪で 作った ねこの 耳（自分の 左 = 1）: おだんごの 上を つまんだ 丸い 三角。根もとに 髪が まきつく。 */
const catEar = (side: 1 | -1, tip: HairTip) => {
  const at = new Vector3(side * 0.118, 0.196, 0.0);
  const axis = new Vector3(side * 0.4, 1, 0.02).normalize();
  const X = new Vector3(0, 0, 1).cross(axis).normalize().negate();
  const Z = X.clone().cross(axis).normalize();
  if (Z.z < 0) Z.negate();
  // u は まん中の 軸を 右ねじに 回る（面の 表が 外を 向く）
  const turned = X.clone().cross(Z).dot(axis) > 0;
  const wrap = (v: number, a: number) => {
    // 根もとに まきつく 髪 2すじ（ななめ）
    const x = (v - 0.03 * Math.sin(a + 0.8)) / 0.17;
    return v < 0.36 ? Math.abs(Math.sin(Math.PI * x)) ** 0.6 : 1;
  };
  return grid(
    (u, v) => {
      const a = u * Math.PI * 2;
      // 下は 丸く ふくらみ、先は つまんで 丸い
      const r = (1 - v ** 1.9) ** 0.62 * (0.86 + 0.2 * Math.sin(Math.PI * Math.min(1, v * 1.5)));
      const k = r * (0.9 + 0.1 * wrap(v, a));
      return at
        .clone()
        .addScaledVector(axis, v * 0.118 - 0.018)
        .addScaledVector(X, Math.cos(a) * 0.066 * k)
        .addScaledVector(Z, Math.sin(a) * 0.044 * k);
    },
    14,
    9,
    {
      loop: true,
      flip: turned,
      vs: [0, 0.09, 0.17, 0.26, 0.34, 0.5, 0.68, 0.83, 0.94, 1],
      color: (_, u, v) => {
        const a = u * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        // 前の まん中 = 耳の 内がわ（少し 明るい）
        const inside =
          s > 0 ? (1 - Math.abs(c) ** 1.6) * smoothstep(v, 0.36, 0.55) * (1 - v ** 4) : 0;
        const two = tip === "tips" ? smoothstep(v, 0.4, 0.8) : tip === "inner" ? inside : 0;
        return inLock(
          hairPaint(
            BASE_SHADE * (1.05 - 0.34 * (1 - wrap(v, a)) + 0.26 * inside),
            0.7 * wrap(v, a) * (1 - inside),
            two,
          ),
          side + 3,
        );
      },
    },
  );
};
// ねこみみ ヘア: 髪で 作った 丸い 三角の 耳 2つと、丸い ボブ
const catbuns = hair({
  base: { ...ROUND, w: 0.24 },
  crown: [0, 0.2],
  locks: twin([
    [0, 0.05, 0.012, { n: 4 }],
    [17, 0.05, 0.012, { n: 4 }],
    [35, 0.046, 0.012, { n: 4 }],
    [52, 0.03, 0, { n: 3 }],
    [63, -0.136, 0.012, { n: 5 }],
    [98, -0.146, 0.012, { n: 5 }],
    [140, -0.148, 0.012, { n: 5 }],
  ]),
  rows: 9,
  hang: 0.032,
  hem: { from: -0.02, to: -0.16, out: -0.016 },
  hat: "bob",
  extra: (tip) => [catEar(1, tip), catEar(-1, tip)],
  top: 0.02,
  edge: 0.024,
});

export const MEDIUM: Partial<Record<HairStyle, HairDef>> = {
  bob,
  wavy,
  wolf,
  tucked,
  lob,
  perm,
  clipbob,
  curtain,
  microbob,
  sidebob,
  shaggy,
  curly,
  afro,
  mohawk,
  catbuns,
};

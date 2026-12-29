import * as THREE from "three";
import { artPart } from "@/factory/art-parts";
import type { TreeAt } from "@/factory/foliage";
import { block, box, cyl, paint } from "@/factory/kit";
import { leafShade } from "@/factory/leaf-shade";
import { pavement, shopRow, type ShopAt } from "@/factory/shop-street";
import { lawnPaint, pool, random, type PaintFloor, type Parts } from "@/stages/travel-art/drawing";
import { shade as shadeOf } from "@/stages/travel-art/garden";

/**
 * 地震の そなえの 場面（BosaiScene）の 動かない 物: 会社の ビル・歩道と 道・公園・向かいの 小学校と ビル・道の おくの 店。
 * 1つの 形に まとめる。看板・押せる 物・歩ける 範囲は BosaiScene に ある。
 */

/** ビルの 正面の かべ。 */
export const FRONT_Z = -3;
/** 歩道の 手前の はし（ここから 道路）。 */
export const CURB_Z = 2.6;
/** 公園（ビルの 右）。 */
export const PARK = { x0: 3.4, x1: 11.2, z0: -7.2, z1: 0.9 };
/** 公園の 入口（歩道の 側）。 */
export const GATE_X = 6.4;
/** ビルの 入口。 */
export const DOOR_X = -3.2;

/** 向かいの 歩道の はし・小学校と ビルの かべ・おくの 店の かべ（x）・おくの 道（x の 始めと 終わり）。 */
const FAR_CURB = 8.8;
const ACROSS_Z = CURB_Z + 10.5;
const SHOPS_X = 21.4;
const SIDE_ROAD = [13.6, 18.2] as const;

export const PARK_EXTENT: [number, number, number, number] = [PARK.x0, PARK.z0, PARK.x1, PARK.z1];
export const SIDEWALK: [number, number, number, number] = [-8.6, FRONT_Z + 0.01, 13.4, CURB_Z];

/** 歩道（商店街と 同じ 石だたみと 点字ブロック）。公園の 所は あける。 */
export const sidewalkPaint: PaintFloor = (ctx) => {
  pavement({ front: FRONT_Z, x: 13.5, d: CURB_Z - FRONT_Z })(ctx);
  for (const x of [2.6, 10.6]) shadeOf(ctx, x, 1.6, 1.8, true);
  // 画面の 外の 街路樹の 木もれ日
  leafShade(ctx, -2.0, 1.2, 1.7, 3);
  leafShade(ctx, 1.2, 1.5, 1.6, 8);
  ctx.clearRect(PARK.x0, FRONT_Z - 1, PARK.x1 - PARK.x0, PARK.z1 - FRONT_Z + 1);
};

/** 公園の 砂の 地面（まん中が 明るい・小石・ほうきの あと）。 */
export const sandPaint: PaintFloor = (ctx) => {
  const [x0, z0, x1, z1] = PARK_EXTENT;
  const rnd = random(117);
  ctx.fillStyle = "#ecd9b4";
  ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
  for (let i = 0; i < 26; i += 1)
    pool(
      ctx,
      x0 + rnd() * (x1 - x0),
      z0 + rnd() * (z1 - z0),
      0.6 + rnd() * 1.3,
      0.4 + rnd() * 0.8,
      i % 2 ? "#fbeecf70" : "#d9c09438",
    );
  for (let i = 0; i < 700; i += 1) {
    const r = 0.012 + rnd() * rnd() * 0.03;
    ctx.fillStyle = ["#fff6e2", "#d3bb91", "#f5e6c6"][i % 3]!;
    ctx.beginPath();
    ctx.ellipse(x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0), r, r * 0.8, 0, 0, 7);
    ctx.fill();
  }
  // 木の 下の 木もれ日
  for (const t of TREES.slice(0, 5)) shadeOf(ctx, t.p[0], t.p[2], 1.5, true);
};

/** 芝の 島（ふちは 草で くずれた 形）。おくの はしと、左右の 木の 下。 */
const LAWNS: [number, number, number, number][] = [
  [9.7, -3.1, 1.75, 2.0],
  [10.9, -0.7, 0.9, 1.1],
  [3.9, -3.2, 1.35, 1.7],
  [5.4, -6.9, 2.4, 0.95],
  [9.2, -7.0, 2.3, 0.9],
];
export const parkLawn: PaintFloor = (ctx) => {
  lawnPaint(ctx, PARK_EXTENT, 41, 90);
  const rnd = random(52);
  ctx.globalCompositeOperation = "destination-in";
  ctx.beginPath();
  for (const [x, z, w, d] of LAWNS) {
    ctx.moveTo(x + w, z);
    for (let k = 1; k <= 90; k += 1) {
      const a = (k / 90) * Math.PI * 2;
      const m = 1 + 0.07 * Math.sin(a * 3 + x) + 0.05 * Math.sin(a * 7 + z) + (rnd() - 0.5) * 0.06;
      ctx.lineTo(x + Math.cos(a) * w * m, z + Math.sin(a) * d * m);
    }
    ctx.closePath();
  }
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
};

/** 公園の 木（はじめの 5本）・植えこみ・道の 向こうの 並木。 */
export const TREES: TreeAt[] = [
  { kind: "sakura", p: [PARK.x0 - 0.2, 0, PARK.z0 - 1.0], s: 1.05, far: true },
  { kind: "round", p: [PARK.x1 - 0.8, 0, PARK.z0 + 0.9], s: 0.95, r: 1, far: true },
  { kind: "sakura", p: [PARK.x1 - 0.7, 0, -2.2], s: 0.85, r: 2 },
  // 防災倉庫の 札に 葉が かからない ように 小さめ
  { kind: "round", p: [PARK.x0 + 0.25, 0, -2.4], s: 0.66, r: 3 },
  { kind: "maple", p: [(PARK.x0 + PARK.x1) / 2 + 1, 0, PARK.z0 + 0.6], s: 0.9, r: 4, far: true },
  { kind: "shrub", p: [PARK.x0 + 1.0, 0, PARK.z1], size: [1.9, 0.62, 0.5], r: 0, bloom: "#ffb8cc" },
  { kind: "shrub", p: [PARK.x1 - 1.1, 0, PARK.z1], size: [2.0, 0.66, 0.5], r: 0, bloom: "#fff3c4" },
  // 公園の うしろの いけがき
  { kind: "shrub", p: [7.3, 0, PARK.z0 - 0.7], size: [8.4, 1.1, 0.9], r: 0, far: true },
  // 並木（道の 向こう・おくの 道）
  { kind: "ginkgo", p: [3.4, 0, FAR_CURB + 0.9], s: 0.48, far: true, r: 2 },
  { kind: "sakura", p: [19.3, 0, -6.2], s: 0.8, far: true, r: 1 },
];
/** 画質「軽い」では、並木を 半分に する。 */
export const TREES_FULL: TreeAt[] = [
  ...TREES,
  { kind: "ginkgo", p: [-3, 0, FAR_CURB + 0.9], s: 0.5, far: true },
  { kind: "ginkgo", p: [9.8, 0, FAR_CURB + 0.9], s: 0.52, far: true, r: 3 },
  { kind: "sakura", p: [19.3, 0, 0.2], s: 0.72, far: true, r: 4 },
];

/** 道の おくと、向かいの 角の 店。 */
const SHOPS: ShopAt[] = [
  { kind: "machiya", at: [SHOPS_X, -14.8], yaw: -Math.PI / 2 },
  {
    kind: "cafe",
    at: [SHOPS_X, -9.0],
    yaw: -Math.PI / 2,
    wall: "#cfe3d6",
    cloth: "#4f9a86",
    surf: "siding",
  },
  { kind: "florist", at: [SHOPS_X, -3.2], yaw: -Math.PI / 2 },
  { kind: "cafe", at: [SHOPS_X, 2.6], yaw: -Math.PI / 2, wall: "#e7a981", surf: "brick" },
  { kind: "machiya", at: [SHOPS_X, 8.4], yaw: -Math.PI / 2 },
  { kind: "florist", at: [15, ACROSS_Z - 1.4], yaw: Math.PI, wall: "#fbe3c2", surf: "stucco" },
];

/** 窓（白い わく・上が 明るい ガラス・まん中の さん）。d は 正面の 向き（+1 で +z）。 */
function sash(x: number, y: number, z: number, w: number, h: number, d: 1 | -1): Parts {
  const pane = (ph: number, py: number, c: string, pw = w, out = 0.045) =>
    paint(new THREE.PlaneGeometry(pw, ph), c)
      .rotateY(d > 0 ? 0 : Math.PI)
      .translate(x, py, z + d * out);
  return [
    box(w + 0.16, h + 0.16, 0.06, "#fffaf0", { pos: [x, y, z + d * 0.01], round: 0 }),
    pane(h * 0.6, y - h * 0.2, "#9fcfe4"),
    pane(h * 0.4, y + h * 0.3, "#c9e8f1"),
    pane(h, y, "#fffaf0", 0.07, 0.06),
    box(w + 0.26, 0.07, 0.14, "#d9ccb6", { pos: [x, y - h / 2 - 0.1, z + d * 0.05], round: 0 }),
  ];
}

/** 会社の ビルの 1階の 店の 窓（木の わく・石の 足もと・上の 白い 板）。art は 中の 絵（0 カフェ・1 花屋）。 */
function frontage(x: number, w: number, art: number): Parts {
  const z = FRONT_Z + 0.06;
  const n = Math.round(w / 1.3);
  const p: Parts = [
    box(w, 1.5, 0.06, "#8a6247", { pos: [x, 1.7, z] }),
    artPart("shop-window", { at: [x, 1.69, z + 0.04], size: [w - 0.1, 1.42], cell: art }),
    box(w, 0.74, 0.14, "#d9b58a", { pos: [x, 0.59, z + 0.03], surf: "wood" }),
    box(w, 0.24, 0.2, "#cfc4b0", { pos: [x, 0.12, z + 0.05], surf: "stone" }),
    box(w + 0.04, 0.08, 0.26, "#c99660", { pos: [x, 0.97, z + 0.08] }),
    box(w, 0.36, 0.12, "#fdf3e0", { pos: [x, 2.6, z + 0.03], surf: "stucco" }),
    box(w, 0.07, 0.16, "#c99660", { pos: [x, 2.41, z + 0.05] }),
  ];
  for (let i = 0; i <= n; i += 1)
    p.push(box(0.07, 1.5, 0.12, "#c99660", { pos: [x - w / 2 + (w * i) / n, 1.7, z + 0.05] }));
  p.push(box(w, 0.05, 0.06, "#c99660", { pos: [x, 2.02, z + 0.07] }));
  return p;
}

/** 会社の ビル（白い 正面に 窓の 列。7階の 上まで）と、1階の ひさし。 */
/** 会社の 入口: ガラスの 戸の おくに、受付と 植木の ある ロビー（うすい 板を 重ねた 絵）。 */
function entrance(): Parts {
  const p: Parts = [];
  const flat = (w: number, h: number, x: number, y: number, layer: number, c: string) =>
    p.push(
      paint(new THREE.PlaneGeometry(w, h), c).translate(DOOR_X + x, y, FRONT_Z + 0.004 * layer),
    );
  const round = (rx: number, ry: number, x: number, y: number, l: number, c: string, tilt = 0) =>
    p.push(
      paint(new THREE.CircleGeometry(1, 14), c)
        .scale(rx, ry, 1)
        .rotateZ(tilt)
        .translate(DOOR_X + x, y, FRONT_Z + 0.004 * l),
    );
  // かべ・天井・床・じゅうたん
  flat(2.2, 2.4, 0, 1.2, 1, "#fff6e4");
  flat(2.2, 0.34, 0, 2.24, 2, "#fffaf0");
  flat(2.2, 0.62, 0, 0.31, 2, "#f3dcb6");
  flat(2.2, 0.05, 0, 0.64, 3, "#e0b98a");
  round(0.72, 0.13, 0.1, 0.24, 3, "#acd8c8");
  for (const x of [-0.5, 0.5]) round(0.26, 0.05, x, 2.2, 3, "#fff3c4");
  // 受付の うしろの 板と 絵・受付の 台
  flat(1.16, 0.86, 0.3, 1.5, 3, "#b9dfd2");
  flat(0.56, 0.42, 0.3, 1.56, 4, "#fffdf6");
  flat(0.48, 0.34, 0.3, 1.56, 5, "#bfe4f2");
  round(0.05, 0.05, 0.42, 1.64, 6, "#ffe08a");
  round(0.2, 0.09, 0.28, 1.49, 6, "#a5d98f");
  flat(1.24, 0.5, 0.3, 0.76, 5, "#dfae78");
  flat(1.32, 0.07, 0.3, 1.03, 6, "#fff0d2");
  // 植木
  for (const [x, y, a] of [
    [-0.94, 1.12, 0.55],
    [-0.56, 1.12, -0.55],
    [-0.88, 1.32, 0.25],
    [-0.62, 1.32, -0.25],
    [-0.75, 1.4, 0],
  ] as const)
    round(0.085, 0.26, x, y, 6, a ? "#8fcf88" : "#ace096", a);
  flat(0.26, 0.34, -0.75, 0.74, 7, "#f0bd97");
  // 戸の わく・取っ手・足ふき
  const frame = "#94786a";
  for (const x of [-1.06, 0, 1.06])
    p.push(box(0.07, 2.4, 0.05, frame, { pos: [DOOR_X + x, 1.2, FRONT_Z + 0.075], round: 0 }));
  for (const y of [0.05, 2.12, 2.38])
    p.push(box(2.2, 0.07, 0.05, frame, { pos: [DOOR_X, y, FRONT_Z + 0.075], round: 0 }));
  for (const x of [-0.12, 0.12])
    p.push(cyl(0.018, 0.5, "#e8b667", { pos: [DOOR_X + x, 1.12, FRONT_Z + 0.12] }, 8));
  p.push(box(1.7, 0.02, 0.62, "#cdb89e", { pos: [DOOR_X, 0.012, FRONT_Z + 0.5], surf: "carpet" }));
  return p;
}

function building(): Parts {
  const [x0, x1] = [-10, 2.6];
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const p: Parts = [
    box(w, 24, 6, "#f8f1e2", { pos: [cx, 12, FRONT_Z - 3], surf: "stucco" }),
    // 木の ひさし（下の 面も 明るい 木）
    box(w + 0.2, 0.12, 1.2, "#f0c896", { pos: [cx, 2.93, FRONT_Z + 0.55], surf: "plank" }),
    box(w + 0.24, 0.22, 0.08, "#c99660", { pos: [cx, 2.95, FRONT_Z + 1.17] }),
    ...frontage(-7.05, 4.21, 0),
    ...frontage(0.17, 3.91, 1),
    ...entrance(),
  ];
  for (let x = x0 + 0.3; x < x1; x += 0.62)
    p.push(
      box(0.09, 0.1, 1.08, "#d7a56e", { pos: [x, 2.83, FRONT_Z + 0.56], round: 0, surf: "wood" }),
    );
  for (let f = 1; f < 7; f += 1) {
    p.push(box(w + 0.04, 0.1, 0.1, "#e6d6b8", { pos: [cx, 3.3 * f + 0.42, FRONT_Z + 0.02] }));
    for (let x = x0 + 1.2; x < x1 - 0.6; x += 1.6)
      p.push(...sash(x, 3.3 * f + 1.6, FRONT_Z + 0.01, 1.1, 1.5, 1));
  }
  // 1階の 柱と、ひさしの 下の 丸い 明かり
  for (const x of [x0 + 0.3, DOOR_X - 1.3, DOOR_X + 1.3, x1 - 0.3])
    p.push(
      box(0.4, 2.86, 0.3, "#efe3cb", { pos: [x, 1.43, FRONT_Z + 0.12], surf: "stone" }),
      box(0.5, 0.3, 0.4, "#cfc4b0", { pos: [x, 0.15, FRONT_Z + 0.13], surf: "stone" }),
      cyl(0.13, 0.07, "#ffeec2", { pos: [x, 2.76, FRONT_Z + 0.6], surf: null }, 14),
    );
  return p;
}

/** 地面: 歩道・道路・横断歩道・向かいの 歩道・おくの 道・公園の 土。 */
function ground(): Parts {
  const [r0, r1] = SIDE_ROAD;
  const mid = (CURB_Z + 0.2 + FAR_CURB) / 2;
  const roadD = FAR_CURB - CURB_Z - 0.2;
  const flat = { round: 0 } as const;
  const p: Parts = [
    // 手前の 歩道（上に 絵を 重ねる）と、公園の 右・うしろ
    block(25, 0.02, CURB_Z - FRONT_Z, "#e9ddcb", {
      pos: [0.9, -0.03, (CURB_Z + FRONT_Z) / 2],
      surf: "tile",
      ...flat,
    }),
    block(r0 - PARK.x1, 0.02, 24, "#e9ddcb", {
      pos: [(PARK.x1 + r0) / 2, -0.03, FRONT_Z - 12],
      surf: "tile",
      ...flat,
    }),
    block(PARK.x1 + 1, 0.02, 16, "#b7d796", {
      pos: [(PARK.x1 + 1) / 2, -0.034, PARK.z0 - 8],
      surf: "grass",
      ...flat,
    }),
    // 道路（2本が ぶつかる 所まで）
    block(r1 + 22, 0.01, roadD, "#a8abad", {
      pos: [(r1 - 22) / 2, -0.04, mid],
      surf: "asphalt",
      ...flat,
    }),
    block(r1 - r0, 0.01, 27, "#a8abad", {
      pos: [(r0 + r1) / 2, -0.041, CURB_Z + 0.2 - 13.5],
      surf: "asphalt",
      ...flat,
    }),
    // 向かいの 歩道と、おくの 店の 前
    block(r1 + 22, 0.08, 6, "#e9ddcb", {
      pos: [(r1 - 22) / 2, -0.06, FAR_CURB + 3],
      surf: "tile",
      ...flat,
    }),
    block(9, 0.08, 40, "#e9ddcb", { pos: [r1 + 4.5, -0.06, -6], surf: "tile", ...flat }),
    // ふちの 石
    block(r0 + 20, 0.12, 0.22, "#d9d2c4", {
      pos: [(r0 - 20) / 2, -0.04, CURB_Z + 0.11],
      surf: "concrete",
    }),
    block(r1 + 22, 0.12, 0.2, "#d9d2c4", {
      pos: [(r1 - 22) / 2, -0.04, FAR_CURB - 0.1],
      surf: "concrete",
    }),
    block(0.2, 0.12, 24.6, "#d9d2c4", { pos: [r1 + 0.1, -0.04, -3.5], surf: "concrete" }),
    block(0.2, 0.12, 24, "#d9d2c4", { pos: [r0 - 0.1, -0.04, CURB_Z - 12], surf: "concrete" }),
    // 公園の 土（砂と 芝の 絵は 上に 重ねる）
    block(PARK.x1 - PARK.x0, 0.02, PARK.z1 - PARK.z0, "#e9dcc0", {
      pos: [(PARK.x0 + PARK.x1) / 2, -0.015, (PARK.z0 + PARK.z1) / 2],
      surf: null,
      ...flat,
    }),
  ];
  const line = (w: number, d: number, x: number, z: number) =>
    p.push(block(w, 0.012, d, "#fdfbf4", { pos: [x, -0.034, z], surf: null, ...flat }));
  for (let x = -18; x < 9.5; x += 3) line(1.6, 0.13, x, mid);
  for (let z = -22; z < 1; z += 3) line(0.13, 1.6, (r0 + r1) / 2, z);
  for (let z = CURB_Z + 0.62; z < FAR_CURB - 0.3; z += 0.9) line(2.3, 0.46, 11.9, z);
  line(0.3, roadD * 0.46, 10.2, mid + roadD * 0.25);
  return p;
}

/** 公園の 入口の 門柱と 低い さく。 */
function parkFence(): Parts {
  const p: Parts = [];
  const rail = "#6fa284";
  for (const [a, b] of [
    [PARK.x0, GATE_X - 0.8],
    [GATE_X + 0.8, PARK.x1],
  ] as const) {
    for (const y of [0.55, 0.25])
      p.push(box(b - a, 0.06, 0.06, rail, { pos: [(a + b) / 2, y, PARK.z1], round: 0 }));
    for (let x = a + 0.1; x < b; x += 1.0)
      p.push(box(0.08, 0.65, 0.08, "#5c9273", { pos: [x, 0.32, PARK.z1], round: 0 }));
  }
  // 横と おくの さく
  for (const x of [PARK.x0, PARK.x1])
    p.push(
      box(0.06, 0.06, PARK.z1 - PARK.z0, rail, {
        pos: [x, 0.55, (PARK.z0 + PARK.z1) / 2],
        round: 0,
      }),
    );
  p.push(
    box(PARK.x1 - PARK.x0, 0.06, 0.06, rail, {
      pos: [(PARK.x0 + PARK.x1) / 2, 0.55, PARK.z0],
      round: 0,
    }),
  );
  // 門柱（石）
  for (const x of [GATE_X - 0.85, GATE_X + 0.85])
    p.push(
      block(0.35, 1.1, 0.35, "#ddd2bd", { pos: [x, 0, PARK.z1], surf: "stone" }),
      block(0.43, 0.08, 0.43, "#ece2cf", { pos: [x, 1.1, PARK.z1], surf: "stone" }),
    );
  return p;
}

/** 通りの 向かい: 小学校の 校舎と 門・高い ビル。 */
function across(): Parts {
  const z = ACROSS_Z;
  const p: Parts = [
    // 小学校（3階。うすい クリーム色。まん中に 時計の 台と 入口）
    box(12, 9, 5, "#fdf0d6", { pos: [5.5, 4.5, z + 2.5], surf: "stucco" }),
    box(12.3, 0.3, 5.3, "#e3c79c", { pos: [5.5, 9.05, z + 2.5] }),
    box(2.4, 2.2, 0.4, "#f2d9ae", { pos: [5.5, 9.7, z], surf: "stucco" }),
    cyl(0.7, 0.06, "#c99660", { pos: [5.5, 9.75, z - 0.2], rot: [Math.PI / 2, 0, 0] }, 24),
    cyl(0.6, 0.08, "#fffdf6", { pos: [5.5, 9.75, z - 0.22], rot: [Math.PI / 2, 0, 0] }, 24),
    box(0.06, 0.4, 0.02, "#4a3a32", { pos: [5.5, 9.9, z - 0.28], round: 0 }),
    box(0.28, 0.06, 0.02, "#4a3a32", { pos: [5.38, 9.75, z - 0.28], round: 0 }),
    box(3.2, 0.16, 1.3, "#e07f5f", { pos: [5.5, 2.95, z - 0.6] }),
    box(2.6, 2.6, 0.08, "#c99660", { pos: [5.5, 1.3, z - 0.03] }),
    // 学校の 門と へい・うえこみの ふち
    box(12, 1.3, 0.2, "#e6d6b8", { pos: [5.5, 0.65, z - 2.2], surf: "brick" }),
    box(12.1, 0.1, 0.32, "#f7edd8", { pos: [5.5, 1.33, z - 2.2] }),
    // 高い ビル（津波避難ビル。左の 向かい）
    box(6, 18, 5, "#dfe9ec", { pos: [-6.5, 9, z + 2.5], surf: "tile" }),
    box(6.2, 0.3, 5.2, "#b9c8cc", { pos: [-6.5, 18, z + 2.5] }),
    box(2.6, 2.5, 0.08, "#7d98a3", { pos: [-6.5, 1.25, z - 0.03] }),
    box(3.4, 0.16, 1.2, "#8fb3bd", { pos: [-6.5, 2.8, z - 0.55] }),
  ];
  for (let f = 0; f < 3; f += 1) {
    if (f) p.push(box(12.04, 0.12, 0.1, "#e9d2a8", { pos: [5.5, f * 2.8 + 0.15, z - 0.02] }));
    for (const x of [0.5, 2.1, 3.7, 7.3, 8.9, 10.5])
      p.push(...sash(x, 1.55 + f * 2.8, z, 1.1, 1.35, -1));
    if (f) p.push(...sash(5.5, 1.55 + f * 2.8, z, 1.1, 1.35, -1));
  }
  for (const s of [-0.6, 0.6])
    p.push(
      paint(new THREE.PlaneGeometry(1.08, 2.2), "#bfe2ec")
        .rotateY(Math.PI)
        .translate(5.5 + s, 1.25, z - 0.09),
      paint(new THREE.PlaneGeometry(1.08, 2.2), "#bfe2ec")
        .rotateY(Math.PI)
        .translate(-6.5 + s, 1.2, z - 0.09),
    );
  for (let f = 1; f < 6; f += 1)
    for (const x of [-8.6, -7.2, -5.8, -4.4])
      if (f > 1) p.push(...sash(x, f * 3, z, 0.96, 1.6, -1));
  return p;
}

/** 動かない 物を ぜんぶ 1つに（FLAT の mesh と PartsArt で 描く）。 */
export function townGeometry(): THREE.BufferGeometry {
  return shopRow(SHOPS, [...ground(), ...building(), ...parkFence(), ...across()]);
}

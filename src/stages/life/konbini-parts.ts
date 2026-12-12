import * as THREE from "three";
import { block, box, cyl, merge, paint, ring } from "@/factory/kit";
import type { Rect, V3 } from "@/three/layout";

/**
 * コンビニの 3D の 形（KonbiniScene が 使う）。polyfork には コンビニの 中の 部品（たな・冷蔵の ケース・レジ）が
 * 無いので、工場の 道具（箱・円柱）で 作る。たなの 商品は、決まった 乱数で ならべる（毎回 同じ ならび）。
 * 店の 色は 明るい 空色と 若草色の 線（白い 店に 青と みどり。明るい 感じ）。セブン-イレブンの 色の 組み合わせ
 * （白地に オレンジ・緑・赤の 帯）に しない。実在の 店の 名前・ロゴは 使わない（docs/design/12_1日目の流れ.md §1-9）。
 *
 * 部屋: x -5〜5・z -4〜4・高さ 3。入口は 手前（+z）の ガラスの かべ。
 *   左の かべ = 冷蔵の ケース（おにぎり・弁当）／おくの かべ = 飲み物の 冷蔵庫／右 = レジの 台と 店員
 *   まん中 = 商品の たな 2つ（高さ 1.4。アップの カメラを さえぎらない 高さ）／手前の 窓 = 雑誌の たな
 */

// ── 場所 ──
export const ROOM_W = 10;
export const ROOM_D = 8;
export const WALL_H = 3;

/** 冷蔵の ケース（左の かべ。店の 中 = +x を 向く）。 */
export const CASE_Z0 = -3.3;
export const CASE_Z1 = 0.5;
export const CASE_FRONT_X = -4.25;
/** 選べる 商品の 3つの 列の まん中。 */
export const CASE_Z = -1.0;
export const CASE_COL = 0.9;
/** たなの 板の 上の 面（上の 段・下の 段）。 */
export const CASE_SHELF_Y: [number, number] = [1.465, 0.965];
export const CASE_ITEM_X = -4.52;

/** 飲み物の 冷蔵庫（おくの かべ）。 */
const FRIDGE_X0 = -4.25;
const FRIDGE_DOOR_W = 1.05;
const FRIDGE_DOORS = 7;
const FRIDGE_FRONT_Z = -3.3;

/** まん中の たな（z の 向きに 長い）。 */
const GONDOLA_X = [-1.7, 0.5];
const GONDOLA_Z0 = -2.2;
const GONDOLA_Z1 = 1.2;

/** レジの 台（右。客は -x の 側、店員は +x の 側）。 */
export const COUNTER_X = 3.5;
export const COUNTER_Z0 = -2.6;
export const COUNTER_Z1 = 1.3;
export const COUNTER_Y = 0.97;
export const REGISTER_Z = -1.05;
export const CLERK_POS: V3 = [4.15, 0, -0.3];
export const MICROWAVE_POS: V3 = [4.72, 0.97, -1.9];
export const HOT_CASE_Z = 0.8;

/** 入口の 自動ドア（手前の かべ）。 */
export const DOOR_X = 2.5;
export const DOOR_Z = 3.9;
export const DOOR_LEAF_W = 0.9;
export const DOOR_H = 2.2;

export const KONBINI_WALK: Rect[] = [{ minX: -4.75, maxX: 4.75, minZ: -3.75, maxZ: 3.7 }];
export const KONBINI_BLOCKS: Rect[] = [
  // 冷蔵の ケース
  { minX: -5, maxX: CASE_FRONT_X, minZ: -3.4, maxZ: 0.55 },
  // 飲み物の 冷蔵庫
  { minX: -5, maxX: 3.15, minZ: -4, maxZ: FRIDGE_FRONT_Z },
  // まん中の たな（手前の はしの たなも 入れる）
  ...GONDOLA_X.map((x) => ({ minX: x - 0.45, maxX: x + 0.45, minZ: GONDOLA_Z0, maxZ: 1.55 })),
  // レジの 台と、その 中（店員の 場所）
  { minX: 3.0, maxX: 5, minZ: -4, maxZ: COUNTER_Z1 + 0.05 },
  // 手前の 窓の 雑誌の たな
  { minX: -4.45, maxX: 0.85, minZ: 3.5, maxZ: 4 },
  // かごの 山
  { minX: 0.95, maxX: 1.4, minZ: 3.3, maxZ: 3.75 },
  // ATM
  { minX: 4.25, maxX: 5, minZ: 2.55, maxZ: 3.45 },
  // コピー機と かべの たな
  { minX: -5, maxX: -4.15, minZ: 0.85, maxZ: 4 },
];

// ── 色 ──
const WHITE = "#fbfcfd";
const PANEL = "#f1f4f7";
const STEEL = "#cfd6dd";
const DARK = "#3b4350";
/** 店の 色（看板・制服・線）。KonbiniScene の 看板と 札も これを 使う。 */
export const BRAND = "#2f8fd6";
/** 店の 2つ目の 色（看板の 下の 線・かべの 細い 線）。 */
export const BRAND_SUB = "#6cc04a";
/** 看板の 地の 色（白い 字が 読める こい 青）。 */
export const BRAND_DARK = "#1f6fb4";
const PRODUCT = [
  "#e8453c",
  "#ff8a3d",
  "#ffd23f",
  "#59b35a",
  "#2f9c8f",
  "#3f8fd8",
  "#5b6bd6",
  "#a35bd0",
  "#f06aa2",
  "#8a5a3a",
  "#f4efe4",
  "#2f7d5b",
];
const LABEL = ["#ffffff", "#fff3b8", "#ffe1e1", "#dff3ff", "#2a2d33", "#ffd23f", "#e8453c"];
const DRINK = [
  "#7fb24a",
  "#b9772f",
  "#5a2d1c",
  "#cfeaf7",
  "#ff9d2e",
  "#ffe14d",
  "#f4e7d0",
  "#e8453c",
  "#8ad1e8",
  "#c79bd6",
];

// ── 道具（スーパーの 場面 supermarket-parts.ts も 使う） ──
/** 決まった 乱数（種が 同じなら、いつも 同じ ならび）。 */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function pick<T>(r: () => number, list: readonly T[]): T {
  return list[Math.floor(r() * list.length)]!;
}

/** 上と 下で 太さが ちがう 円柱。pos の y は 下の 面。 */
export function cup(
  rTop: number,
  rBottom: number,
  h: number,
  color: string,
  pos: V3,
  seg = 8,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, seg);
  g.translate(pos[0], pos[1] + h / 2, pos[2]);
  return paint(g, color);
}
/** ふたの 無い つつ（ラベルの 帯）。pos の y は 下の 面。 */
export function band(r: number, h: number, color: string, pos: V3, seg = 6): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, h, seg, 1, true);
  g.translate(pos[0], pos[1] + h / 2, pos[2]);
  return paint(g, color);
}
export function blob(
  rx: number,
  ry: number,
  rz: number,
  color: string,
  pos: V3,
): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 8, 6);
  g.scale(rx, ry, rz);
  g.translate(...pos);
  return paint(g, color);
}
export function lump(r: number, color: string, pos: V3): THREE.BufferGeometry {
  const g = paint(new THREE.DodecahedronGeometry(r, 0), color);
  g.translate(...pos);
  return g;
}
/** 三角の 板（先が 上。あつみは z）。下の 辺が y=0。 */
function tri(r: number, t: number, color: string, z = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, t, 3);
  g.rotateX(-Math.PI / 2);
  g.translate(0, r * 0.5, z);
  return paint(g, color);
}
/** まとめて 回して 動かす（y の まわりに rotY）。 */
export function put(geos: THREE.BufferGeometry[], pos: V3, rotY = 0): THREE.BufferGeometry[] {
  const m = new THREE.Matrix4()
    .makeRotationY(rotY)
    .setPosition(new THREE.Vector3(pos[0], pos[1], pos[2]));
  for (const g of geos) g.applyMatrix4(m);
  return geos;
}

// ── たなの 商品 ──
export type Kind = "box" | "bag" | "cup" | "bottle" | "can" | "small" | "carton" | "mag";

/**
 * たなの 1段ぶんの 商品。ここでは「左から 右へ x 0〜len に ならび、手前（+z）を 向く」形で 作る。
 * 同じ 商品を 2〜3こ ならべて（本物の 店の ならべ方）、すき間なく つめる。
 */
export function stockRow(
  len: number,
  kind: Kind,
  seed: number,
  maxH = 0.26,
  depth = 0.3,
): THREE.BufferGeometry[] {
  const r = rng(seed);
  const out: THREE.BufferGeometry[] = [];
  let x = 0.015;
  let guard = 0;
  while (x < len - 0.05 && guard < 200) {
    guard += 1;
    const c = pick(r, kind === "bottle" || kind === "can" ? DRINK : PRODUCT);
    let l = pick(r, LABEL);
    if (l === c) l = "#ffffff";
    const n = 2 + Math.floor(r() * 2);
    const hk = 0.7 + r() * 0.3;
    const wk = r();
    for (let i = 0; i < n; i += 1) {
      const made = item(kind, x, c, l, hk, wk, maxH, depth, out);
      if (x + made > len) {
        // はみ出した 分は 取りのぞく
        out.length -= itemParts(kind);
        x = len;
        break;
      }
      x += made + 0.008;
    }
    x += 0.012;
  }
  return out;
}

function itemParts(kind: Kind): number {
  switch (kind) {
    case "bottle":
      return 4;
    case "cup":
      return 6;
    case "can":
      return 4;
    case "carton":
      return 3;
    default:
      return 2;
  }
}

/** 商品を 1こ 足す。もどす 値は 使った 幅。 */
function item(
  kind: Kind,
  x: number,
  c: string,
  l: string,
  hk: number,
  wk: number,
  maxH: number,
  depth: number,
  out: THREE.BufferGeometry[],
): number {
  switch (kind) {
    case "box": {
      const w = 0.1 + wk * 0.07;
      const h = maxH * hk;
      out.push(
        block(w, h, depth, c, { pos: [x + w / 2, 0, -depth / 2] }),
        box(w * 0.72, h * 0.34, 0.006, l, { pos: [x + w / 2, h * 0.6, 0.002] }),
      );
      return w;
    }
    case "bag": {
      const w = 0.15 + wk * 0.04;
      const h = maxH * (0.85 + hk * 0.15);
      out.push(
        block(w, h, depth, c, { pos: [x + w / 2, 0, -depth / 2] }),
        box(w * 0.6, h * 0.42, 0.006, l, { pos: [x + w / 2, h * 0.5, 0.002] }),
      );
      return w;
    }
    case "small": {
      const w = 0.07 + wk * 0.04;
      const h = Math.min(maxH, 0.06 + hk * 0.05);
      out.push(
        block(w, h, depth, c, { pos: [x + w / 2, 0, -depth / 2] }),
        box(w * 0.7, h * 0.4, 0.006, l, { pos: [x + w / 2, h * 0.55, 0.002] }),
      );
      return w;
    }
    case "mag": {
      const w = 0.2;
      const h = 0.27;
      out.push(
        box(w, h, 0.016, c, { pos: [x + w / 2, h / 2, -0.04], rot: [-0.28, 0, 0] }),
        box(w * 0.8, h * 0.22, 0.004, l, {
          pos: [x + w / 2, h * 0.78, 0.0],
          rot: [-0.28, 0, 0],
        }),
      );
      return w;
    }
    case "carton": {
      const w = 0.075;
      const h = Math.min(maxH, 0.2);
      out.push(
        block(w, h * 0.86, w, "#fdfdfd", { pos: [x + w / 2, 0, -w / 2] }),
        block(w * 0.7, h * 0.14, w * 0.3, "#fdfdfd", { pos: [x + w / 2, h * 0.86, -w / 2] }),
        box(w * 1.02, h * 0.34, w * 1.02, c, { pos: [x + w / 2, h * 0.36, -w / 2] }),
      );
      return w;
    }
    case "cup": {
      const rr = 0.05;
      const w = rr * 2;
      for (const z of [-rr, -rr - 0.125]) {
        out.push(
          cup(rr, rr * 0.74, 0.1, "#fdfdfd", [x + rr, 0, z]),
          band(rr * 0.93, 0.045, c, [x + rr, 0.035, z], 8),
          cyl(rr * 1.02, 0.008, l, { pos: [x + rr, 0.104, z] }, 8),
        );
      }
      return w;
    }
    case "can": {
      const rr = 0.031;
      for (const z of [-rr, -rr - 0.07]) {
        out.push(
          cyl(rr, 0.115, c, { pos: [x + rr, 0.0575, z] }, 6),
          band(rr * 1.03, 0.04, l, [x + rr, 0.04, z]),
        );
      }
      return rr * 2;
    }
    case "bottle": {
      const rr = 0.036;
      const h = Math.min(maxH, 0.23);
      const cx = x + rr;
      out.push(
        cyl(rr, h * 0.72, c, { pos: [cx, h * 0.36, -rr] }, 6),
        cup(rr * 0.42, rr, h * 0.16, c, [cx, h * 0.72, -rr], 6),
        cyl(rr * 0.46, h * 0.12, hk > 0.85 ? "#ffffff" : l, { pos: [cx, h * 0.94, -rr] }, 6),
        band(rr * 1.04, h * 0.3, l, [cx, h * 0.24, -rr]),
      );
      return rr * 2;
    }
  }
}

// ── 選べる 商品（冷蔵の ケース） ──
export const KONBINI_ITEMS = [
  { id: "onigiri-tunamayo", price: 150 },
  { id: "onigiri-sake", price: 160 },
  { id: "bento", price: 550 },
  { id: "tamago-sando", price: 300 },
  { id: "tea", price: 160 },
  { id: "pudding", price: 220 },
] as const;
export type KonbiniItemId = (typeof KONBINI_ITEMS)[number]["id"];

/** i 番目の 商品の 場所（たなの 上の 面。カメラから 見て、左から 右へ ならぶ）。 */
export function itemPos(i: number): V3 {
  return [CASE_ITEM_X, CASE_SHELF_Y[Math.floor(i / 3)]!, CASE_Z + (1 - (i % 3)) * CASE_COL];
}

function onigiri(fill: "sake" | "tunamayo"): THREE.BufferGeometry[] {
  const parts = [
    tri(0.05, 0.036, "#fffdf5"),
    // のり（下の 帯）
    box(0.05, 0.03, 0.04, "#26302a", { pos: [0, 0.015, 0] }),
  ];
  if (fill === "sake") {
    // さけ（だいだい色の 身。上と まん中）
    parts.push(
      blob(0.016, 0.012, 0.014, "#f58c6e", [0, 0.072, 0]),
      box(0.024, 0.016, 0.006, "#f58c6e", { pos: [0, 0.046, 0.018] }),
    );
  } else {
    // ツナマヨ（うすい 茶色の 具。のりの 上に 少し 見える）
    parts.push(
      blob(0.017, 0.012, 0.014, "#e9d6a8", [0, 0.07, 0]),
      box(0.026, 0.016, 0.006, "#dcc38c", { pos: [0, 0.046, 0.018] }),
    );
  }
  return parts;
}

function bento(): THREE.BufferGeometry[] {
  return [
    block(0.22, 0.03, 0.16, "#2a2d33"),
    // ごはんと 梅干し
    block(0.1, 0.024, 0.13, "#fffdf5", { pos: [-0.05, 0.03, 0] }),
    blob(0.011, 0.008, 0.011, "#c8283c", [-0.05, 0.056, 0]),
    // から揚げ・たまご焼き・野菜・つけもの
    lump(0.022, "#b9772f", [0.03, 0.048, -0.038]),
    lump(0.022, "#a8672a", [0.075, 0.048, -0.034]),
    block(0.05, 0.022, 0.03, "#ffd23f", { pos: [0.035, 0.03, 0.035] }),
    lump(0.018, "#3f9b4b", [0.083, 0.046, 0.04]),
    block(0.02, 0.012, 0.04, "#f06aa2", { pos: [0.055, 0.03, 0.002] }),
  ];
}

function sandwich(): THREE.BufferGeometry[] {
  // 三角の たまごサンド（白い パン・たっぷりの たまご・白い パン）。切り口の しまが 見える ように、少し 回す
  const layers: [number, string][] = [
    [0.014, "#fff8ea"],
    [0.022, "#ffe066"],
    [0.014, "#fff8ea"],
  ];
  const total = layers.reduce((a, [t]) => a + t, 0);
  let z = total / 2;
  const parts = layers.map(([t, c]) => {
    z -= t / 2;
    const g = tri(0.06, t, c, z);
    z -= t / 2;
    return g;
  });
  for (const g of parts) g.rotateY(0.62);
  return parts;
}

function tea(): THREE.BufferGeometry[] {
  return [
    cyl(0.032, 0.15, "#7fb24a", { pos: [0, 0.075, 0] }, 8),
    cup(0.014, 0.032, 0.026, "#7fb24a", [0, 0.15, 0]),
    cyl(0.015, 0.022, "#ffffff", { pos: [0, 0.187, 0] }, 8),
    band(0.0335, 0.07, "#1f7a3a", [0, 0.045, 0], 8),
    box(0.03, 0.034, 0.004, "#f4f1e0", { pos: [0, 0.08, 0.032] }),
  ];
}

function pudding(): THREE.BufferGeometry[] {
  return [
    cyl(0.046, 0.006, "#ffffff", { pos: [0, 0.003, 0] }, 10),
    cup(0.03, 0.042, 0.055, "#ffd76a", [0, 0.006, 0], 10),
    cup(0.026, 0.031, 0.012, "#8a4b1f", [0, 0.061, 0], 10),
  ];
}

const ITEM_SHAPES: Record<
  KonbiniItemId,
  { make: () => THREE.BufferGeometry[]; scale: number; tilt?: number; across: number; gap: number }
> = {
  "onigiri-tunamayo": { make: () => onigiri("tunamayo"), scale: 2.6, across: 3, gap: 0.25 },
  "onigiri-sake": { make: () => onigiri("sake"), scale: 2.6, across: 3, gap: 0.25 },
  bento: { make: bento, scale: 1.55, tilt: 0.6, across: 2, gap: 0.37 },
  "tamago-sando": { make: sandwich, scale: 2.2, across: 3, gap: 0.25 },
  tea: { make: tea, scale: 1.2, across: 5, gap: 0.14 },
  pudding: { make: pudding, scale: 2.3, across: 3, gap: 0.25 },
};

/** 商品 1この 形（+z を 向く。下の 面が y=0）。tilted なら、ケースの 中の ように 手前へ かたむける。 */
export function itemGeometry(id: KonbiniItemId, tilted = false): THREE.BufferGeometry {
  const shape = ITEM_SHAPES[id];
  const g = merge(shape.make());
  g.scale(shape.scale, shape.scale, shape.scale);
  if (tilted && shape.tilt) g.rotateX(shape.tilt);
  g.computeBoundingBox();
  g.translate(0, -(g.boundingBox?.min.y ?? 0), 0);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** ケースの 中の ならび（同じ 商品を 横に ならべ、うしろにも もう 1列）。 */
export function itemFacing(id: KonbiniItemId): THREE.BufferGeometry {
  const shape = ITEM_SHAPES[id];
  const one = itemGeometry(id, true);
  const rows = shape.tilt ? 1 : 2;
  const copies: THREE.BufferGeometry[] = [];
  for (let r = 0; r < rows; r += 1)
    for (let i = 0; i < shape.across; i += 1) {
      const g = one.clone();
      g.translate((i - (shape.across - 1) / 2) * shape.gap, 0, -r * 0.2);
      copies.push(g);
    }
  one.dispose();
  return merge(copies);
}

/** レジの 横で 買った フライドチキン（紙の 小さい ふくろから、あげた とり肉が 見える）。下の 面が y=0。 */
export function chickenGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.11, 0.1, 0.035, "#f3e3c3"),
    box(0.112, 0.014, 0.037, BRAND, { pos: [0, 0.075, 0] }),
    blob(0.05, 0.035, 0.016, "#d89a3c", [0, 0.11, 0]),
    blob(0.02, 0.014, 0.012, "#c88a30", [0.025, 0.125, 0.006]),
  ]);
}

/** レジぶくろ（白い ふくろと 2つの 持ち手）。下の 面が y=0。 */
export function bagGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.26, 0.2, 0.13, "#fbfbf6"),
    block(0.22, 0.05, 0.1, "#fbfbf6", { pos: [0, 0.2, 0] }),
    box(0.27, 0.05, 0.135, BRAND, { pos: [0, 0.09, 0] }),
    ring(0.05, 0.008, "#fbfbf6", { pos: [-0.05, 0.26, 0] }, 10),
    ring(0.05, 0.008, "#fbfbf6", { pos: [0.05, 0.26, 0] }, 10),
  ]);
}

// ── ポスター（字の 無い 色の 板） ──
export function poster(w: number, h: number, bg: string, accent: string): THREE.BufferGeometry[] {
  return [
    box(w, h, 0.012, bg),
    box(w * 0.86, h * 0.2, 0.006, "#ffffff", { pos: [0, h * 0.26, 0.008] }),
    box(w * 0.5, h * 0.34, 0.006, accent, { pos: [-w * 0.16, -h * 0.14, 0.008] }),
    box(w * 0.22, h * 0.22, 0.006, "#ffffff", { pos: [w * 0.28, -h * 0.18, 0.008] }),
  ];
}

// ── まん中の たな ──
const SHELF_LEVELS = [0.1, 0.42, 0.74, 1.06];
const SIDE_KINDS: Kind[][] = [
  ["bag", "cup", "box", "small"],
  ["box", "bag", "small", "box"],
  ["cup", "box", "bag", "small"],
  ["bag", "box", "box", "small"],
];

function gondola(cx: number, index: number): THREE.BufferGeometry[] {
  const len = GONDOLA_Z1 - GONDOLA_Z0;
  const zc = (GONDOLA_Z0 + GONDOLA_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(0.9, 0.1, len, STEEL, { pos: [cx, 0, zc] }),
    box(0.04, 1.3, len, PANEL, { pos: [cx, 0.75, zc] }),
    box(0.9, 0.03, len, WHITE, { pos: [cx, 1.4, zc] }),
  ];
  for (const s of [1, -1]) {
    const kinds = SIDE_KINDS[(index * 2 + (s === 1 ? 0 : 1)) % SIDE_KINDS.length]!;
    SHELF_LEVELS.forEach((y, lv) => {
      parts.push(
        box(0.43, 0.025, len, WHITE, { pos: [cx + s * 0.235, y, zc] }),
        // ねだんの 札を 付ける レール
        box(0.012, 0.045, len, "#ffffff", { pos: [cx + s * 0.452, y - 0.01, zc] }),
      );
      for (let z = GONDOLA_Z0 + 0.2; z < GONDOLA_Z1; z += 0.42)
        parts.push(box(0.008, 0.035, 0.09, BRAND_SUB, { pos: [cx + s * 0.46, y - 0.01, z] }));
      const row = stockRow(len - 0.04, kinds[lv]!, 100 + index * 40 + lv * 7 + (s + 1), 0.26);
      parts.push(
        ...put(
          row,
          [cx + s * 0.44, y + 0.013, s === 1 ? GONDOLA_Z1 - 0.02 : GONDOLA_Z0 + 0.02],
          (s * Math.PI) / 2,
        ),
      );
    });
  }
  // 手前の はしの たな（入口から 見える。おすすめの 商品）
  const ez = GONDOLA_Z1;
  parts.push(
    box(0.9, 1.4, 0.03, PANEL, { pos: [cx, 0.7, ez + 0.015] }),
    block(0.9, 0.1, 0.32, STEEL, { pos: [cx, 0, ez + 0.16] }),
    // 上の 色の 板（字は 無い）
    box(0.9, 0.3, 0.03, index === 0 ? "#e8453c" : "#ff8a3d", { pos: [cx, 1.58, ez + 0.04] }),
    box(0.7, 0.08, 0.01, "#ffffff", { pos: [cx, 1.62, ez + 0.06] }),
    box(0.4, 0.06, 0.01, BRAND_SUB, { pos: [cx, 1.5, ez + 0.06] }),
  );
  [0.1, 0.5, 0.9].forEach((y, lv) => {
    parts.push(box(0.9, 0.025, 0.3, WHITE, { pos: [cx, y, ez + 0.17] }));
    const row = stockRow(
      0.86,
      lv === 0 ? "bag" : lv === 1 ? "cup" : "box",
      300 + index * 9 + lv,
      0.3,
      0.24,
    );
    parts.push(...put(row, [cx - 0.43, y + 0.013, ez + 0.31], 0));
  });
  return parts;
}

// ── 飲み物の 冷蔵庫 ──
const FRIDGE_SHELF_Y = [0.22, 0.58, 0.94, 1.3, 1.66];

function fridges(): THREE.BufferGeometry[] {
  const w = FRIDGE_DOOR_W * FRIDGE_DOORS;
  const xc = FRIDGE_X0 + w / 2;
  const parts: THREE.BufferGeometry[] = [
    box(w, 2.1, 0.06, "#e4f4fb", { pos: [xc, 1.05, -3.95] }),
    block(w, 0.2, 0.7, STEEL, { pos: [xc, 0, -3.65] }),
    box(w, 0.1, 0.7, WHITE, { pos: [xc, 2.05, -3.65] }),
    // 上の かべ（看板と ポスターを 付ける 所）と 店の 色の 線
    box(w, 0.86, 0.3, WHITE, { pos: [xc, 2.55, -3.5] }),
    box(w, 0.1, 0.02, BRAND, { pos: [xc, 2.2, -3.345] }),
    box(w, 0.03, 0.02, BRAND_SUB, { pos: [xc, 2.275, -3.345] }),
  ];
  for (let d = 0; d <= FRIDGE_DOORS; d += 1) {
    const x = FRIDGE_X0 + d * FRIDGE_DOOR_W;
    parts.push(box(0.06, 2.0, 0.7, WHITE, { pos: [x, 1.05, -3.65] }));
  }
  for (let d = 0; d < FRIDGE_DOORS; d += 1) {
    const x0 = FRIDGE_X0 + d * FRIDGE_DOOR_W;
    const cx = x0 + FRIDGE_DOOR_W / 2;
    FRIDGE_SHELF_Y.forEach((y, lv) => {
      parts.push(box(0.99, 0.02, 0.56, "#dce8ef", { pos: [cx, y, -3.62] }));
      const kind: Kind = lv === 0 && d % 3 === 2 ? "can" : d === 5 && lv > 2 ? "can" : "bottle";
      const row = stockRow(0.93, kind, 500 + d * 11 + lv * 3, 0.25);
      parts.push(...put(row, [x0 + 0.06, y + 0.011, -3.4], 0));
    });
    // ドアの わくと 取っ手
    parts.push(
      box(0.99, 0.05, 0.03, STEEL, { pos: [cx, 0.225, FRIDGE_FRONT_Z] }),
      box(0.99, 0.05, 0.03, STEEL, { pos: [cx, 1.975, FRIDGE_FRONT_Z] }),
      box(0.03, 0.5, 0.05, "#5b6673", { pos: [x0 + 0.94, 1.1, FRIDGE_FRONT_Z + 0.035] }),
    );
  }
  // 上の かべの ポスター（看板の 左右）
  const posters: [number, string, string][] = [
    [-3.55, "#3f8fd8", "#ffd23f"],
    [-2.55, "#e8453c", "#ffd23f"],
    [1.4, "#59b35a", "#ffffff"],
    [2.4, "#ff8a3d", "#fff3b8"],
  ];
  for (const [x, bg, ac] of posters) parts.push(...put(poster(0.8, 0.5, bg, ac), [x, 2.62, -3.34]));
  return parts;
}

/** 冷蔵庫の ガラスの ドア（すける 素材で 出す）。 */
export function fridgeGlassGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let d = 0; d < FRIDGE_DOORS; d += 1) {
    const cx = FRIDGE_X0 + d * FRIDGE_DOOR_W + FRIDGE_DOOR_W / 2;
    parts.push(box(0.99, 1.7, 0.012, "#ffffff", { pos: [cx, 1.1, FRIDGE_FRONT_Z] }));
  }
  // 温かい 食べ物の ケースの ガラス（客の 側）
  parts.push(
    box(0.012, 0.5, 0.6, "#ffffff", { pos: [COUNTER_X - 0.25, COUNTER_Y + 0.31, HOT_CASE_Z] }),
  );
  return merge(parts);
}

// ── 冷蔵の ケース（おにぎり・弁当） ──
function chilledCase(): THREE.BufferGeometry[] {
  const len = CASE_Z1 - CASE_Z0;
  const zc = (CASE_Z0 + CASE_Z1) / 2;
  const xc = -4.625;
  const parts: THREE.BufferGeometry[] = [
    block(0.75, 0.4, len, WHITE, { pos: [xc, 0, zc] }),
    box(0.012, 0.12, len, BRAND, { pos: [CASE_FRONT_X + 0.004, 0.2, zc] }),
    box(0.05, 2.07, len, "#e4f4fb", { pos: [-4.975, 1.035, zc] }),
    box(0.75, 0.14, len, WHITE, { pos: [xc, 2.0, zc] }),
    box(0.012, 0.14, len, BRAND, { pos: [CASE_FRONT_X + 0.004, 2.0, zc] }),
    box(0.012, 0.03, len, BRAND_SUB, { pos: [CASE_FRONT_X + 0.006, 1.945, zc] }),
    box(0.75, 2.07, 0.05, WHITE, { pos: [xc, 1.035, CASE_Z0] }),
    box(0.75, 2.07, 0.05, WHITE, { pos: [xc, 1.035, CASE_Z1] }),
  ];
  for (const top of CASE_SHELF_Y) {
    parts.push(
      box(0.55, 0.03, len - 0.05, "#f4f8fb", { pos: [-4.675, top - 0.015, zc] }),
      box(0.014, 0.05, len - 0.05, "#ffffff", { pos: [-4.393, top - 0.02, zc] }),
    );
  }
  // 下の 段（牛乳・ジュース・ヨーグルト）
  parts.push(
    ...put(stockRow(1.7, "carton", 701, 0.2), [-4.3, 0.4, CASE_Z1 - 0.06], Math.PI / 2),
    ...put(stockRow(1.95, "bottle", 702, 0.24), [-4.3, 0.4, CASE_Z1 - 1.8], Math.PI / 2),
    ...put(stockRow(1.7, "bottle", 703, 0.22), [-4.42, 0.4, CASE_Z1 - 0.06], Math.PI / 2),
    ...put(stockRow(1.95, "carton", 704, 0.2), [-4.42, 0.4, CASE_Z1 - 1.8], Math.PI / 2),
    ...put(stockRow(3.7, "cup", 705, 0.2), [-4.56, 0.4, CASE_Z1 - 0.06], Math.PI / 2),
  );
  // 選べる 商品の 列の おく（z -3.25〜-2.45）: デザートと 小さい 商品
  parts.push(
    ...put(stockRow(0.82, "cup", 711), [-4.42, CASE_SHELF_Y[1], -2.43], Math.PI / 2),
    ...put(stockRow(0.82, "small", 712, 0.12, 0.2), [-4.42, CASE_SHELF_Y[0], -2.43], Math.PI / 2),
    ...put(stockRow(0.82, "box", 713, 0.2, 0.18), [-4.66, CASE_SHELF_Y[0], -2.43], Math.PI / 2),
  );
  return parts;
}

// ── レジの 台・うしろの たな・電子レンジ・温かい 食べ物の ケース ──
function microwave(): THREE.BufferGeometry[] {
  const [x, y, z] = MICROWAVE_POS;
  return [
    box(0.4, 0.3, 0.54, "#f1f3f5", { pos: [x, y + 0.15, z] }),
    box(0.012, 0.21, 0.32, "#2a2d33", { pos: [x - 0.2, y + 0.15, z - 0.08] }),
    box(0.012, 0.25, 0.11, STEEL, { pos: [x - 0.2, y + 0.15, z + 0.2] }),
    box(0.02, 0.2, 0.02, "#8f99a5", { pos: [x - 0.215, y + 0.15, z + 0.115] }),
    box(0.014, 0.04, 0.07, "#2a2d33", { pos: [x - 0.203, y + 0.23, z + 0.2] }),
    cyl(0.022, 0.012, BRAND, { pos: [x - 0.206, y + 0.12, z + 0.2], rot: [0, 0, Math.PI / 2] }),
    cyl(0.014, 0.012, "#e8453c", { pos: [x - 0.206, y + 0.06, z + 0.2], rot: [0, 0, Math.PI / 2] }),
  ];
}

function hotCase(): THREE.BufferGeometry[] {
  const x = COUNTER_X;
  const y = COUNTER_Y;
  const z = HOT_CASE_Z;
  const parts: THREE.BufferGeometry[] = [
    box(0.5, 0.06, 0.64, DARK, { pos: [x, y + 0.03, z] }),
    box(0.5, 0.06, 0.64, DARK, { pos: [x, y + 0.59, z] }),
    box(0.02, 0.5, 0.64, "#fff1d6", { pos: [x + 0.24, y + 0.31, z] }),
    box(0.5, 0.5, 0.02, DARK, { pos: [x, y + 0.31, z - 0.31] }),
    box(0.5, 0.5, 0.02, DARK, { pos: [x, y + 0.31, z + 0.31] }),
    box(0.44, 0.012, 0.58, "#e9c07a", { pos: [x, y + 0.2, z] }),
    box(0.44, 0.012, 0.58, "#e9c07a", { pos: [x, y + 0.39, z] }),
  ];
  // 下: からあげ／中: フライドチキン／上: 肉まん（札は KonbiniScene の HotCaseSign。上から 順に 同じ ならび）
  for (let i = 0; i < 5; i += 1) {
    const zz = z - 0.22 + i * 0.11;
    parts.push(
      lump(0.034, i % 2 ? "#b9772f" : "#a8672a", [x - 0.1, y + 0.09, zz]),
      lump(0.03, "#c08535", [x + 0.02, y + 0.085, zz + 0.03]),
    );
  }
  for (let i = 0; i < 4; i += 1) {
    const zz = z - 0.2 + i * 0.13;
    parts.push(blob(0.05, 0.022, 0.04, "#d89a3c", [x - 0.08, y + 0.228, zz]));
    parts.push(blob(0.05, 0.022, 0.04, "#c88a30", [x + 0.06, y + 0.228, zz]));
    parts.push(blob(0.05, 0.04, 0.05, "#fffaf0", [x - 0.06, y + 0.43, zz]));
  }
  return parts;
}

function checkout(): THREE.BufferGeometry[] {
  const len = COUNTER_Z1 - COUNTER_Z0;
  const zc = (COUNTER_Z0 + COUNTER_Z1) / 2;
  const fx = COUNTER_X - 0.3;
  const parts: THREE.BufferGeometry[] = [
    // 台
    block(0.6, COUNTER_Y - 0.04, len, WHITE, { pos: [COUNTER_X, 0, zc] }),
    box(0.68, 0.04, len + 0.04, "#dfe5ea", { pos: [COUNTER_X, COUNTER_Y - 0.02, zc] }),
    box(0.012, 0.16, len, BRAND, { pos: [fx - 0.004, 0.72, zc] }),
    box(0.012, 0.04, len, BRAND_SUB, { pos: [fx - 0.005, 0.6, zc] }),
    block(0.62, 0.08, len, STEEL, { pos: [COUNTER_X, 0, zc] }),
    // 台の おくの はし（かべまで）
    block(1.25, COUNTER_Y - 0.04, 0.5, WHITE, { pos: [4.4, 0, COUNTER_Z0 - 0.25] }),
    box(1.3, 0.04, 0.54, "#dfe5ea", { pos: [4.4, COUNTER_Y - 0.02, COUNTER_Z0 - 0.25] }),
    // 台の 前の 小さい たな（ガム・あめ）
    box(0.16, 0.02, 0.95, WHITE, { pos: [fx - 0.09, 0.4, -1.85] }),
    box(0.16, 0.02, 0.95, WHITE, { pos: [fx - 0.09, 0.2, -1.85] }),
    ...put(stockRow(0.9, "small", 801, 0.1, 0.12), [fx - 0.16, 0.41, -2.3], -Math.PI / 2),
    ...put(stockRow(0.9, "small", 802, 0.1, 0.12), [fx - 0.16, 0.21, -2.3], -Math.PI / 2),
    // レジ（本体・キー・店員の 画面・客の 画面の 柱と わく）
    box(0.36, 0.1, 0.42, "#e9edf1", { pos: [COUNTER_X + 0.04, COUNTER_Y + 0.05, REGISTER_Z] }),
    box(0.2, 0.02, 0.32, DARK, {
      pos: [COUNTER_X + 0.1, COUNTER_Y + 0.115, REGISTER_Z],
      rot: [0, 0, -0.25],
    }),
    box(0.02, 0.22, 0.32, "#2a2d33", {
      pos: [COUNTER_X - 0.02, COUNTER_Y + 0.24, REGISTER_Z],
      rot: [0, 0, 0.3],
    }),
    cyl(0.014, 0.42, STEEL, { pos: [COUNTER_X - 0.14, COUNTER_Y + 0.21, REGISTER_Z - 0.3] }),
    box(0.03, 0.27, 0.46, "#2a2d33", {
      pos: [COUNTER_X - 0.14, COUNTER_Y + 0.5, REGISTER_Z - 0.3],
    }),
    // バーコードを 読む 道具・お金の 皿・小さい 募金の 箱
    box(0.05, 0.1, 0.06, DARK, { pos: [COUNTER_X + 0.12, COUNTER_Y + 0.05, REGISTER_Z + 0.32] }),
    box(0.17, 0.014, 0.24, "#3f8fd8", { pos: [COUNTER_X - 0.12, COUNTER_Y + 0.007, -0.72] }),
    block(0.08, 0.11, 0.08, "#ffffff", { pos: [COUNTER_X - 0.16, COUNTER_Y, 0.32] }),
    box(0.082, 0.04, 0.082, "#f06aa2", { pos: [COUNTER_X - 0.16, COUNTER_Y + 0.05, 0.32] }),
    // うしろの たな（下の 戸だな・上の 小さい 商品の たな）
    block(0.5, COUNTER_Y - 0.02, len, PANEL, { pos: [4.75, 0, zc] }),
    box(0.54, 0.03, len, "#dfe5ea", { pos: [4.74, COUNTER_Y - 0.015, zc] }),
    box(0.03, 0.95, len, PANEL, { pos: [4.985, 1.9, zc] }),
  ];
  for (let z = COUNTER_Z0 + 0.65; z < COUNTER_Z1; z += 0.65)
    parts.push(box(0.012, 0.8, 0.02, STEEL, { pos: [4.495, 0.5, z] }));
  [1.5, 1.8, 2.1].forEach((y, lv) => {
    parts.push(box(0.26, 0.02, len, WHITE, { pos: [4.86, y, zc] }));
    parts.push(
      ...put(
        stockRow(len - 0.06, lv === 1 ? "box" : "small", 820 + lv, 0.2, 0.2),
        [4.75, y + 0.011, COUNTER_Z0 + 0.03],
        -Math.PI / 2,
      ),
    );
  });
  // 戸だなの 上: コーヒーの カップの 山・ふくろの 箱
  for (let i = 0; i < 3; i += 1)
    parts.push(cup(0.04, 0.03, 0.16 + i * 0.03, "#ffffff", [4.7, COUNTER_Y, -0.2 + i * 0.1]));
  parts.push(
    block(0.26, 0.1, 0.34, "#e9d9b8", { pos: [4.72, COUNTER_Y, -0.95] }),
    block(0.24, 0.14, 0.2, "#dff3ff", { pos: [4.72, COUNTER_Y, -1.35] }),
  );
  return [...parts, ...microwave(), ...hotCase()];
}

// ── 入口・窓・かご・雑誌・ATM・かべの たな ──
function front(): THREE.BufferGeometry[] {
  const z = 3.95;
  const parts: THREE.BufferGeometry[] = [
    // 窓の 上の かべ
    box(ROOM_W, 0.4, 0.2, WHITE, { pos: [0, 2.8, 4.1] }),
    box(ROOM_W, 0.08, 0.09, STEEL, { pos: [0, 2.6, z] }),
    // 窓の 下の 板（入口の 所は 無い）
    box(6.6, 0.32, 0.06, PANEL, { pos: [-1.7, 0.16, z] }),
    box(1.6, 0.32, 0.06, PANEL, { pos: [4.2, 0.16, z] }),
    // 入口の 上の わくと センサー
    box(1.86, 0.12, 0.12, "#aab3bd", { pos: [DOOR_X, DOOR_H + 0.07, z - 0.02] }),
    box(0.16, 0.05, 0.08, "#2a2d33", { pos: [DOOR_X, DOOR_H + 0.03, z - 0.1] }),
    // 足ふきマット
    box(1.7, 0.012, 0.9, "#4f7d6c", { pos: [DOOR_X, 0.006, 3.35] }),
    box(1.5, 0.014, 0.7, "#3f6b5b", { pos: [DOOR_X, 0.007, 3.35] }),
  ];
  for (const x of [-4.97, -3.35, -1.7, -0.05, DOOR_X - 0.9, DOOR_X + 0.9, 4.97])
    parts.push(box(0.07, 2.6, 0.08, STEEL, { pos: [x, 1.3, z] }));
  // 窓の ポスター（店の 中を 向く）
  const posters: [number, string, string][] = [
    [-4.15, "#e8453c", "#ffd23f"],
    [-2.5, "#3f8fd8", "#ffffff"],
    [-0.9, "#59b35a", "#ffd23f"],
    [4.2, "#ff8a3d", "#fff3b8"],
  ];
  for (const [x, bg, ac] of posters)
    parts.push(...put(poster(0.75, 0.55, bg, ac), [x, 2.15, z - 0.05], Math.PI));

  // 雑誌の たな（窓の 下。3段）
  const rx0 = -4.4;
  const rlen = 5.2;
  parts.push(
    block(rlen, 0.25, 0.4, PANEL, { pos: [rx0 + rlen / 2, 0, 3.72] }),
    box(rlen, 1.2, 0.03, PANEL, { pos: [rx0 + rlen / 2, 0.85, 3.9] }),
  );
  [0.25, 0.6, 0.95].forEach((y, lv) => {
    parts.push(box(rlen, 0.03, 0.12, WHITE, { pos: [rx0 + rlen / 2, y + 0.015, 3.6 + lv * 0.1] }));
    parts.push(
      ...put(
        stockRow(rlen - 0.04, "mag", 900 + lv),
        [rx0 + rlen - 0.02, y + 0.03, 3.6 + lv * 0.1],
        Math.PI,
      ),
    );
  });

  // かごの 山（入口の 横）
  for (let i = 0; i < 6; i += 1) {
    const y = 0.02 + i * 0.055;
    parts.push(
      box(0.42, 0.05, 0.3, i % 2 ? "#e8453c" : "#d63a32", { pos: [1.17, y + 0.025, 3.52] }),
    );
  }
  parts.push(
    box(0.36, 0.012, 0.24, "#a82a24", { pos: [1.17, 0.36, 3.52] }),
    ring(0.13, 0.01, "#2a2d33", { pos: [1.17, 0.37, 3.45] }, 10),
    ring(0.13, 0.01, "#2a2d33", { pos: [1.17, 0.37, 3.59] }, 10),
  );

  // ATM（右の 手前の すみ。-x を 向く）
  parts.push(
    block(0.6, 1.25, 0.7, "#e9edf1", { pos: [4.65, 0, 3.0] }),
    block(0.6, 0.45, 0.7, BRAND, { pos: [4.65, 1.25, 3.0] }),
    box(0.02, 0.3, 0.42, "#2a2d33", { pos: [4.345, 1.42, 3.0] }),
    box(0.16, 0.03, 0.5, STEEL, { pos: [4.3, 1.05, 3.0], rot: [0, 0, 0.35] }),
    box(0.02, 0.05, 0.3, "#2a2d33", { pos: [4.345, 0.8, 3.0] }),
  );

  // 左の かべの たな（日用品。+x を 向く）
  const wz0 = 2.05;
  const wlen = 1.45;
  parts.push(
    box(0.04, 1.9, wlen, PANEL, { pos: [-4.97, 0.95, wz0 + wlen / 2] }),
    block(0.45, 0.1, wlen, STEEL, { pos: [-4.76, 0, wz0 + wlen / 2] }),
  );
  [0.1, 0.45, 0.8, 1.15, 1.5].forEach((y, lv) => {
    parts.push(box(0.42, 0.025, wlen, WHITE, { pos: [-4.76, y, wz0 + wlen / 2] }));
    parts.push(
      ...put(
        stockRow(wlen - 0.04, lv % 2 ? "bottle" : "box", 950 + lv, 0.28),
        [-4.56, y + 0.013, wz0 + wlen - 0.02],
        Math.PI / 2,
      ),
    );
  });
  return parts;
}

/** 店の 形（床・かべ・天井・たな・冷蔵庫・ケース・レジの 台・入口。1つに まとめる）。 */
export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    // 床（白い タイル。うすい 市松もよう）・天井・かべ
    box(ROOM_W, 0.1, ROOM_D, "#f4f6f8", { pos: [0, -0.05, 0] }),
    box(ROOM_W, 0.1, ROOM_D, "#ffffff", { pos: [0, WALL_H + 0.05, 0] }),
    box(ROOM_W, WALL_H, 0.2, WHITE, { pos: [0, WALL_H / 2, -4.1] }),
    box(0.2, WALL_H, ROOM_D, WHITE, { pos: [-5.1, WALL_H / 2, 0] }),
    box(0.2, WALL_H, ROOM_D, WHITE, { pos: [5.1, WALL_H / 2, 0] }),
    // 左右の かべの 店の 色の 線
    box(0.02, 0.12, ROOM_D, BRAND, { pos: [-4.99, 2.36, 0] }),
    box(0.02, 0.035, ROOM_D, BRAND_SUB, { pos: [-4.99, 2.45, 0] }),
    box(0.02, 0.12, ROOM_D, BRAND, { pos: [4.99, 2.42, 0] }),
    box(0.02, 0.035, ROOM_D, BRAND_SUB, { pos: [4.99, 2.51, 0] }),
    // おくの かべの 右（店員の 部屋の ドア）
    box(0.85, 2.0, 0.04, "#e3e8ed", { pos: [4.1, 1.0, -3.98] }),
    box(0.3, 0.3, 0.02, "#b9d6e6", { pos: [4.1, 1.5, -3.955] }),
    box(0.04, 0.12, 0.04, "#8f99a5", { pos: [3.8, 1.0, -3.95] }),
    // 天井の 防犯カメラ
    blob(0.07, 0.05, 0.07, "#2a2d33", [2.9, 2.97, 1.7]),
    blob(0.07, 0.05, 0.07, "#2a2d33", [-3.2, 2.97, -2.6]),
  ];
  for (let x = 0; x < ROOM_W; x += 1)
    for (let z = 0; z < ROOM_D; z += 1)
      if ((x + z) % 2 === 0)
        parts.push(box(1, 0.004, 1, "#ffffff", { pos: [-4.5 + x, 0.002, -3.5 + z] }));
  // かべの ポスター（左: ケースの 上／右: たなの 上）
  const left: [number, string, string][] = [
    [-2.6, "#ff8a3d", "#ffffff"],
    [-1.4, "#59b35a", "#fff3b8"],
    [-0.2, "#e8453c", "#ffd23f"],
    [1.5, "#3f8fd8", "#ffd23f"],
  ];
  for (const [z, bg, ac] of left)
    parts.push(...put(poster(0.9, 0.4, bg, ac), [-4.98, 2.72, z], Math.PI / 2));
  const right: [number, string, string][] = [
    [-1.8, "#a35bd0", "#ffd23f"],
    [-0.5, "#2f9c8f", "#ffffff"],
    [0.8, "#f06aa2", "#fff3b8"],
  ];
  for (const [z, bg, ac] of right)
    parts.push(...put(poster(0.9, 0.36, bg, ac), [4.975, 2.76, z], -Math.PI / 2));
  // 天井から 下げる 案内の 板（字の 無い 色の 板）
  GONDOLA_X.forEach((x, i) => {
    parts.push(
      box(0.9, 0.26, 0.03, i === 0 ? "#3f8fd8" : "#59b35a", { pos: [x, 2.62, -0.5] }),
      box(0.7, 0.06, 0.04, "#ffffff", { pos: [x, 2.66, -0.5] }),
      cyl(0.006, 0.26, STEEL, { pos: [x - 0.38, 2.87, -0.5] }),
      cyl(0.006, 0.26, STEEL, { pos: [x + 0.38, 2.87, -0.5] }),
    );
  });
  parts.push(
    ...GONDOLA_X.flatMap((x, i) => gondola(x, i)),
    ...fridges(),
    ...chilledCase(),
    ...checkout(),
    ...front(),
  );
  return merge(parts);
}

/** 光る 部品（天井の 明かり・冷蔵庫と ケースの 中の 明かり）。 */
export function lightGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [-2.6, -0.7, 1.2, 3.0])
    for (const x of [-3.6, -1.2, 1.2, 3.6])
      parts.push(box(1.7, 0.03, 0.24, "#ffffff", { pos: [x, WALL_H - 0.015, z] }));
  for (let d = 0; d <= FRIDGE_DOORS; d += 1)
    parts.push(
      box(0.025, 1.7, 0.02, "#ffffff", {
        pos: [FRIDGE_X0 + d * FRIDGE_DOOR_W, 1.1, FRIDGE_FRONT_Z - 0.06],
      }),
    );
  const len = CASE_Z1 - CASE_Z0 - 0.1;
  const zc = (CASE_Z0 + CASE_Z1) / 2;
  parts.push(box(0.05, 0.02, len, "#ffffff", { pos: [-4.32, 1.925, zc] }));
  return merge(parts);
}

/** 温かい 食べ物の ケースの 明かり（オレンジ色）。 */
export function warmLightGeometry(): THREE.BufferGeometry {
  return merge([
    box(0.4, 0.015, 0.56, "#ffb347", { pos: [COUNTER_X, COUNTER_Y + 0.555, HOT_CASE_Z] }),
  ]);
}

/** 自動ドアの 1まい（わく。まん中が x=0、下が y=0）。 */
export function doorLeafGeometry(): THREE.BufferGeometry {
  const w = DOOR_LEAF_W;
  const h = DOOR_H;
  return merge([
    box(0.05, h, 0.04, STEEL, { pos: [-w / 2 + 0.025, h / 2, 0] }),
    box(0.05, h, 0.04, STEEL, { pos: [w / 2 - 0.025, h / 2, 0] }),
    box(w, 0.06, 0.04, STEEL, { pos: [0, h - 0.03, 0] }),
    box(w, 0.12, 0.04, STEEL, { pos: [0, 0.06, 0] }),
    // 目の 高さの しるし（ガラスに 気づく ための 帯。字は 無い）
    box(w - 0.1, 0.07, 0.012, BRAND, { pos: [0, 1.25, 0] }),
    box(w - 0.1, 0.02, 0.012, BRAND_SUB, { pos: [0, 1.31, 0] }),
  ]);
}

/** 窓の 外（日が しずんだ すぐ あとの 道。1日目の 退勤の あと。空の 下の 方が まだ 夕焼けの 色・ビルの 明かり・街灯）。 */
export function drawNightStreet(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.74);
  sky.addColorStop(0, "#16204a");
  sky.addColorStop(0.45, "#3b3f84");
  sky.addColorStop(0.8, "#a1648f");
  sky.addColorStop(1, "#f0a067");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 40; i += 1) {
    const x = ((i * 197) % 1000) / 1000;
    const y = ((i * 331) % 300) / 1000;
    ctx.fillRect(x * w, y * h, h * 0.008, h * 0.008);
  }
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath();
  ctx.arc(w * 0.12, h * 0.14, h * 0.05, 0, Math.PI * 2);
  ctx.fill();
  // ビル（かげ）と 窓の 明かり
  const ground = h * 0.74;
  for (let i = 0; i < 16; i += 1) {
    const bw = w * (0.05 + ((i * 7) % 4) * 0.008);
    const bh = h * (0.22 + ((i * 5) % 6) * 0.07);
    const x = i * w * 0.064 - w * 0.01;
    ctx.fillStyle = i % 2 === 0 ? "#10173a" : "#1a2250";
    ctx.fillRect(x, ground - bh, bw, bh);
    const rows = Math.floor(bh / (h * 0.06));
    for (let r = 0; r < rows; r += 1)
      for (let c = 0; c < 3; c += 1) {
        if ((i * 3 + r * 5 + c * 7) % 4 === 0) continue;
        ctx.fillStyle = (i + r + c) % 5 === 0 ? "#ffb86b" : "#ffe08a";
        ctx.fillRect(
          x + bw * (0.16 + c * 0.27),
          ground - bh + h * 0.03 + r * h * 0.06,
          bw * 0.16,
          h * 0.028,
        );
      }
  }
  // 道と 歩道（店の 明かりが もれて、手前は 明るい）
  ctx.fillStyle = "#2b3046";
  ctx.fillRect(0, ground, w, h - ground);
  const spill = ctx.createLinearGradient(0, ground, 0, h);
  spill.addColorStop(0, "rgba(255,255,255,0)");
  spill.addColorStop(1, "rgba(235,245,255,0.5)");
  ctx.fillStyle = spill;
  ctx.fillRect(0, ground, w, h - ground);
  ctx.fillStyle = "#e9edf1";
  for (let i = 0; i < 12; i += 1)
    ctx.fillRect(i * w * 0.09 + w * 0.01, h * 0.83, w * 0.045, h * 0.012);
  // 街灯（3本）
  for (const fx of [0.2, 0.52, 0.86]) {
    const x = fx * w;
    ctx.fillStyle = "#59617a";
    ctx.fillRect(x - h * 0.006, h * 0.36, h * 0.012, ground - h * 0.36 + h * 0.04);
    const glow = ctx.createRadialGradient(x, h * 0.36, 0, x, h * 0.36, h * 0.2);
    glow.addColorStop(0, "rgba(255,240,190,0.95)");
    glow.addColorStop(0.2, "rgba(255,230,160,0.4)");
    glow.addColorStop(1, "rgba(255,230,160,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - h * 0.2, h * 0.16, h * 0.4, h * 0.4);
  }
}

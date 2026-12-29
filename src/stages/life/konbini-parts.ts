import * as THREE from "three";
import { artBand, artPart, mergeArt } from "@/factory/art-parts";
import { block, box, cyl, merge, paint, ring, shade } from "@/factory/kit";
import { useSettings } from "@/lib/store";
import type { Rect, V3 } from "@/three/layout";

/**
 * コンビニの 3D の 形（KonbiniScene が 使う）。polyfork には コンビニの 中の 部品（たな・冷蔵の ケース・レジ）が
 * 無いので、工場の 道具（箱・円柱）で 作る。たなの 商品は、決まった 乱数で ならべる（毎回 同じ ならび）。
 * 店の 色は 明るい 空色と 若草色の 線（白い 店に 青と みどり。明るい 感じ）。セブン-イレブンの 色の 組み合わせ
 * （白地に オレンジ・緑・赤の 帯）に しない。実在の 店の 名前・ロゴは 使わない（docs/design/12_1日目の流れ.md §1-9）。
 * 電子レンジ・ATM・リサイクルの 箱・おにぎり・からあげは 日本の 3D 素材（KonbiniScene が JpProp で 置く。
 * docs/design/12_日本の3D素材.md §10）。たな・冷蔵の ケース・飲み物の 冷蔵庫・レジの 台は 合う 素材が 無いので 工場の 形。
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
/** 店員は 台の 中の 高い 床に 立つ（0 だと、レジの 台に かくれて 顔が 見えない）。 */
export const CLERK_POS: V3 = [4.15, 0.32, -0.3];
export const MICROWAVE_POS: V3 = [4.72, 0.97, -1.9];
export const HOT_CASE_Z = 0.8;
/** ATM（右の 手前の すみ。-x を 向く。日本の 素材 konbini/atm）。当たりは KONBINI_BLOCKS の ATM。 */
export const ATM_POS: V3 = [4.65, 0, 3.0];

/** 温かい ケースの 下の 段の からあげ（日本の 素材 food/karaage。10こ。y は 段の 上の 面）。 */
export const HOT_KARAAGE: { p: V3; r: number; s: number }[] = Array.from({ length: 10 }, (_, i) => {
  const k = Math.floor(i / 2);
  const back = i % 2 === 1;
  return {
    p: [
      COUNTER_X + (back ? 0.03 : -0.09),
      COUNTER_Y + 0.06,
      HOT_CASE_Z - 0.22 + k * 0.11 + (back ? 0.03 : 0),
    ],
    r: i * 1.3,
    s: 1.35,
  };
});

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
/** かべ（あたたかい クリーム）。 */
const WALL = "#fbf9f3";
const PANEL = "#f1f4f7";
const STEEL = "#e2e6e9";
const DARK = "#3b4350";
/** 店の 色（看板・制服・線）。KonbiniScene の 看板と 札も これを 使う。 */
export const BRAND = "#2f8fd6";
/** 店の 2つ目の 色（看板の 下の 線・かべの 細い 線）。 */
export const BRAND_SUB = "#6cc04a";
/** 看板の 地の 色（白い 字が 読める こい 青）。 */
export const BRAND_DARK = "#1f6fb4";
/** 包みの 絵（mise-goods）の ますごとの 地の 色。箱の 横と 上は この 色に なる。 */
const GOODS_COLOR = [
  ...["#ffc83d", "#f58a3c", "#f7a5b4", "#7cc268", "#b9a0e6", "#8fd0ee", "#a8704d", "#f3dfb4"],
  ...["#6fb1e6", "#e65a4f", "#f9bccb", "#a9d487", "#9adbe3", "#f6b14a", "#f4877a", "#ffe08c"],
  ...["#d8453c", "#3f86c6", "#3f8a5a", "#c98a2e", "#ffffff", "#e9d3ae", "#cfe5a6", "#c9a27c"],
  ...["#6cb8ec", "#bfe07a", "#fbc9d8", "#a7e0dc", "#cfe9f7", "#cdb8ea", "#ffd59a", "#ffd98f"],
];
/** 飲み物の 絵（mise-drinks）の ますごとの 中身の 色と、ふたの 色。 */
const DRINK_COLOR: [string, string][] = [
  ["#a9cf62", "#3f8a4a"],
  ["#d29a4a", "#ffffff"],
  ["#6b4330", "#5f3a28"],
  ["#dff1fa", "#2f86c8"],
  ["#ffb04a", "#ef8a2c"],
  ["#a57cd0", "#ffffff"],
  ["#ffe873", "#e3b51f"],
  ["#f58f9c", "#ffffff"],
  ["#f9bccd", "#ea7a9c"],
  ["#fbf6ea", "#3f8fd8"],
  ["#8f82cf", "#7464bd"],
  ["#a6e6c0", "#2fa56a"],
  ["#d6ecf9", "#2f78c8"],
  ["#f7a48c", "#d8452f"],
  ["#f6d989", "#e0982c"],
  ["#b9604a", "#ffffff"],
];
/** 商品の 種類ごとに 使う ます。 */
const CELLS = {
  bag: [0, 1, 2, 3, 4, 5, 6, 7, 30],
  box: [8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23],
  small: [4, 6, 9, 10, 11, 15],
  cup: [16, 17, 18, 19],
  care: [24, 25, 26, 27, 28, 29, 31],
  bottle: [0, 1, 2, 3, 4, 5, 6, 8, 12, 14],
  can: [2, 7, 10, 11, 13, 15, 4, 6],
  carton: [9, 9, 13, 6, 9, 8],
  yogurt: [8, 9, 10, 4, 6, 13],
} as const;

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
/** care は 日用品（洗剤・ティッシュ）、med は 薬の 箱、yogurt は ヨーグルトや ゼリーの 小さい カップ。 */
export type Kind =
  "box" | "bag" | "cup" | "bottle" | "can" | "small" | "carton" | "mag" | "care" | "med" | "yogurt";

/**
 * たなの 1段ぶんの 商品。ここでは「左から 右へ x 0〜len に ならび、手前（+z）を 向く」形で 作る。
 * 同じ 商品を 2〜3こ ならべて（本物の 店の ならべ方）、すき間なく つめる。前の 面は 包みの 絵（art-parts.tsx）
 * なので、まとめる ときは mergeArt を 使い、場面に PartsArt を 置く。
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
  let last = -1;
  for (let guard = 0; x < len - 0.05 && guard < 200; guard += 1) {
    const cells: readonly number[] =
      kind === "mag" ? [0, 1, 2, 3, 4, 5, 7] : kind === "med" ? ALL_MED : CELLS[kind];
    let cell = pick(r, cells);
    if (cell === last) cell = cells[(cells.indexOf(cell) + 1) % cells.length]!;
    last = cell;
    const n = kind === "mag" ? 1 : 2 + Math.floor(r() * 2);
    const hk = 0.72 + r() * 0.28;
    const wk = r();
    for (let i = 0; i < n; i += 1) {
      const before = out.length;
      const made = item(kind, x, cell, hk, wk, maxH, depth, out);
      if (x + made > len) {
        // はみ出した 分は 取りのぞく
        out.length = before;
        x = len;
        break;
      }
      x += made + 0.006;
    }
    x += 0.008;
  }
  return out;
}
const ALL_MED = Array.from({ length: 24 }, (_, i) => i);

/** 商品を 1こ 足す。もどす 値は 使った 幅。 */
function item(
  kind: Kind,
  x: number,
  cell: number,
  hk: number,
  wk: number,
  maxH: number,
  depth: number,
  out: THREE.BufferGeometry[],
): number {
  const pack = (w: number, h: number, sheet: "mise-goods" | "mise-medicine", c: string, y = 0) => {
    out.push(
      block(w, h, depth, c, { pos: [x + w / 2, y, -depth / 2], round: 0.01, surf: null }),
      artPart(sheet, { at: [x + w / 2, y + h / 2, 0.002], size: [w - 0.008, h - 0.01], cell }),
    );
    return w;
  };
  const color = GOODS_COLOR[cell] ?? "#ffffff";
  switch (kind) {
    case "box":
      return pack(0.12 + wk * 0.06, maxH * hk, "mise-goods", color);
    case "care":
      return pack(0.13 + wk * 0.05, maxH * (0.8 + hk * 0.2), "mise-goods", color);
    case "small":
      return pack(0.075 + wk * 0.03, Math.min(maxH, 0.085 + hk * 0.045), "mise-goods", color);
    case "med": {
      // 小さい 箱は 2だんに 重ねる
      const w = 0.125 + wk * 0.05;
      const h = Math.min(maxH / 2, w * 0.98);
      pack(w, h, "mise-medicine", "#f6f8fa", h);
      return pack(w, h, "mise-medicine", "#f6f8fa");
    }
    case "yogurt": {
      const rr = 0.044;
      const cx = x + rr;
      const [, lid] = DRINK_COLOR[cell]!;
      out.push(
        cup(rr, rr * 0.8, 0.078, "#fffdf6", [cx, 0, -rr], 10),
        cup(rr, rr * 0.8, 0.078, "#fffdf6", [cx, 0, -rr - 0.1], 6),
        cup(rr * 1.06, rr * 1.06, 0.007, lid, [cx, 0.078, -rr], 10),
        cup(rr * 1.06, rr * 1.06, 0.007, lid, [cx, 0.078, -rr - 0.1], 6),
        artBand("mise-drinks", cell, rr * 0.82, 0.076, [cx, 0.001, -rr + 0.0005], rr * 1.01),
      );
      return rr * 2;
    }
    case "bag": {
      // ふくろ（上と 下の とじた 所だけ うすい）
      const w = 0.16 + wk * 0.03;
      const h = maxH * (0.82 + hk * 0.18);
      out.push(
        block(w * 0.94, h * 0.86, depth, color, {
          pos: [x + w / 2, h * 0.05, -depth / 2],
          round: 0.02,
          surf: null,
        }),
        artPart("mise-goods", { at: [x + w / 2, h / 2, 0.003], size: [w, h], cell }),
      );
      return w;
    }
    case "mag": {
      const w = 0.2;
      const h = 0.27;
      out.push(
        box(w, h, 0.012, "#fffdf6", { pos: [x + w / 2, h / 2, -0.04], rot: [-0.28, 0, 0] }),
        artPart("mise-civic", {
          at: [x + w / 2, h / 2 + 0.002, -0.033],
          size: [w, h],
          pitch: -0.28,
          cell,
        }),
      );
      return w;
    }
    case "carton": {
      // 屋根の 形の 紙パック（牛乳・ジュース）
      const w = 0.078;
      const h = Math.min(maxH, 0.2);
      const roof = new THREE.CylinderGeometry(w, w, w, 3).rotateZ(Math.PI / 2);
      roof.rotateX(-Math.PI / 2).computeBoundingBox();
      const b = roof.boundingBox!;
      roof.scale(1, (h * 0.2) / (b.max.y - b.min.y), (w * 0.98) / (b.max.z - b.min.z));
      roof.computeBoundingBox();
      roof.translate(x + w / 2, h * 0.78 - roof.boundingBox!.min.y, -w / 2);
      out.push(
        block(w, h * 0.78, w, "#fdfdfd", { pos: [x + w / 2, 0, -w / 2], round: 0 }),
        paint(roof, "#eef3f6"),
        artPart("mise-drinks", {
          at: [x + w / 2, h * 0.39, 0.002],
          size: [w, h * 0.76],
          cell,
          crop: [0.24, 0, 0.76, 1],
        }),
      );
      return w;
    }
    case "cup": {
      const rr = 0.058;
      const h = 0.118;
      const cx = x + rr;
      out.push(
        cup(rr, rr * 0.78, h, "#fffaf0", [cx, 0, -rr - 0.12], 8),
        cup(rr, rr * 0.78, h, "#fffaf0", [cx, 0, -rr], 10),
        cup(rr * 1.05, rr * 1.05, 0.01, color, [cx, h, -rr], 10),
        cup(rr * 1.05, rr * 1.05, 0.01, color, [cx, h, -rr - 0.12], 8),
        artBand("mise-goods", cell, rr * 0.79, h, [cx, 0, -rr + 0.001], rr * 1.01),
      );
      return rr * 2;
    }
    case "can": {
      const rr = 0.033;
      const [liquid] = DRINK_COLOR[cell]!;
      const h = 0.122;
      out.push(
        cyl(rr, h, liquid, { pos: [x + rr, h / 2, -rr - 0.07] }, 6),
        cyl(rr, h, liquid, { pos: [x + rr, h / 2, -rr] }, 8),
        cyl(rr * 0.9, 0.006, "#dfe6ec", { pos: [x + rr, h + 0.002, -rr] }, 8),
        artBand("mise-drinks", cell, rr * 1.02, h * 0.94, [x + rr, h * 0.03, -rr]),
      );
      return rr * 2;
    }
    case "bottle": {
      const rr = 0.037;
      const h = Math.min(maxH, 0.23);
      const cx = x + rr;
      const [liquid, cap] = DRINK_COLOR[cell]!;
      const body = new THREE.LatheGeometry(
        [
          [rr * 0.94, 0],
          [rr, h * 0.05],
          [rr, h * 0.62],
          [rr * 0.42, h * 0.86],
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        8,
      );
      out.push(
        paint(body, liquid).translate(cx, 0, -rr),
        cup(rr * 0.45, rr * 0.45, h * 0.12, cap, [cx, h * 0.85, -rr], 6),
        artBand("mise-drinks", cell, rr * 1.03, h * 0.36, [cx, h * 0.18, -rr]),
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

// ── ポスター（poster は 病院の 場面 clinic-parts.ts が 使う） ──
export function poster(w: number, h: number, bg: string, accent: string): THREE.BufferGeometry[] {
  return [
    box(w, h, 0.012, bg),
    box(w * 0.86, h * 0.2, 0.006, "#ffffff", { pos: [0, h * 0.26, 0.008] }),
    box(w * 0.5, h * 0.34, 0.006, accent, { pos: [-w * 0.16, -h * 0.14, 0.008] }),
    box(w * 0.22, h * 0.22, 0.006, "#ffffff", { pos: [w * 0.28, -h * 0.18, 0.008] }),
  ];
}

/** 入口の 足ふきマット（床の 絵 LifeFinish より 少し 上。ふちの ゴムと、毛の ある 面）。 */
export function doorMat(
  x: number,
  z: number,
  w: number,
  d: number,
  color: string,
): THREE.BufferGeometry[] {
  return [
    box(w, 0.02, d, shade(color, 0.72), { pos: [x, 0.01, z], surf: null }),
    box(w - 0.12, 0.024, d - 0.12, color, { pos: [x, 0.012, z], surf: "carpet" }),
  ];
}

/** 売り場の 絵（mise-posters）を 白い ふちの 板に はる。back を 書くと うらにも はる（たなの 上に 立つ 板）。 */
export function shopPoster(
  w: number,
  h: number,
  cell: number,
  back?: number,
): THREE.BufferGeometry[] {
  return [
    box(w + 0.03, h + 0.03, 0.016, "#fffaf0", { surf: null }),
    artPart("mise-posters", { at: [0, 0, 0.011], size: [w, h], cell }),
    ...(back === undefined
      ? []
      : [artPart("mise-posters", { at: [0, 0, -0.011], size: [w, h], yaw: Math.PI, cell: back })]),
  ];
}
/** 役所・銀行の かべの たて長の 絵（mise-civic）を 木の がくに 入れる。 */
export function civicPoster(w: number, h: number, cell: number): THREE.BufferGeometry[] {
  return [
    box(w + 0.05, h + 0.05, 0.024, "#d9ab74", { surf: null }),
    artPart("mise-civic", { at: [0, 0, 0.0145], size: [w, h], cell }),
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

/** たなの 上の 低い 木の 箱（パン・みかん・りんご）。高さは 15cm まで（アップの カメラを さえぎらない）。 */
function topBaskets(cx: number, index: number): THREE.BufferGeometry[] {
  const low = useSettings.getState().quality === "low";
  const out: THREE.BufferGeometry[] = [];
  const fills = [
    ["#e0a255", "#f6a13a", "#d98f45"],
    ["#e2574a", "#e0a255", "#f6c445"],
  ][index % 2]!;
  fills.forEach((c, i) => {
    const z = GONDOLA_Z1 - 0.95 - i * 0.92;
    out.push(
      box(0.62, 0.02, 0.62, "#c99b62", { pos: [cx, 1.43, z] }),
      ...[-1, 1].flatMap((s) => [
        box(0.62, 0.07, 0.022, "#dcb27a", { pos: [cx, 1.46, z + s * 0.3], round: 0 }),
        box(0.022, 0.07, 0.62, "#dcb27a", { pos: [cx + s * 0.3, 1.46, z], round: 0 }),
      ]),
    );
    const n = low ? 3 : 4;
    const step = 0.52 / n;
    for (let a = 0; a < n; a += 1)
      for (let b = 0; b < n; b += 1) {
        const g = new THREE.SphereGeometry(step * 0.52, low ? 6 : 9, low ? 4 : 6);
        g.scale(1, 0.82, 1);
        g.translate(
          cx - 0.26 + step * (a + 0.5),
          1.485 + ((a * 3 + b) % 2) * 0.006,
          z - 0.26 + step * (b + 0.5),
        );
        out.push(paint(g, shade(c, 0.94 + ((a + b * 2) % 3) * 0.06)));
      }
  });
  return out;
}

function gondola(cx: number, index: number): THREE.BufferGeometry[] {
  const len = GONDOLA_Z1 - GONDOLA_Z0;
  const zc = (GONDOLA_Z0 + GONDOLA_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(0.9, 0.1, len, STEEL, { pos: [cx, 0, zc] }),
    box(0.04, 1.3, len, PANEL, { pos: [cx, 0.75, zc] }),
    // 上の 板は 明るい 木（ふちは 白）。小さい 木の 箱に、パンと くだものを ならべる
    box(0.9, 0.03, len, WHITE, { pos: [cx, 1.396, zc] }),
    box(0.84, 0.014, len - 0.06, "#ecca97", { pos: [cx, 1.412, zc], surf: "wood" }),
    ...topBaskets(cx, index),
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
    // 上の 売り場の 絵（字は 無い）
    ...put(shopPoster(0.86, 0.36, index === 0 ? 4 : 2, index === 0 ? 0 : 3), [cx, 1.62, ez + 0.04]),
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
  const posters: [number, number][] = [
    [-3.6, 3],
    [-2.55, 4],
    [1.4, 1],
    [2.45, 0],
  ];
  for (const [x, cell] of posters)
    parts.push(...put(shopPoster(0.96, 0.48, cell), [x, 2.64, -3.34]));
  return parts;
}

/** ガラスの ななめの 光（すける ガラスの 上に 重ねると、そこだけ 白く 見える）。まん中が 原点、+z を 向く。 */
export function glint(w: number, h: number): THREE.BufferGeometry[] {
  const lean = h * 0.32;
  return [
    [-0.18, 0.16],
    [0.1, 0.05],
  ].map(([at, wide]) => {
    const x = w * at!;
    const d = w * wide!;
    const g = new THREE.BufferGeometry();
    const quad = [
      [x - lean / 2, -h / 2],
      [x - lean / 2 + d, -h / 2],
      [x + lean / 2 + d, h / 2],
      [x + lean / 2, h / 2],
    ].map(([px, py]) => [Math.max(-w / 2, Math.min(w / 2, px!)), py!, 0]);
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [0, 1, 2, 0, 2, 3].flatMap((i) => quad[i]!),
        3,
      ),
    );
    g.computeVertexNormals();
    return paint(g, "#ffffff");
  });
}

/** 冷蔵庫の ガラスの ドア（すける 素材で 出す）。 */
export function fridgeGlassGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let d = 0; d < FRIDGE_DOORS; d += 1) {
    const cx = FRIDGE_X0 + d * FRIDGE_DOOR_W + FRIDGE_DOOR_W / 2;
    parts.push(box(0.99, 1.7, 0.012, "#ffffff", { pos: [cx, 1.1, FRIDGE_FRONT_Z] }));
    for (const dz of [0.012, 0.016])
      parts.push(...put(glint(0.93, 1.66), [cx, 1.1, FRIDGE_FRONT_Z + dz]));
  }
  // 温かい 食べ物の ケースの ガラス（客の 側と 入口の 側）
  parts.push(
    box(0.49, 0.5, 0.012, "#fffbe5", { pos: [COUNTER_X, COUNTER_Y + 0.31, HOT_CASE_Z + 0.31] }),
    box(0.012, 0.5, 0.6, "#ffffff", { pos: [COUNTER_X - 0.25, COUNTER_Y + 0.31, HOT_CASE_Z] }),
    ...put(glint(0.46, 0.48), [COUNTER_X, COUNTER_Y + 0.31, HOT_CASE_Z + 0.32]),
    ...put(glint(0.58, 0.48), [COUNTER_X - 0.26, COUNTER_Y + 0.31, HOT_CASE_Z], -Math.PI / 2),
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
    ...put(stockRow(3.7, "yogurt", 705, 0.2), [-4.56, 0.4, CASE_Z1 - 0.06], Math.PI / 2),
  );
  // 選べる 商品の 列の おく（z -3.25〜-2.45）: デザートと 小さい 商品
  parts.push(
    ...put(stockRow(0.82, "yogurt", 711), [-4.42, CASE_SHELF_Y[1], -2.43], Math.PI / 2),
    ...put(stockRow(0.82, "small", 712, 0.12, 0.2), [-4.42, CASE_SHELF_Y[0], -2.43], Math.PI / 2),
    ...put(stockRow(0.82, "box", 713, 0.2, 0.18), [-4.66, CASE_SHELF_Y[0], -2.43], Math.PI / 2),
  );
  return parts;
}

// ── レジの 台・うしろの たな・温かい 食べ物の ケース（電子レンジは 日本の 素材。KonbiniScene） ──
function hotCase(): THREE.BufferGeometry[] {
  const x = COUNTER_X;
  const y = COUNTER_Y;
  const z = HOT_CASE_Z;
  const parts: THREE.BufferGeometry[] = [
    box(0.52, 0.06, 0.66, "#ffe2ae", { pos: [x, y + 0.03, z] }),
    // 屋根（明るい 金属。店の 色の 線）
    box(0.54, 0.075, 0.68, "#f6f8fa", { pos: [x, y + 0.6, z], round: 0.03 }),
    box(0.56, 0.018, 0.7, BRAND, { pos: [x, y + 0.575, z] }),
    box(0.02, 0.5, 0.64, "#ffcf83", { pos: [x + 0.24, y + 0.31, z] }),
    box(0.5, 0.5, 0.02, "#ffc97a", { pos: [x, y + 0.31, z - 0.31], surf: null }),
    ...[-0.31, 0.31].map((dz) =>
      box(0.022, 0.5, 0.022, STEEL, { pos: [x - 0.24, y + 0.31, z + dz] }),
    ),
    box(0.44, 0.014, 0.58, "#ffe3b0", { pos: [x, y + 0.2, z] }),
    box(0.44, 0.014, 0.58, "#ffe3b0", { pos: [x, y + 0.39, z] }),
  ];
  // 下: からあげ（日本の 素材。HOT_KARAAGE を KonbiniScene が 置く）／中: フライドチキン／上: 肉まん
  // （札は KonbiniScene の HotCaseSign。上から 順に 同じ ならび）
  for (let i = 0; i < 4; i += 1) {
    const zz = z - 0.21 + i * 0.14;
    for (const [dx, k] of [
      [-0.13, 0],
      [0.03, 1],
    ] as const) {
      const dz = k * 0.02;
      parts.push(
        blob(0.062, 0.03, 0.05, i % 2 === k ? "#dda04a" : "#cf8f36", [x + dx, y + 0.236, zz + dz]),
        blob(0.028, 0.02, 0.026, "#e8b45f", [x + dx - 0.02, y + 0.25, zz + dz + 0.02]),
        blob(0.062, 0.05, 0.062, "#fff8ec", [x + dx, y + 0.44, zz + dz]),
        blob(0.016, 0.012, 0.016, "#f3e2c8", [x + dx, y + 0.49, zz + dz]),
      );
    }
  }
  return parts;
}

function checkout(): THREE.BufferGeometry[] {
  const len = COUNTER_Z1 - COUNTER_Z0;
  const zc = (COUNTER_Z0 + COUNTER_Z1) / 2;
  const fx = COUNTER_X - 0.3;
  const parts: THREE.BufferGeometry[] = [
    // 台
    block(0.6, COUNTER_Y - 0.04, len, "#e8c999", { pos: [COUNTER_X, 0, zc], surf: "wood" }),
    box(0.68, 0.04, len + 0.04, "#f7efe2", { pos: [COUNTER_X, COUNTER_Y - 0.02, zc] }),
    box(0.012, 0.16, len, BRAND, { pos: [fx - 0.004, 0.72, zc] }),
    box(0.012, 0.04, len, BRAND_SUB, { pos: [fx - 0.005, 0.6, zc] }),
    block(0.62, 0.08, len, STEEL, { pos: [COUNTER_X, 0, zc] }),
    // 店員の 足もとの 段（台の 上に 顔が 出る ように。床と 同じ 色）
    block(1.0, CLERK_POS[1], len, "#f3eadd", {
      pos: [COUNTER_X + 0.82, 0, zc],
      surf: "stone",
    }),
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
    box(0.03, 0.95, len, "#dcb27c", { pos: [4.985, 1.9, zc], surf: "wood" }),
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
  return [...parts, ...hotCase()];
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
    ...doorMat(DOOR_X, 3.35, 1.7, 0.9, "#5f9682"),
  ];
  for (const x of [-4.97, -3.35, -1.7, -0.05, DOOR_X - 0.9, DOOR_X + 0.9, 4.97])
    parts.push(box(0.07, 2.6, 0.08, STEEL, { pos: [x, 1.3, z] }));
  // 窓の ポスター（店の 中を 向く）
  const posters: [number, number][] = [
    [-4.15, 1],
    [-2.5, 3],
    [-0.9, 2],
    [4.2, 0],
  ];
  for (const [x, cell] of posters)
    parts.push(...put(shopPoster(0.94, 0.47, cell), [x, 2.2, z - 0.05], Math.PI));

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

  // ATM（右の 手前の すみ）は 日本の 素材（KonbiniScene の ATM_POS）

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
    // 床（タイルの 目は shop-floor.ts）・天井・かべ
    box(ROOM_W, 0.1, ROOM_D, "#e9ddcc", { pos: [0, -0.05, 0], surf: "stone" }),
    box(ROOM_W, 0.1, ROOM_D, "#fffaf0", { pos: [0, WALL_H + 0.05, 0], surf: null }),
    box(ROOM_W, WALL_H, 0.2, WALL, { pos: [0, WALL_H / 2, -4.1] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [-5.1, WALL_H / 2, 0] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [5.1, WALL_H / 2, 0] }),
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
    ...[
      [2.4, 2.1],
      [-2.4, -1.65],
    ].flatMap(([x, z]) => [
      cyl(0.075, 0.03, "#ffffff", { pos: [x!, WALL_H - 0.015, z!] }, 14),
      paint(new THREE.SphereGeometry(0.055, 14, 7), "#7d879a").translate(x!, WALL_H - 0.035, z!),
    ]),
    // 天井の 板の つぎ目（60cm）
    ...Array.from({ length: 15 }, (_, i) =>
      box(0.012, 0.004, ROOM_D, "#dfe5ea", { pos: [-4.2 + i * 0.6, WALL_H - 0.002, 0] }),
    ),
    ...Array.from({ length: 12 }, (_, i) =>
      box(ROOM_W, 0.004, 0.012, "#dfe5ea", { pos: [0, WALL_H - 0.002, -3.3 + i * 0.6] }),
    ),
  ];
  // かべの ポスター（左: ケースの 上／右: たなの 上）
  for (const [z, cell] of [
    [-2.6, 7],
    [-1.4, 0],
    [-0.2, 2],
    [1.5, 5],
  ] as const)
    parts.push(...put(shopPoster(0.92, 0.42, cell), [-4.98, 2.73, z], Math.PI / 2));
  for (const [z, cell] of [
    [-1.8, 3],
    [-0.5, 1],
    [0.8, 4],
  ] as const)
    parts.push(...put(shopPoster(0.88, 0.4, cell), [4.975, 2.77, z], -Math.PI / 2));
  // 天井から 下げる 板は 置かない（入口から 見て、おくの かべの 店の 名前の 札を かくす）
  parts.push(
    ...GONDOLA_X.flatMap((x, i) => gondola(x, i)),
    ...fridges(),
    ...chilledCase(),
    ...checkout(),
    ...front(),
  );
  return mergeArt(parts);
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

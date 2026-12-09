import * as THREE from "three";
import { block, box, cyl, merge } from "@/factory/kit";
import { plant, poster, put, stockRow } from "@/stages/life/konbini-parts";
import type { Rect, V3 } from "@/three/layout";

/**
 * ドラッグストアの 3D の 形（DrugstoreScene が 使う）。docs/design/08_ランチと飲み会.md §5-1。
 * コンビニ（konbini-parts.ts）の 道具（たなの 商品を ならべる stockRow・ポスター）と、
 * スーパー（supermarket-parts.ts）の 自動ドア・窓の 外の 絵を 使い回し、工場の 道具（箱・円柱）で 作る。
 * 新しい polyfork の モデルは 足して いない。店の 色（みどりと 白）は、どの 会社の 店とも ちがう 色に した。
 *
 * 部屋: x -5〜5・z -4〜4・高さ 3。入口は 手前（+z）の ガラスの かべの 右。
 *   おくの 左 = 風邪薬の たな／おくの 右 = 薬剤師さんの カウンター（薬の 相談と レジ）
 *   左の かべ = 日用品の たな／まん中 = 商品の たな 1つ／右の かべ = 飲み物の れいぞうこ／入口の 横 = マスクの 台
 */

// ── 場所 ──
export const ROOM_W = 10;
export const ROOM_D = 8;
export const WALL_H = 3.0;
export const FRONT_Z = 4.0;

/** 入口の 自動ドア（手前の かべの 右）。 */
export const DOOR_X = 2.8;
export const DOOR_Z = 3.95;

/** 風邪薬の たな（おくの かべの 左。+z を 向く）。 */
const MED_X0 = -4.6;
const MED_X1 = -0.6;
export const MED_FRONT_Z = -3.55;
const MED_SHELF_Y = [0.35, 0.75, 1.15, 1.55];
/** 選ぶ 風邪薬の 箱（まん中の 段の まん中）。 */
export const KAZE_X = -2.6;
export const KAZE_Y = MED_SHELF_Y[2]!;

/** 薬剤師さんの カウンター（x の 向きに 長い。客は +z の 側）。 */
const COUNTER_X0 = 1.0;
const COUNTER_X1 = 4.2;
export const COUNTER_Z = -2.6;
export const COUNTER_Y = 0.82;
/** 薬剤師さんは カウンターの おくの 一段 高い 床に 立つ（客から 顔が よく 見える）。 */
export const PHARMACIST_POS: V3 = [2.6, 0.24, -3.15];
/** カウンターの 上に 置く 箱（読む 場面）。 */
export const BOX_POS: V3 = [1.6, COUNTER_Y, -2.45];
/** 客の 画面（金額が 出る。+z を 向く）。 */
export const REGI_SCREEN: V3 = [3.65, COUNTER_Y + 0.33, -2.33];

/** マスクの 台（入口を 入った 左）。 */
export const MASK_POS: V3 = [1.0, 0, 2.3];

/** まん中の たな（z の 向きに 長い）。 */
const GONDOLA_X = -1.4;
const GONDOLA_Z0 = -1.6;
const GONDOLA_Z1 = 1.3;
const GONDOLA_H = 1.45;

export const DRUG_WALK: Rect[] = [{ minX: -4.75, maxX: 4.75, minZ: -3.4, maxZ: 3.8 }];
export const DRUG_BLOCKS: Rect[] = [
  // 風邪薬の たな
  { minX: -5, maxX: MED_X1 + 0.05, minZ: -4, maxZ: MED_FRONT_Z + 0.05 },
  // カウンターと その おく
  { minX: COUNTER_X0 - 0.05, maxX: 5, minZ: -4, maxZ: COUNTER_Z + 0.35 },
  // 日用品の たな（左の かべ）
  { minX: -5, maxX: -4.35, minZ: -2.7, maxZ: 2.7 },
  // まん中の たな
  { minX: GONDOLA_X - 0.5, maxX: GONDOLA_X + 0.5, minZ: GONDOLA_Z0, maxZ: GONDOLA_Z1 + 0.35 },
  // マスクの 台
  {
    minX: MASK_POS[0] - 0.45,
    maxX: MASK_POS[0] + 0.45,
    minZ: MASK_POS[2] - 0.35,
    maxZ: MASK_POS[2] + 0.35,
  },
  // 飲み物の れいぞうこ
  { minX: 4.35, maxX: 5, minZ: -1.2, maxZ: 2.2 },
];

// ── 色 ──
// 地の 色: あたたかい 白（かべ・たな）・クリームの タイル（床）・明るい 木（カウンター）。さし色: やさしい ピンクと ミント。
const WHITE = "#fdfcf8";
const PANEL = "#f4f3ec";
const STEEL = "#dbd6cb";
const DARK = "#6a5041";
const SCREEN = "#5b4a6b";
/** 看板の 地の 色（こい みどりに 白い 字）。 */
export const BRAND = "#2f9a5e";
const MINT = "#8fd6b8";
const PINK = "#f6b8c8";
const WOOD = "#e6d3b3";
const FLOOR = "#efebde";
const FLOOR_TILE = "#fdfaf2";
const FLOOR_MINT = "#daf0e2";
const FLOOR_PINK = "#fdecec";
const CREAM = "#fffdf6";
/** 薬の 箱の 色（白と やさしい 色）。 */
const MED_COLORS = ["#ffffff", "#e8f3fb", "#fdecef", "#eef8ea", "#fff6dc", "#e9e6f7"];

// ── 薬の 箱 ──
/** たなに ならぶ 小さい 薬の 箱（左から 右へ。手前 +z を 向く）。 */
function medRow(len: number, seed: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  let x = 0.02;
  let i = 0;
  while (x < len - 0.12) {
    const w = 0.09 + ((seed + i * 7) % 4) * 0.02;
    const h = 0.12 + ((seed + i * 3) % 3) * 0.03;
    const c = MED_COLORS[(seed + i) % MED_COLORS.length]!;
    const band = ["#3f8fd8", "#e25868", "#2f9a5e", "#f0a020", "#7a5bc7"][(seed * 3 + i) % 5]!;
    for (let k = 0; k < 2; k += 1) {
      if (x + w > len) break;
      parts.push(
        block(w, h, 0.1, c, { pos: [x + w / 2, 0, -0.06] }),
        box(w * 0.98, h * 0.26, 0.004, band, { pos: [x + w / 2, h * 0.7, -0.008] }),
      );
      x += w + 0.01;
    }
    i += 1;
    x += 0.015;
  }
  return parts;
}

/** 選ぶ 風邪薬の 箱（青い 帯。下の 面が y=0・前は +z）。 */
export function kazeBoxGeometry(w = 0.17, h = 0.12, d = 0.06): THREE.BufferGeometry {
  return merge([
    block(w, h, d, "#ffffff"),
    box(w * 1.002, h * 0.34, d * 1.004, "#2f6fb0", { pos: [0, h * 0.83, 0] }),
    box(w * 1.002, h * 0.05, d * 1.004, "#ffd23f", { pos: [0, h * 0.635, 0] }),
  ]);
}

/** たなの 選ぶ 箱（同じ 箱を count こ ならべる。1つ 取ったら 3こ）。 */
export function kazeShelfGeometry(count = 4): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 4 - count; i < 4; i += 1) {
    const g = kazeBoxGeometry();
    g.translate(-0.27 + i * 0.18, 0, 0);
    parts.push(g);
  }
  return merge(parts);
}

/** 薬を 入れる 小さい 紙の 袋（下の 面が y=0）。 */
export function paperBagGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.2, 0.24, 0.1, "#f7f2e6"),
    box(0.2, 0.05, 0.102, BRAND, { pos: [0, 0.17, 0] }),
    box(0.06, 0.06, 0.104, "#ffffff", { pos: [0, 0.11, 0] }),
  ]);
}

// ── たな ──
function medicineWall(): THREE.BufferGeometry[] {
  const len = MED_X1 - MED_X0;
  const xc = (MED_X0 + MED_X1) / 2;
  const back = -3.95;
  const parts: THREE.BufferGeometry[] = [
    box(len, 2.0, 0.04, PANEL, { pos: [xc, 1.0, back + 0.02] }),
    block(len, 0.12, 0.42, STEEL, { pos: [xc, 0, back + 0.21] }),
    box(0.04, 2.0, 0.42, WHITE, { pos: [MED_X0, 1.0, back + 0.21] }),
    box(0.04, 2.0, 0.42, WHITE, { pos: [MED_X1, 1.0, back + 0.21] }),
    // たなの 上の 店の 色の 帯
    box(len, 0.08, 0.44, MINT, { pos: [xc, 2.02, back + 0.22] }),
  ];
  MED_SHELF_Y.forEach((y, lv) => {
    parts.push(
      box(len, 0.025, 0.4, WHITE, { pos: [xc, y, back + 0.22] }),
      box(len, 0.04, 0.012, "#ffffff", { pos: [xc, y - 0.01, MED_FRONT_Z + 0.02] }),
    );
    // 値段の 札（字の 無い 黄色い 小さい 札）
    for (let x = MED_X0 + 0.25; x < MED_X1; x += 0.5)
      parts.push(box(0.09, 0.035, 0.008, "#ffc93c", { pos: [x, y - 0.01, MED_FRONT_Z + 0.03] }));
    // 選ぶ 箱の 所（まん中の 段の まん中）は あける
    const row = medRow(len - 0.1, 11 + lv * 5);
    const g = put(row, [MED_X0 + 0.05, y + 0.013, MED_FRONT_Z], 0);
    if (y === KAZE_Y) {
      for (const p of g) {
        p.computeBoundingBox();
        const b = p.boundingBox!;
        const cx = (b.min.x + b.max.x) / 2;
        if (Math.abs(cx - KAZE_X) < 0.42) continue;
        parts.push(p);
      }
    } else parts.push(...g);
  });
  return parts;
}

function dailyWall(): THREE.BufferGeometry[] {
  const z0 = -2.6;
  const z1 = 2.6;
  const len = z1 - z0;
  const parts: THREE.BufferGeometry[] = [
    box(0.04, 1.8, len, PANEL, { pos: [-4.96, 0.9, 0] }),
    block(0.5, 0.1, len, STEEL, { pos: [-4.72, 0, 0] }),
    box(0.5, 0.06, len, PINK, { pos: [-4.72, 1.84, 0] }),
  ];
  const kinds = ["bag", "bottle", "box", "small"] as const;
  [0.12, 0.55, 0.98, 1.4].forEach((y, lv) => {
    parts.push(box(0.46, 0.025, len, WHITE, { pos: [-4.72, y, 0] }));
    parts.push(
      ...put(
        stockRow(len - 0.05, kinds[lv]!, 2100 + lv * 13, 0.3, 0.3),
        [-4.5, y + 0.013, z1 - 0.03],
        Math.PI / 2,
      ),
    );
  });
  return parts;
}

function gondola(): THREE.BufferGeometry[] {
  const len = GONDOLA_Z1 - GONDOLA_Z0;
  const zc = (GONDOLA_Z0 + GONDOLA_Z1) / 2;
  const cx = GONDOLA_X;
  const parts: THREE.BufferGeometry[] = [
    block(0.9, 0.1, len, STEEL, { pos: [cx, 0, zc] }),
    box(0.04, GONDOLA_H - 0.1, len, PANEL, { pos: [cx, GONDOLA_H / 2, zc] }),
    box(0.9, 0.03, len, WHITE, { pos: [cx, GONDOLA_H, zc] }),
  ];
  const sideKinds = [
    ["box", "small", "box", "bag"],
    ["bottle", "box", "small", "cup"],
  ] as const;
  for (const s of [1, -1]) {
    const kinds = sideKinds[s === 1 ? 0 : 1];
    [0.1, 0.45, 0.8, 1.15].forEach((y, lv) => {
      parts.push(box(0.43, 0.025, len, WHITE, { pos: [cx + s * 0.235, y, zc] }));
      const row = stockRow(len - 0.04, kinds[lv]!, 2400 + lv * 7 + (s + 1), 0.26);
      parts.push(
        ...put(
          row,
          [cx + s * 0.44, y + 0.013, s === 1 ? GONDOLA_Z1 - 0.02 : GONDOLA_Z0 + 0.02],
          (s * Math.PI) / 2,
        ),
      );
    });
  }
  // 手前の はし（特売の 山と、字の 無い ポスター）
  parts.push(
    box(0.9, GONDOLA_H, 0.03, PANEL, { pos: [cx, GONDOLA_H / 2, GONDOLA_Z1 + 0.015] }),
    block(0.9, 0.1, 0.32, STEEL, { pos: [cx, 0, GONDOLA_Z1 + 0.16] }),
    ...put(poster(0.6, 0.4, PINK, "#fffaf0"), [cx, GONDOLA_H + 0.25, GONDOLA_Z1 + 0.03], 0),
  );
  [0.1, 0.55, 1.0].forEach((y, lv) => {
    parts.push(box(0.9, 0.025, 0.3, WHITE, { pos: [cx, y, GONDOLA_Z1 + 0.17] }));
    parts.push(
      ...put(
        stockRow(0.86, lv === 1 ? "bottle" : "box", 2600 + lv, 0.3, 0.24),
        [cx - 0.43, y + 0.013, GONDOLA_Z1 + 0.31],
        0,
      ),
    );
  });
  return parts;
}

/** マスクの 台（白い 箱が つみかさなる。上に ポップ）。 */
function maskTable(): THREE.BufferGeometry[] {
  const [x, , z] = MASK_POS;
  const parts: THREE.BufferGeometry[] = [
    block(0.85, 0.5, 0.6, WHITE, { pos: [x, 0, z] }),
    box(0.85, 0.06, 0.6, MINT, { pos: [x, 0.5, z] }),
    cyl(0.015, 0.7, STEEL, { pos: [x, 0.88, z - 0.25] }),
  ];
  for (let i = 0; i < 3; i += 1)
    for (let j = 0; j < 2; j += 1)
      for (let k = 0; k < 2 + ((i + j) % 2); k += 1)
        parts.push(
          block(0.22, 0.1, 0.2, "#ffffff", {
            pos: [x - 0.26 + i * 0.26, 0.53 + k * 0.105, z - 0.12 + j * 0.24],
          }),
          box(0.222, 0.03, 0.202, ["#8fc7ee", "#f4a7b9", "#bfe3c6"][i]!, {
            pos: [x - 0.26 + i * 0.26, 0.53 + k * 0.105 + 0.06, z - 0.12 + j * 0.24],
          }),
        );
  return parts;
}

/** 飲み物の れいぞうこ（右の かべ。-x を 向く。ガラスの とびら）。 */
function fridge(): THREE.BufferGeometry[] {
  const z0 = -1.1;
  const z1 = 2.1;
  const len = z1 - z0;
  const zc = (z0 + z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(0.6, 2.1, len, "#f8f1e4", { pos: [4.7, 0, zc] }),
    box(0.02, 1.7, len - 0.1, "#e3f3f6", { pos: [4.39, 1.05, zc] }),
    box(0.62, 0.12, len, MINT, { pos: [4.7, 2.1, zc] }),
  ];
  for (let k = 1; k < 4; k += 1)
    parts.push(box(0.03, 1.7, 0.03, STEEL, { pos: [4.38, 1.05, z0 + (len / 4) * k] }));
  [0.3, 0.72, 1.14, 1.56].forEach((y, lv) => {
    parts.push(box(0.5, 0.02, len - 0.1, "#ffffff", { pos: [4.68, y, zc] }));
    parts.push(
      ...put(
        stockRow(len - 0.15, lv % 2 ? "can" : "bottle", 2800 + lv * 5, 0.3, 0.25),
        [4.45, y + 0.012, z0 + 0.07],
        -Math.PI / 2,
      ),
    );
  });
  return parts;
}

/** 薬剤師さんの カウンター（レジ・おくの 引き出しの たな）。 */
function counter(): THREE.BufferGeometry[] {
  const len = COUNTER_X1 - COUNTER_X0;
  const xc = (COUNTER_X0 + COUNTER_X1) / 2;
  const z = COUNTER_Z;
  const y = COUNTER_Y;
  const parts: THREE.BufferGeometry[] = [
    block(len, y - 0.03, 0.55, WHITE, { pos: [xc, 0, z] }),
    box(len + 0.04, 0.03, 0.6, WOOD, { pos: [xc, y - 0.015, z] }),
    box(len, 0.12, 0.012, PINK, { pos: [xc, 0.62, z + 0.278] }),
    block(len, 0.08, 0.56, STEEL, { pos: [xc, 0, z] }),
    // おくの 一段 高い 床
    block(len, PHARMACIST_POS[1], 1.0, "#e9d9bd", { pos: [xc, 0, -3.4] }),
    // レジの 機械（店員さんの 側）・カードの 機械・お金の 皿
    box(0.34, 0.12, 0.36, "#f8f1e4", { pos: [3.65, y + 0.06, z - 0.08] }),
    box(0.3, 0.22, 0.02, SCREEN, { pos: [3.65, y + 0.25, z - 0.22], rot: [0.25, 0, 0] }),
    box(0.09, 0.13, 0.06, DARK, { pos: [3.25, y + 0.065, z + 0.12] }),
    box(0.2, 0.012, 0.14, MINT, { pos: [3.0, y + 0.006, z + 0.1] }),
    // 客の 画面の 柱と わく
    cyl(0.014, 0.25, STEEL, { pos: [REGI_SCREEN[0], y + 0.12, REGI_SCREEN[2] - 0.03] }),
    box(0.36, 0.22, 0.03, SCREEN, {
      pos: [REGI_SCREEN[0], REGI_SCREEN[1], REGI_SCREEN[2] - 0.02],
    }),
    // 小さい 紙の 札の 台（相談 できます）と ペン立て
    cyl(0.035, 0.08, "#c9a36a", { pos: [1.15, y + 0.04, z + 0.05] }, 10),
  ];
  // おくの かべの 引き出しの たな（薬が 入って いる）
  const back = -3.93;
  parts.push(box(len, 2.1, 0.08, "#f6f1e6", { pos: [xc, 1.05, back] }));
  for (let r = 0; r < 7; r += 1)
    for (let c = 0; c < 12; c += 1) {
      const dx = COUNTER_X0 + 0.15 + c * ((len - 0.3) / 11);
      const dy = 0.45 + r * 0.22;
      parts.push(
        box(0.22, 0.18, 0.02, "#fffaf0", { pos: [dx, dy, back + 0.05] }),
        box(0.06, 0.015, 0.02, STEEL, { pos: [dx, dy - 0.03, back + 0.065] }),
      );
    }
  return parts;
}

// ── 入口・窓 ──
function front(): THREE.BufferGeometry[] {
  const z = FRONT_Z - 0.05;
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.08, 0.09, STEEL, { pos: [0, 2.45, z] }),
    box(ROOM_W - 2, 0.3, 0.06, PANEL, { pos: [-1, 0.15, z] }),
    box(1.86, 0.12, 0.12, "#cbbca6", { pos: [DOOR_X, 2.27, z - 0.02] }),
    // 足ふきマット（ミントの ふち つき）
    box(1.7, 0.012, 0.9, "#5fb894", { pos: [DOOR_X, 0.006, 3.4] }),
    box(1.5, 0.014, 0.7, MINT, { pos: [DOOR_X, 0.007, 3.4] }),
  ];
  for (const x of [-4.97, -3.0, -1.0, 0.9, DOOR_X - 0.9, DOOR_X + 0.9, 4.97])
    parts.push(box(0.07, 2.45, 0.08, STEEL, { pos: [x, 1.22, z] }));
  for (const [x, bg, ac] of [
    [-2.0, "#ffd465", "#fffaf0"],
    [-0.1, MINT, "#fffaf0"],
  ] as const)
    parts.push(...put(poster(0.6, 0.45, bg, ac), [x, 2.05, z - 0.05], Math.PI));
  return parts;
}

/** 店の 形（床・かべ・天井・たな・カウンター・入口。1つに まとめる）。 */
export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.1, ROOM_D, FLOOR, { pos: [0, -0.05, 0] }),
    // かべの 上の 店の 色の 帯（ミントと ピンク）
    box(0.02, 0.12, ROOM_D, MINT, { pos: [-4.99, 2.35, 0] }),
    box(0.02, 0.04, ROOM_D, PINK, { pos: [-4.99, 2.45, 0] }),
    box(0.02, 0.12, ROOM_D, MINT, { pos: [4.99, 2.35, 0] }),
    box(0.02, 0.04, ROOM_D, PINK, { pos: [4.99, 2.45, 0] }),
    // 床の 色の きりかえ（当たらない 飾り）: 薬の たなの 前は ミント、カウンターの 前は ピンクの 帯
    box(MED_X1 - MED_X0, 0.005, 0.8, FLOOR_MINT, {
      pos: [(MED_X0 + MED_X1) / 2, 0.0045, MED_FRONT_Z + 0.45],
    }),
    box(COUNTER_X1 - COUNTER_X0, 0.005, 0.8, FLOOR_PINK, {
      pos: [(COUNTER_X0 + COUNTER_X1) / 2, 0.0045, COUNTER_Z + 0.72],
    }),
    // はば木（右の かべの 手前）と、入口の 横の 植木
    box(0.03, 0.12, 1.7, "#c99a6b", { pos: [4.985, 0.06, 3.05] }),
    ...plant(4.55, 3.55, 0.95),
  ];
  for (let x = 0; x < ROOM_W; x += 1)
    for (let z = 0; z < ROOM_D; z += 1)
      if ((x + z) % 2 === 0)
        parts.push(box(1, 0.004, 1, FLOOR_TILE, { pos: [-4.5 + x, 0.002, -3.5 + z] }));
  // 天井から 下げる 札の 金具（板の 字は 場面の CanvasPanel）
  for (const [x, z, w] of [
    [-2.6, -3.3, 1.2],
    [2.6, -2.95, 1.5],
  ] as const) {
    parts.push(
      cyl(0.006, 0.5, STEEL, { pos: [x - w / 2 + 0.1, 2.75, z] }),
      cyl(0.006, 0.5, STEEL, { pos: [x + w / 2 - 0.1, 2.75, z] }),
    );
  }
  parts.push(
    ...medicineWall(),
    ...dailyWall(),
    ...gondola(),
    ...maskTable(),
    ...fridge(),
    ...counter(),
    ...front(),
  );
  return merge(parts);
}

/**
 * 天井と 外の かべ（別の 形に する）。場面で、かげを 落とさない・受けない Mesh に して 出す
 * （わけは konbini-parts.ts の shellGeometry に 書いた）。
 */
export function shellGeometry(): THREE.BufferGeometry {
  return merge([
    box(ROOM_W, 0.1, ROOM_D, CREAM, { pos: [0, WALL_H + 0.05, 0] }),
    box(ROOM_W, WALL_H, 0.2, WHITE, { pos: [0, WALL_H / 2, -4.1] }),
    box(0.2, WALL_H, ROOM_D, WHITE, { pos: [-5.1, WALL_H / 2, 0] }),
    box(0.2, WALL_H, ROOM_D, WHITE, { pos: [5.1, WALL_H / 2, 0] }),
    // 窓の 上の かべ
    box(ROOM_W, 0.6, 0.2, WHITE, { pos: [0, 2.75, FRONT_Z + 0.1] }),
  ]);
}

/** 光る 部品（天井の 明かり）。 */
export function lightGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [-2.5, 0, 2.5])
    for (const x of [-3, 0, 3])
      parts.push(box(1.8, 0.03, 0.22, "#ffffff", { pos: [x, WALL_H - 0.015, z] }));
  return merge(parts);
}

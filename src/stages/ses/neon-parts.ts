import * as THREE from "three";
import { block, box, cyl, merge, paint, shade } from "@/factory/kit";
import type { ArtItem } from "@/factory/art";
import { meetingTable } from "@/factory/office-parts";
import { drawRuby, FONT_FAMILY, measureRuby, roundRect } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import type { Rect } from "@/three/layout";

/**
 * 面接の 日の 場面の 形（docs/design/12_スキルシートと面接.md §4・§10）。
 * 作り物の 会社「ネオンモール」の 色: ミントと コーラル（本物の 会社の ロゴ・色・店の 形は まねない）。
 * 大きさは 本物の メートル。原点は 地面。
 */

export const MINT = "#8fd8c8";
export const MINT_DEEP = "#2f7f86";
export const CORAL = "#ffab96";
export const CORAL_DEEP = "#d9674f";
const CREAM = "#fff5e4";
const WHITE = "#fbfbf8";
const GLASS = "#a8d6ee";
const INK = "#3b2c23";
/** まわりの ビルの かべ（白・クリーム・うすい 灰色の 明るい 町）。 */
const TOWN_WALLS = ["#fffaf0", "#f6ead8", "#eceff0", "#fbe6d2", "#e6eef0", "#f5f0e4"];
/** 戸の 銀色・わくの 銀色。 */
const SILVER = "#dfe4e7";
const SILVER_FRAME = "#c3cbd0";

// ── ビル（梅田の 30階の ビル） ─────────────────────────────

/** ビルの 正面（入口の ある 面）の z。広場は これより 手前（+z）。 */
export const FACADE_Z = -10;
export const TOWER_HALF_W = 12;
const TOWER_BACK_Z = -30;
/** 1階（ロビー）の 高さ。2階から 上は 1階分 FLOOR_H。 */
export const LOBBY_H = 5;
export const FLOOR_H = 3.35;
export const FLOORS = 30;
/** 屋上の 高さ（30階の 上の 床）。 */
export const TOWER_TOP = LOBBY_H + (FLOORS - 1) * FLOOR_H;
/** 入口の 上の 看板（中心・大きさ）。 */
export const SIGN = { y: 6.0, w: 7.2, h: 1.1, z: FACADE_Z + 0.21 };
/** 入口の ドアの 開いて いる 所の 半分の はば・高さ。 */
export const DOOR_HALF = 1.15;
export const DOOR_H = 2.6;

export function towerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const W = TOWER_HALF_W * 2;
  const D = FACADE_Z - TOWER_BACK_Z;
  const cz = (FACADE_Z + TOWER_BACK_Z) / 2;
  const bodyH = TOWER_TOP - LOBBY_H;
  // 2階から 上の ガラスの 体
  parts.push(box(W, bodyH, D, GLASS, { pos: [0, LOBBY_H + bodyH / 2, cz] }));
  // 階ごとの 白い 帯（数えられる ように）
  for (let k = 0; k < FLOORS; k += 1) {
    parts.push(box(W + 0.4, 0.5, D + 0.4, CREAM, { pos: [0, LOBBY_H + k * FLOOR_H, cz] }));
  }
  // たての 白い 枠（正面と 両がわ）
  for (let i = 0; i <= 12; i += 1) {
    const x = -TOWER_HALF_W + i * 2;
    parts.push(box(0.16, bodyH, 0.1, WHITE, { pos: [x, LOBBY_H + bodyH / 2, FACADE_Z + 0.04] }));
  }
  for (let j = 0; j <= 10; j += 1) {
    const z = FACADE_Z - j * 2;
    for (const s of [-1, 1])
      parts.push(
        box(0.1, bodyH, 0.16, WHITE, {
          pos: [s * (TOWER_HALF_W + 0.03), LOBBY_H + bodyH / 2, z],
        }),
      );
  }
  // 正面の 両はしの コーラルの 柱（会社の 色）
  for (const s of [-1, 1])
    parts.push(
      box(0.7, TOWER_TOP + 1.5, 0.7, CORAL, {
        pos: [s * (TOWER_HALF_W + 0.1), (TOWER_TOP + 1.5) / 2, FACADE_Z - 0.1],
      }),
    );
  // 屋上（白い 箱と ミントの 帯）
  parts.push(box(22, 3.2, 18, WHITE, { pos: [0, TOWER_TOP + 1.6, cz] }));
  parts.push(box(22.2, 0.6, 18.2, MINT, { pos: [0, TOWER_TOP + 2.6, cz] }));

  // 1階（ロビー）: 中の かべ・床・天井
  parts.push(box(W, LOBBY_H, 12, "#f4eadb", { pos: [0, LOBBY_H / 2, -24] }));
  for (const s of [-1, 1])
    parts.push(
      box(0.3, LOBBY_H, 8, "#f4eadb", { pos: [s * (TOWER_HALF_W - 0.15), LOBBY_H / 2, -14] }),
    );
  parts.push(box(W, 0.04, 8, "#efe3cf", { pos: [0, 0.02, -14] }));
  parts.push(box(W - 0.6, 0.1, 8, "#fdfbf6", { pos: [0, LOBBY_H - 0.1, -14] }));
  // ロビーの おくの かべ: 木の 板と、ミントの 板（ロゴの うしろ）・あたたかい 明かりの 線
  for (const s of [-1, 1]) {
    parts.push(
      box(7.4, 3.6, 0.05, "#dcb088", { pos: [s * 7.3, 2.2, -17.975], surf: "plank" }),
      box(7.4, 0.08, 0.1, "#fff1cc", { pos: [s * 7.3, 4.05, -17.95], surf: null }),
    );
  }
  parts.push(box(6, 2.6, 0.06, MINT, { pos: [0, 2.6, -17.97] }));
  // 1階の 正面の 白い 枠（ガラスは 別の 透明な 板）
  parts.push(box(W, 0.4, 0.3, WHITE, { pos: [0, LOBBY_H - 0.2, FACADE_Z] }));
  for (let i = 0; i <= 12; i += 1) {
    const x = -TOWER_HALF_W + i * 2;
    if (Math.abs(x) < DOOR_HALF + 0.2) continue;
    parts.push(box(0.12, LOBBY_H - 0.4, 0.14, WHITE, { pos: [x, (LOBBY_H - 0.4) / 2, FACADE_Z] }));
  }
  // ドアの 枠
  for (const s of [-1, 1])
    parts.push(
      box(0.16, DOOR_H + 0.1, 0.2, "#e9eef2", {
        pos: [s * DOOR_HALF, (DOOR_H + 0.1) / 2, FACADE_Z],
      }),
    );
  parts.push(
    box(DOOR_HALF * 2 + 0.16, 0.16, 0.2, "#e9eef2", { pos: [0, DOOR_H + 0.05, FACADE_Z] }),
  );
  // 入口の ひさし（白と コーラルの ふち）
  parts.push(box(7, 0.25, 2.6, WHITE, { pos: [0, 4.0, FACADE_Z + 1.3] }));
  parts.push(box(7.05, 0.28, 0.06, CORAL, { pos: [0, 4.0, FACADE_Z + 2.62] }));
  // 看板の うらの 白い 板
  parts.push(box(SIGN.w + 0.4, SIGN.h + 0.3, 0.12, WHITE, { pos: [0, SIGN.y, FACADE_Z + 0.14] }));
  // 入口の 前の マット
  parts.push(box(3.2, 0.02, 1.6, "#c9b9a3", { pos: [0, 0.011, FACADE_Z + 0.9] }));
  return merge(parts);
}

/** 2階から 上の 正面の ガラスに うつる 空（絵 1まいを 4だんに くり返す）。 */
export const TOWER_GLASS_ART: ArtItem[] = Array.from({ length: 4 }, (_, i) => {
  const h = (TOWER_TOP - LOBBY_H) / 4;
  return { at: [0, LOBBY_H + h * (i + 0.5), FACADE_Z + 0.03], size: [TOWER_HALF_W * 2, h] };
});

/** 1階の ガラス（ドアの 所は あける）。[中心, 大きさ] の ならび。 */
export const LOBBY_GLASS: { pos: [number, number, number]; size: [number, number, number] }[] = [
  {
    pos: [-(TOWER_HALF_W + DOOR_HALF) / 2, (LOBBY_H - 0.4) / 2, FACADE_Z],
    size: [TOWER_HALF_W - DOOR_HALF, LOBBY_H - 0.4, 0.04],
  },
  {
    pos: [(TOWER_HALF_W + DOOR_HALF) / 2, (LOBBY_H - 0.4) / 2, FACADE_Z],
    size: [TOWER_HALF_W - DOOR_HALF, LOBBY_H - 0.4, 0.04],
  },
  {
    pos: [0, (DOOR_H + 0.13 + LOBBY_H - 0.4) / 2, FACADE_Z],
    size: [DOOR_HALF * 2, LOBBY_H - 0.4 - DOOR_H - 0.13, 0.04],
  },
];

// ── 広場 ─────────────────────────────

/** 広場の 木（季節で 入れかわる）。木の 下は まるい 植えこみ。 */
export const PLAZA_TREES: [number, number, number][] = [
  [-9, 0, -3],
  [-9, 0, 4],
  [9, 0, -3],
  [9, 0, 4],
  [-15, 0, -3],
  [-15, 0, 4],
  [15, 0, -3],
  [15, 0, 4],
];
const BED_R = 1.25;

export function plazaGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 地面・広場の 石だたみ・目地
  parts.push(box(160, 0.1, 110, "#e6e0d2", { pos: [0, -0.05, 0] }));
  parts.push(box(36, 0.02, 23.6, "#f4eadb", { pos: [0, 0.01, 1.8] }));
  for (let x = -18; x <= 18; x += 2)
    parts.push(box(0.05, 0.012, 23.6, "#e7d8c3", { pos: [x, 0.026, 1.8] }));
  for (let z = -10; z <= 13.6; z += 2)
    parts.push(box(36, 0.012, 0.05, "#e7d8c3", { pos: [0, 0.026, z] }));
  // 入口へ 向かう 道（うすい ピーチ）
  parts.push(box(3.6, 0.03, 21.6, "#ffe6d8", { pos: [0, 0.018, 2.8] }));
  // 植えこみ（ふちと 芝生）
  for (const [x, , z] of PLAZA_TREES) {
    parts.push(cyl(BED_R, 0.45, "#f1e4cc", { pos: [x, 0.225, z] }, 16));
    parts.push(cyl(BED_R - 0.15, 0.47, "#a8d98f", { pos: [x, 0.235, z] }, 16));
  }
  // 歩道の ふち・車道・白い 線・向こうの 歩道
  parts.push(box(160, 0.15, 0.3, "#f6f2ea", { pos: [0, 0.075, 13.85] }));
  parts.push(box(160, 0.02, 8, "#c4c7ca", { pos: [0, 0.01, 18] }));
  for (let x = -60; x <= 60; x += 6)
    parts.push(box(3, 0.025, 0.15, "#ffffff", { pos: [x, 0.02, 18] }));
  parts.push(box(160, 0.15, 0.3, "#f6f2ea", { pos: [0, 0.075, 22.15] }));
  parts.push(box(160, 0.03, 4, "#efe6d8", { pos: [0, 0.015, 24.3] }));
  // 広場の 両がわの 低い 植えこみの 列（ビルの 前）
  for (const s of [-1, 1]) parts.push(block(5, 0.5, 0.8, "#cfe8c0", { pos: [s * 6.2, 0, -8.9] }));
  return merge(parts);
}

/** 植えこみ・入口の 植えこみは 歩けない。 */
export const PLAZA_BLOCKS: Rect[] = [
  ...PLAZA_TREES.map(([x, , z]) => ({
    minX: x - BED_R,
    maxX: x + BED_R,
    minZ: z - BED_R,
    maxZ: z + BED_R,
  })),
  { minX: -8.7, maxX: -3.7, minZ: -9.3, maxZ: -8.5 },
  { minX: 3.7, maxX: 8.7, minZ: -9.3, maxZ: -8.5 },
];

/** まわりの ビル（となり・道の 向こう・うしろ）。どれも 30階の ビルより 低い。 */
export function neighborsGeometry(): THREE.BufferGeometry {
  const list: [number, number, number, number, number][] = [
    // x, z, はば, おくゆき, 高さ
    [-31, -22, 16, 18, 44],
    [-50, -8, 12, 12, 28],
    [31, -20, 18, 16, 54],
    [49, -6, 12, 12, 24],
    [0, -52, 30, 14, 66],
    [-30, 33, 16, 10, 22],
    [-8, 34, 14, 10, 16],
    [12, 33, 16, 10, 26],
    [34, 32, 14, 10, 34],
  ];
  const parts: THREE.BufferGeometry[] = [];
  list.forEach(([x, z, w, d, h], i) => {
    const c = TOWN_WALLS[(i * 5) % TOWN_WALLS.length]!;
    parts.push(block(w, h, d, c, { pos: [x, 0, z], surf: "tile" }));
    for (let y = 3; y < h - 1.5; y += 3.2)
      parts.push(
        box(w + 0.12, 1.5, d + 0.12, shade(GLASS, 0.98), { pos: [x, y + 0.9, z], surf: null }),
        box(w + 0.3, 0.12, d + 0.3, "#fffaf0", { pos: [x, y + 0.08, z], surf: null }),
      );
    parts.push(block(w * 0.35, 2.2, d * 0.35, shade(c, 0.9), { pos: [x + w * 0.15, h, z] }));
    // うしろの ビルは ほとんど 見えないので、窓の 帯だけ
    if (i > 4) return;
    // たての 柱（窓を 分ける。建物を つきぬけて、向かいの 面にも 出る）と かどの 柱
    const nx = Math.round(w / 2);
    const nz = Math.round(d / 2);
    for (let k = 1; k < nx; k += 1)
      parts.push(
        box(0.4, h, d + 0.36, c, { pos: [x - w / 2 + (w * k) / nx, h / 2, z], surf: null }),
      );
    for (let k = 1; k < nz; k += 1)
      parts.push(
        box(w + 0.36, h, 0.4, c, { pos: [x, h / 2, z - d / 2 + (d * k) / nz], surf: null }),
      );
    for (const s of [-1, 1])
      for (const e of [-1, 1])
        parts.push(
          box(0.7, h, 0.7, c, { pos: [x + (s * w) / 2, h / 2, z + (e * d) / 2], surf: null }),
        );
  });
  return merge(parts);
}

/** 遠くの ビルの 輪（梅田の ビルの 町）。 */
export function skylineGeometry(): THREE.BufferGeometry {
  let s = 11;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 64; i += 1) {
    const ang = (i / 64) * Math.PI * 2 + rnd() * 0.05;
    const dist = 85 + rnd() * 70;
    const cx = Math.cos(ang) * dist;
    const cz = Math.sin(ang) * dist;
    const w = 9 + rnd() * 12;
    const d = 9 + rnd() * 10;
    const h = 16 + rnd() * rnd() * 52;
    const c = TOWN_WALLS[Math.floor(rnd() * TOWN_WALLS.length)]!;
    parts.push(block(w, h, d, shade(c, 0.97), { pos: [cx, 0, cz] }));
    for (let y = 3; y < h - 1.5; y += 3.2)
      parts.push(box(w + 0.12, 1.1, d + 0.12, shade(GLASS, 0.95), { pos: [cx, y + 0.9, cz] }));
  }
  return merge(parts);
}

// ── 30階の 会議室 ─────────────────────────────

/** 会議室の 中（x・z）。おくの かべ（z = ROOM.minZ）は 大きい 窓。 */
export const ROOM = { minX: -4.5, maxX: 4.5, minZ: -3.5, maxZ: 3.8 };
export const ROOM_H = 2.9;
/** 戸（手前の かべ。右の 方）。 */
export const ROOM_DOOR_X = 3.2;
/** 長い テーブル（x に 長い）。 */
export const TABLE: Rect = { minX: -1.8, maxX: 1.8, minZ: -1.15, maxZ: 0.15 };
export const TABLE_Y = 0.75;
/** いすの 列（手前・向こう）と 立つ 所。 */
export const NEAR_Z = 0.6;
export const FAR_Z = -1.6;
export const NEAR_STAND_Z = 1.25;
export const FAR_STAND_Z = -2.25;
export const SEAT_XS = [-1.2, 0, 1.2] as const;

const ROOM_WALL = "#fffaf0";

export function meetingRoomGeometry(): THREE.BufferGeometry {
  const { minX, maxX, minZ, maxZ } = ROOM;
  const W = maxX - minX;
  const D = maxZ - minZ;
  const cz = (minZ + maxZ) / 2;
  const parts: THREE.BufferGeometry[] = [
    // 長い テーブル（木の 天板）
    ...meetingTable({
      at: [0, (TABLE.minZ + TABLE.maxZ) / 2],
      long: TABLE.maxX - TABLE.minX,
      wide: TABLE.maxZ - TABLE.minZ,
      top: TABLE_Y,
      along: "x",
    }),
    // 床・じゅうたん・天井
    box(W, 0.1, D, "#d9cdb9", { pos: [0, -0.05, cz] }),
    box(5.6, 0.01, 4.4, "#cde3de", { pos: [0, 0.006, -0.5] }),
    box(W, 0.1, D, "#fffdf7", { pos: [0, ROOM_H + 0.05, cz], surf: "ceiling" }),
    // 左右の かべ
    box(0.2, ROOM_H, D, ROOM_WALL, { surf: null, pos: [minX - 0.1, ROOM_H / 2, cz] }),
    box(0.2, ROOM_H, D, ROOM_WALL, { surf: null, pos: [maxX + 0.1, ROOM_H / 2, cz] }),
    // モニターの うしろの ミントの 板（右の かべ）
    box(0.04, 1.9, 3.0, "#cfeae2", { pos: [maxX - 0.02, 1.35, -0.5], surf: "fabric" }),
    // うすい モニター（画面の 絵は 場面で はる）と、かべに とめる 台
    box(0.03, 1.12, 1.67, "#2b2f38", { pos: [maxX - 0.126, 1.265, -0.5] }),
    box(0.08, 0.5, 0.7, "#5b6270", { pos: [maxX - 0.08, 1.265, -0.5] }),
    // 手前の かべ（右に 戸）
    box(ROOM_DOOR_X - 0.5 - minX, ROOM_H, 0.2, ROOM_WALL, {
      surf: null,
      pos: [(minX + ROOM_DOOR_X - 0.5) / 2, ROOM_H / 2, maxZ + 0.1],
    }),
    box(maxX - (ROOM_DOOR_X + 0.5), ROOM_H, 0.2, ROOM_WALL, {
      surf: null,
      pos: [(maxX + ROOM_DOOR_X + 0.5) / 2, ROOM_H / 2, maxZ + 0.1],
    }),
    box(1.0, ROOM_H - 2.2, 0.2, ROOM_WALL, {
      surf: null,
      pos: [ROOM_DOOR_X, 2.2 + (ROOM_H - 2.2) / 2, maxZ + 0.1],
    }),
    // 戸の 枠
    box(1.12, 0.06, 0.24, "#e2d3bd", { pos: [ROOM_DOOR_X, 2.23, maxZ + 0.1] }),
    // 窓の かべ: 低い 台・上の かべ・たての 枠・上に 巻いた ブラインド
    box(W, 0.12, 0.4, "#f1eadf", { pos: [0, 0.06, minZ - 0.05] }),
    box(W, 0.3, 0.25, ROOM_WALL, { surf: null, pos: [0, ROOM_H - 0.15, minZ - 0.08] }),
    box(W, 0.12, 0.14, "#efe8da", { pos: [0, ROOM_H - 0.36, minZ + 0.08] }),
    // はばの 細い 白い 木の 台（窓ぎわ）
    box(W, 0.05, 0.3, "#eadcc6", { pos: [0, 0.42, minZ + 0.2] }),
  ];
  for (let i = 0; i <= 6; i += 1) {
    const x = minX + i * 1.5;
    parts.push(
      box(0.08, ROOM_H - 0.42, 0.12, "#fafaf7", {
        pos: [x, 0.12 + (ROOM_H - 0.42) / 2, minZ - 0.05],
      }),
    );
  }
  // 窓ぎわの 台の 足
  for (const x of [-4.2, -1.5, 1.5, 4.2])
    parts.push(box(0.05, 0.4, 0.05, "#d8c8b0", { pos: [x, 0.2, minZ + 0.3] }));
  return merge(parts);
}

/** 窓の ガラス（透明な 板）。 */
export const WINDOW_GLASS = {
  pos: [0, 0.12 + (ROOM_H - 0.42) / 2, ROOM.minZ - 0.06] as [number, number, number],
  size: [ROOM.maxX - ROOM.minX, ROOM_H - 0.42] as [number, number],
};

/** 天井の あかり（光る 板）。 */
export function roomLightsGeometry(): THREE.BufferGeometry {
  return merge([
    box(1.3, 0.04, 0.6, "#ffffff", { pos: [-0.9, ROOM_H - 0.02, -0.5] }),
    box(1.3, 0.04, 0.6, "#ffffff", { pos: [0.9, ROOM_H - 0.02, -0.5] }),
    box(0.6, 0.04, 0.6, "#ffffff", { pos: [2.6, ROOM_H - 0.02, 2.4] }),
    box(0.6, 0.04, 0.6, "#ffffff", { pos: [-2.6, ROOM_H - 0.02, 2.4] }),
    // エレベーターの 前
    box(0.8, 0.04, 0.8, "#ffffff", { pos: [9.2, ROOM_H - 0.02, 1.0] }),
    box(0.8, 0.04, 0.8, "#ffffff", { pos: [12.0, ROOM_H - 0.02, 1.0] }),
  ]);
}

// ── エレベーターの 前（同じ 30階。会議室の 右） ─────────────────────────────

export const HALL = { minX: 5.6, maxX: 14, minZ: -1, maxZ: 3 };
/** エレベーターの 戸（z）。かべ x = HALL.maxX に 2台。 */
export const LIFT_ZS = [0.0, 2.0] as const;

export function hallGeometry(): THREE.BufferGeometry {
  const { minX, maxX, minZ, maxZ } = HALL;
  const W = maxX - minX;
  const D = maxZ - minZ;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const wall = "#fffaf0";
  const parts: THREE.BufferGeometry[] = [
    box(W, 0.1, D, "#e6ded0", { pos: [cx, -0.05, cz] }),
    box(W, 0.01, 1.2, "#d9e9e4", { pos: [cx, 0.006, cz] }),
    box(W, 0.1, D, "#fffdf7", { pos: [cx, ROOM_H + 0.05, cz], surf: "ceiling" }),
    box(W, ROOM_H, 0.2, wall, { surf: null, pos: [cx, ROOM_H / 2, minZ - 0.1] }),
    box(W, ROOM_H, 0.2, wall, { surf: null, pos: [cx, ROOM_H / 2, maxZ + 0.1] }),
    box(0.2, ROOM_H, D, wall, { surf: null, pos: [minX - 0.1, ROOM_H / 2, cz] }),
    box(0.2, ROOM_H, D, "#e4dccd", { pos: [maxX + 0.1, ROOM_H / 2, cz] }),
  ];
  for (const z of LIFT_ZS) {
    // 戸の 枠と 2まいの 戸
    parts.push(box(0.1, 2.45, 1.35, SILVER_FRAME, { pos: [maxX - 0.03, 1.225, z] }));
    parts.push(
      box(0.06, 2.25, 0.54, SILVER, { pos: [maxX - 0.08, 1.125, z - 0.275], surf: "metal" }),
    );
    parts.push(
      box(0.06, 2.25, 0.54, SILVER, { pos: [maxX - 0.08, 1.125, z + 0.275], surf: "metal" }),
    );
  }
  // よぶ ボタンの 板（戸の 間）
  parts.push(box(0.05, 0.32, 0.16, "#c9ced6", { pos: [maxX - 0.03, 1.15, 1.0] }));
  return merge(parts);
}

export const HALL_BLOCKS: Rect[] = [
  // ソファ（かべ z = HALL.minZ の 前）・植木
  { minX: 7.7, maxX: 9.3, minZ: -1, maxZ: -0.2 },
  { minX: 5.6, maxX: 6.4, minZ: 2.2, maxZ: 3.0 },
];

// ── 窓の 下に 小さく 見える 大阪の 町 ─────────────────────────────

/**
 * 30階から 見下ろす 町。本物の 4割の 大きさで、4割の 近さに 置く（目から 見た 形は 同じ。カメラの 遠い はしに かからない）。
 * 地面は 40m 下（本物の 約 100m）。川・大通り・公園・遠くの 山。
 */
export const CITY_Y = -40;

export function cityGeometry(): THREE.BufferGeometry {
  let s = 29;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const parts: THREE.BufferGeometry[] = [];
  const Y = CITY_Y;
  // 地面
  parts.push(box(360, 0.2, 230, "#e9e3d5", { pos: [0, Y - 0.1, -95] }));
  // 川（ななめに 横切る）と 大通り
  parts.push(box(380, 0.12, 9, "#9fd3ea", { pos: [0, Y + 0.02, -112], rot: [0, 0.12, 0] }));
  parts.push(box(6, 0.1, 220, "#d3d3d0", { pos: [2, Y + 0.02, -100] }));
  parts.push(box(340, 0.1, 5, "#d3d3d0", { pos: [0, Y + 0.02, -48] }));
  parts.push(box(340, 0.1, 5, "#d3d3d0", { pos: [0, Y + 0.02, -150] }));
  const CELL = 8;
  for (let gx = -20; gx <= 20; gx += 1) {
    for (let gz = 1; gz <= 21; gz += 1) {
      const x = gx * CELL + 4;
      const z = -6 - gz * CELL;
      // 大通り・川の 上は あける
      if (Math.abs(x - 2) < 6) continue;
      if (Math.abs(z + 48) < 5 || Math.abs(z + 150) < 5) continue;
      const riverZ = -112 + x * Math.tan(-0.12);
      if (Math.abs(z - riverZ) < 9) continue;
      const r = rnd();
      if (r < 0.08) {
        // 公園（緑と 小さい 木）
        parts.push(box(CELL - 1.5, 0.15, CELL - 1.5, "#b6dfa0", { pos: [x, Y + 0.05, z] }));
        for (let k = 0; k < 3; k += 1)
          parts.push(
            cyl(0.9, 1.6, "#8fcf7e", { pos: [x - 2 + k * 2, Y + 0.9, z + (k % 2) * 1.5 - 0.7] }, 6),
          );
        continue;
      }
      const w = 3 + rnd() * 3.5;
      const d = 3 + rnd() * 3.5;
      const tall = rnd() < 0.12;
      const h = tall ? 10 + rnd() * 12 : 1.5 + rnd() * 6;
      const c = TOWN_WALLS[Math.floor(rnd() * TOWN_WALLS.length)]!;
      parts.push(
        block(w, h, d, c, {
          pos: [x + (rnd() - 0.5) * 1.5, Y, z + (rnd() - 0.5) * 1.5],
          surf: "facade",
        }),
      );
      if (tall) parts.push(block(w * 0.5, 1.2, d * 0.5, shade(c, 0.85), { pos: [x, Y + h, z] }));
    }
  }
  // 遠くの 山（うすい 青緑）
  for (let i = 0; i < 14; i += 1) {
    const x = -170 + i * 26 + rnd() * 10;
    const h = 10 + rnd() * 14;
    const g = new THREE.ConeGeometry(22 + rnd() * 12, h, 7);
    g.scale(1, 1, 0.45);
    parts.push(placed(g, "#b7d2cf", [x, Y + h / 2, -168 - rnd() * 6]));
  }
  return merge(parts);
}

function placed(
  g: THREE.BufferGeometry,
  color: string,
  pos: [number, number, number],
): THREE.BufferGeometry {
  const geo = paint(g, color);
  geo.translate(...pos);
  return geo;
}

// ── 絵（Canvas） ─────────────────────────────

/** ネオンモールの しるし（コーラルの 丸に、白い 買い物ぶくろと 笑った 口）。字は 無い。 */
export function drawNeonMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.fillStyle = CORAL;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.28, r * 0.24, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, cx - r * 0.5, cy - r * 0.3, r, r * 0.82, r * 0.14);
  ctx.fill();
  ctx.strokeStyle = CORAL_DEEP;
  ctx.lineWidth = r * 0.09;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.02, r * 0.26, 0.25 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();
}

/** 1行を はばに 入る 大きさで 描く（ふりがなつき）。 */
export function drawFit(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  room: number,
  size: number,
  color: string,
  align: "left" | "center" | "right" = "center",
) {
  const wide = measureRuby(ctx, text, { size, color });
  const fit = wide > room ? (size * room) / wide : size;
  drawRuby(ctx, text, x, y, { size: fit, color, align });
}

/** 入口の 上の 看板「ネオンモール 本社 30階」（こい ティールの 地に 白い 字。ふりがなも 白）。 */
export function drawTowerSign(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = h * 0.04;
  ctx.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88);
  drawNeonMark(ctx, h * 0.62, h * 0.5, h * 0.33);
  const left = h * 1.12;
  drawFit(
    ctx,
    t("neon.towerSign"),
    (left + w) / 2,
    h * 0.8,
    w - left - h * 0.25,
    h * 0.46,
    "#ffffff",
  );
}

/** 屋上の 名前「ネオンモール」（白い 地に こい ティールの 字）。 */
export function drawRoofName(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  drawNeonMark(ctx, h * 0.6, h * 0.5, h * 0.36);
  drawFit(ctx, t("neon.brand"), (h * 1.1 + w) / 2, h * 0.72, w - h * 1.4, h * 0.56, MINT_DEEP);
}

/** かべの モニター（ふだん）: ネオンモールの しるしと 名前。 */
export function drawWelcome(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#e9fbf6");
  g.addColorStop(1, "#fff1ea");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  drawNeonMark(ctx, w / 2, h * 0.38, h * 0.2);
  drawFit(ctx, t("neon.brand"), w / 2, h * 0.8, w * 0.8, h * 0.13, MINT_DEEP);
}

/**
 * かべの モニター（V11）: スマホの 形の アプリの 画面。「ネオンモール アプリ」「1,250 ポイント」と 買い物かごの 絵。
 * 明るい 地の 上の 字は こい 色。こい 地（上の 帯）の 字は 白。
 */
export function drawAppScreen(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#dff6f0");
  g.addColorStop(1, "#ffe9e0");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // スマホ
  const ph = h * 0.92;
  const pw = ph * 0.52;
  const px = (w - pw) / 2;
  const py = (h - ph) / 2;
  ctx.fillStyle = "#3a3f4c";
  roundRect(ctx, px, py, pw, ph, pw * 0.12);
  ctx.fill();
  const sx = px + pw * 0.05;
  const sy = py + pw * 0.08;
  const sw = pw * 0.9;
  const sh = ph - pw * 0.16;
  ctx.fillStyle = "#fffaf3";
  roundRect(ctx, sx, sy, sw, sh, pw * 0.07);
  ctx.fill();
  // 上の 帯（アプリの 名前）
  ctx.fillStyle = CORAL_DEEP;
  roundRect(ctx, sx, sy, sw, sh * 0.15, pw * 0.07);
  ctx.fill();
  ctx.fillRect(sx, sy + sh * 0.08, sw, sh * 0.07);
  drawNeonMark(ctx, sx + sw * 0.13, sy + sh * 0.075, sh * 0.05);
  drawFit(ctx, t("neon.appName"), sx + sw * 0.57, sy + sh * 0.11, sw * 0.68, sh * 0.055, "#ffffff");
  // ポイント
  ctx.fillStyle = "#e6f6f2";
  roundRect(ctx, sx + sw * 0.07, sy + sh * 0.19, sw * 0.86, sh * 0.2, sw * 0.05);
  ctx.fill();
  drawFit(ctx, t("neon.appPoints"), sx + sw / 2, sy + sh * 0.33, sw * 0.8, sh * 0.075, MINT_DEEP);
  // 買い物かご
  const bx = sx + sw / 2;
  const by = sy + sh * 0.6;
  const bw = sw * 0.56;
  ctx.strokeStyle = CORAL_DEEP;
  ctx.lineWidth = sw * 0.035;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(bx, by - sh * 0.02, bw * 0.32, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  // かごの 中の 物（りんご・パン・牛乳）
  ctx.fillStyle = "#ff8a80";
  ctx.beginPath();
  ctx.arc(bx - bw * 0.2, by - sh * 0.005, bw * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2c27b";
  roundRect(ctx, bx - bw * 0.05, by - sh * 0.035, bw * 0.26, bw * 0.16, bw * 0.06);
  ctx.fill();
  ctx.fillStyle = "#cfe6fb";
  ctx.fillRect(bx + bw * 0.24, by - sh * 0.06, bw * 0.12, bw * 0.2);
  ctx.fillStyle = CORAL;
  ctx.beginPath();
  ctx.moveTo(bx - bw / 2, by);
  ctx.lineTo(bx + bw / 2, by);
  ctx.lineTo(bx + bw * 0.38, by + sh * 0.14);
  ctx.lineTo(bx - bw * 0.38, by + sh * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = sw * 0.012;
  for (let i = 1; i < 5; i += 1) {
    const x = bx - bw / 2 + (bw * i) / 5;
    ctx.beginPath();
    ctx.moveTo(x, by + sh * 0.01);
    ctx.lineTo(x - (x - bx) * 0.24, by + sh * 0.13);
    ctx.stroke();
  }
  // 下の ボタン（字の 無い 丸）
  const cols = [MINT, CORAL, "#ffd77a", "#b9c8f2"];
  cols.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(sx + sw * (0.17 + i * 0.22), sy + sh * 0.9, sw * 0.065, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * かべの モニター（木村さんに 見せる 日）: テスト用の レジの 画面。通した 買い物の 金額と ポイントを 大きく 出す。
 * reji が null の 間は、数の 所を 空けて おく（まだ 通して いない）。
 */
export function drawReji(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  reji: { yen: string; pt: string } | null,
) {
  ctx.fillStyle = "#f7fbfd";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(0, 0, w, h * 0.22);
  drawRuby(ctx, t("neon.rejiTitle"), w * 0.05, h * 0.165, { size: h * 0.085, color: "#ffffff" });
  drawRuby(ctx, t("neon.rejiDay"), w * 0.95, h * 0.165, {
    size: h * 0.07,
    color: "#ffffff",
    align: "right",
  });
  const rows = [
    [t("neon.rejiYen"), reji ? t("kumitate.yen", { n: reji.yen }) : "", "#1f3b4d"],
    [t("neon.rejiPt"), reji ? t("neon.pointsN", { n: reji.pt }) : "", "#1a7f37"],
  ] as const;
  rows.forEach(([name, value, color], i) => {
    const y = h * (0.28 + i * 0.35);
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, w * 0.04, y, w * 0.92, h * 0.31, h * 0.04);
    ctx.fill();
    ctx.strokeStyle = "#c9d6de";
    ctx.lineWidth = h * 0.006;
    ctx.stroke();
    drawRuby(ctx, name, w * 0.08, y + h * 0.2, { size: h * 0.068, color: "#1f3b4d" });
    if (value)
      drawRuby(ctx, value, w * 0.92, y + h * 0.22, { size: h * 0.13, color, align: "right" });
  });
}

export interface SheetFace {
  skin: string;
  hair: string;
  glasses: boolean;
}

/**
 * テーブルの スキルシート（V10）。白い 紙・上に「スキルシート」・左上に 顔・名前・4つの 欄の 線。
 * 中身の 字は 描かない（線と 星だけ）。name は 自分の ニックネーム（無ければ 書かない）。
 */
export function drawSheet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  face: SheetFace,
  name: string | null,
  stars: number[],
) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#d8d2c6";
  ctx.lineWidth = w * 0.01;
  ctx.strokeRect(0, 0, w, h);
  drawFit(ctx, t("neon.sheetTitle"), w / 2, h * 0.1, w * 0.8, h * 0.06, INK);
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(w * 0.08, h * 0.125, w * 0.84, h * 0.006);
  // 顔の 四角
  const fx = w * 0.08;
  const fy = h * 0.16;
  const fs = w * 0.26;
  ctx.fillStyle = "#e9f4f7";
  ctx.fillRect(fx, fy, fs, fs);
  ctx.fillStyle = face.skin;
  ctx.beginPath();
  ctx.arc(fx + fs / 2, fy + fs * 0.56, fs * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = face.hair;
  ctx.beginPath();
  ctx.arc(fx + fs / 2, fy + fs * 0.5, fs * 0.32, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();
  ctx.fillStyle = INK;
  for (const dx of [-0.11, 0.11]) {
    ctx.beginPath();
    ctx.arc(fx + fs * (0.5 + dx), fy + fs * 0.6, fs * 0.03, 0, Math.PI * 2);
    ctx.fill();
  }
  if (face.glasses) {
    ctx.strokeStyle = "#2a2a2f";
    ctx.lineWidth = fs * 0.03;
    for (const dx of [-0.11, 0.11])
      ctx.strokeRect(fx + fs * (0.5 + dx - 0.08), fy + fs * 0.54, fs * 0.16, fs * 0.12);
  }
  ctx.strokeStyle = CORAL_DEEP;
  ctx.lineWidth = fs * 0.025;
  ctx.beginPath();
  ctx.arc(fx + fs / 2, fy + fs * 0.66, fs * 0.08, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  // 名前（自分の ニックネーム）と 名前の 下の 線
  const nx = fx + fs + w * 0.05;
  if (name) {
    ctx.fillStyle = INK;
    ctx.font = `800 ${h * 0.05}px ${FONT_FAMILY}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const room = w - nx - w * 0.06;
    const wide = ctx.measureText(name).width;
    if (wide > room) ctx.font = `800 ${(h * 0.05 * room) / wide}px ${FONT_FAMILY}`;
    ctx.fillText(name, nx, fy + fs * 0.42);
  } else {
    ctx.fillStyle = "#cfc8bb";
    ctx.fillRect(nx, fy + fs * 0.3, w * 0.4, h * 0.02);
  }
  ctx.fillStyle = "#e3ddd2";
  ctx.fillRect(nx, fy + fs * 0.55, w * 0.48, h * 0.012);
  ctx.fillRect(nx, fy + fs * 0.75, w * 0.36, h * 0.012);
  // 4つの 欄（色の 見出しと 線。いちばん上は 言語の 星）
  const heads = [MINT, CORAL, "#ffd77a", "#b9c8f2"];
  heads.forEach((c, i) => {
    const y = h * (0.42 + i * 0.145);
    ctx.fillStyle = c;
    ctx.fillRect(w * 0.08, y, w * 0.2, h * 0.035);
    if (i === 0) {
      ctx.fillStyle = "#f0b429";
      ctx.font = `900 ${h * 0.034}px ${FONT_FAMILY}`;
      ctx.textAlign = "left";
      stars.forEach((n, k) => {
        ctx.fillStyle = "#e3ddd2";
        ctx.fillRect(w * 0.08, y + h * (0.06 + k * 0.035), w * 0.2, h * 0.012);
        ctx.fillStyle = "#f0b429";
        ctx.fillText("★".repeat(n), w * 0.33, y + h * (0.075 + k * 0.035));
      });
    } else {
      ctx.fillStyle = "#e3ddd2";
      for (let k = 0; k < 2; k += 1)
        ctx.fillRect(w * 0.08, y + h * (0.06 + k * 0.035), w * (0.84 - k * 0.22), h * 0.012);
    }
  });
}

import type * as THREE from "three";
import { box, merge } from "@/factory/kit";
import { wainscot } from "@/factory/room-finish";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import type { Rect, V3 } from "@/three/layout";
import { CORAL, MINT, MINT_DEEP } from "@/stages/ses/neon-parts";

/**
 * ネオンモール 本社 30階の オフィス（docs/design/13_はじめての日.md §11 neon-office）の 形と 絵。
 * おくの かべ（z = OFFICE.minZ）は 大きい 窓。手前の かべ（z = OFFICE.maxZ）の 左に 入口の ドア、その 外が ろうか。
 * 左の かべ いっぱいに 資料の 棚、右の かべに ルールの モニターと 約束の 紙の テーブル。まん中に 机 2つ（自分と 奥田さん）。
 * 大きさは 本物の メートル。原点は 床。
 */

export const OFFICE = { minX: -6, maxX: 6, minZ: -4, maxZ: 4 };
export const OFFICE_H = 2.9;
/** 入口の ドア（手前の かべ）の まん中の x と はば。 */
export const DOOR_X = -4.2;
export const DOOR_W = 1.0;
export const DOOR_H = 2.2;
/** ドアの 左の ガラスの かべ（x の はしと、下の 板の 高さ）。 */
export const SIDE_GLASS = { x0: -5.92, x1: -4.86, y0: 0.24 };
/** ドアの 外の ろうか。 */
export const HALLWAY = { minX: -6, maxX: -2.4, minZ: 4.2, maxZ: 6.4 };
/** カードを 読む 機械（ろうかの がわの かべ。ドアの 右）。 */
export const READER: V3 = [DOOR_X + 0.85, 1.15, OFFICE.maxZ + 0.23];

/** 机（日本の 素材 office/steel-desk。1.2 × 0.7m。+z が すわる がわ）。人は 窓（-z）を 向く。 */
export const DESK_Z = 0.0;
export const MY_X = -1.0;
export const OKUDA_X = -2.25;
export const CHAIR_Z = 0.78;
export const SEAT_STAND_Z = 1.45;
/** ノートパソコンを 置く 所（天板 0.72m）。 */
export const LAPTOP_Y = 0.72;
export const laptopAt = (x: number): V3 => [x, LAPTOP_Y, DESK_Z - 0.05];

/** ロッカー（手前の かべの 内がわ。4列 × 2段。自分のは 3番＝部屋から 見て 左から 3列目の 上。x の 小さい 方から 2列目）。 */
export const LOCKER = { x0: -2.75, colW: 0.42, cols: 4, rowH: 0.85, base: 0.12, depth: 0.45 };
export const LOCKER_Z = OFFICE.maxZ - LOCKER.depth / 2;
export const MY_LOCKER_COL = 1;
export const myLockerCenter = (): V3 => [
  LOCKER.x0 + LOCKER.colW * (MY_LOCKER_COL + 0.5),
  LOCKER.base + LOCKER.rowH * 1.5,
  OFFICE.maxZ - LOCKER.depth,
];

/** 右の かべの ルールの モニター（中心の z・高さ）。 */
export const RULE_Z = 0.4;
export const RULE_Y = 1.6;
export const RULE_W = 2.0;
export const RULE_H = 1.05;

/** 約束の 紙の テーブル（右の かべの 前）。 */
export const TABLE = { x: 4.35, z: 2.35, w: 1.0, d: 0.7, y: 0.72 };
export const NDA: V3 = [TABLE.x - 0.05, TABLE.y + 0.004, TABLE.z];
export const NDA_W = 0.24;
export const NDA_H = 0.33;

/** 窓の 横の モニター（設計の 図）と ホワイトボード。 */
export const DESIGN_MONITOR: V3 = [3.9, 0, -3.35];
export const WHITEBOARD: V3 = [OFFICE.maxX - 0.06, 0, -2.4];

/** 資料の 棚（左の かべ いっぱい）。 */
export const SHELF = { x: OFFICE.minX + 0.22, minZ: -3.7, maxZ: 2.6, h: 2.05, d: 0.42 };

/** 壁の 時計（手前の かべの 内がわ）。 */
export const CLOCK: V3 = [1.6, 2.2, OFFICE.maxZ - 0.02];

const WOOD_PANEL = { h: 0.94, face: "#e6c79d", rib: "#d8b083", cap: "#b98450", gap: 0.24 };
const WALL = "#fdf5e6";
const WALL_OUT = "#eef3ef";

export function officeGeometry(): THREE.BufferGeometry {
  const { minX, maxX, minZ, maxZ } = OFFICE;
  const W = maxX - minX;
  const D = maxZ - minZ;
  const cz = (minZ + maxZ) / 2;
  const H = OFFICE_H;
  const dl = DOOR_X - DOOR_W / 2;
  const dr = DOOR_X + DOOR_W / 2;
  const hw = HALLWAY;
  const parts: THREE.BufferGeometry[] = [
    // 床（明るい 木の 色）・じゅうたん（机の 島の 下）・天井
    box(W, 0.1, D, "#e3d6c1", { pos: [0, -0.05, cz] }),
    // ろうかと 部屋の かべの こしの 板
    ...wainscot("x", maxZ + 0.2, dr + 0.06, hw.maxX, 1, WOOD_PANEL),
    ...wainscot("x", hw.maxZ, hw.minX, hw.maxX, -1, WOOD_PANEL),
    ...wainscot("z", hw.maxX, hw.minZ, hw.maxZ, -1, WOOD_PANEL),
    ...wainscot("z", maxX, minZ + 0.3, maxZ, -1, WOOD_PANEL),
    ...wainscot("x", maxZ, LOCKER.x0 + LOCKER.colW * LOCKER.cols + 0.1, maxX, -1, WOOD_PANEL),
    // 天井の ふちの 木の 線
    box(W, 0.08, 0.05, "#d9ab78", { pos: [0, H - 0.08, maxZ - 0.03] }),
    box(0.05, 0.08, D, "#d9ab78", { pos: [maxX - 0.03, H - 0.08, cz] }),
    box(hw.maxX - hw.minX, 0.08, 0.05, "#d9ab78", {
      pos: [(hw.minX + hw.maxX) / 2, H - 0.08, maxZ + 0.23],
    }),
    ...[hw.minX + 0.03, hw.maxX - 0.03].map((x) =>
      box(0.05, 0.08, hw.maxZ - maxZ - 0.2, "#d9ab78", {
        pos: [x, H - 0.08, (hw.maxZ + maxZ + 0.2) / 2],
      }),
    ),
    box(W, 0.1, D, "#fcf9f3", { pos: [0, H + 0.05, cz] }),
    // 左右の かべ
    box(0.2, H, D, WALL, { pos: [minX - 0.1, H / 2, cz] }),
    box(0.2, H, D, WALL, { pos: [maxX + 0.1, H / 2, cz] }),
    // ルールの モニターの うしろの ミントの 板（右の かべ）
    box(0.04, 1.5, 2.6, "#d3efe8", { pos: [maxX - 0.02, RULE_Y, RULE_Z] }),
    // 手前の かべ（左に ドア）
    // ドアの 左は 大きい ガラス（ろうかから 部屋の 中と 窓の 景色が 見える。ガラスは 場面の 方で はる）
    box(SIDE_GLASS.x0 - minX, H, 0.2, WALL, {
      pos: [(minX + SIDE_GLASS.x0) / 2, H / 2, maxZ + 0.1],
    }),
    box(dl - SIDE_GLASS.x1, H, 0.2, WALL, { pos: [(SIDE_GLASS.x1 + dl) / 2, H / 2, maxZ + 0.1] }),
    box(SIDE_GLASS.x1 - SIDE_GLASS.x0, H - DOOR_H, 0.2, WALL, {
      pos: [(SIDE_GLASS.x0 + SIDE_GLASS.x1) / 2, DOOR_H + (H - DOOR_H) / 2, maxZ + 0.1],
    }),
    box(SIDE_GLASS.x1 - SIDE_GLASS.x0, SIDE_GLASS.y0, 0.2, "#d8b48c", {
      pos: [(SIDE_GLASS.x0 + SIDE_GLASS.x1) / 2, SIDE_GLASS.y0 / 2, maxZ + 0.1],
    }),
    ...[SIDE_GLASS.x0, SIDE_GLASS.x1].map((x) =>
      box(0.05, DOOR_H, 0.24, "#c9ced6", { pos: [x, DOOR_H / 2, maxZ + 0.1] }),
    ),
    box(SIDE_GLASS.x1 - SIDE_GLASS.x0, 0.05, 0.24, "#c9ced6", {
      pos: [(SIDE_GLASS.x0 + SIDE_GLASS.x1) / 2, DOOR_H, maxZ + 0.1],
    }),
    box(maxX - dr, H, 0.2, WALL, { pos: [(maxX + dr) / 2, H / 2, maxZ + 0.1] }),
    box(DOOR_W, H - DOOR_H, 0.2, WALL, { pos: [DOOR_X, DOOR_H + (H - DOOR_H) / 2, maxZ + 0.1] }),
    // ドアの 枠
    box(DOOR_W + 0.12, 0.06, 0.24, "#c9ced6", { pos: [DOOR_X, DOOR_H + 0.03, maxZ + 0.1] }),
    box(0.06, DOOR_H, 0.24, "#c9ced6", { pos: [dl - 0.03, DOOR_H / 2, maxZ + 0.1] }),
    box(0.06, DOOR_H, 0.24, "#c9ced6", { pos: [dr + 0.03, DOOR_H / 2, maxZ + 0.1] }),
    // 窓の かべ: 低い 台・上の かべ・上に 巻いた ブラインド・窓ぎわの 白い 台
    box(W, 0.12, 0.4, "#f1eadf", { pos: [0, 0.06, minZ - 0.05] }),
    box(W, 0.3, 0.25, WALL, { pos: [0, H - 0.15, minZ - 0.08] }),
    box(W, 0.12, 0.14, "#efe8da", { pos: [0, H - 0.36, minZ + 0.08] }),
    box(W, 0.05, 0.3, "#eadcc6", { pos: [0, 0.42, minZ + 0.2] }),
    // ろうか（床・天井・かべ）
    box(hw.maxX - hw.minX, 0.1, hw.maxZ - hw.minZ, "#e6ded0", {
      pos: [(hw.minX + hw.maxX) / 2, -0.05, (hw.minZ + hw.maxZ) / 2],
    }),
    box(hw.maxX - hw.minX, 0.1, hw.maxZ - hw.minZ, "#fcf9f3", {
      pos: [(hw.minX + hw.maxX) / 2, H + 0.05, (hw.minZ + hw.maxZ) / 2],
    }),
    box(hw.maxX - hw.minX, H, 0.2, WALL_OUT, {
      pos: [(hw.minX + hw.maxX) / 2, H / 2, hw.maxZ + 0.1],
    }),
    box(0.2, H, hw.maxZ - hw.minZ, WALL_OUT, {
      pos: [hw.minX - 0.1, H / 2, (hw.minZ + hw.maxZ) / 2],
    }),
    box(0.2, H, hw.maxZ - hw.minZ, WALL_OUT, {
      pos: [hw.maxX + 0.1, H / 2, (hw.minZ + hw.maxZ) / 2],
    }),
    // カードを 読む 機械の 台（ろうかの がわ）
    box(0.12, 0.18, 0.04, "#3b4250", { pos: [READER[0], READER[1], READER[2] - 0.01] }),
  ];
  // 窓の たての 枠
  for (let i = 0; i <= 8; i += 1) {
    const x = minX + i * 1.5;
    parts.push(
      box(0.08, H - 0.42, 0.12, "#fafaf7", { pos: [x, 0.12 + (H - 0.42) / 2, minZ - 0.05] }),
    );
  }
  // 約束の 紙の テーブル（白い 天板と 細い 足）
  parts.push(box(TABLE.w, 0.04, TABLE.d, "#fbfaf6", { pos: [TABLE.x, TABLE.y - 0.02, TABLE.z] }));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      parts.push(
        box(0.04, TABLE.y - 0.04, 0.04, "#c9ced6", {
          pos: [
            TABLE.x + sx * (TABLE.w / 2 - 0.06),
            (TABLE.y - 0.04) / 2,
            TABLE.z + sz * (TABLE.d / 2 - 0.06),
          ],
        }),
      );
  // 窓の 横の モニター（スタンドと 枠。画面の 絵は 別）
  const [mx, , mz] = DESIGN_MONITOR;
  parts.push(box(0.5, 0.04, 0.35, "#5b6270", { pos: [mx, 0.02, mz] }));
  parts.push(box(0.06, 1.05, 0.06, "#5b6270", { pos: [mx, 0.55, mz] }));
  parts.push(box(1.12, 0.7, 0.06, "#2b2f38", { pos: [mx, 1.4, mz] }));
  // ロッカー（4列 × 2段。自分の 3番の 上の 戸は 別に 動かす）
  parts.push(...lockerParts());
  // 資料の 棚（うしろの 板・たての 板・横の 板。ファイルの 背は 別の 絵）
  parts.push(...shelfParts());
  // ルールの モニターの 枠
  parts.push(
    box(0.06, RULE_H + 0.08, RULE_W + 0.08, "#2b2f38", {
      pos: [OFFICE.maxX - 0.05, RULE_Y, RULE_Z],
    }),
  );
  return merge(parts);
}

function lockerParts(): THREE.BufferGeometry[] {
  const L = LOCKER;
  const z = LOCKER_Z;
  const w = L.colW * L.cols;
  const h = L.base + L.rowH * 2;
  const x0 = L.x0;
  const parts: THREE.BufferGeometry[] = [
    box(w + 0.04, h, L.depth, "#aeb6bf", { pos: [x0 + w / 2, h / 2, z] }),
    box(w + 0.06, 0.04, L.depth + 0.02, "#9aa3ad", { pos: [x0 + w / 2, h + 0.02, z] }),
  ];
  for (let c = 0; c < L.cols; c += 1) {
    for (let r = 0; r < 2; r += 1) {
      if (c === MY_LOCKER_COL && r === 1) continue;
      const cx = x0 + L.colW * (c + 0.5);
      const cy = L.base + L.rowH * (r + 0.5);
      parts.push(
        box(L.colW - 0.03, L.rowH - 0.03, 0.02, "#c4cbd3", {
          pos: [cx, cy, z - L.depth / 2 - 0.01],
        }),
      );
      // 取っ手
      parts.push(
        box(0.02, 0.12, 0.02, "#6b7280", {
          pos: [cx + L.colW / 2 - 0.07, cy, z - L.depth / 2 - 0.03],
        }),
      );
    }
  }
  return parts;
}

function shelfParts(): THREE.BufferGeometry[] {
  const S = SHELF;
  const len = S.maxZ - S.minZ;
  const cz = (S.minZ + S.maxZ) / 2;
  const color = "#e9e2d4";
  const parts: THREE.BufferGeometry[] = [
    box(0.03, S.h, len, "#ddd4c2", { pos: [S.x - S.d / 2 + 0.015, S.h / 2, cz] }),
  ];
  for (let i = 0; i <= 5; i += 1) {
    const z = S.minZ + (len / 5) * i;
    parts.push(box(S.d, S.h, 0.03, color, { pos: [S.x, S.h / 2, z] }));
  }
  for (let k = 0; k <= 4; k += 1) {
    const y = 0.04 + k * ((S.h - 0.08) / 4);
    parts.push(box(S.d, 0.03, len, color, { pos: [S.x, y, cz] }));
  }
  return parts;
}

/** 天井の あかり（光る 板）。 */
export function officeLightsGeometry(): THREE.BufferGeometry {
  return merge([
    box(1.3, 0.04, 0.6, "#ffffff", { pos: [-1.6, OFFICE_H - 0.02, 0.2] }),
    box(1.3, 0.04, 0.6, "#ffffff", { pos: [1.6, OFFICE_H - 0.02, -1.6] }),
    box(1.3, 0.04, 0.6, "#ffffff", { pos: [3.6, OFFICE_H - 0.02, 1.6] }),
    box(1.3, 0.04, 0.6, "#ffffff", { pos: [-3.6, OFFICE_H - 0.02, -1.8] }),
    box(0.6, 0.04, 0.6, "#ffffff", { pos: [-4.2, OFFICE_H - 0.02, 5.3] }),
  ]);
}

/** 歩ける 所（ドアが 開く 前は ろうかだけ）。 */
export const ROOM_WALK: Rect = {
  minX: OFFICE.minX + 0.3,
  maxX: OFFICE.maxX - 0.3,
  minZ: OFFICE.minZ + 0.35,
  maxZ: OFFICE.maxZ - 0.3,
};
export const HALL_WALK: Rect = {
  minX: HALLWAY.minX + 0.3,
  maxX: HALLWAY.maxX - 0.3,
  minZ: HALLWAY.minZ + 0.3,
  maxZ: HALLWAY.maxZ - 0.3,
};
export const DOOR_WALK: Rect = {
  minX: DOOR_X - 0.35,
  maxX: DOOR_X + 0.35,
  minZ: OFFICE.maxZ - 0.5,
  maxZ: HALLWAY.minZ + 0.5,
};

/** 入れない 所（机・いす・棚・ロッカー・テーブル・窓の 横の モニター・植木）。 */
export const OFFICE_BLOCKS: Rect[] = [
  { minX: OKUDA_X - 0.62, maxX: MY_X + 0.62, minZ: DESK_Z - 0.38, maxZ: DESK_Z + 0.38 },
  { minX: SHELF.x - 0.25, maxX: SHELF.x + 0.25, minZ: SHELF.minZ, maxZ: SHELF.maxZ },
  {
    minX: LOCKER.x0,
    maxX: LOCKER.x0 + LOCKER.colW * LOCKER.cols,
    minZ: OFFICE.maxZ - LOCKER.depth,
    maxZ: OFFICE.maxZ,
  },
  {
    minX: TABLE.x - TABLE.w / 2,
    maxX: TABLE.x + TABLE.w / 2,
    minZ: TABLE.z - TABLE.d / 2,
    maxZ: TABLE.z + TABLE.d / 2,
  },
  {
    minX: DESIGN_MONITOR[0] - 0.4,
    maxX: DESIGN_MONITOR[0] + 0.4,
    minZ: DESIGN_MONITOR[2] - 0.25,
    maxZ: DESIGN_MONITOR[2] + 0.25,
  },
  { minX: OFFICE.maxX - 0.3, maxX: OFFICE.maxX, minZ: -3.2, maxZ: -1.6 },
];

// ── 絵（Canvas） ─────────────────────────────

const WHITE = "#ffffff";
const NAVY = "#1d3557";

/** 設計の 図（読めない 作り物。四角と 線と 色だけ。本物らしい 字・数字は 書かない）。 */
export function drawDesignDiagram(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f7fafc";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#3a6ea5";
  ctx.fillRect(0, 0, w, h * 0.09);
  const boxes: [number, number, string][] = [
    [0.08, 0.2, "#cfe3f7"],
    [0.4, 0.2, "#d8f0e3"],
    [0.72, 0.2, "#fde2cf"],
    [0.24, 0.56, "#e7defa"],
    [0.56, 0.56, "#cfe3f7"],
  ];
  ctx.strokeStyle = "#6b7a8f";
  ctx.lineWidth = h * 0.012;
  // 線（矢印の 代わり）
  ctx.beginPath();
  ctx.moveTo(w * 0.24, h * 0.36);
  ctx.lineTo(w * 0.36, h * 0.62);
  ctx.moveTo(w * 0.52, h * 0.36);
  ctx.lineTo(w * 0.68, h * 0.62);
  ctx.moveTo(w * 0.28, h * 0.28);
  ctx.lineTo(w * 0.4, h * 0.28);
  ctx.moveTo(w * 0.6, h * 0.28);
  ctx.lineTo(w * 0.72, h * 0.28);
  ctx.stroke();
  for (const [x, y, c] of boxes) {
    ctx.fillStyle = c;
    roundRect(ctx, w * x, h * y, w * 0.2, h * 0.18, h * 0.02);
    ctx.fill();
    ctx.stroke();
    // 字の 代わりの 灰色の 線
    ctx.fillStyle = "#9aa6b5";
    ctx.fillRect(w * (x + 0.03), h * (y + 0.06), w * 0.14, h * 0.018);
    ctx.fillRect(w * (x + 0.03), h * (y + 0.11), w * 0.09, h * 0.018);
  }
  ctx.fillStyle = "#c3ccd8";
  for (let i = 0; i < 3; i += 1)
    ctx.fillRect(w * 0.08, h * (0.84 + i * 0.045), w * 0.84, h * 0.015);
}

/** ホワイトボードの 書きこみ（四角と 矢印。字は 無い）。 */
export function drawBoardScribble(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = h * 0.012;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#2f6fb0";
  ctx.strokeRect(w * 0.08, h * 0.15, w * 0.24, h * 0.2);
  ctx.strokeRect(w * 0.42, h * 0.15, w * 0.24, h * 0.2);
  ctx.strokeStyle = "#d9674f";
  ctx.strokeRect(w * 0.25, h * 0.55, w * 0.3, h * 0.22);
  ctx.strokeStyle = "#333a44";
  ctx.beginPath();
  ctx.moveTo(w * 0.32, h * 0.25);
  ctx.lineTo(w * 0.42, h * 0.25);
  ctx.moveTo(w * 0.54, h * 0.35);
  ctx.lineTo(w * 0.44, h * 0.55);
  ctx.moveTo(w * 0.72, h * 0.2);
  ctx.quadraticCurveTo(w * 0.9, h * 0.4, w * 0.8, h * 0.7);
  ctx.stroke();
  ctx.strokeStyle = "#9aa6b5";
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(w * 0.1, h * (0.86 + i * 0.04));
    ctx.lineTo(w * (0.45 + i * 0.1), h * (0.86 + i * 0.04));
    ctx.stroke();
  }
}

/** ノートパソコンの 画面（開いて いる: 字の 無い 作業の 画面／ロック: こい 青に 白い かぎ）。 */
export function drawOfficeLaptop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  locked: boolean,
) {
  if (locked) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, NAVY);
    g.addColorStop(1, "#3a6ea5");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = h * 0.04;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.38, h * 0.1, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = WHITE;
    roundRect(ctx, w / 2 - h * 0.15, h * 0.38, h * 0.3, h * 0.22, h * 0.03);
    ctx.fill();
    drawRuby(ctx, t("sec.3d.locked"), w / 2, h * 0.88, {
      size: h * 0.13,
      color: WHITE,
      align: "center",
    });
    return;
  }
  ctx.fillStyle = "#f6f8fa";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(0, 0, w, h * 0.14);
  ctx.fillStyle = "#e3e8ee";
  ctx.fillRect(0, h * 0.14, w * 0.24, h * 0.86);
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i === 1 ? MINT : "#b6c0cc";
    ctx.fillRect(w * 0.03, h * (0.22 + i * 0.12), w * 0.17, h * 0.05);
  }
  for (let i = 0; i < 7; i += 1) {
    ctx.fillStyle = i % 3 === 0 ? "#3a6ea5" : i % 3 === 1 ? "#8c959f" : CORAL;
    ctx.fillRect(
      w * (0.3 + (i % 2) * 0.04),
      h * (0.22 + i * 0.1),
      w * (0.3 + ((i * 13) % 30) / 100),
      h * 0.04,
    );
  }
}

/** ロッカーの 番号の 札（数字だけ）。 */
export function drawLockerNo(ctx: CanvasRenderingContext2D, w: number, h: number, n: number) {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#3b4250";
  ctx.font = `800 ${h * 0.75}px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(n), w / 2, h * 0.55);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** 資料の 棚の ファイルの 背（色と 番号。番号は 「1-1」の 形）。 */
export function drawShelfSpines(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  const colors = ["#7fa7d9", "#8fd8c8", "#f2c38b", "#c9b7ef", "#f2a7a0", "#a7d39b"];
  const rows = 4;
  const rowH = h / rows;
  let s = 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let r = 0; r < rows; r += 1) {
    let x = w * 0.004;
    let n = 1;
    while (x < w * 0.99) {
      const fw = w * (0.012 + rnd() * 0.006);
      const fh = rowH * (0.72 + rnd() * 0.12);
      if (x + fw > w * 0.995) break;
      // 棚の たての 板の 所は あける
      const k = (x / w) * 5;
      if (Math.abs(k - Math.round(k)) * (w / 5) < w * 0.006) {
        x += w * 0.008;
        continue;
      }
      const c = colors[Math.floor(rnd() * colors.length)]!;
      ctx.fillStyle = c;
      ctx.fillRect(x, (r + 1) * rowH - fh - rowH * 0.04, fw - w * 0.0015, fh);
      ctx.fillStyle = WHITE;
      ctx.fillRect(x + fw * 0.15, (r + 1) * rowH - fh + rowH * 0.06, fw * 0.6, fh * 0.32);
      ctx.save();
      ctx.translate(x + fw * 0.45, (r + 1) * rowH - fh + rowH * 0.22);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = "#3b4250";
      ctx.font = `800 ${fw * 0.5}px ${FONT_FAMILY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${r + 1}-${n}`, 0, 0);
      ctx.restore();
      n += 1;
      x += fw;
    }
  }
}

/** 壁の 時計（はりの ある 時計。hour・minute で はりの 向きが 決まる）。 */
export function drawWallClock(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  hour: number,
  minute: number,
  clear = true,
) {
  const r = Math.min(w, h) / 2;
  if (clear) ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#3b4250";
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, r * 0.98, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, r * 0.88, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3b4250";
  ctx.font = `800 ${r * 0.24}px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 1; i <= 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.fillText(String(i), w / 2 + Math.sin(a) * r * 0.68, h / 2 - Math.cos(a) * r * 0.68);
  }
  const hand = (ang: number, len: number, width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2 + Math.sin(ang) * len, h / 2 - Math.cos(ang) * len);
    ctx.stroke();
  };
  hand((((hour % 12) + minute / 60) / 12) * Math.PI * 2, r * 0.45, r * 0.09, "#3b4250");
  hand((minute / 60) * Math.PI * 2, r * 0.7, r * 0.05, "#3b4250");
  ctx.fillStyle = CORAL;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, r * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** 3つの ルールの 絵（V10）。lit は 光る 番号（0 は どれも 光らない）。 */
export function drawRules(ctx: CanvasRenderingContext2D, w: number, h: number, lit: number) {
  ctx.fillStyle = "#1f3b4d";
  ctx.fillRect(0, 0, w, h);
  drawRuby(ctx, t("neon.rulesTitle"), w / 2, h * 0.17, {
    size: h * 0.085,
    color: WHITE,
    align: "center",
  });
  const keys = ["neon.rule1", "neon.rule2", "neon.rule3"] as const;
  const cw = w * 0.29;
  const ch = h * 0.66;
  for (let i = 0; i < 3; i += 1) {
    const x = w * 0.035 + i * (cw + w * 0.035);
    const y = h * 0.26;
    const on = lit === i + 1;
    const dim = lit !== 0 && !on;
    ctx.globalAlpha = dim ? 0.45 : 1;
    ctx.fillStyle = on ? "#fff4d6" : "#f4f7fa";
    roundRect(ctx, x, y, cw, ch, h * 0.03);
    ctx.fill();
    if (on) {
      ctx.strokeStyle = "#ffb347";
      ctx.lineWidth = h * 0.025;
      ctx.stroke();
    }
    // 番号の 丸
    ctx.fillStyle = MINT_DEEP;
    ctx.beginPath();
    ctx.arc(x + cw * 0.14, y + ch * 0.12, h * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.font = `800 ${h * 0.06}px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), x + cw * 0.14, y + ch * 0.125);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    drawRuleIcon(ctx, i, x + cw / 2, y + ch * 0.45, ch * 0.28);
    drawRuby(ctx, t(keys[i]!), x + cw / 2, y + ch * 0.9, {
      size: h * 0.06,
      color: "#1f2328",
      align: "center",
    });
    ctx.globalAlpha = 1;
  }
}

/** ルールの 絵（①口に 指 ②ロッカーと スマホ ③画面と かぎ）。 */
function drawRuleIcon(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, s: number) {
  if (i === 0) {
    // 顔と、口の 前に 立てた 指
    ctx.fillStyle = "#f3d2b6";
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3b2c23";
    ctx.beginPath();
    ctx.arc(cx - s * 0.25, cy - s * 0.15, s * 0.07, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.25, cy - s * 0.15, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - s * 0.18, cy + s * 0.3, s * 0.36, s * 0.05);
    ctx.fillStyle = "#e9b48f";
    roundRect(ctx, cx - s * 0.07, cy + s * 0.02, s * 0.14, s * 0.6, s * 0.07);
    ctx.fill();
    return;
  }
  if (i === 1) {
    // ロッカーの 戸と、中に 入る スマホ
    ctx.fillStyle = "#aeb6bf";
    roundRect(ctx, cx - s * 0.45, cy - s * 0.7, s * 0.9, s * 1.4, s * 0.06);
    ctx.fill();
    ctx.fillStyle = "#6b7280";
    ctx.fillRect(cx + s * 0.25, cy - s * 0.1, s * 0.06, s * 0.25);
    ctx.fillStyle = "#2b2f38";
    roundRect(ctx, cx - s * 0.75, cy - s * 0.1, s * 0.38, s * 0.66, s * 0.06);
    ctx.fill();
    ctx.fillStyle = "#8fd8f8";
    ctx.fillRect(cx - s * 0.7, cy - s * 0.03, s * 0.28, s * 0.5);
    return;
  }
  // 画面と かぎ
  ctx.fillStyle = "#2b2f38";
  roundRect(ctx, cx - s * 0.8, cy - s * 0.55, s * 1.6, s * 1.0, s * 0.06);
  ctx.fill();
  ctx.fillStyle = "#3a6ea5";
  ctx.fillRect(cx - s * 0.72, cy - s * 0.47, s * 1.44, s * 0.84);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = s * 0.1;
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.1, s * 0.18, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = WHITE;
  roundRect(ctx, cx - s * 0.27, cy - s * 0.1, s * 0.54, s * 0.38, s * 0.05);
  ctx.fill();
  ctx.fillStyle = "#5b6270";
  ctx.fillRect(cx - s * 0.1, cy + s * 0.45, s * 0.2, s * 0.15);
  ctx.fillRect(cx - s * 0.35, cy + s * 0.58, s * 0.7, s * 0.06);
}

/** 約束の 紙（V11）。progress は 名前を 書いた 割合（0〜1）。 */
export function drawNda(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  name: string,
  progress: number,
) {
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(0, 0, w, h);
  drawRuby(ctx, t("neon.ndaTitle"), w / 2, h * 0.14, {
    size: h * 0.06,
    color: "#1f2328",
    align: "center",
  });
  ctx.fillStyle = "#c3ccd8";
  for (let i = 0; i < 8; i += 1)
    ctx.fillRect(w * 0.1, h * (0.24 + i * 0.065), w * (i % 3 === 2 ? 0.55 : 0.8), h * 0.014);
  drawRuby(ctx, t("neon.ndaName"), w * 0.1, h * 0.86, { size: h * 0.04, color: "#4a5b78" });
  ctx.fillStyle = "#8c959f";
  ctx.fillRect(w * 0.3, h * 0.875, w * 0.6, h * 0.006);
  if (progress <= 0 || !name) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(w * 0.3, h * 0.76, w * 0.6 * Math.min(1, progress), h * 0.13);
  ctx.clip();
  ctx.fillStyle = "#1f2d6b";
  ctx.font = `700 ${h * 0.06}px ${FONT_FAMILY}`;
  ctx.fillText(name, w * 0.32, h * 0.865, w * 0.56);
  ctx.restore();
}

/** 撮った 写真（V9）。景色の 絵と、右はしに 窓の 横の モニター（設計の 図）。 */
export function drawPhoto(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, "#9fd4f5");
  sky.addColorStop(1, "#dff1fb");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // 遠くの 山
  ctx.fillStyle = "#c3cbe8";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.5);
  for (let i = 0; i <= 8; i += 1) ctx.lineTo(w * (i / 8), h * (i % 2 ? 0.4 : 0.48));
  ctx.lineTo(w, h * 0.55);
  ctx.lineTo(0, h * 0.55);
  ctx.fill();
  // 町（小さい 四角）
  ctx.fillStyle = "#e9e3d5";
  ctx.fillRect(0, h * 0.52, w, h * 0.48);
  const cols = ["#ffdfc2", "#ccf3da", "#ffd6e6", "#cceaff", "#e8d8ff", "#fff3b8"];
  let s = 3;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 70; i += 1) {
    const x = rnd() * w;
    const y = h * (0.55 + rnd() * 0.42);
    const bw = w * (0.02 + rnd() * 0.03) * (0.5 + (y / h) * 0.8);
    const bh = bw * (0.6 + rnd() * 1.4);
    ctx.fillStyle = cols[Math.floor(rnd() * cols.length)]!;
    ctx.fillRect(x, y - bh, bw, bh);
  }
  ctx.fillStyle = "#9fd3ea";
  ctx.fillRect(0, h * 0.68, w, h * 0.03);
  // 窓の 枠
  ctx.fillStyle = "#fafaf7";
  ctx.fillRect(w * 0.33, 0, w * 0.012, h);
  // 右はしの モニター（設計の 図）
  ctx.fillStyle = "#2b2f38";
  ctx.fillRect(w * 0.66, h * 0.18, w * 0.32, h * 0.46);
  ctx.save();
  ctx.translate(w * 0.675, h * 0.2);
  drawDesignDiagram(ctx, w * 0.29, h * 0.42);
  ctx.restore();
  ctx.fillStyle = "#5b6270";
  ctx.fillRect(w * 0.81, h * 0.64, w * 0.02, h * 0.36);
}

/** 写真の 中の 赤い 枠の 位置（写真の 左上からの 割合）。 */
export const PHOTO_ALERT = { x: 0.65, y: 0.16, w: 0.34, h: 0.5 };

/**
 * 窓の 横の モニターに 出す、2つの 店の レシート（docs/design/19_案件の構成.md §10-1。「仕様書の とおりに 作る」の 場面5・6）。
 * mismatch = 自分で 決めた とき（A店 4ポイント・B店 2ポイント。赤い ✕）／ match = 仕様書が 直った あと（どちらも 2ポイント。緑の ○）。
 * こい 地の 上の 字は 白（tomy さん 2026-11-22）。
 */
export function drawShops(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: "mismatch" | "match",
) {
  const ok = kind === "match";
  ctx.fillStyle = "#1f3b4d";
  ctx.fillRect(0, 0, w, h);
  drawRuby(ctx, t("neon.shopsTitle"), w / 2, h * 0.16, {
    size: h * 0.075,
    color: WHITE,
    align: "center",
  });
  drawRuby(ctx, t("neon.halfItem"), w / 2, h * 0.3, {
    size: h * 0.06,
    color: WHITE,
    align: "center",
  });
  const shops: [string, number][] = [
    [t("neon.shopA"), ok ? 2 : 4],
    [t("neon.shopB"), 2],
  ];
  const cw = w * 0.36;
  const ch = h * 0.42;
  shops.forEach(([name, n], i) => {
    const x = i === 0 ? w * 0.08 : w * 0.56;
    const y = h * 0.37;
    ctx.fillStyle = "#fffdf7";
    roundRect(ctx, x, y, cw, ch, h * 0.025);
    ctx.fill();
    drawRuby(ctx, name, x + cw / 2, y + ch * 0.36, {
      size: h * 0.065,
      color: "#1f2328",
      align: "center",
    });
    drawRuby(ctx, t("neon.pointsN", { n }), x + cw / 2, y + ch * 0.8, {
      size: h * 0.08,
      color: ok ? "#1a7f37" : "#b3261e",
      align: "center",
    });
  });
  // まん中の しるし（✕ か ○）
  ctx.strokeStyle = ok ? "#5fd38d" : "#ff6b5e";
  ctx.lineWidth = h * 0.03;
  const cx = w / 2;
  const cy = h * 0.58;
  const r = h * 0.06;
  ctx.beginPath();
  if (ok) ctx.arc(cx, cy, r, 0, Math.PI * 2);
  else {
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r);
    ctx.lineTo(cx - r, cy + r);
  }
  ctx.stroke();
  drawRuby(ctx, t(ok ? "neon.match" : "neon.mismatch"), w / 2, h * 0.93, {
    size: h * 0.07,
    color: WHITE,
    align: "center",
  });
}

// ── カードが ない！（ステージ card。docs/design/19_案件の構成.md §13） ──

/** ろうかの かべの「もしも」の 絵（ドアの 左）。大きさ（m）。 */
export const IMAGINE: V3 = [DOOR_X - 1.15, 1.5, OFFICE.maxZ + 0.245];
export const IMAGINE_W = 1.0;
export const IMAGINE_H = 0.75;

/**
 * 「もしも」の 絵: 左に 時計（はりが 進む）、右に ゲートと、ほかの 人が 拾った カードで 入る 様子。
 * 上の 題は「1時間 あと……」か「次の 日の 朝……」。こい 地に 白い 字（ふりがなも 白）。
 */
export function drawImagine(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: "1h" | "tomorrow",
  hour: number,
  minute: number,
) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#33415c";
  roundRect(ctx, 0, 0, w, h, h * 0.06);
  ctx.fill();
  // もや（考えて いる 絵の 丸い ふち）
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.setLineDash([h * 0.03, h * 0.025]);
  ctx.lineWidth = h * 0.012;
  roundRect(ctx, w * 0.02, h * 0.02, w * 0.96, h * 0.96, h * 0.05);
  ctx.stroke();
  ctx.setLineDash([]);
  drawRuby(ctx, t(kind === "1h" ? "card.imagine1h" : "card.imagineTomorrow"), w / 2, h * 0.17, {
    size: h * 0.075,
    color: WHITE,
    align: "center",
  });
  // 時計（左）
  const cs = h * 0.56;
  ctx.save();
  ctx.translate(w * 0.06, h * 0.3);
  drawWallClock(ctx, cs, cs, hour, minute, false);
  ctx.restore();
  // ゲート（右）: 2本の 柱と 開いた 板
  const gx = w * 0.56;
  const gy = h * 0.88;
  ctx.fillStyle = "#c9d2dc";
  ctx.fillRect(gx, gy - h * 0.34, w * 0.05, h * 0.34);
  ctx.fillRect(gx + w * 0.3, gy - h * 0.34, w * 0.05, h * 0.34);
  ctx.fillStyle = "#7fd3c4";
  ctx.fillRect(gx + w * 0.012, gy - h * 0.37, w * 0.026, h * 0.03);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(gx + w * 0.05, gy - h * 0.2, w * 0.05, h * 0.02);
  ctx.fillRect(gx + w * 0.2, gy - h * 0.2, w * 0.05, h * 0.02);
  // 知らない 人（かげ）と、手に カード
  const px = gx + w * 0.175;
  ctx.fillStyle = "#11161f";
  ctx.beginPath();
  ctx.arc(px, gy - h * 0.43, h * 0.06, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, px - h * 0.07, gy - h * 0.36, h * 0.14, h * 0.36, h * 0.04);
  ctx.fill();
  ctx.fillStyle = WHITE;
  roundRect(ctx, px + h * 0.07, gy - h * 0.27, h * 0.06, h * 0.08, h * 0.01);
  ctx.fill();
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(px + h * 0.07, gy - h * 0.27, h * 0.06, h * 0.018);
  // 「？」
  ctx.fillStyle = "#ffd166";
  ctx.font = `900 ${h * 0.16}px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", px + h * 0.13, gy - h * 0.52);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** カードを 読む 機械の 上の 画面: 自分の 入館証と「停止」（白い 地に 赤い 判）。 */
export function drawPassStopped(ctx: CanvasRenderingContext2D, w: number, h: number, name: string) {
  ctx.fillStyle = "#f4f7fa";
  roundRect(ctx, 0, 0, w, h, h * 0.08);
  ctx.fill();
  ctx.fillStyle = MINT_DEEP;
  ctx.fillRect(0, 0, w, h * 0.24);
  drawRuby(ctx, t("card.passTitle"), w / 2, h * 0.2, {
    size: h * 0.12,
    color: WHITE,
    align: "center",
  });
  if (name)
    drawRuby(ctx, name, w * 0.3, h * 0.62, { size: h * 0.13, color: "#1f2328", align: "center" });
  // 停止の 判（赤い わく）
  ctx.save();
  ctx.translate(w * 0.72, h * 0.62);
  ctx.rotate(-0.12);
  ctx.strokeStyle = "#d1242f";
  ctx.lineWidth = h * 0.04;
  roundRect(ctx, -w * 0.22, -h * 0.22, w * 0.44, h * 0.4, h * 0.05);
  ctx.stroke();
  drawRuby(ctx, t("card.stopped"), 0, h * 0.1, {
    size: h * 0.17,
    color: "#d1242f",
    align: "center",
  });
  ctx.restore();
}

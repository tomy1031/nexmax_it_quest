import * as THREE from "three";
import type { MadoriPlan } from "@/content/schema";
import { artPart, binders, mergeArt } from "@/factory/art-parts";
import { block, box, cyl, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { glint, put } from "@/stages/life/konbini-parts";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import type { Rect, V3 } from "@/three/layout";

/**
 * 不動産屋（部屋を 紹介する 店）の 3D の 形（FudosanScene が 使う）。docs/design/25_生活のステージ2.md。
 * 作り物の「もこもこ不動産」。実在の 店の 名前・ロゴは 使わない。新しい モデルは 足して いない（形は 全部 プログラム）。
 *
 * 部屋: x -4.5〜4.5・z -3〜3・高さ 3。入口は 手前（+z）の ガラスの かべの 右。外（z 3〜6）は 歩道。
 *   まん中 = すわって 話す カウンター（2か所。自分は 右）／おく = 書類の たな／右の かべ = おすすめの 部屋の 紙／左 = 待つ いす
 */
export const ROOM_W = 9;
export const ROOM_D = 6;
export const WALL_H = 3;
export const FRONT_Z = 3;
export const DOOR_X = 2.9;
export const DOOR_W = 1.5;

export const COUNTER_X0 = -3.2;
export const COUNTER_X1 = 2.0;
export const COUNTER_Z = -0.6;
export const COUNTER_Y = 0.74;
/** 不動産屋の 人（カウンターの おく。+z を 向く）と、自分の いす。 */
export const STAFF_POS: V3 = [0.7, 0, -1.4];
export const SEAT: V3 = [0.7, 0, 0.35];
/** 店の 人が 立つ 台の 高さ（カウンターの 上に 顔が 出る ように）。 */
export const STAFF_Y = 0.27;
/** となりの 席（ほかの 客）。 */
export const STAFF2_POS: V3 = [-1.9, 0, -1.4];
export const SEAT2: V3 = [-1.9, 0, 0.35];

export const FUDOSAN_WALK: Rect[] = [
  { minX: -4.2, maxX: 4.2, minZ: 0.1, maxZ: 2.75 },
  { minX: 2.3, maxX: 4.2, minZ: -0.9, maxZ: 0.2 },
  { minX: DOOR_X - 0.5, maxX: DOOR_X + 0.5, minZ: 2.6, maxZ: 3.5 },
  { minX: -4.5, maxX: 4.5, minZ: 3.4, maxZ: 5.6 },
];
export const FUDOSAN_BLOCKS: Rect[] = [
  { minX: COUNTER_X0 - 0.1, maxX: COUNTER_X1 + 0.1, minZ: -1.2, maxZ: 0 },
  { minX: SEAT2[0] - 0.4, maxX: SEAT2[0] + 0.4, minZ: 0, maxZ: 0.75 },
  { minX: -4.5, maxX: -3.7, minZ: 1.0, maxZ: 2.8 },
  { minX: 3.6, maxX: 4.5, minZ: -1.2, maxZ: -0.5 },
];

/** 不動産屋の 人（名前の 無い 人。こい 青の 上着）。 */
export const FUDOSAN_LOOK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#4a3426",
  hairStyle: "lob",
  height: 160,
  eyes: "lashes",
  suit: "#2f5f7d",
  shirt: "#ffffff",
  tie: "#e8b04a",
  pants: "#2d3a48",
  bag: false,
  mouth: "open",
  suitNeck: "scarf",
  bagStyle: "none",
} as AvatarConfig;

export const BLUE = "#2f6e8f";
const WALL = "#fbf6ec";
const WOOD = "#d9b283";
const WOOD_DARK = "#c69c6a";
const STEEL = "#e6eaec";
const SEAT_C = "#7fb6cf";

/** 客の いす（せもたれつき。-z を 向く）。 */
function chair([x, , z]: V3): THREE.BufferGeometry[] {
  return put(
    [
      // すわる 所は アバターの 腰の 下（0.23）に 合わせる
      box(0.44, 0.07, 0.44, SEAT_C, { pos: [0, 0.19, 0] }),
      box(0.44, 0.4, 0.06, SEAT_C, { pos: [0, 0.42, 0.24], rot: [0.12, 0, 0] }),
      ...[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => cyl(0.018, 0.17, STEEL, { pos: [sx * 0.18, 0.085, sz * 0.18] })),
      ),
    ],
    [x, 0, z],
  );
}

export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.1, ROOM_D, "#e9dcc4", { pos: [0, -0.05, 0] }),
    // 外の 歩道
    box(ROOM_W + 8, 0.1, 5, "#cfd3d6", { pos: [0, -0.06, 5.5] }),
    // かべ（おく・左・右）と こしの 板
    box(ROOM_W, WALL_H, 0.15, WALL, { pos: [0, WALL_H / 2, -3.075] }),
    box(0.15, WALL_H, ROOM_D, WALL, { pos: [-4.575, WALL_H / 2, 0] }),
    box(0.15, WALL_H, ROOM_D, WALL, { pos: [4.575, WALL_H / 2, 0] }),
    box(ROOM_W, 0.09, 0.03, WOOD_DARK, { pos: [0, 0.045, -2.98] }),
    box(0.03, 0.09, ROOM_D, WOOD_DARK, { pos: [-4.48, 0.045, 0] }),
    box(0.03, 0.09, ROOM_D, WOOD_DARK, { pos: [4.48, 0.045, 0] }),
    // カウンター（木の 前板・白い 天板・青い 帯）
    block(COUNTER_X1 - COUNTER_X0, COUNTER_Y - 0.04, 0.6, WOOD, {
      pos: [(COUNTER_X0 + COUNTER_X1) / 2, 0, COUNTER_Z - 0.05],
    }),
    box(COUNTER_X1 - COUNTER_X0 + 0.06, 0.05, 0.86, "#fffaf0", {
      pos: [(COUNTER_X0 + COUNTER_X1) / 2, COUNTER_Y - 0.025, COUNTER_Z + 0.02],
    }),
    box(COUNTER_X1 - COUNTER_X0, 0.07, 0.02, BLUE, {
      pos: [(COUNTER_X0 + COUNTER_X1) / 2, 0.52, COUNTER_Z + 0.26],
    }),
    // 席の 間の しきり
    box(0.04, 0.5, 0.7, "#eef3f5", { pos: [-0.6, COUNTER_Y + 0.25, COUNTER_Z + 0.02] }),
    ...chair(SEAT),
    ...chair(SEAT2),
    // カウンターの 上の パソコン
    // （自分の 席の ほうは、店の 人の 顔が かくれないように 左に 置く）
    ...[STAFF_POS[0] - 0.72, STAFF2_POS[0] - 0.72].flatMap((x) => [
      box(0.42, 0.28, 0.025, "#2a2d33", {
        pos: [x, COUNTER_Y + 0.26, -0.75],
        rot: [0, -0.35, 0],
      }),
      cyl(0.015, 0.14, STEEL, { pos: [x, COUNTER_Y + 0.07, -0.77] }),
      block(0.2, 0.012, 0.14, STEEL, { pos: [x, COUNTER_Y, -0.77] }),
    ]),
    // 店の 人の 足もとの 台
    ...[STAFF_POS, STAFF2_POS].map(([x, , z]) =>
      block(1.3, STAFF_Y, 0.8, "#e3c398", { pos: [x, 0, z] }),
    ),
    // おくの かべの 絵（明るい 部屋 3まい）
    ...[0, 1, 2].flatMap((i) =>
      put(
        [
          box(0.74, 0.58, 0.03, "#fffaf0", { surf: null }),
          box(0.78, 0.62, 0.018, WOOD, { pos: [0, 0, -0.008] }),
          artPart("mise-rooms", { at: [0, 0, 0.0165], size: [0.66, 0.497], cell: i }),
        ],
        [-1.0 + i * 0.85, 1.52, -2.98],
      ),
    ),
    // 左: 待つ いす（長い いすと 本の 台）
    block(0.6, 0.4, 1.5, "#cfe0e8", { pos: [-4.1, 0, 1.9] }),
    box(0.14, 0.5, 1.5, "#b6cfda", { pos: [-4.38, 0.6, 1.9] }),
    // 右: 紙を 入れる 台
    block(0.7, 0.8, 0.5, WOOD, { pos: [4.05, 0, -0.85] }),
    box(0.74, 0.03, 0.54, "#fffaf0", { pos: [4.05, 0.81, -0.85] }),
    ...Array.from({ length: 3 }, (_, i) =>
      block(0.17, 0.03 + i * 0.015, 0.24, ["#fff6d8", "#e6f3f8", "#fbe3dc"][i]!, {
        pos: [3.82 + i * 0.22, 0.825, -0.85],
      }),
    ),
  ];
  // おくの たな（書類の ファイル。左右 2つ。まん中は 店の 名前）
  for (const x of [-3.2, 2.9]) {
    parts.push(block(2.2, 2.0, 0.36, "#efe3cd", { pos: [x, 0, -2.8] }));
    for (let r = 0; r < 4; r += 1) {
      const y = 0.095 + r * 0.48;
      const k = r + (x > 0 ? 5 : 0);
      parts.push(box(2.2, 0.03, 0.4, WOOD_DARK, { pos: [x, y - 0.015, -2.79] }));
      // 1だんは 半分だけ ファイルに して、家の 模型と 箱を おく
      const model = r === (x > 0 ? 1 : 2);
      parts.push(
        ...put(
          [binders(model ? 1.0 : 2.1, 0.42, k)],
          [x + (model ? (x > 0 ? 0.55 : -0.55) : 0), y, -2.615],
        ),
      );
      if (model) parts.push(...put(houseModel(), [x + (x > 0 ? -0.62 : 0.62), y, -2.62]));
    }
    for (const s of [-1, 1])
      parts.push(box(0.05, 2.0, 0.42, WOOD, { pos: [x + s * 1.09, 1.0, -2.79] }));
    parts.push(box(2.24, 0.05, 0.44, WOOD, { pos: [x, 2.02, -2.79] }));
  }
  parts.push(...frontWall());
  return mergeArt(parts);
}

/** 家の 模型（白い かべ・赤い 屋根・木 2本。たなの 上）。 */
function houseModel(): THREE.BufferGeometry[] {
  return [
    block(0.62, 0.02, 0.2, "#a9d38c", { surf: null }),
    block(0.24, 0.15, 0.14, "#fffaf0", { pos: [-0.12, 0.02, 0], surf: null }),
    box(0.17, 0.02, 0.18, "#e2705c", { pos: [-0.195, 0.2, 0], rot: [0, 0, 0.6] }),
    box(0.17, 0.02, 0.18, "#e2705c", { pos: [-0.045, 0.2, 0], rot: [0, 0, -0.6] }),
    box(0.05, 0.08, 0.01, "#b9793f", { pos: [-0.15, 0.06, 0.072] }),
    box(0.05, 0.05, 0.01, "#9fd3ec", { pos: [-0.06, 0.1, 0.072] }),
    ...[0.12, 0.24].flatMap((x, i) => [
      cyl(0.01, 0.07, "#a0673a", { pos: [x, 0.05, 0] }, 6),
      cyl(0.055, 0.11 + i * 0.03, i ? "#6cb85a" : "#86cc72", { pos: [x, 0.13 + i * 0.015, 0] }, 10),
    ]),
  ];
}

/** 手前の ガラスの かべの わく と、開いた 自動ドア、外の 看板の 台。 */
function frontWall(): THREE.BufferGeometry[] {
  const l = DOOR_X - DOOR_W / 2;
  const r = DOOR_X + DOOR_W / 2;
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W + 0.3, 0.7, 0.3, BLUE, { pos: [0, 2.75, FRONT_Z + 0.1] }),
    box(l + 4.5, 0.3, 0.12, WOOD_DARK, { pos: [(l - 4.5) / 2, 0.15, FRONT_Z] }),
    box(4.5 - r, 0.3, 0.12, WOOD_DARK, { pos: [(r + 4.5) / 2, 0.15, FRONT_Z] }),
    box(DOOR_W, 0.012, 0.9, "#7d8f95", { pos: [DOOR_X, 0.005, 2.4] }),
  ];
  for (const x of [-4.46, -2.9, -1.5, l, r, 4.46])
    parts.push(box(0.07, 2.4, 0.09, STEEL, { pos: [x, 1.2, FRONT_Z] }));
  return parts;
}

/** ガラス（手前の かべと、左右に 開いた ドア）。 */
export function glassGeometry(): THREE.BufferGeometry {
  const l = DOOR_X - DOOR_W / 2;
  return merge([
    box(l + 4.5, 2.1, 0.02, "#ffffff", { pos: [(l - 4.5) / 2, 1.35, FRONT_Z] }),
    box(0.7, 2.3, 0.02, "#ffffff", { pos: [l - 0.35, 1.2, FRONT_Z - 0.07] }),
    ...[-3.7, -2.2, -0.2, 1.2].flatMap((x) => put(glint(1.2, 2.06), [x, 1.35, FRONT_Z + 0.014])),
  ]);
}

// ── 紙 ──
const FILL: Record<MadoriPlan["rooms"][number]["kind"], string> = {
  heya: "#f7e6c4",
  kitchen: "#ffd9c2",
  ldk: "#f4ead6",
  furo: "#cfe9f7",
  toilet: "#dfe6f6",
  genkan: "#d9d3c7",
};

/** 間取り図を かく（部屋の 色と 線。x・y・w・h は px）。 */
export function drawPlan(
  ctx: CanvasRenderingContext2D,
  plan: MadoriPlan,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.strokeStyle = "#3b4350";
  for (const r of plan.rooms) {
    const rx = x + (r.x / 100) * w;
    const ry = y + (r.y / 100) * h;
    const rw = (r.w / 100) * w;
    const rh = (r.h / 100) * h;
    ctx.fillStyle = FILL[r.kind];
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.font = `${Math.min(rw, rh) * 0.5}px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#24343a";
    ctx.fillText(r.icon, rx + rw / 2, ry + rh / 2);
  }
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = Math.max(3, w * 0.025);
  ctx.strokeRect(x, y, w, h);
}

/** カウンターの 上の 間取り図の 紙 1まい。 */
export function drawPlanPaper(
  ctx: CanvasRenderingContext2D,
  plan: MadoriPlan,
  rent: string,
  w: number,
  h: number,
): void {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 0, w, h * 0.2);
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${h * 0.15}px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.fillText(plan.type, w / 2, h * 0.155);
  drawPlan(ctx, plan, w * 0.07, h * 0.25, w * 0.86, h * 0.5);
  drawRuby(ctx, rent, w / 2, h * 0.94, { size: h * 0.1, color: "#24343a", align: "center" });
}

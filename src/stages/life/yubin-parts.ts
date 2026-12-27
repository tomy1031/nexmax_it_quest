import * as THREE from "three";
import { block, box, cyl, merge } from "@/factory/kit";
import {
  BIN_D,
  BIN_Z,
  FRONT_Z,
  GATE_X,
  KANRININ_POS,
  OKIBA,
  ROAD_Z,
} from "@/stages/life/gomi-parts";
import type { Rect, Shot, V3 } from "@/three/layout";

/**
 * 不在票と 再配達の ステージの 形（docs/design/08_ランチと飲み会.md §5-7）。
 * 場所は ごみの ステージと 同じ マンション「コーポさくら」の 1階の 前（gomi-parts.ts の 地面・入口・門・ごみ置き場を 使い回す）。
 * 夕方 7時20分。入口の 左に 集合郵便受け（3階 × 3部屋）と 宅配ボックス。
 */

/** 郵便受けの 部屋（下から 1階・2階・3階。左から 01・02・03）。 */
export const ROOMS = ["101", "102", "103", "201", "202", "203", "301", "302", "303"] as const;
export type RoomNo = (typeof ROOMS)[number];
/** 自分の 部屋（区役所の 住民票と 同じ）。 */
export const MY_ROOM: RoomNo = "203";

/** 郵便受けの 箱の まん中と 大きさ。 */
export const POST_X = -4.45;
export const POST_FRONT = FRONT_Z + 0.37;
export const DOOR_W = 0.31;
export const DOOR_H = 0.3;

/** 1つの ふたの まん中（前の 面）。 */
export function doorPos(room: RoomNo): V3 {
  const floor = Number(room[0]) - 1;
  const col = Number(room[2]) - 1;
  return [POST_X - 0.35 + col * 0.35, 1.0 + floor * 0.36, POST_FRONT];
}

/** 宅配ボックス（郵便受けの 右）。 */
export const BOX_X = -3.3;
export const BOX_W = 0.9;
export const BOX_H = 1.75;

/** 手に 取った 不在票が うかぶ 所（郵便受けの 右の 前。カメラに 向ける）と 大きさ。 */
export const SLIP_POS: V3 = [-3.15, 1.5, FRONT_Z + 1.75];
export const SLIP_W = 0.62;
export const SLIP_H = 0.88;
/** スマホ（再配達の 受付 完了）。不在票の 右。 */
export const PHONE_POS: V3 = [SLIP_POS[0] + 0.56, 1.42, SLIP_POS[2] + 0.12];

/** 入れない 所（郵便受け・宅配ボックス・ごみ置き場の かご・自転車置き場・自動販売機）。 */
export const YUBIN_BLOCKS: Rect[] = [
  { minX: POST_X - 0.6, maxX: POST_X + 0.6, minZ: FRONT_Z, maxZ: FRONT_Z + 0.5 },
  { minX: BOX_X - BOX_W / 2, maxX: BOX_X + BOX_W / 2, minZ: FRONT_Z, maxZ: FRONT_Z + 0.6 },
  { minX: OKIBA.x0 + 0.15, maxX: OKIBA.x1, minZ: FRONT_Z, maxZ: BIN_Z + BIN_D / 2 + 0.05 },
  { minX: -7.4, maxX: -5.6, minZ: FRONT_Z, maxZ: FRONT_Z + 1.3 },
  { minX: -7.4, maxX: -6.4, minZ: 5.1, maxZ: 6.3 },
];

/** 立つ 所。 */
export const GATE_STAND: V3 = [GATE_X, 0, ROAD_Z - 1.3];
export const POST_STAND: V3 = [POST_X + 0.35, 0, FRONT_Z + 1.3];
/** ごみの ステージの 管理人さんの 場所（夜は いない。ほうきだけ 立てかけて ある）。 */
export const BROOM_POS: V3 = [OKIBA.x0 - 0.2, 0, KANRININ_POS[2] - 2.4];

/** 郵便受けの 本体（ふたは 別。ふたの 所は へこませる）。 */
export function postGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 本体（銀色の 箱）と 下の 台
  parts.push(block(1.15, 1.12, 0.34, "#c9d2da", { pos: [POST_X, 0.8, FRONT_Z + 0.19] }));
  parts.push(block(1.15, 0.8, 0.3, "#b7a58e", { pos: [POST_X, 0, FRONT_Z + 0.16] }));
  // 上の 屋根（少し 前に 出る）
  parts.push(box(1.25, 0.05, 0.44, "#9aa6b0", { pos: [POST_X, 1.95, FRONT_Z + 0.22] }));
  // ふたの まわりの 黒い へこみ（9つ）
  for (const r of ROOMS) {
    const [x, y] = doorPos(r);
    parts.push(
      box(DOOR_W + 0.02, DOOR_H + 0.02, 0.01, "#6c7680", { pos: [x, y, POST_FRONT - 0.004] }),
    );
  }
  return merge(parts);
}

/** 1つの ふた（下の 辺が ちょうつがい。前に たおれて 開く）。原点 = 下の 辺の まん中。 */
export function doorGeometry(): THREE.BufferGeometry {
  return merge([
    box(DOOR_W, DOOR_H, 0.018, "#e3e9ee", { pos: [0, DOOR_H / 2, 0.009] }),
    // 入れ口（上の 細い すき間）と つまみ
    box(DOOR_W * 0.7, 0.025, 0.02, "#4b5560", { pos: [0, DOOR_H * 0.82, 0.012] }),
    box(0.06, 0.03, 0.03, "#8b96a0", { pos: [DOOR_W * 0.3, DOOR_H * 0.35, 0.02] }),
    // ダイヤル錠
    cyl(
      0.026,
      0.02,
      "#59636c",
      { pos: [-DOOR_W * 0.28, DOOR_H * 0.35, 0.02], rot: [Math.PI / 2, 0, 0] },
      12,
    ),
  ]);
}

/** 郵便受けの 中（チラシ 2まい。不在票は 別に 描く）。 */
export function flyersGeometry(): THREE.BufferGeometry {
  const [x, y] = doorPos(MY_ROOM);
  return merge([
    box(0.24, 0.006, 0.2, "#f7b6c2", {
      pos: [x - 0.02, y - 0.11, POST_FRONT - 0.13],
      rot: [0, 0.2, 0],
    }),
    box(0.22, 0.006, 0.19, "#ffe39a", {
      pos: [x + 0.02, y - 0.1, POST_FRONT - 0.12],
      rot: [0, -0.15, 0],
    }),
  ]);
}

/** 宅配ボックス（小さい とびら 6つ と、操作の 画面）。 */
export function boxGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const z = FRONT_Z + 0.3;
  parts.push(block(BOX_W, BOX_H, 0.55, "#d8dde3", { pos: [BOX_X, 0, FRONT_Z + 0.3] }));
  const doors: [number, number, number, number][] = [
    // x, y(下), はば, 高さ
    [-0.22, 0.08, 0.4, 0.55],
    [0.22, 0.08, 0.4, 0.55],
    [-0.22, 0.68, 0.4, 0.4],
    [0.22, 0.68, 0.4, 0.4],
    [-0.22, 1.13, 0.4, 0.27],
  ];
  for (const [dx, y, w, h] of doors) {
    parts.push(box(w, h, 0.01, "#eef1f4", { pos: [BOX_X + dx, y + h / 2, z + 0.28] }));
    parts.push(
      box(0.03, 0.12, 0.02, "#7d8893", { pos: [BOX_X + dx + w * 0.38, y + h / 2, z + 0.29] }),
    );
  }
  // 操作の 画面と ボタン（右上）
  parts.push(box(0.4, 0.27, 0.012, "#3c4a5a", { pos: [BOX_X + 0.22, 1.265, z + 0.282] }));
  for (let i = 0; i < 3; i += 1)
    parts.push(box(0.06, 0.04, 0.02, "#9fd3f2", { pos: [BOX_X + 0.12 + i * 0.1, 1.17, z + 0.29] }));
  return merge(parts);
}

/** 入口の あかり（ひさしの 下の 丸い 照明）の 位置。 */
export const LAMP_POS: V3 = [0.6, 2.47, FRONT_Z + 0.7];

/* ── 後半: 自分の 部屋（HomeScene の yubin。YubinHome.tsx）── */

/** インターホンの 画面（せんたく機の 上の かべ。壁付けの 本棚の 下。カメラから 正面に 見える）。 */
export const MONITOR: V3 = [1.55, 1.18, -2.785];
/** 玄関で 話す とき 自分が 立つ 所（ろうか）と、配達の 人が 立つ 所（玄関の 土間）。 */
export const ME_AT: [number, number] = [1.45, 1.4];
export const CARRIER: V3 = [2.78, -0.04, 1.4];
/** 封筒（配達の 人が 持つ・自分が 持つ）と、開けた ときの カード。 */
export const ENV_CARRIER: V3 = [2.52, 0.98, 1.4];
export const ENV_HELD: V3 = [1.78, 1.02, 1.45];
export const CARD_POS: V3 = [1.78, 1.32, 1.62];

export const YUBIN_HOME_ANCHORS = {
  living: { pos: [-0.45, 0, -0.6] as V3, yaw: 0 },
};
export const YUBIN_HOME_SHOTS: Record<string, Shot> = {
  intercom: {
    pos: [1.5, 1.24, -1.75],
    look: [MONITOR[0], MONITOR[1] - 0.06, MONITOR[2]],
    fov: 38,
  },
  "genkan-yubin": { pos: [1.9, 1.95, 4.3], look: [2.15, 0.95, 1.4], fov: 40 },
  card: { pos: [CARD_POS[0], CARD_POS[1] + 0.05, CARD_POS[2] + 0.75], look: CARD_POS, fov: 38 },
};

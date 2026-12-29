import * as THREE from "three";
import type { ArtItem } from "@/factory/art";
import { block, box, cyl, merge } from "@/factory/kit";
import {
  bench,
  DOOR_X,
  FRONT_Z,
  ROOM_D,
  ROOM_W,
  stool,
  WALL_H,
} from "@/stages/life/kuyakusho-parts";
import type { Rect, V3 } from "@/three/layout";

/**
 * 小さな クリニック（内科）の 3D の 形（ClinicScene が 使う）。docs/design/08_ランチと飲み会.md §5-5。
 * 作り物の「わたぐもクリニック」。実在の 病院の 名前・ロゴは 使わない。新しい polyfork の モデルは 足して いない。
 * 部屋の 大きさと 入口（自動ドア）は 区役所（kuyakusho-parts.ts）と 同じ（AutoDoor を 使い回す）。
 *
 * 部屋: x -7〜7・z -5〜5・高さ 3.2。入口は 手前（+z）の ガラスの かべの 右の 自動ドア。外（z 5〜9）は 歩道。
 *   右 = 受付・会計の カウンター（カードリーダー）／左と まん中 = 待合室（水色の 長いす）
 *   おく = 低い しきりの むこうに 診察室 1・2（2番に 入る）／天井 = 呼び出しの 画面
 *   外 = ビルの 案内（1階 内科・2階 歯科・3階 眼科・4階 整形外科）・右どなりに 薬局
 * しきりの かべは 低く して、外の カメラから 中が 見える ように した（家の 間取りと 同じ 見せ方）。
 */

export { DOOR_X, FRONT_Z, ROOM_D, ROOM_W, WALL_H };

/** 受付の カウンター（x COUNTER_X0〜7。前の 面が COUNTER_FRONT_Z）。 */
export const COUNTER_X0 = 1.9;
export const COUNTER_Z = 0.55;
export const COUNTER_FRONT_Z = 0.9;
export const COUNTER_Y = 1.0;
/** 受付の 人（カウンターの おく。+z を 向く）。 */
export const RECEPTION_POS: V3 = [3.4, 0, -0.1];
/** カードリーダー（カウンターの 上。受付の 人の 右）。 */
export const READER_POS: V3 = [4.35, COUNTER_Y, 0.66];
/** 問診票の 台（カウンターの 左の はし）。 */
const CLIP_POS: V3 = [2.35, COUNTER_Y, 0.62];
/** 処方せんを わたす トレー（会計の 前）。 */
export const TRAY_POS: V3 = [5.6, COUNTER_Y, 0.66];

/** 診察室との しきり（z PART_Z。低い かべ）と 入口（1番・2番）。 */
export const PART_Z = -1.2;
export const PART_H = 1.25;
export const ROOM1_DOOR_X = -4.6;
export const ROOM2_DOOR_X = -0.9;
const DOOR_W = 1.0;
/** 診察室 1 と 2 の 間の かべ。 */
export const ROOM_SPLIT_X = -2.8;
/** 呼び出しの 画面（天井から 下げる。+z を 向く）。 */
export const CALL_POS: V3 = [-2.8, 2.3, -1.05];

/** 待合室の 長いす（-z を 向く）。 */
export const BENCH_ROWS = [1.5, 3.0] as const;
export const BENCH_XS = [-4.7, -1.5] as const;
const BENCH_LEN = 2.6;
/** 自分が すわる 所（1列目の 右の 長いすの 右の はし）。 */
export const MY_SEAT: V3 = [BENCH_XS[1] + BENCH_LEN / 2 - 0.325, 0, BENCH_ROWS[0]];

/** 診察室 2 の 中。 */
export const DOC_DESK_X = 1.15;
export const DOC_DESK_Z = -3.2;
export const DOCTOR_POS: V3 = [0.45, 0, -3.0];
export const PATIENT_SEAT: V3 = [-0.55, 0, -3.0];

/** 外の ビルの 案内（+z を 向く）。 */
export const KANBAN_POS: V3 = [1.6, 0, 6.0];

export const CLINIC_WALK: Rect[] = [
  // 入口と 待合室の 前
  { minX: -6.75, maxX: 6.75, minZ: 1.05, maxZ: 4.8 },
  // 長いすの 前と しきりの 前（診察室の 入口の 前）
  { minX: -6.75, maxX: 1.6, minZ: -0.95, maxZ: 1.1 },
  // 自動ドアの 所
  { minX: DOOR_X - 0.6, maxX: DOOR_X + 0.6, minZ: 4.5, maxZ: 5.7 },
  // 外の 歩道
  { minX: -4.5, maxX: 9.5, minZ: 5.5, maxZ: 8.6 },
  // 診察室 2 の 入口と 中
  { minX: ROOM2_DOOR_X - 0.4, maxX: ROOM2_DOOR_X + 0.4, minZ: -1.6, maxZ: -0.8 },
  { minX: ROOM_SPLIT_X + 0.3, maxX: 1.75, minZ: -4.7, maxZ: -1.45 },
];

export const CLINIC_BLOCKS: Rect[] = [
  // 受付の カウンター
  { minX: COUNTER_X0 - 0.1, maxX: 7, minZ: COUNTER_Z - 0.4, maxZ: COUNTER_FRONT_Z + 0.05 },
  // 長いす
  ...BENCH_ROWS.flatMap((z) =>
    BENCH_XS.map((x) => ({
      minX: x - BENCH_LEN / 2,
      maxX: x + BENCH_LEN / 2,
      minZ: z - 0.3,
      maxZ: z + 0.35,
    })),
  ),
  // 外の ビルの 案内
  {
    minX: KANBAN_POS[0] - 0.7,
    maxX: KANBAN_POS[0] + 0.7,
    minZ: KANBAN_POS[2] - 0.2,
    maxZ: KANBAN_POS[2] + 0.2,
  },
  // 診察室 2: 医者の 机・ベッド
  { minX: DOC_DESK_X - 0.35, maxX: 2, minZ: DOC_DESK_Z - 0.8, maxZ: DOC_DESK_Z + 0.8 },
  { minX: ROOM_SPLIT_X, maxX: -0.3, minZ: -5, maxZ: -4.05 },
  // 植木（入口の 左）
  { minX: 2.85, maxX: 3.35, minZ: 4.2, maxZ: 4.75 },
];

// ── 色 ──
const WALL = "#fffcf4";
const FLOOR = "#dfceb0";
const FLOOR_TILE = "#e9dabf";
const WOOD = "#d2ab7c";
const WOOD_DARK = "#a77f55";
const STEEL = "#c7cfd8";
const DARK = "#3b4350";
export const TEAL = "#2f8f9a";
export const MINT = "#7fcfc3";
const SEAT = "#8fd0e8";
const PAPER = "#ffffff";

// ── 受付・会計の カウンター ──
function reception(): THREE.BufferGeometry[] {
  const len = 7 - COUNTER_X0;
  const xc = (COUNTER_X0 + 7) / 2;
  const parts: THREE.BufferGeometry[] = [
    // 立って 話す 高さの カウンター（木の 前板・白い 天板・水色の 帯）
    block(len, COUNTER_Y - 0.03, 0.7, WOOD, { pos: [xc, 0, COUNTER_Z] }),
    box(len + 0.04, 0.05, 0.8, "#fbf7ef", { pos: [xc, COUNTER_Y - 0.02, COUNTER_Z + 0.04] }),
    box(len, 0.06, 0.02, MINT, { pos: [xc, COUNTER_Y - 0.2, COUNTER_FRONT_Z + 0.01] }),
    box(len, 0.1, 0.02, WOOD_DARK, { pos: [xc, 0.05, COUNTER_FRONT_Z + 0.01] }),
    // おくの 低い 机（受付の 人の パソコン）
    block(len - 0.2, 0.72, 0.6, "#f1f4f6", { pos: [xc + 0.1, 0, -0.55] }),
    box(0.46, 0.3, 0.03, "#2a2d33", { pos: [RECEPTION_POS[0] - 0.55, 0.92, -0.5] }),
    box(0.46, 0.3, 0.03, "#2a2d33", { pos: [5.6, 0.92, -0.5] }),
    // おくの たな（下は 戸だな・上は カルテの ファイル）
    box(len, 1.96, 0.03, "#fbecd2", { pos: [xc, 0.98, -1.91] }),
    block(len, 0.66, 0.34, "#e6c49a", { pos: [xc, 0, -1.74] }),
    ...[0.66, 1.08, 1.5, 1.94].map((y) =>
      box(len + 0.04, 0.035, 0.36, "#dcb585", { pos: [xc, y, -1.74] }),
    ),
    ...Array.from({ length: 6 }, (_, i) =>
      box(0.04, 1.94, 0.35, "#dcb585", {
        pos: [COUNTER_X0 + 0.02 + (i * (len - 0.04)) / 5, 0.97, -1.74],
      }),
    ),
  ];
  const bay = (len - 0.04) / 5;
  for (let i = 0; i < 5; i += 1) {
    const x0 = COUNTER_X0 + 0.06 + i * bay;
    for (const s of [0.25, 0.75])
      parts.push(
        box(bay / 2 - 0.05, 0.54, 0.02, "#f3dcb9", { pos: [x0 + (bay - 0.04) * s, 0.34, -1.565] }),
      );
    const n = Math.floor((bay - 0.1) / 0.088);
    for (let r = 0; r < 3; r += 1)
      for (let k = 0; k < n; k += 1) {
        if ((k * 5 + r * 3 + i) % 8 === 4) continue;
        const h = 0.27 + ((k + r) % 3) * 0.025;
        parts.push(
          box(
            0.074,
            h,
            0.24,
            ["#7fcfc3", "#f3d27a", "#f2a3b3", "#9cc7ef", "#fff3dc"][(k + r * 2 + i) % 5]!,
            { pos: [x0 + 0.05 + k * 0.088, 0.68 + r * 0.42 + h / 2, -1.72], surf: null },
          ),
        );
      }
  }
  // 受付の 横の しきり（受付の おくへは 入らない）
  parts.push(box(0.08, 1.2, 2.6, WALL, { pos: [COUNTER_X0 - 0.06, 0.6, -0.65] }));
  // 問診票の 台（クリップボードが 3まい 立つ）
  for (let i = 0; i < 3; i += 1)
    parts.push(
      box(0.2, 0.28, 0.015, "#b98a5e", {
        pos: [CLIP_POS[0] - 0.12 + i * 0.12, CLIP_POS[1] + 0.15, CLIP_POS[2] - 0.08 + i * 0.03],
        rot: [-0.2, 0, 0],
      }),
      box(0.17, 0.22, 0.004, PAPER, {
        pos: [CLIP_POS[0] - 0.12 + i * 0.12, CLIP_POS[1] + 0.14, CLIP_POS[2] - 0.07 + i * 0.03],
        rot: [-0.2, 0, 0],
      }),
    );
  // 会計の トレー
  parts.push(
    box(0.34, 0.02, 0.24, "#e9edf1", { pos: [TRAY_POS[0], TRAY_POS[1] + 0.01, TRAY_POS[2]] }),
  );
  // 天井から 札を 下げる 金具
  for (const x of [RECEPTION_POS[0], TRAY_POS[0]])
    parts.push(
      cyl(0.006, 0.4, STEEL, { pos: [x - 0.5, WALL_H - 0.2, COUNTER_FRONT_Z - 0.1] }),
      cyl(0.006, 0.4, STEEL, { pos: [x + 0.5, WALL_H - 0.2, COUNTER_FRONT_Z - 0.1] }),
    );
  return parts;
}

/** カードリーダー（顔認証の カメラつき。画面は +z へ ななめ）。 */
export function readerGeometry(): THREE.BufferGeometry {
  const [x, y, z] = READER_POS;
  return merge([
    block(0.2, 0.05, 0.18, "#f3f5f7", { pos: [x, y, z] }),
    box(0.16, 0.012, 0.12, "#d9e3ea", { pos: [x, y + 0.056, z + 0.01] }),
    cyl(0.012, 0.22, STEEL, { pos: [x, y + 0.16, z - 0.07] }),
    box(0.2, 0.15, 0.03, "#2a2d33", { pos: [x, y + 0.3, z - 0.06], rot: [-0.25, 0, 0] }),
    cyl(0.012, 0.01, "#111111", { pos: [x, y + 0.385, z - 0.04], rot: [Math.PI / 2, 0, 0] }),
  ]);
}

// ── 診察室 ──
function exam(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  // 低い しきり（z PART_Z。入口の 所は あける）
  const edges = [
    -7,
    ROOM1_DOOR_X - DOOR_W / 2,
    ROOM1_DOOR_X + DOOR_W / 2,
    ROOM2_DOOR_X - DOOR_W / 2,
    ROOM2_DOOR_X + DOOR_W / 2,
    COUNTER_X0 - 0.1,
  ];
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i]!;
    const b = edges[i + 1]!;
    parts.push(
      box(b - a, PART_H, 0.12, WALL, { pos: [(a + b) / 2, PART_H / 2, PART_Z] }),
      box(b - a, 0.05, 0.16, MINT, { pos: [(a + b) / 2, PART_H + 0.02, PART_Z] }),
    );
  }
  // 入口の わく（たての 柱と 上の 札の 板の 台）
  for (const dx of [ROOM1_DOOR_X, ROOM2_DOOR_X])
    for (const s of [-1, 1])
      parts.push(box(0.08, 2.3, 0.14, WOOD_DARK, { pos: [dx + (s * DOOR_W) / 2, 1.15, PART_Z] }));
  // 入口の のれん（白い 布を 半分 下げる）
  for (const dx of [ROOM1_DOOR_X, ROOM2_DOOR_X])
    parts.push(box(DOOR_W - 0.1, 0.5, 0.02, "#e6f4f1", { pos: [dx, 1.95, PART_Z + 0.03] }));
  // 診察室 1 と 2 の 間の かべ（低い）
  parts.push(box(0.12, PART_H, 3.8, WALL, { pos: [ROOM_SPLIT_X, PART_H / 2, -3.1] }));
  // 診察室 2: 医者の 机・パソコン・いす・ベッド・手を 洗う 所
  parts.push(
    block(0.6, 0.72, 1.4, "#f1f4f6", { pos: [DOC_DESK_X, 0, DOC_DESK_Z] }),
    box(0.03, 0.32, 0.5, "#2a2d33", { pos: [DOC_DESK_X + 0.15, 0.98, DOC_DESK_Z - 0.3] }),
    cyl(0.02, 0.12, DARK, { pos: [DOC_DESK_X + 0.18, 0.78, DOC_DESK_Z - 0.3] }),
    box(0.3, 0.02, 0.22, PAPER, { pos: [DOC_DESK_X - 0.05, 0.73, DOC_DESK_Z + 0.35] }),
    ...stool([DOCTOR_POS[0], 0, DOCTOR_POS[2]], "#3b4350"),
    ...stool([PATIENT_SEAT[0], 0, PATIENT_SEAT[2]], SEAT),
    // ベッド（おくの かべ）
    block(1.9, 0.6, 0.75, "#f4f6f8", { pos: [-1.6, 0, -4.5] }),
    box(1.9, 0.1, 0.75, "#cfe9f1", { pos: [-1.6, 0.65, -4.5] }),
    box(0.4, 0.1, 0.5, PAPER, { pos: [-2.35, 0.75, -4.5] }),
    // 手を 洗う 所
    block(0.5, 0.85, 0.4, PAPER, { pos: [1.4, 0, -4.7] }),
    cyl(0.015, 0.2, STEEL, { pos: [1.4, 0.95, -4.8] }),
  );
  // 診察室 1（入らない）: ベッドと 机だけ
  parts.push(
    block(1.9, 0.6, 0.75, "#f4f6f8", { pos: [-5.2, 0, -4.5] }),
    box(1.9, 0.1, 0.75, "#cfe9f1", { pos: [-5.2, 0.65, -4.5] }),
    block(0.6, 0.72, 1.4, "#f1f4f6", { pos: [-3.4, 0, -3.2] }),
    box(0.03, 0.32, 0.5, "#2a2d33", { pos: [-3.25, 0.98, -3.5] }),
  );
  // 天井から 呼び出しの 画面を 下げる 金具
  parts.push(
    cyl(0.006, 0.6, STEEL, { pos: [CALL_POS[0] - 0.6, WALL_H - 0.3, CALL_POS[2]] }),
    cyl(0.006, 0.6, STEEL, { pos: [CALL_POS[0] + 0.6, WALL_H - 0.3, CALL_POS[2]] }),
  );
  return parts;
}

// ── 入口・窓・外 ──
function front(): THREE.BufferGeometry[] {
  const z = FRONT_Z - 0.05;
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.6, 0.2, WALL, { pos: [0, 2.9, FRONT_Z + 0.1] }),
    box(ROOM_W, 0.08, 0.09, STEEL, { pos: [0, 2.6, z] }),
    box(ROOM_W - 2.2, 0.3, 0.06, "#e3ece6", { pos: [-1.1, 0.15, z] }),
    box(1.86, 0.12, 0.12, "#aab3bd", { pos: [DOOR_X, 2.27, z - 0.02] }),
    box(1.8, 0.014, 1.0, "#5fae9f", { pos: [DOOR_X, 0.007, 4.35], surf: "carpet" }),
    // 外の 上の 帯（木の 色。看板の うしろ）
    box(ROOM_W, 0.6, 0.012, "#e8c69b", { pos: [0, 2.9, FRONT_Z + 0.2], surf: "plank" }),
  ];
  for (const x of [-6.97, -4.6, -2.2, 0.2, 2.6, DOOR_X - 0.95, DOOR_X + 0.95, 6.97])
    parts.push(box(0.07, 2.6, 0.08, STEEL, { pos: [x, 1.3, z] }));
  // ビルの 上の 階（外から 見える。窓の 帯）
  parts.push(
    box(ROOM_W + 0.4, 4.2, 0.4, "#fbeedb", { pos: [0, WALL_H + 2.1, FRONT_Z + 0.2], surf: "tile" }),
  );
  for (let f = 0; f < 3; f += 1) {
    const y = WALL_H + 0.75 + f * 1.25;
    for (let i = 0; i < 6; i += 1) {
      const x = -5.75 + i * 2.3;
      parts.push(
        box(1.7, 0.78, 0.03, "#fffaf0", { pos: [x, y, FRONT_Z + 0.41], surf: null }),
        ...[-1, 1].map((k) =>
          box(0.76, 0.64, 0.02, k > 0 ? "#bfe3f2" : "#a9d6ea", {
            pos: [x + k * 0.4, y, FRONT_Z + 0.425],
            surf: null,
          }),
        ),
        box(1.8, 0.07, 0.1, "#e2bd90", { pos: [x, y - 0.42, FRONT_Z + 0.44], surf: null }),
      );
    }
  }
  // 外の 歩道と 車道
  parts.push(
    box(22, 0.1, 3.6, "#f1e3cd", { pos: [1.5, -0.05, 7.0], surf: "stone" }),
    box(22, 0.1, 4, "#a9abb4", { pos: [1.5, -0.06, 10.8], surf: "asphalt" }),
    box(22, 0.16, 0.2, "#f3ece0", { pos: [1.5, 0.02, 8.85] }),
  );
  for (let i = 0; i < 11; i += 1)
    parts.push(box(1.2, 0.012, 0.12, "#ffffff", { pos: [-8.5 + i * 2, 0.0, 10.8] }));
  // 外の ビルの 案内の 板（柱は LifeFinish）
  const [kx, , kz] = KANBAN_POS;
  parts.push(box(1.3, 1.6, 0.08, "#e9edf1", { pos: [kx, 1.75, kz - 0.02] }));
  // 右どなりの 薬局（字の 無い 店先。看板は ClinicScene で 字を 書く）
  parts.push(
    box(3.4, WALL_H, 0.3, "#f7f4ea", { pos: [9.0, WALL_H / 2, FRONT_Z + 0.15] }),
    box(2.2, 2.2, 0.04, "#cdeaf5", { pos: [9.0, 1.15, FRONT_Z + 0.32] }),
    box(3.48, 0.5, 0.36, "#5bb36f", { pos: [9.0, 2.76, FRONT_Z + 0.2] }),
  );
  return parts;
}

/** かべの 健康の 絵（待合室の 左の かべに 2まい・診察室 2 の おくに 1まい）。 */
export const CLINIC_POSTERS: ArtItem[] = (
  [
    [[-6.968, 1.6, 1.6], Math.PI / 2],
    [[-6.968, 1.6, 2.9], Math.PI / 2],
    [[0.6, 1.6, -4.968], 0],
  ] as [V3, number][]
).map(([at, yaw], cell) => ({ at, yaw, cell, size: [0.6, 0.79] }));

/** かべの ポスターの 木の わく（絵は ClinicScene で はる）。 */
function wallThings(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (const { at, yaw = 0 } of CLINIC_POSTERS)
    parts.push(
      box(0.68, 0.87, 0.024, "#d9b184")
        .rotateY(yaw)
        .translate(at[0] - Math.sin(yaw) * 0.016, at[1], at[2] - Math.cos(yaw) * 0.016),
    );
  return parts;
}

/** クリニックの 形（床・かべ・天井・カウンター・しきり・長いす・入口・外。1つに まとめる）。 */
export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.1, ROOM_D, FLOOR, { pos: [0, -0.05, 0] }),
    box(ROOM_W, 0.1, ROOM_D, "#fffaf0", { pos: [0, WALL_H + 0.05, 0], surf: "ceiling" }),
    box(ROOM_W, WALL_H, 0.2, WALL, { pos: [0, WALL_H / 2, -5.1] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [-7.1, WALL_H / 2, 0] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [7.1, WALL_H / 2, 0] }),
    box(0.02, 0.12, ROOM_D, WOOD_DARK, { pos: [-6.99, 0.06, 0] }),
    box(0.02, 0.12, ROOM_D, WOOD_DARK, { pos: [6.99, 0.06, 0] }),
    // 待合室の じゅうたん
    box(7.4, 0.006, 3.2, "#a9d8cd", { pos: [-3.1, 0.004, 2.25], surf: "carpet" }),
  ];
  for (let x = 0; x < ROOM_W; x += 1)
    for (let z = 0; z < ROOM_D; z += 1)
      if ((x + z) % 2 === 0)
        parts.push(box(1, 0.004, 1, FLOOR_TILE, { pos: [-6.5 + x, 0.002, -4.5 + z] }));
  parts.push(
    ...reception(),
    ...exam(),
    ...BENCH_ROWS.flatMap((z) => BENCH_XS.flatMap((x) => bench(x, z, SEAT))),
    ...front(),
    ...wallThings(),
  );
  return merge(parts);
}

/** 光る 部品（天井の 明かり）。 */
export function lightGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [-3.2, 1.2, 3.6])
    for (const x of [-4.5, 0, 4.5])
      parts.push(box(2.0, 0.03, 0.26, "#ffffff", { pos: [x, WALL_H - 0.015, z] }));
  return merge(parts);
}

/** 処方せん・診察券を 立てる 台（前は +z）。 */
export function paperStandGeometry(w: number, h: number): THREE.BufferGeometry {
  return merge([
    box(w + 0.04, 0.015, 0.12, "#dfe7ee", { pos: [0, 0.0075, 0.01] }),
    box(w + 0.02, h + 0.02, 0.006, "#e9eef3", { pos: [0, h / 2 + 0.01, -0.01] }),
  ]);
}

import * as THREE from "three";
import { block, box, cyl, merge } from "@/factory/kit";
import { wainscot } from "@/factory/room-finish";
import type { Layout, Rect, V3 } from "@/three/layout";

/**
 * 郵便局（国際郵便を 送る。docs/design/25_生活のステージ2.md §4）の 形。原点は 部屋の 床の まん中。
 *   x: -4.5 …… 4.5（窓口 3つは -3.0・-0.4・2.2）／z: -4.2（おく）…… 3.6（入口の ガラス）
 */
export const PO_W = 9;
export const PO_BACK = -4.2;
export const PO_FRONT = 3.6;
export const PO_WALL = 3.0;
export const PO_WINDOWS = [-3.0, -0.4, 2.2] as const;
/** カウンター（手前の はしの z・上の 高さ）。 */
export const PO_COUNTER_FRONT = -1.95;
export const PO_COUNTER_Y = 0.92;
export const PO_CLERK_Z = -3.0;
/** 窓口の 人が 立つ 台の 高さ（カウンターの 上に 顔が 出る ように）。 */
export const PO_CLERK_Y = 0.36;
/** はかりの 台（国際郵便の 窓口の 右）。 */
export const HAKARI: V3 = [0.12, PO_COUNTER_Y, -2.22];
export const PO_DOOR_X = 3.0;
const PO_PANEL = { h: 0.94, face: "#ecd2ab", rib: "#ddb988", cap: "#b98b58", gap: 0.26 };
export const PO_RED = "#a3352c";
export const PO_BLUE = "#2f5f93";

export const PO_WALK: Rect[] = [{ minX: -4.2, maxX: 4.2, minZ: -1.7, maxZ: 3.3 }];
export const PO_BLOCKS: Rect[] = [
  { minX: -4.5, maxX: -3.75, minZ: 0.1, maxZ: 1.9 }, // 書く 台
  { minX: 3.75, maxX: 4.5, minZ: -1.3, maxZ: 0.9 }, // 箱の たな
  { minX: -2.0, maxX: 0.4, minZ: 1.3, maxZ: 1.85 }, // 長いす
];

export function postOfficeGeometry(): THREE.BufferGeometry {
  const depth = PO_FRONT - PO_BACK;
  const midZ = (PO_FRONT + PO_BACK) / 2;
  const cz = -2.27;
  const p: THREE.BufferGeometry[] = [
    box(PO_W, 0.1, depth, "#ece6da", { pos: [0, -0.05, midZ] }),
    // 天井と はり
    box(PO_W, 0.1, depth, "#fffaf1", { pos: [0, PO_WALL + 0.05, midZ] }),
    ...[-2.6, -0.4, 1.8].map((z) =>
      box(PO_W, 0.1, 0.16, "#e8cda6", { pos: [0, PO_WALL - 0.05, z] }),
    ),
    // かべの こしの 板（左と 右）
    ...wainscot("z", -PO_W / 2, PO_COUNTER_FRONT, PO_FRONT, 1, PO_PANEL),
    ...wainscot("z", PO_W / 2, PO_COUNTER_FRONT, PO_FRONT, -1, PO_PANEL),
    // カウンターの 前の 木の 板
    ...wainscot("x", PO_COUNTER_FRONT - 0.03, -PO_W / 2, PO_W / 2, 1, {
      h: 0.52,
      face: "#f0d9b6",
      rib: "#e2c294",
      cap: "#b98b58",
      gap: 0.2,
    }),
    box(PO_W, PO_WALL, 0.12, "#fff6e6", { pos: [0, PO_WALL / 2, PO_BACK - 0.06] }),
    box(0.12, PO_WALL, depth, "#f8f3e8", { pos: [-PO_W / 2 - 0.06, PO_WALL / 2, midZ] }),
    box(0.12, PO_WALL, depth, "#f8f3e8", { pos: [PO_W / 2 + 0.06, PO_WALL / 2, midZ] }),
    // かべの 赤い 帯
    box(PO_W, 0.16, 0.02, PO_RED, { pos: [0, 2.3, PO_BACK + 0.012] }),
    // 入口の かべ（ドアの 上と わき）
    box(PO_W, 0.5, 0.12, "#f1ebdf", { pos: [0, PO_WALL - 0.25, PO_FRONT + 0.06] }),
    box(PO_W, 0.45, 0.12, "#f1ebdf", { pos: [0, 0.225, PO_FRONT + 0.06] }),
    // カウンター（木の 板と 白い 前）
    block(PO_W, PO_COUNTER_Y - 0.05, 0.6, "#f4efe6", { pos: [0, 0, cz] }),
    box(PO_W, 0.05, 0.7, "#c99a62", { pos: [0, PO_COUNTER_Y - 0.025, cz] }),
    box(PO_W, 0.1, 0.02, PO_RED, { pos: [0, 0.62, PO_COUNTER_FRONT - 0.005] }),
    // 窓口の あいだの 板
    ...[-1.7, 0.9, 3.6].map((x) =>
      box(0.04, 0.55, 0.5, "#cfe0e6", { pos: [x, PO_COUNTER_Y + 0.275, cz] }),
    ),
    block(8.6, PO_CLERK_Y, 0.9, "#c9b48f", { pos: [0, 0, PO_CLERK_Z] }),
    // うしろの たな と 荷物
    block(8.4, 0.9, 0.42, "#d9c2a0", { pos: [0, 0, PO_BACK + 0.24] }),
    ...(
      [
        [-3.7, 0.5, 0.34, "#c79a68"],
        [-3.1, 0.4, 0.26, "#d8b184"],
        [-1.7, 0.55, 0.4, "#c79a68"],
        [1.0, 0.42, 0.3, "#d8b184"],
        [1.6, 0.5, 0.38, "#bf8f5c"],
        [3.5, 0.6, 0.32, "#d8b184"],
      ] as const
    ).flatMap(([x, w, h, c]) => [
      block(w, h, 0.32, c, { pos: [x, 0.9, PO_BACK + 0.24] }),
      box(0.06, h + 0.004, 0.324, "#e9d9b8", { pos: [x, 0.9 + h / 2, PO_BACK + 0.24] }),
    ]),
    // 書く 台（左の かべ）と ペン立て
    block(0.6, 0.98, 1.6, "#e9dfcc", { pos: [-4.18, 0, 1.0] }),
    box(0.68, 0.04, 1.7, "#c99a62", { pos: [-4.16, 1.0, 1.0] }),
    cyl(0.05, 0.1, "#3a64a0", { pos: [-4.22, 1.07, 0.55] }),
    ...[-0.02, 0.0, 0.02].map((d, i) =>
      cyl(0.007, 0.16, ["#22303f", "#a3352c", "#22303f"][i]!, {
        pos: [-4.22 + d, 1.14, 0.55 + d],
        rot: [0, 0, d * 6],
      }),
    ),
    // 箱を 売る たな（右の かべ）
    block(0.55, 1.5, 2.1, "#efe6d4", { pos: [4.2, 0, -0.2] }),
    ...[0.42, 0.86, 1.3].map((y) => box(0.6, 0.03, 2.12, "#c99a62", { pos: [4.19, y, -0.2] })),
    ...[0.44, 0.88].flatMap((y, r) =>
      [-0.95, -0.35, 0.25].map((z, i) =>
        block(0.36, 0.24 + ((i + r) % 3) * 0.05, 0.42, ["#c79a68", "#e3c79c", "#bf8f5c"][i]!, {
          pos: [3.98, y, z],
        }),
      ),
    ),
    // 長いす
    box(2.3, 0.08, 0.46, "#b8574e", { pos: [-0.8, 0.42, 1.58] }),
    ...[-1.75, 0.15].map((x) => block(0.08, 0.38, 0.4, "#8d97a3", { pos: [x, 0, 1.58] })),
    // はかり（台と 上の 皿）
    block(0.36, 0.07, 0.34, "#5b6673", { pos: HAKARI }),
    box(0.38, 0.015, 0.36, "#dfe5ea", { pos: [HAKARI[0], HAKARI[1] + 0.078, HAKARI[2]] }),
    cyl(0.014, 0.4, "#8d97a3", { pos: [HAKARI[0] + 0.3, HAKARI[1] + 0.2, HAKARI[2] - 0.12] }),
  ];
  return merge(p);
}

/** 茶色の 箱（ふたを 閉じて テープを はった）。原点は 底の まん中。 */
export function closedBoxGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.32, 0.2, 0.24, "#deb583"),
    box(0.05, 0.202, 0.242, "#f3e6c8", { pos: [0, 0.1, 0] }),
  ]);
}

/** 自分の 部屋の テーブルの 上の 箱（src/stages/life/EmsHome.tsx）。 */
const TABLE_Y = 0.31;
export const EMS_BOX: V3 = [-0.35, TABLE_Y, 0.9];

export const EMS_HOME_ANCHORS: Layout["anchors"] = {
  "ems-living": { pos: [-0.5, 0, -0.3], yaw: Math.PI * 0.04 },
};
export const EMS_HOME_SHOTS: Layout["shots"] = {
  /** テーブルに 立てた 紙（年末調整）。 */
  "kurashi-tsukue": {
    pos: [EMS_BOX[0], TABLE_Y + 0.42, EMS_BOX[2] - 0.62],
    look: [EMS_BOX[0], TABLE_Y + 0.125, EMS_BOX[2]],
    fov: 40,
  },
  "ems-table": { pos: [-0.5, 1.62, 1.72], look: [-0.34, 0.34, 0.94], fov: 44 },
};

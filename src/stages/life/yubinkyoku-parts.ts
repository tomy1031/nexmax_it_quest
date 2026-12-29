import * as THREE from "three";
import { artPart, mergeArt } from "@/factory/art-parts";
import { block, box, cyl, merge } from "@/factory/kit";
import { greensGeometry } from "@/factory/office-greens";
import { wainscot } from "@/factory/room-finish";
import { put } from "@/stages/life/konbini-parts";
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
export const PO_RED = "#c8453a";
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
    // 窓口の うしろの かべ（うすい 若草色の 板。茶色の 箱と 人が 前に うかんで 見える）と 木の ふち
    box(PO_W, 1.32, 0.03, "#a9d0b8", { pos: [0, 1.54, PO_BACK + 0.014], surf: null }),
    ...Array.from({ length: 15 }, (_, i) =>
      box(0.02, 1.32, 0.012, "#8fbda2", { pos: [-4.2 + i * 0.6, 1.54, PO_BACK + 0.032] }),
    ),
    box(PO_W, 0.045, 0.06, "#c99a62", { pos: [0, 2.2, PO_BACK + 0.03] }),
    // うしろの たなの 上の 緑
    greensGeometry(
      [
        { p: [-2.42, 0.9, PO_BACK + 0.24], s: 0.5, kind: "palm", far: true },
        { p: [2.45, 0.9, PO_BACK + 0.24], s: 0.5, kind: "leafy", far: true },
      ],
      true,
    ),
    // かべの 赤い 帯
    box(PO_W, 0.16, 0.02, PO_RED, { pos: [0, 2.3, PO_BACK + 0.012] }),
    // 入口の かべ（ドアの 上と わき）
    box(PO_W, 0.5, 0.12, "#f1ebdf", { pos: [0, PO_WALL - 0.25, PO_FRONT + 0.06] }),
    box(PO_W, 0.45, 0.12, "#f1ebdf", { pos: [0, 0.225, PO_FRONT + 0.06] }),
    // カウンター（木の 板と 白い 前）
    block(PO_W, PO_COUNTER_Y - 0.05, 0.6, "#f4efe6", { pos: [0, 0, cz] }),
    box(PO_W, 0.05, 0.7, "#e0b27a", { pos: [0, PO_COUNTER_Y - 0.025, cz] }),
    box(PO_W, 0.1, 0.02, PO_RED, { pos: [0, 0.62, PO_COUNTER_FRONT - 0.005] }),
    // 窓口の あいだの ガラスの わく（ガラスは dividerGeometry）
    ...PO_DIVIDERS.flatMap((x) => [
      box(0.022, 0.018, 0.52, "#e6ebee", { pos: [x, PO_COUNTER_Y + 0.55, cz] }),
      box(0.022, 0.55, 0.018, "#e6ebee", { pos: [x, PO_COUNTER_Y + 0.275, cz + 0.25] }),
      box(0.05, 0.02, 0.52, "#e6ebee", { pos: [x, PO_COUNTER_Y + 0.01, cz] }),
    ]),
    block(8.6, PO_CLERK_Y, 0.9, "#c9b48f", { pos: [0, 0, PO_CLERK_Z] }),
    // うしろの たな と 荷物
    block(8.4, 0.9, 0.42, "#d9c2a0", { pos: [0, 0, PO_BACK + 0.24] }),
    ...(
      [
        [-3.7, 0.5, 0.34, 0.9, 0],
        [-3.15, 0.4, 0.28, 0.9, 2],
        [-3.62, 0.36, 0.24, 1.24, 3],
        [-1.7, 0.55, 0.4, 0.9, 0],
        [1.0, 0.42, 0.3, 0.9, 3],
        [1.55, 0.5, 0.38, 0.9, 0],
        [3.45, 0.6, 0.34, 0.9, 0],
        [3.4, 0.4, 0.26, 1.24, 2],
      ] as const
    ).flatMap(([x, w, h, y, cell]) => carton([x, y, PO_BACK + 0.24], [w, h, 0.32], cell)),
    // 切手の 絵の 額（いちばん 右の 札の となり。札の 字に かさならない 所）
    box(0.76, 1.06, 0.03, "#e0b27a", { pos: [3.72, 1.8, PO_BACK + 0.046] }),
    artPart("stamp-sheet", {
      at: [3.72, 1.8, PO_BACK + 0.064],
      size: [0.66, 0.97],
      crop: [0.575, 0, 1, 1],
    }),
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
    ...boxShelf(),
    // 長いす
    box(2.3, 0.08, 0.46, PO_RED, { pos: [-0.8, 0.42, 1.58] }),
    ...[-1.75, 0.15].map((x) => block(0.08, 0.38, 0.4, "#8d97a3", { pos: [x, 0, 1.58] })),
    // はかり（台と 上の 皿）
    block(0.36, 0.07, 0.34, "#5b6673", { pos: HAKARI }),
    box(0.38, 0.015, 0.36, "#dfe5ea", { pos: [HAKARI[0], HAKARI[1] + 0.078, HAKARI[2]] }),
    cyl(0.014, 0.4, "#8d97a3", { pos: [HAKARI[0] + 0.3, HAKARI[1] + 0.2, HAKARI[2] - 0.12] }),
  ];
  return mergeArt(p);
}

/** 窓口の あいだの 板の x。 */
const PO_DIVIDERS = [-1.7, 0.9, 3.6];
/** 窓口の あいだの うすい ガラス（すける 素材で 出す）。 */
export function dividerGeometry(): THREE.BufferGeometry {
  return merge(
    PO_DIVIDERS.map((x) =>
      box(0.012, 0.53, 0.49, "#ffffff", { pos: [x, PO_COUNTER_Y + 0.285, -2.27] }),
    ),
  );
}

/** 段ボールの 箱（前と 上に 絵。+z を 向く）。at は 下の まん中。 */
function carton(at: V3, [w, h, d]: V3, cell: number): THREE.BufferGeometry[] {
  return [
    block(w, h, d, "#dbb27f", { pos: at, surf: null, round: 0.012 }),
    artPart("cardboard", {
      at: [at[0], at[1] + h / 2, at[2] + d / 2 + 0.002],
      size: [w - 0.02, h - 0.02],
      cell,
      crop: [0.02, 0.02, 0.98, 0.98],
    }),
    artPart("cardboard", {
      at: [at[0], at[1] + h + 0.002, at[2]],
      size: [w - 0.02, d - 0.02],
      pitch: -Math.PI / 2,
      cell: 1,
      crop: [0.02, 0.02, 0.98, 0.98],
    }),
  ];
}

/** 箱を 売る たな（右の かべ。-x を 向く。よこ板・うしろの 板・たな板 3まいで、中は あく）。 */
function boxShelf(): THREE.BufferGeometry[] {
  const len = 2.1;
  const parts: THREE.BufferGeometry[] = [
    box(len, 1.5, 0.03, "#f4ead8", { pos: [0, 0.75, -0.26], surf: null }),
    ...[-1, 1].map((s) =>
      box(0.05, 1.52, 0.56, "#e0b27a", { pos: [s * (len / 2 - 0.025), 0.76, 0] }),
    ),
    ...[0.08, 0.52, 0.98, 1.5].map((y) => box(len, 0.035, 0.56, "#e9c795", { pos: [0, y, 0] })),
    // たたんだ 段ボール（上の だんの 右に 立てる）
    ...Array.from({ length: 5 }, (_, i) =>
      box(0.03, 0.36, 0.4, i % 2 ? "#dbb27f" : "#cfa36e", {
        pos: [0.62 + i * 0.045, 1.18, 0.02],
        rot: [0, 0, -0.06],
        surf: null,
      }),
    ),
  ];
  // 大きさの 順に ならべる（左が 小さい）
  for (const [y, sizes] of [
    [0.098, [0.42, 0.5, 0.58]],
    [0.538, [0.32, 0.36, 0.42, 0.46]],
    [0.998, [0.26, 0.3, 0.34]],
  ] as const) {
    let x = -len / 2 + 0.1;
    sizes.forEach((w, i) => {
      parts.push(...carton([x + w / 2, y, 0.02], [w, w * 0.68, 0.4], i % 2 ? 2 : 3));
      x += w + 0.06;
    });
  }
  return put(parts, [4.2, 0, -0.2], -Math.PI / 2);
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

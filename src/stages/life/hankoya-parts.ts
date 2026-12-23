import * as THREE from "three";
import { block, box, cyl, merge } from "@/factory/kit";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import type { Rect, V3 } from "@/three/layout";

/**
 * はんこの 店の 3D の 形（HankoyaScene が 使う）。docs/design/27_買い物と印鑑.md。
 * 作り物の 店「もこもこ印鑑」。形は 全部 プログラム（新しい モデルは 足して いない）。
 *
 * 部屋: x -3.25〜3.25・z -2.75〜2.75・高さ 2.9。入口は 手前（+z）の 右。外（z 2.75〜5.5）は 歩道。
 *   まん中 = カウンター／おく = はんこの たな／左の かべ = 印鑑の 説明の 板
 */
export const ROOM_W = 6.5;
export const ROOM_D = 5.5;
export const WALL_H = 2.9;
export const FRONT_Z = 2.75;
export const DOOR_X = 1.7;
export const DOOR_W = 1.5;
export const COUNTER_Z = -0.55;
export const COUNTER_Y = 0.82;
export const TENSHU_POS: V3 = [0.1, 0.3, -1.3];
export const MIHON: V3 = [-3.15, 1.6, 0.75];

export const HANKOYA_WALK: Rect[] = [
  { minX: -2.95, maxX: 2.95, minZ: 0.0, maxZ: 2.5 },
  { minX: DOOR_X - 0.5, maxX: DOOR_X + 0.5, minZ: 2.3, maxZ: 3.3 },
  { minX: -3.6, maxX: 3.6, minZ: 3.15, maxZ: 5.0 },
];
export const HANKOYA_BLOCKS: Rect[] = [{ minX: -2.1, maxX: 2.1, minZ: -1.0, maxZ: -0.1 }];

/** 店の 人（名前の 無い 人。茶色の 服の おばあさん）。 */
export const TENSHU_LOOK = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#9a9590",
  hairStyle: "bob",
  eyes: "smile",
  height: 156,
  suit: "#6d4a33",
  shirt: "#fff8ea",
  tie: "#a02c2c",
  pants: "#3a2f28",
  bag: false,
} as AvatarConfig;

const WALL = "#fbf3e6";
const WOOD = "#cf9f6c";
const DARK = "#a9774a";

export function hankoyaGeometry(): THREE.BufferGeometry {
  const l = DOOR_X - DOOR_W / 2;
  const r = DOOR_X + DOOR_W / 2;
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.1, ROOM_D, "#d8b98e", { pos: [0, -0.05, 0] }),
    ...Array.from({ length: 12 }, (_, i) =>
      box(0.015, 0.004, ROOM_D, "#c5a377", { pos: [-3 + i * 0.55, 0.002, 0] }),
    ),
    box(ROOM_W + 8, 0.1, 4.5, "#cfd3d6", { pos: [0, -0.06, 5] }),
    box(ROOM_W, WALL_H, 0.15, WALL, { pos: [0, WALL_H / 2, -2.825] }),
    box(0.15, WALL_H, ROOM_D, WALL, { pos: [-3.325, WALL_H / 2, 0] }),
    box(0.15, WALL_H, ROOM_D, WALL, { pos: [3.325, WALL_H / 2, 0] }),
    ...[-1, 1].map((s) => box(0.03, 0.5, ROOM_D, "#e3cba4", { pos: [s * 3.24, 0.25, 0] })),
    // カウンター
    block(4.0, COUNTER_Y - 0.05, 0.6, WOOD, { pos: [0, 0, COUNTER_Z] }),
    box(4.15, 0.06, 0.76, "#e3bd8b", { pos: [0, COUNTER_Y - 0.03, COUNTER_Z] }),
    ...[-1.35, 0, 1.35].map((x) =>
      box(1.2, 0.55, 0.02, "#dcb583", { pos: [x, 0.4, COUNTER_Z + 0.31] }),
    ),
    // 店の 人の 足もとの 台（カウンターの 上に 顔が 出る ように）
    block(1.6, TENSHU_POS[1], 0.6, WOOD, { pos: [TENSHU_POS[0], 0, TENSHU_POS[2] - 0.1] }),
    // 朱肉（ふたを 開けた 黒い 入れ物）と 筆記の 道具
    cyl(0.085, 0.035, "#25262a", { pos: [0.52, COUNTER_Y + 0.018, -0.42] }, 24),
    cyl(0.068, 0.01, "#d2352a", { pos: [0.52, COUNTER_Y + 0.038, -0.42] }, 24),
    cyl(0.05, 0.12, "#5c7fa3", { pos: [-1.2, COUNTER_Y + 0.06, -0.5] }, 16),
    ...[0, 1, 2].map((i) =>
      cyl(0.007, 0.2, ["#2b2b2f", "#c8382e", "#2f6fb0"][i]!, {
        pos: [-1.22 + i * 0.02, COUNTER_Y + 0.17, -0.5],
        rot: [0, 0, (i - 1) * 0.16],
      }),
    ),
    // 手前の かべ（ガラスの わく）と 看板の 台
    box(ROOM_W + 0.3, 0.7, 0.3, "#c4463c", { pos: [0, 2.6, FRONT_Z + 0.1] }),
    box(l + 3.25, 0.7, 0.12, WOOD, { pos: [(l - 3.25) / 2, 0.35, FRONT_Z] }),
    box(3.25 - r, 0.7, 0.12, WOOD, { pos: [(r + 3.25) / 2, 0.35, FRONT_Z] }),
    ...[-3.2, -1.1, l, r, 3.2].map((x) => box(0.08, 2.3, 0.1, DARK, { pos: [x, 1.15, FRONT_Z] })),
    box(DOOR_W, 0.012, 0.8, "#8b7a68", { pos: [DOOR_X, 0.005, 2.2] }),
  ];
  // おくの たな（小さい 引き出しと、立てて ならべた はんこ）
  for (const [k, cx] of [-1.95, 1.95].entries()) {
    parts.push(block(2.1, 2.0, 0.34, "#c08d5a", { pos: [cx, 0, -2.58] }));
    for (let row = 0; row < 3; row += 1)
      for (let c = 0; c < 6; c += 1) {
        const x = cx - 0.85 + c * 0.34;
        const y = 0.12 + row * 0.27;
        parts.push(
          box(0.31, 0.23, 0.02, "#d2ab7c", { pos: [x, y + 0.11, -2.4] }),
          cyl(0.016, 0.02, "#5d3f28", { pos: [x, y + 0.11, -2.385], rot: [Math.PI / 2, 0, 0] }, 10),
        );
      }
    for (const y of [1.1, 1.5]) {
      parts.push(
        box(1.98, 0.36, 0.02, "#c79a69", { pos: [cx, y + 0.17, -2.405] }),
        box(1.98, 0.03, 0.16, "#d2ab7c", { pos: [cx, y, -2.34] }),
      );
      for (let c = 0; c < 13; c += 1)
        parts.push(
          cyl(
            0.034,
            0.17,
            ["#f3e8cf", "#2b2b2f", "#a3683c", "#e7d3a5"][(c + k + (y > 1.3 ? 2 : 0)) % 4]!,
            { pos: [cx - 0.87 + c * 0.145, y + 0.1, -2.33] },
            12,
          ),
        );
    }
  }
  return merge(parts);
}

export function hankoyaGlass(): THREE.BufferGeometry {
  const l = DOOR_X - DOOR_W / 2;
  const r = DOOR_X + DOOR_W / 2;
  return merge([
    box(l + 3.25, 1.55, 0.02, "#ffffff", { pos: [(l - 3.25) / 2, 1.475, FRONT_Z] }),
    box(3.25 - r, 1.55, 0.02, "#ffffff", { pos: [(r + 3.25) / 2, 1.475, FRONT_Z] }),
  ]);
}

/** できた 印鑑（箱に 入って いる）。 */
export function dekitaGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.3, 0.05, 0.14, "#7c1f1f", { pos: [0, 0, 0] }),
    box(0.26, 0.012, 0.1, "#f7e9d0", { pos: [0, 0.052, 0] }),
    cyl(0.03, 0.2, "#26282d", { pos: [0, 0.08, 0], rot: [0, 0, Math.PI / 2] }, 18),
  ]);
}

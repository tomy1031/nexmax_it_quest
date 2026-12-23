import * as THREE from "three";
import { block, box, cyl, merge } from "@/factory/kit";
import type { Rect, V3 } from "@/three/layout";

/**
 * 自分の 部屋の ベランダ（台風の 準備。docs/design/25_生活のステージ2.md §4）の 形。外から 部屋の 方（-z）を 見る。
 *   x: -2.4 …… 2.4／z: 0（窓の ある かべ）…… 1.6（手すり）／部屋の 中は z < 0
 */
export const VE_W = 4.8;
export const VE_D = 1.6;
export const VE_WALK: Rect[] = [{ minX: -2.15, maxX: 2.15, minZ: 0.3, maxZ: 1.3 }];
/** 窓（まん中。左 半分が 開いて いる）。 */
export const MADO_W = 2.4;
export const MADO_H = 2.05;
export const HACHI: V3 = [-1.75, 0, 1.0];
export const GOMIBAKO: V3 = [1.75, 0, 1.0];
/** 物干しざおの 高さと z。 */
export const SAO: V3 = [0, 1.86, 0.95];
/** 部屋に 入れた あとの 場所。 */
export const HACHI_IN: V3 = [-0.92, 0.02, -0.55];
export const GOMIBAKO_IN: V3 = [-0.42, 0.02, -0.6];
export const SAO_IN: V3 = [-0.12, 0.88, -1.2];
export const VE_BLOCKS: Rect[] = [HACHI, GOMIBAKO].map(([x, , z]) => ({
  minX: x - 0.26,
  maxX: x + 0.26,
  minZ: z - 0.26,
  maxZ: z + 0.26,
}));

export function verandaGeometry(): THREE.BufferGeometry {
  const wall = "#e9e1d3";
  const side = (10 - MADO_W) / 2;
  const p: THREE.BufferGeometry[] = [
    // ゆか・上の 階の ゆか・となりとの しきり
    box(VE_W, 0.12, VE_D, "#c4c7c8", { pos: [0, -0.06, VE_D / 2] }),
    box(VE_W + 0.2, 0.16, 1.1, "#d8d2c6", { pos: [0, 2.72, 0.55] }),
    ...[-1, 1].map((s) =>
      box(0.08, 2.64, 1.2, "#f3efe6", { pos: [s * (VE_W / 2 + 0.04), 1.32, 0.6] }),
    ),
    // 建物の かべ（窓の 左右・上・下の 階）
    ...[-1, 1].map((s) =>
      box(side, 2.9, 0.12, wall, { pos: [s * (MADO_W / 2 + side / 2), 1.45, -0.06] }),
    ),
    box(MADO_W, 2.9 - MADO_H, 0.12, wall, { pos: [0, MADO_H + (2.9 - MADO_H) / 2, -0.06] }),
    box(10, 3, 0.12, "#ded5c4", { pos: [0, 4.3, -0.06] }),
    box(10, 3.4, 0.12, "#ded5c4", { pos: [0, -1.82, -0.06] }),
    // 部屋の 中（ゆか・おくの かべ・横の かべ・カーテン）
    box(3.4, 0.1, 1.6, "#d9a868", { pos: [0, -0.03, -0.9] }),
    box(3.4, 2.6, 0.08, "#f6e0c8", { pos: [0, 1.3, -1.7] }),
    ...[-1, 1].map((s) => box(0.08, 2.6, 1.6, "#f6e4cf", { pos: [s * 1.68, 1.3, -0.9] })),
    box(3.4, 0.08, 1.6, "#f3e7d3", { pos: [0, 2.5, -0.9] }),
    ...[-1.08, -0.98, 0.98, 1.08].map((x) =>
      box(0.09, 1.95, 0.05, "#88a669", { pos: [x, 1.02, -0.17] }),
    ),
    // 窓の わく
    box(MADO_W + 0.1, 0.07, 0.16, "#8d97a3", { pos: [0, MADO_H, 0] }),
    box(MADO_W + 0.1, 0.05, 0.16, "#8d97a3", { pos: [0, 0.02, 0] }),
    ...[-MADO_W / 2, MADO_W / 2, 0.02].map((x) =>
      box(0.06, MADO_H, 0.14, "#8d97a3", { pos: [x, MADO_H / 2, 0] }),
    ),
    // 手すり（たての 棒）
    box(VE_W, 0.07, 0.09, "#7c8691", { pos: [0, 0.92, VE_D] }),
    box(VE_W, 0.05, 0.06, "#7c8691", { pos: [0, 0.1, VE_D] }),
    ...Array.from({ length: 25 }, (_, i) =>
      cyl(0.012, 0.8, "#98a2ad", { pos: [-VE_W / 2 + 0.1 + i * 0.192, 0.5, VE_D] }, 6),
    ),
    // 物干しざおを かける 所（上から 2本）
    ...[-1.5, 1.5].flatMap((x) => [
      box(0.05, 0.8, 0.05, "#8d97a3", { pos: [x, 2.24, SAO[2]] }),
      box(0.05, 0.04, 0.16, "#8d97a3", { pos: [x, 1.83, SAO[2]] }),
    ]),
    // エアコンの 外の 機械
    block(0.75, 0.55, 0.3, "#eef1f3", { pos: [1.72, 0, 0.18] }),
    cyl(0.2, 0.02, "#b9c2ca", { pos: [1.6, 0.28, 0.335], rot: [Math.PI / 2, 0, 0] }),
  ];
  return merge(p);
}

/** 青い ごみ箱（ふた つき）。原点は 底の まん中。 */
export function binGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.36, 0.46, 0.34, "#3f7fc0"),
    block(0.4, 0.05, 0.38, "#2f659f", { pos: [0, 0.46, 0] }),
    box(0.14, 0.03, 0.05, "#dfe8f0", { pos: [0, 0.525, 0] }),
  ]);
}

/** 物干しざお（x の 向き。まん中が 原点）と ハンガー。 */
export function poleGeometry(hangers: boolean): THREE.BufferGeometry {
  return merge([
    cyl(0.018, hangers ? 3.5 : 1.7, "#cfd6dc", { rot: [0, 0, Math.PI / 2] }, 10),
    ...(hangers
      ? [-0.7, -0.4, 0.55].flatMap((x) => [
          cyl(0.006, 0.12, "#7c8691", { pos: [x, -0.06, 0] }, 6),
          box(0.02, 0.02, 0.34, "#4fa3a0", { pos: [x, -0.13, 0] }),
        ])
      : []),
  ]);
}

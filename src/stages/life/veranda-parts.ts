import * as THREE from "three";
import { block, box, cyl, merge, paint, ring, shade } from "@/factory/kit";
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

/** 建物の かべの はば（画面の 外まで）。 */
const KABE_W = 18;

/** 波の 形の カーテン（ひだ 5つ）。すそが 少し ひろがる。 */
function curtain(x: number, w: number, color: string): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, 1.96, 30, 3);
  const at = g.getAttribute("position");
  for (let i = 0; i < at.count; i += 1) {
    const [u, v] = [at.getX(i), at.getY(i)];
    const wide = 1 + (0.98 - v) * 0.07;
    at.setX(i, u * wide);
    at.setZ(i, Math.cos((u / w) * Math.PI * 10) * 0.035 * wide);
  }
  g.computeVertexNormals();
  return paint(g, color, "fabric").translate(x, 1.03, -0.17);
}

/** 建物の かべと ベランダの 台。動かない 物を 1つに まとめる。 */
export function verandaGeometry(): THREE.BufferGeometry {
  const wall = "#f1e2c8";
  const other = "#e6d2b4";
  const band = "#fffaf0";
  const side = (KABE_W - MADO_W) / 2;
  const p: THREE.BufferGeometry[] = [
    // ゆか・上の 階の ゆか・となりとの しきり
    box(VE_W, 0.12, VE_D, "#cfcabd", { pos: [0, -0.06, VE_D / 2], surf: "concrete" }),
    box(VE_W + 0.2, 0.16, 1.1, band, { pos: [0, 2.72, 0.55], surf: "stucco" }),
    ...[-1, 1].map((s) =>
      box(0.08, 2.64, 1.2, "#f8f3e8", { pos: [s * (VE_W / 2 + 0.04), 1.32, 0.6], surf: "stucco" }),
    ),
    // ゆかの みぞ（水が 流れる 所）
    box(VE_W, 0.012, 0.09, "#a9a59b", { pos: [0, 0.002, VE_D - 0.2], round: 0 }),
    // 建物の かべ（窓の 左右・上・下の 階）。継ぎ目が 見えない ように 少し 重ねる
    ...[-1, 1].map((s) =>
      box(side + 0.02, 2.9, 0.12, wall, {
        pos: [s * (MADO_W / 2 + side / 2), 1.45, -0.06],
        surf: "tile",
        round: 0,
      }),
    ),
    box(MADO_W + 0.04, 2.9 - MADO_H, 0.12, wall, {
      pos: [0, MADO_H + (2.9 - MADO_H) / 2, -0.062],
      surf: "tile",
      round: 0,
    }),
    box(KABE_W, 3, 0.12, other, { pos: [0, 4.5, -0.06], surf: "tile", round: 0 }),
    box(KABE_W, 3.4, 0.12, other, { pos: [0, -1.94, -0.06], surf: "tile", round: 0 }),
    // 階の 境目の 白い 帯
    ...[2.93, -0.13].flatMap((y) => [
      box(KABE_W, 0.24, 0.1, band, { pos: [0, y, 0.02], surf: "stucco" }),
      box(KABE_W, 0.03, 0.13, "#c9b693", { pos: [0, y - 0.13, 0.02], round: 0 }),
    ]),
    // 雨の 水の 管
    ...[-1, 1].flatMap((s) => [
      cyl(0.045, 9, "#cdbfa8", { pos: [s * 3.15, 0.5, 0.06], surf: "metal" }, 10),
      ...[2.2, 0.7, -1.2].map((y) =>
        box(0.14, 0.05, 0.06, "#a99c86", { pos: [s * 3.15, y, 0.04] }),
      ),
    ]),
    // 部屋の 中（ゆか・横の かべ・天井）。おくの かべは 絵（VerandaScene の ArtQuads）
    box(3.4, 0.1, 1.6, "#d9a868", { pos: [0, -0.03, -0.9] }),
    ...[-1, 1].map((s) => box(0.08, 2.6, 1.6, "#f6e4cf", { pos: [s * 1.68, 1.3, -0.9] })),
    box(3.4, 0.08, 1.6, "#f3e7d3", { pos: [0, 2.5, -0.9] }),
    // カーテンと、うすい 白い カーテンの はし・レール
    curtain(-1.0, 0.36, "#7fae78"),
    curtain(1.0, 0.36, "#7fae78"),
    curtain(-0.76, 0.16, "#fffaf0"),
    curtain(0.76, 0.16, "#fffaf0"),
    cyl(0.018, 2.3, "#b98a56", { pos: [0, 2.0, -0.17], rot: [0, 0, Math.PI / 2] }, 8),
    // 窓の わく
    box(MADO_W + 0.14, 0.09, 0.17, "#f4f1ea", { pos: [0, MADO_H, 0.01] }),
    box(MADO_W + 0.14, 0.06, 0.2, "#dcd8cd", { pos: [0, 0.02, 0.02] }),
    ...[-MADO_W / 2, MADO_W / 2].map((x) =>
      box(0.08, MADO_H, 0.16, "#f4f1ea", { pos: [x, MADO_H / 2, 0] }),
    ),
    box(0.06, MADO_H - 0.06, 0.08, "#e4e0d6", { pos: [0.02, MADO_H / 2, 0] }),
    // 手すり（たての 棒）
    box(VE_W, 0.07, 0.11, "#8a6a52", { pos: [0, 0.92, VE_D], surf: "wood" }),
    box(VE_W, 0.05, 0.06, "#8a8f93", { pos: [0, 0.1, VE_D] }),
    ...[-1, 0, 1].map((k) =>
      box(0.06, 0.92, 0.06, "#8a8f93", { pos: [k * (VE_W / 2 - 0.03), 0.46, VE_D] }),
    ),
    ...Array.from({ length: 25 }, (_, i) =>
      cyl(0.012, 0.8, "#a9adb0", { pos: [-VE_W / 2 + 0.1 + i * 0.192, 0.5, VE_D] }, 6),
    ),
    // ゆかの はしの 白い ふち
    box(VE_W + 0.06, 0.2, 0.08, band, { pos: [0, -0.06, VE_D + 0.05], surf: "stucco" }),
    ...outdoorUnit(1.72, 0.18),
  ];
  return merge(p);
}

/** エアコンの 外の 機械（丸い ファン・輪の あみ・横の 細い すきま）。 */
function outdoorUnit(x: number, z: number): THREE.BufferGeometry[] {
  const [fx, fy, fz] = [x - 0.13, 0.33, z + 0.155];
  return [
    ...[-1, 1].map((s) => block(0.08, 0.05, 0.34, "#8b8780", { pos: [x + s * 0.28, 0, z] })),
    block(0.75, 0.56, 0.3, "#f7f4ea", { pos: [x, 0.05, z] }),
    block(0.77, 0.03, 0.32, "#e4dfd0", { pos: [x, 0.6, z] }),
    cyl(0.225, 0.012, "#5f6b72", { pos: [fx, fy, fz], rot: [Math.PI / 2, 0, 0] }, 24),
    // はね 5まい
    ...Array.from({ length: 5 }, (_, i) =>
      box(0.09, 0.17, 0.008, "#8c98a0", { pos: [0, 0.1, 0], rot: [0, 0.4, 0], round: 0 })
        .rotateZ((i / 5) * Math.PI * 2)
        .translate(fx, fy, fz + 0.012),
    ),
    ...[0.225, 0.165, 0.11].map((r) =>
      ring(r, 0.007, "#dcd8cc", { pos: [fx, fy, fz + 0.028] }, 24),
    ),
    ...[0, 1, 2, 3].map((k) =>
      box(0.45, 0.008, 0.008, "#dcd8cc", {
        pos: [fx, fy, fz + 0.028],
        rot: [0, 0, (k * Math.PI) / 4],
        round: 0,
      }),
    ),
    cyl(0.045, 0.02, "#f7f4ea", { pos: [fx, fy, fz + 0.03], rot: [Math.PI / 2, 0, 0] }, 14),
    ...Array.from({ length: 6 }, (_, i) =>
      box(0.13, 0.012, 0.01, "#b9b4a6", { pos: [x + 0.26, 0.2 + i * 0.045, fz], round: 0 }),
    ),
    // かべへ のびる 管
    cyl(0.03, 1.5, "#efe8d8", { pos: [x + 0.44, 1.0, 0.04] }, 8),
  ];
}

/** 物干しざおを かける 所（上から 2本。細い かげが かべに 出ない ように 分ける）。 */
export function saokakeGeometry(): THREE.BufferGeometry {
  return merge(
    [-1.5, 1.5].flatMap((x) => [
      box(0.05, 0.8, 0.05, "#a3a8ab", { pos: [x, 2.24, SAO[2]] }),
      box(0.05, 0.04, 0.16, "#a3a8ab", { pos: [x, 1.83, SAO[2]] }),
      box(0.16, 0.04, 0.16, "#8a8f93", { pos: [x, 2.62, SAO[2]] }),
    ]),
  );
}

/** 青い ごみ箱（口が 広い・ふたの 段・取っ手）。原点は 底の まん中。 */
export function binGeometry(): THREE.BufferGeometry {
  const c = "#4f97d6";
  const d = shade(c, 0.78);
  return merge([
    paint(new THREE.CylinderGeometry(0.2, 0.155, 0.44, 24), c).translate(0, 0.22, 0),
    ...[0.13, 0.31].map((y) => ring(0.168 + y * 0.1, 0.008, d, { pos: [0, y, 0], rot: UP }, 24)),
    ring(0.205, 0.016, d, { pos: [0, 0.44, 0], rot: UP }, 24),
    cyl(0.212, 0.03, "#7db8ea", { pos: [0, 0.465, 0] }, 24),
    paint(new THREE.SphereGeometry(0.2, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#7db8ea")
      .scale(1, 0.3, 1)
      .translate(0, 0.475, 0),
    ring(0.045, 0.012, "#fffaf0", { pos: [0, 0.535, 0] }, 14),
    // 横の 取っ手
    ...[-1, 1].map((s) => box(0.035, 0.03, 0.1, d, { pos: [s * 0.21, 0.37, 0] })),
  ]);
}
const UP: V3 = [Math.PI / 2, 0, 0];

/** ハンガー（上の まるい かぎと、三角の わく）。さおの まん中が 原点。 */
function hanger(x: number, color: string): THREE.BufferGeometry[] {
  const bar = (a: [number, number], z: [number, number]) => {
    const [dx, dy] = [z[0] - a[0], z[1] - a[1]];
    return cyl(
      0.009,
      Math.hypot(dx, dy),
      color,
      { pos: [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2, 0], rot: [0, 0, Math.atan2(-dx, dy)] },
      6,
    );
  };
  const g = merge([
    paint(new THREE.TorusGeometry(0.032, 0.006, 6, 14, Math.PI * 1.35), "#aeb4b8")
      .rotateZ(-0.45)
      .translate(0, 0.004, 0),
    cyl(0.006, 0.06, "#aeb4b8", { pos: [0, -0.06, 0] }, 6),
    bar([0, -0.085], [-0.2, -0.2]),
    bar([0, -0.085], [0.2, -0.2]),
    bar([-0.2, -0.2], [0.2, -0.2]),
  ]);
  // 少し ななめを 向く（前からも 三角に 見える）
  return [g.rotateY(0.5).translate(x, 0, 0)];
}

/** 物干しざお（x の 向き。まん中が 原点）と ハンガー。 */
export function poleGeometry(hangers: boolean): THREE.BufferGeometry {
  const l = hangers ? 3.5 : 1.7;
  return merge([
    cyl(0.018, l, "#d9dee1", { rot: [0, 0, Math.PI / 2] }, 10),
    ...[-1, 1].map((s) =>
      cyl(0.023, 0.07, "#5fa8a0", { pos: [(s * l) / 2, 0, 0], rot: [0, 0, Math.PI / 2] }, 10),
    ),
    ...(hangers
      ? [...hanger(-0.95, "#f08a7a"), ...hanger(-0.5, "#5fb8b0"), ...hanger(0.75, "#f2c65a")]
      : []),
  ]);
}

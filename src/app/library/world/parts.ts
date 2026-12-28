import * as THREE from "three";
import { block, box, cyl, merge, paint, shade } from "@/factory/kit";
import { wainscot } from "@/factory/room-finish";
import {
  BACK_Z,
  CABINET,
  COVER,
  COVER_SHELF_Y,
  DOOR,
  ROOM,
  SCREEN,
  SCREEN_Z,
  SHELF,
} from "@/app/library/world/layout";

/**
 * 3D の 図書館の 形（工場の 道具 kit.ts の 箱・円柱。頂点の 色で 塗り、1つの 素材 FLAT で 描く）。
 * 新しい polyfork の モデルは 足して いない（家具は 今 ある home・cafe の もの）。
 */

const WOOD = "#c99a6b";
const WOOD_DARK = "#a77a52";
const WALL = "#fff1df";
const WALL_LINE = "#ffe9cf";
/** こしの 板（うすい 緑の 羽目板）。 */
const PANEL = { h: 1, face: "#c3e0cd", rib: "#d6ecdd", cap: "#f8e2c4", gap: 0.3 };
const TRIM = "#f8e2c4";

/** 本の 背の 色（パステルと すこし こい 色）。 */
const SPINES = [
  "#f4a3b5",
  "#9fd3f2",
  "#ffd98a",
  "#b8e0a6",
  "#c9b6ee",
  "#f7b98b",
  "#8fc7c0",
  "#f1c6d8",
  "#e88f8f",
  "#7fa8d9",
];

/** たてに 長い 画面で 見える 所（天井と、手前に つづく 床）の 手前の はし。 */
export const TALL_FRONT_Z = 9;

/** 木の 天井と はり。横長の 画面では 見えない ので、縦の スマホの ときだけ 置く。 */
export function ceilingGeometry(): THREE.BufferGeometry {
  const W = ROOM.maxX - ROOM.minX;
  const mid = (ROOM.minZ + TALL_FRONT_Z) / 2;
  const parts = [
    box(W + 0.4, 0.1, TALL_FRONT_Z - ROOM.minZ + 0.4, "#fff3e0", {
      pos: [0, ROOM.h + 0.05, mid],
      surf: "ceiling",
    }),
  ];
  for (let z = ROOM.minZ + 1.6; z < TALL_FRONT_Z; z += 2.1)
    parts.push(box(W, 0.16, 0.2, WOOD, { pos: [0, ROOM.h - 0.08, z] }));
  return merge(parts);
}

/** かべ（おく・左・右）と、こしかべ・はば木。左の かべには 窓と 出口の ドアの 穴。 */
export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const W = ROOM.maxX - ROOM.minX;
  const D = ROOM.maxZ - ROOM.minZ;
  const t = 0.2;
  // おくの かべ（しっくい・うすい たて縞の かべ紙・こしの 板）
  parts.push(
    block(W + t * 2, ROOM.h, t, WALL, { pos: [0, 0, BACK_Z - t / 2], surf: "plaster" }),
    ...wainscot("x", BACK_Z, ROOM.minX, ROOM.maxX, 1, PANEL),
  );
  for (let x = ROOM.minX + 0.3; x < ROOM.maxX; x += 0.6)
    parts.push(block(0.3, 2.1, 0.012, WALL_LINE, { pos: [x, 1.02, BACK_Z], surf: "plaster" }));
  // 右の かべ
  const rx = ROOM.maxX - 0.1;
  parts.push(
    block(t, ROOM.h, D, WALL, {
      pos: [rx + t / 2, 0, (ROOM.minZ + ROOM.maxZ) / 2],
      surf: "plaster",
    }),
    ...wainscot("z", rx, ROOM.minZ, ROOM.maxZ, -1, PANEL),
  );
  for (let z = ROOM.minZ + 0.4; z < ROOM.maxZ; z += 0.6)
    parts.push(block(0.012, 2.1, 0.3, WALL_LINE, { pos: [rx, 1.02, z], surf: "plaster" }));
  // 左の かべ（窓: z -2.3〜-0.5・y 1.0〜2.4／ドア: DOOR）
  const lx = ROOM.minX + 0.1;
  const seg = (z0: number, z1: number, y0: number, y1: number) => {
    if (z1 <= z0 || y1 <= y0) return;
    parts.push(
      block(t, y1 - y0, z1 - z0, WALL, { pos: [lx - t / 2, y0, (z0 + z1) / 2], surf: "plaster" }),
    );
  };
  const win = { z0: -2.3, z1: -0.5, y0: 1.0, y1: 2.4 };
  const door = { z0: DOOR.z - DOOR.w / 2, z1: DOOR.z + DOOR.w / 2 };
  seg(ROOM.minZ, win.z0, 0, ROOM.h);
  seg(win.z0, win.z1, 0, win.y0);
  seg(win.z0, win.z1, win.y1, ROOM.h);
  seg(win.z1, door.z0, 0, ROOM.h);
  seg(door.z0, door.z1, DOOR.h, ROOM.h);
  seg(door.z1, ROOM.maxZ, 0, ROOM.h);
  // 左の こしかべ（窓の 下と、ドアの 両がわ）
  const wains = (z0: number, z1: number) => parts.push(...wainscot("z", lx, z0, z1, 1, PANEL));
  wains(ROOM.minZ, door.z0);
  wains(door.z1, ROOM.maxZ);
  // 窓わく と 窓の 下の 台
  parts.push(
    box(0.12, 0.08, win.z1 - win.z0 + 0.16, TRIM, {
      pos: [lx + 0.04, win.y0, (win.z0 + win.z1) / 2],
    }),
  );
  parts.push(
    box(0.1, 0.08, win.z1 - win.z0 + 0.16, TRIM, {
      pos: [lx + 0.03, win.y1, (win.z0 + win.z1) / 2],
    }),
  );
  for (const z of [win.z0, (win.z0 + win.z1) / 2, win.z1])
    parts.push(
      box(0.1, win.y1 - win.y0, 0.08, TRIM, { pos: [lx + 0.03, (win.y0 + win.y1) / 2, z] }),
    );
  parts.push(
    box(0.1, 0.05, win.z1 - win.z0, TRIM, {
      pos: [lx + 0.03, (win.y0 + win.y1) / 2, (win.z0 + win.z1) / 2],
    }),
  );
  // ドアの わく
  for (const z of [door.z0 - 0.05, door.z1 + 0.05])
    parts.push(block(0.16, DOOR.h + 0.05, 0.1, WOOD_DARK, { pos: [lx + 0.03, 0, z] }));
  parts.push(block(0.16, 0.1, DOOR.w + 0.2, WOOD_DARK, { pos: [lx + 0.03, DOOR.h, DOOR.z] }));
  // 天井の まわりの ふち
  parts.push(block(W, 0.12, 0.08, TRIM, { pos: [0, ROOM.h - 0.12, BACK_Z + 0.04] }));
  parts.push(
    block(0.08, 0.12, D, TRIM, { pos: [rx - 0.04, ROOM.h - 0.12, (ROOM.minZ + ROOM.maxZ) / 2] }),
  );
  // 低い 本だな（たなと ゲームの 間・右の かべぎわ。どちらも 歩ける 所の 外）
  const low = (g: THREE.BufferGeometry, x: number, z: number, yaw: number) =>
    parts.push(g.rotateY(yaw).translate(x, 0, z));
  low(lowShelfGeometry(0.98, 53), 1.13, BACK_Z + 0.04, 0);
  low(lowShelfGeometry(1.9, 71), rx - 0.04, 3.2, -Math.PI / 2);
  return merge(parts);
}

/** 出口の ドア（2まいの 木の 戸。少し 開いて 光が もれる 形は ドアの 外の 板で 出す）。 */
export function doorGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lx = ROOM.minX + 0.1;
  const half = DOOR.w / 2 - 0.01;
  for (const s of [-1, 1]) {
    const z = DOOR.z + (s * DOOR.w) / 4;
    parts.push(block(0.06, DOOR.h - 0.02, half, "#d9a46e", { pos: [lx, 0, z] }));
    // 窓（上）と 取っ手
    parts.push(box(0.07, 0.6, half * 0.6, "#cfe9f5", { pos: [lx, DOOR.h * 0.68, z] }));
    parts.push(box(0.1, 0.22, 0.04, "#e8c66a", { pos: [lx + 0.04, 1.0, DOOR.z + s * 0.08] }));
  }
  return merge(parts);
}

/**
 * 本だな（+z を 向く。原点は 床の まん中・背板の 面）。
 * 表紙を 見せる 段（COVER_SHELF_Y）は 本を 置かず、あとで 表紙の 板を 立てる。ほかの 段には 背の 本を ならべる。
 */
export function shelfGeometry(seed: number, accent: string): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const { w, d, h } = SHELF;
  const side = 0.06;
  // 背板・左右・天板・台
  parts.push(block(w, h, 0.03, shade(WOOD, 0.9), { pos: [0, 0, 0.015] }));
  for (const s of [-1, 1])
    parts.push(block(side, h, d, WOOD, { pos: [(s * (w - side)) / 2, 0, d / 2] }));
  parts.push(block(w + 0.06, 0.07, d + 0.04, WOOD_DARK, { pos: [0, h, d / 2] }));
  parts.push(block(w, 0.1, d, WOOD_DARK, { pos: [0, 0, d / 2] }));
  // 段の 板
  const levels = [0.1, 0.5, COVER_SHELF_Y, 1.5, h - 0.04];
  for (const y of levels.slice(1, -1))
    parts.push(block(w - side * 2, 0.035, d, WOOD, { pos: [0, y - 0.035, d / 2] }));
  // 表紙の 段の まえの 色の ふち（たなの 色の しるし）
  parts.push(box(w - side * 2, 0.05, 0.02, accent, { pos: [0, COVER_SHELF_Y - 0.01, d + 0.005] }));
  // 背の 本（下の 2段と 上の 1段）
  const rnd = dice(seed);
  parts.push(
    ...bookRow(rnd, w, d, levels[0]!, levels[1]! - 0.035),
    ...bookRow(rnd, w, d, levels[1]!, COVER_SHELF_Y - 0.035),
    ...bookRow(rnd, w, d, 1.5, h - 0.08),
  );
  return merge(parts);
}

/** 種から 決まる 乱数（0〜1）。 */
function dice(seed: number): () => number {
  let k = seed;
  return () => {
    k = (k * 9301 + 49297) % 233280;
    return k / 233280;
  };
}

/** たなの 1段に 背を ならべた 本。 */
function bookRow(
  rnd: () => number,
  w: number,
  d: number,
  y0: number,
  y1: number,
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const side = 0.06;
  let x = -w / 2 + side + 0.02;
  while (x < w / 2 - side - 0.05) {
    const bw = 0.035 + rnd() * 0.035;
    const bh = (y1 - y0) * (0.62 + rnd() * 0.3);
    const color = SPINES[Math.floor(rnd() * SPINES.length)]!;
    const lean = rnd() < 0.06;
    if (x + bw > w / 2 - side - 0.02) break;
    parts.push(
      block(bw, bh, d * 0.72, color, {
        pos: [x + bw / 2, y0, d * 0.42],
        rot: lean ? [0, 0, -0.18] : [0, 0, 0],
        round: 0, // 数が 多いので かどは 丸めない
      }),
      box(bw * 1.02, 0.018, d * 0.73, shade(color, 0.78), {
        pos: [x + bw / 2, y0 + bh * 0.82, d * 0.42],
      }),
    );
    x += bw + (lean ? 0.05 : 0.004);
    // ときどき すきまに 小物（小さい 植木・ブックエンド）
    if (rnd() < 0.05 && x < w / 2 - 0.3) {
      parts.push(cyl(0.05, 0.08, "#e9d6c3", { pos: [x + 0.07, y0 + 0.04, d * 0.45] }, 10));
      parts.push(cyl(0.055, 0.07, "#8fcf86", { pos: [x + 0.07, y0 + 0.12, d * 0.45] }, 8));
      x += 0.16;
    }
  }
  return parts;
}

/** 腰の 高さの 本だな（+z を 向く）。上に 植木・地球儀・つんだ 本。 */
function lowShelfGeometry(w: number, seed: number): THREE.BufferGeometry {
  const rnd = dice(seed);
  const d = 0.27;
  const h = 0.82;
  const parts = [
    block(w, h, 0.02, shade(WOOD, 0.9), { pos: [0, 0, 0.01] }),
    block(0.05, h, d, WOOD, { pos: [-w / 2 + 0.025, 0, d / 2] }),
    block(0.05, h, d, WOOD, { pos: [w / 2 - 0.025, 0, d / 2] }),
    block(w, 0.08, d, WOOD_DARK, { pos: [0, 0, d / 2] }),
    block(w - 0.1, 0.03, d, WOOD, { pos: [0, 0.42, d / 2] }),
    block(w + 0.06, 0.05, d + 0.04, WOOD_DARK, { pos: [0, h, d / 2] }),
    ...bookRow(rnd, w, d, 0.08, 0.4),
    ...bookRow(rnd, w, d, 0.45, 0.8),
  ];
  const top = h + 0.05;
  const z = d / 2;
  // 植木（丸い 葉の かたまり）
  const px = -w / 2 + 0.2;
  parts.push(cyl(0.09, 0.14, "#f0c8a8", { pos: [px, top + 0.07, z] }, 12));
  for (const [dx, dy, dz, r] of [
    [0, 0.26, 0, 0.12],
    [-0.09, 0.2, 0.03, 0.08],
    [0.09, 0.21, -0.02, 0.085],
  ] as const)
    parts.push(
      paint(new THREE.SphereGeometry(r, 10, 8), "#7fc088", "leaf").translate(
        px + dx,
        top + dy,
        z + dz,
      ),
    );
  // 地球儀
  const gx = w / 2 - 0.2;
  parts.push(
    cyl(0.07, 0.02, WOOD_DARK, { pos: [gx, top + 0.01, z] }, 12),
    cyl(0.012, 0.08, "#e8c66a", { pos: [gx, top + 0.05, z] }, 6),
    paint(new THREE.SphereGeometry(0.115, 14, 10), "#8fcbe6").translate(gx, top + 0.19, z),
    paint(new THREE.SphereGeometry(0.075, 10, 8), "#9fd49a").translate(
      gx - 0.035,
      top + 0.21,
      z + 0.052,
    ),
  );
  // つんだ 本
  ["#e88f8f", "#ffd98a", "#7fa8d9"].forEach((c, i) =>
    parts.push(box(0.22 - i * 0.02, 0.035, 0.16, c, { pos: [0, top + 0.018 + i * 0.036, z] })),
  );
  return merge(parts);
}

/** 表紙を 立てる 小さい ささえ（表紙の 板の うしろ）。 */
export function standGeometry(): THREE.BufferGeometry {
  return merge([
    box(COVER.w * 0.5, 0.025, 0.12, WOOD_DARK, { pos: [0, 0.012, -0.05] }),
    box(0.02, COVER.h * 0.6, 0.02, WOOD_DARK, { pos: [0, COVER.h * 0.3, -0.1], rot: [0.25, 0, 0] }),
  ]);
}

/**
 * ゲーム機（アーケードの きょう体。+z を 向く。原点は 床の まん中・背の 面）。
 * 画面と 上の 看板と 札は 光る 板（別に 置く）。ここは 箱・ボタン・レバー。
 */
export function cabinetGeometry(
  body: string,
  trim: string,
  buttons: string[],
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const { w, d, h } = CABINET;
  const sw = 0.07;
  // 左右の 横板（横から 見た 形: 下は 深く、画面の 所で へこみ、上で 少し 出る）
  for (const s of [-1, 1]) {
    const x = (s * (w - sw)) / 2;
    parts.push(block(sw, 0.95, d, body, { pos: [x, 0, d / 2] }));
    parts.push(block(sw, 0.8, d * 0.62, body, { pos: [x, 0.95, d * 0.31] }));
    parts.push(block(sw, h - 1.75, d * 0.7, body, { pos: [x, 1.75, d * 0.35] }));
    // 横の 色の 線
    parts.push(box(0.005, 0.06, d * 0.9, trim, { pos: [x + s * (sw / 2 + 0.002), 0.85, d * 0.5] }));
  }
  // 中の 箱（下の 戸）
  parts.push(block(w - sw * 2, 0.78, d * 0.85, shade(body, 0.92), { pos: [0, 0, d * 0.45] }));
  // コインの 口（光る 縁は 色で）
  parts.push(box(0.12, 0.16, 0.01, "#3a3a46", { pos: [0, 0.48, d * 0.875] }));
  parts.push(box(0.05, 0.07, 0.012, "#ffcf5a", { pos: [0, 0.5, d * 0.88] }));
  // 操作の 台（手前に かたむく）
  const panelZ = d * 0.78;
  parts.push(box(w - sw * 2, 0.08, 0.34, trim, { pos: [0, 0.9, panelZ], rot: [0.32, 0, 0] }));
  // レバーと ボタン
  parts.push(cyl(0.012, 0.09, "#2b2b33", { pos: [-0.2, 0.98, panelZ + 0.02] }, 8));
  parts.push(
    paint(new THREE.SphereGeometry(0.035, 10, 8), "#e84a5f").translate(-0.2, 1.03, panelZ + 0.02),
  );
  buttons.forEach((c, i) => {
    parts.push(
      cyl(
        0.026,
        0.03,
        c,
        { pos: [0.02 + i * 0.085, 0.965, panelZ - 0.01 + (i % 2) * 0.03], rot: [0.32, 0, 0] },
        12,
      ),
    );
  });
  // 画面の まわりの 黒い わく（少し 上を 向く）
  parts.push(
    box(w - sw * 2, SCREEN.h + 0.2, 0.05, "#1c1c26", {
      pos: [0, SCREEN.y, SCREEN_Z - BACK_Z - 0.03],
      rot: [SCREEN.tilt, 0, 0],
    }),
  );
  // 画面の 上の 箱（看板の 入れ物）
  parts.push(block(w - sw * 2, h - 1.62, d * 0.62, body, { pos: [0, 1.62, d * 0.31] }));
  parts.push(block(w + 0.02, 0.05, d * 0.72, trim, { pos: [0, h - 0.05, d * 0.36] }));
  // 足の かげ（台）
  parts.push(block(w + 0.02, 0.05, d + 0.02, "#3a3346", { pos: [0, 0, d / 2] }));
  return merge(parts);
}

/** 読む 机（まるい 天板）と いす 2つ・机の 上の 本。原点は 机の まん中。 */
export function readingTableGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(cyl(0.62, 0.05, WOOD, { pos: [0, 0.72, 0] }, 24));
  parts.push(cyl(0.07, 0.7, WOOD_DARK, { pos: [0, 0.36, 0] }, 10));
  parts.push(cyl(0.3, 0.04, WOOD_DARK, { pos: [0, 0.02, 0] }, 16));
  // 開いた 本と つんだ 本
  parts.push(box(0.36, 0.02, 0.24, "#fffaf0", { pos: [-0.12, 0.76, 0.05], rot: [0, 0.3, 0] }));
  parts.push(box(0.012, 0.025, 0.24, "#e2697f", { pos: [-0.12, 0.765, 0.05], rot: [0, 0.3, 0] }));
  parts.push(box(0.22, 0.05, 0.3, "#9fd3f2", { pos: [0.28, 0.77, -0.12], rot: [0, -0.2, 0] }));
  parts.push(box(0.2, 0.045, 0.28, "#ffd98a", { pos: [0.27, 0.818, -0.11], rot: [0, 0.15, 0] }));
  // マグ
  parts.push(cyl(0.045, 0.1, "#ffffff", { pos: [0.1, 0.8, 0.3] }, 12));
  // いす（左と 右おく。立つ 所の まっすぐ 先には 置かない）
  for (const [x, z, yaw] of [
    [-0.95, 0, 0],
    [0.42, -0.66, -2.05],
  ] as const) {
    const chair: THREE.BufferGeometry[] = [
      block(0.42, 0.06, 0.42, "#f2b8c6", { pos: [0, 0.44, 0], surf: "fabric" }),
      block(0.05, 0.45, 0.4, WOOD, { pos: [-0.2, 0.49, 0] }),
    ];
    for (const [dx, dz] of [
      [-0.17, -0.17],
      [0.17, -0.17],
      [-0.17, 0.17],
      [0.17, 0.17],
    ] as const)
      chair.push(block(0.04, 0.44, 0.04, WOOD_DARK, { pos: [dx, 0, dz] }));
    parts.push(merge(chair).rotateY(yaw).translate(x, 0, z));
  }
  return merge(parts);
}

/** 案内の 板の 足（イーゼル）。原点は 床。板は +z を 向く。 */
export function easelGeometry(): THREE.BufferGeometry {
  return merge([
    box(0.05, 1.7, 0.05, WOOD_DARK, { pos: [-0.42, 0.85, 0], rot: [0, 0, -0.08] }),
    box(0.05, 1.7, 0.05, WOOD_DARK, { pos: [0.42, 0.85, 0], rot: [0, 0, 0.08] }),
    box(0.05, 1.6, 0.05, WOOD_DARK, { pos: [0, 0.8, -0.32], rot: [-0.22, 0, 0] }),
    box(1.0, 0.05, 0.1, WOOD, { pos: [0, 0.62, 0.04] }),
  ]);
}

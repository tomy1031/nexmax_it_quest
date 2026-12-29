import * as THREE from "three";
import { artPart, mergeArt } from "@/factory/art-parts";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import { glint, put } from "@/stages/life/konbini-parts";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { HANKO_LAMPS } from "@/stages/life/shop-light-plans";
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
  hairStyle: "perm",
  eyes: "softDroopy",
  height: 156,
  suit: "#6d4a33",
  shirt: "#fff8ea",
  tie: "#a02c2c",
  pants: "#3a2f28",
  bag: false,
  eyebrow: "gentle",
  glasses: true,
  glassesStyle: "oval",
  cheek: "oval",
  wrinkle: true,
  suitStyle: "noCollar",
  suitNeck: "scarf",
  bagStyle: "none",
} as AvatarConfig;

const WALL = "#fbf3e6";
const WOOD = "#e8c492";
const DARK = "#c2925a";
const RED = "#c8453a";
/** 店の 前の ガラスの はし。入口の 左の 柱を ここに 寄せる（店の 人と 店の 名前が かくれない ように）。 */
const GLASS_R = 0.3;

export function hankoyaGeometry(): THREE.BufferGeometry {
  const l = GLASS_R;
  const r = DOOR_X + DOOR_W / 2;
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.1, ROOM_D, "#ecd6b2", { pos: [0, -0.05, 0] }),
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
    box(ROOM_W + 0.3, 0.7, 0.3, RED, { pos: [0, 2.6, FRONT_Z + 0.1] }),
    box(l + 3.25, 0.7, 0.12, WOOD, { pos: [(l - 3.25) / 2, 0.35, FRONT_Z] }),
    box(3.25 - r, 0.7, 0.12, WOOD, { pos: [(r + 3.25) / 2, 0.35, FRONT_Z] }),
    ...[-3.2, -1.45, l, r, 3.2].map((x) =>
      box(x === -1.45 ? 0.05 : 0.08, 2.3, 0.1, DARK, { pos: [x, 1.15, FRONT_Z] }),
    ),
    // 窓の 上の 短い のれん（赤い 布 5まい）
    ...Array.from({ length: 5 }, (_, i) =>
      box(0.66, 0.26, 0.014, i % 2 ? "#d9594c" : RED, {
        pos: [-2.86 + i * 0.7, 2.08, FRONT_Z + 0.075],
        rot: [i % 2 ? 0.05 : -0.03, 0, 0],
        surf: "fabric",
      }),
    ),
    cyl(0.014, 3.55, DARK, { pos: [-1.45, 2.215, FRONT_Z + 0.075], rot: [0, 0, Math.PI / 2] }),
    // 入口の 左の 植木（丸い 鉢と 葉の 玉）
    cyl(0.14, 0.26, "#fff6e6", { pos: [0.62, 0.13, FRONT_Z + 0.12] }, 16),
    cyl(0.15, 0.04, "#f0d9b6", { pos: [0.62, 0.25, FRONT_Z + 0.12] }, 16),
    ...put(
      [
        artPart("flower-bunch", { at: [0, 0.46, 0], size: [0.46, 0.46], yaw: 0.4, cell: 2 }),
        artPart("flower-bunch", { at: [0, 0.46, 0], size: [0.46, 0.46], yaw: 1.97, cell: 2 }),
      ],
      [0.62, 0, FRONT_Z + 0.12],
    ),
    // 天井から 下げた 和紙の あかり（木の わく）
    ...HANKO_LAMPS.flatMap(([x, y, z]) => [
      cyl(0.007, WALL_H - y - 0.13, "#6b4a35", { pos: [x, (WALL_H + y + 0.13) / 2, z] }, 6),
      paint(new THREE.SphereGeometry(0.17, 16, 10), "#fff4d6")
        .scale(1, 0.78, 1)
        .translate(x, y, z),
      ...[-0.07, 0, 0.07].map((dy) =>
        cyl(
          Math.sqrt(1 - (dy / 0.133) ** 2) * 0.172,
          0.006,
          "#d9b27c",
          { pos: [x, y + dy, z] },
          20,
        ),
      ),
      ...[-0.128, 0.128].map((dy) => cyl(0.05, 0.016, DARK, { pos: [x, y + dy, z] }, 12)),
    ]),
    ...sealPicture([-0.36, 1.66, -2.735]),
    box(DOOR_W, 0.012, 0.8, "#8b7a68", { pos: [DOOR_X, 0.005, 2.2] }),
  ];
  // おくの たな（下は 小さい 引き出し、上は はんこが びっしり 立つ しきり）
  for (const cx of [-1.95, 1.95]) {
    parts.push(block(2.1, 2.0, 0.34, "#d9ae7a", { pos: [cx, 0, -2.58] }));
    for (let row = 0; row < 3; row += 1)
      for (let c = 0; c < 6; c += 1) {
        const x = cx - 0.85 + c * 0.34;
        const y = 0.12 + row * 0.27;
        parts.push(
          box(0.31, 0.23, 0.02, "#ebcb9c", { pos: [x, y + 0.11, -2.4] }),
          cyl(0.016, 0.02, "#5d3f28", { pos: [x, y + 0.11, -2.385], rot: [Math.PI / 2, 0, 0] }, 10),
        );
      }
    parts.push(
      box(2.06, 1.03, 0.03, DARK, { pos: [cx, 1.46, -2.415] }),
      artPart("hanko-shelf", { at: [cx, 1.46, -2.398], size: [1.96, 0.98] }),
      // 手前に 出た 台と、見本の はんこ（木・赤・白）
      box(2.0, 0.03, 0.2, "#e9c795", { pos: [cx, 0.945, -2.32] }),
      ...Array.from({ length: 9 }, (_, i) =>
        cyl(
          0.026,
          0.12,
          ["#d8a56a", "#b83a34", "#fbf1dc"][i % 3]!,
          { pos: [cx - 0.72 + i * 0.18, 1.02, -2.29] },
          12,
        ),
      ),
      // たなの 上の 箱
      ...[-0.7, -0.35, 0.6].map((dx, i) =>
        block(0.28, 0.16 + (i % 2) * 0.06, 0.24, ["#d9594c", "#fff3dc", "#8fbf9f"][i]!, {
          pos: [cx + dx, 2.0, -2.58],
        }),
      ),
    );
  }
  return mergeArt(parts);
}

/** 朱色の 丸い はんこの 絵（字の 無い 花の もよう）を、木の わくに 入れた 物。 */
function sealPicture(at: V3): THREE.BufferGeometry[] {
  const face = [Math.PI / 2, 0, 0] as V3;
  return put(
    [
      box(0.76, 0.76, 0.03, WOOD),
      box(0.68, 0.68, 0.012, "#fffaf0", { pos: [0, 0, 0.018], surf: null }),
      cyl(0.27, 0.008, RED, { pos: [0, 0, 0.026], rot: face }, 32),
      cyl(0.235, 0.008, "#fffaf0", { pos: [0, 0, 0.029], rot: face }, 32),
      ...Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
        return cyl(
          0.078,
          0.008,
          RED,
          { pos: [Math.cos(a) * 0.105, Math.sin(a) * 0.105, 0.032], rot: face },
          18,
        );
      }),
      cyl(0.045, 0.01, "#fffaf0", { pos: [0, 0, 0.035], rot: face }, 16),
    ],
    at,
  );
}

export function hankoyaGlass(): THREE.BufferGeometry {
  const l = GLASS_R;
  const r = DOOR_X + DOOR_W / 2;
  return merge([
    ...[-2.7, -2.1, -0.55].flatMap((x) => put(glint(0.8, 1.5), [x, 1.475, FRONT_Z + 0.014])),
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

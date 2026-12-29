import * as THREE from "three";
import { artPart, mergeArt } from "@/factory/art-parts";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { glint, put } from "@/stages/life/konbini-parts";
import type { Rect, V3 } from "@/three/layout";

/**
 * 100円ショップの 3D の 形（HyakkinScene が 使う）。docs/design/27_買い物と印鑑.md。
 * 作り物の 店「もこもこ100円」。実在の 店の 名前・ロゴは 使わない。新しい モデルは 足して いない（形は 全部 プログラム）。
 *
 * 部屋: x -4.5〜4.5・z -4〜4・高さ 3。入口は 手前（+z）。外（z 4〜7）は 歩道。
 *   おく = 通路 3本（1番 そうじ・2番 洗濯・3番 傘）／左の かべ = はんこの たな／右 = レジ
 */
export const ROOM_W = 9;
export const ROOM_D = 8;
export const WALL_H = 3;
export const FRONT_Z = 4;
export const DOOR_X = 0.8;
export const DOOR_W = 1.6;

/** 通路の まん中（x）。番号の 札・商品の たなは ここに 合わせる。 */
export const AISLE_X = [-3, 0, 3] as const;
/** おくの たなの 前の 面。 */
export const TANA_Z = -3.45;
/** 通路を 分ける たな。 */
const GONDOLA_X = [-1.5, 1.5] as const;
const GONDOLA_Z0 = -3.9;
const GONDOLA_Z1 = -1.5;

export const TENIN_POS: V3 = [-2.1, 0, -0.55];
export const HANKO_X = -4.3;
export const HANKO_Z = 1.3;
export const REGI_X = 2.55;
export const REGI_Z = 0.7;
export const REGI_Y = 0.84;
export const CASHIER_POS: V3 = [3.4, 0.3, 0.75];
export const FUDA_POS: V3 = [-2.4, 0, 2.9];

export const HYAKKIN_WALK: Rect[] = [
  { minX: -4.2, maxX: 4.2, minZ: -1.4, maxZ: 3.75 },
  ...AISLE_X.map((x) => ({ minX: x - 1.05, maxX: x + 1.05, minZ: -3.0, maxZ: -1.2 })),
  { minX: DOOR_X - 0.55, maxX: DOOR_X + 0.55, minZ: 3.6, maxZ: 4.5 },
  { minX: -4.5, maxX: 4.5, minZ: 4.4, maxZ: 6.6 },
];
export const HYAKKIN_BLOCKS: Rect[] = [
  // レジ（店員さんの がわには 入れない）
  { minX: 2.1, maxX: 4.5, minZ: -0.4, maxZ: 1.8 },
  { minX: TENIN_POS[0] - 0.3, maxX: TENIN_POS[0] + 0.3, minZ: -0.85, maxZ: -0.25 },
  { minX: -4.5, maxX: -3.95, minZ: 0.3, maxZ: 2.3 },
  { minX: FUDA_POS[0] - 0.4, maxX: FUDA_POS[0] + 0.4, minZ: 2.7, maxZ: 3.1 },
];

export const PINK = "#c43d6b";
/** 店員さん（名前の 無い 人。こい ピンクの 制服）。 */
const staff = (o: Partial<AvatarConfig>): AvatarConfig =>
  ({
    ...DEFAULT_AVATAR,
    outfit: "casual",
    casualStyle: "apron",
    coat: PINK,
    coat2: "#ffffff",
    suit: PINK,
    shirt: "#ffffff",
    tie: "#ffffff",
    pants: "#2c2f36",
    bag: false,
    bagStyle: "none",
    ...o,
  }) as AvatarConfig;
export const TENIN_LOOK = staff({
  figure: "f",
  hair: "#5a3a26",
  hairStyle: "clipbob",
  eyes: "sparkle",
  mouth: "open",
  height: 162,
});
export const CASHIER_LOOK = staff({
  figure: "f",
  hair: "#2b2019",
  hairStyle: "budtail",
  eyes: "softAlmond",
  glasses: true,
  glassesStyle: "round",
  height: 158,
});

const WALL = "#fbf1e4";
const SHELF = "#f6f1ea";
const STEEL = "#e6eaec";
const WOOD = "#d9b283";
/** おくの たなの うしろの 板（うすい ピンク・水色・若草）。 */
const BACKS = ["#f4b6c6", "#a9d5ec", "#b9dfae"];
/** 小物の 絵（mise-zakka）の 台紙の 色。 */
const CARD = ["#f7b3c4", "#a9d8f2", "#fbd982", "#aee0b4", "#cdbcf0", "#ffc09a"];

/** つるした 小物（横 cols 列・たて rows 列。まん中が 原点。+z を 向く）。 */
function hung(cols: number, rows: number, seed: number): THREE.BufferGeometry[] {
  return Array.from({ length: cols * rows }, (_, i) =>
    artPart("mise-zakka", {
      at: [
        ((i % cols) - (cols - 1) / 2) * 0.19,
        ((rows - 1) / 2 - Math.floor(i / cols)) * 0.205,
        0.004 + ((i * 7 + seed) % 3) * 0.006,
      ],
      size: [0.18, 0.18],
      cell: (i * 5 + seed * 7) % 32,
    }),
  );
}

/** 箱入りの 小物の 列（x 0〜len に ならび、+z を 向く。前の 面は 小物の 絵）。 */
function boxes(len: number, seed: number, h: number, depth = 0.16): THREE.BufferGeometry[] {
  const w = h * 0.92;
  const n = Math.floor(len / (w + 0.012));
  const gap = (len - n * w) / n;
  return Array.from({ length: n }, (_, i) => {
    // 同じ 物を 2つずつ ならべる
    const cell = ((i >> 1) * 5 + seed * 3) % 32;
    const x = (i + 0.5) * (w + gap);
    return [
      block(w, h, depth, CARD[(i + seed) % 6]!, { pos: [x, 0, -depth / 2], round: 0.012 }),
      artPart("mise-zakka", { at: [x, h / 2, 0.002], size: [w - 0.008, h - 0.008], cell }),
    ];
  }).flat();
}

/** 丸い かご（中に まるい 小物が 山に なる）。 */
function basket(x: number, seed: number): THREE.BufferGeometry[] {
  const c = ["#f58fa8", "#7cc3e8", "#ffd66b", "#9ad48a"];
  return [
    cyl(0.085, 0.11, ["#fffaf2", "#f7c3d2", "#cfe8f7"][seed % 3]!, { pos: [x, 0.055, -0.09] }, 12),
    cyl(0.09, 0.016, WOOD, { pos: [x, 0.112, -0.09] }, 12),
    ...[0, 1, 2, 3].map((i) =>
      paint(new THREE.IcosahedronGeometry(0.042, 1), c[(i + seed) % 4]!).translate(
        x + Math.cos(i * 1.57) * 0.04,
        0.135 + (i === 0 ? 0.03 : 0),
        -0.09 + Math.sin(i * 1.57) * 0.035,
      ),
    ),
  ];
}

/** 商品の 列（x 0〜len に ならび、+z を 向く）。箱を 2だんに 積み、はしに かごを おく。 */
function goods(len: number, seed: number, h = 0.36): THREE.BufferGeometry[] {
  const side = seed % 3 === 1 && len > 0.5 ? 0.2 : 0;
  const one = h / 2 - 0.004;
  return [
    ...boxes(len - side, seed, one),
    ...put(boxes(len - side, seed + 4, one), [0, one + 0.004, -0.012]),
    ...(side ? basket(len - 0.1, seed) : []),
  ];
}

/** スポンジ 1つ（黄色と 緑の 2だん）。 */
export function spongeGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.16, 0.055, 0.1, "#ffd95e", { pos: [0, 0, 0] }),
    block(0.16, 0.022, 0.1, "#4f9a5e", { pos: [0, 0.055, 0] }),
  ]);
}
/** ハンガー 1つ（+z を 向く。かける 所が まん中の 上）。 */
export function hangerGeometry(color = "#3f86c4"): THREE.BufferGeometry {
  return merge([
    box(0.36, 0.022, 0.022, color, { pos: [0, -0.16, 0] }),
    box(0.2, 0.022, 0.022, color, { pos: [-0.09, -0.11, 0], rot: [0, 0, 0.52] }),
    box(0.2, 0.022, 0.022, color, { pos: [0.09, -0.11, 0], rot: [0, 0, -0.52] }),
    cyl(0.009, 0.08, STEEL, { pos: [0, -0.03, 0] }),
    box(0.05, 0.014, 0.014, STEEL, { pos: [0.018, 0.012, 0] }),
  ]);
}
/** とじた 傘 1本（先が 下）。 */
export function kasaGeometry(color: string): THREE.BufferGeometry {
  const cone = new THREE.ConeGeometry(0.055, 0.62, 10);
  cone.rotateX(Math.PI);
  cone.translate(0, 0.36, 0);
  return merge([
    paint(cone, color),
    cyl(0.012, 0.2, "#6d5230", { pos: [0, 0.76, 0] }),
    box(0.07, 0.022, 0.022, "#6d5230", { pos: [0.025, 0.86, 0] }),
  ]);
}

/** おくの たな 1つ（まん中は 買う 物を ならべる 所なので 空ける）。 */
function backShelf(cx: number, seed: number): THREE.BufferGeometry[] {
  const w = 2.5;
  const out: THREE.BufferGeometry[] = [
    box(w, 2.0, 0.05, BACKS[(seed / 2) % 3]!, { pos: [cx, 1.0, -3.93], surf: null }),
    block(w, 0.14, 0.5, "#ffffff", { pos: [cx, 0, -3.7] }),
    box(0.05, 2.0, 0.5, SHELF, { pos: [cx - w / 2, 1.0, -3.7] }),
    box(0.05, 2.0, 0.5, SHELF, { pos: [cx + w / 2, 1.0, -3.7] }),
  ];
  for (const [r, y] of [0.14, 0.62, 1.1, 1.58].entries()) {
    if (r > 0) out.push(box(w, 0.03, 0.46, SHELF, { pos: [cx, y, -3.7] }));
    // いちばん 上の 段だけ 全部に、ほかの 段は 左右だけに 小物を おく
    if (r < 3) {
      out.push(...put(goods(0.65, seed + r), [cx - 1.18, y + 0.015, -3.6]));
      out.push(...put(goods(0.65, seed + r + 2), [cx + 0.53, y + 0.015, -3.6]));
    } else out.push(...put(goods(2.36, seed + r), [cx - 1.18, y + 0.015, -3.6]));
  }
  return out;
}

/** 通路を 分ける たな（両がわに 小物）。 */
function gondola(x: number, seed: number): THREE.BufferGeometry[] {
  const len = GONDOLA_Z1 - GONDOLA_Z0;
  const cz = (GONDOLA_Z0 + GONDOLA_Z1) / 2;
  const out: THREE.BufferGeometry[] = [
    box(0.05, 1.5, len, SHELF, { pos: [x, 0.75, cz] }),
    block(0.56, 0.12, len, "#e4d8c8", { pos: [x, 0, cz] }),
    box(0.6, 0.04, len, "#ffffff", { pos: [x, 1.52, cz] }),
    // はしの 板（うすい ピンク。小物を 3列に つるす）
    box(0.62, 1.56, 0.04, "#f7c3d2", { pos: [x, 0.78, GONDOLA_Z1 + 0.02] }),
    ...put(hung(3, 7, seed), [x, 0.8, GONDOLA_Z1 + 0.05]),
  ];
  for (const [r, y] of [0.12, 0.56, 1.02].entries()) {
    if (r > 0) out.push(box(0.54, 0.025, len, SHELF, { pos: [x, y, cz] }));
    out.push(
      ...put(goods(len - 0.1, seed + r), [x + 0.16, y + 0.012, GONDOLA_Z1 - 0.06], Math.PI / 2),
      ...put(
        goods(len - 0.1, seed + r + 3),
        [x - 0.16, y + 0.012, GONDOLA_Z0 + 0.06],
        -Math.PI / 2,
      ),
    );
  }
  return out;
}

/** 天井の 下の 三角の 旗（ひも 1本ぶん。x0〜x1 に わたして、まん中が 少し たれる）。 */
function flags(x0: number, x1: number, y: number, z: number): THREE.BufferGeometry[] {
  const tones = ["#f08aa6", "#6fbfe6", "#ffd257", "#8fd08a", "#b79be8", "#ff9f6b"];
  const n = Math.round((x1 - x0) / 0.34);
  const at = (k: number): [number, number] => [
    x0 + (x1 - x0) * k,
    y - 0.2 * (1 - (2 * ((k * 2) % 1) - 1) ** 2),
  ];
  return Array.from({ length: n }, (_, i) => {
    const [x, h] = at((i + 0.5) / n);
    const [ax, ay] = at(i / n);
    const [bx, by] = at((i + 1) / n);
    return [
      paint(new THREE.CylinderGeometry(0.115, 0, 0.21, 3, 1), tones[i % 6]!)
        .scale(1, 1, 0.12)
        .translate(x, h - 0.105, z),
      box(Math.hypot(bx - ax, by - ay), 0.012, 0.012, "#fffaf2", {
        pos: [(ax + bx) / 2, (ay + by) / 2, z],
        rot: [0, 0, Math.atan2(by - ay, bx - ax)],
        round: 0,
      }),
    ];
  }).flat();
}

/** 店の 前の 花の 箱（ガラスの すぐ 下。歩ける 所の 外）。x は まん中、w は はば。 */
function flowerBox(x: number, w: number): THREE.BufferGeometry[] {
  const z = FRONT_Z + 0.24;
  const n = Math.round(w / 0.25);
  return [
    box(w, 0.26, 0.26, "#fbeef0", { pos: [x, 0.13, z] }),
    box(w + 0.05, 0.05, 0.31, "#d9b283", { pos: [x, 0.27, z] }),
    ...Array.from({ length: n }, (_, i) =>
      [0, Math.PI / 2].map((turn) =>
        artPart("flower-bunch", {
          at: [x - w / 2 + (w * (i + 0.5)) / n, 0.44, z + (i % 2 ? 0.03 : -0.03)],
          size: [0.42, 0.42],
          yaw: 0.4 + (i % 3) * 0.3 + turn,
          cell: 1 + ((i >> 1) % 2),
        }),
      ),
    ).flat(),
  ];
}

export function roomGeometry(): THREE.BufferGeometry {
  const l = DOOR_X - DOOR_W / 2;
  const r = DOOR_X + DOOR_W / 2;
  const parts: THREE.BufferGeometry[] = [
    // 床（つやの ある 白い タイルの 絵は ShopFloor）
    box(ROOM_W, 0.1, ROOM_D, "#e6d6c2", { pos: [0, -0.05, 0], surf: null }),
    // 外の 歩道
    box(ROOM_W + 8, 0.1, 5, "#cfd3d6", { pos: [0, -0.06, 6.5] }),
    // かべ
    box(ROOM_W, WALL_H, 0.15, WALL, { pos: [0, WALL_H / 2, -4.075] }),
    box(0.15, WALL_H, ROOM_D, WALL, { pos: [-4.575, WALL_H / 2, 0] }),
    box(0.15, WALL_H, ROOM_D, WALL, { pos: [4.575, WALL_H / 2, 0] }),
    ...AISLE_X.flatMap((x, i) => backShelf(x, i * 2)),
    ...GONDOLA_X.flatMap((x, i) => gondola(x, i * 3 + 1)),
    // レジの 台
    block(0.7, REGI_Y - 0.04, 1.9, WOOD, { pos: [REGI_X, 0, REGI_Z] }),
    box(0.78, 0.05, 1.98, "#fffaf0", { pos: [REGI_X, REGI_Y - 0.02, REGI_Z] }),
    box(0.02, 0.1, 1.9, PINK, { pos: [REGI_X - 0.36, 0.62, REGI_Z] }),
    block(0.3, 0.14, 0.34, "#3a3f47", { pos: [REGI_X + 0.16, REGI_Y, REGI_Z - 0.62] }),
    cyl(0.014, 0.18, STEEL, { pos: [REGI_X + 0.1, REGI_Y + 0.2, REGI_Z - 0.62] }),
    // 店員さんの 足もとの 台（台の 上に 顔が 出る ように）
    // うすい さくら色の 長い 段（レジの 中の ぜんぶ）
    block(1.5, CASHIER_POS[1], 2.1, "#f9dce2", { pos: [3.74, 0, 0.7], surf: null }),
    box(0.03, 0.03, 2.1, WOOD, { pos: [2.99, CASHIER_POS[1] - 0.01, 0.7] }),
    // はんこの たなの 台
    block(0.34, 0.5, 1.8, "#fffaf2", { pos: [HANKO_X + 0.02, 0, HANKO_Z] }),
    box(0.38, 0.035, 1.86, WOOD, { pos: [HANKO_X + 0.03, 0.515, HANKO_Z] }),
    box(0.12, 1.5, 1.86, WOOD, { pos: [HANKO_X - 0.1, 1.15, HANKO_Z] }),
    ...[-1, 1].map((s) =>
      box(0.05, 1.42, 0.05, "#c99b62", { pos: [HANKO_X - 0.01, 1.22, HANKO_Z + s * 0.885] }),
    ),
    box(0.05, 0.05, 1.82, "#c99b62", { pos: [HANKO_X - 0.01, 1.92, HANKO_Z] }),
    // 入口の 札の 足
    block(0.5, 0.05, 0.3, STEEL, { pos: FUDA_POS }),
    cyl(0.025, 1.0, STEEL, { pos: [FUDA_POS[0], 0.5, FUDA_POS[2]] }),
    // 手前の かべ（ガラスの わくと 看板の 台）
    box(ROOM_W + 0.3, 0.75, 0.3, PINK, { pos: [0, 2.75, FRONT_Z + 0.1] }),
    box(l + 4.5, 0.3, 0.12, "#e4d8c8", { pos: [(l - 4.5) / 2, 0.15, FRONT_Z] }),
    box(4.5 - r, 0.3, 0.12, "#e4d8c8", { pos: [(r + 4.5) / 2, 0.15, FRONT_Z] }),
    box(DOOR_W, 0.012, 0.9, "#a58f8f", { pos: [DOOR_X, 0.005, 3.4] }),
    ...[-4.46, -3.1, -1.6, l, r, 3.0, 4.46].map((x) =>
      box(0.07, 2.4, 0.09, STEEL, { pos: [x, 1.2, FRONT_Z] }),
    ),
    // 傘を 立てる 箱（3番の 通路の おく）
    ...[-0.36, 0.36].map((dx) =>
      box(0.02, 0.3, 0.3, STEEL, { pos: [AISLE_X[2] + dx, 0.32, -3.42] }),
    ),
    box(0.74, 0.03, 0.03, STEEL, { pos: [AISLE_X[2], 0.46, -3.28] }),
    // ハンガーを かける 棒（2番の 通路の おく）
    cyl(0.014, 0.95, STEEL, { pos: [AISLE_X[1], 1.42, -3.46], rot: [0, 0, Math.PI / 2] }),
  ];
  parts.push(...flowerBox(-3.72, 1.35), ...flowerBox(-0.86, 1.2), ...flowerBox(2.75, 1.7));
  for (const z of [1.7, -0.5]) parts.push(...flags(-4.46, 4.46, 2.93, z));
  for (const s of [-1, 1])
    parts.push(box(0.02, 0.16, ROOM_D, "#f0a5bd", { pos: [s * 4.49, 2.05, 0] }));
  return mergeArt(parts);
}

/** ガラス（手前の かべ）。 */
export function glassGeometry(): THREE.BufferGeometry {
  const l = DOOR_X - DOOR_W / 2;
  const r = DOOR_X + DOOR_W / 2;
  return merge([
    box(l + 4.5, 2.1, 0.02, "#ffffff", { pos: [(l - 4.5) / 2, 1.35, FRONT_Z] }),
    box(4.5 - r, 2.1, 0.02, "#ffffff", { pos: [(r + 4.5) / 2, 1.35, FRONT_Z] }),
    // ななめの 光（重ねて 少し 白く する）
    ...[-3.75, -2.35, 2.3, 3.7].flatMap((x) =>
      [0.014, 0.018, 0.022].flatMap((dz) => put(glint(1.3, 2.06), [x, 1.35, FRONT_Z + dz])),
    ),
  ]);
}

/** はんこの たなの 名字（作り物の たな。登場人物の 名字は 入れない。content/ui.json に 空白で 区切って 書く）。 */
export const MYOJI = t("hyakkin.myoji").split(" ");

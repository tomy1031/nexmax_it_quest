import * as THREE from "three";
import { artPart, mergeArt } from "@/factory/art-parts";
import { block, box, cyl, merge, paint, ring } from "@/factory/kit";
import {
  doorMat,
  cup,
  itemGeometry,
  type Kind,
  lump,
  put,
  shopPoster,
  stockRow,
} from "@/stages/life/konbini-parts";
import type { Rect, V3 } from "@/three/layout";

/**
 * スーパーの 3D の 形（SupermarketScene が 使う）。コンビニ（konbini-parts.ts）の 道具
 * （たなの 商品を ならべる stockRow・ポスター・お弁当の 形）を 使い回し、工場の 道具（箱・円柱）で 作る。
 * 新しい polyfork の モデルは 足して いない。店の 色（赤と 白）は、どの 会社の 店とも ちがう 色に した。
 *
 * 部屋: x -6〜6・z -4.5〜4.5・高さ 3.2。入口は 手前（+z）の ガラスの かべの 右。
 *   左の かべ = 肉の ケース／おく = 牛乳・ヨーグルトの ケースと 卵の たな／右の かべ = お弁当の ケースと 野菜
 *   まん中 = 商品の たな 2つ／手前 = レジ（店員さん）・セルフレジ・サッカー台（左の かべ）・かごの 山（入口の 横）
 */

// ── 場所 ──
export const ROOM_W = 12;
export const ROOM_D = 9;
export const WALL_H = 3.2;
export const FRONT_Z = 4.5;

/** 入口の 自動ドア（手前の かべの 右）。 */
export const DOOR_X = 4.0;
export const DOOR_Z = 4.45;
export const DOOR_LEAF_W = 0.9;
export const DOOR_H = 2.2;

/** 肉の ケース（左の かべ。店の 中 = +x を 向く）。 */
const MEAT_Z0 = -3.8;
const MEAT_Z1 = 1.2;
export const MEAT_FRONT_X = -5.0;
/** 段の 上の 面（下 = 平らな 台・上の 2段）。 */
const MEAT_DECK_Y = [0.62, 1.02, 1.38];
/** 選ぶ とり肉の パック（まん中の 段）。 */
export const CHICKEN_Z = -1.0;
export const CHICKEN_POS: V3 = [-5.32, MEAT_DECK_Y[1]!, CHICKEN_Z];

/** 牛乳・ヨーグルトの ケース（おくの かべ。+z を 向く）。 */
const DAIRY_X0 = -4.6;
const DAIRY_X1 = 1.0;
export const BACK_FRONT_Z = -3.9;
const DAIRY_SHELF_Y = [0.5, 0.88, 1.26, 1.64];
export const YOGURT_X = -1.5;
export const YOGURT_POS: V3 = [YOGURT_X, DAIRY_SHELF_Y[2]!, -4.12];

/** 卵の たな（おくの 右）。 */
const EGG_X0 = 1.5;
const EGG_X1 = 4.5;
const EGG_SHELF_Y = [0.5, 0.92, 1.34];
export const EGG_X = 3.0;
export const EGG_POS: V3 = [EGG_X, EGG_SHELF_Y[1]!, -4.15];

/** お弁当の ケース（右の かべ。-x を 向く）。 */
const DELI_Z0 = -3.8;
const DELI_Z1 = -0.6;
export const DELI_FRONT_X = 5.0;
export const DELI_DECK_Y = 0.86;
export const BENTO_Z = -2.2;

/** 野菜の 台（右の かべの 手前）。 */
const VEG_Z0 = -0.2;
const VEG_Z1 = 2.0;

/** まん中の たな（z の 向きに 長い）。 */
const GONDOLA_X = [-2.7, 0.3];
const GONDOLA_Z0 = -2.4;
const GONDOLA_Z1 = 0.4;
const GONDOLA_H = 1.5;

/** 店員さんの レジ（台は z の 向きに 長い。客は -x の 側）。 */
export const COUNTER_X = -0.5;
const COUNTER_Z0 = 1.9;
const COUNTER_Z1 = 3.3;
export const COUNTER_Y = 0.85;
/** 店員は 台の 中の 高い 床に 立つ（0 だと、台と かごに かくれて 顔が 見えない）。 */
export const CASHIER_POS: V3 = [0.15, 0.2, 2.6];
/** 客の 画面（金額が 出る）。 */
export const REGI_SCREEN: V3 = [COUNTER_X - 0.22, COUNTER_Y + 0.42, 3.12];
/** セルフレジ 2台（手前の 窓の 前。-z を 向く）。 */
export const SELF_X = [-2.9, -3.9];
export const SELF_Z = 3.85;
/** サッカー台（左の かべの 手前。+x を 向く）。 */
export const SACKER_X = -5.62;
export const SACKER_Z0 = 1.7;
export const SACKER_Z1 = 4.2;
export const SACKER_Y = 0.85;
/** かごの 山（入口を 入った 左。入口に 立つと 見える 所）。 */
export const BASKET_STACK: V3 = [2.75, 0, 2.0];

export const SUPER_WALK: Rect[] = [{ minX: -5.75, maxX: 5.75, minZ: -3.75, maxZ: 4.25 }];
export const SUPER_BLOCKS: Rect[] = [
  // 肉の ケース
  { minX: -6, maxX: MEAT_FRONT_X + 0.05, minZ: MEAT_Z0 - 0.1, maxZ: MEAT_Z1 + 0.1 },
  // おくの ケースと 卵の たな
  { minX: -6, maxX: EGG_X1, minZ: -4.6, maxZ: BACK_FRONT_Z + 0.05 },
  // お弁当の ケース
  { minX: DELI_FRONT_X - 0.05, maxX: 6, minZ: -4.6, maxZ: DELI_Z1 + 0.1 },
  // 野菜の 台
  { minX: 4.55, maxX: 6, minZ: VEG_Z0 - 0.1, maxZ: VEG_Z1 + 0.1 },
  // まん中の たな（手前の はしの たなも 入れる）
  ...GONDOLA_X.map((x) => ({ minX: x - 0.45, maxX: x + 0.45, minZ: GONDOLA_Z0, maxZ: 0.75 })),
  // レジの 台と 店員さんの 場所
  { minX: COUNTER_X - 0.35, maxX: 0.6, minZ: COUNTER_Z0 - 0.05, maxZ: COUNTER_Z1 + 0.05 },
  // セルフレジ
  { minX: -4.3, maxX: -2.5, minZ: 3.5, maxZ: 4.5 },
  // サッカー台
  { minX: -6, maxX: -5.25, minZ: SACKER_Z0 - 0.1, maxZ: 4.5 },
  // かごの 山と カート
  { minX: 2.45, maxX: 3.05, minZ: 1.75, maxZ: 2.25 },
  { minX: 1.2, maxX: 1.95, minZ: 3.5, maxZ: 4.5 },
];

// ── 色 ──
const WHITE = "#fbfcfd";
/** かべ（あたたかい クリーム）。 */
const WALL = "#fcf8ef";
const PANEL = "#f1f4f7";
const STEEL = "#e2e6e9";
const DARK = "#3b4350";
const BRAND = "#d9534f";
const BRAND_SUB = "#ffffff";
const FLOOR = "#e6d9c6";
const MEAT = ["#f2a0a0", "#e98a8a", "#d2504a", "#f4b6a6", "#c9463f"];
const FISH = ["#f58c6e", "#cfd8e3", "#9fb3c8"];

// ── 商品の 形 ──
/** 少ない 面の 丸い 形（たなに たくさん ならべる 物。面を へらして、絵を かく 量を 小さく する）。 */
function bead(rx: number, ry: number, rz: number, color: string, pos: V3): THREE.BufferGeometry {
  const g = paint(new THREE.DodecahedronGeometry(1, 0), color);
  g.scale(rx, ry, rz);
  g.translate(...pos);
  return g;
}

/** 肉の パック（白い トレーに 肉。下の 面が y=0）。 */
function meatPack(color: string, w = 0.2, d = 0.14): THREE.BufferGeometry[] {
  return [
    block(w, 0.025, d, "#ffffff"),
    bead(w * 0.36, 0.022, d * 0.36, color, [-w * 0.08, 0.03, 0]),
    bead(w * 0.26, 0.02, d * 0.3, color, [w * 0.18, 0.028, d * 0.05]),
    // ラップの ふちと ねだんの シール
    box(w * 0.98, 0.006, 0.004, "#e8eef3", { pos: [0, 0.045, d * 0.49] }),
    box(w * 0.3, 0.004, d * 0.28, "#fff3b8", { pos: [w * 0.22, 0.052, -d * 0.2] }),
  ];
}

/** とり肉の パック（選ぶ 物。少し 大きい）。 */
export function chickenGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.24, 0.03, 0.17, "#ffffff"),
    lump(0.05, "#f6c2b4", [-0.05, 0.045, 0]),
    lump(0.045, "#f3b4a4", [0.045, 0.042, 0.02]),
    lump(0.04, "#f6c2b4", [0.0, 0.05, -0.04]),
    box(0.07, 0.004, 0.045, "#fff3b8", { pos: [0.07, 0.075, -0.05] }),
  ]);
}

/** カップの ヨーグルト 1こ（白い カップと ふた）。下の 面が y=0。 */
function yogurtCup(x: number, z: number, lid: string): THREE.BufferGeometry[] {
  return [
    cup(0.045, 0.036, 0.075, "#fdfdfd", [x, 0, z], 10),
    cyl(0.047, 0.006, lid, { pos: [x, 0.078, z] }, 10),
    box(0.05, 0.03, 0.004, lid, { pos: [x, 0.04, z + 0.041] }),
  ];
}

/** 選ぶ ヨーグルト（ならんだ 6こ。2列）。 */
export function yogurtShelfGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let r = 0; r < 2; r += 1)
    for (let i = 0; i < 6; i += 1) parts.push(...yogurtCup(-0.3 + i * 0.12, -r * 0.12, "#3f8fd8"));
  return merge(parts);
}

/** かごの 中の ヨーグルト 2こ。 */
export function yogurtPairGeometry(): THREE.BufferGeometry {
  return merge([...yogurtCup(-0.05, 0, "#3f8fd8"), ...yogurtCup(0.05, 0, "#3f8fd8")]);
}

/** 卵の パック（10こ。すける トレーは 白っぽく）。下の 面が y=0。 */
function eggPack(x: number, z: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [
    block(0.27, 0.035, 0.11, "#eef3f2", { pos: [x, 0, z] }),
    box(0.1, 0.004, 0.06, "#ffd23f", { pos: [x + 0.06, 0.071, z] }),
  ];
  for (let i = 0; i < 5; i += 1)
    for (let j = 0; j < 2; j += 1)
      parts.push(
        bead(0.022, 0.028, 0.022, "#f3e1c6", [x - 0.104 + i * 0.052, 0.045, z - 0.026 + j * 0.052]),
      );
  return parts;
}

/** 選ぶ 卵（パック 4つ）。 */
export function eggShelfGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 2; i += 1)
    for (let r = 0; r < 2; r += 1) parts.push(...eggPack(-0.15 + i * 0.3, -r * 0.13));
  return merge(parts);
}

export function eggOneGeometry(): THREE.BufferGeometry {
  return merge(eggPack(0, 0));
}

/** お弁当（コンビニの お弁当と 同じ 形）。下の 面が y=0。 */
export function bentoGeometry(): THREE.BufferGeometry {
  return itemGeometry("bento");
}

/** 買い物かご（赤い プラスチック。上が 開いて いる）。下の 面が y=0、持ち手は x の 向き。 */
export function basketGeometry(color = BRAND): THREE.BufferGeometry {
  const w = 0.42;
  const d = 0.3;
  const h = 0.22;
  const t = 0.012;
  return merge([
    box(w - 0.04, t, d - 0.04, color, { pos: [0, t / 2, 0] }),
    box(w, h, t, color, { pos: [0, h / 2, d / 2] }),
    box(w, h, t, color, { pos: [0, h / 2, -d / 2] }),
    box(t, h, d, color, { pos: [w / 2, h / 2, 0] }),
    box(t, h, d, color, { pos: [-w / 2, h / 2, 0] }),
    // ふちの 白い 線と 持ち手
    box(w + 0.01, 0.02, t + 0.004, "#ffffff", { pos: [0, h - 0.01, d / 2] }),
    box(w + 0.01, 0.02, t + 0.004, "#ffffff", { pos: [0, h - 0.01, -d / 2] }),
    ring(0.14, 0.01, DARK, { pos: [0, h, 0], rot: [0, Math.PI / 2, 0] }, 12),
  ]);
}

/** 持って きた 袋（布の エコバッグ。みどり）。下の 面が y=0。 */
export function myBagGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.34, 0.3, 0.14, "#5f9d6b"),
    box(0.345, 0.05, 0.145, "#f4efe4", { pos: [0, 0.2, 0] }),
    ring(0.08, 0.012, "#5f9d6b", { pos: [-0.07, 0.31, 0] }, 10),
    ring(0.08, 0.012, "#5f9d6b", { pos: [0.07, 0.31, 0] }, 10),
    // 上から 見える 卵の パックの はし
    block(0.2, 0.03, 0.09, "#eef3f2", { pos: [0.03, 0.3, 0] }),
  ]);
}

// ── 肉の ケース ──
function meatCase(): THREE.BufferGeometry[] {
  const len = MEAT_Z1 - MEAT_Z0;
  const zc = (MEAT_Z0 + MEAT_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(1.0, MEAT_DECK_Y[0]! - 0.02, len, WHITE, { pos: [-5.5, 0, zc] }),
    box(0.012, 0.14, len, BRAND, { pos: [MEAT_FRONT_X + 0.004, 0.42, zc] }),
    box(0.05, 2.1, len, "#e9f2f8", { pos: [-5.975, 1.05, zc] }),
    box(1.0, 0.24, len, WHITE, { pos: [-5.5, 2.12, zc] }),
    box(0.012, 0.18, len, BRAND, { pos: [MEAT_FRONT_X + 0.004, 2.12, zc] }),
    box(1.0, 2.2, 0.05, WHITE, { pos: [-5.5, 1.1, MEAT_Z0] }),
    box(1.0, 2.2, 0.05, WHITE, { pos: [-5.5, 1.1, MEAT_Z1] }),
    // 下の 平らな 台
    box(0.95, 0.02, len - 0.05, "#e6eef3", { pos: [-5.5, MEAT_DECK_Y[0]! - 0.01, zc] }),
  ];
  // 上の 2段（前に 少し 出る）と 前の 白い レール
  for (const y of MEAT_DECK_Y.slice(1)) {
    parts.push(
      box(0.6, 0.025, len - 0.05, "#f4f8fb", { pos: [-5.62, y - 0.0125, zc] }),
      box(0.014, 0.06, len - 0.05, "#ffffff", { pos: [-5.315, y - 0.02, zc] }),
    );
  }
  // パック（下の 台は 3列、上の 段は 2列）。選ぶ とり肉の 所は あける
  let n = 0;
  MEAT_DECK_Y.forEach((y, lv) => {
    const cols = lv === 0 ? [-5.75, -5.52, -5.29] : [-5.8, -5.58];
    for (let z = MEAT_Z0 + 0.15; z < MEAT_Z1 - 0.1; z += 0.22) {
      if (lv === 1 && Math.abs(z - CHICKEN_Z) < 0.42) continue;
      for (const x of cols) {
        n += 1;
        const fish = lv === 0 && z < -2.2;
        const color = fish ? FISH[n % FISH.length]! : MEAT[n % MEAT.length]!;
        parts.push(...put(meatPack(color), [x, y, z], Math.PI / 2));
      }
    }
  });
  return parts;
}

// ── 牛乳・ヨーグルトの ケースと 卵の たな（おく） ──
function backCases(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const dairy = (x0: number, x1: number, shelves: number[], color: string, top: number) => {
    const w = x1 - x0;
    const xc = (x0 + x1) / 2;
    parts.push(
      block(w, shelves[0]! - 0.02, 0.6, WHITE, { pos: [xc, 0, -4.2] }),
      box(w, 0.12, 0.012, color, { pos: [xc, 0.3, BACK_FRONT_Z + 0.004] }),
      box(w, top, 0.05, "#e9f2f8", { pos: [xc, top / 2, -4.48] }),
      box(w, 0.24, 0.6, WHITE, { pos: [xc, top + 0.1, -4.2] }),
      box(w, 0.18, 0.012, color, { pos: [xc, top + 0.1, BACK_FRONT_Z + 0.004] }),
      box(w, 0.03, 0.014, BRAND_SUB, { pos: [xc, top - 0.02, BACK_FRONT_Z + 0.006] }),
    );
    for (const x of [x0, x1])
      parts.push(box(0.05, top + 0.22, 0.6, WHITE, { pos: [x, (top + 0.22) / 2, -4.2] }));
  };
  dairy(DAIRY_X0, DAIRY_X1, DAIRY_SHELF_Y, "#3f8fd8", 2.0);
  dairy(EGG_X0, EGG_X1, EGG_SHELF_Y, "#e8a13a", 1.72);

  // 牛乳・ヨーグルト。選ぶ ヨーグルトの 所（x -1.95〜-1.05 の 3段目）は あける
  DAIRY_SHELF_Y.forEach((y, lv) => {
    parts.push(
      box(DAIRY_X1 - DAIRY_X0, 0.022, 0.5, "#e6eef3", {
        pos: [(DAIRY_X0 + DAIRY_X1) / 2, y - 0.011, -4.2],
      }),
      box(DAIRY_X1 - DAIRY_X0, 0.045, 0.012, "#ffffff", {
        pos: [(DAIRY_X0 + DAIRY_X1) / 2, y - 0.02, BACK_FRONT_Z + 0.03],
      }),
    );
    const kind: Kind = lv === 0 ? "carton" : lv === 1 ? "bottle" : lv === 2 ? "yogurt" : "carton";
    const runs: [number, number][] =
      lv === 2
        ? [
            [DAIRY_X0 + 0.05, YOGURT_X - 0.45],
            [YOGURT_X + 0.45, DAIRY_X1 - 0.05],
          ]
        : [[DAIRY_X0 + 0.05, DAIRY_X1 - 0.05]];
    runs.forEach(([a, b], k) => {
      for (const zf of [BACK_FRONT_Z - 0.06])
        parts.push(
          ...put(
            stockRow(b - a, kind, 1200 + lv * 13 + k * 5 + Math.round(zf * 10), 0.22, 0.18),
            [a, y, zf],
            0,
          ),
        );
    });
  });
  // 卵の たなの 板
  for (const y of EGG_SHELF_Y)
    parts.push(
      box(EGG_X1 - EGG_X0, 0.022, 0.5, "#f4efe4", {
        pos: [(EGG_X0 + EGG_X1) / 2, y - 0.011, -4.2],
      }),
      box(EGG_X1 - EGG_X0, 0.045, 0.012, "#ffffff", {
        pos: [(EGG_X0 + EGG_X1) / 2, y - 0.02, BACK_FRONT_Z + 0.03],
      }),
    );
  return parts;
}

/** 卵。下 2だんは とじた 紙の パック（前に 卵の 絵）、いちばん 上は あいた パック。選ぶ 卵の 所（x 2.55〜3.45）は あける。 */
function eggsOnShelves(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  EGG_SHELF_Y.forEach((y, lv) => {
    let n = lv;
    for (let x = EGG_X0 + 0.22; x < EGG_X1 - 0.12; x += 0.366) {
      if (lv === 1 && Math.abs(x - EGG_X) < 0.5) continue;
      n += 1;
      for (let k = 0; k < 2; k += 1) {
        const c = ["#8fc7e8", "#f6c15a", "#f4a3b4"][n % 3]!;
        parts.push(
          block(0.34, 0.085, 0.3, "#e9dcc6", { pos: [x, y + k * 0.09, -4.1], surf: null }),
          box(0.12, 0.0865, 0.302, c, { pos: [x + 0.09, y + 0.043 + k * 0.09, -4.1], round: 0 }),
          artPart("mise-posters", {
            at: [x - 0.06, y + 0.043 + k * 0.09, -3.948],
            size: [0.16, 0.066],
            cell: 6,
            crop: [0.18, 0.56, 0.82, 0.96],
          }),
        );
      }
      const top = eggPack(0, 0);
      for (const g of top) g.scale(1.22, 1.22, 1.5);
      parts.push(...put(top, [x, y + 0.18, -4.06]));
    }
  });
  return parts;
}

// ── お弁当の ケース（右の かべ） ──
function deliCase(): THREE.BufferGeometry[] {
  const len = DELI_Z1 - DELI_Z0;
  const zc = (DELI_Z0 + DELI_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(1.0, DELI_DECK_Y - 0.02, len, WHITE, { pos: [5.5, 0, zc] }),
    box(0.012, 0.14, len, "#e8a13a", { pos: [DELI_FRONT_X - 0.004, 0.42, zc] }),
    box(0.95, 0.02, len - 0.05, "#e6eef3", { pos: [5.5, DELI_DECK_Y - 0.01, zc] }),
    // おくの 高い 段と 上の 屋根
    box(0.05, 2.0, len, "#fdf3e1", { pos: [5.975, 1.0, zc] }),
    box(0.4, 0.025, len - 0.05, "#f4f8fb", { pos: [5.78, 1.3, zc] }),
    box(1.0, 0.24, len, WHITE, { pos: [5.5, 2.08, zc] }),
    box(0.012, 0.18, len, "#e8a13a", { pos: [DELI_FRONT_X - 0.004, 2.08, zc] }),
    box(1.0, 2.2, 0.05, WHITE, { pos: [5.5, 1.1, DELI_Z0] }),
    // 手前の 横の 板（入口から よく 見える）は 木の 格子
    box(1.0, 2.2, 0.05, "#d9ae78", { pos: [5.5, 1.1, DELI_Z1], surf: "wood" }),
    ...Array.from({ length: 11 }, (_, i) =>
      box(0.045, 1.98, 0.026, "#eccb98", {
        pos: [5.09 + i * 0.082, 1.1, DELI_Z1 + 0.034],
        round: 0,
      }),
    ),
    ...[0.09, 2.13].map((y) =>
      box(1.0, 0.09, 0.034, "#c08a52", { pos: [5.5, y, DELI_Z1 + 0.036] }),
    ),
  ];
  // 下の 台: お弁当（選ぶ 所は あける）／上の 段: おそうざいの パック
  const bento = itemGeometry("bento");
  for (let z = DELI_Z0 + 0.2; z < DELI_Z1 - 0.1; z += 0.27) {
    if (Math.abs(z - BENTO_Z) < 0.42) continue;
    for (const x of [5.25, 5.55]) {
      const g = bento.clone();
      g.rotateY(-Math.PI / 2);
      g.translate(x, DELI_DECK_Y, z);
      parts.push(g);
    }
  }
  bento.dispose();
  for (let z = DELI_Z0 + 0.15; z < DELI_Z1 - 0.1; z += 0.2)
    parts.push(
      ...put(
        [
          block(0.16, 0.05, 0.13, "#2a2d33"),
          lump(0.04, z % 0.4 > 0.2 ? "#b9772f" : "#3f9b4b", [0, 0.06, 0]),
        ],
        [5.78, 1.3, z],
      ),
    );
  return parts;
}

// ── 野菜の 台（右の かべの 手前） ──
/** なめらかな 丸い 野菜。 */
function round(rx: number, ry: number, rz: number, color: string, pos: V3): THREE.BufferGeometry {
  return paint(new THREE.SphereGeometry(1, 9, 6), color)
    .scale(rx, ry, rz)
    .translate(...pos);
}
/** 野菜 1こ（下の 面が y=0）。i は ならびの 番号（向きと 色を 少しずつ 変える）。 */
const VEG: ((i: number) => THREE.BufferGeometry[])[] = [
  // キャベツ（明るい 黄緑の 玉に、外の 葉が 2まい）
  (i) => [
    round(0.095, 0.088, 0.095, i % 2 ? "#b4dc78" : "#a9d86e", [0, 0.09, 0]),
    round(0.072, 0.094, 0.1, "#8cc75a", [-0.036, 0.078, 0.008]),
    round(0.07, 0.09, 0.098, "#9bd067", [0.04, 0.076, -0.008]),
    round(0.03, 0.016, 0.03, "#dff0b4", [0.006, 0.176, 0.01]),
  ],
  // トマト（へた つき）
  (i) => [
    round(0.08, 0.07, 0.08, i % 3 ? "#ee5140" : "#f2654a", [0, 0.07, 0]),
    ...[0.3, 1.87].map((a) =>
      box(0.075, 0.006, 0.018, "#5aa44c", { pos: [0, 0.14, 0], rot: [0, a, 0] }),
    ),
    cyl(0.006, 0.022, "#4c8f42", { pos: [0, 0.15, 0] }, 5),
  ],
  // にんじん（先が 細い。葉が つく。手前へ 向ける）
  (i) => {
    const body = paint(new THREE.CylinderGeometry(0.036, 0.007, 0.21, 9), "#ff9142");
    return [
      body.rotateZ(-Math.PI / 2 - 0.05),
      box(0.004, 0.066, 0.01, "#ec7a2c", { pos: [0.02, 0, 0.0], round: 0 }),
      ...[-0.5, 0, 0.5].map((a) =>
        round(0.05, 0.012, 0.017, a ? "#6cb85a" : "#58a64c", [0.145, 0.006, a * 0.045]),
      ),
    ].map((g) => g.rotateY(Math.PI + (i % 3) * 0.12 - 0.12).translate(0, 0.038, 0));
  },
  // 玉ねぎ（上が とがる）
  (i) => [
    round(0.076, 0.068, 0.076, i % 2 ? "#f0c27a" : "#eab766", [0, 0.066, 0]),
    paint(new THREE.CylinderGeometry(0.005, 0.034, 0.05, 7), "#dba557").translate(0, 0.142, 0),
  ],
  // ねぎ（白い くきと 緑の 葉）
  () => [
    cyl(0.021, 0.42, "#fbfaf0", { pos: [0.02, 0.022, 0], rot: [0, 0, Math.PI / 2] }, 7),
    cyl(0.023, 0.12, "#bfe08c", { pos: [0.24, 0.023, 0], rot: [0, 0, Math.PI / 2] }, 7),
    ...[-0.12, 0.12].map((a) =>
      box(0.24, 0.012, 0.03, "#5fae54", { pos: [0.4, 0.032, a * 0.12], rot: [0, a, 0.08] }),
    ),
  ],
];

function vegTables(): THREE.BufferGeometry[] {
  const len = VEG_Z1 - VEG_Z0;
  const zc = (VEG_Z0 + VEG_Z1) / 2;
  const wood = "#d9b27c";
  const parts: THREE.BufferGeometry[] = [
    block(1.2, 0.7, len, wood, { pos: [5.35, 0, zc] }),
    box(1.22, 0.04, len + 0.02, "#c99b62", { pos: [5.35, 0.72, zc] }),
    // かべの 板（木の わくの 中に 野菜の 絵）
    box(0.03, 0.9, len, "#c99b62", { pos: [5.978, 1.3, zc] }),
    ...put(shopPoster(1.56, 0.78, 5), [5.95, 1.3, zc], -Math.PI / 2),
  ];
  // 日よけの 下の 電球（かさ・コード。布と 前の たれに ささらない 所。光は shop-light-plans.ts）
  const LAMP_X = 5.46;
  for (const z of [0.35, 1.45])
    parts.push(
      cyl(0.006, 0.15, "#6d5a50", { pos: [LAMP_X, 1.81, z] }, 6),
      paint(new THREE.CylinderGeometry(0.03, 0.12, 0.09, 12, 1, true), "#3f8a5a").translate(
        LAMP_X,
        1.7,
        z,
      ),
      paint(new THREE.CylinderGeometry(0.115, 0.028, 0.086, 12, 1, true), "#fff3cf").translate(
        LAMP_X,
        1.7,
        z,
      ),
      paint(new THREE.SphereGeometry(0.05, 10, 7), "#fff3b8").translate(LAMP_X, 1.655, z),
    );
  VEG.forEach((make, k) => {
    const cell = len / VEG.length;
    const z0 = VEG_Z0 + cell * (k + 0.5);
    // 木の 箱（ふちが 上がって いる）
    parts.push(
      box(1.0, 0.03, cell - 0.03, "#eccb98", { pos: [5.3, 0.755, z0] }),
      box(1.02, 0.075, 0.02, wood, { pos: [5.3, 0.775, z0 - cell / 2 + 0.015] }),
      box(0.02, 0.075, cell - 0.03, wood, { pos: [4.8, 0.775, z0] }),
    );
    const negi = k === 4;
    const cols = negi ? 2 : 5;
    for (let i = 0; i < cols; i += 1)
      for (let j = 0; j < (negi ? 5 : 2); j += 1)
        parts.push(
          ...put(make(i + j), [
            negi ? 4.98 + i * 0.05 : 4.92 + i * 0.19,
            0.77 + (negi ? i * 0.04 : 0),
            z0 + (negi ? (j - 2) * 0.06 + i * 0.03 : (j - 0.5) * 0.19),
          ]),
        );
  });
  return parts;
}

// ── まん中の たな ──
const SIDE_KINDS: Kind[][] = [
  ["bag", "box", "box", "cup"],
  ["box", "bag", "cup", "box"],
  ["care", "box", "bag", "small"],
  ["care", "cup", "bottle", "box"],
];
function gondola(cx: number, index: number): THREE.BufferGeometry[] {
  const len = GONDOLA_Z1 - GONDOLA_Z0;
  const zc = (GONDOLA_Z0 + GONDOLA_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(0.9, 0.1, len, STEEL, { pos: [cx, 0, zc] }),
    box(0.04, GONDOLA_H - 0.1, len, PANEL, { pos: [cx, GONDOLA_H / 2, zc] }),
    box(0.9, 0.03, len, WHITE, { pos: [cx, GONDOLA_H - 0.004, zc] }),
    box(0.84, 0.014, len - 0.06, "#ecca97", { pos: [cx, GONDOLA_H + 0.012, zc], surf: "wood" }),
  ];
  for (const s of [1, -1]) {
    const kinds = SIDE_KINDS[(index * 2 + (s === 1 ? 0 : 1)) % SIDE_KINDS.length]!;
    [0.1, 0.45, 0.8, 1.15].forEach((y, lv) => {
      parts.push(
        box(0.43, 0.025, len, WHITE, { pos: [cx + s * 0.235, y, zc] }),
        box(0.012, 0.045, len, "#ffffff", { pos: [cx + s * 0.452, y - 0.01, zc] }),
      );
      for (let z = GONDOLA_Z0 + 0.2; z < GONDOLA_Z1; z += 0.42)
        parts.push(box(0.008, 0.035, 0.09, "#ffd23f", { pos: [cx + s * 0.46, y - 0.01, z] }));
      const row = stockRow(len - 0.04, kinds[lv]!, 1500 + index * 40 + lv * 7 + (s + 1), 0.28);
      parts.push(
        ...put(
          row,
          [cx + s * 0.44, y + 0.013, s === 1 ? GONDOLA_Z1 - 0.02 : GONDOLA_Z0 + 0.02],
          (s * Math.PI) / 2,
        ),
      );
    });
  }
  // 手前の はしの たな（特売の 山。字の 無い 色の 板）
  const ez = GONDOLA_Z1;
  parts.push(
    box(0.9, GONDOLA_H, 0.03, PANEL, { pos: [cx, GONDOLA_H / 2, ez + 0.015] }),
    block(0.9, 0.1, 0.32, STEEL, { pos: [cx, 0, ez + 0.16] }),
    ...put(shopPoster(0.86, 0.42, index === 0 ? 1 : 4, index === 0 ? 5 : 2), [
      cx,
      GONDOLA_H + 0.24,
      ez + 0.04,
    ]),
  );
  [0.1, 0.55, 1.0].forEach((y, lv) => {
    parts.push(box(0.9, 0.025, 0.3, WHITE, { pos: [cx, y, ez + 0.17] }));
    parts.push(
      ...put(
        stockRow(0.86, lv === 1 ? "can" : "bag", 1700 + index * 9 + lv, 0.34, 0.24),
        [cx - 0.43, y + 0.013, ez + 0.31],
        0,
      ),
    );
  });
  return parts;
}

// ── レジ・セルフレジ・サッカー台・かご ──
function checkout(): THREE.BufferGeometry[] {
  const len = COUNTER_Z1 - COUNTER_Z0;
  const zc = (COUNTER_Z0 + COUNTER_Z1) / 2;
  const x = COUNTER_X;
  const y = COUNTER_Y;
  return [
    block(0.6, y - 0.03, len, WHITE, { pos: [x, 0, zc] }),
    box(0.66, 0.03, len + 0.04, "#dfe5ea", { pos: [x, y - 0.015, zc] }),
    box(0.012, 0.14, len, BRAND, { pos: [x - 0.304, 0.62, zc] }),
    block(0.62, 0.08, len, STEEL, { pos: [x, 0, zc] }),
    // 店員の 足もとの 段（床と 同じ 色）
    block(0.8, CASHIER_POS[1], len, "#f3eadd", { pos: [x + 0.7, 0, zc], surf: "stone" }),
    // レジの 機械（店員さんの 側）・バーコードを 読む 台・お金の 皿
    box(0.34, 0.12, 0.4, "#e9edf1", { pos: [x + 0.12, y + 0.06, 2.95] }),
    box(0.02, 0.24, 0.34, "#2a2d33", { pos: [x + 0.2, y + 0.26, 2.95], rot: [0, 0, 0.25] }),
    box(0.3, 0.02, 0.3, DARK, { pos: [x, y + 0.01, 2.5] }),
    box(0.17, 0.014, 0.22, "#3f8fd8", { pos: [x - 0.18, y + 0.007, 2.72] }),
    // 客の 画面の 柱
    cyl(0.014, 0.36, STEEL, { pos: [REGI_SCREEN[0] + 0.03, y + 0.18, REGI_SCREEN[2]] }),
    box(0.03, 0.25, 0.42, "#2a2d33", {
      pos: [REGI_SCREEN[0] + 0.02, REGI_SCREEN[1], REGI_SCREEN[2]],
    }),
  ];
}

function selfRegis(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (const x of SELF_X) {
    const z = SELF_Z;
    parts.push(
      block(0.62, 0.86, 0.5, "#e9edf1", { pos: [x, 0, z] }),
      box(0.64, 0.03, 0.52, "#dfe5ea", { pos: [x, 0.875, z] }),
      // 画面（-z を 向いて、少し 上を 向く）
      box(0.36, 0.26, 0.03, "#2a2d33", { pos: [x, 1.18, z - 0.05], rot: [-0.35, 0, 0] }),
      cyl(0.02, 0.2, STEEL, { pos: [x, 0.98, z + 0.02] }),
      // バーコードを 読む 所（赤い 光）・カードの 機械
      box(0.22, 0.012, 0.2, "#2a2d33", { pos: [x - 0.12, 0.895, z - 0.08] }),
      box(0.16, 0.006, 0.08, "#e8453c", { pos: [x - 0.12, 0.902, z - 0.08] }),
      box(0.09, 0.12, 0.06, DARK, { pos: [x + 0.2, 0.95, z - 0.15] }),
      box(0.62, 0.012, 0.012, BRAND, { pos: [x, 0.6, z - 0.256] }),
    );
  }
  return parts;
}

function sackerTable(): THREE.BufferGeometry[] {
  const len = SACKER_Z1 - SACKER_Z0;
  const zc = (SACKER_Z0 + SACKER_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(0.7, SACKER_Y - 0.03, len, PANEL, { pos: [SACKER_X, 0, zc] }),
    box(0.76, 0.03, len + 0.04, "#d8c3a5", { pos: [SACKER_X + 0.02, SACKER_Y - 0.015, zc] }),
    box(0.012, 0.1, len, BRAND, { pos: [SACKER_X + 0.354, 0.7, zc] }),
    // うすい ふくろの まき（ロール）・セロハンテープ・ダンボールの 箱
    box(0.04, 0.5, 0.04, STEEL, { pos: [SACKER_X - 0.2, SACKER_Y + 0.25, zc - 0.6] }),
    cyl(0.06, 0.22, "#f4f8fb", {
      pos: [SACKER_X - 0.12, SACKER_Y + 0.4, zc - 0.6],
      rot: [Math.PI / 2, 0, 0],
    }),
    cyl(0.04, 0.03, "#c9a36a", { pos: [SACKER_X - 0.15, SACKER_Y + 0.015, zc + 0.5] }, 10),
    block(0.3, 0.2, 0.36, "#c9a36a", { pos: [SACKER_X - 0.1, 0.08, zc + 0.9] }),
  ];
  return parts;
}

/** サッカー台だけ（日本の なぜ？の 写真。src/app/why-shots.tsx）。場面では roomGeometry に 入って いる。 */
export function sackerGeometry(): THREE.BufferGeometry {
  return merge(sackerTable());
}

function basketStack(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const [x, , z] = BASKET_STACK;
  for (let i = 0; i < 8; i += 1) {
    const y = 0.02 + i * 0.05;
    parts.push(box(0.42, 0.05, 0.3, i % 2 ? "#e0605a" : BRAND, { pos: [x, y + 0.025, z] }));
  }
  parts.push(
    box(0.36, 0.012, 0.24, "#a8322e", { pos: [x, 0.43, z] }),
    ring(0.13, 0.01, DARK, { pos: [x, 0.44, z - 0.07] }, 10),
    ring(0.13, 0.01, DARK, { pos: [x, 0.44, z + 0.07] }, 10),
    // カート 2台（かごを のせる 台）
    ...[0, 1].flatMap((k) => {
      const cx = 1.55 + k * 0.08;
      const cz = 3.9 - k * 0.05;
      return [
        box(0.44, 0.012, 0.62, STEEL, { pos: [cx, 0.55, cz] }),
        box(0.02, 0.52, 0.02, STEEL, { pos: [cx - 0.2, 0.28, cz - 0.28] }),
        box(0.02, 0.52, 0.02, STEEL, { pos: [cx + 0.2, 0.28, cz - 0.28] }),
        box(0.02, 0.52, 0.02, STEEL, { pos: [cx - 0.2, 0.28, cz + 0.28] }),
        box(0.02, 0.52, 0.02, STEEL, { pos: [cx + 0.2, 0.28, cz + 0.28] }),
        box(0.46, 0.02, 0.02, DARK, { pos: [cx, 1.0, cz + 0.32] }),
        box(0.02, 0.45, 0.02, STEEL, { pos: [cx - 0.2, 0.78, cz + 0.31] }),
        box(0.02, 0.45, 0.02, STEEL, { pos: [cx + 0.2, 0.78, cz + 0.31] }),
      ];
    }),
  );
  return parts;
}

// ── 入口・窓 ──
function front(): THREE.BufferGeometry[] {
  const z = FRONT_Z - 0.05;
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.6, 0.2, WHITE, { pos: [0, 2.9, FRONT_Z + 0.1] }),
    box(ROOM_W, 0.08, 0.09, STEEL, { pos: [0, 2.6, z] }),
    box(ROOM_W - 2, 0.3, 0.06, PANEL, { pos: [-1, 0.15, z] }),
    box(1.86, 0.12, 0.12, "#aab3bd", { pos: [DOOR_X, DOOR_H + 0.07, z - 0.02] }),
    box(0.16, 0.05, 0.08, "#2a2d33", { pos: [DOOR_X, DOOR_H + 0.03, z - 0.1] }),
    // 足ふきマット
    ...doorMat(DOOR_X, 3.85, 1.7, 0.9, "#a8615a"),
  ];
  for (const x of [-5.97, -4.0, -2.0, 0, 2.0, DOOR_X - 0.9, DOOR_X + 0.9, 5.97])
    parts.push(box(0.07, 2.6, 0.08, STEEL, { pos: [x, 1.3, z] }));
  // 窓の ポスター（店の 中を 向く。字の 無い 色の 板）
  for (const [x, cell] of [
    [-1.0, 7],
    [1.0, 5],
    [5.35, 6],
  ] as const)
    parts.push(...put(shopPoster(0.9, 0.45, cell), [x, 2.25, z - 0.05], Math.PI));
  return parts;
}

/** 店の 形（床・かべ・天井・ケース・たな・レジ・入口。1つに まとめる）。 */
export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.1, ROOM_D, FLOOR, { pos: [0, -0.05, 0], surf: "stone" }),
    box(ROOM_W, 0.1, ROOM_D, "#fffaf0", { pos: [0, WALL_H + 0.05, 0], surf: null }),
    box(ROOM_W, WALL_H, 0.2, WALL, { pos: [0, WALL_H / 2, -4.6] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [-6.1, WALL_H / 2, 0] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [6.1, WALL_H / 2, 0] }),
    // 左右の かべの 店の 色の 線
    box(0.02, 0.12, ROOM_D, BRAND, { pos: [-5.99, 2.5, 0] }),
    box(0.02, 0.12, ROOM_D, BRAND, { pos: [5.99, 2.5, 0] }),
    // 通路の 線（床。レジへの 道）
    box(0.06, 0.004, 2.6, "#d9534f", { pos: [-1.6, 0.003, -0.9] }),
  ];
  // 天井の 板の つぎ目
  for (let i = 1; i < 18; i += 1)
    parts.push(
      box(0.012, 0.004, ROOM_D, "#dfe5ea", {
        pos: [-6 + i * 0.667, WALL_H - 0.002, 0],
        surf: null,
      }),
    );
  for (let i = 1; i < 13; i += 1)
    parts.push(
      box(ROOM_W, 0.004, 0.012, "#dfe5ea", {
        pos: [0, WALL_H - 0.002, -4.5 + i * 0.692],
        surf: null,
      }),
    );
  // かべの 上の ほうの 食べ物の 絵（おくの かべの 右・右の かべ・左の かべ）
  parts.push(
    ...put(shopPoster(1.1, 0.55, 6), [1.3, 2.62, -4.49]),
    ...put(shopPoster(1.1, 0.55, 2), [4.75, 2.62, -4.49]),
    ...put(shopPoster(1.0, 0.5, 4), [-4.6, 2.72, -4.49]),
    ...put(shopPoster(1.1, 0.55, 0), [5.99, 2.75, 3.3], -Math.PI / 2),
    ...put(shopPoster(1.1, 0.55, 1), [-5.99, 2.78, 0.4], Math.PI / 2),
    ...put(shopPoster(1.1, 0.55, 3), [-5.99, 2.78, 3.0], Math.PI / 2),
  );
  // 天井から 下げる 案内の 板の 金具（板の 字は 場面の CanvasPanel）
  for (const [x, z] of [
    [-4.0, -1.0],
    [3.0, -3.4],
  ] as const)
    parts.push(
      cyl(0.006, 0.42, STEEL, { pos: [x - 0.45, 2.98, z] }),
      cyl(0.006, 0.42, STEEL, { pos: [x + 0.45, 2.98, z] }),
    );
  for (const z of [-2.2, 0.9]) parts.push(cyl(0.006, 0.5, STEEL, { pos: [5.6, 2.95, z] }));
  for (const x of [-3.4, -0.5])
    parts.push(cyl(0.006, 0.4, STEEL, { pos: [x, 3.0, x < -1 ? SELF_Z - 0.2 : 2.6] }));
  parts.push(
    ...meatCase(),
    ...backCases(),
    ...eggsOnShelves(),
    ...deliCase(),
    ...vegTables(),
    ...GONDOLA_X.flatMap((x, i) => gondola(x, i)),
    ...checkout(),
    ...selfRegis(),
    ...sackerTable(),
    ...basketStack(),
    ...front(),
  );
  return mergeArt(parts);
}

/** 光る 部品（天井の 明かり・ケースの 中の 明かり）。 */
export function lightGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [-3.0, -1.0, 1.0, 3.0])
    for (const x of [-4.2, -1.4, 1.4, 4.2])
      parts.push(box(1.9, 0.03, 0.22, "#ffffff", { pos: [x, WALL_H - 0.015, z] }));
  parts.push(
    box(0.05, 0.02, MEAT_Z1 - MEAT_Z0 - 0.1, "#ffffff", {
      pos: [-5.1, 1.98, (MEAT_Z0 + MEAT_Z1) / 2],
    }),
    box(DAIRY_X1 - DAIRY_X0 - 0.1, 0.02, 0.05, "#ffffff", {
      pos: [(DAIRY_X0 + DAIRY_X1) / 2, 1.96, -4.0],
    }),
    box(0.05, 0.02, DELI_Z1 - DELI_Z0 - 0.1, "#ffe3b0", {
      pos: [5.1, 1.94, (DELI_Z0 + DELI_Z1) / 2],
    }),
  );
  return merge(parts);
}

/** 自動ドアの 1まい（わく。まん中が x=0、下が y=0）。 */
export function doorLeafGeometry(): THREE.BufferGeometry {
  const w = DOOR_LEAF_W;
  const h = DOOR_H;
  return merge([
    // 細い 明るい 金属の わくと、目の 高さの 白い 丸の しるし
    box(0.03, h, 0.035, "#eef1f3", { pos: [-w / 2 + 0.015, h / 2, 0] }),
    box(0.03, h, 0.035, "#eef1f3", { pos: [w / 2 - 0.015, h / 2, 0] }),
    box(w, 0.035, 0.035, "#eef1f3", { pos: [0, h - 0.018, 0] }),
    box(w, 0.06, 0.035, "#eef1f3", { pos: [0, 0.03, 0] }),
    ...Array.from({ length: 5 }, (_, i) =>
      cyl(0.018, 0.01, "#ffffff", {
        pos: [(i - 2) * w * 0.16, 1.2, 0],
        rot: [Math.PI / 2, 0, 0],
      }),
    ),
  ]);
}

/**
 * 窓の 外（町の 通り）。evening なら 夕方の 空（オレンジ）と 明かりの ついた 窓。
 * 窓は 近くから ななめに 見る ことが 多いので、空だけに ならない ように、ビル・店・街路樹を 高く 描く。
 */
export function drawStreet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  evening: boolean,
): void {
  const pick = <T>(day: T, eve: T) => (evening ? eve : day);
  const rect = (c: string, x: number, y: number, bw: number, bh: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, bw, bh);
  };
  const puff = (c: string, x: number, y: number, r: number) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const ground = h * 0.78;
  const sky = ctx.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, pick("#7cc6f2", "#5a4f8f"));
  sky.addColorStop(0.55, pick("#c3e6f8", "#e9876b"));
  sky.addColorStop(1, pick("#f3f8f4", "#ffc27a"));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // 雲（下が 平らな 形）
  for (const [cx, cy, r] of [
    [0.1, 0.2, 0.07],
    [0.37, 0.13, 0.055],
    [0.63, 0.22, 0.075],
    [0.9, 0.12, 0.06],
  ] as const)
    for (const [dx, k] of [
      [-1.5, 0.62],
      [-0.6, 0.95],
      [0.4, 1.12],
      [1.4, 0.7],
    ] as const)
      puff(
        pick("rgba(255,255,255,0.92)", "rgba(255,205,180,0.6)"),
        cx * w + dx * r * h,
        cy * h - k * r * h * 0.4,
        r * h * k,
      );
  if (evening) puff("#ffe2a0", w * 0.78, h * 0.55, h * 0.08);

  // 遠くの ビル（空の 色に 近い）→ 近くの ビルと 家
  for (let i = 0; i < 26; i += 1) {
    const bh = h * (0.3 + ((i * 7) % 5) * 0.07);
    rect(
      pick(i % 2 ? "#bcd6e6" : "#cadfe9", i % 2 ? "#8a6684" : "#97708a"),
      (i * w) / 25 - w * 0.02,
      ground - bh,
      w * 0.036,
      bh,
    );
  }
  const walls = pick(
    ["#fbeed8", "#e6edf1", "#f3dccd", "#dfe9e2", "#f6e6c9"],
    ["#6b5470", "#5d4c6c", "#75586c", "#5a5070", "#6a5468"],
  );
  const roofs = pick(["#5f7f9e", "#a7644f", "#6a7f86"], ["#3d3558", "#4a3450", "#3a3a58"]);
  for (let i = 0; i < 14; i += 1) {
    const bw = w * 0.058;
    const x = (i * w) / 14 + w * 0.006;
    const house = i % 3 === 1;
    const bh = h * (house ? 0.27 : 0.42 + ((i * 5) % 4) * 0.055);
    const y = ground - bh;
    rect(walls[i % walls.length]!, x, y, bw, bh);
    if (house) {
      ctx.fillStyle = roofs[i % roofs.length]!;
      ctx.beginPath();
      ctx.moveTo(x - bw * 0.1, y);
      ctx.lineTo(x + bw * 0.2, y - h * 0.09);
      ctx.lineTo(x + bw * 0.8, y - h * 0.09);
      ctx.lineTo(x + bw * 1.1, y);
      ctx.fill();
    } else rect(roofs[i % roofs.length]!, x - bw * 0.03, y - h * 0.014, bw * 1.06, h * 0.024);
    // 窓
    const rows = Math.floor((bh - h * 0.16) / (h * 0.085));
    for (let r = 0; r < rows; r += 1)
      for (let c = 0; c < 3; c += 1) {
        const lit = (i + r * 2 + c) % 4 !== 0;
        rect(
          pick("#8fc0da", lit ? "#ffd98a" : "#463c5c"),
          x + bw * (0.12 + c * 0.29),
          y + h * 0.035 + r * h * 0.085,
          bw * 0.19,
          h * 0.05,
        );
      }
    // 1階の 店（ガラスと ひさし）
    rect(pick("#a9d3e2", "#ffd08a"), x + bw * 0.1, ground - h * 0.105, bw * 0.8, h * 0.105);
    const n = 6;
    for (let k = 0; k < n; k += 1)
      rect(
        k % 2 ? "#fff6e6" : ["#d9604c", "#3f8f7a", "#3f79ad"][i % 3]!,
        x + (bw * k) / n,
        ground - h * 0.135,
        bw / n + 0.5,
        h * 0.042,
      );
  }
  // 歩道・道・白い 線
  rect(pick("#e6dfd2", "#77697e"), 0, ground, w, h * 0.055);
  rect(pick("#8e98a5", "#4b4257"), 0, ground + h * 0.055, w, h);
  for (let i = 0; i < 24; i += 1)
    rect(pick("#f4f4ee", "#a99bb0"), (i * w) / 24, ground + h * 0.135, w / 48, h * 0.014);
  // 街路樹
  const leaf = pick(["#7fbf63", "#93cd74", "#6dae58"], ["#4f5a5e", "#5a6664", "#465058"]);
  for (let i = 0; i < 10; i += 1) {
    const x = w * (0.045 + i * 0.1);
    const top = ground - h * (0.27 + (i % 3) * 0.035);
    rect(pick("#8a6552", "#3e3044"), x - h * 0.012, top, h * 0.024, ground - top + h * 0.03);
    puff(leaf[2]!, x + h * 0.055, top + h * 0.02, h * 0.075);
    puff(leaf[0]!, x - h * 0.05, top, h * 0.085);
    puff(leaf[1]!, x + h * 0.01, top - h * 0.065, h * 0.085);
  }
}

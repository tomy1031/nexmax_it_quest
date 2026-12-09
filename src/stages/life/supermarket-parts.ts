import * as THREE from "three";
import { block, box, cyl, merge, paint, ring } from "@/factory/kit";
import {
  blob,
  cup,
  itemGeometry,
  type Kind,
  lump,
  plant,
  poster,
  put,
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
export const CASHIER_POS: V3 = [0.15, 0, 2.6];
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
// 地の 色: クリーム（かべ・たな）・クリームの タイル（床）・明るい 木（台）。さし色: 若葉の みどりと、かごの 赤。
const WHITE = "#fdfbf4";
const PANEL = "#f4f0e4";
const STEEL = "#dbd6cb";
const DARK = "#6a5041";
const SCREEN = "#5b4a6b";
const BRAND = "#5fb87a";
const BRAND_SUB = "#fffaf0";
/** 買い物かごの 赤（台本の ヒントが「赤い かご」と 言うので、赤の まま）。 */
const BASKET = "#d9534f";
const WOOD = "#e6d3b3";
const WOOD_DARK = "#c99a6b";
const FLOOR = "#ebe8dc";
const FLOOR_TILE = "#fbf8ef";
const MINT = "#d9efd9";
const CREAM = "#fffdf6";
const YAMABUKI = "#f6bf4a";
const SKY = "#7cc3ea";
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
export function basketGeometry(color = BASKET): THREE.BufferGeometry {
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
    box(0.05, 2.1, len, "#e3f3f6", { pos: [-5.975, 1.05, zc] }),
    box(1.0, 0.24, len, WHITE, { pos: [-5.5, 2.12, zc] }),
    box(0.012, 0.18, len, BRAND, { pos: [MEAT_FRONT_X + 0.004, 2.12, zc] }),
    box(1.0, 2.2, 0.05, WHITE, { pos: [-5.5, 1.1, MEAT_Z0] }),
    box(1.0, 2.2, 0.05, WHITE, { pos: [-5.5, 1.1, MEAT_Z1] }),
    // 下の 平らな 台
    box(0.95, 0.02, len - 0.05, "#f1f4ec", { pos: [-5.5, MEAT_DECK_Y[0]! - 0.01, zc] }),
  ];
  // 上の 2段（前に 少し 出る）と 前の 白い レール
  for (const y of MEAT_DECK_Y.slice(1)) {
    parts.push(
      box(0.6, 0.025, len - 0.05, "#fbf7ee", { pos: [-5.62, y - 0.0125, zc] }),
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
      box(w, top, 0.05, "#e3f3f6", { pos: [xc, top / 2, -4.48] }),
      box(w, 0.24, 0.6, WHITE, { pos: [xc, top + 0.1, -4.2] }),
      box(w, 0.18, 0.012, color, { pos: [xc, top + 0.1, BACK_FRONT_Z + 0.004] }),
      box(w, 0.03, 0.014, BRAND_SUB, { pos: [xc, top - 0.02, BACK_FRONT_Z + 0.006] }),
    );
    for (const x of [x0, x1])
      parts.push(box(0.05, top + 0.22, 0.6, WHITE, { pos: [x, (top + 0.22) / 2, -4.2] }));
  };
  dairy(DAIRY_X0, DAIRY_X1, DAIRY_SHELF_Y, SKY, 2.0);
  dairy(EGG_X0, EGG_X1, EGG_SHELF_Y, YAMABUKI, 1.72);

  // 牛乳・ヨーグルト。選ぶ ヨーグルトの 所（x -1.95〜-1.05 の 3段目）は あける
  DAIRY_SHELF_Y.forEach((y, lv) => {
    parts.push(
      box(DAIRY_X1 - DAIRY_X0, 0.022, 0.5, "#f1f4ec", {
        pos: [(DAIRY_X0 + DAIRY_X1) / 2, y - 0.011, -4.2],
      }),
      box(DAIRY_X1 - DAIRY_X0, 0.045, 0.012, "#ffffff", {
        pos: [(DAIRY_X0 + DAIRY_X1) / 2, y - 0.02, BACK_FRONT_Z + 0.03],
      }),
    );
    const kind: Kind = lv === 0 ? "carton" : lv === 1 ? "bottle" : lv === 2 ? "cup" : "carton";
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

/** 卵（パックを 2段 重ねて ならべる）。選ぶ 卵の 所（まん中の 段の x 2.55〜3.45）は あける。 */
function eggsOnShelves(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  EGG_SHELF_Y.forEach((y, lv) => {
    for (let x = EGG_X0 + 0.2; x < EGG_X1 - 0.1; x += 0.3) {
      if (lv === 1 && Math.abs(x - EGG_X) < 0.45) continue;
      for (const z of [-4.0, -4.14]) {
        parts.push(...put(eggPack(0, 0), [x, y, z]));
        if (lv === 0) parts.push(...put(eggPack(0, 0), [x, y + 0.075, z]));
      }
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
    box(0.012, 0.14, len, YAMABUKI, { pos: [DELI_FRONT_X - 0.004, 0.42, zc] }),
    box(0.95, 0.02, len - 0.05, "#f1f4ec", { pos: [5.5, DELI_DECK_Y - 0.01, zc] }),
    // おくの 高い 段と 上の 屋根
    box(0.05, 2.0, len, "#fdf3e1", { pos: [5.975, 1.0, zc] }),
    box(0.4, 0.025, len - 0.05, "#fbf7ee", { pos: [5.78, 1.3, zc] }),
    box(1.0, 0.24, len, WHITE, { pos: [5.5, 2.08, zc] }),
    box(0.012, 0.18, len, YAMABUKI, { pos: [DELI_FRONT_X - 0.004, 2.08, zc] }),
    box(1.0, 2.2, 0.05, WHITE, { pos: [5.5, 1.1, DELI_Z0] }),
    box(1.0, 2.2, 0.05, WHITE, { pos: [5.5, 1.1, DELI_Z1] }),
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
function vegTables(): THREE.BufferGeometry[] {
  const len = VEG_Z1 - VEG_Z0;
  const zc = (VEG_Z0 + VEG_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(1.2, 0.7, len, "#d9b98f", { pos: [5.35, 0, zc] }),
    box(1.2, 0.04, len, WOOD_DARK, { pos: [5.35, 0.72, zc], rot: [0, 0, 0.18] }),
    box(0.05, 1.7, len, "#eaf5e4", { pos: [5.97, 0.85, zc] }),
  ];
  const kinds: [string, (x: number, z: number) => THREE.BufferGeometry[]][] = [
    ["cabbage", (x, z) => [blob(0.09, 0.08, 0.09, "#9bcf6a", [x, 0.82, z])]],
    ["tomato", (x, z) => [bead(0.04, 0.035, 0.04, "#e8453c", [x, 0.79, z])]],
    [
      "carrot",
      (x, z) => [cyl(0.018, 0.16, "#ff8a3d", { pos: [x, 0.78, z], rot: [0, 0, Math.PI / 2] })],
    ],
    ["onion", (x, z) => [bead(0.045, 0.04, 0.045, "#d9a55b", [x, 0.79, z])]],
    [
      "negi",
      (x, z) => [
        cyl(0.014, 0.4, "#f4f4ea", { pos: [x, 0.79, z], rot: [0, 0, Math.PI / 2] }),
        cyl(0.016, 0.18, "#4f9a4b", { pos: [x + 0.28, 0.8, z], rot: [0, 0, Math.PI / 2] }),
      ],
    ],
  ];
  kinds.forEach(([, make], k) => {
    const z0 = VEG_Z0 + 0.15 + k * (len / kinds.length);
    // 野菜の 箱（木の わく）
    parts.push(
      box(0.9, 0.05, len / kinds.length - 0.06, "#d8b083", {
        pos: [5.3, 0.76, z0 + len / kinds.length / 2 - 0.15],
      }),
    );
    for (let i = 0; i < 4; i += 1)
      for (let j = 0; j < 2; j += 1) {
        const x = 4.95 + i * 0.18;
        const z = z0 + j * 0.16;
        const g = make(x, z);
        // 台の かたむきに 合わせて、おくほど 高く
        for (const p of g) p.translate(0, (x - 4.95) * 0.18, 0);
        parts.push(...g);
      }
  });
  return parts;
}

// ── まん中の たな ──
const SIDE_KINDS: Kind[][] = [
  ["bag", "box", "box", "small"],
  ["box", "bag", "small", "box"],
  ["bottle", "box", "bag", "small"],
  ["can", "box", "bottle", "small"],
];
function gondola(cx: number, index: number): THREE.BufferGeometry[] {
  const len = GONDOLA_Z1 - GONDOLA_Z0;
  const zc = (GONDOLA_Z0 + GONDOLA_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(0.9, 0.1, len, STEEL, { pos: [cx, 0, zc] }),
    box(0.04, GONDOLA_H - 0.1, len, PANEL, { pos: [cx, GONDOLA_H / 2, zc] }),
    box(0.9, 0.03, len, WHITE, { pos: [cx, GONDOLA_H, zc] }),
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
    box(0.9, 0.3, 0.03, index === 0 ? YAMABUKI : BRAND, {
      pos: [cx, GONDOLA_H + 0.18, ez + 0.04],
    }),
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
    box(0.66, 0.03, len + 0.04, WOOD, { pos: [x, y - 0.015, zc] }),
    box(0.012, 0.14, len, BRAND, { pos: [x - 0.304, 0.62, zc] }),
    block(0.62, 0.08, len, STEEL, { pos: [x, 0, zc] }),
    // レジの 機械（店員さんの 側）・バーコードを 読む 台・お金の 皿
    box(0.34, 0.12, 0.4, "#f8f1e4", { pos: [x + 0.12, y + 0.06, 2.95] }),
    box(0.02, 0.24, 0.34, SCREEN, { pos: [x + 0.2, y + 0.26, 2.95], rot: [0, 0, 0.25] }),
    box(0.3, 0.02, 0.3, DARK, { pos: [x, y + 0.01, 2.5] }),
    box(0.17, 0.014, 0.22, SKY, { pos: [x - 0.18, y + 0.007, 2.72] }),
    // 客の 画面の 柱
    cyl(0.014, 0.36, STEEL, { pos: [REGI_SCREEN[0] + 0.03, y + 0.18, REGI_SCREEN[2]] }),
    box(0.03, 0.25, 0.42, SCREEN, {
      pos: [REGI_SCREEN[0] + 0.02, REGI_SCREEN[1], REGI_SCREEN[2]],
    }),
  ];
}

function selfRegis(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (const x of SELF_X) {
    const z = SELF_Z;
    parts.push(
      block(0.62, 0.86, 0.5, "#f8f1e4", { pos: [x, 0, z] }),
      box(0.64, 0.03, 0.52, WOOD, { pos: [x, 0.875, z] }),
      // 画面（-z を 向いて、少し 上を 向く）
      box(0.36, 0.26, 0.03, SCREEN, { pos: [x, 1.18, z - 0.05], rot: [-0.35, 0, 0] }),
      cyl(0.02, 0.2, STEEL, { pos: [x, 0.98, z + 0.02] }),
      // バーコードを 読む 所（赤い 光）・カードの 機械
      box(0.22, 0.012, 0.2, SCREEN, { pos: [x - 0.12, 0.895, z - 0.08] }),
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
    box(0.76, 0.03, len + 0.04, WOOD, { pos: [SACKER_X + 0.02, SACKER_Y - 0.015, zc] }),
    box(0.012, 0.1, len, BRAND, { pos: [SACKER_X + 0.354, 0.7, zc] }),
    // うすい ふくろの まき（ロール）・セロハンテープ・ダンボールの 箱
    box(0.04, 0.5, 0.04, STEEL, { pos: [SACKER_X - 0.2, SACKER_Y + 0.25, zc - 0.6] }),
    cyl(0.06, 0.22, "#fbf7ee", {
      pos: [SACKER_X - 0.12, SACKER_Y + 0.4, zc - 0.6],
      rot: [Math.PI / 2, 0, 0],
    }),
    cyl(0.04, 0.03, "#c9a36a", { pos: [SACKER_X - 0.15, SACKER_Y + 0.015, zc + 0.5] }, 10),
    block(0.3, 0.2, 0.36, "#c9a36a", { pos: [SACKER_X - 0.1, 0.08, zc + 0.9] }),
  ];
  return parts;
}

function basketStack(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const [x, , z] = BASKET_STACK;
  for (let i = 0; i < 8; i += 1) {
    const y = 0.02 + i * 0.05;
    parts.push(box(0.42, 0.05, 0.3, i % 2 ? "#e0605a" : BASKET, { pos: [x, y + 0.025, z] }));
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
    box(ROOM_W, 0.08, 0.09, STEEL, { pos: [0, 2.6, z] }),
    box(ROOM_W - 2, 0.3, 0.06, PANEL, { pos: [-1, 0.15, z] }),
    box(1.86, 0.12, 0.12, "#cbbca6", { pos: [DOOR_X, DOOR_H + 0.07, z - 0.02] }),
    box(0.16, 0.05, 0.08, SCREEN, { pos: [DOOR_X, DOOR_H + 0.03, z - 0.1] }),
    // 足ふきマット
    box(1.7, 0.012, 0.9, "#4f9f6f", { pos: [DOOR_X, 0.006, 3.85] }),
    box(1.5, 0.014, 0.7, "#8fcf9b", { pos: [DOOR_X, 0.007, 3.85] }),
  ];
  for (const x of [-5.97, -4.0, -2.0, 0, 2.0, DOOR_X - 0.9, DOOR_X + 0.9, 5.97])
    parts.push(box(0.07, 2.6, 0.08, STEEL, { pos: [x, 1.3, z] }));
  // 窓の ポスター（店の 中を 向く。字の 無い 色の 板）
  const posters: [number, string, string][] = [
    [-1.0, "#ffd465", "#fffaf0"],
    [1.0, "#8fcf9b", "#fff3b8"],
    [5.3, "#f6b8c8", "#fffaf0"],
  ];
  for (const [x, bg, ac] of posters)
    parts.push(...put(poster(0.7, 0.5, bg, ac), [x, 2.2, z - 0.05], Math.PI));
  return parts;
}

/** 床（タイルの 市松もよう・色の きりかえの 帯）。部屋の 形に 入れる。 */
function floorParts(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.1, ROOM_D, FLOOR, { pos: [0, -0.05, 0] }),
    // 通路の 線（床。レジへの 道）
    box(0.06, 0.004, 2.6, BRAND, { pos: [-1.6, 0.003, -0.9] }),
    // 床の 色の きりかえ（当たらない 飾り）: 肉・おくの ケース・お弁当の ケースの 前の うすい みどりの 帯
    box(0.8, 0.005, MEAT_Z1 - MEAT_Z0, MINT, {
      pos: [MEAT_FRONT_X + 0.4, 0.0045, (MEAT_Z0 + MEAT_Z1) / 2],
    }),
    box(EGG_X1 - DAIRY_X0, 0.005, 0.8, MINT, {
      pos: [(DAIRY_X0 + EGG_X1) / 2, 0.0045, BACK_FRONT_Z + 0.4],
    }),
    box(0.8, 0.005, DELI_Z1 - DELI_Z0, MINT, {
      pos: [DELI_FRONT_X - 0.4, 0.0045, (DELI_Z0 + DELI_Z1) / 2],
    }),
  ];
  // 床の タイル（うすい 市松もよう）
  for (let x = 0; x < ROOM_W; x += 1)
    for (let z = 0; z < ROOM_D; z += 1)
      if ((x + z) % 2 === 0)
        parts.push(box(1, 0.004, 1, FLOOR_TILE, { pos: [-5.5 + x, 0.002, -4 + z] }));
  return parts;
}

/** 店の 形（床・かべ・天井・ケース・たな・レジ・入口。1つに まとめる）。 */
export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    ...floorParts(),
    // 左右の かべの 店の 色の 線
    box(0.02, 0.12, ROOM_D, BRAND, { pos: [-5.99, 2.5, 0] }),
    box(0.02, 0.12, ROOM_D, BRAND, { pos: [5.99, 2.5, 0] }),
    // 窓の 前の すみの 植木
    ...plant(5.55, 4.05, 1.1),
  ];
  // 天井から 下げる 案内の 板の 金具（板の 字は 場面の CanvasPanel）
  for (const [x, z] of [
    [-4.0, -1.0],
    [-1.5, -3.4],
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
  return merge(parts);
}

/**
 * 天井と 外の かべ（別の 形に する）。場面で、かげを 落とさない・受けない Mesh に して 出す。
 * こう しないと、上からの 光が 天井に さえぎられて、部屋の 中が 全部 かげに なる。
 * かげの 地図は VSM（`World.tsx` の shadows="variance"）。VSM では、かげを「受ける」Mesh も かげの 地図に 描かれるので、
 * receiveShadow を 付けると 天井が また かげを 落とす。だから どちらも 付けない。床は 部屋の 形の 方に 入れる（物の かげを 受ける）。
 */
export function shellGeometry(): THREE.BufferGeometry {
  return merge([
    // 天井
    box(ROOM_W, 0.1, ROOM_D, CREAM, { pos: [0, WALL_H + 0.05, 0] }),
    box(ROOM_W, WALL_H, 0.2, WHITE, { pos: [0, WALL_H / 2, -4.6] }),
    box(0.2, WALL_H, ROOM_D, WHITE, { pos: [-6.1, WALL_H / 2, 0] }),
    box(0.2, WALL_H, ROOM_D, WHITE, { pos: [6.1, WALL_H / 2, 0] }),
    // 窓の 上の かべ
    box(ROOM_W, 0.6, 0.2, WHITE, { pos: [0, 2.9, FRONT_Z + 0.1] }),
  ]);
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
    box(0.05, h, 0.04, STEEL, { pos: [-w / 2 + 0.025, h / 2, 0] }),
    box(0.05, h, 0.04, STEEL, { pos: [w / 2 - 0.025, h / 2, 0] }),
    box(w, 0.06, 0.04, STEEL, { pos: [0, h - 0.03, 0] }),
    box(w, 0.12, 0.04, STEEL, { pos: [0, 0.06, 0] }),
    box(w - 0.1, 0.07, 0.012, BRAND, { pos: [0, 1.25, 0] }),
  ]);
}

/** 窓の 外（町の 通り）。evening なら 夕方の 空（オレンジ）と 明かりの ついた 窓。昼は 明るい 空色と パステルの 町。 */
export function drawStreet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  evening: boolean,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (evening) {
    sky.addColorStop(0, "#8f7fc0");
    sky.addColorStop(0.45, "#f2a184");
    sky.addColorStop(0.75, "#ffd08f");
  } else {
    sky.addColorStop(0, "#a9defa");
    sky.addColorStop(0.75, "#e6f6fd");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  if (!evening) {
    // 白い 雲（まるを 3つ ならべた 形）
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    for (const [cx, cy, r] of [
      [0.12, 0.17, 0.045],
      [0.16, 0.14, 0.06],
      [0.21, 0.17, 0.05],
      [0.47, 0.1, 0.04],
      [0.51, 0.08, 0.05],
      [0.55, 0.1, 0.04],
      [0.8, 0.18, 0.045],
      [0.84, 0.15, 0.06],
      [0.89, 0.18, 0.05],
    ] as const) {
      ctx.beginPath();
      ctx.arc(cx * w, cy * h, r * h, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = "#fff0bf";
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.6, h * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  // 家と ビル（昼は パステルの かべ。夕方は すみれ色の かげ）
  const day = ["#f6e3c2", "#f8cdb8", "#cfe9d2", "#cfe3f4", "#ddd3ee", "#f8ecb4"];
  const ground = h * 0.74;
  for (let i = 0; i < 18; i += 1) {
    const bw = w * (0.045 + ((i * 7) % 4) * 0.008);
    const bh = h * (0.18 + ((i * 5) % 6) * 0.06);
    const x = i * w * 0.058 - w * 0.01;
    ctx.fillStyle = evening ? (i % 2 ? "#7a6a94" : "#8a759c") : day[(i * 5) % day.length]!;
    ctx.fillRect(x, ground - bh, bw, bh);
    if (i % 3 === 0) {
      // 家の 屋根
      ctx.fillStyle = evening ? "#66567f" : "#d99a7c";
      ctx.beginPath();
      ctx.moveTo(x - bw * 0.1, ground - bh);
      ctx.lineTo(x + bw / 2, ground - bh - h * 0.06);
      ctx.lineTo(x + bw * 1.1, ground - bh);
      ctx.fill();
    }
    for (let r = 0; r < Math.floor(bh / (h * 0.07)); r += 1)
      for (let c = 0; c < 2; c += 1) {
        if ((i + r * 3 + c) % 3 === 0) continue;
        ctx.fillStyle = evening ? ((i + r) % 4 ? "#ffe2a0" : "#ffc98a") : "#fffaf0";
        ctx.fillRect(
          x + bw * (0.2 + c * 0.4),
          ground - bh + h * 0.03 + r * h * 0.07,
          bw * 0.2,
          h * 0.03,
        );
      }
  }
  // 道の 木（まるい 葉。昼は 若葉と 桜、夕方は こい みどり）
  for (let i = 0; i < 9; i += 1) {
    const x = w * (0.04 + i * 0.118);
    const r = h * (0.07 + (i % 3) * 0.012);
    ctx.fillStyle = evening ? "#7a5a52" : "#b98a68";
    ctx.fillRect(x - h * 0.008, ground - h * 0.07, h * 0.016, h * 0.09);
    ctx.fillStyle = evening ? (i % 2 ? "#6f8f7a" : "#b97f92") : i % 2 ? "#a9dba6" : "#f9c6d3";
    ctx.beginPath();
    ctx.arc(x, ground - h * 0.1, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + r * 0.6, ground - h * 0.07, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // 道・歩道・駐輪場の 自転車の かげ（黒く しない）
  ctx.fillStyle = evening ? "#8a7a96" : "#e9dcc6";
  ctx.fillRect(0, ground, w, h - ground);
  ctx.fillStyle = evening ? "#a596ad" : "#fbf3e2";
  ctx.fillRect(0, ground + h * 0.08, w, h * 0.02);
  ctx.strokeStyle = evening ? "#5b4a6b" : "#a08a78";
  ctx.lineWidth = h * 0.008;
  for (let i = 0; i < 6; i += 1) {
    const x = w * (0.05 + i * 0.05);
    for (const dx of [0, h * 0.07]) {
      ctx.beginPath();
      ctx.arc(x + dx, ground + h * 0.17, h * 0.03, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

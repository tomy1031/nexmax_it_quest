import * as THREE from "three";
import { block, box, cyl, merge } from "@/factory/kit";
import { poster, put } from "@/stages/life/konbini-parts";
import {
  bench,
  COUNTER_FRONT_Z,
  COUNTER_Y,
  COUNTER_Z,
  DESK_X,
  DESK_Y,
  DESK_Z0,
  DESK_Z1,
  DOOR_X,
  FRONT_Z,
  ROOM_D,
  ROOM_W,
  stool,
  WALL_H,
} from "@/stages/life/kuyakusho-parts";
import type { Rect, V3 } from "@/three/layout";

/**
 * 銀行の 1階の 3D の 形（GinkoScene が 使う）。docs/design/08_ランチと飲み会.md §5-3。
 * 作り物の「こもれび銀行」。実在の 銀行の 名前・ロゴ・色の 組み合わせは 使わない（木の 葉の しるしだけ）。
 * 部屋の 大きさ・入口・申込書の 台の 場所は 区役所（kuyakusho-parts.ts）と 同じ。新しい polyfork の モデルは 足して いない。
 *
 * 部屋: x -7〜7・z -5〜5・高さ 3.2。入口は 手前（+z）の ガラスの かべの 右の 自動ドア。
 *   おく = 窓口の カウンター（1・2 お預け入れ・お振込／3・4 口座開設・お手続き）／おくの 右 = ATM コーナー（ガラスで 区切る）
 *   入口の 左 = 番号札の 機械と 案内の 人／天井 = 呼び出しの 画面／まん中 = 待つ 長いす（緑）／左の かべ = 申込書を 書く 台
 */

export { COUNTER_FRONT_Z, COUNTER_Y, COUNTER_Z, DESK_X, DESK_Y, DOOR_X, ROOM_D, ROOM_W, WALL_H };

/** 窓口の x（1〜4番）。 */
export const WINDOW_X = [-5.6, -3.6, -1.6, 0.6] as const;
/** カウンターの 右の はし（ここから 右が ATM コーナー）。 */
export const COUNTER_X1 = 1.9;
/** 窓口の 人が 立つ 所（カウンターの おく）。 */
export const CLERK_Z = -4.1;

/** ATM コーナー（x ATM_X0〜7・z -5〜ATM_Z1）。 */
export const ATM_X0 = 2.4;
export const ATM_Z1 = -0.9;
export const ATM_XS = [3.5, 4.75, 6.0] as const;

/** 番号札の 機械（入口を 入った 左。+z を 向く）。 */
export const HAKKEN_POS: V3 = [2.3, 0, 2.5];
/** 呼び出しの 画面（天井から 下げる。+z を 向く）。 */
export const CALL_POS: V3 = [-2.6, 2.45, -2.55];

/** 待つ 長いす。 */
export const BENCH_ROWS = [-0.4, 0.9, 2.2] as const;
export const BENCH_XS = [-3.6, -0.4] as const;
const BENCH_LEN = 2.6;
/** 自分が すわる 所（1列目の 左の 長いすの 右の はし）。 */
export const MY_SEAT: V3 = [-2.75, 0, BENCH_ROWS[0]];

export const GINKO_WALK: Rect[] = [{ minX: -6.75, maxX: 6.75, minZ: -3.0, maxZ: 4.8 }];
export const GINKO_BLOCKS: Rect[] = [
  // カウンターと その おく
  { minX: -7, maxX: COUNTER_X1 + 0.1, minZ: -5, maxZ: COUNTER_FRONT_Z + 0.05 },
  // ATM コーナー（ガラスの 中には 入らない）
  { minX: ATM_X0 - 0.1, maxX: 7, minZ: -5, maxZ: ATM_Z1 + 0.1 },
  // 番号札の 機械
  {
    minX: HAKKEN_POS[0] - 0.35,
    maxX: HAKKEN_POS[0] + 0.35,
    minZ: HAKKEN_POS[2] - 0.3,
    maxZ: HAKKEN_POS[2] + 0.3,
  },
  // 申込書の 台
  { minX: -7, maxX: DESK_X + 0.45, minZ: DESK_Z0, maxZ: DESK_Z1 },
  // パンフレットの たな（入口の 右）
  { minX: 6.2, maxX: 7, minZ: 1.2, maxZ: 3.0 },
  // 長いす
  ...BENCH_ROWS.flatMap((z) =>
    BENCH_XS.map((x) => ({
      minX: x - BENCH_LEN / 2,
      maxX: x + BENCH_LEN / 2,
      minZ: z - 0.3,
      maxZ: z + 0.35,
    })),
  ),
];

// ── 色 ──
// 地の 色: 落ち着いた クリーム（かべ・床の タイル）と 木（カウンター・台）。さし色: ティール（いす・じゅうたん・看板）と 金色の 細い 帯。
const WALL = "#fcf8ee";
const FLOOR = "#ebe7da";
const FLOOR_TILE = "#faf7ee";
const WOOD = "#cfa277";
const WOOD_DARK = "#b08460";
const STONE = "#f8f1e2";
const STEEL = "#e6e0d3";
const DARK = "#6a5041";
const SCREEN = "#5b4a6b";
/** 看板の 地の 色（こい ティールに 白い 字）。 */
export const GREEN = "#1f7568";
export const ORANGE = "#c46a2a";
const SEAT = "#62b3a4";
const CREAM = "#fffdf6";

// ── カウンター ──
function counters(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const x0 = -7;
  const len = COUNTER_X1 - x0;
  const xc = (x0 + COUNTER_X1) / 2;
  // 木の 低い かべと 石の 天板
  parts.push(
    block(len, COUNTER_Y - 0.04, 0.7, WOOD, { pos: [xc, 0, COUNTER_Z] }),
    box(len + 0.04, 0.05, 0.8, STONE, { pos: [xc, COUNTER_Y - 0.02, COUNTER_Z + 0.02] }),
    box(len, 0.1, 0.02, WOOD_DARK, { pos: [xc, 0.05, COUNTER_FRONT_Z + 0.01] }),
    // カウンターの 前の 金色の 帯
    box(len, 0.03, 0.02, "#e3bd5c", { pos: [xc, COUNTER_Y - 0.12, COUNTER_FRONT_Z + 0.02] }),
  );
  // 窓口の 間の しきり（すりガラス）
  for (const x of [-6.6, -4.6, -2.6, -0.5, COUNTER_X1 - 0.05])
    parts.push(
      box(0.04, 0.6, 0.6, "#dcefe9", { pos: [x, COUNTER_Y + 0.3, COUNTER_Z] }),
      box(0.06, 0.03, 0.62, STEEL, { pos: [x, COUNTER_Y + 0.61, COUNTER_Z] }),
    );
  for (const x of WINDOW_X) {
    // 窓口の 人の パソコン（人の 左。顔を かくさない）・書類の トレー
    parts.push(
      box(0.46, 0.3, 0.03, SCREEN, { pos: [x - 0.6, COUNTER_Y + 0.3, COUNTER_Z - 0.2] }),
      cyl(0.02, 0.15, DARK, { pos: [x - 0.6, COUNTER_Y + 0.08, COUNTER_Z - 0.23] }),
      box(0.36, 0.025, 0.26, "#f4ecdc", { pos: [x + 0.62, COUNTER_Y + 0.012, COUNTER_Z - 0.12] }),
      // 窓口の 番号の 札を 下げる 金具
      cyl(0.006, 0.55, STEEL, { pos: [x, WALL_H - 0.28, COUNTER_Z + 0.25] }),
      ...stool([x, 0, COUNTER_FRONT_Z + 0.42], SEAT),
    );
  }
  return parts;
}

/** カウンターの おく（金庫の ような とびらの たな・書類の たな）。 */
function backOffice(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i += 1) {
    const x = -6 + i * 2.2;
    parts.push(block(1.8, 1.5, 0.4, "#f1e7d3", { pos: [x, 0, -4.75] }));
    for (let r = 0; r < 2; r += 1)
      for (let k = 0; k < 10; k += 1)
        parts.push(
          box(0.12, 0.34, 0.3, ["#62b3a4", "#f6ecd6", "#9fd6f2", "#f2c96a"][(i + r + k) % 4]!, {
            pos: [x - 0.75 + k * 0.165, 0.35 + r * 0.6, -4.68],
          }),
        );
  }
  return parts;
}

// ── ATM コーナー ──
function atmCorner(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [
    // ゆか（少し 色を 変える）
    box(7 - ATM_X0, 0.006, ATM_Z1 + 5, "#dcefe9", {
      pos: [(ATM_X0 + 7) / 2, 0.004, (ATM_Z1 - 5) / 2],
    }),
    // ガラスの かべの わく（左と 手前。手前は 入口を あける）
    box(0.06, 2.6, 0.06, STEEL, { pos: [ATM_X0, 1.3, ATM_Z1] }),
    box(0.06, 0.06, -ATM_Z1 + 5, STEEL, { pos: [ATM_X0, 2.6, (ATM_Z1 - 5) / 2] }),
    box(7 - ATM_X0, 0.06, 0.06, STEEL, { pos: [(ATM_X0 + 7) / 2, 2.6, ATM_Z1] }),
    box(0.06, 2.6, 0.06, STEEL, { pos: [3.5, 1.3, ATM_Z1] }),
  ];
  for (const x of ATM_XS) {
    parts.push(
      // ATM の 本体（字の 無い 形）
      block(0.9, 1.05, 0.7, "#f8f1e4", { pos: [x, 0, -4.55] }),
      box(0.9, 0.85, 0.3, "#efe5d2", { pos: [x, 1.45, -4.75] }),
      box(0.92, 0.08, 0.72, GREEN, { pos: [x, 1.86, -4.6] }),
      // 画面と ボタンの 台（ななめ）
      box(0.6, 0.04, 0.4, SCREEN, { pos: [x, 1.08, -4.35], rot: [0.35, 0, 0] }),
      // カードと 通帳の 口
      box(0.16, 0.02, 0.02, DARK, { pos: [x + 0.25, 1.32, -4.6] }),
      box(0.22, 0.02, 0.02, DARK, { pos: [x - 0.22, 1.32, -4.6] }),
      // となりとの しきり
      box(0.04, 1.6, 0.8, "#e6ede6", { pos: [x + 0.63, 0.8, -4.55] }),
    );
  }
  return parts;
}

// ── 番号札の 機械 ──
export function hakkenGeometry(): THREE.BufferGeometry {
  const [x, , z] = HAKKEN_POS;
  return merge([
    block(0.62, 1.05, 0.42, "#f8f1e4", { pos: [x, 0, z] }),
    block(0.66, 0.06, 0.46, GREEN, { pos: [x, 0, z] }),
    box(0.62, 0.42, 0.06, SCREEN, { pos: [x, 1.22, z + 0.05], rot: [-0.35, 0, 0] }),
    block(0.62, 0.12, 0.3, "#f8f1e4", { pos: [x, 1.02, z] }),
    box(0.2, 0.03, 0.02, DARK, { pos: [x, 0.86, z + 0.215] }),
    box(0.3, 0.04, 0.04, GREEN, { pos: [x, 0.95, z + 0.21] }),
    cyl(0.018, 0.8, STEEL, { pos: [x - 0.26, 1.75, z - 0.12] }),
    cyl(0.018, 0.8, STEEL, { pos: [x + 0.26, 1.75, z - 0.12] }),
  ]);
}

// ── 申込書を 書く 台（区役所と 同じ 場所。木の 色を 変える） ──
function writingDesk(): THREE.BufferGeometry[] {
  const len = DESK_Z1 - DESK_Z0;
  const zc = (DESK_Z0 + DESK_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(0.6, DESK_Y - 0.05, len, WOOD, { pos: [DESK_X + 0.05, 0, zc] }),
    box(0.66, 0.05, len + 0.04, STONE, { pos: [DESK_X + 0.08, DESK_Y - 0.02, zc] }),
    box(0.12, 0.3, len, WOOD_DARK, { pos: [DESK_X - 0.2, DESK_Y + 0.15, zc] }),
  ];
  for (let i = 0; i < 3; i += 1) {
    const z = DESK_Z0 + 0.6 + i * 1.1;
    parts.push(
      box(0.08, 0.22, 0.3, "#f7f7f2", { pos: [DESK_X - 0.12, DESK_Y + 0.3, z] }),
      box(0.012, 0.18, 0.26, "#e3f1e8", { pos: [DESK_X - 0.08, DESK_Y + 0.33, z] }),
      cyl(0.008, 0.15, GREEN, { pos: [DESK_X + 0.2, DESK_Y + 0.01, z + 0.3], rot: [0, 0, 1.5] }),
    );
  }
  return parts;
}

/** パンフレットの たな（入口の 右。字の 無い 色の 紙）。 */
function brochureRack(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [block(0.45, 1.4, 1.6, WOOD, { pos: [6.75, 0, 2.1] })];
  const colors = ["#f6c2b3", "#cfe8d6", "#fff1b8", "#cfe0f6", "#f3d1ea"];
  for (let r = 0; r < 3; r += 1)
    for (let k = 0; k < 4; k += 1)
      parts.push(
        box(0.03, 0.3, 0.26, colors[(r + k) % colors.length]!, {
          pos: [6.5, 0.55 + r * 0.33, 1.55 + k * 0.37],
          rot: [0, 0, 0.18],
        }),
      );
  return parts;
}

// ── 入口・窓 ──
function front(): THREE.BufferGeometry[] {
  const z = FRONT_Z - 0.05;
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.08, 0.09, STEEL, { pos: [0, 2.6, z] }),
    box(ROOM_W - 2.2, 0.3, 0.06, "#f1e7d3", { pos: [-1.1, 0.15, z] }),
    box(1.86, 0.12, 0.12, "#cbbca6", { pos: [DOOR_X, 2.27, z - 0.02] }),
    box(1.8, 0.012, 1.0, "#4f9d8e", { pos: [DOOR_X, 0.006, 4.35] }),
    box(1.6, 0.014, 0.8, "#8fcabb", { pos: [DOOR_X, 0.007, 4.35] }),
  ];
  for (const x of [-6.97, -4.6, -2.2, 0.2, 2.6, DOOR_X - 0.95, DOOR_X + 0.95, 6.97])
    parts.push(box(0.07, 2.6, 0.08, STEEL, { pos: [x, 1.3, z] }));
  return parts;
}

/** 銀行の 形（床・かべ・天井・カウンター・ATM・台・長いす・入口。1つに まとめる）。 */
export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.1, ROOM_D, FLOOR, { pos: [0, -0.05, 0] }),
    // かべの 下の 木の 帯と、おくの かべの 木の 板
    box(0.02, 0.12, ROOM_D, WOOD_DARK, { pos: [-6.99, 0.06, 0] }),
    box(0.02, 0.12, ROOM_D, WOOD_DARK, { pos: [6.99, 0.06, 0] }),
    box(COUNTER_X1 + 7, 1.1, 0.03, "#d8b98c", { pos: [(COUNTER_X1 - 7) / 2, 2.35, -4.985] }),
    // 窓口の 前の 床の 色の 帯（ここで 待つ）
    box(COUNTER_X1 + 6.6, 0.004, 0.5, "#d7eee6", {
      pos: [(COUNTER_X1 - 7) / 2 + 0.2, 0.003, COUNTER_FRONT_Z + 0.35],
    }),
    // まん中の じゅうたん
    box(7.4, 0.006, 4.0, "#6fbcae", { pos: [-2.0, 0.004, 0.9] }),
    box(7.0, 0.007, 3.6, "#a5d8cc", { pos: [-2.0, 0.005, 0.9] }),
  ];
  for (let x = 0; x < ROOM_W; x += 1)
    for (let z = 0; z < ROOM_D; z += 1)
      if ((x + z) % 2 === 0)
        parts.push(box(1, 0.004, 1, FLOOR_TILE, { pos: [-6.5 + x, 0.002, -4.5 + z] }));
  // 天井から 下げる 札の 金具（呼び出しの 画面・窓口の グループの 札・ATM・番号札）
  for (const [x, z, w] of [
    [CALL_POS[0], CALL_POS[2], 1.6],
    [-4.6, -3.0, 3.6],
    [-0.5, -3.0, 3.8],
    [4.7, ATM_Z1 + 0.05, 2.6],
  ] as const)
    parts.push(
      cyl(0.006, 0.5, STEEL, { pos: [x - w / 2 + 0.1, WALL_H - 0.25, z] }),
      cyl(0.006, 0.5, STEEL, { pos: [x + w / 2 - 0.1, WALL_H - 0.25, z] }),
    );
  // 左の かべの 字の 無い ポスター（台の 上は あける）
  for (const [z, bg, ac] of [
    [-1.6, "#dff1e6", SEAT],
    [-0.6, "#fff2c2", "#f2b35c"],
  ] as const)
    parts.push(...put(poster(0.6, 0.84, bg, ac), [-6.97, 1.6, z], Math.PI / 2));
  // 右の かべ（-x を 向く）
  for (const [z, bg, ac] of [
    [0.2, "#e3f0fb", SEAT],
    [3.6, "#fde3ea", "#f2b35c"],
  ] as const)
    parts.push(...put(poster(0.6, 0.84, bg, ac), [6.97, 1.55, z], -Math.PI / 2));
  parts.push(
    ...counters(),
    ...backOffice(),
    ...atmCorner(),
    ...writingDesk(),
    ...BENCH_ROWS.flatMap((z) => BENCH_XS.flatMap((x) => bench(x, z, SEAT))),
    ...brochureRack(),
    ...front(),
  );
  return merge(parts);
}

/**
 * 天井と 外の かべ（別の 形に する）。場面で、かげを 落とさない・受けない Mesh に して 出す
 * （わけは konbini-parts.ts の shellGeometry に 書いた）。
 */
export function shellGeometry(): THREE.BufferGeometry {
  return merge([
    box(ROOM_W, 0.1, ROOM_D, CREAM, { pos: [0, WALL_H + 0.05, 0] }),
    box(ROOM_W, WALL_H, 0.2, WALL, { pos: [0, WALL_H / 2, -5.1] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [-7.1, WALL_H / 2, 0] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [7.1, WALL_H / 2, 0] }),
    // 窓の 上の かべ
    box(ROOM_W, 0.6, 0.2, WALL, { pos: [0, 2.9, FRONT_Z + 0.1] }),
  ]);
}

/** ATM コーナーの ガラス（すき通る 板。1つに まとめる）。 */
export function atmGlassGeometry(): THREE.BufferGeometry {
  return merge([
    box(0.02, 2.5, ATM_Z1 + 5, "#d6eefa", { pos: [ATM_X0, 1.3, (ATM_Z1 - 5) / 2] }),
    box(7 - 3.5, 2.5, 0.02, "#d6eefa", { pos: [(3.5 + 7) / 2, 1.3, ATM_Z1] }),
  ]);
}

/** 光る 部品（天井の 明かり・ATM の 画面）。 */
export function lightGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [-2.2, 0.6, 3.2])
    for (const x of [-4.5, 0, 4.5])
      parts.push(box(2.2, 0.03, 0.26, "#ffffff", { pos: [x, WALL_H - 0.015, z] }));
  for (const x of ATM_XS) parts.push(box(0.4, 0.28, 0.02, "#bfe6ff", { pos: [x, 1.45, -4.59] }));
  return merge(parts);
}

/** 窓口の 小さい 機械（暗証番号の テンキー）。pos は 下の まん中。+z を 向く。 */
export function pinpadGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    box(0.2, 0.04, 0.24, SCREEN, { pos: [0, 0.02, 0] }),
    box(0.2, 0.1, 0.03, SCREEN, { pos: [0, 0.08, -0.1], rot: [-0.4, 0, 0] }),
  ];
  for (let r = 0; r < 4; r += 1)
    for (let c = 0; c < 3; c += 1)
      parts.push(
        box(0.045, 0.012, 0.035, r === 3 && c === 2 ? GREEN : "#e9edf1", {
          pos: [-0.055 + c * 0.055, 0.045, -0.02 + r * 0.045],
        }),
      );
  return merge(parts);
}

/** 印鑑と 朱肉（窓口の 上。なぜ？ の 印）。pos は 下の まん中。 */
export function inkanGeometry(): THREE.BufferGeometry {
  return merge([
    cyl(0.045, 0.025, "#7a1f1f", { pos: [0, 0.0125, 0] }, 14),
    cyl(0.038, 0.006, "#c8382e", { pos: [0, 0.027, 0] }, 14),
    cyl(0.011, 0.065, "#e8d8b8", { pos: [0.1, 0.0325, 0.01] }, 10),
    cyl(0.013, 0.008, "#c8382e", { pos: [0.1, 0.004, 0.01] }, 10),
  ]);
}

/** 封筒（キャッシュカードを 送る 形の 見本。字の 無い 白い 封筒に 赤い わく）。 */
export function envelopeGeometry(): THREE.BufferGeometry {
  return merge([
    box(0.24, 0.006, 0.12, "#ffffff", { pos: [0, 0.003, 0] }),
    box(0.06, 0.002, 0.03, "#c8382e", { pos: [0.08, 0.007, -0.035] }),
    box(0.12, 0.002, 0.012, "#c8382e", { pos: [-0.04, 0.007, 0.03] }),
    box(0.08, 0.002, 0.008, "#9aa3ad", { pos: [-0.06, 0.007, 0.0] }),
  ]);
}

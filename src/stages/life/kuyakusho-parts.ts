import * as THREE from "three";
import { binders, mergeArt } from "@/factory/art-parts";
import { block, box, cyl, merge } from "@/factory/kit";
import { civicPoster, doorMat, put } from "@/stages/life/konbini-parts";
import type { Rect, V3 } from "@/three/layout";

/**
 * 区役所の 1階の 3D の 形（KuyakushoScene が 使う）。docs/design/08_ランチと飲み会.md §5-2。
 * 作り物の「ひまわり区役所」。実在の 区役所の 名前・地図・ロゴ・窓口の 並びは 使わない。
 * 工場の 道具（箱・円柱）と コンビニの ポスター（字の 無い 板）で 作る。新しい polyfork の モデルは 足して いない。
 *
 * 部屋: x -7〜7・z -5〜5・高さ 3.2。入口は 手前（+z）の ガラスの かべの 右の 自動ドア。
 *   おく = 窓口の カウンター（1〜3 住民登録・4〜5 保険・年金・6 税金）と その おくの 事務の 机
 *   1〜3番の 前 = 番号札の 機械／天井 = 呼び出しの 画面／まん中 = 待つ 長いす（青）
 *   左の かべ = 申請書を 書く 台（記入例）／入口の 左 = 案内板／入口の 右 = 受付
 */

// ── 場所 ──
export const ROOM_W = 14;
export const ROOM_D = 10;
export const WALL_H = 3.2;
export const FRONT_Z = 5.0;

/** 入口の 自動ドア（手前の かべの 右）。 */
export const DOOR_X = 4.6;
export const DOOR_Z = 4.95;

/** 窓口の カウンター（客の 側の 面が COUNTER_FRONT_Z）。 */
export const COUNTER_Z = -3.55;
export const COUNTER_FRONT_Z = -3.2;
/** 低い カウンター（住民登録の 窓口は すわって 話す。窓口の 人の 顔が 見える 高さ）。 */
export const COUNTER_Y = 0.74;
/** 窓口の x（1〜6番）。 */
export const WINDOW_X = [-5.6, -3.6, -1.6, 1.4, 3.4, 5.6] as const;
/** 窓口の 人が 立つ 所（カウンターの おく）。 */
export const CLERK_Z = -4.1;
/** 窓口の 人が 立つ 台の 高さ（カウンターの 上に 顔が 出る ように。銀行でも 使う）。 */
export const CLERK_Y = 0.22;

/** 番号札の 機械（1〜3番の 右の はし。+z を 向く）。 */
export const HAKKEN_POS: V3 = [-0.1, 0, -2.4];
/** 呼び出しの 画面（天井から 下げる。+z を 向く）。 */
export const CALL_POS: V3 = [-3.6, 2.45, -2.55];

/** 案内板（入口を 入った 左。+z を 向く）。 */
export const ANNAI_POS: V3 = [2.4, 0, 2.6];

/** 申請書を 書く 台（左の かべ。+x を 向く）。 */
export const DESK_X = -6.55;
export const DESK_Z0 = 0.2;
export const DESK_Z1 = 3.6;
export const DESK_Y = 1.0;

/** 待つ 長いす（-z を 向く。窓口の 方を 見る）。行の z と、長いすの x。 */
export const BENCH_ROWS = [-0.4, 0.9, 2.2] as const;
export const BENCH_XS = [-3.6, 0.6] as const;
export const BENCH_LEN = 2.6;
export const SEAT_H = 0.44;
/** 自分が すわる 所（1列目の 左の 長いすの 右の はし）。 */
export const MY_SEAT: V3 = [-2.75, 0, BENCH_ROWS[0]];

export const YAKUSHO_WALK: Rect[] = [{ minX: -6.75, maxX: 6.75, minZ: -3.0, maxZ: 4.8 }];
export const YAKUSHO_BLOCKS: Rect[] = [
  // カウンターと その おく
  { minX: -7, maxX: 7, minZ: -5, maxZ: COUNTER_FRONT_Z + 0.05 },
  // 番号札の 機械
  {
    minX: HAKKEN_POS[0] - 0.35,
    maxX: HAKKEN_POS[0] + 0.35,
    minZ: HAKKEN_POS[2] - 0.3,
    maxZ: HAKKEN_POS[2] + 0.3,
  },
  // 案内板
  {
    minX: ANNAI_POS[0] - 0.7,
    maxX: ANNAI_POS[0] + 0.7,
    minZ: ANNAI_POS[2] - 0.25,
    maxZ: ANNAI_POS[2] + 0.25,
  },
  // 申請書の 台
  { minX: -7, maxX: DESK_X + 0.45, minZ: DESK_Z0, maxZ: DESK_Z1 },
  // 受付
  { minX: 5.6, maxX: 7, minZ: 1.6, maxZ: 3.4 },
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
const WALL = "#fbf7ee";
const FLOOR = "#f3eee3";
const WOOD = "#e0c096";
const WOOD_DARK = "#b99064";
const STEEL = "#e6eaec";
const DARK = "#3b4350";
const PAPER = "#ffffff";
export const NAVY = "#2f5d8a";
export const TEAL = "#2c8a86";
export const ORANGE = "#c46a2a";
export const PURPLE = "#7a5bc7";
const SEAT = "#4f86c6";

// ── カウンター ──
function counters(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const len = ROOM_W - 0.2;
  // 客の 側の 低い かべと 天板（長い 1本）
  parts.push(
    block(len, COUNTER_Y - 0.04, 0.7, WOOD, { pos: [0, 0, COUNTER_Z] }),
    box(len + 0.04, 0.04, 0.78, "#f4ead8", { pos: [0, COUNTER_Y - 0.02, COUNTER_Z + 0.02] }),
    box(len, 0.1, 0.02, WOOD_DARK, { pos: [0, 0.05, COUNTER_FRONT_Z + 0.01] }),
  );
  // 窓口の 間の しきり（すりガラスの 色の 板）と、窓口ごとの 小物
  const edges = [-6.6, -4.6, -2.6, -0.6, 2.4, 4.4, 6.6];
  for (const x of edges)
    parts.push(
      box(0.025, 0.55, 0.6, "#e8f3f8", { pos: [x, COUNTER_Y + 0.27, COUNTER_Z] }),
      box(0.06, 0.03, 0.62, STEEL, { pos: [x, COUNTER_Y + 0.56, COUNTER_Z] }),
    );
  WINDOW_X.forEach((x, i) => {
    // 窓口の 人の パソコンの 画面（おくを 向く。人の 左に 置き、横から 見ても 顔を かくさない）・小さい ベル・書類の トレー
    parts.push(
      box(0.46, 0.3, 0.03, "#2a2d33", { pos: [x - 0.6, COUNTER_Y + 0.3, COUNTER_Z - 0.2] }),
      cyl(0.02, 0.15, DARK, { pos: [x - 0.6, COUNTER_Y + 0.08, COUNTER_Z - 0.23] }),
      box(0.36, 0.025, 0.26, "#e9edf1", { pos: [x - 0.35, COUNTER_Y + 0.012, COUNTER_Z + 0.12] }),
      cyl(0.035, 0.04, "#d9b44a", { pos: [x + 0.62, COUNTER_Y + 0.02, COUNTER_Z + 0.22] }, 10),
    );
    // 窓口の 番号の 札を 下げる 金具
    parts.push(cyl(0.006, 0.55, STEEL, { pos: [x, WALL_H - 0.28, COUNTER_Z + 0.25] }));
    // 1〜3番の 前には 客の いす（すわって 話す 窓口）
    if (i < 3) parts.push(...stool([x, 0, COUNTER_FRONT_Z + 0.42]));
  });
  return parts;
}

/** 客の まるい いす（銀行の 窓口でも 使う）。y は すわる 所の 高さ（人が すわる ときは 0.2。体に めりこまない）。 */
export function stool(p: V3, seat = SEAT, y = 0.47): THREE.BufferGeometry[] {
  return [
    cyl(0.2, 0.06, seat, { pos: [p[0], y, p[2]] }, 14),
    cyl(0.025, y - 0.03, STEEL, { pos: [p[0], (y - 0.03) / 2, p[2]] }),
    cyl(0.18, 0.02, STEEL, { pos: [p[0], 0.01, p[2]] }, 12),
  ];
}

/** おくの 事務の たな 1つ（下の まん中が 原点。+z を 向く）。だんごとに ファイル・箱・植木を まぜる。銀行でも 使う。 */
export function officeShelf(w: number, rows: number, seed: number, frame = "#fffdf8") {
  const step = 0.55;
  const h = rows * step + 0.08;
  const parts: THREE.BufferGeometry[] = [
    box(w, h, 0.03, "#e9e2d4", { pos: [0, h / 2, -0.2], surf: null }),
    ...[-1, 1].map((s) => box(0.04, h, 0.42, frame, { pos: [s * (w / 2 - 0.02), h / 2, 0] })),
    ...Array.from({ length: rows + 1 }, (_, r) =>
      box(w, 0.04, 0.42, frame, { pos: [0, 0.04 + r * step, 0] }),
    ),
  ];
  for (let r = 0; r < rows; r += 1) {
    const y = 0.06 + r * step;
    const k = seed * 3 + r;
    // 1だんだけ 半分を 書類の 箱と 植木に する
    const mix = r === seed % rows;
    const bw = mix ? w * 0.52 : w - 0.1;
    parts.push(...put([binders(bw, 0.42, k)], [mix ? -(w - 0.1 - bw) / 2 : 0, y, 0.12]));
    if (!mix) continue;
    const x0 = w / 2 - 0.2;
    if (seed % 2)
      parts.push(
        cyl(0.07, 0.12, "#fffaf0", { pos: [x0 - 0.12, y + 0.06, 0.05] }, 12),
        ...[-0.7, 0, 0.7].map((a) =>
          box(0.05, 0.26, 0.02, a ? "#7cc06a" : "#5fae62", {
            pos: [x0 - 0.12 - a * 0.11, y + 0.23, 0.05],
            rot: [0, a, a],
            surf: "leaf",
          }),
        ),
      );
    else
      parts.push(
        block(0.32, 0.18, 0.28, "#e3c398", { pos: [x0 - 0.1, y, 0.02] }),
        block(0.3, 0.16, 0.26, "#9cc9dd", { pos: [x0 - 0.12, y + 0.185, 0.02], surf: null }),
        box(0.12, 0.05, 0.01, "#ffffff", { pos: [x0 - 0.1, y + 0.1, 0.165] }),
        box(0.12, 0.05, 0.01, "#ffffff", { pos: [x0 - 0.12, y + 0.27, 0.155] }),
      );
  }
  return parts;
}

/** カウンターの おく（ファイルの たなと、窓口の 人が 立つ 台）。 */
function backOffice(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i += 1)
    parts.push(...put(officeShelf(2.0, 3, i), [-6 + i * 2.4, 0, -4.78]));
  parts.push(block(13.6, CLERK_Y, 0.62, "#e3c398", { pos: [0, 0, CLERK_Z - 0.02] }));
  return parts;
}

// ── 番号札の 機械 ──
export function hakkenGeometry(): THREE.BufferGeometry {
  const [x, , z] = HAKKEN_POS;
  return merge([
    block(0.52, 1.05, 0.4, "#f3f5f7", { pos: [x, 0, z] }),
    block(0.56, 0.06, 0.44, NAVY, { pos: [x, 0, z] }),
    // 画面の まわり（ななめ）
    box(0.5, 0.36, 0.06, "#2a2d33", { pos: [x, 1.2, z + 0.05], rot: [-0.35, 0, 0] }),
    block(0.52, 0.12, 0.3, "#f3f5f7", { pos: [x, 1.02, z] }),
    // 番号札が 出る 口
    box(0.2, 0.03, 0.02, DARK, { pos: [x, 0.86, z + 0.205] }),
    box(0.3, 0.04, 0.04, NAVY, { pos: [x, 0.95, z + 0.2] }),
    // 上の 札を 立てる 柱
    cyl(0.018, 0.75, STEEL, { pos: [x - 0.22, 1.7, z - 0.12] }),
    cyl(0.018, 0.75, STEEL, { pos: [x + 0.22, 1.7, z - 0.12] }),
  ]);
}

// ── 案内板 ──
function annaiStand(): THREE.BufferGeometry[] {
  const [x, , z] = ANNAI_POS;
  return [
    box(1.34, 1.24, 0.05, NAVY, { pos: [x, 1.32, z - 0.03] }),
    cyl(0.025, 0.72, STEEL, { pos: [x - 0.5, 0.36, z - 0.03] }),
    cyl(0.025, 0.72, STEEL, { pos: [x + 0.5, 0.36, z - 0.03] }),
    box(1.2, 0.04, 0.4, STEEL, { pos: [x, 0.02, z - 0.03] }),
  ];
}

// ── 申請書を 書く 台 ──
function writingDesk(): THREE.BufferGeometry[] {
  const len = DESK_Z1 - DESK_Z0;
  const zc = (DESK_Z0 + DESK_Z1) / 2;
  const parts: THREE.BufferGeometry[] = [
    block(0.6, DESK_Y - 0.05, len, WOOD, { pos: [DESK_X + 0.05, 0, zc] }),
    box(0.66, 0.05, len + 0.04, "#f4ead8", { pos: [DESK_X + 0.08, DESK_Y - 0.02, zc] }),
    // おくの 低い 板（紙の 入れ物）
    box(0.12, 0.3, len, WOOD_DARK, { pos: [DESK_X - 0.2, DESK_Y + 0.15, zc] }),
  ];
  // 申請書の 入れ物（3つ）・ボールペン（くさり つき）・置いて ある 紙
  for (let i = 0; i < 3; i += 1) {
    const z = DESK_Z0 + 0.6 + i * 1.1;
    parts.push(
      box(0.08, 0.22, 0.3, "#f7f7f2", { pos: [DESK_X - 0.12, DESK_Y + 0.3, z] }),
      box(0.012, 0.18, 0.26, PAPER, { pos: [DESK_X - 0.08, DESK_Y + 0.33, z] }),
      cyl(0.008, 0.15, NAVY, { pos: [DESK_X + 0.2, DESK_Y + 0.01, z + 0.3], rot: [0, 0, 1.5] }),
    );
  }
  return parts;
}

// ── 待つ 長いす ──
/** 待つ 長いす（銀行でも 色を 変えて 使う）。 */
export function bench(x: number, z: number, seat = SEAT): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [
    box(BENCH_LEN, 0.04, 0.06, STEEL, { pos: [x, SEAT_H - 0.08, z] }),
    box(BENCH_LEN, 0.04, 0.06, STEEL, { pos: [x, 0.55, z + 0.26] }),
  ];
  for (const s of [-1, 1]) {
    const lx = x + s * (BENCH_LEN / 2 - 0.15);
    parts.push(
      box(0.05, SEAT_H - 0.06, 0.05, STEEL, { pos: [lx, (SEAT_H - 0.06) / 2, z - 0.15] }),
      box(0.05, 0.8, 0.05, STEEL, { pos: [lx, 0.4, z + 0.24] }),
      box(0.05, 0.03, 0.5, STEEL, { pos: [lx, 0.015, z + 0.04] }),
    );
  }
  // 1人ぶんずつ 分かれた 青い 座面と せもたれ
  const n = 4;
  const w = BENCH_LEN / n;
  for (let i = 0; i < n; i += 1) {
    const sx = x - BENCH_LEN / 2 + w / 2 + i * w;
    parts.push(
      box(w - 0.05, 0.07, 0.44, seat, { pos: [sx, SEAT_H - 0.03, z] }),
      box(w - 0.05, 0.4, 0.06, seat, { pos: [sx, SEAT_H + 0.26, z + 0.25], rot: [-0.12, 0, 0] }),
    );
  }
  return parts;
}

// ── 受付（入口の 右） ──
function reception(): THREE.BufferGeometry[] {
  return [
    block(0.6, 0.95, 1.6, WOOD, { pos: [6.0, 0, 2.5] }),
    box(0.66, 0.04, 1.66, "#f4ead8", { pos: [6.0, 0.95, 2.5] }),
    box(0.02, 0.12, 1.6, NAVY, { pos: [5.69, 0.78, 2.5] }),
    // 受付の 札の 白い ふち（うらから 見ても 札に 見える）と、白い 丸の しるし
    ...[-1, 1].flatMap((s) => [
      box(0.03, 0.02, 0.74, "#ffffff", { pos: [5.7, 1.25 + s * 0.135, 2.5] }),
      box(0.03, 0.27, 0.02, "#ffffff", { pos: [5.7, 1.25, 2.5 + s * 0.36] }),
    ]),
    ...[-0.12, 0, 0.12].map((d) =>
      cyl(0.03, 0.006, "#ffffff", { pos: [5.713, 1.25, 2.5 + d], rot: [0, 0, Math.PI / 2] }, 14),
    ),
  ];
}

// ── 入口・窓 ──
function front(): THREE.BufferGeometry[] {
  const z = FRONT_Z - 0.05;
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.6, 0.2, WALL, { pos: [0, 2.9, FRONT_Z + 0.1] }),
    box(ROOM_W, 0.08, 0.09, STEEL, { pos: [0, 2.6, z] }),
    box(ROOM_W - 2.2, 0.3, 0.06, "#ece6da", { pos: [-1.1, 0.15, z] }),
    box(1.86, 0.12, 0.12, "#aab3bd", { pos: [DOOR_X, 2.27, z - 0.02] }),
    // 入口の マット
    ...doorMat(DOOR_X, 4.35, 1.8, 1.0, "#6f94b8"),
  ];
  for (const x of [-6.97, -4.6, -2.2, 0.2, 2.6, DOOR_X - 0.95, DOOR_X + 0.95, 6.97])
    parts.push(box(0.07, 2.6, 0.08, STEEL, { pos: [x, 1.3, z] }));
  return parts;
}

/** かべの 字の 無い ポスター・時計の 台・植木の 鉢。 */
function wallThings(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  // 右の かべの ポスター（-x を 向く）
  for (const [z, cell] of [
    [-0.8, 6],
    [0.2, 7],
    [1.2, 4],
  ] as const)
    parts.push(...put(civicPoster(0.72, 0.96, cell), [6.97, 1.6, z], -Math.PI / 2));
  // 左の かべの 上の ポスター（+x を 向く。台の 上は あける）
  for (const [z, cell] of [
    [-1.7, 5],
    [-0.7, 1],
  ] as const)
    parts.push(...put(civicPoster(0.72, 0.96, cell), [-6.97, 1.65, z], Math.PI / 2));
  return parts;
}

/** 区役所の 形（床・かべ・天井・カウンター・台・長いす・入口。1つに まとめる）。 */
export function roomGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    box(ROOM_W, 0.1, ROOM_D, FLOOR, { pos: [0, -0.05, 0], surf: "stone" }),
    box(ROOM_W, 0.1, ROOM_D, "#ffffff", { pos: [0, WALL_H + 0.05, 0], surf: null }),
    box(ROOM_W, WALL_H, 0.2, WALL, { pos: [0, WALL_H / 2, -5.1] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [-7.1, WALL_H / 2, 0] }),
    box(0.2, WALL_H, ROOM_D, WALL, { pos: [7.1, WALL_H / 2, 0] }),
    // かべの 下の 木の 帯
    box(0.02, 0.12, ROOM_D, WOOD_DARK, { pos: [-6.99, 0.06, 0] }),
    box(0.02, 0.12, ROOM_D, WOOD_DARK, { pos: [6.99, 0.06, 0] }),
    // 窓口の 前の 床の 色の 帯（ここで 待つ）
    box(ROOM_W - 0.4, 0.004, 0.5, "#d6e4ef", { pos: [0, 0.003, COUNTER_FRONT_Z + 0.35] }),
  ];
  // 天井から 下げる 札の 金具（呼び出しの 画面・窓口の グループの 札）
  for (const [x, z, w] of [
    [CALL_POS[0], CALL_POS[2], 1.6],
    [-3.6, -3.0, 5.2],
    [2.4, -3.0, 3.0],
    [5.6, -3.0, 1.4],
  ] as const)
    parts.push(
      cyl(0.006, 0.5, STEEL, { pos: [x - w / 2 + 0.1, WALL_H - 0.25, z] }),
      cyl(0.006, 0.5, STEEL, { pos: [x + w / 2 - 0.1, WALL_H - 0.25, z] }),
    );
  parts.push(
    ...counters(),
    ...backOffice(),
    ...annaiStand(),
    ...writingDesk(),
    ...BENCH_ROWS.flatMap((z) => BENCH_XS.flatMap((x) => bench(x, z))),
    ...reception(),
    ...front(),
    ...wallThings(),
  );
  return mergeArt(parts);
}

/** 光る 部品（天井の 明かり）。 */
export function lightGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const z of [-2.2, 0.6, 3.2])
    for (const x of [-4.5, 0, 4.5])
      parts.push(box(2.2, 0.03, 0.26, "#ffffff", { pos: [x, WALL_H - 0.015, z] }));
  return merge(parts);
}

/** 在留カード（立てる 台つき。カードの 前は +z）。 */
export function cardStandGeometry(w: number, h: number): THREE.BufferGeometry {
  return merge([
    box(w + 0.04, 0.015, 0.12, "#dfe7ee", { pos: [0, 0.0075, 0.01] }),
    box(w + 0.02, h + 0.02, 0.006, "#e9eef3", { pos: [0, h / 2 + 0.01, -0.01] }),
  ]);
}

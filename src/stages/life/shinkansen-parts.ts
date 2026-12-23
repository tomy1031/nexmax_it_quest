import * as THREE from "three";
import { block, box, cyl, merge } from "@/factory/kit";
import type { Rect, V3 } from "@/three/layout";

/**
 * 新幹線（東京へ 出張。docs/design/25_生活のステージ2.md §4）の 形。改札・ホーム・車内の 3つの 場面で 使う。
 * 本物の 車両や 駅の 写しでは なく、読む 所（切符・号車・席の 札）が 分かる 大きさに した。
 */
const STEEL = "#aeb8c2";
const NAVY = "#1d3a6b";

// ── 改札（x: -5 …… 5／z: -5（おく）…… 4。改札機は z = 0） ──
export const KA_W = 10;
export const KA_BACK = -5;
export const KA_FRONT = 4.2;
export const KA_GATES = [-1.95, -0.65, 0.65, 1.95] as const;
export const KA_WALK: Rect[] = [
  { minX: -4.6, maxX: 4.6, minZ: 1.15, maxZ: 3.8 },
  { minX: -0.3, maxX: 0.3, minZ: -1.3, maxZ: 1.3 },
  { minX: -4.6, maxX: 4.6, minZ: -4.0, maxZ: -1.15 },
];
export const NORIBA: V3 = [0, 0, -4.4];

export function kaisatsuGeometry(): THREE.BufferGeometry {
  const depth = KA_FRONT - KA_BACK;
  const mid = (KA_FRONT + KA_BACK) / 2;
  const p: THREE.BufferGeometry[] = [
    box(KA_W, 0.1, depth, "#dfe2e6", { pos: [0, -0.05, mid] }),
    box(0.4, 0.006, depth, "#f0c63c", { pos: [-1.3, 0.003, mid] }),
    box(KA_W, 3.4, 0.12, "#eef1f4", { pos: [0, 1.7, KA_BACK - 0.06] }),
    ...[-1, 1].map((s) =>
      box(0.12, 3.4, depth, "#e6eaee", { pos: [s * (KA_W / 2 + 0.06), 1.7, mid] }),
    ),
    box(KA_W, 0.22, 0.02, NAVY, { pos: [0, 2.95, KA_BACK + 0.01] }),
    // 改札機
    ...KA_GATES.flatMap((x) => [
      block(0.3, 0.98, 1.9, "#e8ecf0", { pos: [x, 0, 0] }),
      box(0.32, 0.03, 1.92, "#2d6fb7", { pos: [x, 0.99, 0] }),
      box(0.16, 0.012, 0.22, "#2a2d33", { pos: [x, 1.01, 0.74] }),
      box(0.16, 0.012, 0.22, "#2a2d33", { pos: [x, 1.01, -0.74] }),
      box(0.302, 0.12, 0.3, "#5bc48a", { pos: [x, 0.7, 0.72] }),
    ]),
    // 改札の わきの さく
    ...[-1, 1].flatMap((s) => [
      box(2.6, 0.05, 0.05, STEEL, { pos: [s * 3.5, 1.0, 0] }),
      box(2.6, 0.7, 0.03, "#cfe0ea", { pos: [s * 3.5, 0.55, 0] }),
      ...[2.2, 3.5, 4.8].map((x) => box(0.05, 1.0, 0.05, STEEL, { pos: [s * x, 0.5, 0] })),
    ]),
    // ホームへの 階段の 口（おくの かべ）
    box(2.6, 2.2, 0.04, "#8fa3b5", { pos: [0, 1.1, KA_BACK + 0.03] }),
    ...Array.from({ length: 7 }, (_, i) =>
      box(2.5, 0.16, 0.05 + i * 0.03, i % 2 ? "#cdd5dc" : "#b9c3cc", {
        pos: [0, 0.08 + i * 0.16, KA_BACK + 0.34 - i * 0.03],
      }),
    ),
    ...[-1.35, 1.35].map((x) => box(0.12, 2.3, 0.4, NAVY, { pos: [x, 1.15, KA_BACK + 0.2] })),
    box(2.82, 0.14, 0.4, NAVY, { pos: [0, 2.3, KA_BACK + 0.2] }),
  ];
  return merge(p);
}

/** 切符 1枚（うすい 青い 紙）。 */
export function ticketGeometry(): THREE.BufferGeometry {
  return merge([
    box(0.085, 0.004, 0.057, "#d5ecf2"),
    box(0.06, 0.005, 0.008, "#2a2d33", { pos: [0, 0, -0.012] }),
    box(0.045, 0.005, 0.006, "#5b6673", { pos: [0, 0, 0.004] }),
  ]);
}

// ── ホーム（電車は 左（-x）に 止まって いる） ──
export const HO_W = 6.4;
export const HO_LEN = 26;
export const TRAIN_X = -3.35;
/** 号車の ドア。z は 大きい ほど うしろの 号車。 */
export const DOORS = [
  { no: 11, z: 6 },
  { no: 12, z: 0 },
  { no: 13, z: -6 },
] as const;
export const HO_WALK: Rect[] = [{ minX: -2.7, maxX: 2.8, minZ: -9, maxZ: 9 }];
export const HO_BLOCKS: Rect[] = [
  { minX: 1.35, maxX: 2.05, minZ: 2.4, maxZ: 4.4 },
  { minX: 1.5, maxX: 1.9, minZ: -3.2, maxZ: -2.8 },
  { minX: 1.5, maxX: 1.9, minZ: 6.8, maxZ: 7.2 },
];

export function homeGeometry(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [
    box(HO_W, 0.9, HO_LEN, "#d3d6d8", { pos: [0.1, -0.45, 0] }),
    box(0.42, 0.012, HO_LEN, "#f0c63c", { pos: [-2.35, 0.004, 0] }),
    box(0.12, 0.014, HO_LEN, "#ffffff", { pos: [-2.95, 0.004, 0] }),
    // 線路
    box(3.8, 0.1, HO_LEN, "#8a8378", { pos: [-5.0, -1.2, 0] }),
    // 屋根（電車の 上は あける。カメラの じゃまに ならない ように 細い はりだけ）
    ...[-9, -3, 3, 9].map((z) => box(HO_W, 0.12, 0.16, "#c3ccd4", { pos: [0.1, 3.3, z] })),
    ...[-3, 7].map((z) => cyl(0.13, 3.3, "#dfe5ea", { pos: [1.7, 1.65, z] }, 14)),
    // 右の かべ（となりの ホームの 向こう）
    box(0.1, 1.1, HO_LEN, "#cfd8df", { pos: [3.25, 0.55, 0] }),
    // 車両（白い 車体と 青い 線・黒い 窓）
    box(2.6, 2.75, HO_LEN, "#f7f9fb", { pos: [TRAIN_X - 1.3, 0.85, 0] }),
    box(2.3, 0.5, HO_LEN, "#eef2f5", { pos: [TRAIN_X - 1.3, 2.4, 0] }),
    box(0.02, 0.16, HO_LEN, "#1f4fa3", { pos: [TRAIN_X + 0.004, 0.92, 0] }),
    box(0.02, 0.05, HO_LEN, "#1f4fa3", { pos: [TRAIN_X + 0.004, 0.76, 0] }),
    // 号車の あいだ
    ...[-3, 3, -9, 9].map((z) =>
      box(0.03, 2.9, 0.12, "#5b6673", { pos: [TRAIN_X + 0.005, 0.9, z] }),
    ),
    // 窓
    ...DOORS.flatMap(({ z }) =>
      [-2.3, -1.6, 1.3, 2.0].map((d) =>
        box(0.03, 0.46, 0.5, "#27364a", { pos: [TRAIN_X + 0.006, 1.42, z + d] }),
      ),
    ),
    // ドア（開いて いる。中は 明るい）
    ...DOORS.flatMap(({ z }) => [
      box(0.03, 2.0, 0.95, "#fff1cf", { pos: [TRAIN_X + 0.012, 1.0, z] }),
      box(0.05, 2.06, 0.05, STEEL, { pos: [TRAIN_X + 0.02, 1.02, z - 0.5] }),
      box(0.05, 2.06, 0.05, STEEL, { pos: [TRAIN_X + 0.02, 1.02, z + 0.5] }),
      box(0.05, 0.05, 1.05, STEEL, { pos: [TRAIN_X + 0.02, 2.04, z] }),
      // ならぶ 所の 線
      box(0.9, 0.013, 0.05, "#2d6fb7", { pos: [-2.05, 0.005, z - 0.45] }),
      box(0.9, 0.013, 0.05, "#2d6fb7", { pos: [-2.05, 0.005, z + 0.45] }),
    ]),
  ];
  return merge(p);
}

// ── 車内（前は -z。左（-x）が D・E 席＝富士山の 方、右（+x）が A・B・C 席＝海の 方） ──
export const SEAT_ROWS = [3, 4, 5, 6, 7] as const;
export const SEAT_X: Record<string, number> = { E: -1.32, D: -0.86, C: 0.24, B: 0.7, A: 1.16 };
export const AISLE_X = -0.31;
export const seatZ = (row: number): number => (row - 5) * 1.05;
export const SH_LEFT = -1.66;
export const SH_RIGHT = 1.5;
export const SH_BACK = 3.9;
export const SH_FRONT = -3.6;
export const SH_WALK: Rect[] = [
  { minX: AISLE_X - 0.1, maxX: AISLE_X + 0.1, minZ: -3.0, maxZ: 3.6 },
];
/** だれかが すわって いる 席。 */
export const TAKEN = ["3A", "3D", "4B", "6C", "7E", "6A"] as const;
export const MY_SEAT = "5E";

export function shanaiGeometry(): THREE.BufferGeometry {
  const len = SH_BACK - SH_FRONT;
  const mid = (SH_BACK + SH_FRONT) / 2;
  const w = SH_RIGHT - SH_LEFT;
  const cx = (SH_RIGHT + SH_LEFT) / 2;
  const p: THREE.BufferGeometry[] = [
    box(w, 0.1, len, "#8d98a6", { pos: [cx, -0.05, mid] }),
    box(0.46, 0.006, len, "#6f7b8a", { pos: [AISLE_X, 0.003, mid] }),
    // かべ（窓の 下・上）と 荷物の たな
    ...[SH_LEFT - 0.03, SH_RIGHT + 0.03].flatMap((x, i) => {
      const s = i ? -1 : 1;
      return [
        box(0.06, 0.82, len, "#eef1f3", { pos: [x, 0.41, mid] }),
        box(0.06, 0.95, len, "#f6f8f9", { pos: [x, 1.92, mid] }),
        box(0.36, 0.04, len, "#dfe5ea", { pos: [x + s * 0.2, 1.62, mid] }),
        box(0.03, 0.07, len, "#aeb8c2", { pos: [x + s * 0.38, 1.64, mid] }),
        ...[3, 4, 5, 6, 7, 8].map((r) =>
          box(0.07, 0.64, 0.14, "#eef1f3", { pos: [x, 1.13, seatZ(r) - 0.55] }),
        ),
      ];
    }),
    // 前と うしろの かべ・デッキの 戸
    ...[SH_FRONT, SH_BACK].flatMap((z, i) => {
      const s = i ? -1 : 1;
      return [
        box(w, 2.4, 0.06, "#e6ebef", { pos: [cx, 1.2, z] }),
        box(0.78, 1.86, 0.02, "#b9cfdb", { pos: [AISLE_X, 0.93, z + s * 0.04] }),
        box(0.05, 1.9, 0.04, "#8d98a6", { pos: [AISLE_X - 0.42, 0.95, z + s * 0.04] }),
        box(0.05, 1.9, 0.04, "#8d98a6", { pos: [AISLE_X + 0.42, 0.95, z + s * 0.04] }),
      ];
    }),
    // 天井と 明かり
    box(w, 0.06, len, "#f3f5f7", { pos: [cx, 2.42, mid] }),
    ...[-1, 1].map((s) =>
      box(0.16, 0.03, len - 0.4, "#fff6dc", { pos: [cx + s * 0.62, 2.38, mid] }),
    ),
    // 席（青い いす・白い まくら）
    ...SEAT_ROWS.flatMap((r) =>
      Object.values(SEAT_X).flatMap((x) => {
        const z = seatZ(r);
        return [
          block(0.4, 0.14, 0.42, "#3f6fae", { pos: [x, 0.28, z] }),
          block(0.4, 0.62, 0.1, "#35619b", { pos: [x, 0.36, z + 0.26], rot: [0.1, 0, 0] }),
          box(0.28, 0.16, 0.115, "#f2f5f8", { pos: [x, 0.88, z + 0.3], rot: [0.1, 0, 0] }),
          block(0.3, 0.28, 0.24, "#56616e", { pos: [x, 0, z + 0.02] }),
          box(0.03, 0.05, 0.36, "#2b4c7a", { pos: [x - 0.21, 0.52, z] }),
          box(0.03, 0.05, 0.36, "#2b4c7a", { pos: [x + 0.21, 0.52, z] }),
        ];
      }),
    ),
  ];
  return merge(p);
}

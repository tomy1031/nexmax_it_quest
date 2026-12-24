import * as THREE from "three";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import { wainscot } from "@/factory/room-finish";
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
/** 見える 部屋の 手前の はしと、天井の 高さ。 */
export const KA_VIEW = 6.4;
export const KA_H = 3.5;
/** 天井の 明かり。 */
export const KA_LAMPS: [number, number][] = [-2.7, 0, 2.7].flatMap((x) =>
  [-3.2, 0.1, 3.4].map((z) => [x, z] as [number, number]),
);
const KA_PANEL = { h: 0.98, face: "#e9d3b2", rib: "#d9b98f", cap: "#b98b58", gap: 0.3 };
export const KA_GATES = [-1.95, -0.65, 0.65, 1.95] as const;
export const KA_WALK: Rect[] = [
  { minX: -4.6, maxX: 4.6, minZ: 1.15, maxZ: 3.8 },
  { minX: -0.3, maxX: 0.3, minZ: -1.3, maxZ: 1.3 },
  { minX: -4.6, maxX: 4.6, minZ: -4.0, maxZ: -1.15 },
];
export const NORIBA: V3 = [0, 0, -4.4];

export function kaisatsuGeometry(): THREE.BufferGeometry {
  // カメラは 歩ける 所の 少し うしろまで さがる ので、部屋は 手前へ 長く 見せる
  const depth = KA_VIEW - KA_BACK;
  const mid = (KA_VIEW + KA_BACK) / 2;
  const p: THREE.BufferGeometry[] = [
    box(KA_W, 0.1, depth, "#ece6dc", { pos: [0, -0.05, mid] }),
    box(KA_W, KA_H, 0.12, "#fbf6ec", { pos: [0, KA_H / 2, KA_BACK - 0.06] }),
    ...[-1, 1].flatMap((s) => [
      box(0.12, KA_H, depth, "#f7f0e4", { pos: [s * (KA_W / 2 + 0.06), KA_H / 2, mid] }),
      // かべの はしら（石）
      ...[-3.4, 1.4, 4.6].flatMap((z) => [
        box(0.26, KA_H, 0.5, "#e6d9c6", { pos: [s * (KA_W / 2 - 0.1), KA_H / 2, z] }),
        box(0.3, 0.1, 0.54, "#c9a878", { pos: [s * (KA_W / 2 - 0.1), 0.95, z] }),
      ]),
      ...wainscot("z", (s * KA_W) / 2, KA_BACK, KA_VIEW, s > 0 ? -1 : 1, KA_PANEL),
    ]),
    ...wainscot("x", KA_BACK, -KA_W / 2, -1.42, 1, KA_PANEL),
    ...wainscot("x", KA_BACK, 1.42, KA_W / 2, 1, KA_PANEL),
    // 天井（木の 板の れつと 明かり）
    box(KA_W, 0.1, depth, "#fffaf1", { pos: [0, KA_H + 0.05, mid] }),
    ...Array.from({ length: 11 }, (_, i) =>
      box(0.2, 0.09, depth, "#d9ab78", { pos: [-4.5 + i * 0.9, KA_H - 0.05, mid] }),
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
    box(2.6, 2.2, 0.04, "#dff1fb", { pos: [0, 1.1, KA_BACK + 0.03] }),
    // 階段の 上の 明るい 空と 手すり
    box(2.6, 0.7, 0.03, "#fff6da", { pos: [0, 1.5, KA_BACK + 0.04] }),
    ...[-1.1, 1.1].map((x) =>
      box(0.05, 0.05, 0.4, "#c9a878", { pos: [x, 1.35, KA_BACK + 0.24], rot: [0.5, 0, 0] }),
    ),
    ...Array.from({ length: 7 }, (_, i) =>
      box(2.5, 0.16, 0.05 + i * 0.03, i % 2 ? "#efe4d2" : "#d9c9b0", {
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
/** 目に 見える ホームと 電車の 長さ（歩ける 所より ずっと 長い）。 */
const HO_VIEW = 64;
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

/**
 * 先頭の 車両（z = front の 方へ はなが のびる。本物の 形の 写しでは ない）。
 * 車体の 切り口を z に そって ならべて、面ごとに 色を 決める。
 */
function bulletTrain(x: number, front: number, back: number): THREE.BufferGeometry[] {
  const SEG = 16;
  // 切り口: [z, はば, 高さ, 下の 高さ]
  const cuts: [number, number, number, number][] = [
    [back, 1.4, 3.15, -0.72],
    [front - 9, 1.4, 3.15, -0.72],
    [front - 7.4, 1.4, 3.0, -0.72],
    [front - 5.8, 1.38, 2.5, -0.72],
    [front - 4.2, 1.34, 1.95, -0.72],
    [front - 2.6, 1.22, 1.5, -0.7],
    [front - 1.2, 0.98, 1.12, -0.64],
    [front - 0.3, 0.6, 0.72, -0.52],
    [front, 0.2, 0.3, -0.36],
  ];
  const at = (c: (typeof cuts)[number], k: number): V3 => {
    const a = -Math.PI / 2 + (k / SEG) * Math.PI * 2;
    const sq = (v: number) => Math.sign(v) * Math.abs(v) ** 0.5;
    return [x + sq(Math.cos(a)) * c[1], c[3] + (c[2] * (sq(Math.sin(a)) + 1)) / 2, c[0]];
  };
  const faces: Record<string, number[]> = {};
  for (let i = 0; i < cuts.length - 1; i += 1)
    for (let k = 0; k < SEG; k += 1) {
      const m = Math.min(k, SEG - 1 - k); // 0 = 下、7 = 上
      const color =
        m <= 1 ? "#5d6b7d" : m === 3 ? "#1f4fa3" : i === 3 && m >= 6 ? "#33465e" : "#fbfcfd";
      const [p0, p1, q0, q1] = [
        at(cuts[i]!, k),
        at(cuts[i]!, k + 1),
        at(cuts[i + 1]!, k),
        at(cuts[i + 1]!, k + 1),
      ];
      (faces[color] ??= []).push(...p0, ...p1, ...q1, ...p0, ...q1, ...q0);
    }
  const out = Object.entries(faces).map(([color, pts]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pts), 3));
    return paint(g, color);
  });
  // 横の 窓と 前の 明かり
  for (let z = back + 1; z < front - 10; z += 1.15)
    out.push(box(0.03, 0.42, 0.66, "#3c5878", { pos: [x - 1.4, 1.42, z] }));
  for (const s of [-1, 1])
    out.push(box(0.24, 0.12, 0.3, "#fff3c4", { pos: [x + s * 0.82, 0.62, front - 2.5] }));
  return out;
}

export function homeGeometry(): THREE.BufferGeometry {
  const body = TRAIN_X - 1.3;
  const p: THREE.BufferGeometry[] = [
    box(HO_W, 0.9, HO_VIEW, "#e7e1d6", { pos: [0.1, -0.45, 0] }),
    // 線路（じゃり・まくら木・レール）。左は 自分の 電車、右は となりの 電車
    ...[-5, 8.2].flatMap((x) => [
      box(5.2, 0.1, HO_VIEW, "#b3a595", { pos: [x, -1.25, 0] }),
      ...[-0.75, 0.75].map((d) => box(0.1, 0.12, HO_VIEW, "#8c8f98", { pos: [x + d, -1.08, 0] })),
    ]),
    // 屋根（ホームの 上だけ。うらに 木の 色の 板と 明かり）
    box(HO_W - 0.5, 0.16, HO_VIEW, "#f3f6f8", { pos: [0.35, 3.62, 0] }),
    box(0.14, 0.34, HO_VIEW, "#3f79b8", { pos: [-2.5, 3.6, 0] }),
    box(0.14, 0.34, HO_VIEW, "#3f79b8", { pos: [3.28, 3.6, 0] }),
    ...[-1.7, -0.6, 0.5, 1.6, 2.7].map((x) =>
      box(0.5, 0.05, HO_VIEW, "#f1dcbc", { pos: [x, 3.52, 0] }),
    ),
    ...[-27, -21, -15, -9, -3, 3, 9, 15, 21].map((z) =>
      box(HO_W - 0.6, 0.16, 0.18, "#d5dde4", { pos: [0.35, 3.42, z] }),
    ),
    ...[-23, -13, -3, 7, 17].flatMap((z) => [
      cyl(0.13, 3.5, "#f4f7f9", { pos: [1.7, 1.75, z] }, 14),
      cyl(0.17, 0.7, "#3f79b8", { pos: [1.7, 0.35, z] }, 14),
      cyl(0.18, 0.05, "#e2c48f", { pos: [1.7, 0.73, z] }, 14),
    ]),
    // 右の さく（すきとおった 板の 向こうに 町と となりの 電車が 見える）
    box(0.1, 0.42, HO_VIEW, "#e9edf0", { pos: [3.25, 0.21, 0] }),
    box(0.08, 0.06, HO_VIEW, "#c9a878", { pos: [3.25, 1.1, 0] }),
    ...Array.from({ length: 32 }, (_, i) =>
      box(0.05, 1.1, 0.06, "#b9c4ce", { pos: [3.25, 0.55, -31 + i * 2] }),
    ),
    // 車両（白い 車体・まるい 屋根・青い 線・こい 色の すそ）
    box(2.6, 2.42, HO_VIEW, "#fbfcfd", { pos: [body, 0.98, 0] }),
    box(2.5, 0.5, HO_VIEW, "#5d6b7d", { pos: [body, -0.46, 0] }),
    paint(new THREE.CylinderGeometry(1.3, 1.3, HO_VIEW, 18), "#f4f7f9")
      .rotateX(Math.PI / 2)
      .scale(1, 0.42, 1)
      .translate(body, 2.16, 0),
    box(0.02, 0.17, HO_VIEW, "#1f4fa3", { pos: [TRAIN_X + 0.004, 0.92, 0] }),
    box(0.02, 0.05, HO_VIEW, "#1f4fa3", { pos: [TRAIN_X + 0.004, 0.76, 0] }),
    box(0.02, 0.03, HO_VIEW, "#d9b45f", { pos: [TRAIN_X + 0.004, 1.06, 0] }),
    // となりの 電車（長い はなの 先頭の 車両）
    ...bulletTrain(8.2, 11, -36),
    // 号車の あいだ
    ...[-21, -15, -9, -3, 3, 9, 15, 21].map((z) =>
      box(0.03, 2.5, 0.12, "#7f8b9a", { pos: [TRAIN_X + 0.005, 0.9, z] }),
    ),
    // 窓
    ...[-24, -18, -12, -6, 0, 6, 12, 18].flatMap((z) =>
      [-2.3, -1.6, 1.3, 2.0].flatMap((d) => [
        box(0.02, 0.56, 0.6, "#dfe6ec", { pos: [TRAIN_X + 0.006, 1.42, z + d] }),
        box(0.03, 0.46, 0.5, "#3c5878", { pos: [TRAIN_X + 0.006, 1.42, z + d] }),
        box(0.032, 0.12, 0.5, "#ffe9b8", { pos: [TRAIN_X + 0.006, 1.57, z + d] }),
      ]),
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
    box(w, 0.1, len, "#a99a94", { pos: [cx, -0.05, mid] }),
    // かべ（窓の 下・上）と 荷物の たな
    ...[SH_LEFT - 0.03, SH_RIGHT + 0.03].flatMap((x, i) => {
      const s = i ? -1 : 1;
      return [
        box(0.06, 0.82, len, "#fbf3e6", { pos: [x, 0.41, mid] }),
        box(0.06, 0.95, len, "#fffaf2", { pos: [x, 1.92, mid] }),
        box(0.36, 0.04, len, "#dfe5ea", { pos: [x + s * 0.2, 1.62, mid] }),
        box(0.03, 0.07, len, "#aeb8c2", { pos: [x + s * 0.38, 1.64, mid] }),
        ...[3, 4, 5, 6, 7, 8].map((r) =>
          box(0.07, 0.64, 0.14, "#fbf3e6", { pos: [x, 1.13, seatZ(r) - 0.55] }),
        ),
        // 窓の ふち（木の 色）と、上に 上げた 日よけ
        box(0.09, 0.03, len, "#d3a878", { pos: [x + s * 0.01, 0.825, mid] }),
        box(0.09, 0.03, len, "#d3a878", { pos: [x + s * 0.01, 1.44, mid] }),
        box(0.03, 0.1, len, "#f1dfc4", { pos: [x + s * 0.02, 1.38, mid] }),
      ];
    }),
    // 前と うしろの かべ・デッキの 戸
    ...[SH_FRONT, SH_BACK].flatMap((z, i) => {
      const s = i ? -1 : 1;
      return [
        box(w, 2.4, 0.06, "#f3e4cc", { pos: [cx, 1.2, z] }),
        box(0.78, 1.86, 0.02, "#cfe6ef", { pos: [AISLE_X, 0.93, z + s * 0.04] }),
        box(0.05, 1.9, 0.04, "#b98b58", { pos: [AISLE_X - 0.42, 0.95, z + s * 0.04] }),
        box(0.05, 1.9, 0.04, "#b98b58", { pos: [AISLE_X + 0.42, 0.95, z + s * 0.04] }),
      ];
    }),
    // 天井と 明かり
    box(w, 0.06, len, "#fffaf1", { pos: [cx, 2.42, mid] }),
    box(0.62, 0.04, len, "#fffdf8", { pos: [cx, 2.39, mid] }),
    ...[-1, 1].map((s) =>
      box(0.16, 0.03, len - 0.4, "#fff6dc", { pos: [cx + s * 0.62, 2.38, mid] }),
    ),
    // 席（青い いす・白い まくら）
    ...SEAT_ROWS.flatMap((r) =>
      Object.values(SEAT_X).flatMap((x) => {
        const z = seatZ(r);
        return [
          block(0.4, 0.14, 0.42, "#4a7dc0", { pos: [x, 0.28, z] }),
          block(0.4, 0.62, 0.1, "#3f6fb0", { pos: [x, 0.36, z + 0.26], rot: [0.1, 0, 0] }),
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

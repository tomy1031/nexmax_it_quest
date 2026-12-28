import * as THREE from "three";
import { block, box, cyl, merge, paint, type PartOpts } from "@/factory/kit";
import { wainscot } from "@/factory/room-finish";
import { LightSheet, tone, woodCeiling } from "@/factory/station-finish";
import type { Rect, V3 } from "@/three/layout";

/**
 * 新幹線（東京へ 出張。docs/design/25_生活のステージ2.md §4）の 形。改札・ホーム・車内の 3つの 場面で 使う。
 * 本物の 車両や 駅の 写しでは なく、読む 所（切符・号車・席の 札）が 分かる 大きさに した。
 */
/** 模様の ない つるつるの 板（しっくいに しない 所）。 */
const slick = (w: number, h: number, d: number, c: string, o: PartOpts = {}) =>
  box(w, h, d, c, { surf: null, ...o });
/** 札や 案内板を 天井から つる 2本の 棒。 */
const hanger = (x: number, y: number, z: number, w: number, top: number) =>
  [-1, 1].map((s) => slick(0.03, top - y, 0.03, "#8796a5", { pos: [x + s * w, (top + y) / 2, z] }));

// ── 改札（x: -5 …… 5／z: -5（おく）…… 4。改札機は z = 0） ──
export const KA_W = 10;
export const KA_BACK = -5;
export const KA_FRONT = 4.2;
/** 見える 部屋の 手前の はしと、天井の 高さ。 */
export const KA_VIEW = 6.4;
export const KA_H = 3.5;
/** 天井の 長い 明かり（x）と、明かりから 木の 板の おわり までの はば。 */
export const KA_LAMPS = [-2.5, 2.5];
const KA_HALF = 2.5;
const KA_PANEL = { h: 0.98, face: "#f4e2c4", rib: "#e9cda3", cap: "#c99a66", gap: 0.3 };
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
    slick(KA_W, 0.1, depth, "#ece6dc", { pos: [0, -0.05, mid] }),
    slick(KA_W, KA_H, 0.12, "#fffaf0", { pos: [0, KA_H / 2, KA_BACK - 0.06] }),
    ...[-1, 1].flatMap((s) => [
      slick(0.12, KA_H, depth, "#fff9ee", { pos: [s * (KA_W / 2 + 0.06), KA_H / 2, mid] }),
      // かべの はしら（石）
      ...[-3.4, 1.4, 4.6].flatMap((z) => [
        box(0.26, KA_H, 0.5, "#efe4d3", {
          pos: [s * (KA_W / 2 - 0.1), KA_H / 2, z],
          surf: "stone",
        }),
        box(0.3, 0.1, 0.54, "#d5b07e", { pos: [s * (KA_W / 2 - 0.1), 0.95, z] }),
      ]),
      ...wainscot("z", (s * KA_W) / 2, KA_BACK, KA_VIEW, s > 0 ? -1 : 1, KA_PANEL),
    ]),
    ...wainscot("x", KA_BACK, -KA_W / 2, -1.42, 1, KA_PANEL),
    ...wainscot("x", KA_BACK, 1.42, KA_W / 2, 1, KA_PANEL),
    // 天井の 上（見える 面は kaisatsuCeiling）
    slick(KA_W, 0.1, depth, "#fffdf8", { pos: [0, KA_H + 0.12, mid] }),
    slick(KA_W, 0.16, 0.03, "#6fa3d8", { pos: [0, 2.98, KA_BACK + 0.01] }),
    // 上の 大きい 札の わくと つり棒
    slick(3.12, 0.6, 0.05, "#f4f7f9", { pos: [0, 2.85, -0.33], round: 0.02 }),
    ...hanger(0, 3.1, -0.33, 1.2, KA_H),
    // 改札機（丸い 白い 体・銀の 台・青い 上の ふち・光る 読みとり口）
    ...KA_GATES.flatMap((x) => [
      block(0.3, 0.92, 1.86, "#fbfcfc", { pos: [x, 0.06, 0], round: 0.07, surf: null }),
      block(0.24, 0.08, 1.74, "#8d9aa8", { pos: [x, 0, 0], round: 0 }),
      slick(0.306, 0.34, 1.3, "#dfe7ed", { pos: [x, 0.42, 0], round: 0.05 }),
      slick(0.31, 0.05, 1.8, "#3f86cf", { pos: [x, 0.9, 0], round: 0.024 }),
      ...[-1, 1].flatMap((s) => [
        cyl(0.085, 0.02, "#2f6fb8", { pos: [x, 0.985, s * 0.42] }, 20),
        cyl(0.066, 0.026, "#bfeaff", { pos: [x, 0.985, s * 0.42] }, 20),
        slick(0.17, 0.03, 0.2, "#33415a", { pos: [x, 0.985, s * 0.74], round: 0.012 }),
        slick(0.11, 0.034, 0.03, "#ffd977", { pos: [x, 0.986, s * 0.7], round: 0.01 }),
        // 進む 向きの 緑の しるし
        slick(0.316, 0.11, 0.2, "#4fc58d", { pos: [x, 0.68, s * 0.7], round: 0.03 }),
        slick(0.32, 0.03, 0.12, "#ffffff", { pos: [x, 0.68, s * 0.7], round: 0.01 }),
      ]),
    ]),
    // 改札の わきの さく（明るい 板と 木の 手すり）
    ...[-1, 1].flatMap((s) => [
      box(2.62, 0.06, 0.09, "#d9b382", { pos: [s * 3.5, 1.02, 0], round: 0.028 }),
      slick(2.5, 0.66, 0.03, "#dff0f7", { pos: [s * 3.5, 0.56, 0], round: 0.012 }),
      slick(2.5, 0.07, 0.034, "#f6fbfd", { pos: [s * 3.5, 0.72, 0] }),
      ...[2.2, 3.5, 4.8].map((x) => cyl(0.03, 1.0, "#eef2f4", { pos: [s * x, 0.5, 0] }, 12)),
      // みどりの 鉢
      block(0.42, 0.4, 0.42, "#fdfaf4", {
        pos: [s * 1.85, 0, KA_BACK + 0.42],
        round: 0.06,
        surf: null,
      }),
      ...[0, 1, 2, 3, 4].map((i) =>
        paint(
          new THREE.IcosahedronGeometry(0.2 - i * 0.012, 2),
          i % 2 ? "#9ed189" : "#83c07a",
          "leaf",
        ).translate(
          s * 1.85 + Math.sin(i * 2.4) * 0.11,
          0.55 + i * 0.085,
          KA_BACK + 0.42 + Math.cos(i * 2.4) * 0.1,
        ),
      ),
    ]),
    // ホームへの 階段の 口の わく（中の 絵は NORIBA_ART）
    ...[-1.36, 1.36].map((x) =>
      slick(0.13, 2.3, 0.4, "#3f79b8", { pos: [x, 1.15, KA_BACK + 0.2], round: 0.03 }),
    ),
    slick(2.86, 0.62, 0.36, "#3f79b8", { pos: [0, 2.42, KA_BACK + 0.2], round: 0.04 }),
    slick(2.5, 0.05, 0.3, "#f6d27a", { pos: [0, 0.025, KA_BACK + 0.24], round: 0.02 }),
  ];
  return merge(p);
}
/** 改札の 天井（白木の 細い 板と 長い 明かり）。 */
export const kaisatsuCeiling = (low: boolean): LightSheet =>
  woodCeiling(KA_W, KA_VIEW - KA_BACK, KA_H, low, "#dcb380", { xs: KA_LAMPS, half: KA_HALF });

/** 天井の 明かりが かべの 上に 落とす、あたたかい 光（うすく 足す）。 */
export function kaisatsuWash(): LightSheet {
  const L = new LightSheet();
  const [x, y0, y1] = [KA_W / 2 - 0.012, 1.25, KA_H];
  const a = [0, 0, 0.42, 0.42];
  const c = "#ffd79a";
  L.quad(
    [
      [-x, y0, KA_VIEW],
      [-x, y0, KA_BACK],
      [-x, y1, KA_BACK],
      [-x, y1, KA_VIEW],
    ],
    c,
    a,
  );
  L.quad(
    [
      [x, y0, KA_BACK],
      [x, y0, KA_VIEW],
      [x, y1, KA_VIEW],
      [x, y1, KA_BACK],
    ],
    c,
    a,
  );
  // 旅の 絵の うしろの かべを、丸く やわらかく てらす 明かり（ふちは 消える）
  const glow = (at: (u: number, y: number) => V3, w: number, h: number) => {
    const n = 16;
    const rings = [
      [0, 0.62],
      [0.45, 0.5],
      [0.75, 0.18],
      [1, 0],
    ] as const;
    const p = (r: number, i: number) => {
      const a = (i / n) * Math.PI * 2;
      return at(Math.cos(a) * r * w, 2.02 + Math.sin(a) * r * h);
    };
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < n; i++) {
        const [[r0, k0], [r1, k1]] = [rings[k]!, rings[k + 1]!];
        L.quad([p(r0, i), p(r1, i), p(r1, i + 1), p(r0, i + 1)], "#ffd694", [k0, k1, k1, k0]);
      }
  };
  glow((u, y) => [3.15 + u, y, KA_BACK + 0.022], 1.75, 0.95);
  for (const z of [-1.1, 0.2]) glow((u, y) => [-KA_W / 2 + 0.018, y, z - u], 0.72, 0.9);
  glow((u, y) => [KA_W / 2 - 0.018, y, 3 + u], 1.1, 0.9);
  return L;
}

/** 階段の 口の 絵（ホームへ 上る 明るい 階段）。 */
export const NORIBA_ART = [
  { at: [0, 1.12, KA_BACK + 0.03] as V3, size: [2.62, 2.2] as [number, number] },
];

/** 改札機の とびら 1まい（すける 桃色の 羽）。 */
export function flapGeometry(): THREE.BufferGeometry {
  return merge([
    slick(0.36, 0.4, 0.045, "#ffffff", { round: 0.022 }),
    slick(0.24, 0.05, 0.05, "#ffffff", { round: 0.02 }),
  ]);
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
  const p: THREE.BufferGeometry[] = [
    box(HO_W, 0.9, HO_VIEW, "#efe9de", { pos: [0.1, -0.45, 0], surf: "concrete" }),
    // 線路（じゃり・まくら木・レール）。左は 自分の 電車、右は となりの 電車
    ...[-5, 8.2].flatMap((x) => [
      box(5.2, 0.1, HO_VIEW, "#d0c6ba", { pos: [x, -1.25, 0], surf: "ballast" }),
      ...[-0.75, 0.75].map((d) => box(0.1, 0.12, HO_VIEW, "#8c8f98", { pos: [x + d, -1.08, 0] })),
    ]),
    // 屋根（ホームの 上だけ。うらに 木の 色の 板と 明かり）
    slick(HO_W - 0.5, 0.16, HO_VIEW, "#fffdf8", { pos: [0.35, 3.64, 0] }),
    ...[-2.5, 3.28].flatMap((x) => [
      slick(0.14, 0.3, HO_VIEW, "#fbfdfe", { pos: [x, 3.6, 0] }),
      slick(0.15, 0.07, HO_VIEW, "#6fa3d8", { pos: [x, 3.5, 0] }),
    ]),
    ...[-23, -13, -3, 7, 17].flatMap((z) => [
      cyl(0.13, 3.5, "#fbfcfc", { pos: [1.7, 1.75, z] }, 16),
      cyl(0.17, 0.7, "#6fa3d8", { pos: [1.7, 0.35, z] }, 16),
      cyl(0.18, 0.05, "#f0d49c", { pos: [1.7, 0.73, z] }, 16),
      // 柱の 上の ななめの うで
      ...[-1, 1].map((s) =>
        slick(0.07, 0.95, 0.07, "#fbfcfc", {
          pos: [1.7 + s * 0.36, 3.12, z],
          rot: [0, 0, -s * 0.82],
        }),
      ),
    ]),
    // 案内板の うらの 板と、つり棒（札 そのものは 場面で 描く）
    ...DOORS.flatMap(({ z }) => hanger(-1.55, 2.68, z, 0.42, 3.5)),
    // 右の さく（すきとおった 板の 向こうに 町と となりの 電車が 見える）
    box(0.1, 0.42, HO_VIEW, "#e9edf0", { pos: [3.25, 0.21, 0] }),
    box(0.09, 0.07, HO_VIEW, "#e0bc88", { pos: [3.25, 1.1, 0] }),
    ...Array.from({ length: 32 }, (_, i) =>
      slick(0.05, 1.1, 0.06, "#f1f4f5", { pos: [3.25, 0.55, -31 + i * 2] }),
    ),
    // ならぶ 所の 線
    ...DOORS.flatMap(({ z }) =>
      [-0.45, 0.45].map((d) => box(0.9, 0.013, 0.05, "#2d6fb7", { pos: [-2.05, 0.005, z + d] })),
    ),
  ];
  return merge(p);
}

/** 電車 2本（自分が のる 電車と、となりの 先頭の 車両）。みがいた 車体の 素材で 描く。 */
export function homeTrains(): THREE.BufferGeometry {
  const body = TRAIN_X - 1.3;
  return merge([
    // 車両（白い 車体・まるい 屋根・青い 線・こい 色の すそ）
    slick(2.6, 2.42, HO_VIEW, "#fbfcfd", { pos: [body, 0.98, 0] }),
    box(2.5, 0.5, HO_VIEW, "#5d6b7d", { pos: [body, -0.46, 0] }),
    paint(new THREE.CylinderGeometry(1.3, 1.3, HO_VIEW, 18), "#f4f7f9")
      .rotateX(Math.PI / 2)
      .scale(1, 0.42, 1)
      .translate(body, 2.16, 0),
    box(0.02, 0.17, HO_VIEW, "#1f4fa3", { pos: [TRAIN_X + 0.004, 0.92, 0] }),
    box(0.02, 0.05, HO_VIEW, "#1f4fa3", { pos: [TRAIN_X + 0.004, 0.76, 0] }),
    box(0.02, 0.03, HO_VIEW, "#d9b45f", { pos: [TRAIN_X + 0.004, 1.06, 0] }),
    // となりの 電車（長い はなの 先頭の 車両）
    ...bulletTrain(8.2, -2.5, -46),
    // 号車の あいだ
    ...[-21, -15, -9, -3, 3, 9, 15, 21].map((z) =>
      box(0.03, 2.5, 0.12, "#7f8b9a", { pos: [TRAIN_X + 0.005, 0.9, z] }),
    ),
    // 窓
    ...[-24, -18, -12, -6, 0, 6, 12, 18].flatMap((z) =>
      [-2.3, -1.6, 1.3, 2.0].flatMap((d) => [
        slick(0.03, 0.58, 0.62, "#dfe6ec", { pos: [TRAIN_X + 0.006, 1.42, z + d], round: 0.013 }),
        slick(0.04, 0.47, 0.51, "#6f9cc4", { pos: [TRAIN_X + 0.006, 1.42, z + d], round: 0.018 }),
        slick(0.044, 0.11, 0.47, "#fff0c4", { pos: [TRAIN_X + 0.006, 1.57, z + d] }),
        slick(0.043, 0.3, 0.07, "#a9cbe6", { pos: [TRAIN_X + 0.006, 1.35, z + d - 0.1] }),
      ]),
    ),
    // ドア（開いて いる。中は 明るい）
    ...DOORS.flatMap(({ z }) => [
      slick(0.06, 2.06, 0.06, "#c8d2da", { pos: [TRAIN_X + 0.02, 1.02, z - 0.5], round: 0.02 }),
      slick(0.06, 2.06, 0.06, "#c8d2da", { pos: [TRAIN_X + 0.02, 1.02, z + 0.5], round: 0.02 }),
      slick(0.06, 0.06, 1.06, "#c8d2da", { pos: [TRAIN_X + 0.02, 2.04, z], round: 0.02 }),
      slick(0.3, 0.02, 0.98, "#ffd977", { pos: [-3.22, 0.012, z] }),
    ]),
  ]);
}

/** ホームの 屋根の うら（白木の 板・白い はり・長い 明かり。明かりの 近くほど 明るい）。 */
export function homeRoof(): LightSheet {
  const L = new LightSheet();
  const [x0, x1, half] = [-2.42, 3.2, HO_VIEW / 2];
  const n = 13;
  const w = (x1 - x0) / n;
  const wood = (x: number) => {
    // 明かり（x=0.1）と、外の 空の 光が 入る はしが 明るい
    const k =
      Math.exp(-Math.abs(x - 0.1) * 1.3) * 0.9 +
      Math.exp(-(x - x0) * 2.2) * 0.5 +
      Math.exp(-(x1 - x) * 1.6) * 0.75;
    return `#${new THREE.Color("#c08c5c").lerp(new THREE.Color("#fff0d2"), Math.min(1, k)).getHexString()}`;
  };
  L.down((x0 + x1) / 2, 3.552, 0, x1 - x0, HO_VIEW, "#9c6f49");
  for (let i = 0; i < n; i += 1) {
    const a = x0 + i * w + 0.02;
    const c = [wood(a), wood(a + w - 0.04)] as const;
    L.quad(
      [
        [a, 3.54, -half],
        [a + w - 0.04, 3.54, -half],
        [a + w - 0.04, 3.54, half],
        [a, 3.54, half],
      ],
      [c[0], c[1], c[1], c[0]],
    );
  }
  for (let z = -30; z <= 30; z += 3) {
    L.down(0.39, 3.44, z, x1 - x0, 0.14, "#fffaf0");
    for (const s of [-1, 1])
      L.quad(
        [
          [x0, 3.44, z + s * 0.07],
          [x1, 3.44, z + s * 0.07],
          [x1, 3.55, z + s * 0.07],
          [x0, 3.55, z + s * 0.07],
        ],
        ["#efe6d8", "#fffdf6", "#e9dcc8", "#d9c9b4"],
      );
  }
  L.down(0.1, 3.43, 0, 0.36, HO_VIEW, "#eadfce");
  for (let z = -30.6; z < 31; z += 3) L.down(0.1, 3.42, z + 0.1, 0.22, 2.5, "#ffffff");
  return L;
}

/** 上から つる 案内板の わく。 */
export function boardFrame(): THREE.BufferGeometry {
  return merge([
    slick(2.52, 1.07, 0.09, "#f4f7f9", { pos: [1.25, 2.35, 3.025], round: 0.035 }),
    ...hanger(1.25, 2.86, 3.02, 0.95, 3.52),
  ]);
}

/** 開いた ドアの 中（デッキの 絵）。 */
export const DECK_ART = DOORS.map(({ z }) => ({
  at: [TRAIN_X + 0.03, 1.01, z] as V3,
  size: [0.95, 2.02] as [number, number],
  yaw: Math.PI / 2,
}));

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
    slick(w, 0.1, len, "#a99a94", { pos: [cx, -0.05, mid] }),
    // かべ（窓の 下・上）と 荷物の たな
    ...[SH_LEFT - 0.03, SH_RIGHT + 0.03].flatMap((x, i) => {
      const s = i ? -1 : 1;
      return [
        slick(0.06, 0.82, len, "#fff8ec", { pos: [x, 0.41, mid] }),
        slick(0.06, 0.95, len, "#fffcf6", { pos: [x, 1.92, mid] }),
        // たな（ふちは 丸い 銀。下から 光る）
        slick(0.42, 0.035, len, "#eef2f4", { pos: [x + s * 0.24, 1.625, mid] }),
        slick(0.04, 0.09, len, "#d3dce2", { pos: [x + s * 0.45, 1.65, mid], round: 0.018 }),
        slick(0.012, 0.02, len, "#8fb7e2", { pos: [x + s * 0.472, 1.65, mid] }),
        ...[3, 4, 5, 6, 7, 8].flatMap((r) => [
          slick(0.07, 0.64, 0.16, "#fff8ec", { pos: [x, 1.13, seatZ(r) - 0.55], round: 0.03 }),
          slick(0.34, 0.06, 0.03, "#d3dce2", { pos: [x + s * 0.22, 1.66, seatZ(r) - 0.55] }),
        ]),
        // 窓の ふち（木の 色）と、上に 上げた 日よけ
        box(0.11, 0.035, len, "#e0bb8a", { pos: [x + s * 0.02, 0.825, mid], round: 0.012 }),
        slick(0.07, 0.03, len, "#f0e3cd", { pos: [x + s * 0.01, 1.44, mid] }),
        slick(0.03, 0.045, len, "#fbeed8", { pos: [x + s * 0.02, 1.415, mid] }),
        // 足もとの じゅうたんの ふち
        slick(0.02, 0.1, len, "#c7b3a0", { pos: [x + s * 0.035, 0.05, mid] }),
      ];
    }),
    ...LUGGAGE.flatMap(([side, z, l, h, c]) => suitcase(side, z, l, h, c)),
    // 前と うしろの かべ・デッキの 戸（細い 窓・取っ手・足もとの 銀の 板）
    ...[SH_FRONT, SH_BACK].flatMap((z, i) => {
      const s = i ? -1 : 1;
      const at = (d: number) => z + s * d;
      return [
        slick(w, 2.5, 0.06, "#fffaf0", { pos: [cx, 1.25, z] }),
        box(w, 0.9, 0.02, "#d9ae78", { pos: [cx, 0.45, at(0.035)], surf: "wood" }),
        slick(w, 0.03, 0.03, "#f1dcb8", { pos: [cx, 0.91, at(0.04)] }),
        slick(0.92, 1.98, 0.05, "#cdd7de", { pos: [AISLE_X, 0.99, at(0.045)], round: 0.02 }),
        slick(0.78, 1.88, 0.04, "#f5f8f9", { pos: [AISLE_X, 0.94, at(0.065)], round: 0.016 }),
        slick(0.36, 0.98, 0.03, "#c3d0d9", { pos: [AISLE_X, 1.2, at(0.08)], round: 0.014 }),
        slick(0.29, 0.9, 0.03, "#a9d3ea", { pos: [AISLE_X, 1.2, at(0.086)], round: 0.014 }),
        slick(0.07, 0.86, 0.01, "#dff1fa", {
          pos: [AISLE_X - 0.04, 1.2, at(0.103)],
          rot: [0, 0, -0.12],
        }),
        slick(0.04, 0.3, 0.05, "#9fadb9", { pos: [AISLE_X + 0.3, 0.98, at(0.09)], round: 0.018 }),
        slick(0.78, 0.13, 0.03, "#c3d0d9", { pos: [AISLE_X, 0.08, at(0.085)] }),
      ];
    }),
    // 席（丸い 青い いす・白い まくら・うしろは たたんだ テーブルと あみの ポケット）
    ...SEAT_ROWS.flatMap((r) => Object.values(SEAT_X).flatMap((x) => seat(x, seatZ(r)))),
  ];
  return merge(p);
}

/**
 * 車内の 天井: 波の ように ゆるく まるい 板・かくれた 明かり 2本・木の 色の 細い 線、
 * かべの 上の 明るさ、たなの 下の 細い 明かり。左の 窓から 朝の 光が 入る。
 */
export function shanaiCeiling(): LightSheet {
  const L = new LightSheet();
  const [z0, z1] = [SH_FRONT, SH_BACK];
  const mid = (z0 + z1) / 2;
  const cx = (SH_RIGHT + SH_LEFT) / 2;
  const half = (SH_RIGHT - SH_LEFT) / 2;
  const strip = (a: number, ya: number, b: number, yb: number, ca: string, cb: string) =>
    L.quad(
      [
        [a, ya, z0],
        [b, yb, z0],
        [b, yb, z1],
        [a, ya, z1],
      ],
      [ca, cb, cb, ca],
    );
  // 切り口（まん中からの はば・高さ・色）
  const cut: [number, number, string][] = [
    [0, 2.46, "#e6eef4"],
    [0.2, 2.455, "#ecf1f4"],
    [0.4, 2.44, "#fbf8f0"],
    [0.5, 2.425, "#fffdf6"],
    [0.52, 2.35, "#fffaf0"],
    [0.74, 2.352, "#f4ebdd"],
    [0.98, 2.34, "#ece0d0"],
    [1.2, 2.29, "#eadfd2"],
    [1.38, 2.2, "#efe6da"],
    [1.5, 2.06, "#f8f1e6"],
    [half - 0.004, 1.92, "#fffaf0"],
    [half - 0.004, 1.66, "#f1e5d4"],
  ];
  for (const s of [-1, 1]) {
    // 左（富士山の がわ）は 朝の 光で あたたかく、右（海の がわ）は 空の 色
    const k = s < 0 ? ([1, 0.97, 0.9] as const) : ([0.96, 0.98, 1] as const);
    for (let i = 0; i < cut.length - 1; i += 1) {
      const [[a, ya, ca], [b, yb, cb]] = [cut[i]!, cut[i + 1]!];
      strip(cx + s * a, ya, cx + s * b, yb, tone(ca, k), tone(cb, k));
    }
    // かくれた 明かりと、木の 色の 線
    L.down(cx + s * 0.47, 2.424, mid, 0.09, z1 - z0, "#ffffff");
    strip(cx + s * 0.52, 2.345, cx + s * 0.57, 2.345, "#d9b07c", "#cfa26c");
    L.down(cx + s * 0.8, 2.342, mid, 0.05, z1 - z0 - 0.3, "#c9d3d9");
    L.down(s < 0 ? SH_LEFT + 0.05 : SH_RIGHT - 0.05, 1.602, mid, 0.05, z1 - z0 - 0.3, "#fff6e0");
  }
  for (const r of [3, 4, 5, 6, 7, 8]) L.down(cx, 2.436, seatZ(r) - 0.55, 0.98, 0.012, "#cfd8de");
  return L;
}

/** 左の 窓から さす 朝の 光の すじ（席の 上から 通路へ。前から 見て 分かる 向きの 面）。 */
export function shanaiSun(): LightSheet {
  const L = new LightSheet();
  for (const r of [3, 4, 5, 6, 7])
    for (const [d, k] of [
      [-0.3, 0.34],
      [0.02, 0.4],
    ] as const) {
      const z = seatZ(r) + d;
      L.quad(
        [
          [SH_LEFT + 0.03, 0.86, z],
          [0.35, -0.12, z],
          [0.75, 0.42, z],
          [SH_LEFT + 0.03, 1.43, z],
        ],
        "#ffe2a6",
        [k, 0, 0, k],
      );
    }
  return L;
}

function seat(x: number, z: number): THREE.BufferGeometry[] {
  const back = (y: number, d: number): V3 => [x, y, z + d + (y - 0.36) * 0.1];
  const rot: V3 = [0.1, 0, 0];
  return [
    box(0.42, 0.15, 0.46, "#6d9fdc", { pos: [x, 0.36, z], round: 0.05, surf: "moquette" }),
    box(0.42, 0.66, 0.13, "#6d9fdc", {
      pos: back(0.72, 0.24),
      rot,
      round: 0.055,
      surf: "moquette",
    }),
    // うしろの 白い 体
    slick(0.4, 0.6, 0.05, "#dfe7ee", { pos: back(0.68, 0.315), rot, round: 0.022 }),
    slick(0.31, 0.2, 0.02, "#f6f8f9", { pos: back(0.74, 0.345), rot, round: 0.009 }),
    slick(0.06, 0.02, 0.03, "#aebbc6", { pos: back(0.85, 0.348), rot }),
    slick(0.3, 0.13, 0.02, "#8299b5", { pos: back(0.51, 0.345), rot, round: 0.009 }),
    // まくら（白い カバーが うしろへ おりる）
    slick(0.33, 0.21, 0.17, "#fffdf7", { pos: back(0.97, 0.245), rot, round: 0.05 }),
    slick(0.33, 0.035, 0.174, "#f3dfb4", { pos: back(0.875, 0.245), rot, round: 0.012 }),
    block(0.28, 0.28, 0.26, "#8f9cab", { pos: [x, 0, z + 0.02] }),
    ...[-0.22, 0.22].flatMap((d) => [
      slick(0.045, 0.045, 0.36, "#f3ede2", { pos: [x + d, 0.55, z], round: 0.018 }),
      slick(0.035, 0.24, 0.3, "#5f8fcd", { pos: [x + d, 0.42, z + 0.02], round: 0.014 }),
    ]),
  ];
}

/** たなの 荷物 [がわ, z, 長さ, 高さ, 色]。 */
const LUGGAGE: [-1 | 1, number, number, number, string][] = [
  [-1, -2.5, 0.56, 0.28, "#efb0b0"],
  [-1, -0.35, 0.46, 0.24, "#bfe0cc"],
  [-1, 1.45, 0.58, 0.28, "#f5d6a2"],
  [1, -1.75, 0.58, 0.28, "#a9c0e6"],
  [1, 0.35, 0.42, 0.23, "#efe6d4"],
  [1, 2.2, 0.54, 0.27, "#d0c8ee"],
];
function suitcase(side: -1 | 1, z: number, l: number, h: number, c: string) {
  const x = side < 0 ? SH_LEFT + 0.21 : SH_RIGHT - 0.21;
  const y = 1.645 + h / 2;
  return [
    slick(0.3, h, l, c, { pos: [x, y, z], round: 0.05 }),
    ...[-0.18, 0.18].map((d) =>
      slick(0.31, h + 0.006, 0.035, "#fffaf0", { pos: [x, y, z + d * l * 1.6], round: 0.015 }),
    ),
    slick(0.03, 0.04, 0.16, "#8a7866", { pos: [x - side * 0.165, y, z], round: 0.014 }),
  ];
}

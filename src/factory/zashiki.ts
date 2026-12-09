import * as THREE from "three";
import { block, box, cyl, merge, shade } from "@/factory/kit";

/**
 * 座敷の 形（たたみ・座布団・座卓）。飲み会の 上級の 座敷（src/stages/life/IzakayaScene.tsx）と、
 * なぜ？の 絵の 撮影台（src/app/why-shots.tsx）で 使う。docs/design/08_ランチと飲み会.md §3-5。
 */

/** 座った 人が のる 座布団の 上の 高さ（下の 面から。少し しずむ 分を ひいた）。 */
export const ZABUTON_TOP = 0.07;

/** 座布団の 形（下の 面が 原点。まん中に とじ糸、4つの すみに ふさ）。 */
export function zabutonGeo(color = "#de6f6a", edge = "#b9504e"): THREE.BufferGeometry {
  const s = 0.56;
  return merge([
    block(s, 0.045, s, edge, { pos: [0, 0, 0] }),
    block(s - 0.03, 0.03, s - 0.03, color, { pos: [0, 0.04, 0] }),
    block(s - 0.12, 0.012, s - 0.12, shade(color, 1.08), { pos: [0, 0.066, 0] }),
    cyl(0.018, 0.012, "#ffc93c", { pos: [0, 0.078, 0] }, 8),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) =>
        box(0.04, 0.03, 0.04, "#ffc93c", {
          pos: [(sx * s) / 2, 0.04, (sz * s) / 2],
          rot: [0, Math.PI / 4, 0],
        }),
      ),
    ),
  ]);
}

/**
 * たたみの 床（たたみ 1まいは 1.8 × 0.9。たたみは やわらかい 若草色、へりは 少し こい みどり）。上の 面が y = 0。中心が 原点。
 * w・d は 床の 広さ。たたみは x の 向きに 長く、列ごとに 半分 ずらして ならべる。
 */
export function tatamiGeo(w: number, d: number): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [box(w, 0.02, d, "#6f9f6c", { pos: [0, -0.01, 0] })];
  const tw = 1.8;
  const td = 0.9;
  let row = 0;
  for (let z = -d / 2; z < d / 2 - 0.05; z += td, row += 1) {
    const dz = Math.min(td, d / 2 - z);
    for (let x = -w / 2 - (row % 2 ? tw / 2 : 0); x < w / 2 - 0.05; x += tw) {
      const x0 = Math.max(x, -w / 2);
      const x1 = Math.min(x + tw, w / 2);
      if (x1 - x0 < 0.1) continue;
      p.push(
        box(x1 - x0 - 0.04, 0.012, dz - 0.04, "#cfe2a4", {
          pos: [(x0 + x1) / 2, 0.006, z + dz / 2],
        }),
      );
    }
  }
  return merge(p);
}

/** 座敷の 低い テーブル（座卓）の 形。天板の 上の 面が top、足は 床（y = base）から。中心が 原点。 */
export function lowTableGeo(w: number, d: number, base: number, top: number): THREE.BufferGeometry {
  const t = 0.05;
  return merge([
    block(w, t, d, "#b07d54", { pos: [0, top - t, 0] }),
    block(w - 0.04, 0.004, d - 0.04, "#c99a6b", { pos: [0, top - 0.002, 0] }),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) =>
        block(0.07, top - t - base, 0.07, "#8a6244", {
          pos: [sx * (w / 2 - 0.08), base, sz * (d / 2 - 0.1)],
        }),
      ),
    ),
  ]);
}

// ── 個室の かべ（ふすま・しょうじ・らんま）。どれも 下の 面の まん中が 原点。横は x、あつみは z ──

/** しょうじ 1まい（木の わくと 格子、白い 紙。下に 木の 腰板）。 */
export function shojiGeo(w: number, h: number): THREE.BufferGeometry {
  const wood = "#c0915f";
  const kick = 0.26;
  const p: THREE.BufferGeometry[] = [
    // 紙（両面から 見える うすい 板）と 腰板
    block(w - 0.04, h - kick - 0.04, 0.012, "#fdf6e6", { pos: [0, kick, 0] }),
    block(w - 0.02, kick, 0.03, "#d3a878", { pos: [0, 0, 0] }),
    // わく（左右の たて・上・腰板の 上）
    block(0.035, h, 0.034, wood, { pos: [-w / 2 + 0.0175, 0, 0] }),
    block(0.035, h, 0.034, wood, { pos: [w / 2 - 0.0175, 0, 0] }),
    block(w, 0.035, 0.034, wood, { pos: [0, h - 0.035, 0] }),
    block(w, 0.03, 0.034, wood, { pos: [0, kick, 0] }),
  ];
  // 格子（たて 2本・横は 30 cm ごと）
  for (const k of [1, 2])
    p.push(block(0.016, h - kick - 0.04, 0.024, wood, { pos: [-w / 2 + (w * k) / 3, kick, 0] }));
  for (let y = kick + 0.3; y < h - 0.1; y += 0.3)
    p.push(block(w - 0.04, 0.016, 0.024, wood, { pos: [0, y, 0] }));
  return merge(p);
}

/** ふすま 1まい（こげ茶の わく、紙の 下の 方に うすい 山の もよう、丸い 引手）。 */
export function fusumaGeo(w: number, h: number, handle: -1 | 1 = 1): THREE.BufferGeometry {
  const frame = "#6a5041";
  return merge([
    block(w - 0.04, h - 0.04, 0.03, "#f8eeda", { pos: [0, 0.02, 0] }),
    // 下の 方の もよう（遠くの 山の 色の 帯 2つ）
    block(w - 0.04, 0.34, 0.034, "#cfe3c0", { pos: [0, 0.02, 0] }),
    block(w * 0.55, 0.16, 0.036, "#b2d2a8", { pos: [-w * 0.12, 0.36, 0] }),
    block(0.03, h, 0.04, frame, { pos: [-w / 2 + 0.015, 0, 0] }),
    block(0.03, h, 0.04, frame, { pos: [w / 2 - 0.015, 0, 0] }),
    block(w, 0.03, 0.04, frame, { pos: [0, h - 0.03, 0] }),
    block(w, 0.03, 0.04, frame, { pos: [0, 0, 0] }),
    cyl(
      0.03,
      0.05,
      "#8a6244",
      { pos: [handle * (w / 2 - 0.1), 0.86, 0], rot: [Math.PI / 2, 0, 0] },
      10,
    ),
  ]);
}

/**
 * ふすま・しょうじの 上（長さ len）: 鴨居（よこの 木）・らんま（木の 格子。高さ h）・その 上の かべ（高さ wallUp）。
 * 下の 面（鴨居の 下）が 原点。
 */
export function rammaGeo(len: number, h: number, wallUp: number): THREE.BufferGeometry {
  const dark = "#8a6244";
  const bar = "#b98660";
  const p: THREE.BufferGeometry[] = [
    block(len, 0.07, 0.09, dark, { pos: [0, 0, 0] }),
    block(len, 0.05, 0.08, dark, { pos: [0, h - 0.05, 0] }),
    block(len, wallUp, 0.06, "#f4e8d4", { pos: [0, h, 0] }),
    block(len, 0.018, 0.02, bar, { pos: [0, h / 2, 0] }),
  ];
  const n = Math.max(2, Math.round(len / 0.1));
  for (let i = 1; i < n; i += 1)
    p.push(block(0.018, h - 0.12, 0.02, bar, { pos: [-len / 2 + (len * i) / n, 0.07, 0] }));
  return merge(p);
}

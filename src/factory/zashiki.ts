import * as THREE from "three";
import { block, box, cyl, merge, shade } from "@/factory/kit";

/**
 * 座敷の 形（たたみ・座布団・座卓）。飲み会の 上級の 座敷（src/stages/life/IzakayaScene.tsx）と、
 * なぜ？の 絵の 撮影台（src/app/why-shots.tsx）で 使う。docs/design/08_ランチと飲み会.md §3-5。
 */

/** 座布団の 形（下の 面が 原点。まん中に とじ糸、4つの すみに ふさ）。 */
export function zabutonGeo(color = "#a8344e", edge = "#7d2238"): THREE.BufferGeometry {
  const s = 0.56;
  return merge([
    block(s, 0.045, s, edge, { pos: [0, 0, 0] }),
    block(s - 0.03, 0.03, s - 0.03, color, { pos: [0, 0.04, 0] }),
    block(s - 0.12, 0.012, s - 0.12, shade(color, 1.08), { pos: [0, 0.066, 0] }),
    cyl(0.018, 0.012, "#f2c230", { pos: [0, 0.078, 0] }, 8),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) =>
        box(0.04, 0.03, 0.04, "#f2c230", {
          pos: [(sx * s) / 2, 0.04, (sz * s) / 2],
          rot: [0, Math.PI / 4, 0],
        }),
      ),
    ),
  ]);
}

/**
 * たたみの 床（たたみ 1まいは 1.8 × 0.9。へりは こい みどり）。上の 面が y = 0。中心が 原点。
 * w・d は 床の 広さ。たたみは x の 向きに 長く、列ごとに 半分 ずらして ならべる。
 */
export function tatamiGeo(w: number, d: number): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [box(w, 0.02, d, "#3f5a3a", { pos: [0, -0.01, 0] })];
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
        box(x1 - x0 - 0.04, 0.012, dz - 0.04, "#d2d396", {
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
    block(w, t, d, "#7a4a2a", { pos: [0, top - t, 0] }),
    block(w - 0.04, 0.004, d - 0.04, "#8f5a34", { pos: [0, top - 0.002, 0] }),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) =>
        block(0.07, top - t - base, 0.07, "#5b3d28", {
          pos: [sx * (w / 2 - 0.08), base, sz * (d / 2 - 0.1)],
        }),
      ),
    ),
  ]);
}

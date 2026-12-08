import * as THREE from "three";
import { box, cyl, merge, paint, ring } from "@/factory/kit";

/**
 * 食品サンプル（料理の 見本）の 3D の 形（docs/design/08_ランチと飲み会.md §2-2）。
 * polyfork には 日本の 料理の 部品が 無いので、工場の 道具（箱・円柱・輪・玉）で 作る。
 * 1つの 料理は 1つの 形に まとめる。大きさは 本物と 同じ（メートル）。下の 面が y=0。
 * 少し 大げさに、色を はっきり 分ける（遠くから 見ても 何の 料理か 分かる ように）。
 * ラーメンと ナポリタンは、めんを 持ち上げた はしと フォークが 空中に うく（食品サンプルで よく ある 形）。
 */

type V3 = [number, number, number];

/** つぶれた 玉（ごはん・たまご・アイスなど）。 */
function blob(rx: number, ry: number, rz: number, color: string, pos: V3): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 8, 6);
  g.scale(rx, ry, rz);
  g.translate(...pos);
  return paint(g, color);
}

/** 上と 下で 太さが ちがう 円柱（どんぶり・グラス）。pos の y は 下の 面。 */
function cup(
  rTop: number,
  rBottom: number,
  h: number,
  color: string,
  pos: V3,
  seg = 12,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, seg);
  g.translate(pos[0], pos[1] + h / 2, pos[2]);
  return paint(g, color);
}

/** 平たい 円（皿・スープの 面・具）。pos の y は 下の 面。 */
function disc(r: number, h: number, color: string, pos: V3, seg = 12): THREE.BufferGeometry {
  return cyl(r, h, color, { pos: [pos[0], pos[1] + h / 2, pos[2]] }, seg);
}

const FLAT_RING: V3 = [Math.PI / 2, 0, 0];

function plate(r: number): THREE.BufferGeometry[] {
  return [
    disc(r, 0.012, "#fffaf0", [0, 0, 0], 14),
    disc(r * 0.72, 0.004, "#f1e6d2", [0, 0.012, 0]),
  ];
}

function omurice(): THREE.BufferGeometry[] {
  return [
    ...plate(0.17),
    // たまごで つつんだ ごはん
    blob(0.125, 0.055, 0.08, "#ffd23f", [0, 0.065, 0]),
    // ケチャップ（上に 3つ）
    blob(0.03, 0.012, 0.03, "#d8322a", [-0.05, 0.118, 0]),
    blob(0.035, 0.012, 0.03, "#d8322a", [0, 0.122, 0.005]),
    blob(0.03, 0.012, 0.03, "#d8322a", [0.05, 0.118, 0]),
    // パセリと サラダ
    blob(0.025, 0.02, 0.025, "#3f9b4b", [0.1, 0.03, -0.09]),
    blob(0.03, 0.018, 0.03, "#7cc46a", [-0.1, 0.03, 0.09]),
    blob(0.018, 0.016, 0.018, "#e8453c", [-0.07, 0.03, 0.11]),
  ];
}

function ramen(): THREE.BufferGeometry[] {
  return [
    // どんぶり（赤）と 白い ふち
    cup(0.16, 0.08, 0.1, "#d94a3a", [0, 0, 0]),
    ring(0.158, 0.008, "#fffaf0", { pos: [0, 0.1, 0], rot: FLAT_RING }, 16),
    // スープと めん
    disc(0.148, 0.006, "#e9b45a", [0, 0.092, 0], 14),
    ring(0.07, 0.018, "#f6dc7a", { pos: [0.02, 0.1, 0.02], rot: FLAT_RING }, 12),
    ring(0.035, 0.016, "#f6dc7a", { pos: [0.02, 0.102, 0.02], rot: FLAT_RING }, 10),
    // チャーシュー・たまご・のり・ねぎ・なると
    disc(0.045, 0.012, "#c98a6a", [-0.075, 0.098, -0.04]),
    disc(0.045, 0.012, "#b9775a", [-0.03, 0.1, -0.09]),
    blob(0.032, 0.02, 0.026, "#fffaf0", [0.085, 0.108, -0.05]),
    blob(0.016, 0.012, 0.014, "#f4a020", [0.085, 0.122, -0.05]),
    box(0.07, 0.09, 0.006, "#22382a", { pos: [0.02, 0.135, -0.125], rot: [0.25, 0, 0] }),
    blob(0.03, 0.01, 0.03, "#4aa35a", [-0.07, 0.104, 0.06]),
    disc(0.024, 0.008, "#fffaf0", [0.09, 0.1, 0.06]),
    disc(0.012, 0.009, "#f08aa0", [0.09, 0.1, 0.06], 8),
    // 持ち上げた めんと、空中の はし
    box(0.035, 0.2, 0.018, "#f6dc7a", { pos: [0.02, 0.2, 0.02] }),
    box(0.008, 0.008, 0.26, "#7d5a3a", { pos: [0.008, 0.305, 0.07], rot: [0.5, 0, 0] }),
    box(0.008, 0.008, 0.26, "#7d5a3a", { pos: [0.032, 0.305, 0.07], rot: [0.5, 0, 0] }),
  ];
}

function katsudon(): THREE.BufferGeometry[] {
  return [
    // 黒い どんぶり（中は 赤）
    cup(0.15, 0.085, 0.095, "#2c2f36", [0, 0, 0]),
    ring(0.148, 0.007, "#c8382e", { pos: [0, 0.095, 0], rot: FLAT_RING }, 16),
    // ごはんと、たまご
    disc(0.14, 0.012, "#fffaf0", [0, 0.085, 0], 14),
    blob(0.12, 0.022, 0.12, "#ffd95a", [0, 0.1, 0]),
    // とんかつ（5切れ）
    ...[-0.08, -0.04, 0, 0.04, 0.08].map((x) =>
      box(0.034, 0.035, 0.13, "#c58a3e", { pos: [x, 0.128, 0], rot: [0, 0, 0.12] }),
    ),
    ...[-0.08, -0.04, 0, 0.04, 0.08].map((x) =>
      box(0.02, 0.012, 0.11, "#f4d7b0", { pos: [x, 0.15, 0] }),
    ),
    // みつば（みどり）
    blob(0.022, 0.008, 0.022, "#3f9b4b", [0.03, 0.16, 0.04]),
    blob(0.018, 0.008, 0.018, "#3f9b4b", [-0.05, 0.158, -0.03]),
  ];
}

function zarusoba(): THREE.BufferGeometry[] {
  return [
    // 四角い おぼんと、竹の ざる
    box(0.38, 0.014, 0.28, "#5b4030", { pos: [0, 0.007, 0] }),
    box(0.22, 0.03, 0.2, "#c9a25a", { pos: [-0.06, 0.029, 0] }),
    ...[-0.14, -0.1, -0.06, -0.02, 0.02].map((x) =>
      box(0.006, 0.004, 0.19, "#a8843e", { pos: [x, 0.046, 0] }),
    ),
    // そば（はい色）と きざみのり
    blob(0.09, 0.035, 0.08, "#a8a08e", [-0.06, 0.07, 0]),
    blob(0.03, 0.01, 0.025, "#22382a", [-0.06, 0.105, 0]),
    // つゆの いれ物・ねぎ・わさび
    cup(0.04, 0.03, 0.06, "#2c2f36", [0.13, 0.014, 0.05]),
    disc(0.034, 0.004, "#5a3420", [0.13, 0.07, 0.05]),
    disc(0.03, 0.008, "#fffaf0", [0.13, 0.014, -0.07]),
    blob(0.016, 0.008, 0.016, "#4aa35a", [0.122, 0.026, -0.07]),
    blob(0.01, 0.008, 0.01, "#9ccc5a", [0.142, 0.026, -0.062]),
  ];
}

function napolitan(): THREE.BufferGeometry[] {
  return [
    ...plate(0.17),
    // スパゲッティ（ケチャップの 色）
    blob(0.11, 0.045, 0.1, "#e2703a", [0, 0.055, 0]),
    ring(0.06, 0.016, "#ee8a4a", { pos: [0, 0.09, 0], rot: FLAT_RING }, 12),
    // ピーマン・ソーセージ・玉ねぎ
    blob(0.02, 0.008, 0.012, "#3f9b4b", [-0.06, 0.088, 0.03]),
    blob(0.02, 0.008, 0.012, "#3f9b4b", [0.05, 0.085, -0.05]),
    disc(0.016, 0.01, "#d4574a", [0.06, 0.08, 0.04], 8),
    disc(0.016, 0.01, "#d4574a", [-0.03, 0.085, -0.06], 8),
    blob(0.018, 0.006, 0.012, "#fff1cf", [0.01, 0.098, 0.05]),
    // 持ち上げた スパゲッティと、空中の フォーク
    box(0.03, 0.17, 0.02, "#ee8a4a", { pos: [0, 0.18, 0] }),
    blob(0.035, 0.025, 0.035, "#e2703a", [0, 0.27, 0]),
    box(0.03, 0.008, 0.06, "#cfd6dc", { pos: [0, 0.285, 0.035], rot: [0.5, 0, 0] }),
    box(0.012, 0.008, 0.16, "#cfd6dc", { pos: [0, 0.34, 0.125], rot: [0.5, 0, 0] }),
  ];
}

function creamSoda(): THREE.BufferGeometry[] {
  return [
    // 受け皿と グラスの 足
    disc(0.075, 0.008, "#fffaf0", [0, 0, 0]),
    disc(0.04, 0.012, "#d9f0fa", [0, 0.008, 0]),
    cyl(0.01, 0.03, "#d9f0fa", { pos: [0, 0.035, 0] }),
    // みどりの ソーダ
    cup(0.062, 0.042, 0.16, "#3fc27a", [0, 0.05, 0]),
    ring(0.062, 0.005, "#d9f0fa", { pos: [0, 0.21, 0], rot: FLAT_RING }, 14),
    // アイスと さくらんぼ
    blob(0.052, 0.045, 0.052, "#fff6dc", [0, 0.235, 0]),
    blob(0.018, 0.018, 0.018, "#d8322a", [0.015, 0.285, 0]),
    box(0.004, 0.04, 0.004, "#3f7a3a", { pos: [0.02, 0.315, 0], rot: [0, 0, -0.3] }),
    // ストロー（赤と 白）
    box(0.01, 0.16, 0.01, "#fffaf0", { pos: [-0.04, 0.25, 0.01], rot: [0, 0, 0.3] }),
    box(0.011, 0.03, 0.011, "#e8453c", { pos: [-0.052, 0.29, 0.01], rot: [0, 0, 0.3] }),
    box(0.011, 0.03, 0.011, "#e8453c", { pos: [-0.031, 0.22, 0.01], rot: [0, 0, 0.3] }),
  ];
}

const BUILDERS: Record<string, () => THREE.BufferGeometry[]> = {
  omurice,
  ramen,
  katsudon,
  zarusoba,
  napolitan,
  "cream-soda": creamSoda,
};

/** 食品サンプルが ある 料理の id（content/foods.json の level: "sample" と そろえる。tests/foods.test.ts が 見る）。 */
export const SAMPLE_IDS = Object.keys(BUILDERS);

const cache = new Map<string, THREE.BufferGeometry>();

/** 料理の id → 食品サンプルの 形。無い 料理は undefined。 */
export function sampleGeometry(id: string): THREE.BufferGeometry | undefined {
  const hit = cache.get(id);
  if (hit) return hit;
  const build = BUILDERS[id];
  if (!build) return undefined;
  const geo = merge(build());
  geo.computeVertexNormals();
  cache.set(id, geo);
  return geo;
}

import * as THREE from "three";
import { box, cyl, merge, paint, ring } from "@/factory/kit";
import { asPlain, noodle, rng, type NoodleLod } from "@/factory/noodles";

/**
 * 食品サンプル（料理の 見本）の 3D の 形（docs/design/08_ランチと飲み会.md §2-2）。
 * polyfork には 日本の 料理の 部品が 無いので、工場の 道具（箱・円柱・輪・玉）で 作る。
 * 1つの 料理は 1つの 形に まとめる。大きさは 本物と 同じ（メートル）。下の 面が y=0。
 * 少し 大げさに、色を はっきり 分ける（遠くから 見ても 何の 料理か 分かる ように）。
 * ラーメンと ナポリタンは、めんを 持ち上げた はしと フォークが 空中に うく（食品サンプルで よく ある 形）。
 * めん（ラーメン・ざるそば・ナポリタン）は、細い 管の 束に 筋の 絵を はる（src/factory/noodles.ts。§8-2）。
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

function ramen(lod: NoodleLod): THREE.BufferGeometry[] {
  return [
    // どんぶり（赤）と 白い ふち
    cup(0.16, 0.08, 0.1, "#d94a3a", [0, 0, 0]),
    ring(0.158, 0.008, "#fffaf0", { pos: [0, 0.1, 0], rot: FLAT_RING }, 16),
    // スープ（どんぶりの ふたの 面より 少し 上）と、スープから 出る ちぢれた めん
    disc(0.148, 0.004, "#e9b45a", [0, 0.1, 0], 14),
    ...ramenNoodles(lod),
    // チャーシュー・たまご・のり・ねぎ・なると
    disc(0.045, 0.012, "#c98a6a", [-0.075, 0.098, -0.04]),
    disc(0.045, 0.012, "#b9775a", [-0.03, 0.1, -0.09]),
    blob(0.032, 0.02, 0.026, "#fffaf0", [0.085, 0.108, -0.05]),
    blob(0.016, 0.012, 0.014, "#f4a020", [0.085, 0.122, -0.05]),
    box(0.07, 0.09, 0.006, "#22382a", { pos: [0.02, 0.135, -0.125], rot: [0.25, 0, 0] }),
    blob(0.03, 0.01, 0.03, "#4aa35a", [-0.07, 0.104, 0.06]),
    disc(0.024, 0.008, "#fffaf0", [0.09, 0.1, 0.06]),
    disc(0.012, 0.009, "#f08aa0", [0.09, 0.1, 0.06], 8),
    // 持ち上げた めん（はしから たれる）と、空中の はし
    ...ramenLift(lod),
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
    blob(0.13, 0.026, 0.13, "#ffd95a", [0, 0.098, 0]),
    // とんかつ（5切れ。衣は きつね色、切り口は 明るい 肉の 色）
    ...[-0.082, -0.041, 0, 0.041, 0.082].flatMap((x, i) => {
      const len = 0.135 - Math.abs(i - 2) * 0.012;
      return [
        box(0.036, 0.04, len, i % 2 ? "#d9963f" : "#cf8934", {
          pos: [x, 0.13, 0],
          rot: [0, 0, 0.16],
          round: 0.012,
          surf: null,
        }),
        box(0.003, 0.024, len * 0.84, "#f7dcc0", {
          pos: [x + 0.0195, 0.131, 0],
          rot: [0, 0, 0.16],
        }),
        // 衣の つぶ
        ...[-0.34, 0.02, 0.36].map((k, j) =>
          blob(0.008, 0.005, 0.009, (i + j) % 2 ? "#eeb863" : "#b87428", [
            x - 0.006 + (j % 2) * 0.01,
            0.151,
            k * len,
          ]),
        ),
      ];
    }),
    // とじた たまご（黄色と 白）
    blob(0.05, 0.012, 0.034, "#ffe07a", [-0.055, 0.148, 0.03]),
    blob(0.042, 0.011, 0.036, "#ffc93c", [0.045, 0.148, -0.025]),
    blob(0.034, 0.01, 0.022, "#fffaf0", [0.02, 0.15, 0.042]),
    blob(0.026, 0.01, 0.02, "#fffaf0", [-0.035, 0.151, -0.04]),
    // みつば（3まいの 葉）
    ...[0, 2.1, 4.2].map((a) =>
      blob(0.016, 0.005, 0.016, a ? "#4aa853" : "#3f9b4b", [
        0.004 + Math.cos(a) * 0.017,
        0.164,
        0.002 + Math.sin(a) * 0.017,
      ]),
    ),
  ];
}

function zarusoba(lod: NoodleLod): THREE.BufferGeometry[] {
  return [
    // 四角い おぼんと、竹の ざる
    box(0.38, 0.014, 0.28, "#5b4030", { pos: [0, 0.007, 0] }),
    box(0.22, 0.03, 0.2, "#c9a25a", { pos: [-0.06, 0.029, 0] }),
    ...[-0.14, -0.1, -0.06, -0.02, 0.02].map((x) =>
      box(0.006, 0.004, 0.19, "#a8843e", { pos: [x, 0.046, 0] }),
    ),
    // そば（はい色。細い めんを 山に 盛る）と きざみのり
    blob(0.08, 0.04, 0.07, "#9d9583", [-0.06, 0.05, 0]),
    ...sobaPile(lod),
    ...[-0.02, -0.01, 0, 0.01, 0.02].map((dz, i) =>
      box(0.03, 0.003, 0.004, "#22382a", {
        pos: [-0.06 + (i % 2) * 0.008, 0.097, dz],
        rot: [0, (i - 2) * 0.35, 0],
      }),
    ),
    // つゆの いれ物・ねぎ・わさび
    cup(0.04, 0.03, 0.06, "#2c2f36", [0.13, 0.014, 0.05]),
    disc(0.034, 0.004, "#5a3420", [0.13, 0.074, 0.05]),
    disc(0.03, 0.008, "#fffaf0", [0.13, 0.014, -0.07]),
    blob(0.016, 0.008, 0.016, "#4aa35a", [0.122, 0.026, -0.07]),
    blob(0.01, 0.008, 0.01, "#9ccc5a", [0.142, 0.026, -0.062]),
  ];
}

function napolitan(lod: NoodleLod): THREE.BufferGeometry[] {
  return [
    ...plate(0.17),
    // スパゲッティ（ケチャップの 色）。下の 山の 上に、めんを ぐるぐる 巻いて 盛る
    blob(0.095, 0.035, 0.085, "#d9652f", [0, 0.045, 0]),
    ...spaghettiNest(lod),
    // ピーマン・ソーセージ・玉ねぎ（めんの 山の 上に のせる）
    blob(0.02, 0.008, 0.012, "#3f9b4b", onNest(-0.06, 0.03)),
    blob(0.02, 0.008, 0.012, "#3f9b4b", onNest(0.05, -0.05)),
    disc(0.016, 0.01, "#d4574a", onNest(0.06, 0.04, -0.004), 8),
    disc(0.016, 0.01, "#d4574a", onNest(-0.03, -0.06, -0.004), 8),
    blob(0.018, 0.006, 0.012, "#fff1cf", onNest(0.035, 0.05)),
    // 持ち上げた スパゲッティ（ねじれて 立つ）と、それに ささって 空中に うく フォーク
    ...spaghettiLift(lod),
    ...fork(),
  ];
}

function creamSoda(): THREE.BufferGeometry[] {
  return [
    // 受け皿と グラスの 足
    disc(0.075, 0.008, "#fffaf0", [0, 0, 0]),
    disc(0.04, 0.012, "#d9f0fa", [0, 0.008, 0]),
    cyl(0.01, 0.03, "#d9f0fa", { pos: [0, 0.035, 0] }),
    // みどりの ソーダ（下が こく、上は 光が 通って 明るい）
    cup(0.047, 0.042, 0.045, "#35bd74", [0, 0.05, 0], 16),
    cup(0.053, 0.047, 0.05, "#57d38f", [0, 0.095, 0], 16),
    cup(0.058, 0.053, 0.038, "#8be6b0", [0, 0.145, 0], 16),
    cup(0.061, 0.058, 0.027, "#c8f6da", [0, 0.183, 0], 16),
    ring(0.062, 0.004, "#eefaff", { pos: [0, 0.212, 0], rot: FLAT_RING }, 16),
    // 氷・あわ・グラスの 光の 線（まわりの どこから 見ても 見える ように、4か所）
    ...[0.4, 1.97, 3.54, 5.11].flatMap((a, i) => {
      const at = (r: number, y: number, d = 0): V3 => [Math.cos(a + d) * r, y, Math.sin(a + d) * r];
      return [
        box(0.026, 0.024, 0.026, "#e6fbf0", {
          pos: at(0.045, 0.176 - (i % 2) * 0.012),
          rot: [0.3, a, 0.4],
        }),
        blob(0.0045, 0.0045, 0.0045, "#e9fff2", at(0.0505, 0.11)),
        blob(0.0035, 0.0035, 0.0035, "#e9fff2", at(0.0535, 0.135, 0.3)),
        blob(0.004, 0.004, 0.004, "#d2f9e2", at(0.046, 0.076, 0.45)),
        box(0.004, 0.09, 0.006, "#f4fffa", {
          pos: at(0.053, 0.12, 0.7),
          rot: [0, -(a + 0.7), 0],
        }),
      ];
    }),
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

// ── めん（細い 管の 束。src/factory/noodles.ts） ──

/** ラーメンの めん: スープの 中から 出たり 入ったり しながら、ちぢれて 横切る（ちぢれめん）。 */
function ramenNoodles(lod: NoodleLod): THREE.BufferGeometry[] {
  const rand = rng(11);
  const count = lod.low ? 7 : 14;
  const colors = ["#f6dc7a", "#f2d266", "#f8e48e"];
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI + rand() * 0.5;
    const off = (rand() - 0.5) * 0.12;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const pts: V3[] = [];
    for (let k = 0; k <= 10; k += 1) {
      const s = -0.1 + (k / 10) * 0.2;
      const w = (k % 2 === 0 ? 1 : -1) * (0.004 + rand() * 0.004);
      const x = 0.02 + ca * s - sa * (off + w);
      const z = 0.02 + sa * s + ca * (off + w);
      // どんぶりの ふちの 内側に 入れる
      const r = Math.hypot(x, z);
      const k2 = r > 0.125 ? 0.125 / r : 1;
      pts.push([x * k2, 0.104 + Math.sin(k * 1.9 + i) * 0.0025, z * k2]);
    }
    return noodle(pts, colors[i % 3]!, 0.0045, lod, 2);
  });
}

/** はしで 持ち上げた ラーメンの めん: はしの 先に かかって、スープまで ちぢれながら たれる。 */
function ramenLift(lod: NoodleLod): THREE.BufferGeometry[] {
  const count = lod.low ? 3 : 6;
  return Array.from({ length: count }, (_, i) => {
    const dx = (i - (count - 1) / 2) * 0.005;
    // はしの 先（z が -0.03 の あたり、y 0.35）の 上を 前から うしろへ かかる
    const pts: V3[] = [
      [0.02 + dx, 0.345, -0.045],
      [0.02 + dx, 0.362, -0.03],
    ];
    for (let k = 1; k <= 8; k += 1) {
      const t = k / 8;
      const sway = Math.sin(k * 2.1 + i * 1.3) * (0.003 + t * 0.006);
      pts.push([
        0.02 + dx * (1 + t * 1.5) + sway,
        0.35 - t * 0.245,
        -0.018 + t * 0.04 + Math.cos(k * 1.7 + i) * 0.005,
      ]);
    }
    return noodle(pts, i % 2 === 0 ? "#f6dc7a" : "#f2d266", 0.0045, lod);
  });
}

/** ざるそば: 細い めんを、ざるの 上に ゆるく 折りかえしながら 山に 盛る。 */
function sobaPile(lod: NoodleLod): THREE.BufferGeometry[] {
  const rand = rng(23);
  const count = lod.low ? 8 : 16;
  const colors = ["#a8a08e", "#9d9583", "#b3ab98"];
  return Array.from({ length: count }, (_, i) => {
    const a0 = rand() * Math.PI * 2;
    const pts: V3[] = [];
    for (let k = 0; k <= 9; k += 1) {
      const t = k / 9;
      const a = a0 + t * Math.PI * 2.2;
      const r = 0.25 + 0.75 * Math.abs(Math.sin(t * Math.PI * 1.5 + i));
      const x = Math.cos(a) * 0.08 * r;
      const z = Math.sin(a) * 0.07 * r;
      const dome = 1 - Math.min(1, (x / 0.085) ** 2 + (z / 0.075) ** 2);
      pts.push([-0.06 + x, 0.05 + dome * 0.045 + rand() * 0.006 + (i / count) * 0.006, z]);
    }
    return noodle(pts, colors[i % 3]!, 0.0038, lod);
  });
}

/** ナポリタンの めんの 山の 高さ（まん中から r の 所）。 */
function nestY(r: number): number {
  return 0.035 + (1 - Math.min(1, (r / 0.105) ** 2)) * 0.05;
}

/** めんの 山の 上に のせる 具の 場所。 */
function onNest(x: number, z: number, dy = 0.004): V3 {
  return [x, nestY(Math.hypot(x, z)) + dy, z];
}

/** ナポリタンの 山: スパゲッティを ぐるぐる 巻いて 盛る（まん中が 高い）。 */
function spaghettiNest(lod: NoodleLod): THREE.BufferGeometry[] {
  const rand = rng(31);
  const count = lod.low ? 6 : 12;
  const colors = ["#e2703a", "#e8803f", "#d9652f"];
  return Array.from({ length: count }, (_, i) => {
    const a0 = (i / count) * Math.PI * 2 + rand() * 0.5;
    const turns = 1.1 + rand() * 0.4;
    const pts: V3[] = [];
    for (let k = 0; k <= 10; k += 1) {
      const t = k / 10;
      const a = a0 + t * Math.PI * 2 * turns;
      const r = 0.025 + 0.075 * Math.sin(Math.PI * (0.15 + t * 0.85));
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.92;
      pts.push([x, nestY(r) + (rand() - 0.5) * 0.008, z]);
    }
    return noodle(pts, colors[i % 3]!, 0.0052, lod);
  });
}

/** フォークで 持ち上げた スパゲッティ: 皿から フォークまで ねじれて 立つ。上は フォークに 巻きつく。 */
function spaghettiLift(lod: NoodleLod): THREE.BufferGeometry[] {
  const count = lod.low ? 3 : 5;
  const top = 0.25;
  const parts = Array.from({ length: count }, (_, i) => {
    const ph = (i / count) * Math.PI * 2;
    const pts: V3[] = [];
    for (let k = 0; k <= 10; k += 1) {
      const t = k / 10;
      const a = ph + t * Math.PI * 2 * 1.3;
      // 下（皿）では 広がり、上（フォーク）では 細く まとまる
      const r = 0.009 + 0.03 * (1 - t) ** 3;
      pts.push([Math.cos(a) * r, 0.07 + t * (top - 0.07), Math.sin(a) * r]);
    }
    return noodle(pts, i % 2 === 0 ? "#e8803f" : "#e2703a", 0.0052, lod);
  });
  // フォークの 先に 巻きつけた かたまり（少しずつ かたむけた 輪を 何重か。毛糸の 玉の ように）
  const rand = rng(41);
  const coils = lod.low ? 3 : 7;
  const center = new THREE.Vector3(0, top + 0.014, 0);
  for (let c = 0; c < coils; c += 1) {
    const axis = new THREE.Vector3(rand() - 0.5, 2.2, rand() - 0.5).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    const r = 0.017 + rand() * 0.007;
    const a0 = rand() * Math.PI * 2;
    const pts: V3[] = [];
    for (let k = 0; k <= 10; k += 1) {
      const a = a0 + (k / 10) * Math.PI * 2.05;
      const v = new THREE.Vector3(Math.cos(a) * r, (c / coils - 0.5) * 0.026, Math.sin(a) * r)
        .applyQuaternion(q)
        .add(center);
      pts.push([v.x, v.y, v.z]);
    }
    parts.push(noodle(pts, c % 2 === 0 ? "#e2703a" : "#ee8a4a", 0.005, lod));
  }
  return parts;
}

/** 空中の フォーク: 先は めんの かたまりに 入り、柄は 手前の 上へ のびる。 */
function fork(): THREE.BufferGeometry[] {
  const steel = "#cfd6dc";
  // フォークの 中で 作る（先が 下、+y が 柄）。あとで かたむけて、先を めんの 中へ
  const parts = [
    ...[-1.5, -0.5, 0.5, 1.5].map((k) =>
      box(0.004, 0.045, 0.004, steel, { pos: [k * 0.0075, 0.0225, 0] }),
    ),
    box(0.03, 0.012, 0.005, steel, { pos: [0, 0.05, 0] }),
    box(0.012, 0.04, 0.005, steel, { pos: [0, 0.075, 0] }),
    box(0.016, 0.11, 0.006, steel, { pos: [0, 0.15, 0] }),
  ];
  const m = new THREE.Matrix4()
    .makeTranslation(0, 0.245, 0.004)
    .multiply(new THREE.Matrix4().makeRotationX(0.55));
  return parts.map((g) => g.applyMatrix4(m));
}

const BUILDERS: Record<string, (lod: NoodleLod) => THREE.BufferGeometry[]> = {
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

/**
 * 料理の id → 食品サンプルの 形（1つの 形。素材は noodles.ts の sampleMaterial）。無い 料理は undefined。
 * quality が "low"（画面の きれいさ: かるい）の ときは、めんの 本数と 分け方を 減らす。
 */
export function sampleGeometry(
  id: string,
  quality: "normal" | "low" = "normal",
): THREE.BufferGeometry | undefined {
  const key = `${id}:${quality}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const build = BUILDERS[id];
  if (!build) return undefined;
  const geo = merge(build({ low: quality === "low" }).map(asPlain));
  cache.set(key, geo);
  return geo;
}

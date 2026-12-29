import * as THREE from "three";
import { block, box, cyl, merge, paint, ring } from "@/factory/kit";
import type { TreeAt } from "@/factory/foliage";
import {
  bud,
  chochin,
  pool,
  post,
  random,
  tiledRoof,
  twistedRope,
  type PaintFloor,
  type Parts,
} from "@/stages/travel-art/drawing";
import { shade } from "@/stages/travel-art/garden";
import type { V3 } from "@/three/layout";

/**
 * 初詣の 神社（docs/design/13_週ごとの並び.md §22）の 形。+z が 入口（鳥居）、おくに お参りの 所。
 * 作り物の 神社なので 名前を 付けない。京都の 稲荷（朱色）と ちがう 木の 色に する。
 */
const WOOD = "#a97c55";
const DARK = "#6d4c37";
const ROOF = "#5f7d74";

/** 門松（竹 3本・松・わら）。原点は 地面。 */
export function kadomatsuGeo(): THREE.BufferGeometry {
  const p: Parts = [];
  for (const [x, z, h] of [
    [0, 0.05, 1.35],
    [-0.13, -0.05, 1.1],
    [0.13, -0.05, 0.92],
  ] as const) {
    p.push(cyl(0.075, h, "#8fbf62", { pos: [x, h / 2, z] }, 12));
    // ななめに 切った 口（中は 白っぽい）
    p.push(
      paint(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 12), "#f3efcf")
        .rotateX(0.7)
        .translate(x, h + 0.01, z + 0.012),
    );
    for (const k of [0.45, 0.75]) p.push(cyl(0.079, 0.015, "#6fa04a", { pos: [x, h * k, z] }, 12));
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    p.push(
      paint(new THREE.ConeGeometry(0.1, 0.5, 5), i % 2 ? "#4f8a52" : "#3f7647")
        .rotateX(0.5)
        .translate(0, 0.62, 0.17)
        .rotateY(a),
    );
  }
  p.push(cyl(0.27, 0.42, "#dcbf7c", { pos: [0, 0.21, 0] }, 16));
  for (const y of [0.1, 0.32]) p.push(cyl(0.28, 0.035, "#b98f4c", { pos: [0, y, 0] }, 16));
  p.push(bud(0.08, 0.58, 0.27, 0.07, 0.07, 0.05, "#d9483b"));
  p.push(bud(-0.09, 0.52, 0.27, 0.06, 0.06, 0.05, "#fffaf0"));
  return merge(p);
}

/** しめなわ（ねじれた 太い なわ・わらの 房・おった 白い 紙）。まん中が 原点。 */
export function shimenawaGeo(w: number, low = false): THREE.BufferGeometry {
  const sag = 0.2;
  const p: Parts = twistedRope(w, 0.17, sag, low);
  const drop = (t: number) => -Math.sin((t + 0.5) * Math.PI) * sag;
  for (const t of [-0.2, 0, 0.2])
    p.push(
      paint(new THREE.CylinderGeometry(0.035, 0.085, 0.3, 9), "#e6c97f", "wood").translate(
        t * w,
        drop(t) - 0.24,
        0.02,
      ),
      cyl(0.045, 0.04, "#c79c4a", { pos: [t * w, drop(t) - 0.13, 0.02] }, 9),
    );
  // 白い 紙（ななめに おった 4段。1段ごとに 明るさが 変わる）
  for (const t of [-0.32, -0.1, 0.1, 0.32])
    for (let k = 0; k < 4; k += 1)
      p.push(
        box(0.13, 0.15, 0.012, k % 2 ? "#ece7dc" : "#ffffff", {
          pos: [t * w + 0.055 * k - 0.05, drop(t) - 0.2 - k * 0.115, 0.05 + (k % 2) * 0.02],
          rot: [k % 2 ? 0.25 : -0.1, 0, -0.42],
          surf: null,
        }),
      );
  return merge(p);
}

/** お守りと おみくじの 建物（窓口。原点は 台の 中心の 地面、+z を 向く）。 */
export function juyoshoGeo(): THREE.BufferGeometry {
  const p: Parts = [
    block(5.6, 0.95, 0.75, WOOD),
    box(5.7, 0.06, 0.95, "#d9b487", { pos: [0, 0.97, 0.03] }),
    block(5.8, 2.9, 0.12, "#fbf3e4", { pos: [0, 0, -1.9], surf: "plaster" }),
    box(5.6, 0.05, 0.4, "#c39a70", { pos: [0, 1.55, -1.7] }),
    box(5.6, 0.05, 0.4, "#c39a70", { pos: [0, 2.05, -1.7] }),
  ];
  for (const s of [-1, 1]) {
    p.push(block(0.12, 2.9, 2.0, "#fbf3e4", { pos: [s * 2.88, 0, -0.95], surf: "plaster" }));
    // 横の かべの 柱と 横木、下の 板
    for (const z of [-1.88, -0.95, 0])
      p.push(block(0.2, 2.9, 0.13, WOOD, { pos: [s * 2.88, 0, z] }));
    for (const y of [0.95, 1.95, 2.8])
      p.push(box(0.18, 0.12, 2.0, WOOD, { pos: [s * 2.88, y, -0.95] }));
    p.push(block(0.15, 0.9, 1.95, DARK, { pos: [s * 2.88, 0, -0.95], surf: "plank" }));
    p.push(post(s * 2.85, 1.45, 0.42, 0.075, 2.9, DARK, 8));
  }
  p.push(...tiledRoof(0, 2.86, -0.75, 6.8, 3.5, 0.74, ROOF, 0.34));
  p.push(box(5.7, 0.2, 0.12, DARK, { pos: [0, 2.72, 0.42] }));
  // 台の 上の お守り（右半分）
  const colors = ["#d9483b", "#3f6fb8", "#e0b13f", "#7a5bb0", "#4f9a62", "#e98aa8"];
  p.push(box(2.1, 0.05, 0.55, "#fff6ea", { pos: [1.45, 1.02, 0.08] }));
  for (let i = 0; i < 18; i += 1) {
    const [x, z] = [0.6 + (i % 6) * 0.34, -0.08 + Math.floor(i / 6) * 0.17];
    p.push(box(0.12, 0.03, 0.14, colors[i % 6]!, { pos: [x, 1.06, z], rot: [0.12, 0, 0] }));
    p.push(box(0.05, 0.032, 0.09, "#fff4d6", { pos: [x, 1.062, z], rot: [0.12, 0, 0] }));
    p.push(ring(0.025, 0.006, "#fffaf0", { pos: [x, 1.09, z - 0.08], rot: [1.2, 0, 0] }, 10));
  }
  for (let i = 0; i < 12; i += 1)
    p.push(
      block(0.28, 0.28, 0.24, colors[(i * 5) % 6]!, {
        pos: [-2.4 + (i % 6) * 0.95, i < 6 ? 1.58 : 2.08, -1.7],
      }),
    );
  return merge(p);
}

/** おみくじの 箱（六角の つつ。中の 棒が 1本 出る）。原点は 台の 上。 */
export const kujiBoxGeo = merge([
  paint(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 6), "#8a5a3a").translate(0, 0.17, 0),
  paint(new THREE.CylinderGeometry(0.105, 0.105, 0.03, 6), "#c9a24a").translate(0, 0.03, 0),
  paint(new THREE.CylinderGeometry(0.105, 0.105, 0.03, 6), "#c9a24a").translate(0, 0.32, 0),
  cyl(0.018, 0.01, "#2a1d16", { pos: [0, 0.342, 0] }, 10),
]);
export const kujiStickGeo = merge([
  box(0.018, 0.2, 0.01, "#f0dcb4", { pos: [0, 0.4, 0] }),
  box(0.019, 0.04, 0.011, "#d9483b", { pos: [0, 0.49, 0] }),
]);

/** 番号の 引き出しの たな（4つ × 2だん）。原点は 台の 上の 下の はし。+z を 向く。 */
export const DRAWER = { w: 0.42, h: 0.3 } as const;
export const drawerAt = (i: number): V3 => [
  -0.63 + (i % 4) * DRAWER.w,
  0.17 + (i < 4 ? 1 : 0) * DRAWER.h,
  0.16,
];
export function drawersGeo(): THREE.BufferGeometry {
  const p: Parts = [block(1.76, 0.66, 0.3, DARK)];
  for (let i = 0; i < 8; i += 1) {
    const [x, y] = drawerAt(i);
    p.push(box(0.39, 0.27, 0.03, "#caa074", { pos: [x, y, 0.15] }));
    p.push(bud(x, y - 0.085, 0.175, 0.02, 0.02, 0.02, "#5a3c2a"));
  }
  return merge(p);
}

/** 紙を 結ぶ 所（よこの ひもに 白い 紙が たくさん）。原点は まん中の 地面。+z を 向く。 */
export function musubiGeo(low: boolean): THREE.BufferGeometry {
  const p: Parts = [];
  for (const x of [-1.4, 1.4]) p.push(post(x, 0.9, 0, 0.05, 1.8, WOOD, 8));
  const rnd = random(8);
  for (const y of [0.7, 1.1, 1.5]) {
    p.push(box(2.8, 0.02, 0.02, "#d9c9a4", { pos: [0, y, 0] }));
    const n = low ? 14 : 26;
    for (let i = 0; i < n; i += 1) {
      const x = -1.3 + (i * 2.6) / (n - 1);
      if (y === 1.1 && Math.abs(x) < 0.22) continue;
      p.push(
        bud(x, y, 0.02, 0.028, 0.03, 0.025, "#ffffff"),
        box(0.025, 0.13, 0.008, "#fdfaf2", {
          pos: [x - 0.018, y - 0.07, 0.03],
          rot: [0, 0, -0.2 - rnd() * 0.25],
        }),
        box(0.025, 0.12, 0.008, "#f3eee2", {
          pos: [x + 0.018, y - 0.065, 0.03],
          rot: [0, 0, 0.2 + rnd() * 0.25],
        }),
      );
    }
  }
  p.push(box(3.1, 0.08, 0.4, DARK, { pos: [0, 1.86, 0] }));
  return merge(p);
}
/** 自分が 結んだ 紙（少し 大きい）。 */
export const myKujiGeo = merge([
  bud(0, 0, 0.03, 0.045, 0.045, 0.04, "#ffffff"),
  box(0.04, 0.19, 0.012, "#ffffff", { pos: [-0.03, -0.1, 0.05], rot: [0, 0, -0.3] }),
  box(0.04, 0.19, 0.012, "#fff3d8", { pos: [0.03, -0.1, 0.05], rot: [0, 0, 0.3] }),
]);

/** 絵馬 1まい（家の 形の 木の 板・ひも・絵の 色）。原点は ひもの 上。 */
export function emaGeo(color: string, plain = false): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.17, -0.34);
  s.lineTo(0.17, -0.34);
  s.lineTo(0.17, -0.14);
  s.lineTo(0, -0.06);
  s.lineTo(-0.17, -0.14);
  return merge([
    paint(new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false }), "#e3bd86"),
    box(0.008, 0.09, 0.008, "#d9483b", { pos: [-0.012, -0.03, 0.01], rot: [0, 0, -0.25] }),
    box(0.008, 0.09, 0.008, "#d9483b", { pos: [0.012, -0.03, 0.01], rot: [0, 0, 0.25] }),
    // 自分の 絵馬は 絵を 付けず、書いた 文を のせる（JinjaScene の MyEma）
    ...(plain
      ? []
      : [
          bud(0.06, -0.23, 0.02, 0.06, 0.05, 0.006, color),
          ...[0, 1, 2].map((i) =>
            box(0.012, 0.11, 0.004, "#5a4636", { pos: [-0.05 - i * 0.035, -0.23, 0.021] }),
          ),
        ]),
  ]);
}
/** 絵馬を かける 所。原点は まん中の 地面。+z を 向く。 */
export function emakakeGeo(): THREE.BufferGeometry {
  const p: Parts = [];
  for (const x of [-1.35, 1.35]) p.push(post(x, 1.0, 0, 0.06, 2.0, WOOD, 8));
  for (const y of [0.98, 1.55]) p.push(box(2.8, 0.07, 0.06, WOOD, { pos: [0, y, 0] }));
  p.push(...tiledRoof(0, 2.0, 0.05, 3.2, 1.05, 0.2, ROOF, 0.3));
  const colors = ["#d9483b", "#3f86c8", "#e0b13f", "#4f9a62"];
  for (let row = 0; row < 2; row += 1)
    for (let i = 0; i < 7; i += 1) {
      if (row === 1 && i === 3) continue;
      const g = emaGeo(colors[(i + row) % 4]!);
      g.rotateZ(((i * 7) % 5) * 0.03 - 0.06);
      g.translate(-1.1 + i * 0.367, row ? 1.52 : 0.95, 0.05 + (i % 2) * 0.02);
      p.push(g);
    }
  return merge(p);
}

/** 古い お守りを 入れる 箱（原点は 地面。+z を 向く）。 */
export const furuiBoxGeo = (() => {
  const p: Parts = [
    block(1.1, 0.85, 0.8, "#c9986a"),
    box(1.16, 0.06, 0.86, DARK, { pos: [0, 0.86, 0] }),
  ];
  const c = ["#d9483b", "#3f6fb8", "#e0b13f", "#7a5bb0", "#fffaf0"];
  for (let i = 0; i < 14; i += 1)
    p.push(
      box(0.13, 0.05, 0.17, c[i % 5]!, {
        pos: [-0.4 + (i % 5) * 0.2, 0.9 + (i % 3) * 0.03, -0.2 + Math.floor(i / 5) * 0.2],
        rot: [0.2, i, 0.2],
      }),
    );
  return merge(p);
})();

/** お参りの 建物の 左右に つる、字の ない 白い ちょうちん（まん中の 位置）。 */
export const LANTERNS: readonly V3[] = [-1, 1].flatMap((s) =>
  Array.from({ length: 6 }, (_, i): V3 => [s * (3.35 + i * 0.62), 2.3, -11.2]),
);
function lanternRows(): Parts {
  const p: Parts = [];
  for (const s of [-1, 1]) {
    for (const x of [2.95, 6.85]) p.push(post(s * x, 1.45, -11.2, 0.06, 2.9, WOOD, 8));
    p.push(
      box(4.3, 0.1, 0.1, WOOD, { pos: [s * 4.9, 2.78, -11.2] }),
      box(4.7, 0.06, 0.42, DARK, { pos: [s * 4.9, 2.93, -11.2] }),
    );
  }
  for (const [x, y, z] of LANTERNS)
    p.push(
      ...chochin(x, y, z, 0.2, 0.5, "#fff6e2", "#3f3230"),
      box(0.025, 0.12, 0.025, "#3f3230", { pos: [x, y + 0.36, z], surf: null }),
    );
  return p;
}

/** 休む 所（赤い 布の いす・大きい 傘・台）。原点は いすの まん中の 地面。+z を 向く。 */
export const yasumiGeo = (() => {
  const p: Parts = [
    block(3.4, 0.2, 0.62, WOOD),
    box(3.46, 0.05, 0.68, "#c8392f", { pos: [0, 0.22, 0] }),
    box(3.46, 0.1, 0.02, "#c8392f", { pos: [0, 0.18, 0.34] }),
    post(1.35, 1.5, -0.75, 0.05, 3.0, DARK, 8),
    block(0.5, 0.1, 0.5, DARK, { pos: [1.35, 0, -0.75] }),
  ];
  // 台の 足と、赤い 布の 下の 金の ふち
  for (const x of [-1.5, -0.5, 0.5, 1.5])
    p.push(block(0.12, 0.16, 0.5, DARK, { pos: [x, 0, 0.08] }));
  p.push(box(3.47, 0.02, 0.022, "#e8bf62", { pos: [0, 0.145, 0.342], surf: null }));
  // 大きい 和がさ（骨の 線・白い 輪・はしの 金の 線・下の 骨組み）
  const [n, r] = [24, 1.72];
  const ring3 = (r0: number, y0: number, r1: number, y1: number, c: string, out = 1) => {
    const pos: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const at = (ra: number, y: number, t: number) => [Math.cos(t) * ra, y, Math.sin(t) * ra];
      const [q, w, e, u] = [at(r0, y0, a), at(r0, y0, b), at(r1, y1, a), at(r1, y1, b)];
      pos.push(
        ...(out > 0 ? [...q, ...w, ...e, ...w, ...u, ...e] : [...q, ...e, ...w, ...w, ...e, ...u]),
      );
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return paint(g, c, "fabric").translate(1.35, 0, -0.75);
  };
  p.push(
    ring3(0.02, 3.32, r * 0.5, 3.1, "#dc3f33"),
    ring3(r * 0.5, 3.1, r * 0.64, 3.03, "#fff4e2"),
    ring3(r * 0.64, 3.03, r * 0.95, 2.86, "#d8392e"),
    ring3(r * 0.95, 2.86, r, 2.82, "#e8bf62"),
    ring3(0.02, 3.28, r, 2.8, "#b8433a", -1),
    cyl(0.1, 0.14, "#3f3230", { pos: [1.35, 3.36, -0.75], surf: null }, 12),
  );
  for (let i = 0; i < n; i += 1)
    p.push(
      box(r * 0.99, 0.014, 0.016, "#7d2a24", { round: 0, surf: null })
        .rotateZ(-0.283)
        .translate(r / 2, 3.075, 0)
        .rotateY((i / n) * Math.PI * 2)
        .translate(1.35, 0, -0.75),
    );
  return merge(p);
})();
/** ぜんざい（赤い おわん・あずき・もち）。原点は 下の 面。 */
export const zenzaiGeo = merge([
  paint(new THREE.CylinderGeometry(0.095, 0.05, 0.085, 16), "#b5342a").translate(0, 0.045, 0),
  paint(new THREE.CylinderGeometry(0.088, 0.088, 0.01, 16), "#5b2b2c").translate(0, 0.084, 0),
  box(0.07, 0.025, 0.055, "#fffaf0", { pos: [0.005, 0.098, 0], rot: [0, 0.4, 0.05] }),
  box(0.04, 0.006, 0.03, "#d9a45c", { pos: [0.005, 0.113, 0], rot: [0, 0.4, 0.05] }),
  ...Array.from({ length: 9 }, (_, i) =>
    bud(Math.cos(i * 2.2) * 0.058, 0.092, Math.sin(i * 2.2) * 0.058, 0.012, 0.009, 0.01, "#7a3b38"),
  ),
]);

/** 放送の スピーカー（柱の 上）。原点は 地面。 */
export const speakerGeo = merge([
  post(0, 1.6, 0, 0.05, 3.2, "#8b8f97", 8),
  paint(new THREE.CylinderGeometry(0.28, 0.09, 0.42, 16), "#e9e6df")
    .rotateX(Math.PI / 2)
    .translate(0, 3.05, 0.25),
  paint(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 16), "#6b7078")
    .rotateX(Math.PI / 2)
    .translate(0, 3.05, 0.462),
]);

/** お賽銭の 箱（木）。 */
export const saisenGeo = merge([
  block(2.2, 0.75, 0.8, WOOD),
  ...Array.from({ length: 17 }, (_, i) =>
    box(0.05, 0.06, 0.8, DARK, { pos: [-1.0 + i * 0.125, 0.78, 0] }),
  ),
]);

/** 列を 分ける 木の さく（まん中の 道の 上）・石の 灯ろう・まわりの 草地。「かるい」では ちょうちんの 列と 雪を 出さない。 */
export function fenceGeo(low: boolean): THREE.BufferGeometry {
  const p: Parts = [block(110, 0.04, 90, "#b4c796", { pos: [0, -0.06, -8], surf: "grass" })];
  for (let z = 1; z >= -9; z -= 1.25) p.push(post(0, 0.35, z, 0.04, 0.7, "#c9a37a", 9));
  p.push(cyl(0.028, 10, "#e0531f", { pos: [0, 0.62, -4], rot: [1.571, 0, 0], surf: null }, 8));
  if (low) return merge(p);
  p.push(...lanternRows());
  // 日かげに のこった うすい 雪
  const rnd = random(88);
  for (let i = 0; i < 46; i += 1) {
    const s = i % 2 ? 1 : -1;
    const [x, z] = [s * (11.6 + rnd() * 8), 14 - rnd() * 42];
    p.push(
      paint(new THREE.CircleGeometry(1, 11), "#f7fbff")
        .rotateX(-Math.PI / 2)
        .scale(0.8 + rnd() * 1.5, 1, 0.5 + rnd() * 0.9)
        .rotateY(rnd() * 3)
        .translate(x, -0.034 + i * 0.0002, z),
    );
  }
  return merge(p);
}

/** 境内を かこむ 杉の 林。 */
export const WOODS: readonly TreeAt[] = (() => {
  const t: TreeAt[] = [
    { kind: "cedar", p: [-10.8, 0, -9.5], s: 0.95 },
    { kind: "cedar", p: [10.9, 0, -9.8], s: 1.05 },
    { kind: "cedar", p: [-11, 0, 2.8], s: 1.0 },
    { kind: "round", p: [11.2, 0, 6.8], s: 1.3, evergreen: true },
  ];
  const rnd = random(19);
  for (let i = 0; i < 26; i += 1) {
    const side = i % 3;
    t.push({
      kind: i % 5 === 3 ? "round" : "cedar",
      evergreen: true,
      far: true,
      p:
        side === 2
          ? [-20 + i * 1.6, 0, -30 - rnd() * 7]
          : [(side ? 1 : -1) * (14 + rnd() * 6), 0, 13 - (i / 26) * 40 - rnd() * 2],
      s: 0.95 + rnd() * 0.6,
    });
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i += 1)
      t.push({
        kind: "shrub",
        evergreen: true,
        p: [side * 10.6, 0, 11.5 - i * 4.1],
        size: [0.9, 0.6, 2.6],
        r: 0,
        bloom: i % 2 ? "#e8485a" : undefined,
      });
  return t;
})();

/** 境内の 地面（白い 玉じゃりと、大きさの ちがう 石の 道）。 */
export const keidai: PaintFloor = (ctx) => {
  ctx.fillStyle = "#e9e2d4";
  ctx.fillRect(-11, -14, 22, 30);
  const rnd = random(23);
  for (let i = 0; i < 90; i += 1)
    pool(
      ctx,
      -11 + rnd() * 22,
      -14 + rnd() * 30,
      1 + rnd() * 2,
      0.8 + rnd(),
      i % 2 ? "#fffaf070" : "#cfc5b250",
    );
  const pebble = (x: number, z: number) => {
    const r = 0.028 + rnd() * 0.03;
    ctx.fillStyle = "#a89d8980";
    ctx.beginPath();
    ctx.ellipse(x + 0.008, z + 0.014, r * 1.1, r * 0.85, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = ["#fbf8f0", "#ddd5c6", "#f0eadd", "#cdc5b6"][Math.floor(rnd() * 4)]!;
    ctx.beginPath();
    ctx.ellipse(x, z, r, r * 0.76, rnd() * 3, 0, 7);
    ctx.fill();
  };
  for (let i = 0; i < 9000; i += 1) pebble(-11 + rnd() * 22, -14 + rnd() * 30);
  // 石の 道（目地は 暗い 緑がかった 灰色）
  ctx.fillStyle = "#a7a18d";
  ctx.fillRect(-2.2, -14, 4.4, 30);
  for (let j = 0; j < 34; j += 1) {
    const z = 15.1 - j * 0.9;
    const cut = [
      [-1.98, -0.9, 0.35, 1.98],
      [-1.98, -0.2, 1.05, 1.98],
      [-1.98, -1.1, 0.0, 1.1, 1.98],
    ][j % 3]!;
    for (let k = 0; k + 1 < cut.length; k += 1) {
      const [a, b] = [cut[k]!, cut[k + 1]!];
      ctx.fillStyle = ["#ddd6c8", "#d2cabb", "#e4ddd0", "#d8d2c6"][(j * 3 + k) % 4]!;
      ctx.beginPath();
      ctx.roundRect(a + 0.015, z + 0.015, b - a - 0.03, 0.87, 0.05);
      ctx.fill();
      pool(ctx, a + rnd() * (b - a), z + rnd() * 0.8, 0.5, 0.34, k % 2 ? "#fff8ea66" : "#b3a99648");
    }
    for (const s of [-1, 1]) {
      ctx.fillStyle = j % 2 ? "#c9c1b1" : "#bdb5a5";
      ctx.fillRect(s * 2.09 - 0.09, z + 0.015, 0.18, 0.87);
    }
  }
  // 道の はしに こぼれた じゃり
  for (let i = 0; i < 700; i += 1)
    pebble((i % 2 ? 1 : -1) * (2.24 - rnd() * rnd() * 0.5), -14 + rnd() * 30);
  pool(ctx, 6.5, -1, 3.4, 4.2, "#8f806560");
  pool(ctx, -6.2, 5, 3.4, 3, "#8f806540");
  for (const [x, z] of [
    [-9.6, -9],
    [9.6, -9.4],
    [-9.8, 2.8],
    [9.8, 6.6],
  ] as const)
    shade(ctx, x, z, 2.6, true);
};

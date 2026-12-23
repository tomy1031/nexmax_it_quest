import * as THREE from "three";
import { block, box, cyl, merge, paint, ring } from "@/factory/kit";
import { bud, pool, post, random, type PaintFloor, type Parts } from "@/stages/travel-art/drawing";
import type { V3 } from "@/three/layout";

/**
 * 初詣の 神社（docs/design/13_週ごとの並び.md §21）の 形。+z が 入口（鳥居）、おくに お参りの 所。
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

/** しめなわ（太い なわと 白い 紙）。まん中が 原点。 */
export function shimenawaGeo(w: number): THREE.BufferGeometry {
  const p: Parts = [];
  const n = 18;
  for (let i = 0; i < n; i += 1) {
    const t = i / (n - 1) - 0.5;
    const r = 0.15 - Math.abs(t) * 0.16;
    p.push(
      bud(t * w, -Math.cos(t * Math.PI) * 0.16, 0, w / n, r, r, i % 2 ? "#e3c988" : "#d3b56e"),
    );
  }
  for (const t of [-0.3, -0.1, 0.1, 0.3])
    for (let k = 0; k < 3; k += 1)
      p.push(
        box(0.13, 0.17, 0.015, "#ffffff", {
          pos: [t * w + (k % 2 ? 0.05 : -0.03), -0.36 - k * 0.15, 0.02],
          rot: [0, 0, k % 2 ? 0.25 : -0.25],
        }),
      );
  return merge(p);
}

/** お守りと おみくじの 建物（窓口。原点は 台の 中心の 地面、+z を 向く）。 */
export function juyoshoGeo(): THREE.BufferGeometry {
  const p: Parts = [
    block(5.6, 0.95, 0.75, WOOD),
    box(5.7, 0.06, 0.95, "#d9b487", { pos: [0, 0.97, 0.03] }),
    block(5.8, 2.9, 0.12, "#fbf3e4", { pos: [0, 0, -1.9] }),
    box(5.6, 0.05, 0.4, "#c39a70", { pos: [0, 1.55, -1.7] }),
    box(5.6, 0.05, 0.4, "#c39a70", { pos: [0, 2.05, -1.7] }),
  ];
  for (const s of [-1, 1]) {
    p.push(block(0.12, 2.9, 2.0, "#fbf3e4", { pos: [s * 2.88, 0, -0.95] }));
    p.push(post(s * 2.85, 1.45, 0.42, 0.075, 2.9, DARK, 8));
    p.push(box(6.8, 0.16, 1.9, ROOF, { pos: [0, 3.2, -0.75 + s * 0.85], rot: [s * 0.36, 0, 0] }));
  }
  p.push(box(6.9, 0.2, 0.24, "#486259", { pos: [0, 3.55, -0.75] }));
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
  p.push(box(3.2, 0.1, 0.7, ROOF, { pos: [0, 2.1, 0.2], rot: [0.3, 0, 0] }));
  p.push(box(3.2, 0.1, 0.5, ROOF, { pos: [0, 2.12, -0.2], rot: [-0.3, 0, 0] }));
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

/** 休む 所（赤い 布の いす・大きい 傘・台）。原点は いすの まん中の 地面。+z を 向く。 */
export const yasumiGeo = (() => {
  const p: Parts = [
    block(3.4, 0.2, 0.62, WOOD),
    box(3.46, 0.05, 0.68, "#c8392f", { pos: [0, 0.22, 0] }),
    box(3.46, 0.1, 0.02, "#c8392f", { pos: [0, 0.18, 0.34] }),
    post(1.35, 1.5, -0.75, 0.05, 3.0, DARK, 8),
    paint(new THREE.ConeGeometry(1.7, 0.6, 18), "#d9483b").translate(1.35, 3.0, -0.75),
    paint(new THREE.CylinderGeometry(1.0, 1.02, 0.03, 18), "#fff6ea").translate(1.35, 2.93, -0.75),
  ];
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

/** 列を 分ける 木の さく（まん中の 道の 上）と、林・遠くの 山。 */
export function groveGeometry(low: boolean): THREE.BufferGeometry {
  const p: Parts = [block(90, 0.04, 70, "#a9bd8e", { pos: [0, -0.06, -8] })];
  for (let z = 1; z >= -9; z -= 1.25) p.push(post(0, 0.35, z, 0.035, 0.7, "#c9a37a", 7));
  p.push(box(0.05, 0.05, 10, "#d9483b", { pos: [0, 0.62, -4] }));
  const rnd = random(19);
  const n = low ? 26 : 44;
  for (let i = 0; i < n; i += 1) {
    const side = i % 3;
    const x = side === 2 ? -20 + rnd() * 40 : (side ? 1 : -1) * (12.5 + rnd() * 9);
    const z = side === 2 ? -30 - rnd() * 8 : 12 - rnd() * 40;
    const s = 1.7 + rnd() * 1.2;
    const c = ["#4d7a58", "#5b8962", "#406d50"][i % 3]!;
    p.push(post(x, s * 0.8, z, 0.18, s * 1.6, "#6b5140", 7));
    for (let k = 0; k < 3; k += 1)
      p.push(
        paint(new THREE.ConeGeometry(s * (1 - k * 0.24), s * 1.5, 8), c).translate(
          x,
          s * (1.7 + k * 0.85),
          z,
        ),
      );
  }
  for (let i = 0; i < 6; i += 1)
    p.push(bud(-42 + i * 17, -3, -66, 15, 13 + (i % 3) * 3, 6, i % 2 ? "#a7bccb" : "#b5c6d2"));
  return merge(p);
}

/** 境内の 地面（白い じゃりと、石の 道）。 */
export const keidai: PaintFloor = (ctx) => {
  ctx.fillStyle = "#e6dfd0";
  ctx.fillRect(-11, -14, 22, 30);
  const rnd = random(23);
  for (let i = 0; i < 700; i += 1) {
    ctx.fillStyle = i % 3 ? "#d6cdba" : "#f5f0e4";
    ctx.beginPath();
    ctx.arc(-11 + rnd() * 22, -14 + rnd() * 30, 0.03 + rnd() * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let j = 0; j < 30; j += 1)
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = ["#cfc7b8", "#d8d1c3", "#c8c0b1"][(i * 2 + j) % 3]!;
      ctx.fillRect(-2 + i + 0.02, 15 - j + 0.02 - (i % 2) * 0.5, 0.96, 0.96);
    }
  for (const x of [-2.12, 2.0]) {
    ctx.fillStyle = "#b9b1a2";
    ctx.fillRect(x, -14, 0.12, 30);
  }
  pool(ctx, 6.5, -1, 3.4, 4.2, "#c9bfae70");
  pool(ctx, -6.2, 5, 3.4, 3, "#c9bfae70");
};

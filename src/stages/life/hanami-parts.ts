import * as THREE from "three";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import {
  b,
  bud,
  chochin,
  lawnPaint,
  petalDrift,
  pool,
  post,
  random,
  soilPath,
  type PaintFloor,
  type Parts,
} from "@/stages/travel-art/drawing";
import { shade } from "@/stages/travel-art/garden";
import type { Ray } from "@/factory/atmosphere";
import type { TreeAt } from "@/factory/foliage";
import type { V3 } from "@/three/layout";

/** 花見の 公園（HanamiScene）の 形と 地面の 絵。箱と 円柱で 作る。 */

/** シートの まん中と、半分の 大きさ。 */
export const SHEET: [number, number] = [4.0, -3.2];
export const SHEET_HALF: [number, number] = [1.75, 1.35];
/** 桜の 木（並木と、シートの うしろの 大きい 木）。 */
export const TREES: readonly { p: V3; s: number; r: number }[] = [
  { p: [-5.5, 0, 8.4], s: 1.25, r: 0.4 },
  { p: [2.9, 0, 5.4], s: 1.2, r: 1.9 },
  { p: [-2.9, 0, 2.6], s: 1.2, r: 2.6 },
  { p: [-2.9, 0, -2.4], s: 1.3, r: 0.9 },
  { p: [-2.9, 0, -7.4], s: 1.25, r: 3.5 },
  { p: [2.5, 0, -8.6], s: 1.2, r: 5.0 },
  { p: [-2.9, 0, -12.6], s: 1.3, r: 1.3 },
  { p: [2.9, 0, -13.6], s: 1.25, r: 4.1 },
  // シートの うしろの 大きい 木（根の 上は えらんでは いけない 場所）
  { p: [5.6, 0, -6.9], s: 1.55, r: 0.2 },
  { p: [9.4, 0, -1.6], s: 1.3, r: 2.2 },
  { p: [9.0, 0, 4.6], s: 1.25, r: 3.0 },
  { p: [9.6, 0, -9.4], s: 1.35, r: 1.1 },
];
/** 川の むこうの 桜。 */
export const FAR_TREES = Array.from({ length: 11 }, (_, i) => ({
  p: [-21.5 - (i % 2) * 0.8, 0.5, 16 - i * 4.1] as V3,
  s: 1.35 + (i % 3) * 0.12,
  r: i * 1.7,
}));
/** 公園の 奥と 右の はしの 桜（遠くの 緑の 線を かくす）。 */
export const EDGE_TREES = Array.from({ length: 14 }, (_, i) => ({
  p: (i < 8
    ? [-5 + i * 3.1, 0, -20.5 - (i % 2) * 1.8]
    : [15.5 + (i % 2) * 1.6, 0, -15 + (i - 8) * 4.6]) as V3,
  s: 1.4 + (i % 3) * 0.14,
  r: i * 2.3,
}));
/** ぜんぶの 木（花見の 桜・川の むこう・奥の 林）。 */
export const GROVE: readonly TreeAt[] = [
  ...TREES.map((t): TreeAt => ({ kind: "sakura", ...t })),
  ...EDGE_TREES.map((t): TreeAt => ({ kind: "sakura", far: true, ...t })),
  ...FAR_TREES.map((t): TreeAt => ({ kind: "sakura", far: true, ...t })),
  ...Array.from({ length: 16 }, (_, i): TreeAt => ({
    kind: "round",
    far: true,
    p: i < 10 ? [-9 + i * 4.2, 0, -28 - (i % 2) * 3] : [22 + (i % 2) * 2.4, 0, -22 + (i - 10) * 6],
    s: 1.5 + (i % 3) * 0.25,
  })),
];
/** 大きい 木の 根もと（えらんでは いけない 場所）。 */
export const ROOT: [number, number] = [5.6, -5.75];

/** シート（青と 白の しま）。原点は まん中の 地面。 */
export function sheetGeometry(): THREE.BufferGeometry {
  const [w, d] = SHEET_HALF;
  const p: Parts = [box(w * 2, 0.03, d * 2, "#4f8fd0", { pos: [0, 0.025, 0] })];
  for (let i = 0; i < 5; i += 1)
    p.push(box(0.16, 0.032, d * 2, "#eaf4ff", { pos: [-w + 0.35 + i * 0.7, 0.026, 0] }));
  // ふちと、風で とばない ための 石
  for (const s of [-1, 1]) {
    p.push(box(w * 2, 0.034, 0.05, "#2f6aa8", { pos: [0, 0.027, s * (d - 0.025)] }));
    p.push(box(0.05, 0.034, d * 2, "#2f6aa8", { pos: [s * (w - 0.025), 0.027, 0] }));
    for (const t of [-1, 1])
      p.push(bud(s * (w - 0.12), 0.08, t * (d - 0.12), 0.1, 0.07, 0.09, "#a9a59d"));
  }
  return merge(p);
}

/** たたんだ シート。 */
export const foldedGeo = merge([
  block(0.5, 0.05, 0.4, "#4f8fd0"),
  block(0.48, 0.05, 0.39, "#eaf4ff", { pos: [0, 0.05, 0] }),
  block(0.5, 0.05, 0.4, "#4f8fd0", { pos: [0, 0.1, 0] }),
]);

/** くつ 1足（シートの 外に、先を 外へ 向けて そろえる）。 */
export function shoesGeometry(color: string): THREE.BufferGeometry {
  const p: Parts = [];
  for (const x of [-0.09, 0.09]) {
    p.push(bud(x, 0.05, 0.05, 0.062, 0.05, 0.1, color));
    p.push(box(0.1, 0.07, 0.14, color, { pos: [x, 0.055, -0.04] }));
    p.push(box(0.105, 0.02, 0.27, "#fbfbf6", { pos: [x, 0.012, 0.01] }));
  }
  return merge(p);
}

/** お弁当（ごはん・たまごやき・からあげ・野菜）。 */
export function bentoGeometry(color: string): THREE.BufferGeometry {
  const p: Parts = [
    block(0.36, 0.07, 0.24, color),
    box(0.33, 0.02, 0.21, "#2b2622", { pos: [0, 0.066, 0] }),
    box(0.15, 0.035, 0.18, "#fffdf5", { pos: [-0.085, 0.08, 0] }),
    bud(-0.085, 0.1, 0, 0.025, 0.018, 0.025, "#d6323c"),
    box(0.1, 0.05, 0.05, "#ffd45c", { pos: [0.05, 0.09, -0.055] }),
    box(0.1, 0.052, 0.012, "#e9b23a", { pos: [0.05, 0.091, -0.055] }),
    bud(0.12, 0.1, 0.05, 0.045, 0.035, 0.04, "#b8713a"),
    bud(0.045, 0.1, 0.055, 0.045, 0.035, 0.04, "#a5622f"),
    bud(0.13, 0.095, -0.05, 0.028, 0.028, 0.028, "#e64b3c"),
    bud(0.09, 0.09, 0.0, 0.05, 0.02, 0.025, "#6fae4e"),
  ];
  return merge(p);
}

/** 花見だんご（ピンク・白・緑）の 皿。 */
export function dangoGeometry(): THREE.BufferGeometry {
  const p: Parts = [cyl(0.27, 0.02, "#fffaf0", { pos: [0, 0.01, 0] }, 24)];
  for (let i = 0; i < 4; i += 1) {
    const z = -0.135 + i * 0.09;
    p.push(cyl(0.008, 0.42, "#c99a5b", { pos: [0.03, 0.055, z], rot: [0, 0, Math.PI / 2] }, 6));
    for (const [k, c] of [
      [0, "#f59ab5"],
      [1, "#fffdf6"],
      [2, "#9ccb74"],
    ] as const)
      p.push(
        paint(new THREE.SphereGeometry(0.043, 12, 8), c).translate(-0.12 + k * 0.083, 0.058, z),
      );
  }
  return merge(p);
}

/** お茶の ボトルと 紙の コップ。 */
export function drinksGeometry(): THREE.BufferGeometry {
  const p: Parts = [];
  for (const [x, c] of [
    [-0.1, "#7fae4a"],
    [0.06, "#e09a3a"],
  ] as const) {
    p.push(cyl(0.05, 0.24, c, { pos: [x, 0.12, 0] }, 12));
    p.push(cyl(0.052, 0.09, "#fffef6", { pos: [x, 0.12, 0] }, 12));
    p.push(cyl(0.024, 0.05, c, { pos: [x, 0.265, 0] }, 10));
    p.push(cyl(0.028, 0.03, "#ffffff", { pos: [x, 0.3, 0] }, 10));
  }
  return merge(p);
}
export const cupGeo = merge([
  cyl(0.036, 0.085, "#ffffff", { pos: [0, 0.043, 0] }, 12),
  cyl(0.037, 0.02, "#f39ab4", { pos: [0, 0.05, 0] }, 12),
  cyl(0.031, 0.004, "#b9d07a", { pos: [0, 0.086, 0] }, 12),
]);

/** おわった あとの ごみ（お弁当の 箱・ボトル・コップ）。 */
export const trashGeo: readonly THREE.BufferGeometry[] = [
  merge([
    block(0.38, 0.06, 0.26, "#3b3430"),
    box(0.33, 0.01, 0.21, "#7a6d64", { pos: [0, 0.062, 0] }),
    box(0.36, 0.02, 0.25, "#d9ecf5", { pos: [0.24, 0.05, 0.06], rot: [0, 0.4, 0.35] }),
  ]),
  merge([
    cyl(0.055, 0.24, "#cfe6c0", { pos: [0, 0.06, 0], rot: [0, 0, Math.PI / 2] }, 12),
    cyl(0.057, 0.09, "#7fae4a", { pos: [0, 0.06, 0], rot: [0, 0, Math.PI / 2] }, 12),
    cyl(0.026, 0.06, "#cfe6c0", { pos: [0.14, 0.06, 0], rot: [0, 0, Math.PI / 2] }, 10),
  ]),
  merge([
    cyl(0.05, 0.11, "#ffffff", { pos: [0, 0.05, 0], rot: [0, 0.5, Math.PI / 2] }, 12),
    cyl(0.051, 0.025, "#f39ab4", { pos: [0, 0.05, 0], rot: [0, 0.5, Math.PI / 2] }, 12),
  ]),
];
/** ごみ袋（ふくらむ）。 */
export const bagGeo = merge([
  bud(0, 0.24, 0, 0.26, 0.25, 0.23, "#f4f7fb"),
  bud(0.05, 0.12, 0.03, 0.27, 0.13, 0.24, "#e6ecf4"),
  cyl(0.05, 0.1, "#f4f7fb", { pos: [0, 0.51, 0] }, 8),
  bud(0, 0.58, 0, 0.1, 0.05, 0.08, "#ffffff"),
]);

/** 花びら 1枚（先に 切れこみ）。原点は 花の まん中がわ。+z を 向く。 */
function petalShape(r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, r * 0.1);
  s.bezierCurveTo(-r * 0.5, r * 0.35, -r * 0.52, r * 0.85, -r * 0.16, r * 1.02);
  s.lineTo(0, r * 0.88);
  s.lineTo(r * 0.16, r * 1.02);
  s.bezierCurveTo(r * 0.52, r * 0.85, r * 0.5, r * 0.35, 0, r * 0.1);
  return s;
}
/** 桜の 花 1つ。まん中の 色で 散る 前か どうかが 分かる（緑 = まだ・赤 = もうすぐ）。 */
export function blossomGeometry(r: number, core: "green" | "red"): THREE.BufferGeometry {
  const p: Parts = [];
  const [c1, c2] = core === "green" ? ["#7fb84e", "#a8d274"] : ["#c21f4e", "#e2557c"];
  for (let i = 0; i < 5; i += 1) {
    const a = (i * Math.PI * 2) / 5;
    const g = paint(new THREE.ShapeGeometry(petalShape(r), 8), "#ffe3ec");
    g.rotateX(-0.28).rotateZ(-a);
    p.push(g);
    const inner = paint(new THREE.ShapeGeometry(petalShape(r * 0.55), 6), "#ffc9da");
    inner
      .rotateX(-0.28)
      .translate(0, 0, r * 0.02)
      .rotateZ(-a);
    p.push(inner);
  }
  p.push(paint(new THREE.SphereGeometry(r * 0.2, 14, 10), c1).translate(0, 0, r * 0.06));
  p.push(paint(new THREE.SphereGeometry(r * 0.09, 10, 8), c2).translate(0, 0, r * 0.24));
  // おしべ
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI * 2) / 12 + 0.13;
    const l = r * (0.36 + (i % 3) * 0.05);
    p.push(
      cyl(r * 0.014, l, core === "green" ? "#fff6f2" : "#ee86a4", {}, 5)
        .translate(0, l / 2, 0)
        .rotateX(0.5)
        .rotateZ(-a),
    );
    p.push(
      paint(new THREE.SphereGeometry(r * 0.045, 6, 5), "#f4c542")
        .translate(0, l * Math.cos(0.5), l * Math.sin(0.5))
        .rotateZ(-a),
    );
  }
  return merge(p);
}
/** 花の ついた 枝（左右に のびる）。 */
export function twigGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    cyl(0.032, 2.4, "#7a4b3a", { pos: [0, 0.33, -0.12], rot: [0, 0, 1.52] }, 8),
    cyl(0.02, 0.9, "#87584a", { pos: [-0.5, 0.5, -0.16], rot: [0, 0, 1.1] }, 7),
    cyl(0.02, 0.8, "#87584a", { pos: [0.62, 0.52, -0.16], rot: [0, 0, -1.05] }, 7),
  ];
  for (const x of [-0.44, 0, 0.44])
    p.push(cyl(0.009, 0.34, "#8fae55", { pos: [x, 0.17, -0.07], rot: [-0.25, 0, 0] }, 6));
  // うしろの 花の かたまり
  const rnd = random(5);
  for (let i = 0; i < 26; i += 1) {
    const s = 0.1 + rnd() * 0.12;
    p.push(
      bud(
        (rnd() - 0.5) * 2.4,
        0.42 + rnd() * 0.42,
        -0.36 - rnd() * 0.25,
        s,
        s * 0.8,
        s * 0.7,
        ["#ffd3e0", "#ffe6ee", "#f9b7cb"][i % 3]!,
      ),
    );
  }
  return merge(p);
}

/** だんごの 屋台。原点は 台の 中心の 地面。+z を 向く。 */
export function stallGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    block(2.1, 0.85, 0.7, "#b8835a"),
    box(2.2, 0.05, 0.8, "#e2bd8c", { pos: [0, 0.87, 0] }),
    block(1.9, 0.5, 0.6, "#8a6a4c", { pos: [0, 0, -0.85] }),
  ];
  for (const x of [-1.05, 1.05])
    for (const z of [-1.2, 0.35]) p.push(block(0.08, 2.35, 0.08, "#7a5a44", { pos: [x, 0, z] }));
  for (let i = 0; i < 9; i += 1)
    p.push(
      box(0.27, 0.06, 2.1, i % 2 ? "#fff6ee" : "#e8799b", {
        pos: [-1.08 + i * 0.27, 2.42, -0.4],
        rot: [0.12, 0, 0],
      }),
      box(0.27, 0.2, 0.04, i % 2 ? "#fff6ee" : "#e8799b", { pos: [-1.08 + i * 0.27, 2.2, 0.63] }),
    );
  // 台の 上の だんご
  for (let i = 0; i < 9; i += 1)
    for (const [k, c] of [
      [0, "#9ccb74"],
      [1, "#fffdf6"],
      [2, "#f59ab5"],
    ] as const)
      p.push(
        paint(new THREE.SphereGeometry(0.055, 10, 8), c).translate(
          -0.8 + i * 0.2,
          0.97 + k * 0.1,
          0.08,
        ),
      );
  for (let i = 0; i < 9; i += 1)
    p.push(post(-0.8 + i * 0.2, 1.05, 0.08, 0.009, 0.36, "#c99a5b", 5));
  return merge(p);
}

/**
 * ちょうちんの 列（柱と 柱の 間の ひもに 下げる。いちばん 手前の 柱は 道から はなす）。
 * 左の いちばん 手前は 出さない（お願いの 看板の 字に かかる）。
 */
export function lanternGeometry(low: boolean): THREE.BufferGeometry {
  const p: Parts = [];
  const gap = 4.6;
  const row = (k: number) => (k === 0 ? 3.05 : 1.95);
  for (const s of [-1, 1]) {
    const first = s < 0 ? 1 : 0;
    for (let k = first; k < 6; k += 1) {
      const [x, z] = [s * row(k), 8.6 - k * gap];
      p.push(post(x, 1.52, z, 0.045, 3.04, "#b98a63", 8));
      p.push(bud(x, 3.08, z, 0.07, 0.07, 0.07, "#e9c98f", 0, null));
    }
    for (let k = first; k < 5; k += 1) {
      const z0 = 8.6 - k * gap;
      const x = (t: number) => s * THREE.MathUtils.lerp(row(k), row(k + 1), t);
      const y = (t: number) => 3.02 - Math.sin(t * Math.PI) * 0.36;
      const n = low ? 3 : 4;
      for (let i = 0; i < n; i += 1) {
        const t = (i + 0.5) / n;
        const c = (i + k) % 2 ? "#fff4e4" : "#ff8fae";
        p.push(...chochin(x(t), y(t) - 0.24, z0 - t * gap, 0.15, 0.36, c));
      }
      for (let i = 0; i < 6; i += 1) {
        const [a, c] = [i / 6, (i + 1) / 6];
        const from = new THREE.Vector3(x(a), y(a), z0 - a * gap);
        const to = new THREE.Vector3(x(c), y(c), z0 - c * gap);
        const d = to.clone().sub(from);
        const l = d.length();
        p.push(
          box(0.014, 0.014, l, "#8a6a55", { surf: null })
            .applyQuaternion(
              new THREE.Quaternion().setFromUnitVectors(
                new THREE.Vector3(0, 0, 1),
                d.divideScalar(l),
              ),
            )
            .translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2),
        );
      }
    }
  }
  return merge(p);
}

/** 太陽の 方（右の 手前の 上。看板の 字と 人の 顔に 日が 当たる）。 */
export const SUN: V3 = [7.5, 11.5, 6];
/**
 * 花の 間から さす 日の すじ [x, z, はば]（x・z は 地面に 当たる 所）。並木の おくから こちらへ さす。
 * 道を 歩く 人から 広い 面が 見える 向きに する。看板の 字の 前には 出さない。
 */
export const SUN_RAYS: readonly Ray[] = (
  [
    [-1.5, -4.6, 1.1],
    [0.6, -7.2, 1.5],
    [-0.6, -10.6, 1.9],
    [1.4, -13.6, 2.2],
    [6.9, -8.6, 1.8],
  ] as const
).map(([x, z, width]) => ({ from: [x + 1.9, 5.5, z - 2.6], to: [x, 0, z], width }));

/** 菜の花（公園の おくと 右の はし。歩ける 所の 外）。 */
function nanohana(low: boolean): Parts {
  const p: Parts = [];
  const rnd = random(63);
  /** 丸く 光る こんもりした 形（面の 向きを 中心から 外へ そろえる）。 */
  const puff = (color: string, r: number, size: V3, at: V3) => {
    const g = new THREE.IcosahedronGeometry(1, 0).rotateY(rnd() * 6);
    const pos = g.getAttribute("position");
    g.setAttribute("normal", pos.clone());
    p.push(
      paint(g, color)
        .scale(size[0] * r, size[1] * r, size[2] * r)
        .translate(...at),
    );
  };
  const clump = (x: number, z: number) => {
    const s = 0.8 + rnd() * 0.45;
    puff("#8fc95c", 0.42 * s, [1.25, 0.95, 1], [x, 0.1, z]);
    for (let i = 0; i < (low ? 1 : 4); i += 1)
      puff(
        ["#ffe95a", "#fff28c", "#ffe13a", "#fff07a"][i]!,
        0.17 * s * (low ? 1.9 : 1),
        [1.25, 0.72, 1.2],
        [x + (rnd() - 0.5) * 0.75, (0.36 + rnd() * 0.12) * s, z + (rnd() - 0.5) * 0.55],
      );
  };
  const gap = low ? 1.15 : 0.7;
  for (let x = -5.2; x < 13; x += gap) clump(x, -16.6 - rnd() * 1.1);
  for (let z = -15.4; z < 9; z += gap) clump(12.2 + rnd() * 0.9, z);
  return p;
}

/** 水に うかぶ 花びら（岸に よるほど 多い）。 */
function petalRafts(low: boolean): Parts {
  const rnd = random(8);
  const pos: number[] = [];
  const col: number[] = [];
  const tones = ["#ffdce7", "#fbc0d2", "#fff3f7"].map((c) => new THREE.Color(c));
  const n = low ? 260 : 760;
  for (let i = 0; i < n; i += 1) {
    const near = rnd() > 0.3;
    // ところどころ かたまる（花いかだ）
    const flow = Math.floor(rnd() * 15) * 3.4 - 32 + (rnd() + rnd() - 1) * 2.6;
    const x = near ? -6.85 - rnd() * rnd() * 3.6 : -17.5 + rnd() * rnd() * 3.4;
    const a = rnd() * 6.3;
    const r = (0.05 + rnd() * 0.055) * (low ? 1.5 : 1);
    const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
    const at = [
      [x + c, flow + s],
      [x - s * 0.7, flow + c * 0.7],
      [x - c, flow - s],
      [x + s * 0.7, flow - c * 0.7],
    ] as const;
    const t = tones[i % 3]!;
    for (const k of [0, 2, 1, 0, 3, 2]) {
      pos.push(at[k]![0], -0.105, at[k]![1]);
      col.push(t.r, t.g, t.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  const painted = paint(g, "#ffffff");
  painted.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return [painted];
}

/** 川の むこうの 町・土手・手すり・ベンチ・遠くの 地面。 */
export function farGeometry(low: boolean): THREE.BufferGeometry {
  const p: Parts = [
    block(70, 0.04, 90, "#b9dc95", { pos: [28.2, -0.06, -8] }),
    // 向こう岸
    block(50, 0.6, 90, "#a9d08a", { pos: [-43, -0.1, -8] }),
    block(0.5, 0.75, 90, "#d8d0c0", { pos: [-18, -0.2, -8] }),
    // 手前の 岸の 石
    block(0.45, 0.5, 90, "#d8d0c0", { pos: [-6.6, -0.42, -8] }),
  ];
  // 手すり
  for (let z = 10; z >= -22; z -= 1.6) p.push(post(-6.3, 0.45, z, 0.035, 0.9, "#f3efe6", 6));
  for (const y of [0.45, 0.86]) p.push(b(-6.3, y, -6, 0.05, 0.05, 33, "#f3efe6"));
  // 町の 建物（窓の 列つき）
  const rnd = random(41);
  const walls = ["#cfe0ee", "#f3e4d2", "#dfe8f5", "#f6d9d0", "#d4e8dc", "#e9e2f3"];
  for (let i = 0; i < 17; i += 1) {
    const w = 3.6 + rnd() * 3;
    const h = 7 + rnd() * 15;
    const z = 22 - i * 4.4;
    const x = -33 - rnd() * 7;
    p.push(block(5, h, w, walls[i % walls.length]!, { pos: [x, 0.4, z] }));
    p.push(block(5.3, 0.4, w + 0.3, "#8fa3b8", { pos: [x, 0.4 + h, z] }));
    const floors = Math.floor(h / (low ? 3 : 1.7));
    for (let f = 0; f < floors; f += 1)
      p.push(b(x + 2.52, 1.7 + (f * (h - 1.6)) / floors, z, 0.05, 0.7, w * 0.78, "#8fb8d6"));
  }
  p.push(...nanohana(low), ...petalRafts(low));
  // 白い 橋
  p.push(b(-12.3, 2.0, -31, 14, 0.5, 3, "#f6efe4"));
  for (let i = 0; i < 4; i += 1)
    p.push(block(0.7, 2.6, 2.4, "#e6dccb", { pos: [-17 + i * 3.2, -0.6, -31] }));
  // ベンチ
  for (const z of [0.2, -10]) {
    p.push(
      b(-5.5, 0.44, z, 0.45, 0.06, 1.6, "#b98a5c"),
      b(-5.28, 0.75, z, 0.06, 0.34, 1.6, "#b98a5c"),
    );
    for (const s of [-0.6, 0.6])
      p.push(block(0.4, 0.42, 0.07, "#5a5f66", { pos: [-5.5, 0, z + s] }));
  }
  return merge(p);
}

/** 大きい 木の 地面の 根。 */
export function rootsGeometry(): THREE.BufferGeometry {
  const p: Parts = [];
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    const l = 1.1 + (i % 3) * 0.35;
    p.push(
      paint(new THREE.ConeGeometry(0.13, l, 6), i % 2 ? "#7a4b3a" : "#87584a")
        .rotateX(Math.PI / 2)
        .scale(1, 0.75, 1)
        .translate(0, 0.02, l / 2 + 0.15)
        .rotateY(a),
    );
  }
  return merge(p);
}

/** 屋形船（川を ゆっくり 進む）。 */
export const boatGeo = merge([
  block(1.7, 0.45, 5.2, "#7a4b3a"),
  box(1.8, 0.08, 5.3, "#e8c79a", { pos: [0, 0.48, 0] }),
  block(1.4, 0.95, 3.6, "#fff3df", { pos: [0, 0.5, 0] }),
  block(1.46, 0.4, 3.0, "#ffd98a", { pos: [0, 0.8, 0] }),
  box(1.9, 0.14, 4.1, "#4b5a78", { pos: [0, 1.5, 0] }),
  ...[-1, 1].flatMap((s) =>
    [-1.5, -0.75, 0, 0.75, 1.5].map((z) => bud(s * 0.95, 1.3, z, 0.1, 0.13, 0.1, "#ee5b4b")),
  ),
]);

/** 木もれ日（花の すき間から 落ちる 丸い 光。かたまって 重なる）。 */
function komorebi(
  ctx: CanvasRenderingContext2D,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  n: number,
  color: string,
  seed: number,
): void {
  const rnd = random(seed);
  for (let i = 0; i < n; i += 1) {
    const [x, z] = [x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0)];
    for (let k = 0; k < 4; k += 1) {
      const r = 0.08 + rnd() * 0.2;
      pool(ctx, x + (rnd() - 0.5) * 0.7, z + (rnd() - 0.5) * 0.5, r * 1.3, r, `${color}8c`);
    }
  }
}

/** 芝生と、道の ふち・木の 根もとに たまった 花びら。 */
export const LAWN_AREA = [-6.4, -18, 11.6, 11] as const;
export const ground: PaintFloor = (ctx) => {
  lawnPaint(ctx, LAWN_AREA, 29, 160);
  // 花の 天井の かげ（うすい むらさき）と、日の 当たる 所
  ctx.globalCompositeOperation = "multiply";
  for (const t of TREES)
    pool(ctx, t.p[0] - SUN[0] * 0.16, t.p[2] - SUN[2] * 0.16, 3.3 * t.s, 2.9 * t.s, "#8e93cdc4");
  ctx.globalCompositeOperation = "source-over";
  pool(ctx, SHEET[0] - 0.4, SHEET[1] + 3.4, 4.6, 2.7, "#fdf09a5c");
  komorebi(ctx, LAWN_AREA, 620, "#fdf3a0", 19);
  for (const t of TREES) {
    shade(ctx, t.p[0], t.p[2], 2 * t.s);
    petalDrift(ctx, t.p[0], t.p[2], 1.7 * t.s, 1.3 * t.s, 330, Math.round(t.p[2] * 9 + 200));
  }
  for (let z = -17; z < 11; z += 1.3)
    for (const s of [-1, 1])
      petalDrift(
        ctx,
        s * (1.98 + 0.12 * Math.sin(z * 2)),
        z,
        0.42,
        1.1,
        84,
        Math.round(z * 31 + s),
      );
  const rnd = random(29);
  for (let i = 0; i < 700; i += 1) {
    ctx.fillStyle = ["#ffd0de", "#fff2f6", "#f8b3c8"][i % 3]!;
    ctx.beginPath();
    ctx.ellipse(-6 + rnd() * 17, -18 + rnd() * 29, 0.04, 0.026, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
};
/** 土の 道。 */
export const PATH_AREA = [-2.1, -18, 2.1, 11] as const;
export const path: PaintFloor = (ctx) => {
  soilPath(ctx, PATH_AREA, 1.72);
  ctx.globalCompositeOperation = "source-atop";
  for (let z = -16; z < 11; z += 2.5) pool(ctx, Math.sin(z * 1.7) * 0.8, z, 2.1, 1.0, "#9a8ec28c");
  komorebi(ctx, PATH_AREA, 420, "#fff3cc", 47);
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 26; i += 1) {
    const s = i % 2 ? 1 : -1;
    petalDrift(ctx, s * (1.42 - (i % 5) * 0.09), -17 + i * 1.1, 0.26, 0.9, 60, i * 7 + 3);
  }
  const rnd = random(77);
  for (let i = 0; i < 240; i += 1) {
    ctx.fillStyle = ["#ffc7d8", "#fff2f6", "#f8b3c8"][i % 3]!;
    ctx.beginPath();
    ctx.ellipse((rnd() - 0.5) * 3.2, -18 + rnd() * 29, 0.036, 0.024, rnd() * 3, 0, 7);
    ctx.fill();
  }
};

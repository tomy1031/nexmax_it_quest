import * as THREE from "three";
import { artGeometry, type ArtItem } from "@/factory/art";
import type { TreeAt } from "@/factory/foliage";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import {
  b,
  bud,
  chochin,
  HALO,
  lawnPaint,
  pool,
  post,
  random,
  STEAM,
  type PaintFloor,
  type Parts,
} from "@/stages/travel-art/drawing";
import { shade } from "@/stages/travel-art/garden";
import type { V3 } from "@/three/layout";

/**
 * 川の そばの 夏祭りの 広場（docs/design/13_週ごとの並び.md §20）の 形。
 * +z が 入口。道の 両がわに 屋台 → まん中に やぐら（盆踊り）→ おくに 川（花火）。
 */
/** やぐらの まん中。 */
export const YAGURA: [number, number] = [0, -9.6];
/** 川の 手前の はし。 */
export const RIVER_Z = -17.4;

export type StallKind = "takoyaki" | "kakigori" | "yoyo" | "yakisoba" | "ringo" | "wataame";
export const STALLS: readonly {
  kind: StallKind;
  p: V3;
  yaw: number;
  cloth: string;
  price: number;
}[] = [
  { kind: "takoyaki", p: [-4.1, 0, 5.4], yaw: Math.PI / 2, cloth: "#d9483b", price: 600 },
  { kind: "kakigori", p: [-4.1, 0, 1.6], yaw: Math.PI / 2, cloth: "#3f86c8", price: 400 },
  { kind: "yoyo", p: [-4.1, 0, -2.2], yaw: Math.PI / 2, cloth: "#2f9a86", price: 300 },
  { kind: "yakisoba", p: [4.1, 0, 5.4], yaw: -Math.PI / 2, cloth: "#e08a2c", price: 600 },
  { kind: "ringo", p: [4.1, 0, 1.6], yaw: -Math.PI / 2, cloth: "#c23f66", price: 500 },
  { kind: "wataame", p: [4.1, 0, -2.2], yaw: -Math.PI / 2, cloth: "#7a5bb0", price: 500 },
];

const TOP = 0.92;
/** 台の 上の 物（屋台ごと）。 */
function goods(kind: StallKind): Parts {
  const p: Parts = [];
  if (kind === "takoyaki") {
    p.push(box(1.5, 0.05, 0.42, "#3a3f47", { pos: [-0.15, TOP + 0.02, 0.05] }));
    for (let i = 0; i < 24; i += 1)
      p.push(
        bud(
          -0.8 + (i % 8) * 0.185,
          TOP + 0.075,
          -0.08 + Math.floor(i / 8) * 0.13,
          0.056,
          0.05,
          0.056,
          i % 5 ? "#c9803e" : "#dba063",
        ),
      );
    p.push(...takoyakiParts([0.82, TOP, 0.08]));
  }
  if (kind === "kakigori")
    for (const [i, c] of ["#ee5b62", "#5fb0ea", "#7cc36a", "#f3c948"].entries())
      p.push(...kakigoriParts([-0.7 + i * 0.44, TOP, 0.08], c));
  if (kind === "yakisoba") {
    p.push(box(1.1, 0.05, 0.5, "#3a3f47", { pos: [-0.35, TOP + 0.02, 0.03] }));
    const rnd = random(5);
    for (let i = 0; i < 40; i += 1)
      p.push(
        box(0.2, 0.025, 0.025, i % 7 === 0 ? "#8cc26a" : i % 3 ? "#a9683a" : "#bb7a45", {
          pos: [-0.35 + (rnd() - 0.5) * 0.7, TOP + 0.06 + rnd() * 0.07, 0.03 + (rnd() - 0.5) * 0.3],
          rot: [0, rnd() * 3, (rnd() - 0.5) * 0.5],
        }),
      );
    p.push(box(0.36, 0.05, 0.24, "#fdf8ec", { pos: [0.62, TOP + 0.03, 0.08] }));
    p.push(bud(0.62, TOP + 0.07, 0.08, 0.15, 0.05, 0.1, "#a9683a"));
    p.push(bud(0.7, TOP + 0.11, 0.08, 0.035, 0.02, 0.03, "#d9483b"));
  }
  if (kind === "ringo")
    for (let i = 0; i < 6; i += 1) {
      const x = -0.75 + i * 0.3;
      p.push(bud(x, TOP + 0.12, 0.08, 0.1, 0.1, 0.1, "#d42f2f"));
      p.push(bud(x - 0.035, TOP + 0.16, 0.15, 0.022, 0.03, 0.02, "#ffd9d2"));
      p.push(post(x, TOP + 0.29, 0.08, 0.01, 0.2, "#f0dcb4", 5));
    }
  if (kind === "wataame")
    for (let i = 0; i < 5; i += 1) {
      const c = ["#ffd7e6", "#ffffff", "#cfe8ff"][i % 3]!;
      const x = -0.72 + i * 0.36;
      p.push(post(x, TOP + 0.14, 0.06, 0.012, 0.28, "#f0dcb4", 5));
      p.push(bud(x, TOP + 0.38, 0.06, 0.15, 0.18, 0.14, c));
      p.push(bud(x + 0.07, TOP + 0.46, 0.08, 0.09, 0.09, 0.09, c));
    }
  return p;
}
/** たこ焼き（舟の 皿に 6つ）。 */
export function takoyakiParts([x, y, z]: V3): Parts {
  const p: Parts = [box(0.3, 0.03, 0.19, "#e9cf9d", { pos: [x, y + 0.015, z] })];
  for (let i = 0; i < 6; i += 1) {
    const [dx, dz] = [-0.09 + (i % 3) * 0.09, i < 3 ? -0.043 : 0.043];
    p.push(bud(x + dx, y + 0.065, z + dz, 0.046, 0.042, 0.046, "#c9803e"));
    p.push(bud(x + dx, y + 0.097, z + dz, 0.034, 0.014, 0.034, "#6b3416"));
    p.push(box(0.03, 0.006, 0.01, "#6fae52", { pos: [x + dx, y + 0.112, z + dz], rot: [0, i, 0] }));
  }
  p.push(post(x + 0.1, y + 0.16, z, 0.005, 0.15, "#e6c98c", 4));
  return p;
}
/** かき氷（白い 氷に 色の シロップ）。 */
export function kakigoriParts([x, y, z]: V3, syrup: string): Parts {
  return [
    paint(new THREE.CylinderGeometry(0.085, 0.055, 0.14, 12), "#fffaf0").translate(x, y + 0.07, z),
    paint(new THREE.CylinderGeometry(0.0865, 0.083, 0.03, 12), "#3f86c8").translate(x, y + 0.1, z),
    bud(x, y + 0.17, z, 0.09, 0.08, 0.09, "#f4fbff"),
    bud(x, y + 0.21, z, 0.075, 0.065, 0.075, syrup),
    box(0.012, 0.14, 0.012, "#ee5b62", { pos: [x + 0.05, y + 0.27, z + 0.02], rot: [0, 0, -0.35] }),
  ];
}
/** 食べる 時に 手前に 出す 2つ（たこ焼きと かき氷）。 */
export const snackGeo = merge([
  ...takoyakiParts([-0.2, 0, 0]),
  ...kakigoriParts([0.12, 0, 0.02], "#ee5b62"),
]);

/** 屋台 1つ（原点は 台の 中心の 地面。+z を 向く）。ヨーヨーつりは 低い 水の 台。 */
export function stallGeo(kind: StallKind, cloth: string): THREE.BufferGeometry {
  const p: Parts = [];
  if (kind === "yoyo") {
    p.push(
      block(2.0, 0.36, 1.0, "#e9eef2", { pos: [0, 0, 0.1] }),
      box(1.88, 0.02, 0.9, "#58b6dd", { pos: [0, 0.372, 0.1] }),
    );
    for (const s of [-1, 1]) {
      p.push(box(0.07, 0.12, 1.0, "#3f86c8", { pos: [s * 0.97, 0.38, 0.1] }));
      p.push(box(2.0, 0.12, 0.07, "#3f86c8", { pos: [0, 0.38, 0.1 + s * 0.47] }));
    }
  } else {
    p.push(
      block(2.1, 0.86, 0.72, "#c9986a", { surf: "plank" }),
      box(2.16, 0.05, 0.8, "#ecd0a4", { pos: [0, 0.89, 0] }),
      box(2.12, 0.72, 0.03, cloth, { pos: [0, 0.48, 0.375], surf: "fabric" }),
      box(2.12, 0.07, 0.034, "#fff6ea", { pos: [0, 0.15, 0.377], surf: null }),
      box(2.12, 0.07, 0.034, "#fff6ea", { pos: [0, 0.81, 0.377], surf: null }),
      ...goods(kind),
    );
  }
  for (const x of [-1.1, 1.1])
    for (const z of [-1.2, 0.4]) p.push(post(x, 1.22, z, 0.045, 2.44, "#c79a68", 9));
  // 布の 屋根（しま）と 前の たれ
  const n = 9;
  for (let i = 0; i < n; i += 1) {
    const c = i % 2 ? "#fff6ea" : cloth;
    const x = -1.12 + (i * 2.24) / (n - 1);
    p.push(
      box(0.285, 0.05, 1.05, c, { pos: [x, 2.62, 0.13], rot: [0.32, 0, 0] }),
      box(0.285, 0.05, 1.05, c, { pos: [x, 2.62, -0.83], rot: [-0.32, 0, 0] }),
      box(0.285, 0.22, 0.04, c, { pos: [x, 2.35, 0.64] }),
    );
  }
  // うしろの 幕
  p.push(box(2.24, 2.2, 0.03, cloth, { pos: [0, 1.37, -1.24], surf: "fabric" }));
  // 横の 布（上の 半分）と、台の 上の はだか電球
  for (const x of [-1.13, 1.13]) {
    p.push(box(0.03, 0.62, 1.5, cloth, { pos: [x, 2.1, -0.42], surf: "fabric" }));
    p.push(box(0.034, 0.07, 1.5, "#fff6ea", { pos: [x, 1.82, -0.42], surf: null }));
  }
  p.push(cyl(0.012, 0.3, "#5b3d33", { pos: [0, 2.3, 0.1], surf: null }, 6));
  p.push(paint(new THREE.SphereGeometry(0.075, 12, 9), "#fff3c4").translate(0, 2.12, 0.1));
  return merge(p);
}

/** 水に うかぶ ヨーヨー（しま もよう）。ring は ゴムの 輪（水の 上か、水の 中か）。 */
export function yoyoGeo(color: string, ring: "up" | "down" | "under"): THREE.BufferGeometry {
  const r = 0.115;
  const p: Parts = [paint(new THREE.SphereGeometry(r, 20, 14), color).translate(0, 0.05, 0)];
  for (const [y, c] of [
    [0.09, "#ffffff"],
    [0.02, "#ffe08a"],
  ] as const) {
    const rr = Math.sqrt(Math.max(0, r * r - (y - 0.05) ** 2)) + 0.002;
    p.push(
      paint(new THREE.TorusGeometry(rr, 0.007, 6, 22), c)
        .rotateX(Math.PI / 2 + 0.15)
        .translate(0, y, 0),
    );
  }
  p.push(post(0, 0.168, 0, 0.016, 0.03, color, 6));
  if (ring === "up") {
    // 輪が 水の 上に 立って 見える
    p.push(
      box(0.008, 0.008, 0.13, "#fff2c4", { pos: [0, 0.16, 0.07], rot: [0.5, 0, 0] }),
      paint(new THREE.TorusGeometry(0.052, 0.009, 7, 20), "#fff2c4")
        .rotateX(-0.6)
        .translate(0, 0.12, 0.15),
    );
  } else {
    const c = ring === "down" ? "#b9e2ee" : "#aedbea";
    p.push(
      paint(new THREE.TorusGeometry(0.052, 0.008, 7, 20), c)
        .rotateX(Math.PI / 2)
        .translate(ring === "down" ? 0.02 : -0.05, 0.012, 0.15),
    );
  }
  return merge(p);
}
/** つる 道具（紙の ひもと、先の 金の 輪）。 */
export const hookGeo = merge([
  // ねじった 紙の ひも
  ...Array.from({ length: 16 }, (_, i) =>
    box(0.013, 0.021, 0.005, i % 2 ? "#fffdf6" : "#e9e2d2", {
      pos: [Math.sin(i * 0.5) * 0.004, 0.012 + i * 0.019, 0],
      rot: [0, i * 0.75, 0.12],
    }),
  ),
  paint(new THREE.TorusGeometry(0.022, 0.005, 6, 14, Math.PI * 1.4), "#c9a24a").translate(
    0,
    -0.012,
    0,
  ),
]);

/** やぐら（四角い 高い 台・紅白の 布・太鼓）。原点は まん中の 地面。 */
export function yaguraGeo(): THREE.BufferGeometry {
  const p: Parts = [
    block(3.2, 0.16, 3.2, "#b98a5c"),
    block(2.9, 0.16, 2.9, "#c99a6a", { pos: [0, 0.16, 0] }),
    box(2.9, 0.14, 2.9, "#c99a6a", { pos: [0, 2.16, 0] }),
    // 屋根
    paint(new THREE.ConeGeometry(2.3, 0.85, 4), "#c2452f")
      .rotateY(Math.PI / 4)
      .translate(0, 4.72, 0),
    box(3.0, 0.1, 3.0, "#8a5a3a", { pos: [0, 4.28, 0] }),
  ];
  for (const x of [-1.32, 1.32])
    for (const z of [-1.32, 1.32]) p.push(post(x, 2.2, z, 0.075, 4.2, "#a4744c", 8));
  for (let side = 0; side < 4; side += 1)
    for (let i = 0; i < 10; i += 1) {
      const c = i % 2 ? "#ffffff" : "#d9483b";
      const u = -1.31 + i * 0.291;
      const g = [
        box(0.292, 0.72, 0.03, c, { pos: [u, 1.76, 1.42] }),
        box(0.292, 0.42, 0.03, c, { pos: [u, 2.45, 1.42] }),
      ];
      for (const x of g) p.push(x.rotateY((side * Math.PI) / 2));
    }
  // 太鼓（台の 上。前を 向く）
  p.push(
    paint(new THREE.CylinderGeometry(0.42, 0.42, 0.62, 18), "#8f3b2a")
      .rotateX(Math.PI / 2)
      .translate(-0.1, 3.0, 0.7),
    paint(new THREE.CylinderGeometry(0.4, 0.4, 0.64, 18), "#fff4dc")
      .rotateX(Math.PI / 2)
      .translate(-0.1, 3.0, 0.7),
    block(0.6, 0.4, 0.4, "#6b4a35", { pos: [-0.1, 2.23, 0.7] }),
  );
  return merge(p);
}

/** 屋台の 布の 絵と、台の 上の 湯気・明かり。絵は matsuri-art（ます目 4×2。0〜5 は 屋台の 順）。 */
const CELL: Record<StallKind, number> = {
  takoyaki: 0,
  kakigori: 1,
  yoyo: 2,
  yakisoba: 3,
  ringo: 4,
  wataame: 5,
};
export function stallArt(): { cloth: THREE.BufferGeometry; steam: THREE.BufferGeometry } {
  const cloth: ArtItem[] = [];
  const steam: ArtItem[] = [];
  for (const s of STALLS) {
    const [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)];
    const at = (x: number, y: number, z: number): V3 => [
      s.p[0] + x * cos + z * sin,
      y,
      s.p[2] - x * sin + z * cos,
    ];
    const cell = CELL[s.kind];
    // うしろの 幕（大きく 1つ）・横の 布（外と 中）・前の 布
    cloth.push({ at: at(0.42, 1.62, -1.215), size: [1.15, 1.15], yaw: s.yaw, cell });
    for (const e of [-1, 1])
      cloth.push({
        at: at(e * 1.155, 2.13, -0.42),
        size: [0.5, 0.5],
        yaw: s.yaw + e * 1.5708,
        cell,
      });
    if (s.kind !== "yoyo")
      for (const x of [-0.7, 0, 0.7])
        cloth.push({ at: at(x, 0.48, 0.396), size: [0.5, 0.5], yaw: s.yaw, cell });
    if (s.kind === "takoyaki" || s.kind === "yakisoba")
      for (const [x, z, k] of [
        [-0.45, 0.06, 1],
        [0.1, 0.02, 0.8],
      ] as const)
        steam.push({
          at: at(x, 1.0 + k * 0.4, z),
          size: [0.7 * k, 0.85 * k],
          yaw: s.yaw,
          cell: STEAM,
        });
  }
  return { cloth: artGeometry(cloth, [4, 2]), steam: artGeometry(steam, [4, 2]) };
}

/**
 * ちょうちんの 列。やぐらから 四方の 柱へ、屋台の 角から 角へ 道の 上を わたす。
 * glow は 明かりなので 光る 素材、halo は うしろの 丸い 明かり（入口の 方を 向く）。
 */
export function lanternLines(low: boolean): {
  glow: THREE.BufferGeometry;
  rope: THREE.BufferGeometry;
  halo: THREE.BufferGeometry;
} {
  const glow: Parts = [];
  const rope: Parts = [];
  const halo: ArtItem[] = [];
  const line = (a: V3, c: V3, n: number, sag: number, seed: number, r: number) => {
    const at = (t: number): V3 => [
      a[0] + (c[0] - a[0]) * t,
      a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag,
      a[2] + (c[2] - a[2]) * t,
    ];
    for (let i = 0; i < n; i += 1) {
      const [x, y, z] = at((i + 0.5) / n);
      const [paper, ...caps] = chochin(
        x,
        y - r * 1.5,
        z,
        r,
        r * 2.5,
        (i + seed) % 2 ? "#ffe2a8" : "#ff6a48",
      );
      glow.push(paper!);
      rope.push(...caps);
      halo.push({ at: [x, y - r * 1.5, z - 0.12], size: [r * 8, r * 8], cell: HALO });
    }
    const k = 9;
    for (let i = 0; i < k; i += 1) {
      const [p0, p1] = [at(i / k), at((i + 1) / k)].map((v) => new THREE.Vector3(...v)) as [
        THREE.Vector3,
        THREE.Vector3,
      ];
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const m = new THREE.Matrix4().lookAt(p0, p1, new THREE.Vector3(0, 1, 0)).setPosition(mid);
      rope.push(box(0.016, 0.016, p0.distanceTo(p1), "#6b4c3c", { surf: null }).applyMatrix4(m));
    }
  };
  const [yx, yz] = YAGURA;
  const n = low ? 5 : 8;
  for (const [i, [px, pz]] of (
    [
      [-7.6, -4.4],
      [7.6, -4.4],
      [-7.8, -15.4],
      [7.8, -15.4],
    ] as const
  ).entries()) {
    rope.push(post(px, 1.9, pz, 0.06, 3.8, "#b98a5c", 9));
    line(
      [yx + Math.sign(px) * 1.3, 4.2, yz + Math.sign(pz - yz) * 1.3],
      [px, 3.7, pz],
      n,
      0.5,
      i,
      0.15,
    );
  }
  // 屋台と 屋台の 間の 柱から 柱へ（屋台の 角の 柱と ならぶ）
  for (const [i, z] of [7.0, 3.5, -0.3].entries()) {
    for (const s of [-1, 1]) rope.push(post(s * 3.7, 1.85, z, 0.05, 3.7, "#b98a5c", 9));
    line([-3.7, 3.62, z], [3.7, 3.62, z], low ? 5 : 8, 0.42, i, 0.18);
  }
  return { glow: merge(glow), rope: merge(rope), halo: artGeometry(halo, [4, 2]) };
}

/** 川の 土手・手すり・星。むこう岸の 町は 横長の 絵（horizon-night）。 */
export function farShore(night: boolean): {
  solid: THREE.BufferGeometry;
  stars: THREE.BufferGeometry;
} {
  const solid: Parts = [
    block(130, 0.04, 44, night ? "#4f8a80" : "#87a57d", {
      pos: [0, -0.06, RIVER_Z + 22],
      surf: "grass",
    }),
    block(130, 0.4, 0.5, "#cfc6b6", { pos: [0, -0.3, RIVER_Z], surf: "stone" }),
  ];
  for (let x = -16; x <= 16; x += 1.6)
    solid.push(post(x, 0.45, RIVER_Z + 0.35, 0.045, 0.9, "#e6e0d4", 8));
  for (const y of [0.45, 0.88]) solid.push(b(0, y, RIVER_Z + 0.35, 32.5, 0.05, 0.05, "#e6e0d4"));
  // 星（空の 上の 方に 小さい 点）
  const stars: Parts = [];
  const rnd = random(77);
  for (let i = 0; i < 130; i += 1) {
    const a = rnd() * 6.283;
    const h = 0.3 + rnd() * 0.95;
    const r = 0.16 + rnd() * rnd() * 0.42;
    stars.push(
      paint(new THREE.CircleGeometry(r, 5), i % 4 ? "#fff8e2" : "#cfdcff")
        .translate(0, 0, -165)
        .rotateX(h)
        .rotateY(a),
    );
  }
  return { solid: merge(solid), stars: merge(stars) };
}

/** 広場を かこむ 木。 */
export const WOODS: readonly TreeAt[] = Array.from({ length: 18 }, (_, i): TreeAt => {
  const s = i % 2 ? 1 : -1;
  return {
    kind: i % 5 === 2 ? "pine" : "round",
    far: i > 5,
    p: [s * (8.6 + ((i * 7) % 5) * 0.55), 0, 10.4 - Math.floor(i / 2) * 3.1],
    s: 0.95 + ((i * 3) % 4) * 0.12,
  };
});

/** 草地。 */
export const GRASS_AREA = [-11, RIVER_Z, 11, 11] as const;
const lawnAt =
  (night: boolean): PaintFloor =>
  (ctx) => {
    lawnPaint(ctx, GRASS_AREA, 13, 120);
    // 夕方・夜の 色に しずめる
    ctx.fillStyle = night ? "#36447ea0" : "#6b6aa038";
    ctx.fillRect(-11, RIVER_Z, 22, 29);
    for (const t of WOODS) shade(ctx, t.p[0], t.p[2], 1.9, true);
    if (!night) return;
    // 屋台の まわりの 草に もれる 明かり
    for (const s of STALLS) pool(ctx, s.p[0], s.p[2], 3, 2.6, "#d9c98a78");
  };
export const lawn = lawnAt(false);
export const nightLawn = lawnAt(true);

/** 広場の 地面（ふみ固めた 土の 道・やぐらの まわりの 円・明かりの もれる 色）。まわりは すける。 */
const plazaAt =
  (night: boolean): PaintFloor =>
  (ctx) => {
    ctx.clearRect(-11, RIVER_Z, 22, 29);
    const rnd = random(13);
    const shape = (k: number) => {
      ctx.beginPath();
      for (let z = 11; z >= -5; z -= 0.1)
        ctx.lineTo(3.0 - k + 0.09 * Math.sin(z * 2.1) + 0.05 * Math.sin(z * 7.3), z);
      for (let z = -5; z <= 11; z += 0.1)
        ctx.lineTo(-3.0 + k + 0.09 * Math.sin(z * 1.7) + 0.05 * Math.sin(z * 6.1), z);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i <= 160; i += 1) {
        const a = (i / 160) * Math.PI * 2;
        const e = 0.12 * Math.sin(a * 13) + 0.06 * Math.sin(a * 37) - k;
        ctx.lineTo(YAGURA[0] + Math.cos(a) * (7.5 + e), YAGURA[1] + Math.sin(a) * (6.7 + e));
      }
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = "#b49a7c";
    shape(0);
    ctx.fillStyle = "#cdb494";
    shape(0.16);
    ctx.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 120; i += 1)
      pool(
        ctx,
        -8 + rnd() * 16,
        -16.5 + rnd() * 27,
        0.7 + rnd() * 1.3,
        0.5 + rnd() * 0.8,
        i % 2 ? "#b0977a55" : "#e2cba860",
      );
    // 小石と わらくず
    for (let i = 0; i < 2600; i += 1) {
      const [x, z] = [-8 + rnd() * 16, -16.5 + rnd() * 27.5];
      const r = 0.012 + rnd() * rnd() * 0.034;
      ctx.fillStyle = ["#e9d8ba", "#a88e70", "#dcc5a2"][i % 3]!;
      if (i % 11 === 0) ctx.fillRect(x, z, 0.09, 0.012);
      ctx.beginPath();
      ctx.ellipse(x, z, r, r * 0.8, 0, 0, 7);
      ctx.fill();
    }
    if (night) {
      ctx.fillStyle = "#38407c7a";
      ctx.fillRect(-11, RIVER_Z, 22, 29);
    }
    // 踊る 人の 輪の 線
    ctx.strokeStyle = "#fff6e6cc";
    ctx.lineWidth = 0.06;
    for (const r of [3.5, 5.1]) {
      ctx.setLineDash([0.25, 0.2]);
      ctx.beginPath();
      ctx.arc(YAGURA[0], YAGURA[1], r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // 屋台・ちょうちん・やぐらの 明かり
    for (const s of STALLS) pool(ctx, s.p[0] * 0.6, s.p[2], 2.2, 1.7, "#ffc46ab0");
    for (const z of [7.0, 3.5, -0.3]) pool(ctx, 0, z, 2.6, 1.0, "#ffcf8088");
    pool(ctx, YAGURA[0], YAGURA[1], 6.8, 6.2, "#ffcf80a0");
    ctx.globalCompositeOperation = "source-over";
  };
export const plaza = plazaAt(false);
export const nightPlaza = plazaAt(true);
/** 夜の 川（向こう岸の 明かりが うつる）。 */
export const nightRiver: PaintFloor = (ctx) => {
  ctx.fillStyle = "#4a5c96";
  ctx.fillRect(-70, -90, 140, 73);
  const rnd = random(3);
  for (let i = 0; i < 260; i += 1)
    pool(
      ctx,
      -70 + rnd() * 140,
      -90 + rnd() * 73,
      1 + rnd() * 4,
      0.2 + rnd() * 0.5,
      ["#7d8fcb90", "#ffd99a70", "#384a8480"][i % 3]!,
    );
};

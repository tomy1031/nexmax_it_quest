import * as THREE from "three";
import { artGeometry, type ArtItem } from "@/factory/art";
import type { Halo } from "@/factory/atmosphere";
import type { TreeAt } from "@/factory/foliage";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import {
  b,
  bud,
  chochin,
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

/** 空と 光の 3つの とき: 夕焼け（屋台で 買う）→ 日の 入り（ヨーヨー）→ 夜（盆踊り・花火）。 */
export type Phase = "gold" | "dusk" | "night";

/**
 * 近くの 明かりに てらされた 色を、頂点の 色に 入れて おく（毎こまの 光の 計算は ふえない）。
 * lamps は [x, y, z, とどく 長さ]。明かりの 方を 向く 面ほど、あたたかく 明るく なる。
 */
function warm(
  g: THREE.BufferGeometry,
  lamps: readonly (readonly [number, number, number, number])[],
  k: number,
): THREE.BufferGeometry {
  const [p, n, c] = [g.getAttribute("position"), g.getAttribute("normal"), g.getAttribute("color")];
  for (let i = 0; i < p.count; i += 1) {
    let sum = 0;
    for (const [x, y, z, r] of lamps) {
      const [dx, dy, dz] = [x - p.getX(i), y - p.getY(i), z - p.getZ(i)];
      const d = Math.hypot(dx, dy, dz) || 1;
      const near = Math.max(0, 1 - d / r);
      const face = (n.getX(i) * dx + n.getY(i) * dy + n.getZ(i) * dz) / d;
      sum += near * near * Math.max(0, 0.45 + 0.55 * face);
    }
    const q = sum * k;
    c.setXYZ(i, c.getX(i) * (1 + q), c.getY(i) * (1 + q * 0.7), c.getZ(i) * (1 + q * 0.34));
  }
  return g;
}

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
      // 水の 底（面は 場面の WaterPlane）
      box(1.88, 0.02, 0.9, "#58b6dd", { pos: [0, 0.352, 0.1] }),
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
      box(0.285, 0.18, 0.03, c, { pos: [x, 2.37, 0.64], surf: "fabric" }),
      // たれの 先は まるく
      paint(new THREE.CircleGeometry(0.14, 7, Math.PI, Math.PI), c, "fabric").translate(
        x,
        2.285,
        0.653,
      ),
    );
  }
  // うしろの 幕（中がわは、明かりの むらが 出る ように 細かい 面を 重ねる）
  p.push(
    box(2.24, 2.2, 0.03, cloth, { pos: [0, 1.37, -1.24], surf: "fabric" }),
    paint(new THREE.PlaneGeometry(2.22, 2.18, 4, 4), cloth, "fabric").translate(0, 1.37, -1.222),
  );
  // 横の 布（上の 半分）と、台の 上の はだか電球
  for (const x of [-1.13, 1.13]) {
    p.push(box(0.03, 0.62, 1.5, cloth, { pos: [x, 2.1, -0.42], surf: "fabric" }));
    p.push(box(0.034, 0.07, 1.5, "#fff6ea", { pos: [x, 1.82, -0.42], surf: null }));
  }
  p.push(cyl(0.012, 0.3, "#5b3d33", { pos: [0, 2.3, 0.1], surf: null }, 6));
  return warm(merge(p), [[0, 2.05, 0.1, 2.7]], 1.5);
}
/** 屋台の 中の 点（x・z は 屋台の 向き）→ 場面の 点。 */
const inStall = (s: (typeof STALLS)[number], x: number, y: number, z: number): V3 => {
  const [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)];
  return [s.p[0] + x * cos + z * sin, y, s.p[2] - x * sin + z * cos];
};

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

/** やぐらの のきの ちょうちんの 高さ。 */
const EAVE_Y = 3.98;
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
    // 屋根の 先の 金の 玉と、のき先の 金の 線
    paint(new THREE.SphereGeometry(0.13, 10, 8), "#f6c552").translate(0, 5.2, 0),
    box(3.24, 0.05, 3.24, "#f0bb4c", { pos: [0, 4.335, 0], surf: null }),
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
  // のきの ちょうちんの 明かりで、布と 柱が あたたかく 光る
  const lamps = [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2;
    return [Math.sin(a) * 2.1, 3.2, Math.cos(a) * 2.1, 3.0] as const;
  });
  return warm(merge(p), [...lamps, [0, 3.9, 0, 2.2]], 1.1);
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
    const at = (x: number, y: number, z: number) => inStall(s, x, y, z);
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

/** ちょうちんの 紙の 色と、まわりの にじみの 色（クリーム・朱）。 */
const PAPER = ["#ffc777", "#ff5c30"] as const;
const BLEED = ["#ff9a45", "#ff6a30"] as const;
/**
 * ちょうちんの 列。やぐらから 四方の 柱へ、屋台の 角から 角へ 道の 上を わたす。のきの 下にも さげる。
 * glow は 明かりなので 光る 素材、halo は まわりの にじみ（atmosphere の Halos に わたす）。屋台の 電球も 入る。
 */
export function lanternLines(low: boolean): {
  glow: THREE.BufferGeometry;
  rope: THREE.BufferGeometry;
  halo: Halo[];
} {
  const glow: Parts = [];
  const rope: Parts = [];
  const halo: Halo[] = [];
  const hang = (x: number, y: number, z: number, r: number, red: number) => {
    const [paper, ...caps] = chochin(x, y, z, r, r * 2.5, PAPER[red]!);
    glow.push(paper!);
    rope.push(...caps);
    halo.push([x, y, z, r * 5, BLEED[red]]);
  };
  const line = (a: V3, c: V3, n: number, sag: number, seed: number, r: number) => {
    const at = (t: number): V3 => [
      a[0] + (c[0] - a[0]) * t,
      a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag,
      a[2] + (c[2] - a[2]) * t,
    ];
    for (let i = 0; i < n; i += 1) {
      const [x, y, z] = at((i + 0.5) / n);
      hang(x, y - r * 1.5, z, r, (i + seed) % 2 ? 0 : 1);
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
  // やぐらの のき（正面は 札が あるので、両はし だけ）
  for (let side = 0; side < 4; side += 1)
    for (const u of side === 0 ? [-1.36, 1.36] : low ? [0] : [-0.9, 0, 0.9]) {
      const a = (side * Math.PI) / 2;
      const [x, z] = [u * Math.cos(a) + 1.52 * Math.sin(a), 1.52 * Math.cos(a) - u * Math.sin(a)];
      hang(yx + x, EAVE_Y, yz + z, 0.13, side === 0 || u === 0 ? 1 : 0);
    }
  halo.push([yx, 3.3, yz, 3.4, "#ff9a4a"]);
  // 川の 手すりの ちょうちん（花火を 待つ 所の 明かり）
  if (!low)
    for (let i = -3; i <= 3; i += 1) hang(i * 2.4, 0.6, RIVER_Z + 0.45, 0.095, i % 2 ? 0 : 1);
  // 屋台の 中の 電球と、のき先の 小さい 電球の 列
  for (const s of STALLS) {
    const bulb = (x: number, y: number, z: number, r: number) =>
      glow.push(
        paint(new THREE.SphereGeometry(r, low ? 6 : 8, low ? 4 : 6), "#fff0c0").translate(
          ...inStall(s, x, y, z),
        ),
      );
    bulb(0, 2.12, 0.1, 0.075);
    halo.push([...inStall(s, 0, 2.05, 0.1), 1.15, "#ffb050"]);
    for (const x of low ? [-0.98, 0.98] : [-0.98, -0.49, 0, 0.49, 0.98]) {
      bulb(x, 2.16, 0.7, 0.035);
      halo.push([...inStall(s, x, 2.16, 0.7), 0.17, "#ffc870"]);
    }
  }
  return { glow: merge(glow), rope: merge(rope), halo };
}

/** 川の 土手と 手すり。むこう岸の 町は 横長の 絵（horizon-night）、星は 空（SkyDome）。 */
export function farShore(phase: Phase): THREE.BufferGeometry {
  const rail = { gold: "#f3e3d2", dusk: "#e6d8dc", night: "#dcd6e6" }[phase];
  const solid: Parts = [
    block(130, 0.04, 44, { gold: "#a8ab74", dusk: "#93b27c", night: "#86b892" }[phase], {
      pos: [0, -0.06, RIVER_Z + 22],
      surf: "grass",
    }),
    block(130, 0.4, 0.5, "#cfc6b6", { pos: [0, -0.3, RIVER_Z], surf: "stone" }),
  ];
  for (let x = -16; x <= 16; x += 1.6)
    solid.push(post(x, 0.45, RIVER_Z + 0.35, 0.045, 0.9, rail, 8));
  for (const y of [0.45, 0.88]) solid.push(b(0, y, RIVER_Z + 0.35, 32.5, 0.05, 0.05, rail));
  return merge(solid);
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
type Ctx = CanvasRenderingContext2D;
/** 空の 色に そめる（かける 色）。暗い 所は 青むらさきに しずむ。 */
function dye(ctx: Ctx, color: string): void {
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = color;
  ctx.fillRect(-11, RIVER_Z, 22, 11 - RIVER_Z);
  ctx.globalCompositeOperation = "source-over";
}
const LAWN_DYE: Record<Phase, string> = { gold: "#ffe2ba", dusk: "#e4dcee", night: "#8c9cd8" };
const SOIL_DYE: Record<Phase, string> = { gold: "#ffe8cd", dusk: "#ecd2d6", night: "#aea6dc" };
/** 明かりの つよさ（とき ごと）。 */
const LAMP_K: Record<Phase, number> = { gold: 0.5, dusk: 0.8, night: 1 };
const alpha = (k: number) =>
  Math.round(Math.min(1, k) * 255)
    .toString(16)
    .padStart(2, "0");

const lawnAt =
  (phase: Phase): PaintFloor =>
  (ctx) => {
    lawnPaint(ctx, GRASS_AREA, 13, 120);
    for (const t of WOODS) shade(ctx, t.p[0], t.p[2], 1.9, true);
    dye(ctx, LAWN_DYE[phase]);
    // 屋台の まわりの 草に もれる 明かり
    const k = LAMP_K[phase];
    for (const s of STALLS) pool(ctx, s.p[0], s.p[2], 3.1, 2.7, `#f0d27a${alpha(0.55 * k)}`);
    pool(ctx, YAGURA[0], YAGURA[1], 9.5, 8.6, `#e8c47c${alpha(0.5 * k)}`);
    // 川の 手すりの ちょうちんの 下
    for (let i = -3; i <= 3; i += 1)
      pool(ctx, i * 2.4, RIVER_Z + 0.9, 1.3, 1.2, `#ffbe6a${alpha(0.75 * k)}`);
  };
export const lawns: Record<Phase, PaintFloor> = {
  gold: lawnAt("gold"),
  dusk: lawnAt("dusk"),
  night: lawnAt("night"),
};

/** 広場の 地面（ふみ固めた 土の 道・やぐらの まわりの 円・ちょうちんの 光だまり）。まわりは すける。 */
const plazaAt =
  (phase: Phase): PaintFloor =>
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
      for (let i = 0; i <= 160; i += 1) {
        const a = (-i / 160) * Math.PI * 2;
        const e = 0.12 * Math.sin(a * 13) + 0.06 * Math.sin(a * 37) - k;
        const [x, z] = [YAGURA[0] + Math.cos(a) * (7.5 + e), YAGURA[1] + Math.sin(a) * (6.7 + e)];
        if (i) ctx.lineTo(x, z);
        else ctx.moveTo(x, z);
      }
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = "#b8986f";
    shape(0);
    ctx.fillStyle = "#d8bb90";
    shape(0.16);
    ctx.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 120; i += 1)
      pool(
        ctx,
        -8 + rnd() * 16,
        -16.5 + rnd() * 27,
        0.7 + rnd() * 1.3,
        0.5 + rnd() * 0.8,
        i % 2 ? "#b8956c55" : "#ecd3a860",
      );
    // 小石と わらくず
    for (let i = 0; i < 2600; i += 1) {
      const [x, z] = [-8 + rnd() * 16, -16.5 + rnd() * 27.5];
      const r = 0.012 + rnd() * rnd() * 0.034;
      ctx.fillStyle = ["#f0dfc0", "#a88e70", "#e2c9a2"][i % 3]!;
      if (i % 11 === 0) ctx.fillRect(x, z, 0.09, 0.012);
      ctx.beginPath();
      ctx.ellipse(x, z, r, r * 0.8, 0, 0, 7);
      ctx.fill();
    }
    dye(ctx, SOIL_DYE[phase]);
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
    // 明かりの 下ほど、あたたかく 明るい（外がわは だいだい、まん中は 黄色）
    const k = LAMP_K[phase];
    const light = (x: number, z: number, w: number, d: number, a: number) => {
      pool(ctx, x, z, w, d, `#f59a48${alpha(a * 0.62 * k)}`);
      pool(ctx, x, z, w * 0.62, d * 0.62, `#ffd48c${alpha(a * 0.7 * k)}`);
    };
    for (const s of STALLS) light(s.p[0] * 0.72, s.p[2], 2.5, 1.9, 1);
    for (const z of [7.0, 3.5, -0.3]) light(0, z, 3.4, 1.25, 0.66);
    light(YAGURA[0], YAGURA[1], 7.2, 6.4, 1);
    for (const [px, pz] of [
      [-4.4, -6.8],
      [4.4, -6.8],
      [-4.4, -12.6],
      [4.4, -12.6],
    ] as const)
      light(px, pz, 2.2, 1.6, 0.6);
    for (let i = -3; i <= 3; i += 1) light(i * 2.4, RIVER_Z + 1.2, 1.7, 1.7, 0.7);
    // 道と 広場の 形に 切りぬく
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = "#000";
    shape(0);
    ctx.globalCompositeOperation = "source-over";
  };
export const plazas: Record<Phase, PaintFloor> = {
  gold: plazaAt("gold"),
  dusk: plazaAt("dusk"),
  night: plazaAt("night"),
};

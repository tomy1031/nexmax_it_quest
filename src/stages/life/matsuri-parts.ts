import * as THREE from "three";
import { block, box, cyl, merge, paint } from "@/factory/kit";
import {
  b,
  bud,
  pool,
  post,
  random,
  type PaintFloor,
  type Parts,
} from "@/stages/travel-art/drawing";
import type { V3 } from "@/three/layout";

/**
 * 川の そばの 夏祭りの 広場（docs/design/13_週ごとの並び.md §19）の 形。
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
      block(2.1, 0.86, 0.72, "#c08d62"),
      box(2.16, 0.05, 0.8, "#ecd0a4", { pos: [0, 0.89, 0] }),
      box(2.12, 0.5, 0.03, cloth, { pos: [0, 0.52, 0.375] }),
      box(2.12, 0.08, 0.034, "#fff6ea", { pos: [0, 0.32, 0.377] }),
      ...goods(kind),
    );
  }
  for (const x of [-1.1, 1.1])
    for (const z of [-1.2, 0.4]) p.push(post(x, 1.22, z, 0.04, 2.44, "#8a6a4c", 7));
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
  p.push(box(2.24, 1.7, 0.03, cloth, { pos: [0, 1.62, -1.24] }));
  p.push(box(2.24, 0.26, 0.034, "#fff6ea", { pos: [0, 1.2, -1.235] }));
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

/** ちょうちんの 列。やぐらから 四方の 柱へ、道の 上の 横へ。明かりなので 別の 光る 素材で 描く。 */
export function lanternLines(low: boolean): {
  glow: THREE.BufferGeometry;
  rope: THREE.BufferGeometry;
} {
  const glow: Parts = [];
  const rope: Parts = [];
  const line = (a: V3, c: V3, n: number, sag: number, seed: number) => {
    const at = (t: number): V3 => [
      a[0] + (c[0] - a[0]) * t,
      a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag,
      a[2] + (c[2] - a[2]) * t,
    ];
    for (let i = 0; i < n; i += 1) {
      const [x, y, z] = at((i + 0.5) / n);
      glow.push(bud(x, y - 0.2, z, 0.14, 0.17, 0.14, (i + seed) % 2 ? "#fff1d0" : "#ff7a55"));
      rope.push(cyl(0.07, 0.03, "#3a2a2a", { pos: [x, y - 0.03, z] }, 7));
      rope.push(cyl(0.06, 0.03, "#3a2a2a", { pos: [x, y - 0.37, z] }, 7));
    }
    const k = 7;
    for (let i = 0; i < k; i += 1) {
      const [p0, p1] = [at(i / k), at((i + 1) / k)].map((v) => new THREE.Vector3(...v)) as [
        THREE.Vector3,
        THREE.Vector3,
      ];
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const m = new THREE.Matrix4().lookAt(p0, p1, new THREE.Vector3(0, 1, 0)).setPosition(mid);
      rope.push(box(0.015, 0.015, p0.distanceTo(p1), "#4a3a3a").applyMatrix4(m));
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
    rope.push(post(px, 1.9, pz, 0.06, 3.8, "#7a5a44", 7));
    line([yx + Math.sign(px) * 1.3, 4.2, yz + Math.sign(pz - yz) * 1.3], [px, 3.7, pz], n, 0.5, i);
  }
  for (const [i, z] of [7.4, 3.5, -0.4].entries()) {
    for (const s of [-1, 1]) rope.push(post(s * 2.85, 1.75, z, 0.05, 3.5, "#7a5a44", 7));
    line([-2.85, 3.45, z], [2.85, 3.45, z], low ? 4 : 6, 0.35, i);
  }
  return { glow: merge(glow), rope: merge(rope) };
}

/** 川の むこうの 町（夜は 窓が 光る。light は 光る 窓だけ）・手すり・木。 */
export function farShore(low: boolean): {
  solid: THREE.BufferGeometry;
  light: THREE.BufferGeometry;
} {
  const solid: Parts = [
    block(120, 0.04, 40, "#7f9a72", { pos: [0, -0.06, 2.2] }),
    block(140, 0.8, 12, "#5f7a6c", { pos: [0, -0.4, -92] }),
    block(60, 0.4, 0.4, "#b8b2ac", { pos: [0, -0.3, RIVER_Z] }),
  ];
  const light: Parts = [];
  const rnd = random(77);
  for (let i = 0; i < 22; i += 1) {
    const w = 4 + rnd() * 4;
    const h = 5 + rnd() * 13;
    const x = -66 + i * 6.3;
    const c = ["#4a5684", "#5a5a8c", "#445078", "#62609a"][i % 4]!;
    solid.push(block(w, h, 5, c, { pos: [x, 0.3, -92] }));
    const cols = Math.max(2, Math.floor(w / 1.3));
    const rows = Math.floor(h / (low ? 2.6 : 1.7));
    for (let r = 0; r < rows; r += 1)
      for (let k = 0; k < cols; k += 1)
        if (rnd() > 0.45)
          light.push(
            box(0.62, 0.7, 0.05, rnd() > 0.3 ? "#ffe2a0" : "#cfe6ff", {
              pos: [x - w / 2 + ((k + 0.5) * w) / cols, 1.4 + r * (h / rows), -89.45],
            }),
          );
  }
  // 手すり
  for (let x = -16; x <= 16; x += 1.6)
    solid.push(post(x, 0.45, RIVER_Z + 0.35, 0.04, 0.9, "#d8d4cc", 6));
  for (const y of [0.45, 0.88]) solid.push(b(0, y, RIVER_Z + 0.35, 32.5, 0.05, 0.05, "#d8d4cc"));
  // まわりの 木
  for (let i = 0; i < 16; i += 1) {
    const s = i % 2 ? 1 : -1;
    const z = 9 - Math.floor(i / 2) * 3.6;
    const x = s * (9.6 + (i % 3) * 1.1);
    solid.push(post(x, 0.9, z, 0.16, 1.8, "#5a4538", 7));
    solid.push(bud(x, 2.7, z, 1.5, 1.4, 1.5, ["#4f7f5c", "#5b8c62", "#47745a"][i % 3]!));
  }
  // 入口の うしろの 町
  for (let i = 0; i < 9; i += 1)
    solid.push(
      block(6, 7 + (i % 4) * 2.4, 5, ["#6b6a96", "#59608c", "#7a7098"][i % 3]!, {
        pos: [-28 + i * 7, 0, 25],
      }),
    );
  return { solid: merge(solid), light: merge(light) };
}

/** 広場の 地面（土の 道・やぐらの まわりの 円・明かりの もれる 色）。 */
export const plaza: PaintFloor = (ctx) => {
  ctx.fillStyle = "#8fa87c";
  ctx.fillRect(-11, -17.4, 22, 28.4);
  const rnd = random(13);
  for (let i = 0; i < 90; i += 1)
    pool(ctx, -11 + rnd() * 22, -17 + rnd() * 28, 0.8 + rnd() * 1.4, 0.6 + rnd(), "#7f9a6e80");
  ctx.fillStyle = "#d3bd9d";
  ctx.fillRect(-2.75, -6, 5.5, 17);
  ctx.beginPath();
  ctx.ellipse(YAGURA[0], YAGURA[1], 7.4, 6.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e0ccae";
  ctx.fillRect(-2.5, -6, 5, 17);
  ctx.beginPath();
  ctx.ellipse(YAGURA[0], YAGURA[1], 7.1, 6.3, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 420; i += 1) {
    ctx.fillStyle = i % 2 ? "#c9b08c66" : "#efe0c766";
    ctx.beginPath();
    ctx.arc(-7 + rnd() * 14, -16 + rnd() * 27, 0.03 + rnd() * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
  // 踊る 人の 輪の 線
  ctx.strokeStyle = "#fff6e6aa";
  ctx.lineWidth = 0.05;
  for (const r of [3.5, 5.1]) {
    ctx.setLineDash([0.25, 0.2]);
    ctx.beginPath();
    ctx.arc(YAGURA[0], YAGURA[1], r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // 屋台と やぐらの 明かり
  for (const s of STALLS) pool(ctx, s.p[0] * 0.72, s.p[2], 2.6, 2.2, "#ffdf9f70");
  pool(ctx, YAGURA[0], YAGURA[1], 6.5, 6.5, "#ffe2a660");
};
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

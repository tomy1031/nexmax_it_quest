import { useSettings } from "@/lib/store";
import type { SurfaceName } from "@/factory/surface-atlas";
import * as THREE from "three";
import { artTexture } from "@/factory/art";
import { box, cyl, paint, shade } from "@/factory/kit";

export type V = [number, number, number];
export type Parts = THREE.BufferGeometry[];

export function b(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: string,
  r?: V,
) {
  return box(w, h, d, c, { pos: [x, y, z], rot: r });
}
export function post(x: number, y: number, z: number, r: number, h: number, c: string, n = 8) {
  return cyl(r, h, c, { pos: [x, y, z] }, n);
}
export function bud(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: string,
  angle = 0,
  /** 葉では ない 物（ちょうちん・石など）は null か 別の 模様を 渡す。 */
  surf: SurfaceName | null = "leaf",
) {
  // 大きい 玉は 細かく（面の 向きは なめらかに つながる）
  const fine = Math.max(w, h, d) > 0.22 && useSettings.getState().quality !== "low" ? 2 : 1;
  return paint(new THREE.IcosahedronGeometry(1, fine), c, surf)
    .scale(w, h, d)
    .rotateY(angle)
    .translate(x, y, z);
}
/**
 * 紙の ちょうちん（たるの 形・横の ひだ・中の 明かりで まん中の 下が 明るい）。
 * 上と 下の 黒い わくも 入る。r は 半径、h は 高さ。
 */
export function chochin(
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  color: string,
  cap = "#5b3d33",
): Parts {
  const low = useSettings.getState().quality === "low";
  const [n, rows] = low ? [8, 5] : [12, 9];
  const paper = new THREE.CylinderGeometry(1, 1, h, n, rows, true);
  const pos = paper.getAttribute("position");
  for (let i = 0; i < pos.count; i += 1) {
    const t = pos.getY(i) / h; // −0.5〜0.5
    const k = r * (0.56 + 0.44 * Math.sqrt(Math.max(0, 1 - (t * 1.96) ** 2)));
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  paper.computeVertexNormals();
  const g = paint(paper, color);
  // ひだの 線（1段おきに 少し こく）と、下の 方の 明かり
  const [p, c] = [g.getAttribute("position"), g.getAttribute("color")];
  const glow = new THREE.Color("#fff0b8").convertSRGBToLinear();
  for (let i = 0; i < p.count; i += 1) {
    const t = p.getY(i) / h + 0.5;
    const fold = Math.round(t * rows) % 2 ? 0.8 : 1.06;
    const lit = Math.max(0, 1 - Math.abs(t - 0.42) * 2.6) * 0.42;
    c.setXYZ(
      i,
      THREE.MathUtils.lerp(c.getX(i) * fold, glow.r, lit),
      THREE.MathUtils.lerp(c.getY(i) * fold, glow.g, lit),
      THREE.MathUtils.lerp(c.getZ(i) * fold, glow.b, lit),
    );
  }
  return [
    g.translate(x, y, z),
    cyl(r * 0.6, h * 0.1, cap, { pos: [x, y + h * 0.5, z], surf: null }, n),
    cyl(r * 0.56, h * 0.09, cap, { pos: [x, y - h * 0.5, z], surf: null }, n),
  ];
}
export function random(seed: number) {
  let n = seed;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;
export function pool(ctx: Ctx, x: number, z: number, w: number, d: number, color: string) {
  ctx.save();
  ctx.translate(x, z);
  ctx.scale(w, d);
  const bloom = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  bloom.addColorStop(0, color);
  bloom.addColorStop(1, color.slice(0, 7) + "00");
  ctx.fillStyle = bloom;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

/** 床の 絵を 描く 式。surf は 上に 重ねる 模様（surface-atlas.ts）。書かなければ 石。 */
export type PaintFloor = ((ctx: Ctx) => void) & { surf?: SurfaceName | null };

export function terrazzo(ctx: Ctx, w: number, d: number, c: string, step = 0.82) {
  const rnd = random(313);
  ctx.fillStyle = c;
  ctx.fillRect(-w, -d, w * 2, d * 2);
  if (step > 0) {
    ctx.lineWidth = 0.012;
    ctx.strokeStyle = "#70605b6a";
    for (let i = -Math.ceil(w / step); i < w / step; i++)
      for (let j = -Math.ceil(d / step); j < d / step; j++) {
        const x = i * step,
          z = j * step;
        ctx.fillStyle = rnd() < 0.48 ? "#f8ecdd27" : "#7d718b12";
        ctx.fillRect(x, z, step, step);
        ctx.strokeRect(x, z, step, step);
        ctx.fillStyle = "#fff8e8a8";
        ctx.fillRect(x + 0.012, z + 0.012, step - 0.024, 0.014);
      }
  }
  // 石目を繰り返す小さな粒。カメラが寄っても無地にならない。
  for (let i = 0; i < Math.min(26000, w * d * 380); i++) {
    ctx.fillStyle = rnd() < 0.5 ? "#ffffff4a" : "#60546520";
    ctx.fillRect(
      (rnd() - 0.5) * 2 * w,
      (rnd() - 0.5) * 2 * d,
      0.009 + 0.018 * rnd(),
      0.008 + 0.02 * rnd(),
    );
  }
}

/** 芝生（短い 所と 長い 所の 色の むら・小さい 花）。上に grass の 模様を 重ねる。 */
export function lawnPaint(
  ctx: Ctx,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  seed = 29,
  flowers = 260,
) {
  const rnd = random(seed);
  ctx.fillStyle = "#a6d47c";
  ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
  const area = (x1 - x0) * (z1 - z0);
  for (let i = 0; i < area / 5; i += 1)
    pool(
      ctx,
      x0 + rnd() * (x1 - x0),
      z0 + rnd() * (z1 - z0),
      1 + rnd() * 2.2,
      0.7 + rnd() * 1.4,
      ["#8cc46a66", "#c8e69a70", "#97cc7060"][i % 3]!,
    );
  for (let i = 0; i < flowers; i += 1) {
    const [x, z] = [x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0)];
    ctx.fillStyle = ["#fffdf4", "#ffe98f", "#ffd3e2"][i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0]!;
    for (let k = 0; k < 4; k += 1) {
      ctx.beginPath();
      ctx.arc(x + Math.cos(k * 1.57) * 0.022, z + Math.sin(k * 1.57) * 0.022, 0.017, 0, 7);
      ctx.fill();
    }
  }
}

/**
 * 土の 道（まっすぐ。ふちは 草が かぶさる 形に くずす）。道だけの Surface（surf は "stucco"）に かく。
 * 絵の 外がわは すける。
 */
export function soilPath(
  ctx: Ctx,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  half: number,
  seed = 61,
  soil = "#efdfc2",
) {
  const rnd = random(seed);
  ctx.clearRect(x0, z0, x1 - x0, z1 - z0);
  const edge = (z: number, s: number) =>
    half +
    0.07 * Math.sin(z * 1.7 + s) +
    0.05 * Math.sin(z * 4.3 + s * 2) +
    0.03 * Math.sin(z * 11);
  const line = (k: number) => {
    ctx.beginPath();
    for (let z = z0; z <= z1; z += 0.08) ctx.lineTo(-edge(z, 0) + k, z);
    for (let z = z1; z >= z0; z -= 0.08) ctx.lineTo(edge(z, 2.4) - k, z);
    ctx.closePath();
  };
  line(0);
  ctx.fillStyle = "#dcc7a2";
  ctx.fill();
  line(0.12);
  ctx.fillStyle = soil;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // うすい わだちと 明るい まん中
  for (const [x, w, c] of [
    [-half * 0.5, 0.36, "#d9c39c50"],
    [half * 0.5, 0.36, "#d9c39c50"],
    [0, 0.6, "#fff6e288"],
  ] as const)
    for (let z = z0; z < z1; z += 1.1) pool(ctx, x + (rnd() - 0.5) * 0.24, z, w, 1.5, c);
  // 小石
  const n = Math.min(2600, (x1 - x0) * (z1 - z0) * 22);
  for (let i = 0; i < n; i += 1) {
    const r = 0.012 + rnd() * rnd() * 0.034;
    const x = (rnd() - 0.5) * 2 * half;
    const z = z0 + rnd() * (z1 - z0);
    ctx.fillStyle = "#b79f7b66";
    ctx.beginPath();
    ctx.ellipse(x + 0.006, z + 0.01, r * 1.15, r, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = ["#fff8ea", "#e2cfad", "#f7e9cf"][i % 3]!;
    ctx.beginPath();
    ctx.ellipse(x, z, r, r * 0.8, 0, 0, 7);
    ctx.fill();
  }
  ctx.restore();
  // ふちに かぶさる 草
  for (let i = 0; i < (z1 - z0) * 26; i += 1) {
    const s = i % 2 ? 1 : -1;
    const z = z0 + rnd() * (z1 - z0);
    const x = s * edge(z, s > 0 ? 2.4 : 0);
    ctx.strokeStyle = ["#8cc46a", "#a6d47c", "#79b45f"][i % 3]!;
    ctx.lineWidth = 0.022;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.03, z);
    ctx.lineTo(x - s * (0.04 + rnd() * 0.13), z + (rnd() - 0.5) * 0.1);
    ctx.stroke();
  }
}

/** 花びらの 吹きだまり（まん中ほど 多い、うすい ピンクの 帯）。 */
export function petalDrift(
  ctx: Ctx,
  x: number,
  z: number,
  w: number,
  d: number,
  n: number,
  seed: number,
) {
  const rnd = random(seed);
  pool(ctx, x, z, w, d, "#ffd3e07a");
  for (let i = 0; i < n; i += 1) {
    const a = rnd() * 6.3;
    const m = rnd() * (0.35 + 0.65 * rnd());
    const s = 0.7 + rnd() * 0.8;
    ctx.fillStyle = ["#ffc7d8", "#ffe9f0", "#ffdbe6", "#f8aec6"][i % 4]!;
    ctx.beginPath();
    ctx.ellipse(
      x + Math.cos(a) * m * w,
      z + Math.sin(a) * m * d,
      0.036 * s,
      0.024 * s,
      rnd() * 3,
      0,
      7,
    );
    ctx.fill();
  }
}

/**
 * かわらの 屋根（切妻。むねは x の 向き）。平たい 板に、丸い かわらの 列と むね・先の 丸い かわらを 足す。
 * y は のきの 高さ、w・d は 屋根の はばと おくゆき、h は むねまでの 高さ。
 */
export function tiledRoof(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  color = "#5f7384",
  gap = 0.3,
): Parts {
  const p: Parts = [];
  const len = Math.hypot(d / 2, h);
  const lean = Math.atan2(h, d / 2);
  const dark = shade(color, 0.82);
  const n = Math.max(3, Math.round(w / gap));
  for (const s of [-1, 1]) {
    const at = (k: number, up: number): V => [
      0,
      y + h * (1 - k) + up * Math.cos(lean),
      z + s * ((d / 2) * k + up * Math.sin(lean)),
    ];
    const [, my, mz] = at(0.5, 0);
    p.push(b(x, my, mz, w, 0.09, len + 0.04, color, [s * lean, 0, 0]));
    for (let i = 0; i <= n; i += 1) {
      const rx = x - w / 2 + 0.05 + (i / n) * (w - 0.1);
      const [, ry, rz] = at(0.5, 0.06);
      p.push(
        box(0.1, 0.07, len, i % 2 ? shade(color, 1.1) : shade(color, 1.16), {
          pos: [rx, ry, rz],
          rot: [s * lean, 0, 0],
          surf: null,
          round: 0,
        }),
      );
      const [, ey, ez] = at(1, 0.05);
      p.push(box(0.13, 0.13, 0.05, dark, { pos: [rx, ey, ez], surf: null, round: 0 }));
    }
    const [, ey, ez] = at(1, -0.09);
    p.push(b(x, ey, ez - s * 0.06, w - 0.06, 0.08, 0.1, "#efe3cc"));
  }
  p.push(
    b(x, y + h + 0.1, z, w + 0.12, 0.2, 0.22, dark),
    b(x, y + h + 0.22, z, w + 0.04, 0.08, 0.14, color),
  );
  for (const s of [-1, 1])
    p.push(
      cyl(0.17, 0.1, dark, { pos: [x + (s * w) / 2, y + h + 0.14, z], rot: [0, 0, 1.571] }, 12),
    );
  return p;
}

/** 反りの ある 横木（鳥居の いちばん 上）。まん中が y、はしへ 行くほど rise だけ 上がる。 */
function bowedBeam(
  y: number,
  half: number,
  h: number,
  d: number,
  rise: number,
  c: string,
  n: number,
) {
  const up = (x: number) => y + rise * Math.abs(x / half) ** 2.6;
  const at = (i: number) => -half + (2 * half * i) / n;
  const s = new THREE.Shape([
    ...Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(at(i) * 0.985, up(at(i)))),
    ...Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(at(n - i), up(at(n - i)) + h)),
  ]);
  return paint(
    new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }),
    c,
    "wood",
  ).translate(0, 0, -d / 2);
}

/**
 * 鳥居（原点は 柱の 間の まん中の 地面）。w は 柱の 間、h は 高さ、r は 柱の 太さ。
 * 朱色は 空の 青い 光で ピンクに 寄る ので、黄色寄りの 色を 渡す。
 */
export function torii(w: number, h: number, r: number, big = false, red = "#f0581a"): Parts {
  const half = w / 2;
  const n = big ? 20 : 9;
  const black = "#33302f";
  const p: Parts = [];
  for (const s of [-1, 1]) {
    // 柱（上へ 少し 細く、内がわへ かたむく）
    p.push(
      paint(new THREE.CylinderGeometry(r * 0.88, r, h, n, 1, true), red)
        .rotateZ(s * 0.02)
        .translate(s * half - s * h * 0.01, h / 2, 0),
      cyl(r * 1.16, h * 0.1, black, { pos: [s * half, h * 0.05, 0], surf: null }, n),
    );
    if (big) {
      p.push(
        cyl(r * 1.5, 0.14, "#b9b2a4", { pos: [s * half, 0.05, 0], surf: "stone" }, n),
        cyl(r * 1.22, r * 0.36, black, { pos: [s * half * 0.985, h - r * 1.0, 0], surf: null }, n),
      );
      // 横木を 止める くさび
      for (const e of [-1, 1])
        p.push(
          box(r * 0.5, r * 0.3, r * 0.7, black, {
            pos: [s * half * 0.985 + e * r * 1.15, h * 0.8 + r * 0.6, 0],
            surf: null,
          }),
        );
    }
  }
  p.push(
    box(w + r * 5.2, r * 1.05, r * 0.9, red, { pos: [0, h * 0.8, 0], surf: big ? "wood" : null }),
    bowedBeam(h - r * 0.75, half + r * 3.4, r * 0.95, r * 1.5, r * 0.75, red, big ? 14 : 6),
    bowedBeam(h + r * 0.2, half + r * 3.9, r * 0.72, r * 2.0, r * 0.9, black, big ? 14 : 6),
  );
  if (big)
    p.push(box(r * 0.7, h * 0.2 - r * 0.8, r * 0.6, red, { pos: [0, h * 0.9 - r * 0.2, 0] }));
  return p;
}

/** 石の 灯ろう（高さ 約1.5m。六角の 火の 部屋と、こけの 付いた かさ）。原点は 地面。 */
export function toro(x: number, z: number, s = 1, turn = 0): Parts {
  const c = (
    y: number,
    r0: number,
    r1: number,
    h: number,
    color: string,
    surf: SurfaceName | null = "stone",
  ) => paint(new THREE.CylinderGeometry(r1, r0, h, 6), color, surf).translate(0, y + h / 2, 0);
  const [st, li, moss] = ["#c3bcae", "#d3ccbd", "#a3b083"];
  const p: Parts = [
    c(0, 0.33, 0.3, 0.12, st),
    c(0.12, 0.24, 0.17, 0.1, li),
    cyl(0.115, 0.52, st, { pos: [0, 0.46, 0], surf: "stone" }, 12),
    cyl(0.14, 0.05, li, { pos: [0, 0.46, 0], surf: "stone" }, 12),
    c(0.7, 0.15, 0.29, 0.13, li),
    c(0.83, 0.28, 0.28, 0.05, st),
    c(0.88, 0.17, 0.17, 0.25, "#ffdc8f", null),
    c(1.13, 0.4, 0.36, 0.05, st),
    c(1.18, 0.37, 0.1, 0.17, moss),
    cyl(0.07, 0.06, st, { pos: [0, 1.37, 0], surf: "stone" }, 10),
    paint(new THREE.SphereGeometry(0.075, 10, 8), li, "stone").translate(0, 1.45, 0),
  ];
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    p.push(
      box(0.055, 0.25, 0.055, st, {
        pos: [Math.sin(a) * 0.175, 1.0, Math.cos(a) * 0.175],
        rot: [0, a, 0],
        surf: null,
      }),
    );
  }
  return p.map((g) => g.rotateY(turn).scale(s, s, s).translate(x, 0, z));
}

/** ねじれた 太い なわ（しめなわ）。まん中が 太く、sag だけ 下がる。原点は まん中の 上。 */
export function twistedRope(w: number, r: number, sag: number, low: boolean): Parts {
  const p: Parts = [];
  const n = low ? 26 : 54;
  const turns = w * 1.7;
  const mid = (t: number) => new THREE.Vector3((t - 0.5) * w, -Math.sin(t * Math.PI) * sag, 0);
  const fat = (t: number) => r * (0.34 + 0.66 * Math.sin(Math.PI * t) ** 0.8);
  for (let k = 0; k < 3; k += 1) {
    const path = new THREE.CatmullRomCurve3(
      Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n;
        const a = t * turns * Math.PI * 2 + (k * Math.PI * 2) / 3;
        const f = fat(t) * 0.52;
        return mid(t).add(new THREE.Vector3(0, Math.cos(a) * f, Math.sin(a) * f));
      }),
    );
    const g = new THREE.TubeGeometry(path, n, 1, low ? 5 : 7);
    const pos = g.getAttribute("position");
    const ring = (low ? 5 : 7) + 1;
    const c = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= n; i += 1) {
      path.getPointAt(i / n, c);
      const f = fat(THREE.MathUtils.clamp(c.x / w + 0.5, 0, 1)) * 0.56;
      for (let j = 0; j < ring; j += 1) {
        v.fromBufferAttribute(pos, i * ring + j)
          .sub(c)
          .multiplyScalar(f)
          .add(c);
        pos.setXYZ(i * ring + j, v.x, v.y, v.z);
      }
    }
    p.push(paint(g, ["#ecd08a", "#dfbf74", "#e6c97f"][k]!, "wood"));
  }
  return p;
}

/** すける 絵の 素材（湯気・丸い 明かり。matsuri-art の 6 と 7 の ます）。add は 明かり（重ねるほど 明るい）。 */
const soft = new Map<string, THREE.MeshBasicMaterial>();
export function softArt(add: boolean, opacity = 1): THREE.MeshBasicMaterial {
  const key = `${add}|${opacity}`;
  const hit = soft.get(key);
  if (hit) return hit;
  const m = new THREE.MeshBasicMaterial({
    map: artTexture("matsuri-art"),
    transparent: true,
    depthWrite: false,
    opacity,
    fog: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  soft.set(key, m);
  return m;
}
export const STEAM = 6;
export const HALO = 7;

/** 街灯（黒い 柱・ガラスの 箱・中の 丸い 明かり）。原点は 地面。 */
export function gasLamp(x: number, z: number, h = 3.0, c = "#35454c"): Parts {
  const p: Parts = [
    cyl(0.15, 0.3, c, { pos: [x, 0.15, z] }, 14),
    cyl(0.055, h, c, { pos: [x, h / 2, z] }, 12),
    cyl(0.09, 0.08, c, { pos: [x, h * 0.42, z] }, 12),
    box(0.6, 0.04, 0.04, c, { pos: [x, h - 0.12, z], surf: null }),
    paint(new THREE.CylinderGeometry(0.19, 0.12, 0.42, 6), "#fff6da").translate(x, h + 0.24, z),
    paint(new THREE.CylinderGeometry(0.03, 0.25, 0.17, 6), c).translate(x, h + 0.53, z),
    paint(new THREE.SphereGeometry(0.045, 10, 8), c).translate(x, h + 0.64, z),
    paint(new THREE.CylinderGeometry(0.14, 0.09, 0.06, 6), c).translate(x, h + 0.02, z),
  ];
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    p.push(
      box(0.02, 0.44, 0.02, c, {
        pos: [x + Math.sin(a) * 0.158, h + 0.24, z + Math.cos(a) * 0.158],
        rot: [Math.cos(a) * 0.165, 0, -Math.sin(a) * 0.165],
        surf: null,
      }),
    );
  }
  return p;
}

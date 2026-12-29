import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Ray } from "@/factory/atmosphere";
import { look, LOOK_PARS } from "@/factory/look";
import { useSettings } from "@/lib/store";

/**
 * 部屋の 光（docs/design/33_3Dの光と空気.md の つづき。会社の 場面で 使う）。
 *
 * 窓から ななめに さす 日・天井の 明かりが かべに おりる 光・部屋の すみの すずしい かげを、
 * 床・机・かべの すぐ 上に のせた うすい 板で 出す。**ぜんぶ まとめて 1回で 描く**。
 * - 色は「かける」（下の 物の 色と 模様が そのまま 残る）。1 より 大きければ 明るく、小さければ 暗く なる。
 * - 日の 形は 絵では なく 計算。床でも 机でも かべでも、光の 来る 方へ もどって 窓の どこを 通ったかを 見るので、
 *   窓の わくの かげと 机の かげが、どの 面でも つながる。
 * - 押せない・当たらない・かげを 落とさない。
 */

type V3 = [number, number, number];

/** 日の 入る 窓（部屋の かべ 1まい 分）。 */
export interface SunWindow {
  /** かべの 向き。"x" は x = at の かべ、"z" は z = at の かべ。 */
  wall: "x" | "z";
  at: number;
  /** 窓の 左右の はし（かべに そった 向き）。 */
  from: number;
  to: number;
  bottom: number;
  top: number;
  /** たての わく: 1本めの まん中・間・はばの 半分。 */
  bar?: [first: number, pitch: number, half: number];
  /** よこの わくの 高さ。 */
  rail?: number;
  /** 窓の 下の 木の 高さ（木もれ日に なる。書かなければ 無し）。 */
  leaves?: number;
}

/** 日（光の 進む 向き・色・強さ 0〜0.8）。 */
export interface RoomSun {
  dir: V3;
  color?: string;
  power: number;
}

/** 日を さえぎる 平たい 物（机の 天板 など）: [x0, z0, x1, z1, 高さ]。6つまで。 */
export type Shade = readonly [number, number, number, number, number];

interface Patch {
  corners: [V3, V3, V3, V3];
  w: number;
  h: number;
  /** 0 床・机・天井・1 かべ・2 丸い 明かり・3 ガラス・5 木の かげ。 */
  kind: number;
  gain: V3;
  /** かべ ぜんたいの 明るさ（床・机では うつりこみ）・下の かげ・横の すみの かげ・日を 受けるか（0〜1）。 */
  k: [number, number, number, number];
}

const rgb = (c: string, k: number): V3 => {
  const v = new THREE.Color(c).convertLinearToSRGB();
  // 画面の 色（sRGB）の まま 使う
  return [v.r * k, v.g * k, v.b * k];
};

const LIFT = 0.012;

/**
 * 床・机・台の 上の 面（上を 向く）。日が 当たる。base は 面 ぜんぶの 明るさ（−0.2〜0.2。マイナスは 青むらさきに しずむ）、
 * hue は しずめる ときの 色（0.62 = 青むらさき、1 = 色を 変えない）、edge は かべぎわの かげ、gloss は まわりの 景色の うつりこみ（みがいた 机の 天板 など。0〜1）。
 */
export function sunOn(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y = 0.03,
  {
    k = 1,
    base = 0,
    edge = 0,
    gloss = 0,
    hue = 0.62,
  }: { k?: number; base?: number; edge?: number; gloss?: number; hue?: number } = {},
): Patch {
  return {
    corners: [
      [x0, y, z1],
      [x1, y, z1],
      [x1, y, z0],
      [x0, y, z0],
    ],
    w: x1 - x0,
    h: z1 - z0,
    kind: 0,
    gain: base < 0 ? [0.98 * base, base, hue * base] : [base, base * 0.93, base * 0.76],
    k: [gloss, edge, 0, k],
  };
}

export interface WallLight {
  /** 上の 間接照明の 色と 明るさ（0〜0.4）。 */
  glow?: number;
  color?: string;
  /** かべ ぜんたいも 明るくする 割合（glow の 何倍か。日の 当たらない かべが くすまない ように。0〜1）。 */
  fill?: number;
  /** 床の 近くの かげ・左右の すみの かげ（0〜0.3）。 */
  foot?: number;
  corner?: number;
  /** 日が 当たる 強さ（0 なら 計算しない）。 */
  sun?: number;
  /** かべの 面から 出す 長さ（板の 厚みが ある とき）。 */
  lift?: number;
}

/**
 * かべ 1まい。wall = "x" は x = at の かべ、"z" は z = at の かべ。from・to は かべに そった はし、out は 部屋の 内がわの 向き。
 */
export function wallLight(
  wall: "x" | "z",
  at: number,
  from: number,
  to: number,
  bottom: number,
  top: number,
  out: 1 | -1,
  {
    glow = 0.16,
    color = "#ffe6bb",
    fill = 0,
    foot = 0.12,
    corner = 0.14,
    sun = 0,
    lift = LIFT,
  }: WallLight = {},
): Patch {
  const p = at + out * lift;
  // 面の 表が 部屋の 内がわを 向く ように、左右を 入れかえる
  const flip = wall === "x" ? out > 0 : out < 0;
  const [a, b] = flip ? [to, from] : [from, to];
  const at3 = (u: number, y: number): V3 => (wall === "x" ? [p, y, u] : [u, y, p]);
  return {
    corners: [at3(a, bottom), at3(b, bottom), at3(b, top), at3(a, top)],
    w: Math.abs(to - from),
    h: top - bottom,
    kind: 1,
    gain: rgb(color, glow),
    k: [fill, foot, corner, sun],
  };
}

/** 丸い 明かり（power が マイナスなら かげ）。向きは 床・天井・かべ。 */
export function pool(
  at: V3,
  rx: number,
  ry: number,
  power: number,
  color = "#ffe9c0",
  face: "up" | "down" | "x+" | "x-" | "z+" | "z-" = "up",
): Patch {
  const [x, y, z] = at;
  const c: Record<typeof face, [V3, V3, V3, V3]> = {
    up: [
      [x - rx, y, z + ry],
      [x + rx, y, z + ry],
      [x + rx, y, z - ry],
      [x - rx, y, z - ry],
    ],
    down: [
      [x - rx, y, z - ry],
      [x + rx, y, z - ry],
      [x + rx, y, z + ry],
      [x - rx, y, z + ry],
    ],
    "z+": [
      [x - rx, y - ry, z],
      [x + rx, y - ry, z],
      [x + rx, y + ry, z],
      [x - rx, y + ry, z],
    ],
    "z-": [
      [x + rx, y - ry, z],
      [x - rx, y - ry, z],
      [x - rx, y + ry, z],
      [x + rx, y + ry, z],
    ],
    "x+": [
      [x, y - ry, z + rx],
      [x, y - ry, z - rx],
      [x, y + ry, z - rx],
      [x, y + ry, z + rx],
    ],
    "x-": [
      [x, y - ry, z - rx],
      [x, y - ry, z + rx],
      [x, y + ry, z + rx],
      [x, y + ry, z - rx],
    ],
  };
  const g = rgb(color, Math.abs(power));
  return {
    corners: c[face],
    w: rx * 2,
    h: ry * 2,
    kind: 2,
    gain: power < 0 ? [-0.98 * -power, -1 * -power, -0.8 * -power] : g,
    k: [0, 0, 0, 0],
  };
}

/** 天井 1まい（下を 向く 面）。床と かべの 照り返しで、部屋の 上が くすまない ように 明るくする。edge は かべぎわの かげ。 */
export function ceilingLight(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  power = 0.13,
  color = "#fff8ee",
  edge = 0.05,
): Patch {
  return {
    corners: [
      [x0, y, z0],
      [x1, y, z0],
      [x1, y, z1],
      [x0, y, z1],
    ],
    w: x1 - x0,
    h: z1 - z0,
    kind: 0,
    gain: rgb(color, power),
    k: [0, edge, 0, 0],
  };
}

/** 木の かげ（地面）。葉の すき間から 丸い 日が 落ちて、風で ゆっくり ゆれる。at は かげの まん中。 */
export function treeShade(at: V3, rx: number, rz: number, power = 0.3): Patch {
  return { ...pool(at, rx, rz, -power), kind: 5 };
}

/** 窓の ガラス（空の 明るさと、ななめの つや）。外の 景色の すぐ 手前に 置く。 */
export function glassSheen(
  wall: "x" | "z",
  at: number,
  from: number,
  to: number,
  bottom: number,
  top: number,
  out: 1 | -1,
  power = 0.16,
): Patch {
  return {
    ...wallLight(wall, at, from, to, bottom, top, out, { lift: 0 }),
    kind: 3,
    gain: [power, power, power],
    k: [0, 0, 0, 0],
  };
}

const MAX_SHADE = 6;

function material(win: SunWindow, sun: RoomSun, shades: readonly Shade[], low: boolean) {
  const isX = win.wall === "x";
  const d = new THREE.Vector3(...sun.dir).normalize();
  const [b0, pitch, half] = win.bar ?? [0, 1000, 0];
  const n = Math.min(shades.length, MAX_SHADE);
  const list = Array.from({ length: MAX_SHADE }, (_, i) => {
    const s = shades[i] ?? [0, 0, 0, 0, 0];
    return new THREE.Vector4(s[0], s[1], s[2], s[3]);
  });
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    // 下の 色 × 2 × この 色（0.5 が「変えない」）。明るくも 暗くも できる
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: {
      win: { value: new THREE.Vector4(win.from, win.to, win.bottom, win.top) },
      winAt: { value: win.at },
      bar: { value: new THREE.Vector4(b0, pitch, half, win.rail ?? -10) },
      leaves: { value: win.leaves ?? -10 },
      sun: { value: d },
      sunC: { value: new THREE.Vector3(...rgb(sun.color ?? "#ffe9b8", sun.power)) },
      shade: { value: list },
      shadeH: { value: Array.from({ length: MAX_SHADE }, (_, i) => shades[i]?.[4] ?? 0) },
      ...look,
    },
    vertexShader: `
      attribute vec4 q;
      attribute float kind;
      attribute vec3 gain;
      attribute vec4 k;
      varying vec3 vP;
      varying vec4 vQ;
      varying vec3 vGain;
      varying vec4 vK;
      flat varying float vKind;
      void main() {
        vP = position;
        vQ = q;
        vKind = kind;
        vGain = gain;
        vK = k;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    // 日が 当たる 量（x: はっきりした 日だまり、y: まわりの 照り返し）。
    // 木もれ日（窓の 下の 木の こずえ。ゆっくり ゆれる）
    // 机の 天板の かげ
    // 木の かげ: ふちは 葉の 形に でこぼこ、中に 丸い 日が 落ちる
    // ガラス: 上ほど 空の 明るさ、ななめに 2本の つや
    // 床: かべぎわを すこし しずめる
    fragmentShader: `
      ${LOOK_PARS}
      uniform vec4 win;
      uniform float winAt, leaves, lookTime;
      uniform vec4 bar;
      uniform vec3 sun, sunC;
      uniform vec4 shade[${MAX_SHADE}];
      uniform float shadeH[${MAX_SHADE}];
      varying vec3 vP;
      varying vec4 vQ;
      varying vec3 vGain;
      varying vec4 vK;
      flat varying float vKind;
      float span(float a, float b, float x, float s) {
        return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x));
      }
      vec2 sunAt(vec3 p) {
        float t = (p.${isX ? "x" : "z"} - winAt) / sun.${isX ? "x" : "z"};
        if (t < 0.0) return vec2(0.0);
        vec3 w = p - sun * t;
        float u = w.${isX ? "z" : "x"};
        float s = 0.02 + t * 0.016;
        float a = span(win.x, win.y, u, s) * span(win.z, win.w, w.y, s);
        float near = abs(mod(u - bar.x + bar.y * 0.5, bar.y) - bar.y * 0.5);
        a *= smoothstep(bar.z - s, bar.z + s, near);
        a *= 0.25 + 0.75 * smoothstep(0.0, 0.03 + s, abs(w.y - bar.w));
        ${
          low
            ? ""
            : `
        if (a > 0.0 && w.y < leaves + 0.5) {
          float m = lookTime * 0.35;
          float g = sin(u * 8.3 + sin(w.y * 6.1 + m) * 1.4 + m * 0.6) * sin(w.y * 9.7 + sin(u * 5.3 - m * 0.7) * 1.8);
          a *= mix(1.0, smoothstep(-0.25, 0.35, g + (w.y - leaves) * 2.6), 0.62);
        }`
        }
        for (int i = 0; i < ${n}; i++) {
          float up = (p.y + 0.02 - shadeH[i]) / sun.y;
          if (up <= 0.0) continue;
          vec2 r = p.xz - sun.xz * up;
          float e = 0.015 + up * 0.03;
          a *= 1.0 - 0.92 * span(shade[i].x, shade[i].z, r.x, e) * span(shade[i].y, shade[i].w, r.y, e);
        }
        float wide = 0.5 + t * 0.12;
        float b = span(win.x, win.y, u, wide) * span(win.z, win.w, w.y, wide);
        return vec2(a, b);
      }
      void main() {
        vec3 f = vec3(1.0);
        const vec3 cool = vec3(0.98, 1.0, 0.8);
        float side = min(vQ.x, vQ.z - vQ.x);
        float top = vQ.w - vQ.y;
        if (vKind > 4.5) {
          vec2 c = vQ.xy / vQ.zw * 2.0 - 1.0;
          float m = lookTime * 0.45;
          vec2 g = vP.xz + 0.05 * vec2(sin(m + vP.z), cos(m * 0.8 + vP.x));
          float a = sin(g.x * 4.1 + sin(g.y * 3.3) * 1.5) * sin(g.y * 4.7 + sin(g.x * 2.9) * 1.6);
          float b = sin(g.x * 9.7 + sin(g.y * 7.1 + 1.0) * 1.3) * sin(g.y * 11.3 + sin(g.x * 8.3) * 1.4);
          float edge = 1.0 - smoothstep(0.62, 0.8, length(c) + 0.2 * a + 0.1 * b);
          float hole = smoothstep(0.22, 0.5, a * 0.55 + b * 0.6);
          f += vGain * edge * (1.0 - 0.85 * hole);
        } else if (vKind > 2.5) {
          float x = (vQ.x + vQ.y * 0.55) * 0.42;
          float band = smoothstep(0.60, 0.64, fract(x)) * (1.0 - smoothstep(0.80, 0.84, fract(x)));
          band += smoothstep(0.88, 0.9, fract(x)) * (1.0 - smoothstep(0.94, 0.96, fract(x))) * 0.7;
          f += vGain * (0.35 * vQ.y / vQ.w + band * (0.35 + 0.65 * vQ.y / vQ.w));
        } else if (vKind > 1.5) {
          vec2 c = vQ.xy / vQ.zw * 2.0 - 1.0;
          float r = max(1.0 - dot(c, c), 0.0);
          f += vGain * (r * r);
        } else if (vKind > 0.5) {
          f += vGain * (exp(-top * 1.5) + vK.x);
          f -= cool * (vK.y * exp(-vQ.y * 2.4) + vK.z * exp(-side * 1.7));
        } else {
          f += vGain;
          f -= cool * (vK.y * exp(-min(side, min(vQ.y, top)) * 1.4));
          if (vK.x > 0.0 && lookEnvAt.w > 0.01) {
            vec3 ray = normalize(vP - cameraPosition);
            float graze = 1.0 - abs(ray.y);
            f += lookMirror(vP, vec3(ray.x, abs(ray.y), ray.z), 1.4) * (vK.x * lookEnvAt.w * (0.35 + 0.65 * graze * graze));
          }
        }
        if (vK.w > 0.0) {
          vec2 a = sunAt(vP);
          f += sunC * ((a.x + a.y * 0.16) * vK.w);
        }
        gl_FragColor = vec4(clamp(f, 0.0, 2.0) * 0.5, 1.0);
      }`,
  });
}

const NO_WINDOW: SunWindow = { wall: "x", at: -1e4, from: 0, to: 1, bottom: 0, top: 1 };
const NO_SUN: RoomSun = { dir: [1, -1, 0], power: 0 };
const NO_SHADES: readonly Shade[] = [];

/** 部屋の 光（1回で 描く）。patches・window・sun・shades は 部品の 外で 作るか useMemo で とっておく。 */
export function RoomLight({
  patches,
  window: win = NO_WINDOW,
  sun = NO_SUN,
  shades = NO_SHADES,
}: {
  patches: readonly Patch[];
  window?: SunWindow;
  sun?: RoomSun;
  shades?: readonly Shade[];
}) {
  const low = useSettings((s) => s.quality) === "low";
  const geo = useMemo(() => {
    const n = patches.length;
    const pos = new Float32Array(n * 12);
    const q = new Float32Array(n * 16);
    const kind = new Float32Array(n * 4);
    const gain = new Float32Array(n * 12);
    const k = new Float32Array(n * 16);
    const index: number[] = [];
    patches.forEach((p, i) => {
      p.corners.forEach((c, j) => {
        const v = i * 4 + j;
        pos.set(c, v * 3);
        q.set([j === 1 || j === 2 ? p.w : 0, j >= 2 ? p.h : 0, p.w, p.h], v * 4);
        kind[v] = p.kind;
        gain.set(p.gain, v * 3);
        k.set(p.k, v * 4);
      });
      const b = i * 4;
      index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("q", new THREE.BufferAttribute(q, 4));
    g.setAttribute("kind", new THREE.BufferAttribute(kind, 1));
    g.setAttribute("gain", new THREE.BufferAttribute(gain, 3));
    g.setAttribute("k", new THREE.BufferAttribute(k, 4));
    g.setIndex(index);
    return g;
  }, [patches]);
  const mat = useMemo(() => material(win, sun, shades, low), [win, sun, shades, low]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh
      geometry={geo}
      material={mat}
      raycast={() => null}
      // 床の かげ（FloorShadow は −1）の つぎ・ほかの 半透明の 物より 前
      renderOrder={-0.5}
      frustumCulled={false}
    />
  );
}

/** 窓から 床へ のびる 光の すじ（SunRays に わたす）。日だまりと 同じ 向き・同じ 窓の わく。 */
export function raysOf(win: SunWindow, sun: RoomSun, reach = 1): Ray[] {
  const [b0, pitch] = win.bar ?? [win.from, win.to - win.from];
  const edges = [win.from];
  for (let u = b0; u < win.to; u += pitch) if (u > win.from + 0.05) edges.push(u);
  edges.push(win.to);
  const d = sun.dir;
  const mid = (win.bottom + win.top) / 2;
  const t = (mid / -d[1]) * reach;
  return edges.slice(1).flatMap((b, i) => {
    const a = edges[i]!;
    if (b - a < 0.4) return [];
    const u = (a + b) / 2;
    const from: V3 = win.wall === "x" ? [win.at, mid, u] : [u, mid, win.at];
    return [
      {
        from,
        to: [from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t] as V3,
        width: b - a - 0.1,
      },
    ];
  });
}

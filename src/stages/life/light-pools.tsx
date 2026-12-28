import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { look } from "@/factory/look";
import type { V3 } from "@/three/layout";

/**
 * 夜の 店の 明かりが、かべ・天井・机に 当たって できる「光だまり」と、うすい 湯気。
 * 光の 計算（pointLight）を ふやさずに、明かりの まわり だけを あたたかく 明るく する。
 * どちらも 全部 まとめて 1回で 描く。押せない・当たらない・かげを 落とさない。
 */

/** 光だまりの 向き（その 面が 向いて いる 方）。 */
type Face = "up" | "down" | "x+" | "x-" | "z+" | "z-";
export interface Pool {
  at: V3;
  face: Face;
  /** 横と たて（m。直径）。 */
  size: readonly [number, number];
  color: string;
  /** 明るさ（0〜1）。 */
  k: number;
}
/** 中から 光る 紙の 物（ちょうちん・かさ）。まん中の 高さほど 明るい。 */
export interface Shell {
  at: V3;
  /** 半径と 高さ。 */
  r: number;
  h: number;
  color: string;
  k: number;
}
const TURN: Record<Face, [number, number]> = {
  up: [-Math.PI / 2, 0],
  down: [Math.PI / 2, 0],
  "z+": [0, 0],
  "z-": [0, Math.PI],
  "x+": [0, Math.PI / 2],
  "x-": [0, -Math.PI / 2],
};
/** まん中 → ふちの 明るさ（外へ 行くほど なだらかに 消える）。 */
const RINGS: readonly [number, number][] = [
  [0, 1],
  [0.3, 0.72],
  [0.62, 0.24],
  [1, 0],
];

export function LightPools({
  pools,
  shells = [],
  strength = 1,
  low = false,
}: {
  pools: readonly Pool[];
  shells?: readonly Shell[];
  strength?: number;
  low?: boolean;
}) {
  const geo = useMemo(() => {
    const pos: number[] = [];
    const col: number[] = [];
    const index: number[] = [];
    const c = new THREE.Color();
    const p = new THREE.Vector3();
    const n = low ? 12 : 20;
    const add = (v: THREE.Vector3, k: number) => {
      pos.push(v.x, v.y, v.z);
      col.push(c.r * k, c.g * k, c.b * k);
    };
    /** 点の 列（m 本の 輪 × (n+1)）を 四角で つなぐ。 */
    const net = (from: number, rows: number) => {
      for (let i = 0; i < rows - 1; i += 1)
        for (let j = 0; j < n; j += 1) {
          const a = from + i * (n + 1) + j;
          const b = a + n + 1;
          if (i > 0) index.push(a, b + 1, a + 1);
          index.push(a, b, b + 1);
        }
    };
    for (const q of pools) {
      const from = pos.length / 3;
      // 画面の 色の まま 足すので、線形に 直さない
      c.set(q.color).convertLinearToSRGB();
      for (const [r, k] of RINGS)
        for (let j = 0; j <= n; j += 1) {
          const a = (j / n) * Math.PI * 2;
          p.set((Math.cos(a) * r * q.size[0]) / 2, (Math.sin(a) * r * q.size[1]) / 2, 0);
          p.applyEuler(new THREE.Euler(TURN[q.face][0], TURN[q.face][1], 0));
          p.add(new THREE.Vector3(...q.at));
          add(p, k * q.k);
        }
      net(from, RINGS.length);
    }
    for (const s of shells) {
      c.set(s.color).convertLinearToSRGB();
      const from = pos.length / 3;
      // 下から 上へ（本体より 少し 太い つつ。上と 下の はしで 消える）
      const rows = [
        [-0.5, 1.07, 0],
        [-0.27, 1.1, 0.62],
        [0, 1.12, 1],
        [0.27, 1.1, 0.62],
        [0.5, 1.07, 0],
      ] as const;
      for (const [y, r, k] of rows)
        for (let j = 0; j <= n; j += 1) {
          const a = (j / n) * Math.PI * 2;
          p.set(
            s.at[0] + Math.sin(a) * r * s.r,
            s.at[1] + y * s.h,
            s.at[2] + Math.cos(a) * r * s.r,
          );
          add(p, k * s.k);
        }
      for (let i = 0; i < rows.length - 1; i += 1)
        for (let j = 0; j < n; j += 1) {
          const a = from + i * (n + 1) + j;
          const b = a + n + 1;
          index.push(a, a + 1, b + 1, a, b + 1, b);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    return g;
  }, [pools, shells, low]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { k: { value: 1 } },
        vertexShader: `
          attribute vec3 color;
          varying vec3 vCol;
          void main() {
            vCol = color;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform float k;
          varying vec3 vCol;
          void main() { gl_FragColor = vec4(vCol * k, 1.0); }`,
      }),
    [],
  );
  useEffect(() => {
    mat.uniforms.k!.value = strength;
  }, [mat, strength]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh
      geometry={geo}
      material={mat}
      raycast={() => null}
      renderOrder={5}
      frustumCulled={false}
    />
  );
}

/** 湯気 1つ: [x, y, z, はば m, 高さ m]。y は 出る 所。 */
export type Puff = readonly [number, number, number, number, number];

/** ゆっくり のぼる うすい 湯気（いつも こちらを 向く）。 */
export function SoftSteam({
  at,
  color = "#fff4e2",
  opacity = 0.4,
}: {
  at: readonly Puff[];
  color?: string;
  opacity?: number;
}) {
  const geo = useMemo(() => {
    const pos: number[] = [];
    const corner: number[] = [];
    const index: number[] = [];
    at.forEach(([x, y, z, w, h], i) => {
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ] as const) {
        pos.push(x, y, z);
        corner.push(u, v, w, h);
      }
      const b = i * 4;
      index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("corner", new THREE.Float32BufferAttribute(corner, 4));
    g.setIndex(index);
    return g;
  }, [at]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          lookTime: look.lookTime,
          tint: { value: new THREE.Color(color).convertLinearToSRGB() },
          k: { value: opacity },
        },
        vertexShader: `
          attribute vec4 corner;
          varying vec2 vC;
          varying float vS;
          void main() {
            vC = corner.xy;
            vS = position.x * 3.1 + position.z * 1.7;
            vec4 mv = modelViewMatrix * vec4(position.x, position.y + corner.y * corner.w, position.z, 1.0);
            mv.x += (corner.x - 0.5) * corner.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform vec3 tint;
          uniform float k, lookTime;
          varying vec2 vC;
          varying float vS;
          float n(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)),
              dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5);
            return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
          }
          void main() {
            float t = lookTime * 0.42;
            float y = vC.y;
            // 上へ 行くほど ゆれて 広がる
            float x = (vC.x - 0.5) + (n(vec2(vS, y * 2.2 - t)) - 0.5) * 0.42 * y;
            float body = 1.0 - smoothstep(0.08, 0.2 + 0.26 * y, abs(x));
            float curl = n(vec2(x * 7.0 + vS, y * 3.6 - t * 1.6)) * 0.65 + n(vec2(x * 15.0 - vS, y * 7.0 - t * 2.6)) * 0.35;
            float a = body * smoothstep(0.22, 0.78, curl) * smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.45, 1.0, y));
            gl_FragColor = vec4(tint, a * k);
          }`,
      }),
    [color, opacity],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh
      geometry={geo}
      material={mat}
      raycast={() => null}
      renderOrder={96}
      frustumCulled={false}
    />
  );
}

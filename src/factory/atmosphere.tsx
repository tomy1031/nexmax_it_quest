import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { look, LOOK_PARS } from "@/factory/look";
import { useSettings } from "@/lib/store";

/**
 * 場面の 空気を つくる 部品（docs/design/33_3Dの光と空気.md §4）。
 * どれも 1つの 部品を 1回で 描く。動きは たての 計算（シェーダー）で 出すので、CPU は 毎こま 何も しない。
 * 押せない・当たらない・かげを 落とさない 飾り。
 *
 * - Halos      明かりの まわりの やわらかい 光の 玉（ちょうちん・街灯・電球・画面）
 * - SunRays    窓や 木の 間から さす 光の すじ
 * - Falling    ひらひら 落ちる 物（花びら・もみじ・いちょう・雪）と、うかぶ 光の つぶ（ほこり・ほたる）
 * - WaterPlane 水の 面（まわりの 景色が うつり、きらきら 光る）
 */

type V3 = readonly [number, number, number];
const none = () => null;

/** 光の 玉 1つ: [x, y, z, 半径 m, 色（書かなければ color）]。 */
export type Halo = readonly [number, number, number, number, string?];

/** 明かりの にじみ。strength は 昼の 部屋 0.25・夕方 0.5・夜 0.8 くらい。数は いくつでも 1回で 描く。 */
export function Halos({
  at,
  color = "#ffcf8a",
  strength = 0.6,
}: {
  at: readonly Halo[];
  color?: string;
  strength?: number;
}) {
  const geo = useMemo(() => {
    const n = at.length;
    const pos = new Float32Array(n * 12);
    const corner = new Float32Array(n * 12);
    const col = new Float32Array(n * 12);
    const index: number[] = [];
    const c = new THREE.Color();
    at.forEach(([x, y, z, r, own], i) => {
      c.set(own ?? color);
      [-1, 1, 1, -1].forEach((sx, k) => {
        const o = (i * 4 + k) * 3;
        pos.set([x, y, z], o);
        corner.set([sx, k < 2 ? -1 : 1, r], o);
        col.set([c.r, c.g, c.b], o);
      });
      const b = i * 4;
      index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("corner", new THREE.BufferAttribute(corner, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(index);
    return g;
  }, [at, color]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { k: { value: 0 } },
        vertexShader: `
          attribute vec3 corner;
          attribute vec3 color;
          varying vec2 vC;
          varying vec3 vCol;
          void main() {
            vC = corner.xy;
            vCol = color;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            // 明かりの 本体に かくれない ように、すこし 手前に 出す
            mv.xyz *= 1.0 - min(corner.z * 0.35 / max(-mv.z, 0.6), 0.3);
            mv.xy += corner.xy * corner.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform float k;
          varying vec2 vC;
          varying vec3 vCol;
          void main() {
            float r = 1.0 - min(length(vC), 1.0);
            float a = r * r * (0.35 + 0.65 * r * r) * k;
            gl_FragColor = vec4(vCol * a, a);
          }`,
      }),
    [],
  );
  useEffect(() => {
    mat.uniforms.k!.value = strength;
  }, [mat, strength]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh geometry={geo} material={mat} raycast={none} renderOrder={6} frustumCulled={false} />
  );
}

/** 光の すじ 1本: 窓（光の 入る 所）の まん中 → 床に 当たる 所の まん中 と、はば。 */
export interface Ray {
  from: V3;
  to: V3;
  width: number;
}

/** 窓や 木の 間から さす 光の すじ。「かるい」では 出さない。strength は 0.15〜0.35 くらい。 */
export function SunRays({
  rays,
  color = "#fff0c8",
  strength = 0.22,
  /** 1本の 中の 細い すじの 数（窓の さん・木の 葉の すき間）。 */
  slats = 3,
}: {
  rays: readonly Ray[];
  color?: string;
  strength?: number;
  slats?: number;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const geo = useMemo(() => {
    const pos: number[] = [];
    const tip: number[] = [];
    const corner: number[] = [];
    const index: number[] = [];
    rays.forEach((r, i) => {
      for (const [k, v] of [
        [-1, 1],
        [1, 1],
        [1, 0],
        [-1, 0],
      ] as const) {
        pos.push(...r.from);
        tip.push(...r.to);
        corner.push(k, v, r.width, i);
      }
      const base = i * 4;
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("tip", new THREE.Float32BufferAttribute(tip, 3));
    g.setAttribute("corner", new THREE.Float32BufferAttribute(corner, 4));
    g.setIndex(index);
    return g;
  }, [rays]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          c: { value: new THREE.Color(color).multiplyScalar(strength) },
          slats: { value: slats },
          lookTime: look.lookTime,
        },
        // どこから 見ても カメラの 方を 向く（歩いても、すじが 細い 線に つぶれない）
        vertexShader: `
          attribute vec3 tip;
          attribute vec4 corner;
          varying vec3 vC;
          varying float vK;
          void main() {
            vec3 a = (modelMatrix * vec4(position, 1.0)).xyz;
            vec3 b = (modelMatrix * vec4(tip, 1.0)).xyz;
            vec3 p = mix(b, a, corner.y);
            vec3 way = normalize(b - a);
            vec3 side = cross(way, normalize(cameraPosition - p));
            float turn = length(side);
            // 下に 行く ほど すこし ひろがる
            p += side / max(turn, 0.001) * corner.x * corner.z * 0.5 * mix(1.25, 1.0, corner.y);
            vC = vec3(corner.x * 0.5 + 0.5, corner.y, corner.w);
            vec4 mv = viewMatrix * vec4(p, 1.0);
            // すじの 真下から 見上げた ときと、カメラの すぐ 近くは うすく
            vK = smoothstep(0.08, 0.45, turn) * smoothstep(0.5, 2.2, -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform vec3 c;
          uniform float slats, lookTime;
          varying vec3 vC;
          varying float vK;
          void main() {
            float x = vC.x;
            float edge = smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x);
            float slat = 0.62 + 0.38 * sin((x + vC.z * 0.37) * slats * 6.2832 + sin(lookTime * 0.2 + vC.z) * 0.5);
            float along = smoothstep(0.0, 0.35, vC.y) * (0.45 + 0.55 * vC.y);
            float a = edge * slat * along * vK;
            gl_FragColor = vec4(c * a, a);
          }`,
      }),
    [color, strength, slats],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  if (low) return null;
  return (
    <mesh geometry={geo} material={mat} raycast={none} renderOrder={5} frustumCulled={false} />
  );
}

export type FallKind = "petal" | "momiji" | "ginkgo" | "snow" | "dust" | "firefly";

/** 種類ごとの 大きさ（m）・落ちる 速さ（m/秒）・横の ゆれ（m）・色。 */
const FALL: Record<FallKind, { size: number; fall: number; sway: number; colors: string[] }> = {
  petal: { size: 0.075, fall: 0.42, sway: 0.5, colors: ["#ffd9e6", "#ffc4d8", "#fff0f5"] },
  momiji: { size: 0.15, fall: 0.5, sway: 0.55, colors: ["#e2502e", "#f08a2c", "#c93a2a"] },
  ginkgo: { size: 0.12, fall: 0.5, sway: 0.5, colors: ["#ffd23f", "#f6b92e", "#ffe27a"] },
  snow: { size: 0.075, fall: 0.6, sway: 0.4, colors: ["#ffffff", "#f2f7ff"] },
  dust: { size: 0.035, fall: 0.025, sway: 0.35, colors: ["#fff3cf", "#ffe9b0"] },
  firefly: { size: 0.1, fall: -0.03, sway: 0.9, colors: ["#d8ff7a", "#fff39a"] },
};

/** ひらひら 落ちる 物・うかぶ 光の つぶ。box は 落ちる はんい（m）、center は その 下の 面の まん中。 */
export function Falling({
  kind,
  center = [0, 0, 0],
  box = [16, 6, 16],
  count = 120,
  opacity = 1,
}: {
  kind: FallKind;
  center?: V3;
  box?: V3;
  /** 「ふつう」の 数。「かるい」では 4割に する。 */
  count?: number;
  opacity?: number;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const n = Math.round(count * (low ? 0.4 : 1));
  const [cx, cy, cz] = center;
  const [bx, by, bz] = box;
  const geo = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(n * 4);
    const tint = new Float32Array(n * 3);
    let r = 91;
    const next = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const c = new THREE.Color();
    for (let i = 0; i < n; i += 1) {
      seed.set([next(), next(), next(), next()], i * 4);
      const list = FALL[kind].colors;
      c.set(list[Math.floor(next() * list.length)]!);
      tint.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4));
    g.setAttribute("tint", new THREE.InstancedBufferAttribute(tint, 3));
    g.instanceCount = n;
    return g;
  }, [kind, n]);
  const mat = useMemo(() => {
    const f = FALL[kind];
    const lit = kind === "dust" || kind === "firefly";
    const round = lit || kind === "snow";
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: lit ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        lookTime: look.lookTime,
        at: { value: new THREE.Vector3(cx, cy, cz) },
        box: { value: new THREE.Vector3(bx, by, bz) },
        opacity: { value: opacity },
      },
      vertexShader: `
        attribute vec4 seed;
        attribute vec3 tint;
        uniform float lookTime;
        uniform vec3 at, box;
        varying vec2 vC;
        varying vec3 vCol;
        varying float vA;
        void main() {
          vC = position.xy;
          float t = lookTime;
          float y = fract(seed.y - t * ${(f.fall / 1).toFixed(3)} * (0.7 + seed.w * 0.6) / box.y);
          vec3 p = at + vec3((seed.x - 0.5) * box.x, y * box.y, (seed.z - 0.5) * box.z);
          float a = t * (0.6 + seed.w * 0.8) + seed.x * 40.0;
          p.x += (sin(a) + sin(t * 0.23 + seed.z * 9.0) * 0.8) * ${f.sway.toFixed(3)};
          p.z += cos(a * 0.8 + seed.y * 20.0) * ${(f.sway * 0.7).toFixed(3)};
          p.y += sin(a * 1.7) * ${(f.sway * 0.12).toFixed(3)};
          float size = ${f.size.toFixed(3)} * (0.7 + seed.w * 0.6);
          vA = smoothstep(0.0, 0.06, y) * smoothstep(1.0, 0.86, y);
          vCol = tint;
          ${
            round
              ? `vA *= ${lit ? "0.45 + 0.55 * sin(t * (0.7 + seed.w) + seed.x * 50.0)" : "1.0"};
          vec4 mv = viewMatrix * vec4(p, 1.0);
          mv.xy += position.xy * size * 0.5;`
              : `// 回りながら 落ちる（うらと 表で 明るさを かえる）
          float r1 = a * 1.4 + seed.z * 6.0;
          float r2 = a * 0.9 + seed.x * 6.0;
          vec3 u = vec3(cos(r2), sin(r1) * 0.5, sin(r2));
          vec3 w = normalize(vec3(-sin(r2) * cos(r1), sin(r1) + 0.2, cos(r2) * cos(r1)));
          p += (u * position.x + w * position.y) * size * 0.5;
          vCol *= 0.88 + 0.16 * sin(r1);
          vec4 mv = viewMatrix * vec4(p, 1.0);`
          }
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float opacity;
        varying vec2 vC;
        varying vec3 vCol;
        varying float vA;
        void main() {
          vec2 p = vC;
          float a;
          ${SHAPE[kind]}
          a *= vA * opacity;
          if (a < 0.02) discard;
          gl_FragColor = vec4(vCol${lit ? " * a" : ""}, a);
          #include <colorspace_fragment>
        }`,
    });
  }, [kind, cx, cy, cz, bx, by, bz, opacity]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh geometry={geo} material={mat} raycast={none} renderOrder={4} frustumCulled={false} />
  );
}

/** 形（p は −1〜1。a に こさを 入れる）。 */
const LEAF_EDGE = "a = smoothstep(0.03, -0.03, d);";
const SHAPE: Record<FallKind, string> = {
  // 先が 小さく われた、まるい 花びら
  petal: `float d = length(vec2(p.x * 1.35, p.y * 0.95)) - 0.86;
          d = max(d, 0.16 - length(vec2(p.x * 1.4, p.y - 0.95)));
          ${LEAF_EDGE}`,
  // 5つに 分かれた もみじ
  momiji: `float g = atan(p.x, p.y + 0.15);
          float d = length(p + vec2(0.0, 0.15)) - (0.34 + 0.58 * pow(abs(cos(g * 2.5)), 1.2)) * mix(1.0, 0.7, smoothstep(1.6, 2.8, abs(g)));
          d = min(d, max(abs(p.x) - 0.045, abs(p.y + 0.6) - 0.36));
          ${LEAF_EDGE}`,
  // おうぎの 形の いちょう
  ginkgo: `float g = atan(p.x, p.y + 0.62);
          float d = max(length(p + vec2(0.0, 0.62)) - 1.45 + 0.1 * cos(g * 9.0), abs(g) - 0.78);
          d = max(d, 0.12 - abs(p.x) - (0.62 - p.y) * 0.6);
          d = min(d, max(abs(p.x) - 0.04, abs(p.y + 0.7) - 0.28));
          ${LEAF_EDGE}`,
  snow: "float r = 1.0 - min(length(p), 1.0); a = smoothstep(0.0, 0.55, r) * 0.92;",
  dust: "float r = 1.0 - min(length(p), 1.0); a = r * r * 0.8;",
  firefly: "float r = 1.0 - min(length(p), 1.0); a = r * r * r + smoothstep(0.78, 0.9, r);",
};

/** 水の 面。深い 色・浅い 色と、さざ波の 大きさ。物の 当たりは もたない。 */
export function WaterPlane({
  size,
  position,
  deep = "#2f8fb8",
  shallow = "#8fd6d8",
  wave = 1,
  glitter = 0.7,
  shape,
}: {
  size: readonly [number, number];
  position: V3;
  deep?: string;
  shallow?: string;
  /** さざ波の 細かさ（池 1.6・川 1・海 0.5）。 */
  wave?: number;
  /** 太陽の きらきら（くもり・夜は 0〜0.2）。 */
  glitter?: number;
  /** 四角で ない 池や 川の 形（XY の 面に かいた 形。寝かせて 使う）。 */
  shape?: THREE.BufferGeometry;
}) {
  const [w, d] = size;
  const own = useMemo(() => (shape ? null : new THREE.PlaneGeometry(w, d)), [shape, w, d]);
  useEffect(() => () => own?.dispose(), [own]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          ...look,
          deep: { value: new THREE.Color(deep) },
          shallow: { value: new THREE.Color(shallow) },
          wave: { value: wave },
          glitter: { value: glitter },
        },
        vertexShader: `
          varying vec3 vP;
          void main() {
            vec4 p = modelMatrix * vec4(position, 1.0);
            vP = p.xyz;
            gl_Position = projectionMatrix * viewMatrix * p;
          }`,
        fragmentShader: `
          ${LOOK_PARS}
          uniform vec3 deep, shallow;
          uniform float wave, glitter, lookTime;
          varying vec3 vP;
          vec2 slope(vec2 p) {
            float t = lookTime;
            vec2 s = vec2(cos(p.x * 1.7 + p.y * 0.8 + t * 0.9), cos(p.y * 1.9 - p.x * 0.6 + t * 0.7));
            s += 0.6 * vec2(cos(p.x * 3.9 - p.y * 2.3 - t * 1.3), cos(p.y * 4.3 + p.x * 1.9 + t * 1.5));
            s += 0.45 * vec2(cos(p.x * 8.3 + p.y * 5.1 + t * 2.1), cos(p.y * 9.1 - p.x * 6.7 - t * 1.9));
            return s;
          }
          void main() {
            vec3 ray = vP - cameraPosition;
            float far = length(ray);
            ray /= far;
            vec2 s = slope(vP.xz * wave) * 0.05 * (0.25 + 0.75 / (1.0 + far * 0.045));
            vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
            float up = 1.0 - max(dot(-ray, n), 0.0);
            float f = 0.06 + 0.94 * up * up * up * up;
            // さざ波の 明るい 所と 暗い 所
            float ripple = (s.x + s.y) * 3.2;
            vec3 c = mix(deep, shallow, clamp(0.28 + up * 0.62 + ripple * 0.5, 0.0, 1.0));
            vec3 r = reflect(ray, n);
            r.y = abs(r.y);
            vec3 sky = mix(shallow, vec3(0.93, 0.97, 1.0), 0.55);
            c = mix(c, sky, f * 0.6);
            if (lookEnvAt.w > 0.01) c += lookMirror(vP, r, 1.0) * lookEnvAt.w * (0.22 + 0.5 * f);
            c *= mix(vec3(1.0), vec3(0.62, 0.62, 0.74), lookGround(vP) * 0.7);
            float spark = pow(max(dot(r, normalize(vec3(lookSun.x, lookSun.y * 0.6, lookSun.z))), 0.0), 90.0);
            c += vec3(1.0, 0.95, 0.82) * spark * glitter;
            c += lookPool(vP) * 0.6;
            gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [deep, shallow, wave, glitter],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh
      geometry={shape ?? own!}
      material={mat}
      position={[position[0], position[1], position[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
      raycast={none}
    />
  );
}

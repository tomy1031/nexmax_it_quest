import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { look } from "@/factory/look";
import { useSettings } from "@/lib/store";
import { random } from "./drawing";
import type { Shade, SunBeam } from "./sun";

/**
 * 旅の 場面（神社・公園・城・港）の 日ざしと 木もれ日（docs/design/33_3Dの光と空気.md）。
 *
 * - TravelSun  暖かい 日ざし 1つ ＋ 空の すずしい 光。Lights（preset="day"）と 同じ 3つの 光 なので 重く ならない。
 * - Komorebi   木の 下の まだらの 光。1まいの 板を 1回で 描く。葉の かげと 丸い 光の つぶが、風で ゆっくり ゆれる。
 */

type V3 = readonly [number, number, number];

export interface SunSpec {
  /** 日の ある 向き（原点から）。低い ほど かげが 長い。 */
  at: V3;
  color?: string;
  power?: number;
  /** 空の 光（日かげの 色）と、地面の 照り返し。 */
  sky?: string;
  ground?: string;
  air?: number;
  fill?: number;
}

export function TravelSun({
  at,
  color = "#ffe7c0",
  power = 3.6,
  sky = "#c4dcff",
  ground = "#e2dcb8",
  air = 1.75,
  fill = 0.42,
}: SunSpec) {
  return (
    <>
      <hemisphereLight args={[sky, ground, air]} />
      <directionalLight position={[at[0], at[1], at[2]]} intensity={power} color={color} />
      <ambientLight intensity={fill} color="#fff4ea" />
    </>
  );
}

/** 葉の すき間の 光の つぶ（くり返しの 絵）。R は 細かい つぶ、G は 大きい かたまりの むら。 */
let speckle: THREE.CanvasTexture | null = null;
function speckleTexture(): THREE.CanvasTexture {
  if (speckle) return speckle;
  const n = 256;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, n, n);
  ctx.globalCompositeOperation = "lighter";
  const rnd = random(4711);
  const dot = (x: number, y: number, r: number, color: string, hard: number) => {
    for (const ox of [-n, 0, n])
      for (const oy of [-n, 0, n]) {
        if (x + ox < -r || x + ox > n + r || y + oy < -r || y + oy > n + r) continue;
        const g = ctx.createRadialGradient(x + ox, y + oy, r * hard, x + ox, y + oy, r);
        g.addColorStop(0, color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
  };
  for (let i = 0; i < 26; i += 1)
    dot(rnd() * n, rnd() * n, 22 + rnd() * 34, "rgba(0,120,0,1)", 0.05);
  // 小さい つぶが たくさん、大きい つぶは 少し。となりと 重なって、丸で ない 形に なる
  for (let i = 0; i < 300; i += 1) {
    const r = 2.5 + rnd() * rnd() * 11;
    const v = Math.round(90 + rnd() * 120);
    dot(rnd() * n, rnd() * n, r, `rgba(${v},0,0,1)`, 0.25);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  speckle = t;
  return t;
}

/** 木かげの こさの 絵（上から 見た 場所）。 */
function shadeTexture(
  shades: readonly Shade[],
  [x0, z0, x1, z1]: readonly [number, number, number, number],
): THREE.CanvasTexture {
  const n = 128;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, n, n);
  const [sx, sz] = [n / (x1 - x0), n / (z1 - z0)];
  for (const [x, z, r, k = 1] of shades) {
    ctx.save();
    ctx.translate((x - x0) * sx, (z - z0) * sz);
    ctx.scale(r * sx, r * sz);
    const g = ctx.createRadialGradient(0, 0, 0.25, 0, 0, 1);
    g.addColorStop(0, `rgba(255,255,255,${0.85 * k})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  return new THREE.CanvasTexture(c);
}

/**
 * 木もれ日。床や 草の すぐ 上に しく 1まいの 板。下の 色に かけ算を する ので、床の 模様は そのまま 見える。
 * 日かげは 青むらさきに しずみ、光の つぶは 暖かく 明るい（黒い かげに しない）。
 */
export function Komorebi({
  extent,
  shades,
  y = 0.024,
  strength = 1,
  size = 1,
  shade = "#a9a4cc",
  light = "#fff3d6",
  glow = "#fffaf0",
  gain = 1.05,
}: {
  extent: readonly [number, number, number, number];
  /** 木かげの 場所。部品の 外で 作るか useMemo で とっておく。 */
  shades: readonly Shade[];
  y?: number;
  strength?: number;
  /** つぶの 大きさ（大きい ほど 大きい つぶ）。 */
  size?: number;
  shade?: string;
  light?: string;
  /** 日なたの 地面に かける 色と 明るさ（朝日や 夕日は こい 色に）。 */
  glow?: string;
  gain?: number;
}) {
  const [x0, z0, x1, z1] = extent;
  const map = useMemo(() => shadeTexture(shades, [x0, z0, x1, z1]), [shades, x0, z0, x1, z1]);
  useEffect(() => () => map.dispose(), [map]);
  const mat = useMemo(() => {
    // 画面の 色（sRGB）の まま かけ算する
    const raw = (c: string) => {
      const k = new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace);
      return new THREE.Vector3(k.r, k.g, k.b);
    };
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      // 2 × 下の 色 × この 色（0.5 が「変えない」）
      blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.SrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: {
        map: { value: map },
        dots: { value: speckleTexture() },
        cShade: { value: raw(shade) },
        cLight: { value: raw(light) },
        cGlow: { value: raw(glow).multiplyScalar(gain) },
        k: { value: strength },
        size: { value: 1 / size },
        lookTime: look.lookTime,
        lookWind: look.lookWind,
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec2 vP;
        void main() {
          vUv = uv;
          vec4 p = modelMatrix * vec4(position, 1.0);
          vP = p.xz;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        uniform sampler2D map, dots;
        uniform vec3 cShade, cLight, cGlow;
        uniform float k, size, lookTime;
        varying vec2 vUv;
        varying vec2 vP;
        void main() {
          float dense = texture2D(map, vUv).r;
          vec2 e = smoothstep(vec2(0.0), vec2(0.08), vUv) * smoothstep(vec2(1.0), vec2(0.92), vUv);
          float edge = e.x * e.y;
          vec2 sway = vec2(sin(lookTime * 0.7), cos(lookTime * 0.53)) * 0.008;
          vec2 q = vP * size;
          vec4 a = texture2D(dots, q * 0.17 + sway);
          vec4 b = texture2D(dots, q.yx * vec2(0.113, -0.113) - sway * 1.4 + 0.37);
          float gap = clamp(max(a.r, b.r * 0.92) * (0.62 + 1.1 * b.g) + a.g * 0.22, 0.0, 1.0);
          gap = smoothstep(0.16, 0.62, gap);
          float dark = dense * (1.0 - gap) * edge * k;
          // 光の つぶは、木かげの 中で だけ 明るく 光る
          float lit = dense * gap * edge * k;
          vec3 sunny = mix(vec3(1.0), cGlow, edge);
          vec3 c = mix(sunny, cShade, dark);
          c = mix(c, sunny * cLight * 1.12, lit * 0.75);
          gl_FragColor = vec4(c * 0.5, 1.0);
        }`,
    });
  }, [map, shade, light, glow, gain, strength, size]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[(x0 + x1) / 2, y, (z0 + z1) / 2]}
      material={mat}
      raycast={() => null}
      renderOrder={1}
    >
      <planeGeometry args={[x1 - x0, z1 - z0]} />
    </mesh>
  );
}

/**
 * 木の 間から ななめに さす 光の すじ。1回で 描く。「かるい」では 出さない。
 * SunRays（窓の 光）と ちがい、どこから 見ても カメラの 方を 向くので、歩いても すじが 線に つぶれない。
 */
export function TreeRays({
  beams,
  sun,
  top = 9,
  color = "#fff0c4",
  strength = 0.2,
  window: indoor = false,
}: {
  /** 部品の 外で 作るか useMemo で とっておく。 */
  beams: readonly SunBeam[];
  sun: V3;
  /** すじの 上の はしの 高さ m（木の 葉の 高さ）。 */
  top?: number;
  color?: string;
  strength?: number;
  /** 建物の 窓から さす 光（上の はしが いちばん 明るい）。場面の 主役なので「かるい」でも 出す。 */
  window?: boolean;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const [sx, sy, sz] = sun;
  const geo = useMemo(() => {
    const [pos, end, corner, index]: [number[], number[], number[], number[]] = [[], [], [], []];
    const k = top / sy;
    beams.forEach(([x, z, w], i) => {
      for (const [u, v] of [
        [-1, 0],
        [1, 0],
        [1, 1],
        [-1, 1],
      ] as const) {
        pos.push(x, 0, z);
        end.push(x + sx * k, top, z + sz * k);
        corner.push(u, v, w, i);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("tip", new THREE.Float32BufferAttribute(end, 3));
    g.setAttribute("corner", new THREE.Float32BufferAttribute(corner, 4));
    g.setIndex(index);
    return g;
  }, [beams, sx, sy, sz, top]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          c: { value: new THREE.Color(color).multiplyScalar(strength) },
          lookTime: look.lookTime,
          indoor: { value: indoor ? 1 : 0 },
        },
        vertexShader: `
          attribute vec3 tip;
          attribute vec4 corner;
          varying vec3 vC;
          varying float vNear;
          void main() {
            vec3 a = (modelMatrix * vec4(position, 1.0)).xyz;
            vec3 b = (modelMatrix * vec4(tip, 1.0)).xyz;
            vec3 p = mix(a, b, corner.y);
            vec3 side = normalize(cross(b - a, cameraPosition - p));
            p += side * corner.x * corner.z * 0.5 * (1.0 - 0.25 * corner.y);
            vC = vec3(corner.xy, corner.w);
            vec4 mv = viewMatrix * vec4(p, 1.0);
            vNear = -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform vec3 c;
          uniform float lookTime, indoor;
          varying vec3 vC;
          varying float vNear;
          void main() {
            float e = 1.0 - abs(vC.x);
            float slat = 0.6 + 0.4 * sin(vC.x * 8.0 + vC.z * 2.3 + sin(lookTime * 0.21 + vC.z) * 0.7);
            float along = smoothstep(0.0, 0.3, vC.y) * mix(smoothstep(1.0, 0.55, vC.y), 0.4 + 0.6 * vC.y, indoor);
            float a = e * e * (3.0 - 2.0 * e) * slat * along * smoothstep(1.5, 5.0, vNear);
            gl_FragColor = vec4(c * a, a);
          }`,
      }),
    [color, strength, indoor],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  if (low && !indoor) return null;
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

/**
 * 海の 上の 光の 道（日の 下に のびる きらめき）。水の 面の すぐ 上に しく 板 1まい・1回で 描く。
 * 小さい 光の つぶは、時間で ゆっくり またたく。
 */
export function SeaGlint({
  at,
  size,
  width,
  color = "#fff0cf",
  strength = 0.8,
}: {
  /** 板の まん中（y は 水の 面の 少し 上）。 */
  at: V3;
  size: readonly [number, number];
  /** 光の 道の はば m（手前ほど 広がる）。 */
  width: number;
  color?: string;
  strength?: number;
}) {
  const [w, d] = size;
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          c: { value: new THREE.Color(color).multiplyScalar(strength) },
          span: { value: w / width },
          lookTime: look.lookTime,
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vP;
          void main() {
            vUv = uv;
            vec4 p = modelMatrix * vec4(position, 1.0);
            vP = p.xyz;
            gl_Position = projectionMatrix * viewMatrix * p;
          }`,
        fragmentShader: `
          uniform vec3 c;
          uniform float span, lookTime;
          varying vec2 vUv;
          varying vec3 vP;
          void main() {
            float t = lookTime;
            // 見る 所からの 向きと 下がり（画面の 上で いつも 同じ 大きさの つぶに なる）
            vec3 ray = vP - cameraPosition;
            float far = length(ray.xz);
            vec2 q = vec2(atan(ray.x, -ray.z) * 74.0, -ray.y / far * 330.0);
            float x = (vUv.x - 0.5) * 2.0 * span;
            float path = exp(-x * x * 1.6) + 0.16 * exp(-x * x * 0.12);
            float n = sin(q.x * 0.9 + t * 0.7 + sin(q.y * 0.31) * 2.1) * sin(q.y * 0.83 - t * 0.9 + sin(q.x * 0.43) * 1.9);
            n += sin(q.x * 1.7 - t * 0.6 + q.y * 0.37) * sin(q.y * 1.31 + t * 1.1 + q.x * 0.29);
            float spark = 0.1 + smoothstep(0.7, 1.5, n);
            float ends = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
            float a = clamp(path * spark * ends, 0.0, 1.0);
            gl_FragColor = vec4(c * a, a);
          }`,
      }),
    [color, strength, w, width],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[at[0], at[1], at[2]]}
      material={mat}
      raycast={() => null}
      renderOrder={2}
    >
      <planeGeometry args={[w, d]} />
    </mesh>
  );
}

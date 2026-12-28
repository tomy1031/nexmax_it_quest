import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useSettings } from "@/lib/store";
import { SPLASHES, splash } from "@/stages/life/splash";
import type { V3 } from "@/three/layout";

/**
 * 川の むこうの 打ち上げ花火（docs/design/13_週ごとの並び.md §20）。
 * 1つの 花火 = 上がる 光の 線 → 開く → 尾を 引いて 下へ 落ちながら、きらきら 消える。since（performance.now）から 自分で 動く。
 *
 * - つぶの 動きは たての 計算（シェーダー）で 出す。CPU は 毎こま 数字を 2つ 渡す だけ。
 * - 開いた 花火の 明かりは、川の 面（SkyWater）にも うつる。
 * - 広場を てらす 点の 光は いつも 1つ（ふえたり へったり すると、全部の 素材を 作り直して 引っかかる）。
 *   花火が 無い 間は rest の 場所で、ふつうの 明かりに なる。
 */
export interface Burst {
  id: number;
  at: V3;
  /** 開く 時刻（performance.now の ミリ秒）。 */
  open: number;
  color: string;
  /** 半径（m）。 */
  r: number;
}
const RISE = 900;
const LIFE = 3.4;

let dot: THREE.CanvasTexture | null = null;
/** ふちが ぼけた 丸（花火の つぶ・ゆげ）。 */
export function dotTexture(): THREE.CanvasTexture {
  if (dot) return dot;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, "#ffffff");
    f.addColorStop(0.35, "rgba(255,255,255,.85)");
    f.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = f;
    g.fillRect(0, 0, 64, 64);
  }
  dot = new THREE.CanvasTexture(c);
  return dot;
}

/** 花火が 無い 間の 明かり。 */
interface Lamp {
  position: V3;
  color: string;
  intensity: number;
  distance: number;
}

export function Fireworks({ bursts, rest }: { bursts: readonly Burst[]; rest: Lamp }) {
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const l = light.current;
    if (!l) return;
    const now = performance.now();
    let best = 0;
    let color = rest.color;
    for (let i = 0; i < SPLASHES; i += 1) {
      const b = bursts[bursts.length - 1 - i];
      const age = b ? (now - b.open) / 1000 : -1;
      const k = b && age > 0 && age < LIFE ? Math.exp(-1.1 * age) * Math.min(1, age * 12) : 0;
      splash(i, b?.at ?? rest.position, b?.color ?? "#000000", b?.r ?? 1, k);
      if (b && k > best) {
        best = k;
        color = b.color;
      }
    }
    // 開いた 時に 広場が 少し 明るく なる
    l.userData.flash = best > 0.02;
    if (best > 0.02) {
      l.position.set(0, 7, -22);
      l.distance = 34;
      l.intensity = 90 * best;
    } else {
      l.position.set(...rest.position);
      l.distance = rest.distance;
      l.intensity = rest.intensity;
    }
    l.color.set(color);
  });
  // 場面を 出たら、川の うつりこみを 消す（花見の 川も 同じ 値を 読む）
  useEffect(
    () => () => {
      for (let i = 0; i < SPLASHES; i += 1) splash(i, [0, 0, 0], "#000000", 1, 0);
    },
    [],
  );
  return (
    <>
      <pointLight
        ref={light}
        position={rest.position}
        color={rest.color}
        distance={rest.distance}
        intensity={rest.intensity}
      />
      {bursts.map((b) => (
        <OneBurst key={b.id} b={b} />
      ))}
    </>
  );
}

/** 1本の 光の すじの つぶの 数（先頭 ＋ 尾）。 */
const TAIL = 7;

function OneBurst({ b }: { b: Burst }) {
  const low = useSettings((s) => s.quality) === "low";
  const gl = useThree((s) => s.gl);
  // かたちは 3つ: まるく 開く 菊・2色の 牡丹・金色に たれる 柳
  const willow = b.id % 4 === 0;
  const n = low ? 70 : 170;
  const pts = useRef<THREE.Points>(null);
  const trail = useRef<THREE.Mesh>(null);
  const { geo, mat } = useMemo(() => {
    // さいごの 1つは、開いた 時に まわりへ にじむ 大きい 光
    const total = n * TAIL + 1;
    const dir = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    const seed = new Float32Array(total * 2);
    const hsl = new THREE.Color(b.color).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    // 夜空で 白く とばない ように、こい 色に する
    const main = new THREE.Color().setHSL(hsl.h, 1, 0.62, THREE.SRGBColorSpace);
    const inner = new THREE.Color().setHSL((hsl.h + 0.45) % 1, 1, 0.68, THREE.SRGBColorSpace);
    const gold = new THREE.Color("#ffb648");
    for (let i = 0; i < n; i += 1) {
      // 球の 面に ならべる（外がわ 2/3・内がわ 1/3）
      const y = 1 - ((i + 0.5) * 2) / n;
      const a = i * 2.39996;
      const q = Math.sqrt(1 - y * y);
      const core = i % 3 === 0;
      const k = (core ? 0.5 : 1) * (0.94 + ((i * 7) % 5) * 0.03);
      const c = willow ? gold : core ? inner : main;
      for (let j = 0; j < TAIL; j += 1) {
        const o = i * TAIL + j;
        dir.set([Math.cos(a) * q * k, y * k, Math.sin(a) * q * k], o * 3);
        col.set([c.r, c.g, c.b], o * 3);
        seed.set([j / TAIL, (i * 0.618) % 1], o * 2);
      }
    }
    const glow = willow ? gold : main;
    col.set([glow.r, glow.g, glow.b], n * TAIL * 3);
    seed.set([-1, 0], n * TAIL * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(dir, 3));
    g.setAttribute("tint", new THREE.BufferAttribute(col, 3));
    g.setAttribute("seed", new THREE.BufferAttribute(seed, 2));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      // つぶは 色の まま 重ね、にじみは 空に 足す（1回で 両方）
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        age: { value: 0 },
        px: { value: 540 },
        r: { value: b.r },
        willow: { value: willow ? 1 : 0 },
      },
      // 尾の つぶは、少し 前の 時の 場所に いる
      // おわりの ころは きらきら またたく
      vertexShader: `
        attribute vec3 tint;
        attribute vec2 seed;
        uniform float age, px, r, willow;
        varying vec3 vCol;
        varying float vA;
        varying float vGlow;
        void main() {
          vGlow = step(seed.x, -0.5);
          float back = max(seed.x, 0.0);
          float t = max(age - back * (0.2 + 0.16 * age + willow * 0.4), 0.0);
          float open = 1.0 - exp(-mix(3.4, 2.4, willow) * t);
          vec3 p = position * r * open;
          p.y -= (0.55 + willow * 1.5) * t * t;
          float fade = 1.0 - smoothstep(0.45, 1.0, age / ${LIFE.toFixed(1)} + seed.y * 0.18);
          float late = smoothstep(1.1, 2.0, age);
          float twinkle = mix(1.0, step(0.45, fract(sin(seed.y * 91.0 + floor(age * 14.0) * 3.7) * 437.5)), late * 0.75);
          vA = mix(fade * twinkle * pow(1.0 - back, 1.2) * step(0.001, t), 0.42 * exp(-1.9 * age), vGlow);
          vCol = mix(vec3(1.0, 0.9, 0.66), tint, max(smoothstep(0.02, 0.35, t), vGlow));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = mix((1.0 - back * 0.5) * (1.4 + 0.9 * exp(-5.0 * t)), r * 2.6, vGlow);
          gl_PointSize = clamp(size * px * projectionMatrix[1][1] * 0.5 / -mv.z, 1.0, mix(48.0, 900.0, vGlow));
          gl_Position = projectionMatrix * mv;
        }`,
      // まん中だけ 白く 光る
      fragmentShader: `
        varying vec3 vCol;
        varying float vA;
        varying float vGlow;
        void main() {
          float d = 1.0 - min(length(gl_PointCoord - 0.5) * 2.0, 1.0);
          float dotA = d * d * 0.55 + smoothstep(0.5, 0.75, d);
          float a = mix(dotA, d * d, vGlow) * vA;
          if (a < 0.006) discard;
          gl_FragColor = vec4(vCol + smoothstep(0.7, 1.0, d) * 0.35 * (1.0 - vGlow), 1.0);
          #include <colorspace_fragment>
          a = min(a, 1.0);
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * (0.9 - 0.9 * vGlow));
        }`,
    });
    return { geo: g, mat: m };
  }, [b.color, b.r, n, willow]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame(() => {
    const now = performance.now();
    const up = (now - (b.open - RISE)) / RISE;
    if (trail.current) {
      trail.current.visible = up > 0 && up < 1;
      const e = 1 - (1 - Math.min(1, up)) ** 2;
      trail.current.position.set(b.at[0], 1 + (b.at[1] - 1) * e, b.at[2]);
      // 上へ 行くほど 短く なる
      trail.current.scale.y = 1.6 - Math.max(0, Math.min(1, up)) * 1.2;
    }
    const age = (now - b.open) / 1000;
    const p = pts.current;
    if (!p) return;
    p.visible = age > 0 && age < LIFE;
    if (!p.visible) return;
    mat.uniforms.age!.value = age;
    mat.uniforms.px!.value = gl.domElement.height;
  });
  return (
    <>
      <mesh ref={trail} visible={false} raycast={() => null}>
        <coneGeometry args={[0.13, 4.2, 5, 1, true]} />
        <meshBasicMaterial color="#ffe6ae" toneMapped={false} fog={false} />
      </mesh>
      <points
        ref={pts}
        position={b.at}
        geometry={geo}
        material={mat}
        visible={false}
        renderOrder={93}
        frustumCulled={false}
        raycast={() => null}
      />
    </>
  );
}

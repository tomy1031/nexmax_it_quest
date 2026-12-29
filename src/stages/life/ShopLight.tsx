import { useEffect, useMemo } from "react";
import { Halos, type Halo } from "@/factory/atmosphere";
import { look } from "@/factory/look";
import { smallFloor, type SmallFloor } from "@/stages/life/shop-floor";
import { floorSheen, paintMaterial, Paints, type V3 } from "@/stages/life/shop-light";
import { useSettings } from "@/lib/store";
import * as THREE from "three";

/** 1つの 店の 光の 置き場所（shop-light-plans.ts）。 */
export interface LightPlan {
  /** かべ・天井・床・たなに ぬる 光と かげ。 */
  paint: (p: Paints) => void;
  /** 明かりの にじみ（ちょうちん・電球・ケースの 中）と、その 強さ。 */
  halos?: readonly Halo[];
  glow?: number;
}

/** 店の 光を まとめて 出す（描く 回数は ぬり絵で 1回・にじみで 1回）。 */
export function ShopLight({ plan }: { plan: LightPlan }) {
  const geo = useMemo(() => {
    const p = new Paints();
    plan.paint(p);
    return p.build();
  }, [plan]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <>
      <mesh geometry={geo} material={paintMaterial} raycast={() => null} renderOrder={2} />
      {plan.halos && <Halos at={plan.halos} strength={plan.glow ?? 0.3} />}
    </>
  );
}

/**
 * 食堂・レストランの 明かり（数は Lights preset="room" と 同じ）。上からの 光を 暖かく ななめに、まわりの 光は
 * 少し おさえて、主役（lamp）の 上に 電球の 光を 置く。
 */
export function DiningLights({ lamp, power = 6 }: { lamp: V3; power?: number }) {
  return (
    <>
      <hemisphereLight args={["#fffaf0", "#fff0da", 1.55]} />
      <directionalLight position={[-4, 6, 3.5]} intensity={1.65} color="#ffefd2" />
      <pointLight
        position={[lamp[0], lamp[1], lamp[2]]}
        intensity={power}
        distance={8}
        color="#ffd9a0"
      />
      <ambientLight intensity={0.36} color="#eef0ff" />
    </>
  );
}

/** 小さい 店の みがいた 床（部屋の まん中が 原点。描く 回数 1回・三角形 2まい）。 */
export function ShopFloor({
  kind,
  size,
  gloss = 0.9,
  blur = 1.2,
}: {
  kind: SmallFloor;
  size: readonly [number, number];
  gloss?: number;
  blur?: number;
}) {
  const [w, d] = size;
  const { map, mat } = useMemo(() => {
    const map = smallFloor(kind, w, d);
    return { map, mat: floorSheen(map, gloss, blur) };
  }, [kind, w, d, gloss, blur]);
  useEffect(
    () => () => {
      map.dispose();
      mat.dispose();
    },
    [map, mat],
  );
  return (
    <mesh
      position={[0, 0.006, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      material={mat}
      raycast={() => null}
    >
      <planeGeometry args={[w, d]} />
    </mesh>
  );
}

/** 湯気 1つ: [x, y, z, 高さ m]。 */
export type SteamAt = readonly [number, number, number, number];

/**
 * 焼きたて・できたての 湯気（いくつでも 1回で 描く。動きは たての 計算だけ）。画質「かるい」では 出さない。
 * うすい 白なので、読む 字や 顔の 前には 置かない。
 */
export function Steam({ at, strength = 0.3 }: { at: readonly SteamAt[]; strength?: number }) {
  const low = useSettings((s) => s.quality) === "low";
  const geo = useMemo(() => {
    const pos: number[] = [];
    const puff: number[] = [];
    const idx: number[] = [];
    at.forEach(([x, y, z, h], i) => {
      for (let k = 0; k < 3; k += 1) {
        const b = pos.length / 3;
        for (const [cx, cy] of [
          [-1, 0],
          [1, 0],
          [1, 1],
          [-1, 1],
        ] as const) {
          pos.push(x + (k - 1) * h * 0.14, y, z);
          puff.push(cx, cy, h * (0.8 + k * 0.14), i * 1.7 + k * 2.3);
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("puff", new THREE.Float32BufferAttribute(puff, 4));
    g.setIndex(idx);
    return g;
  }, [at]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { lookTime: look.lookTime, k: { value: strength } },
        vertexShader: `
          attribute vec4 puff;
          varying vec2 vQ;
          varying float vS;
          void main() {
            vQ = puff.xy;
            vS = puff.w;
            vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, puff.y * puff.z, 0.0), 1.0);
            mv.x += puff.x * puff.z * 0.26;
            gl_Position = projectionMatrix * mv;
          }`,
        // 上へ 行くほど ひろがって ゆれる、細い すじ
        fragmentShader: `
          uniform float lookTime, k;
          varying vec2 vQ;
          varying float vS;
          void main() {
            float t = lookTime * 0.55 + vS * 3.0;
            float y = vQ.y;
            float bend = (sin(y * 5.0 - t * 2.0 + vS) * 0.42 + sin(y * 9.0 - t * 3.1) * 0.16) * y;
            float wide = 0.1 + 0.34 * y;
            float q = (vQ.x - bend) / wide;
            float a = exp(-q * q * 2.2);
            a *= smoothstep(0.0, 0.16, y) * pow(1.0 - y, 1.3) * smoothstep(1.0, 0.7, abs(vQ.x));
            a *= 0.7 + 0.3 * sin(y * 7.0 - t * 4.0);
            gl_FragColor = vec4(1.0, 0.985, 0.95, a * k);
          }`,
      }),
    [strength],
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  if (low) return null;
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
 * 通りに 面した 小さい 店の 明かり（数は 前と 同じ: 空・日ざし・まわり・点の 光 1つ）。
 * 日ざしは ななめに 強く、店の 中は lamp の 電球色で 暖かく 見せる。night は 夜の 強さ。
 */
export function StreetShopLights({
  lamp,
  power = 6,
  color = "#ffd39a",
  night = false,
}: {
  lamp: V3;
  power?: number;
  color?: string;
  night?: boolean;
}) {
  return (
    <>
      <hemisphereLight args={["#fffaf0", "#f4e2c8", night ? 1.2 : 1.5]} />
      <directionalLight position={[4, 7, 6]} intensity={night ? 0.35 : 1.45} color="#fff0d6" />
      <ambientLight intensity={night ? 0.42 : 0.38} color="#eef0ff" />
      <pointLight
        position={[lamp[0], lamp[1], lamp[2]]}
        intensity={power}
        distance={8}
        color={color}
      />
    </>
  );
}

/**
 * 郵便局・病院・役所・銀行の 明かり。日ざしは ななめに 強く、まわりの 光は 少し おさえて、木と 白が
 * やわらかく 見える 色に する。lamps は 点の 光（場面ごとに 前と 同じ 数）。
 */
export function CivicLights({
  lamps,
  ground = "#f6ecdc",
  sunX = -3,
}: {
  lamps: readonly { at: V3; power: number; far?: number; color?: string }[];
  ground?: string;
  /** 日の 来る 横の 向き（読む 表が ある かべに 光が 当たる ように えらぶ）。 */
  sunX?: number;
}) {
  return (
    <>
      <hemisphereLight args={["#fffaf2", ground, 1.56]} />
      <directionalLight position={[sunX, 8, 5]} intensity={1.5} color="#fff3de" />
      <ambientLight intensity={0.38} color="#ecf4ff" />
      {lamps.map(({ at, power, far = 10, color = "#fff1d8" }) => (
        <pointLight
          key={at.join()}
          position={[at[0], at[1], at[2]]}
          intensity={power}
          distance={far}
          color={color}
        />
      ))}
    </>
  );
}

import { useGLTF } from "@react-three/drei";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { pastelize } from "@/factory/kit";
import type { Place } from "@/factory/props";

const BASE = import.meta.env.BASE_URL;

/**
 * 日本の 3D 素材（Free Game 3D Assets・CC0）を置く部品（docs/design/12_日本の3D素材.md §2・§4）。
 * 使い方は props.tsx の Prop／Many と同じ。ちがうのは素材だけ:
 * 絵（テクスチャ）は残し、光の当たったあとの色を今の世界と同じパステルに寄せる（pastelize）。
 * 金属のてかりは 0（環境の映りこみが無いので、金属は黒くつぶれる）。ガラスは うすい水色の半透明。光る物は残す。
 * GLB は npm run assets:fetch:jp が小さくして public/models/jp/ に置いたもの（url は "town/konbini" の形）。
 * 床のクリックを取らないように、当たり（raycast）は切る。
 */

const jpUrl = (url: string) => `${BASE}models/jp/${url}.glb`;

/** ガラスかどうか（名前か、半透明か）。 */
export function isGlass(name: string, opacity: number, transparent: boolean): boolean {
  if (/glass|window.?pane|windowpane|ガラス/i.test(name)) return true;
  return transparent && opacity < 0.85;
}

const GLASS_COLOR = new THREE.Color("#cfe8f4");

/** 元の素材から、パステルの素材を作る（純粋な部分。単体テストは tests/jp-props.test.ts）。 */
export function makeJpMaterial(src: THREE.Material, vertexColors: boolean): THREE.Material {
  const s = src as THREE.MeshStandardMaterial;
  const opacity = s.opacity ?? 1;
  if (isGlass(s.name ?? "", opacity, Boolean(s.transparent))) {
    return pastelize(
      new THREE.MeshStandardMaterial({
        name: `jp-glass-${s.name}`,
        color: GLASS_COLOR,
        roughness: 0.25,
        metalness: 0,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        side: s.side,
      }),
    );
  }
  const m = new THREE.MeshStandardMaterial({
    name: `jp-${s.name}`,
    color: s.color ? s.color.clone() : new THREE.Color("#ffffff"),
    map: s.map ?? null,
    vertexColors,
    roughness: 0.85,
    metalness: 0,
    transparent: Boolean(s.transparent),
    opacity,
    alphaTest: s.alphaTest ?? 0,
    alphaMap: s.alphaMap ?? null,
    side: s.side,
  });
  if (s.emissive && (s.emissive.r + s.emissive.g + s.emissive.b > 0 || s.emissiveMap)) {
    m.emissive = s.emissive.clone();
    m.emissiveMap = s.emissiveMap ?? null;
    m.emissiveIntensity = s.emissiveIntensity ?? 1;
  }
  pastelize(m);
  if (isAtlas(s.name ?? "")) atlasShader(m);
  return m;
}

/** 絵を1枚にまとめた素材か（npm run assets:fetch:jp が作る。名前は JpAtlas／JpAtlasMask）。 */
export function isAtlas(name: string): boolean {
  return name.startsWith("JpAtlas");
}

/**
 * 1枚にまとめた絵（アトラス）の描き方。形の頂点が「絵の場所」（jpAtlas: 左・上・幅・高さ）と「光の色」（jpEmit）を持つ。
 * 絵はくり返して貼られているので、UV を fract で場所の中に折りかえし、ぼかしの段（mip）は元の UV の変わり方で選ぶ（textureGrad）。
 */
function atlasShader(m: THREE.MeshStandardMaterial): void {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      "void main() {",
      "attribute vec4 jpAtlas;\nattribute vec3 jpEmit;\nvarying vec4 vJpAtlas;\nvarying vec3 vJpEmit;\nvoid main() {\n  vJpAtlas = jpAtlas;\n  vJpEmit = jpEmit;",
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "varying vec4 vJpAtlas;\nvarying vec3 vJpEmit;\nvoid main() {\n  vec3 jpTexel = vec3(1.0);",
      )
      .replace(
        "#include <map_fragment>",
        `#ifdef USE_MAP
          vec2 jpUv = vJpAtlas.xy + fract(vMapUv) * vJpAtlas.zw;
          vec4 sampledDiffuseColor = textureGrad(map, jpUv, dFdx(vMapUv) * vJpAtlas.zw, dFdy(vMapUv) * vJpAtlas.zw);
          jpTexel = sampledDiffuseColor.rgb;
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n  totalEmissiveRadiance += vJpEmit * jpTexel;",
      );
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}-jp-atlas`;
}

/** 同じ元の素材は1回だけ作る（使う物の数を数え、だれも使わなくなったら dispose）。 */
const cache = new Map<string, { mat: THREE.Material; users: number }>();

function acquire(src: THREE.Material, vertexColors: boolean): THREE.Material {
  const key = `${src.uuid}:${vertexColors ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) {
    hit.users += 1;
    return hit.mat;
  }
  const mat = makeJpMaterial(src, vertexColors);
  cache.set(key, { mat, users: 1 });
  return mat;
}

function release(mat: THREE.Material): void {
  for (const [key, v] of cache) {
    if (v.mat !== mat) continue;
    v.users -= 1;
    if (v.users <= 0) {
      cache.delete(key);
      v.mat.dispose();
    }
    return;
  }
}

const noRaycast = () => {};

interface Part {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  matrix: THREE.Matrix4;
}

/** GLB の中の形を、素材を置きかえて並べた一覧にする。 */
function useParts(url: string): Part[] {
  const gltf = useGLTF(jpUrl(url), `${BASE}draco/`);
  const parts = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const list: Part[] = [];
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const srcs = Array.isArray(m.material) ? m.material : [m.material];
      const vc = Boolean(m.geometry.getAttribute("color"));
      // アトラスの頂点の情報（GLB では _ATLAS・_EMIT。GLTFLoader は小文字にする）を、描き方の名前にする
      for (const [from, to] of [
        ["_atlas", "jpAtlas"],
        ["_emit", "jpEmit"],
      ] as const) {
        const a = m.geometry.getAttribute(from);
        if (a) {
          m.geometry.setAttribute(to, a);
          m.geometry.deleteAttribute(from);
        }
      }
      // 1つの形に素材が いくつも ある物は、グループごとに分ける
      if (srcs.length > 1 && m.geometry.groups.length > 0) {
        for (const g of m.geometry.groups) {
          const geo = m.geometry.clone();
          geo.clearGroups();
          geo.setDrawRange(g.start, g.count);
          list.push({
            geo,
            mat: acquire(srcs[g.materialIndex ?? 0]!, vc),
            matrix: m.matrixWorld.clone(),
          });
        }
      } else {
        list.push({ geo: m.geometry, mat: acquire(srcs[0]!, vc), matrix: m.matrixWorld.clone() });
      }
    });
    return list;
  }, [gltf]);
  useEffect(() => () => parts.forEach((p) => release(p.mat)), [parts]);
  return parts;
}

/** 日本の素材を1つ置く。 */
export function JpProp({
  url,
  position,
  rotationY = 0,
  scale = 1,
}: {
  url: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number | [number, number, number];
}) {
  const parts = useParts(url);
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {parts.map((p, i) => (
        <mesh
          key={i}
          geometry={p.geo}
          material={p.mat}
          matrixAutoUpdate={false}
          matrix={p.matrix}
          raycast={noRaycast}
        />
      ))}
    </group>
  );
}

/** JpMany の 置く所。Place と 同じだが、倍率は 軸ごとに 変えられる（[x, y, z]。例: 机を 前の 机の 大きさに 合わせる）。 */
export interface JpPlace extends Omit<Place, "s"> {
  s?: number | [number, number, number];
}

/** 同じ日本の素材を たくさん置く（形ごとに1回の描画。InstancedMesh）。 */
export function JpMany({ url, at }: { url: string; at: JpPlace[] }) {
  const parts = useParts(url);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const key = JSON.stringify(at);
  // 最初の 1こまから 正しい 所に 出す（useEffect だと、一瞬 まん中に 重なって 出る）。
  // 形が 作り直された ときも、できた その場で 並べる（ref の 中）。小さい 家が まん中に 落ちて 見えない ように。
  const place = (im: THREE.InstancedMesh, part: (typeof parts)[number]) => {
    if (im.userData.placed === key && im.userData.part === part) return;
    im.userData.placed = key;
    im.userData.part = part;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    at.forEach((pl, j) => {
      e.set(0, pl.r ?? 0, 0);
      q.setFromEuler(e);
      const s = pl.s ?? 1;
      if (Array.isArray(s)) sc.set(...s);
      else sc.set(s, s, s);
      m.compose(v.set(...pl.p), q, sc).multiply(part.matrix);
      im.setMatrixAt(j, m);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  };
  useLayoutEffect(() => {
    parts.forEach((part, i) => {
      const im = refs.current[i];
      if (im) place(im, part);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, key]);
  if (at.length === 0) return null;
  return (
    <>
      {parts.map((part, i) => (
        <instancedMesh
          key={`${i}-${at.length}`}
          ref={(r) => {
            refs.current[i] = r;
            if (r) place(r, part);
          }}
          args={[part.geo, part.mat, at.length]}
          frustumCulled={false}
          raycast={noRaycast}
        />
      ))}
    </>
  );
}

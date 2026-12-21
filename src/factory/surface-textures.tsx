import { useMemo } from "react";
import * as THREE from "three";
import { pastelize, type PastelOpts } from "@/factory/kit";
import { useSettings } from "@/lib/store";

/**
 * グラフィック工場の 軽量シームレス表面テクスチャ（public/img/tex/*.webp）。
 * `paint()` が uv を 消す ため、`addWorldBoxUv` は 必ず `merge()` の あとに 呼ぶ。
 */

const BASE = import.meta.env.BASE_URL;
const texCache = new Map<string, THREE.Texture>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();
const loader = new THREE.TextureLoader();

/**
 * まとめた 形状（non-indexed）の 面の 向きから、箱投影の UV（ワールド m 基準）を 後付け する。
 * merge() の あとに 呼ぶ ことで、kit.ts の paint() が 消した uv を 補い 継ぎ目を 抑える。
 */
export function addWorldBoxUv(
  geo: THREE.BufferGeometry,
  tileMeters = 2.0,
  offset: [number, number] = [0, 0],
): THREE.BufferGeometry {
  const pos = geo.getAttribute("position");
  const count = pos.count;
  const uvs = new Float32Array(count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();
  const scale = 1 / Math.max(0.05, tileMeters);
  const [ox, oy] = offset;

  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac);
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);

    for (let k = 0; k < 3; k += 1) {
      const idx = i + k;
      const x = pos.getX(idx);
      const y = pos.getY(idx);
      const z = pos.getZ(idx);
      if (ay >= ax && ay >= az) {
        uvs[idx * 2] = x * scale + ox;
        uvs[idx * 2 + 1] = z * scale + oy;
      } else if (ax >= az) {
        uvs[idx * 2] = z * scale + ox;
        uvs[idx * 2 + 1] = y * scale + oy;
      } else {
        uvs[idx * 2] = x * scale + ox;
        uvs[idx * 2 + 1] = y * scale + oy;
      }
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/** 表面テクスチャを 1回だけ 読み込んで 使い回す。 */
export function surfaceTexture(
  file: string,
  opts?: { color?: boolean; clampY?: boolean; repeat?: [number, number] },
): THREE.Texture {
  const key = `${file}|${opts?.color ? 1 : 0}|${opts?.clampY ? 1 : 0}|${opts?.repeat?.join(",") ?? ""}`;
  const hit = texCache.get(key);
  if (hit) return hit;

  const tex = loader.load(`${BASE}img/tex/${file}`);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = opts?.clampY ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.colorSpace = opts?.color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  if (opts?.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  texCache.set(key, tex);
  return tex;
}

/** FLAT と 同じ 頂点色・パステル補正の 素材に、表面の 陰影 テクスチャを 掛け合わせる。 */
export function texturedFlatMaterial(
  file: string,
  opts?: { roughness?: number; metalness?: number; color?: boolean; pastel?: PastelOpts | false },
): THREE.MeshStandardMaterial {
  const key = `${file}|${opts?.roughness ?? 0.82}|${opts?.metalness ?? 0.02}|${opts?.color ? 1 : 0}|${opts?.pastel === false ? "raw" : JSON.stringify(opts?.pastel ?? {})}`;
  const hit = matCache.get(key);
  if (hit) return hit;

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: !opts?.color,
    flatShading: true,
    roughness: opts?.roughness ?? 0.82,
    metalness: opts?.metalness ?? 0.02,
    map: surfaceTexture(file, { color: opts?.color }),
  });
  if (opts?.pastel !== false) pastelize(mat, opts?.pastel || undefined);
  matCache.set(key, mat);
  return mat;
}

/** 高層階の 窓の 奥に 置く 遠景パノラマ（画質「軽い」では 出さない）。 */
export function HorizonBackdrop({
  y = -2,
  z = -72,
  width = 180,
  height = 38,
}: {
  y?: number;
  z?: number;
  width?: number;
  height?: number;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const map = useMemo(
    () => surfaceTexture("osaka-horizon.webp", { color: true, clampY: true }),
    [],
  );
  if (low) return null;
  return (
    <mesh position={[0, y, z]} raycast={() => null}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={map} transparent fog={false} depthWrite={false} />
    </mesh>
  );
}

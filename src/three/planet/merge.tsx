import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { frameMatrix } from "@/three/planet/planet-layout";
import { buildQuads, loadSignTexture, type Quad } from "@/three/planet/quads";

const noRaycast = () => {};

/**
 * 地球儀を 軽く するための 共通の 部品（docs/design/14_地球儀の配置.md §5）。
 * - Merged: 中の 小さな 箱や 筒を、1つの 形（頂点の 色）に まとめて 1回で 描く。
 * - At: 地表の 1点に、赤道の 側を 正面に して 置く。
 * - buildQuads / useImageTexture: 看板の 板を まとめる・画像を 1回だけ 読む。
 */

type Bucket = "lit" | "basic" | "glow";

function bucketOf(mat: THREE.Material): Bucket | null {
  const m = mat as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
  if (m.map || m.transparent || m.userData.noMerge) return null;
  if ((m as THREE.Material & { isMeshBasicMaterial?: boolean }).isMeshBasicMaterial) {
    return m.toneMapped ? "basic" : "glow";
  }
  return "lit";
}

/** 1つの メッシュを、置いた 位置の 頂点（位置・法線・色）だけの 形に する。 */
function bake(mesh: THREE.Mesh, rel: THREE.Matrix4): THREE.BufferGeometry {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", src.getAttribute("position").clone());
  const nrm = src.getAttribute("normal");
  if (nrm) g.setAttribute("normal", nrm.clone());
  else g.computeVertexNormals();
  g.applyMatrix4(rel);
  const col = (mesh.material as THREE.MeshStandardMaterial).color ?? new THREE.Color("#ffffff");
  const n = g.getAttribute("position").count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    arr[i * 3] = col.r;
    arr[i * 3 + 1] = col.g;
    arr[i * 3 + 2] = col.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  src.dispose();
  return g;
}

/**
 * 中の メッシュ（絵・半透明の 無い 物）を、素材の 種類ごとに 1つの 形に まとめて 描く。
 * 元の メッシュは 見えなく して 残す（クリックの 当たりは 元の 形の まま）。
 * deps が 変わったら（夜・季節・画質）作り直す。
 */
export function Merged({
  children,
  deps,
  roughness = 0.82,
}: {
  children: ReactNode;
  deps: readonly unknown[];
  roughness?: number;
}) {
  const src = useRef<THREE.Group>(null);
  const [geos, setGeos] = useState<Partial<Record<Bucket, THREE.BufferGeometry>>>({});
  const key = JSON.stringify(deps);
  useLayoutEffect(() => {
    const root = src.current;
    if (!root) return;
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert();
    const lists: Record<Bucket, THREE.BufferGeometry[]> = { lit: [], basic: [], glow: [] };
    const rel = new THREE.Matrix4();
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      if ((mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) return;
      const b = bucketOf(mesh.material);
      if (!b) return;
      rel.multiplyMatrices(inv, mesh.matrixWorld);
      lists[b].push(bake(mesh, rel));
      mesh.visible = false;
    });
    const next: Partial<Record<Bucket, THREE.BufferGeometry>> = {};
    for (const b of ["lit", "basic", "glow"] as const) {
      if (lists[b].length === 0) continue;
      const merged = mergeGeometries(lists[b], false);
      lists[b].forEach((g) => g.dispose());
      if (merged) next[b] = merged;
    }
    setGeos(next);
    return () => Object.values(next).forEach((g) => g?.dispose());
  }, [key]);
  return (
    <>
      <group ref={src} key={key}>
        {children}
      </group>
      {geos.lit && (
        <mesh geometry={geos.lit} raycast={noRaycast}>
          <meshStandardMaterial vertexColors roughness={roughness} metalness={0} />
        </mesh>
      )}
      {geos.basic && (
        <mesh geometry={geos.basic} raycast={noRaycast}>
          <meshBasicMaterial vertexColors />
        </mesh>
      )}
      {geos.glow && (
        <mesh geometry={geos.glow} raycast={noRaycast}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      )}
    </>
  );
}

/** 地表の 1点に 置く（正面は 赤道の 側。flip で 反対）。 */
export function At({
  lat,
  lon,
  lift,
  flip,
  yaw,
  scale,
  children,
}: {
  lat: number;
  lon: number;
  lift?: number;
  flip?: boolean;
  yaw?: number;
  scale?: number;
  children: ReactNode;
}) {
  const { position, quaternion } = useMemo(() => {
    const m = frameMatrix(lat, lon, { lift, flip, yaw });
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    m.decompose(p, q, new THREE.Vector3());
    return { position: p, quaternion: q };
  }, [lat, lon, lift, flip, yaw]);
  return (
    <group position={position} quaternion={quaternion} scale={scale}>
      {children}
    </group>
  );
}

/** 看板の 板を まとめて 置く（昼は 光を 受ける 板、夜に glowAtNight なら 光る 板）。 */
export function SignQuads({
  file,
  quads,
  glow,
  transparent,
}: {
  file: string;
  quads: readonly Quad[];
  glow?: boolean;
  transparent?: boolean;
}) {
  const tex = useMemo(() => loadSignTexture(file), [file]);
  const geo = useMemo(() => buildQuads(quads), [quads]);
  useLayoutEffect(() => () => geo.dispose(), [geo]);
  if (quads.length === 0) return null;
  return (
    <mesh geometry={geo} raycast={noRaycast}>
      {glow ? (
        <meshBasicMaterial
          map={tex}
          toneMapped={false}
          transparent={transparent}
          alphaTest={transparent ? 0.1 : 0}
        />
      ) : (
        <meshStandardMaterial
          map={tex}
          roughness={0.7}
          transparent={transparent}
          alphaTest={transparent ? 0.1 : 0}
          side={THREE.DoubleSide}
        />
      )}
    </mesh>
  );
}

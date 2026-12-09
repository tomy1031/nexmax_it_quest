import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FLAT } from "@/factory/kit";

const BASE = import.meta.env.BASE_URL;

/**
 * polyfork の部品をたくさん置くための道具。
 * - Many: 同じ部品をまとめて置く（InstancedMesh。何十本置いても描画は部品の形の数だけ）。
 * - recolor: 頂点の色を置きかえる（イチョウを秋の黄色に、など。模型そのものは変えない）。
 */

export type Recolor = (r: number, g: number, b: number) => [number, number, number] | null;

/** 秋の色: 緑の葉を黄色（イチョウ）に。 */
export const AUTUMN_GINKGO: Recolor = (r, g, b) => {
  if (g > r * 1.08 && g > b * 1.15) {
    const v = (r + g + b) / 3;
    const k = 0.55 + v * 1.4;
    return [Math.min(1, 0.95 * k), Math.min(1, 0.68 * k), 0.06 * k];
  }
  return null;
};

/** 秋の色: 桜の花（ピンク）を、紅葉の赤とだいだいに。 */
export const AUTUMN_MAPLE: Recolor = (r, g, b) => {
  if (r > g * 1.15 && r > b * 0.95 && r > 0.35) {
    const v = (r + g + b) / 3;
    return v > 0.55 ? [0.95, 0.42, 0.08] : [0.78, 0.16, 0.06];
  }
  return null;
};

/** 春の色: イチョウの葉を、明るい若葉の緑に。 */
export const SPRING_GINKGO: Recolor = (r, g, b) => {
  if (g > r * 1.08 && g > b * 1.15) {
    const v = (r + g + b) / 3;
    const k = 0.7 + v * 0.9;
    return [Math.min(1, 0.55 * k), Math.min(1, 0.85 * k), 0.32 * k];
  }
  return null;
};

/** 春の色: 落ち葉（緑）を、散った桜の花びら（うすいピンク）に。 */
export const SPRING_PETALS: Recolor = (r, g, b) => {
  if (g > r * 1.08 && g > b * 1.15) {
    const v = (r + g + b) / 3;
    return v > 0.4 ? [1.0, 0.8, 0.86] : [0.98, 0.7, 0.8];
  }
  return null;
};

/** 夏の色: 桜の花（ピンク）を、こい緑の葉に。 */
export const SUMMER_CHERRY: Recolor = (r, g, b) => {
  if (r > g * 1.15 && r > b * 0.95 && r > 0.35) {
    const v = (r + g + b) / 3;
    return v > 0.6 ? [0.42, 0.68, 0.3] : [0.26, 0.5, 0.22];
  }
  return null;
};

/**
 * 建物の かべを パステルの色に（どう森の色彩感。tomy さん 2026-11-23）。
 * 色の うすい（灰色・白っぽい）明るめの面だけを、明るさを残したまま その色に寄せる。窓・屋根・看板の こい色は そのまま。
 */
const pastelWalls = new Map<string, Recolor>();
/**
 * 町の 建物の 色（町 全体で この 6色だけ。1けんごとに 原色に しない）:
 * ピーチ・ミント・うす桃・クリーム・空色・やわらかい レンガ色。
 */
export const WALL_PASTELS = ["#fbdcc0", "#cfecd6", "#f9d3d0", "#fbeccb", "#cfe6f6", "#ecc0a8"];

/** 植えこみ・プランターの 緑を、春の 若葉の 色に。 */
export const SPRING_LEAF: Recolor = (r, g, b) => {
  if (g > r * 1.08 && g > b * 1.08) {
    const v = (r + g + b) / 3;
    const k = 0.72 + v * 0.75;
    return [Math.min(1, 0.6 * k), Math.min(1, 0.86 * k), Math.min(1, 0.56 * k)];
  }
  return null;
};
export function pastelWall(hex: string): Recolor {
  const hit = pastelWalls.get(hex);
  if (hit) return hit;
  const t = new THREE.Color(hex);
  const f: Recolor = (r, g, b) => {
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const l = (r + g + b) / 3;
    if (mx - mn > 0.14 || l < 0.38) return null;
    const k = Math.min(1, 0.35 + l * 0.75);
    return [t.r * k, t.g * k, t.b * k];
  };
  pastelWalls.set(hex, f);
  return f;
}

function applyRecolor(obj: THREE.Object3D, recolor: Recolor): void {
  const c = new THREE.Color();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry = m.geometry.clone();
    const col = m.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
    if (!col) return;
    for (let i = 0; i < col.count; i += 1) {
      // 頂点の色は linear。判定は見た目の色（sRGB）で行う
      c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).convertLinearToSRGB();
      const out = recolor(c.r, c.g, c.b);
      if (!out) continue;
      c.setRGB(out[0], out[1], out[2]).convertSRGBToLinear();
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  });
}

/** 部品を1つ置く（素材は共通の FLAT）。 */
export function Prop({
  url,
  position,
  rotationY = 0,
  scale = 1,
  recolor,
}: {
  url: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number | [number, number, number];
  recolor?: Recolor;
}) {
  const gltf = useGLTF(`${BASE}models/${url}.glb`);
  const obj = useMemo(() => {
    const o = gltf.scene.clone(true);
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.isMesh) m.material = FLAT;
    });
    if (recolor) applyRecolor(o, recolor);
    return o;
  }, [gltf, recolor]);
  return <primitive object={obj} position={position} rotation={[0, rotationY, 0]} scale={scale} />;
}

export interface Place {
  p: [number, number, number];
  r?: number;
  s?: number;
}

/** 同じ部品をたくさん置く（タイル・木・電柱・看板など）。 */
export function Many({ url, at, recolor }: { url: string; at: Place[]; recolor?: Recolor }) {
  const gltf = useGLTF(`${BASE}models/${url}.glb`);
  const parts = useMemo(() => {
    const src = gltf.scene.clone(true);
    if (recolor) applyRecolor(src, recolor);
    src.updateMatrixWorld(true);
    const list: { geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }[] = [];
    src.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) list.push({ geo: m.geometry, matrix: m.matrixWorld.clone() });
    });
    return list;
  }, [gltf, recolor]);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const key = JSON.stringify(at);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    parts.forEach((part, i) => {
      const im = refs.current[i];
      if (!im) return;
      at.forEach((pl, j) => {
        e.set(0, pl.r ?? 0, 0);
        q.setFromEuler(e);
        const s = pl.s ?? 1;
        m.compose(new THREE.Vector3(...pl.p), q, new THREE.Vector3(s, s, s)).multiply(part.matrix);
        im.setMatrixAt(j, m);
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, key]);
  return (
    <>
      {parts.map((part, i) => (
        <instancedMesh
          key={i}
          ref={(r) => void (refs.current[i] = r)}
          args={[part.geo, FLAT, at.length]}
          frustumCulled={false}
        />
      ))}
    </>
  );
}

/** 空（上が青く、地平線が白っぽい大きな球）。 */
export function SkyDome({
  // パステルの空（どう森の色彩感。tomy さん 2026-11-23）
  top = "#8fd0f5",
  bottom = "#e4f6ff",
}: {
  top?: string;
  bottom?: string;
}) {
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(180, 32, 16);
    const pos = g.getAttribute("position");
    const cols = new Float32Array(pos.count * 3);
    const a = new THREE.Color(top).convertSRGBToLinear();
    const b = new THREE.Color(bottom).convertSRGBToLinear();
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      // 地平線の 近くは 白っぽい 空気の 色を 長く 残し、上へ ゆっくり 青く なる（春の 空）
      const y = Math.max(0, pos.getY(i) / 180);
      c.copy(b).lerp(a, Math.pow(y, 0.72));
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    return g;
  }, [top, bottom]);
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshBasicMaterial
        vertexColors
        side={THREE.BackSide}
        fog={false}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/** 雲の 1つの かたまり（まるい 玉を 5つ。下は 平たく、上は もこもこ）。[x, y, z, 半径, 下の かげの 色か] */
const CLOUD_PUFFS: [number, number, number, number, boolean][] = [
  [0, 0.1, 0, 1.0, false],
  [1.15, -0.1, 0.15, 0.78, false],
  [-1.2, -0.12, -0.1, 0.74, false],
  [0.55, 0.42, -0.2, 0.7, false],
  [-0.5, 0.36, 0.2, 0.62, false],
  [2.0, -0.26, 0, 0.5, true],
  [-2.0, -0.28, 0.1, 0.46, true],
];

/**
 * ゆっくり流れる雲（白くて まるい 玉の かたまり。少し 大きめ）。
 * color は 雲の 色、shade は 下の はしの うすい かげの 色（雨の 日は 明るい 青みの 灰色に する）。
 */
export function Clouds({
  count = 8,
  y = 45,
  color = "#ffffff",
  shade = "#eef7ff",
}: {
  count?: number;
  y?: number;
  color?: string;
  shade?: string;
}) {
  const group = useRef<THREE.Group>(null);
  const clouds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x: -90 + ((i * 173) % 180),
        z: -70 + ((i * 97) % 140),
        s: 8 + (i % 3) * 3.5,
      })),
    [count],
  );
  const ball = useMemo(() => new THREE.SphereGeometry(1, 12, 8), []);
  const mats = useMemo(
    () => [
      new THREE.MeshBasicMaterial({ color, fog: false }),
      new THREE.MeshBasicMaterial({ color: shade, fog: false }),
    ],
    [color, shade],
  );
  useEffect(
    () => () => {
      ball.dispose();
    },
    [ball],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    g.children.forEach((c) => {
      c.position.x += dt * 0.8;
      if (c.position.x > 100) c.position.x = -100;
    });
  });
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, y + (i % 4) * 3, c.z]} scale={[c.s, c.s * 0.72, c.s * 0.9]}>
          {CLOUD_PUFFS.map(([px, py, pz, r, low], j) => (
            <mesh
              key={j}
              geometry={ball}
              material={mats[low ? 1 : 0]}
              position={[px, py, pz]}
              scale={r}
              raycast={() => null}
            />
          ))}
        </group>
      ))}
    </group>
  );
}

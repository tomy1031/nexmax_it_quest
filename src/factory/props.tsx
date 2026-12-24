import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FLAT } from "@/factory/kit";
import { surfaceTexture } from "@/factory/surface-textures";
import type { SceneSeason } from "@/lib/season";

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
    return v > 0.4 ? [1.0, 0.84, 0.9] : [0.98, 0.74, 0.84];
  }
  return null;
};

/** 春の桜並木: 濃いピンクをやさしいパステル桜色に（tomy さん好みの明るい春色）。 */
export const PASTEL_SAKURA: Recolor = (r, g, b) => {
  if (r > g * 1.08 && r > 0.35 && b > 0.25) {
    const v = (r + g + b) / 3;
    return v > 0.58 ? [1.0, 0.82, 0.9] : [0.97, 0.69, 0.82];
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

/** 葉桜（4月の下旬）: 花の多くを若葉に替え、少しだけ花の色を残す。 */
export const LEAF_CHERRY: Recolor = (r, g, b) => {
  if (r > g * 1.15 && r > b * 0.95 && r > 0.35) {
    const v = (r + g + b) / 3;
    return v > 0.62 ? [0.98, 0.78, 0.86] : v > 0.5 ? [0.68, 0.84, 0.44] : [0.5, 0.72, 0.34];
  }
  return null;
};

/** 新緑（5月）: 桜の花（ピンク）を、明るい若葉に。 */
export const FRESH_CHERRY: Recolor = (r, g, b) => {
  if (r > g * 1.15 && r > b * 0.95 && r > 0.35) {
    const v = (r + g + b) / 3;
    return v > 0.6 ? [0.7, 0.88, 0.42] : [0.48, 0.74, 0.3];
  }
  return null;
};

/** 並木の部品と色。桜の季節は桜の木、ほかはイチョウ（場所と大きさは、呼ぶ側で部品に合わせる）。 */
export function avenueTree(season: SceneSeason): { url: string; recolor?: Recolor } {
  if (season === "winter") return { url: "street/bare-tree" };
  if (season === "spring" || season === "hazakura")
    return { url: "street/cherry", recolor: cherryRecolor(season) };
  return {
    url: "street/ginkgo",
    recolor: season === "fresh" ? SPRING_GINKGO : season === "autumn" ? AUTUMN_GINKGO : undefined,
  };
}

/**
 * 公園やマンションの前の桜の木（部品と色）。季節で葉の色だけを変え、木の大きさは変えない
 * （イチョウの部品は葉が低く大きいので、道の上で前をふさぐ）。
 */
export function seasonTree(season: SceneSeason): { url: string; recolor?: Recolor } {
  return season === "winter"
    ? { url: "street/bare-tree" }
    : { url: "street/cherry", recolor: cherryRecolor(season) };
}

/** 桜の木の色（冬は葉が無いので、別の木 street/bare-tree を使う）。 */
export function cherryRecolor(season: SceneSeason): Recolor {
  switch (season) {
    case "hazakura":
      return LEAF_CHERRY;
    case "fresh":
      return FRESH_CHERRY;
    case "summer":
      return SUMMER_CHERRY;
    case "autumn":
      return AUTUMN_MAPLE;
    default:
      return PASTEL_SAKURA;
  }
}

/**
 * 建物の かべを パステルの色に（どう森の色彩感。tomy さん 2026-11-23）。
 * 色の うすい（灰色・白っぽい）明るめの面だけを、明るさを残したまま その色に寄せる。窓・屋根・看板の こい色は そのまま。
 */
const pastelWalls = new Map<string, Recolor>();
export const WALL_PASTELS = ["#ffdfc2", "#ccf3da", "#ffd6e6", "#cceaff", "#e8d8ff", "#fff3b8"];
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
  const gltf = useGLTF(`${BASE}models/${url}.glb`, `${BASE}draco/`);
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
  const gltf = useGLTF(`${BASE}models/${url}.glb`, `${BASE}draco/`);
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
  // 最初の 1こまから 正しい 所に 出す（useEffect だと、一瞬 まん中に 重なって 出る）
  useLayoutEffect(() => {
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

/**
 * 空（上が青く、地平線が白っぽい大きな球）。
 * 晴れの 空には、入道雲の 絵の 帯と、太陽の 方の あたたかい にじみを 足す（tex/sky-clouds.webp・25KB。画質「軽い」でも 出す）。
 * くもり・夜・夕方の 空は top と bottom を 渡す。雲を 出したい ときは clouds（こさ 0〜1）を 渡す。
 */
export function SkyDome({
  // 明るく澄んだ パステルの空（nanobanana 3 色彩ガイド準拠）
  top = "#52b7f7",
  bottom = "#eefaff",
  clouds = top === "#52b7f7" ? 0.92 : 0,
  cloudColor = "#ffffff",
  sun = top === "#52b7f7" ? "#fff3cf" : bottom,
}: {
  top?: string;
  bottom?: string;
  clouds?: number;
  cloudColor?: string;
  /** 太陽の 方の 空の 色。 */
  sun?: string;
}) {
  const cloudMap = useMemo(
    () => (clouds > 0 ? surfaceTexture("sky-clouds.webp", { color: true, clampY: true }) : null),
    [clouds],
  );
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(180, 48, 24);
    const pos = g.getAttribute("position");
    const cols = new Float32Array(pos.count * 3);
    const a = new THREE.Color(top).convertSRGBToLinear();
    const b = new THREE.Color(bottom).convertSRGBToLinear();
    const w = new THREE.Color(sun).convertSRGBToLinear();
    const c = new THREE.Color();
    // 太陽の 方（場面の 光は ほとんど 右前から 来る）
    const dir = new THREE.Vector3(8, 5, 6).normalize();
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i).normalize();
      c.copy(b).lerp(a, Math.pow(Math.max(0, v.y), 0.55));
      const glow = Math.pow(Math.max(0, v.dot(dir)), 5) * 0.55;
      c.lerp(w, glow);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    return g;
  }, [top, bottom, sun]);
  // 雲の 帯（地平線の すぐ 上。絵を 4回 くり返す）
  const band = useMemo(() => {
    const g = new THREE.CylinderGeometry(172, 172, 112, 40, 1, true).translate(0, 44, 0);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i += 1) uv.setX(i, uv.getX(i) * 4);
    return g;
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      band.dispose();
    },
    [geo, band],
  );
  return (
    <>
      {/* 空は さいごに、ほかの 物に かくれて いない 所だけ ぬる（部屋の 中では ほとんど ぬらない） */}
      <mesh geometry={geo} raycast={() => null} renderOrder={90}>
        <meshBasicMaterial
          vertexColors
          side={THREE.BackSide}
          fog={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {cloudMap && (
        <mesh geometry={band} raycast={() => null} renderOrder={-19}>
          <meshBasicMaterial
            map={cloudMap}
            color={cloudColor}
            transparent
            opacity={clouds}
            side={THREE.BackSide}
            fog={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}
    </>
  );
}

/** ゆっくり流れる雲（白い平たい箱のかたまり）。 */
export function Clouds({ count = 8, y = 45 }: { count?: number; y?: number }) {
  const group = useRef<THREE.Group>(null);
  const clouds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x: -90 + ((i * 173) % 180),
        z: -70 + ((i * 97) % 140),
        s: 6 + (i % 3) * 3,
      })),
    [count],
  );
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
        <group key={i} position={[c.x, y + (i % 4) * 3, c.z]} scale={c.s}>
          <mesh position={[0, 0, 0]} raycast={() => null}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial color="#ffffff" fog={false} />
          </mesh>
          <mesh position={[1.1, -0.2, 0.2]} raycast={() => null}>
            <sphereGeometry args={[0.8, 8, 6]} />
            <meshBasicMaterial color="#ffffff" fog={false} />
          </mesh>
          <mesh position={[-1.1, -0.25, -0.1]} raycast={() => null}>
            <sphereGeometry args={[0.75, 8, 6]} />
            <meshBasicMaterial color="#f4f8ff" fog={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

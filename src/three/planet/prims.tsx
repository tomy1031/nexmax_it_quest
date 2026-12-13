import * as THREE from "three";

/**
 * 地球儀の 名所を 組む 小さな 形（箱・筒・円すい・球）。Merged の 中で 使うと 1つの 形に まとまる。
 * kind: lit＝光を 受ける（ふつう）／basic＝光を 受けない 色／glow＝夜に 光る 色（トーンマップ しない）。
 */

type V3 = [number, number, number];
type Kind = "lit" | "basic" | "glow";

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_BALL = new THREE.SphereGeometry(0.5, 10, 8);

function Mat({ c, kind = "lit" }: { c: string; kind?: Kind }) {
  if (kind === "lit") return <meshStandardMaterial color={c} roughness={0.82} />;
  return <meshBasicMaterial color={c} toneMapped={kind === "basic"} />;
}

/** 箱（p: 中心、s: 大きさ）。 */
export function Bx({ p, s, c, r, kind }: { p: V3; s: V3; c: string; r?: V3; kind?: Kind }) {
  return (
    <mesh geometry={UNIT_BOX} position={p} scale={s} rotation={r}>
      <Mat c={c} kind={kind} />
    </mesh>
  );
}

/** 筒（rt: 上の 半径、rb: 下の 半径、h: 高さ。p は 中心）。 */
export function Cy({
  p,
  rt,
  rb,
  h,
  c,
  seg = 8,
  r,
  kind,
}: {
  p: V3;
  rt: number;
  rb?: number;
  h: number;
  c: string;
  seg?: number;
  r?: V3;
  kind?: Kind;
}) {
  return (
    <mesh position={p} rotation={r}>
      <cylinderGeometry args={[rt, rb ?? rt, h, seg]} />
      <Mat c={c} kind={kind} />
    </mesh>
  );
}

/** 円すい（四角の 屋根は seg=4・r=[0,π/4,0]）。 */
export function Cn({
  p,
  rad,
  h,
  c,
  seg = 4,
  r,
  kind,
}: {
  p: V3;
  rad: number;
  h: number;
  c: string;
  seg?: number;
  r?: V3;
  kind?: Kind;
}) {
  return (
    <mesh position={p} rotation={r ?? (seg === 4 ? [0, Math.PI / 4, 0] : undefined)}>
      <coneGeometry args={[rad, h, seg]} />
      <Mat c={c} kind={kind} />
    </mesh>
  );
}

/** 球（d: 直径。s で つぶせる）。 */
export function Bl({ p, d, c, s, kind }: { p: V3; d: number; c: string; s?: V3; kind?: Kind }) {
  return (
    <mesh geometry={UNIT_BALL} position={p} scale={s ? [s[0] * d, s[1] * d, s[2] * d] : [d, d, d]}>
      <Mat c={c} kind={kind} />
    </mesh>
  );
}

/** 2点を 結ぶ 細い 筒（足・柱・竹）。 */
export function Rod({ a, b, rad, c, kind }: { a: V3; b: V3; rad: number; c: string; kind?: Kind }) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const mid = va.clone().add(vb).multiplyScalar(0.5);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return (
    <mesh position={mid} quaternion={q}>
      <cylinderGeometry args={[rad, rad, len, 6]} />
      <Mat c={c} kind={kind} />
    </mesh>
  );
}

/** 季節の 木（幹＋丸い 葉）。 */
export function Tree({ p, color, scale = 1 }: { p: V3; color: string; scale?: number }) {
  return (
    <group position={p} scale={scale}>
      <Cy p={[0, 0.09, 0]} rt={0.025} rb={0.036} h={0.18} c="#9c7154" />
      <Bl p={[0, 0.22, 0]} d={0.22} c={color} />
    </group>
  );
}

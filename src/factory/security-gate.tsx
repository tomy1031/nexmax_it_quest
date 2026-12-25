import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { block, box, FLAT, merge } from "@/factory/kit";

/**
 * オフィスの ビルの ロビーの セキュリティゲート（グラフィック工場。docs/design/13_はじめての日.md §4 V4・V5）。
 * 進む 道と 形が 一体の 物なので、日本の 3D 素材に 置きかえず ここで 作る（docs/design/12_日本の3D素材.md）。
 *
 * - 台（キャビネット）が count + 1 台 ならび、その 間が 通る 道（レーン）。道は z に そって のびる（+z から 入って -z へ 出る）。
 * - 道の 入口がわの 台の 上に、カードを 読む 所。ふだんは 青く 光る（V4）。
 * - 道の まん中に、左右の 台から ガラスの 戸（フラップ）が 出て いる。open で 台の 中へ 入って 道が あく。
 * - red の 道は、読む 所と 戸が 赤く 光って 戸が 閉じる（2人で 通ろうと した とき。V5）。ブザーは 鳴らさない（音は 使う 側が 決める）。
 *
 * 大きさは 本物に 近い（台の 高さ 約1m・長さ 1.4m・道の はば 約0.7m）。色は パステル（本物の 会社の 色を まねない）。
 */

export type GateLane = "ready" | "open" | "red";

/** 台と 台の 間（中心から 中心）。 */
export const GATE_PITCH = 0.95;
/** 台の 長さ（z）と 高さ。 */
export const GATE_LEN = 1.4;
export const GATE_H = 1.0;
const CAB_W = 0.24;
/** カードを 読む 所の 位置（台の 上。道の 入口がわ。台の 中心からの z）。 */
export const READER_Z = 0.42;

/** i 番目の 道の まん中の x（ゲートの 中心から。count 本の 道）。 */
export function laneX(i: number, count: number): number {
  return (i - (count - 1) / 2) * GATE_PITCH;
}

const BLUE = new THREE.Color("#3fb4ff");
const RED = new THREE.Color("#ff5a6e");
const GLASS = new THREE.Color("#cfeefa");
const GLASS_RED = new THREE.Color("#ffb3bd");

export function SecurityGateRow({
  position,
  lanes,
  rotationY = 0,
}: {
  position: [number, number, number];
  /** 道ごとの 様子（左から）。数が 道の 数。 */
  lanes: readonly GateLane[];
  rotationY?: number;
}) {
  const count = lanes.length;
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= count; i += 1) {
      const x = (i - count / 2) * GATE_PITCH;
      // 白い 台と、ミントの 帯、上の 木の 色の 板
      parts.push(
        block(CAB_W, GATE_H, GATE_LEN, "#fbf7ef", { pos: [x, 0, 0], round: 0.05, surf: "metal" }),
      );
      parts.push(box(CAB_W + 0.01, 0.06, GATE_LEN + 0.01, "#8fd8c8", { pos: [x, 0.62, 0] }));
      parts.push(
        box(CAB_W + 0.02, 0.04, GATE_LEN + 0.02, "#d9b98d", {
          pos: [x, GATE_H + 0.02, 0],
          round: 0.018,
        }),
      );
      // 出口がわの 小さい 矢印の 窓（暗い 板）
      parts.push(box(0.16, 0.05, 0.12, "#34476a", { pos: [x, GATE_H + 0.05, -0.5] }));
    }
    return merge(parts);
  }, [count]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} />
      {lanes.map((lane, i) => (
        <Lane key={i} x={laneX(i, count)} state={lane} />
      ))}
    </group>
  );
}

const flapGeo = new THREE.BoxGeometry(0.3, 0.42, 0.025);
const readerGeo = new THREE.BoxGeometry(0.17, 0.025, 0.2);

/** 1本の 道（左右の 戸と、カードを 読む 所）。 */
function Lane({ x, state }: { x: number; state: GateLane }) {
  const flapMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: GLASS,
        transparent: true,
        opacity: 0.7,
        roughness: 0.15,
        emissive: new THREE.Color("#000000"),
      }),
    [],
  );
  const readerMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: BLUE, toneMapped: false }),
    [],
  );
  useEffect(
    () => () => {
      flapMat.dispose();
      readerMat.dispose();
    },
    [flapMat, readerMat],
  );
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const k = useRef(state === "open" ? 1 : 0);
  const t = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    t.current += dt;
    const want = state === "open" ? 1 : 0;
    k.current += Math.sign(want - k.current) * Math.min(dt * 3.5, Math.abs(want - k.current));
    // 戸は 台の 中へ すべって 入る（あいた ときは 台の 中に かくれる）
    // 閉じた 戸の まん中（台の 内がわの 面から 戸の はばの 半分 内がわ）
    const closed = GATE_PITCH / 2 - CAB_W / 2 - 0.15;
    const slide = k.current * 0.3;
    if (left.current) left.current.position.x = x - closed - slide;
    if (right.current) right.current.position.x = x + closed + slide;
    // 色: 赤は 少し 点めつ。あいて いる 道は 読む 所が 明るい 青
    const red = state === "red";
    readerMat.color.copy(red ? RED : BLUE);
    if (red) readerMat.color.multiplyScalar(0.75 + 0.25 * Math.sin(t.current * 10));
    flapMat.color.copy(red ? GLASS_RED : GLASS);
    flapMat.emissive.set(red ? "#7a1020" : "#000000");
  });

  return (
    <group>
      <mesh ref={left} geometry={flapGeo} material={flapMat} position={[x - 0.2, 0.72, 0]} />
      <mesh ref={right} geometry={flapGeo} material={flapMat} position={[x + 0.2, 0.72, 0]} />
      {/* カードを 読む 所（道の 右がわの 台の 上。入口がわ） */}
      <mesh
        geometry={readerGeo}
        material={readerMat}
        position={[x + GATE_PITCH / 2, GATE_H + 0.055, READER_Z]}
      />
    </group>
  );
}

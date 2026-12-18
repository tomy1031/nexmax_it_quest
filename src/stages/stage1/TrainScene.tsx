import { CarFinish } from "@/stages/travel-art/rail";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import placesJson from "@content/places.json";
import type { PlacesFile } from "@/content/schema";
import { onFx } from "@/stages/events";
import { box, FLAT, merge } from "@/factory/kit";
import { LINE } from "@/factory/signs";
import { DoorScreen, TrainInterior } from "@/factory/station-parts";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { Crowd, type NpcSpec } from "@/three/Crowd";
import { Lights, Ready, useSceneLayout } from "@/three/helpers";

const PLACES = placesJson as PlacesFile;
/** 夜の 電車で 座って 寝て いる 人（日本の なぜ？「電車で 寝る」）。 */
const SLEEPER: [number, number, number] = [-1.05, 0, -2.8];

/**
 * 電車の中。カメラは自分の目の高さ（立っている）。混んでいるときは、まわりに人が立つ。
 * fx: ride（ドアの上の画面が、つぎの駅へ進む）・stare（みんながこちらを見る）・stare-end。
 */
export function TrainScene({
  line,
  crowded,
  night = false,
}: {
  line: "midosuji" | "chuo";
  crowded: boolean;
  /** 夜の 帰りの 電車（駅は 反対の 向き。人が 少なく、寝て いる 人が いる）。 */
  night?: boolean;
}) {
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const lineId = line === "midosuji" ? "M" : "C";
  const stops = PLACES.trainNext[night ? `${line}-home` : line] ?? [];
  const [stop, setStop] = useState(0);
  const [stare, setStare] = useState(false);
  const [doorOpen, setDoorOpen] = useState(false);

  useSceneLayout({
    anchors: { inside: { pos: [0, 0, 3.2], yaw: Math.PI } },
    walk: [{ minX: -0.6, maxX: 0.6, minZ: 2.8, maxZ: 3.6 }],
    shots: {},
    triggers: [],
    camera: { mode: "fixed", shot: { pos: [0.15, 1.32, 3.4], look: [0, 1.05, -6], fov: 62 } },
    showPlayer: false,
  });

  useEffect(
    () =>
      onFx((id) => {
        if (id === "stare") setStare(true);
        if (id === "stare-end") setStare(false);
        if (id === "ride") {
          let i = 0;
          const tick = () => {
            i += 1;
            if (i < stops.length) {
              setStop(i);
              window.setTimeout(tick, 1100);
            } else {
              window.setTimeout(() => setDoorOpen(true), 400);
            }
          };
          window.setTimeout(tick, 900);
          if (stops.length <= 1) window.setTimeout(() => setDoorOpen(true), 1800);
        }
      }),
    [stops.length],
  );

  const people = useMemo<NpcSpec[]>(() => {
    if (night) {
      // 夜: 座って 寝て いる 人（なぜ？の 印）と、立って いる 人が 少し
      return [
        { pos: SLEEPER, yaw: Math.PI / 2, motion: "sit-sleep", holding: null },
        { pos: [1.05, 0, -6.2], yaw: -Math.PI / 2, motion: "sitting", holding: "phone" },
        { pos: [-0.3, 0, -4.6], yaw: 0.4, holding: "briefcase" },
      ];
    }
    if (!crowded) {
      return [
        { pos: [-1.05, 0, -2.8], yaw: Math.PI / 2, motion: "sitting" },
        { pos: [1.05, 0, -6.2], yaw: -Math.PI / 2, motion: "sitting" },
        { pos: [0.3, 0, -4], yaw: 0.3 },
      ];
    }
    const list: NpcSpec[] = [];
    const spots: [number, number, number][] = [
      [-0.45, 0, 1.9],
      [0.5, 0, 1.6],
      [-0.1, 0, 0.6],
      [0.55, 0, 0.2],
      [-0.6, 0, -0.4],
      [0.1, 0, -1.2],
      [0.6, 0, -2.1],
      [-0.5, 0, -2.6],
      [0.0, 0, -3.6],
      [0.55, 0, -4.4],
      [-0.55, 0, -5.2],
      [0.2, 0, -6.2],
      [0.9, 0, 2.6],
      [-0.9, 0, 2.4],
    ];
    spots.forEach((p, i) =>
      list.push({ pos: p, yaw: (i % 2 ? 1 : -1) * 0.4 + (i % 3 === 0 ? Math.PI : 0) }),
    );
    return list;
  }, [crowded, night]);

  return (
    <>
      <Lights preset={night ? "night" : "train"} />
      {/* トンネルの中。まっ黒にせず、こい青みの灰色（パステルの色合いに合わせる） */}
      <color attach="background" args={["#4a5263"]} />
      <Sway still={reduce}>
        <CarFinish red={lineId === "M"} night={night} />
        <CarDetails night={night} />
        <TrainInterior lineId={lineId} next={stops[stop] ?? ""} />
        <DoorScreen
          position={[1.0, 2.12, 4.2]}
          rotationY={Math.PI}
          next={stops[stop] ?? ""}
          lineId={lineId}
        />
        <Crowd people={people} stare={stare} />
        {!reduce && <TunnelLights />}
        <Interactable id="door" marker={[1.2, 2.0, 1.2]}>
          <Door open={doorOpen} color={LINE[lineId]?.color ?? "#456078"} />
        </Interactable>
      </Sway>
      {night && (
        <WhySpot
          why="inemuri"
          position={[SLEEPER[0] + 0.1, 0.9, SLEEPER[2]]}
          size={[0.6, 0.9, 0.6]}
          markerUp={0.15}
        />
      )}
      {/* 日本の なぜ？（左の かべの 優先席の 札。TrainInterior の 札と 同じ 所） */}
      <WhySpot
        why="yusenseki"
        position={[-1.26, 1.95, -6.4]}
        size={[0.08, 0.2, 0.55]}
        markerUp={0.1}
      />
      <Ready />
    </>
  );
}

/** つり革の支柱・窓枠・天井灯は一つにまとめ、乗客とドアの操作領域を避ける。 */
function CarDetails({ night }: { night: boolean }) {
  const geo = useMemo(
    () =>
      merge([
        ...[-1, 1].flatMap((side) => [
          ...[-6, -2, 2, 6].flatMap((z) => [
            box(0.064, 0.25, 0.052, "#808d9b", { pos: [side * 0.75, 2.178, z] }),
            box(0.11, 0.04, 0.18, "#66778e", { pos: [side * 0.75, 2.284, z] }),
            box(0.19, 0.045, 3.48, night ? "#ffe5b6" : "#fffbdb", { pos: [side * 0.49, 2.282, z] }),
            ...[-1, 1].map((end) =>
              box(0.054, 0.048, 2.29, "#738094", {
                pos: [side * 1.275, 1.45 + end * 0.394, z + 0.6],
              }),
            ),
            box(0.062, 0.078, 2.56, "#4d5867", { pos: [side * 0.798, 0.053, z + 0.6] }),
          ]),
          ...Array.from({ length: 26 }, (_, i) =>
            box(0.043, 0.034, 0.037, "#6d7989", { pos: [side * 0.75, 2.036, -7.4 + 0.6 * i] }),
          ),
        ]),
        box(0.088, 0.008, 1.28, "#efbd50", { pos: [1.11, 0.006, 0.6] }),
      ]),
    [night],
  );
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** 電車のゆれ。 */
function Sway({ children, still }: { children: React.ReactNode; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => {
    const g = ref.current;
    if (!g) return;
    if (still) {
      g.rotation.z = 0;
      g.position.x = 0;
      return;
    }
    const tt = s.clock.elapsedTime;
    g.rotation.z = Math.sin(tt * 1.3) * 0.006;
    g.position.x = Math.sin(tt * 0.9) * 0.01;
  });
  return <group ref={ref}>{children}</group>;
}

/** 窓の外を流れるトンネルのあかり。 */
function TunnelLights() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = 24;
  const geo = useMemo(() => new THREE.BoxGeometry(0.05, 0.25, 0.8), []);
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#ffd9a0", toneMapped: false }),
    [],
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((s) => {
    const m = ref.current;
    if (!m) return;
    const tt = s.clock.elapsedTime;
    for (let i = 0; i < count; i += 1) {
      const side = i % 2 ? 1 : -1;
      const z = ((i * 3 + tt * 22) % 40) - 20;
      dummy.position.set(side * 2.2, 1.6, -z);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, count]} raycast={() => null} />;
}

/** 降りるドア（右がわ）。開くと、外が明るく見える。 */
function Door({ open, color }: { open: boolean; color: string }) {
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const geo = useMemo(
    () =>
      merge([
        box(0.05, 1.95, 0.628, "#c7cfda"),
        box(0.06, 0.88, 0.478, "#576577", { pos: [0, 0.35, 0] }),
        box(0.07, 0.808, 0.414, "#293949", { pos: [0, 0.35, 0] }),
        box(0.071, 0.06, 0.4, "#486079", { pos: [0, 0.665, 0] }),
        ...[-1, 1].map((side) => box(0.067, 1.95, 0.022, "#37434d", { pos: [0, 0, side * 0.307] })),
        box(0.068, 0.044, 0.58, color, { pos: [0, -0.22, 0] }),
        box(0.068, 0.082, 0.58, "#e4ab44", { pos: [0, -0.93, 0] }),
      ]),
    [color],
  );
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 3);
    if (left.current)
      left.current.position.z += ((open ? 0.55 : 0.88) - left.current.position.z) * k;
    if (right.current)
      right.current.position.z += ((open ? 2.05 : 1.52) - right.current.position.z) * k;
  });
  return (
    // 座席のすき間（z=-0.1〜1.3）に合わせる。従来の判定と合図は残す。
    <group position={[1.234, 0.98, -0.6]}>
      <mesh position={[0.006, 0, 1.8]}>
        <boxGeometry args={[0.06, 1.95, 1.26]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={left} geometry={geo} material={FLAT} position={[0, 0, 0.88]} />
      <mesh ref={right} geometry={geo} material={FLAT} position={[0, 0, 1.52]} />
      <mesh position={[0.056, 0, 1.2]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.2, 1.95]} />
        <meshBasicMaterial
          color={open ? "#e8eef5" : "#1a222c"}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import placesJson from "@content/places.json";
import type { PlacesFile } from "@/content/schema";
import { onFx } from "@/stages/events";
import { useSettings } from "@/lib/store";
import { LINE } from "@/factory/signs";
import { DoorScreen } from "@/factory/station-parts";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { Crowd, type NpcSpec } from "@/three/Crowd";
import { Lights, Ready, useSceneLayout } from "@/three/helpers";
import { TrainCabin, TrainDoor } from "@/stages/stage1/train-cabin";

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
  const low = useSettings((s) => s.quality) === "low";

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
      [-0.95, 0, 0.25],
      [-0.95, 0, -3.75],
    ];
    spots.forEach((p, i) =>
      list.push({ pos: p, yaw: (i % 2 ? 1 : -1) * 0.4 + (i % 3 === 0 ? Math.PI : 0) }),
    );
    return list;
  }, [crowded, night]);

  return (
    <>
      {night ? <NightLights /> : <Lights preset="train" />}
      {/* トンネルの中。まっ黒にせず、こい青みの灰色（パステルの色合いに合わせる） */}
      <color attach="background" args={["#4a5263"]} />
      <Sway still={reduce}>
        <TrainCabin
          lineId={lineId}
          next={stops[stop] ?? ""}
          night={night}
          moving={!doorOpen}
          still={reduce}
          low={low}
        />
        <DoorScreen
          position={[1.0, 2.12, 4.2]}
          rotationY={Math.PI}
          next={stops[stop] ?? ""}
          lineId={lineId}
        />
        <Crowd people={people} stare={stare} />
        <Interactable id="door" marker={[1.2, 2.0, 1.2]}>
          <TrainDoor open={doorOpen} color={LINE[lineId]?.color ?? "#456078"} />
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
      {/* 日本の なぜ？（左の かべの 優先席の 札。TrainCabin の 札と 同じ 所） */}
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

/** 夜の 車内の あかり。外は 夜でも、車内は あたたかく 明るい（駅の 夜の 光より 明るくする）。 */
function NightLights() {
  return (
    <>
      <hemisphereLight args={["#fff4e0", "#e6d6cc", 2.1]} />
      <directionalLight position={[0, 6, 2]} intensity={1.2} color="#ffeccb" />
      <ambientLight intensity={0.58} color="#fbeee4" />
    </>
  );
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

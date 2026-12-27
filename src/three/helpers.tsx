import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useSettings } from "@/lib/store";
import { questEvents } from "@/stages/events";
import { hintTargetOf, usePlay } from "@/stages/play-store";
import { isDrag } from "@/three/Interactable";
import { emptyLayout, useLayout, type Layout } from "@/three/layout";
import { player, walkTo } from "@/three/player";
import { NexmaxModel, type NexmaxFace, type NexmaxMotion } from "@/three/Nexmax";

/**
 * 場面の地図を書く。useLayoutEffect は、子の部品の useEffect（クリックできる物が自分の位置を足す）より先に動くので、
 * ここで地図を丸ごと書きかえても、子が足した位置は消えない。
 */
export function useSceneLayout(layout: Partial<Layout>): void {
  const done = useRef(false);
  useLayoutEffect(() => {
    // 部品を 後から 読みこむと、場面が 一度 かくれて、出る ときに ここが もう一度 動く。
    // 書き直すと、すわって いる 自分が はじめに 立つ所へ もどるので、1回だけに する
    if (done.current) return;
    done.current = true;
    useLayout.setState({ ...emptyLayout, ...layout, targets: { ...(layout.targets ?? {}) } }, true);
    // 場面ごとに1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** 場面の 3D がそろったら「scene:ready」を出す（Suspense の中に置く）。 */
export function Ready() {
  useEffect(() => {
    const id = window.setTimeout(() => questEvents.emit("scene:ready"), 60);
    return () => window.clearTimeout(id);
  }, []);
  return null;
}

/** 床。クリックした所へ歩く。 */
export function WalkSurface({
  size = [60, 60],
  y = 0,
  center = [0, 0],
}: {
  size?: [number, number];
  y?: number;
  center?: [number, number];
}) {
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (isDrag(e)) return;
    e.stopPropagation();
    walkTo(e.point.x, e.point.z);
    usePlay.setState({});
    clickRing.set(e.point.x, e.point.z);
  };
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[center[0], y + 0.002, center[1]]}
      onClick={onClick}
    >
      <planeGeometry args={size} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

/** クリックした所に出る輪（タイトル画像の、ネクマックスの足元の輪と同じ形）。 */
const clickRing = {
  x: 0,
  z: 0,
  t: -10,
  set(x: number, z: number) {
    this.x = x;
    this.z = z;
    this.t = performance.now() / 1000;
  },
};

export function ClickRing() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const age = performance.now() / 1000 - clickRing.t;
    m.visible = age < 0.6;
    m.position.set(clickRing.x, 0.03, clickRing.z);
    const s = 0.3 + age * 0.9;
    m.scale.set(s, s, s);
    (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - age * 1.5);
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <ringGeometry args={[0.8, 1, 40]} />
      <meshBasicMaterial color="#7ff6ff" transparent toneMapped={false} />
    </mesh>
  );
}

/** いま する ことの目印（矢印と床の輪）。改札・ホームを選ぶ場面では台本が arrow:false にして出さない。 */
export function ObjectiveMarker() {
  const objective = usePlay((s) => s.objective);
  const targets = useLayout((s) => s.targets);
  const anchors = useLayout((s) => s.anchors);
  const arrow = useRef<THREE.Group>(null);
  const target =
    objective?.arrow && objective.target
      ? (targets[objective.target] ?? anchors[objective.target]?.pos)
      : undefined;

  useFrame((s) => {
    const a = arrow.current;
    if (!a || !target) return;
    a.position.set(
      target[0],
      target[1] + 0.45 + Math.sin(s.clock.elapsedTime * 3) * 0.08,
      target[2],
    );
    a.rotation.y = s.clock.elapsedTime * 1.5;
  });

  if (!target) return null;
  const onGround = target[1] < 0.2;
  return (
    <>
      <group ref={arrow}>
        <mesh rotation={[Math.PI, 0, 0]} raycast={() => null}>
          <coneGeometry args={[0.16, 0.34, 4]} />
          <meshBasicMaterial color="#ffd84d" toneMapped={false} />
        </mesh>
      </group>
      {onGround && <GroundBeacon x={target[0]} z={target[2]} />}
    </>
  );
}

/**
 * ヒントの 2段目の「見る 所」（docs/design/12_1日目の流れ.md §3-2）。目当ての 矢印と 同じ 動きで、こはく色。
 * 目当てと 同じ 所なら 出さない（矢印が もう 出て いる）。VR の レーザーでも 同じ 物を 見る。
 */
export function HintMarker() {
  const hint = usePlay(hintTargetOf);
  const objective = usePlay((s) => s.objective);
  const targets = useLayout((s) => s.targets);
  const anchors = useLayout((s) => s.anchors);
  const shots = useLayout((s) => s.shots);
  const arrow = useRef<THREE.Group>(null);
  const same = objective?.arrow && objective.target === hint;
  // クリックできる 物 → 地点 → アップの カメラが 見る 所（看板・電光掲示板 など、押さない 物を 指す とき）
  const target =
    hint && !same ? (targets[hint] ?? anchors[hint]?.pos ?? shots[hint]?.look) : undefined;

  useFrame((s) => {
    const a = arrow.current;
    if (!a || !target) return;
    a.position.set(target[0], target[1] + 0.5 + Math.sin(s.clock.elapsedTime * 4) * 0.1, target[2]);
    a.rotation.y = -s.clock.elapsedTime * 1.5;
  });

  if (!target) return null;
  return (
    <group ref={arrow}>
      <mesh rotation={[Math.PI, 0, 0]} raycast={() => null}>
        <coneGeometry args={[0.16, 0.34, 4]} />
        <meshBasicMaterial color="#ffb02e" toneMapped={false} />
      </mesh>
    </group>
  );
}

function GroundBeacon({ x, z }: { x: number; z: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    const m = ref.current;
    if (!m) return;
    const k = 1 + Math.sin(s.clock.elapsedTime * 3) * 0.12;
    m.scale.set(k, k, k);
  });
  return (
    <mesh
      ref={ref}
      position={[x, 0.03, z]}
      rotation={[-Math.PI / 2, 0, 0]}
      onClick={(e) => {
        if (isDrag(e)) return;
        e.stopPropagation();
        walkTo(x, z);
      }}
    >
      <ringGeometry args={[0.45, 0.62, 40]} />
      <meshBasicMaterial color="#38e1ff" transparent opacity={0.85} toneMapped={false} />
    </mesh>
  );
}

/**
 * ネクマックス（いつも自分の近くに浮かぶ）。3D のモデルは tomy1031/lab の nexmax.glb（src/three/Nexmax.tsx）。
 * 台本の pose で動きと表情を変える（hello＝手をふる・cheer＝ジャンプ・ほかは待機）。いつもカメラの方を向く。
 */
const POSE_MOTION: Record<string, { motion: NexmaxMotion; face: NexmaxFace }> = {
  hello: { motion: "wave", face: "happy" },
  cheer: { motion: "jump", face: "happy" },
  guide: { motion: "idle", face: "happy" },
  book: { motion: "idle", face: "determined" },
  listen: { motion: "idle", face: "determined" },
  build: { motion: "idle", face: "determined" },
};
const COMPANION_SCALE = 0.42;

export function Companion() {
  const lightMode = useSettings((s) => s.quality === "low");
  const line = usePlay((s) => s.line);
  // アップ（券売機・時計・信号など）の間は出さない。前に出て、見たい物をかくしてしまうため（tomy さん 2026-11-22）
  const focus = usePlay((s) => s.focus);
  const pose = line?.who === "nexmax" ? (line.pose ?? "guide") : null;
  const ref = useRef<THREE.Group>(null);
  const pos = useRef(new THREE.Vector3());
  const showPlayer = useLayout((s) => s.showPlayer);
  const sideSign = useLayout((s) => s.companionSide ?? 1);
  const at = useLayout((s) => s.companionAt);
  const walking = useRef(false);
  const [moving, setMoving] = useState(false);

  useFrame((s, dt) => {
    const g = ref.current;
    if (!g) return;
    const side = (
      at ? new THREE.Vector3(...at) : new THREE.Vector3(0.7 * sideSign, 0.72, 0.2)
    ).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
    const want = player.pos.clone().add(side);
    if (!showPlayer) {
      const cam = s.camera;
      const fwd = new THREE.Vector3();
      cam.getWorldDirection(fwd);
      want
        .copy(cam.position)
        .add(fwd.multiplyScalar(2.2))
        .add(new THREE.Vector3(0.9, -0.6, 0).applyQuaternion(cam.quaternion));
    }
    pos.current.lerp(want, Math.min(1, dt * 3));
    g.position.copy(pos.current);
    g.position.y += Math.sin(s.clock.elapsedTime * 2) * 0.04;
    // カメラの方を向く
    const to = s.camera.position.clone().sub(g.position);
    const yaw = Math.atan2(to.x, to.z);
    let diff = yaw - g.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    g.rotation.y += diff * Math.min(1, dt * 5);
    if (player.moving !== walking.current) {
      walking.current = player.moving;
      setMoving(player.moving);
    }
  });

  const pm = pose ? (POSE_MOTION[pose] ?? POSE_MOTION.guide!) : null;
  const motion: NexmaxMotion = pm ? pm.motion : moving ? "walk" : "idle";
  const face: NexmaxFace = pm ? pm.face : "happy";
  return (
    <group ref={ref} scale={COMPANION_SCALE} visible={!focus}>
      <Suspense fallback={null}>
        {/* 小さいモデルの濃いふちは、かるい画面では点々に見える。本体と表情の部品は残す。 */}
        <NexmaxModel motion={motion} face={face} outline={!lightMode} lightFace={lightMode} />
      </Suspense>
    </group>
  );
}

export type LightPreset = "day" | "room" | "room-off" | "underground" | "train" | "night" | "rain";

/** 光の決まり。polyfork の色は強い色調補正なしで作られているので、補正をかけずに明るさで合わせる。 */
/**
 * あかり。tomy さん「色合いが全般くらいけどもっと明るくできますか？」（2026-11-23）で、
 * どの場面も 3割ほど明るくし、下からの光（地面の照り返し）の色を明るくして、かげを浅くした。
 */
export function Lights({ preset }: { preset: LightPreset }) {
  switch (preset) {
    case "day":
      return (
        <>
          <hemisphereLight args={["#d6f2ff", "#d4efd6", 2.35]} />
          <directionalLight position={[8, 14, 6]} intensity={2.55} color="#fffaf0" />
          <ambientLight intensity={0.55} color="#fff9ff" />
        </>
      );
    case "room":
      return (
        <>
          <hemisphereLight args={["#fffaf0", "#ebd2b6", 1.82]} />
          <directionalLight position={[-4, 5.5, 2.5]} intensity={1.72} color="#fff3dc" />
          <pointLight position={[0, 2.5, 0]} intensity={5.2} distance={10.5} color="#fff4e2" />
          <ambientLight intensity={0.34} color="#fff7ec" />
        </>
      );
    case "room-off":
      // 明かりを 消した 夜の 部屋（寝る 前。docs/design/21_行き方を調べる.md §1-1）。黒く しない（月あかりの 青むらさき）
      return (
        <>
          <hemisphereLight args={["#aab8f0", "#5a5f8f", 1.05]} />
          <directionalLight position={[-0.3, 3, -3]} intensity={0.55} color="#c7d2ff" />
          <ambientLight intensity={0.28} color="#b9c2f2" />
        </>
      );
    case "underground":
      return (
        <>
          <hemisphereLight args={["#fffbf5", "#f0e8dd", 2.15]} />
          <directionalLight position={[2, 8, 4]} intensity={1.55} color="#fffaf0" />
          <ambientLight intensity={0.62} color="#fff8ee" />
        </>
      );
    case "train":
      return (
        <>
          <hemisphereLight args={["#fffdf8", "#ece5da", 2.15]} />
          <directionalLight position={[0, 6, 2]} intensity={1.35} color="#fffaf0" />
          <ambientLight intensity={0.68} color="#fff9f0" />
        </>
      );
    case "night":
      // 夜の 駅と 電車（帰りの 電車）。黒く しない（パステルの 色合い）。あたたかい 街灯と やわらかい 電球色の 照り返し
      return (
        <>
          <hemisphereLight args={["#ffe6bf", "#aaa0b0", 1.75]} />
          <directionalLight position={[2, 8, 4]} intensity={1.0} color="#ffe6be" />
          <ambientLight intensity={0.5} color="#ebe3ee" />
        </>
      );
    case "rain":
      // 雨の 朝の 外。くもって やわらかい パステル水色・あじさい色の 光
      return (
        <>
          <hemisphereLight args={["#e2eef7", "#c6cdd6", 2.25]} />
          <directionalLight position={[6, 14, 8]} intensity={1.18} color="#f8f8fb" />
          <ambientLight intensity={0.64} color="#eef0f3" />
        </>
      );
  }
}

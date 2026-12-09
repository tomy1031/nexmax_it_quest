import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useSettings } from "@/lib/store";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { isDrag } from "@/three/Interactable";
import { emptyLayout, useLayout, type Layout } from "@/three/layout";
import { player, walkTo } from "@/three/player";
import { NexmaxModel, type NexmaxFace, type NexmaxMotion } from "@/three/Nexmax";

/**
 * 場面の地図を書く。useLayoutEffect は、子の部品の useEffect（クリックできる物が自分の位置を足す）より先に動くので、
 * ここで地図を丸ごと書きかえても、子が足した位置は消えない。
 */
export function useSceneLayout(layout: Partial<Layout>): void {
  useLayoutEffect(() => {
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
      <ringGeometry args={[0.78, 1, 48]} />
      <meshBasicMaterial color="#fff6d6" transparent toneMapped={false} depthWrite={false} />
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
      {/* 下を 指す ぷっくりした 矢印（あたたかい 黄色。白い ふちで、どの 色の 景色の 上でも 見える） */}
      <group ref={arrow}>
        <mesh geometry={ARROW_GEO} material={ARROW_RIM} scale={1.16} raycast={() => null} />
        <mesh geometry={ARROW_GEO} material={ARROW_MAT} raycast={() => null} />
      </group>
      {onGround && <GroundBeacon x={target[0]} z={target[2]} />}
    </>
  );
}

const ARROW_GEO = (() => {
  const head = new THREE.ConeGeometry(0.2, 0.26, 14);
  head.rotateX(Math.PI);
  head.translate(0, -0.05, 0);
  const shaft = new THREE.CylinderGeometry(0.09, 0.09, 0.2, 14);
  shaft.translate(0, 0.17, 0);
  const cap = new THREE.SphereGeometry(0.09, 14, 8);
  cap.translate(0, 0.27, 0);
  const g = mergeGeometries([head, shaft, cap], false)!;
  g.computeVertexNormals();
  return g;
})();
const ARROW_MAT = new THREE.MeshBasicMaterial({ color: "#ffc93c", toneMapped: false });
const ARROW_RIM = new THREE.MeshBasicMaterial({
  color: "#fffdf2",
  toneMapped: false,
  side: THREE.BackSide,
});

function GroundBeacon({ x, z }: { x: number; z: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => {
    const m = ref.current;
    if (!m) return;
    const k = 1 + Math.sin(s.clock.elapsedTime * 3) * 0.1;
    m.scale.set(k, k, k);
  });
  return (
    <group
      ref={ref}
      position={[x, 0.03, z]}
      rotation={[-Math.PI / 2, 0, 0]}
      onClick={(e) => {
        if (isDrag(e)) return;
        e.stopPropagation();
        walkTo(x, z);
      }}
    >
      {/* やわらかい 黄色の 地＋白い 輪＋黄色の 輪 */}
      <mesh>
        <circleGeometry args={[0.46, 40]} />
        <meshBasicMaterial
          color="#ffe58a"
          transparent
          opacity={0.38}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0, 0.002]}>
        <ringGeometry args={[0.46, 0.56, 48]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.95} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.003]}>
        <ringGeometry args={[0.56, 0.66, 48]} />
        <meshBasicMaterial color="#ffc93c" transparent opacity={0.95} toneMapped={false} />
      </mesh>
    </group>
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
  const line = usePlay((s) => s.line);
  // アップ（券売機・時計・信号など）の間は出さない。前に出て、見たい物をかくしてしまうため（tomy さん 2026-11-22）
  const focus = usePlay((s) => s.focus);
  const pose = line?.who === "nexmax" ? (line.pose ?? "guide") : null;
  const ref = useRef<THREE.Group>(null);
  const pos = useRef(new THREE.Vector3());
  const showPlayer = useLayout((s) => s.showPlayer);
  const walking = useRef(false);
  const [moving, setMoving] = useState(false);

  useFrame((s, dt) => {
    const g = ref.current;
    if (!g) return;
    const side = new THREE.Vector3(0.7, 0.72, 0.2).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      player.yaw,
    );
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
        <NexmaxModel motion={motion} face={face} />
      </Suspense>
    </group>
  );
}

export type LightPreset = "day" | "room" | "underground" | "train" | "night" | "rain";

interface LightSpec {
  /** 空からの光・地面からの照り返し・その強さ。 */
  sky: string;
  ground: string;
  hemi: number;
  /** 上からの あたたかい光（かげを作る）。 */
  sun: string;
  sunPower: number;
  sunPos: [number, number, number];
  /** 全体を うすく 明るくする光。 */
  fill: string;
  fillPower: number;
  /** かげの こさ（0〜1）と、かげを作る広さ（自分のまわり 何 m）。 */
  shadow: number;
  shadowSize: number;
  /** 部屋の まん中の 明かり。 */
  lamp?: number;
}

/**
 * 光の決まり（docs/design/10_見た目の決まり.md §6）。
 * 上からの あたたかい白い光＋空の水色の光＋地面からの クリーム色の照り返し。かげは うすく、やわらかく（黒くしない）。
 * polyfork の色は強い色調補正なしで作られているので、明るさと 素材の色の整え方（src/factory/kit.ts）で合わせる。
 * tomy さん「色合いが全般くらいけどもっと明るくできますか？」（2026-11-23）の明るさは保ち、
 * 白く とびすぎて 色が うすく見えていた所を おさえた（2026-12-09）。
 */
const LIGHTS: Record<LightPreset, LightSpec> = {
  day: {
    sky: "#dcf1ff",
    ground: "#f6e4c4",
    hemi: 1.7,
    sun: "#fff1d8",
    sunPower: 2.5,
    sunPos: [8, 14, 6],
    fill: "#fff6ea",
    fillPower: 0.32,
    shadow: 0.78,
    shadowSize: 26,
  },
  room: {
    // 白い かべや 床が もも色に よりすぎない ように、あたたかさは 少しだけ（2026-12-09）
    sky: "#fffaf2",
    ground: "#f0dfc6",
    hemi: 1.55,
    sun: "#fff5e4",
    sunPower: 1.7,
    sunPos: [-3, 6, 3],
    fill: "#fff8ee",
    fillPower: 0.3,
    shadow: 0.62,
    shadowSize: 14,
    lamp: 5,
  },
  underground: {
    sky: "#f8fbff",
    ground: "#e6d6c0",
    hemi: 1.75,
    sun: "#fff8ee",
    sunPower: 1.35,
    sunPos: [2, 8, 4],
    fill: "#fff8f0",
    fillPower: 0.5,
    shadow: 0.55,
    shadowSize: 20,
  },
  train: {
    sky: "#ffffff",
    ground: "#e2d6c6",
    hemi: 1.75,
    sun: "#fffaf0",
    sunPower: 1.15,
    sunPos: [1, 6, 2],
    fill: "#ffffff",
    fillPower: 0.55,
    shadow: 0.5,
    shadowSize: 12,
  },
  // 夜の 駅と 電車（帰りの 電車）。黒く しない（パステルの 色合い）。少し 落として、あたたかい 色に する
  night: {
    sky: "#ffe9cc",
    ground: "#7b7f9c",
    hemi: 1.6,
    sun: "#ffe2b8",
    sunPower: 0.95,
    sunPos: [2, 8, 4],
    fill: "#c8cff0",
    fillPower: 0.45,
    shadow: 0.5,
    shadowSize: 20,
  },
  // 雨の 朝の 外。空が くもって 光が やわらかい（かげを 浅く）。黒く しない（パステルの 色合い）
  rain: {
    sky: "#e6eef5",
    ground: "#c4c2bc",
    hemi: 2.0,
    sun: "#f1f4f8",
    sunPower: 1.05,
    sunPos: [6, 14, 8],
    fill: "#e6ebf0",
    fillPower: 0.55,
    shadow: 0.36,
    shadowSize: 26,
  },
};

/** あかり。場面ごとに 光を 書かず、ここの 決まりから 選ぶ。 */
export function Lights({ preset }: { preset: LightPreset }) {
  const L = LIGHTS[preset];
  return (
    <>
      <hemisphereLight args={[L.sky, L.ground, L.hemi]} />
      <Sun spec={L} />
      {L.lamp ? (
        <pointLight position={[0, 2.4, 0]} intensity={L.lamp} distance={9} color="#fff5e6" />
      ) : null}
      <ambientLight intensity={L.fillPower} color={L.fill} />
    </>
  );
}

/**
 * 上からの光。「かるい」設定で なければ、やわらかい かげを 作る。
 * かげの 地図は 自分の まわりだけ（光が 自分に ついて 動く）。場面の 物は 少し おきに 見て、かげを 落とす・受ける ように する。
 * 天井・屋根・外の かべは かげを 落とさせない（部屋の 中が 全部 かげに なる）。その Mesh には
 * `userData={{ shadowSet: true }}` だけを 書く（ここでは さわらない ので、かげを 落とさない）。`receiveShadow` は 付けない
 * （かげの 方式が VSM の ときは、かげを 受ける Mesh も かげの 地図に 描かれて、また かげを 落とす）。
 */
function Sun({ spec }: { spec: LightSpec }) {
  const ref = useRef<THREE.DirectionalLight>(null);
  const shadows = useSettings((s) => s.quality) !== "low";
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const tick = useRef(0);
  const frame = useRef(0);
  const slow = useRef(0.016);
  const at = useRef({ x: Number.NaN, z: Number.NaN });
  useEffect(() => {
    const l = ref.current;
    if (!l) return;
    scene.add(l.target);
    return () => {
      scene.remove(l.target);
    };
  }, [scene]);
  // かげの 地図は 毎コマは 描かない（下の useFrame が、描く コマを 決める。弱い PC でも 重く ならない ように）
  useEffect(() => {
    if (!shadows) return;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl, shadows]);
  useFrame((_, dt) => {
    const l = ref.current;
    if (!l) return;
    if (!shadows) return;
    // 光は 自分の 上（かげの 地図の まん中が 自分）。1m きざみで 動かす（かげが ちらつかない）
    const px = Math.round(player.pos.x);
    const pz = Math.round(player.pos.z);
    const moved = px !== at.current.x || pz !== at.current.z;
    if (moved) {
      at.current.x = px;
      at.current.z = pz;
      l.position.set(px + spec.sunPos[0], spec.sunPos[1], pz + spec.sunPos[2]);
      l.target.position.set(px, 0, pz);
      l.target.updateMatrixWorld();
    }
    // かげの 地図を 描く 回数: ふつうは 2コマに 1回。おそい PC（GPU が 無い など。1コマ 70ms より 長い）では 6コマに 1回
    // （かげの 地図を 毎回 描くと、GPU の 無い 環境で 3D の 速さが 3分の1 に なった。2026-12-09）
    slow.current += (Math.min(dt, 0.5) - slow.current) * 0.1;
    frame.current += 1;
    const every = slow.current > 0.07 ? 6 : 2;
    if (moved || frame.current % every === 0) gl.shadowMap.needsUpdate = true;
    tick.current -= dt;
    if (tick.current > 0) return;
    tick.current = 0.8;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.shadowSet) return;
      m.userData.shadowSet = true;
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as
        (THREE.Material & { isMeshBasicMaterial?: boolean }) | undefined;
      if (!mat || mat.isMeshBasicMaterial) return;
      m.receiveShadow = true;
      // すけた 物（ガラス・光）は かげを 落とさない
      if (!mat.transparent) m.castShadow = true;
    });
  });
  const r = spec.shadowSize;
  return (
    <directionalLight
      ref={ref}
      position={spec.sunPos}
      intensity={spec.sunPower}
      color={spec.sun}
      castShadow={shadows}
      shadow-mapSize={[1024, 1024]}
      shadow-blurSamples={4}
      shadow-bias={-0.0005}
      shadow-normalBias={0.05}
      shadow-intensity={spec.shadow}
      shadow-radius={2.5}
    >
      <orthographicCamera attach="shadow-camera" args={[-r, r, r, -r, 0.5, 60]} />
    </directionalLight>
  );
}

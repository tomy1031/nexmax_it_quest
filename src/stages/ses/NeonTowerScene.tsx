import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT } from "@/factory/kit";
import {
  AUTUMN_MAPLE,
  Clouds,
  Many,
  Prop,
  SkyDome,
  SUMMER_CHERRY,
  type Place,
} from "@/factory/props";
import { PetalFall } from "@/factory/season-parts";
import { currentSeason } from "@/lib/season";
import type { AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { cineShot, useCinematic, type CineKey } from "@/stages/ses/cinematic";
import { ElevatorOverlay } from "@/stages/ses/ElevatorOverlay";
import {
  DOOR_H,
  DOOR_HALF,
  drawRoofName,
  drawTowerSign,
  FACADE_Z,
  LOBBY_GLASS,
  neighborsGeometry,
  PLAZA_BLOCKS,
  PLAZA_TREES,
  plazaGeometry,
  SIGN,
  skylineGeometry,
  TOWER_TOP,
  towerGeometry,
} from "@/stages/ses/neon-parts";
import { okudaSuitLook, risaLook, speaking } from "@/stages/ses/ses-people";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { Crowd, npcLook, Walkers, type NpcSpec, type WalkerSpec } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, Shot, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 梅田の 30階の ビルの 前（docs/design/12_スキルシートと面接.md §6 場面5・§10 neon-tower）。
 * 作り物の 会社「ネオンモール」の 本社。ビルの 正面は z = -10 で、手前（+z）が 広場。広場の 向こうに 車道。
 *
 * 台本との 約束:
 *   始まる 所: plaza
 *   押せる 物: entrance（入口の ガラスの ドア。十字キーで ドアの 前に 入っても 押せる）
 *   アップ: tower-sign（入口の 上の 看板「ネオンモール 本社 30階」。選ぶ 問題の 窓に かくれない ように、画面の 上の 方に 出す）
 *   演出（fx）: look-up（V7。カメラが 下から 上へ ビルを 見上げて、もどる）・friends-wave（奥田さんと りささんが 入口から 出て きて 手を ふる）・
 *              elevator-up（V8。暗い 画面で 階の 数字が 1 から 30 へ。着くと ピンポン）
 *   居る 人: okuda-suit・risa（friends-wave で 出て くる）
 */

const SPAWN: V3 = [0, 0, 6];
/** 入口の 前（ここまで 来ると ドアを 押した ことに なる）。 */
const ENTRANCE_STAND: [number, number] = [0, FACADE_Z + 1.8];
/** 奥田さん・りささんが 立つ 所（入口の 両がわ。広場を 向く）。 */
const OKUDA_POS: V3 = [-1.7, 0, FACADE_Z + 2.6];
const RISA_POS: V3 = [1.7, 0, FACADE_Z + 2.6];

const WALK: Rect[] = [{ minX: -14, maxX: 14, minZ: FACADE_Z + 1.3, maxZ: 12.6 }];

/** ベンチ（広場の 道の 両がわ。道の 方を 向く）。 */
const BENCHES: Place[] = [
  { p: [-5.2, 0, 0.5], r: Math.PI / 2 },
  { p: [-5.2, 0, 7.5], r: Math.PI / 2 },
  { p: [5.2, 0, 0.5], r: -Math.PI / 2 },
  { p: [5.2, 0, 7.5], r: -Math.PI / 2 },
];
const LAMPS: Place[] = [
  { p: [-6.8, 0, -6.8] },
  { p: [6.8, 0, -6.8] },
  { p: [-6.8, 0, 10.5] },
  { p: [6.8, 0, 10.5] },
];
const BOLLARDS: Place[] = [-12.5, -10, -7.5, -5, -2.5, 2.5, 5, 7.5, 10, 12.5].map((x) => ({
  p: [x, 0, 13.3] as V3,
}));

const BLOCKS: Rect[] = [
  ...PLAZA_BLOCKS,
  ...BENCHES.map(({ p }) => ({
    minX: p[0] - 0.3,
    maxX: p[0] + 0.3,
    minZ: p[2] - 0.8,
    maxZ: p[2] + 0.8,
  })),
  ...LAMPS.map(({ p }) => ({
    minX: p[0] - 0.2,
    maxX: p[0] + 0.2,
    minZ: p[2] - 0.2,
    maxZ: p[2] + 0.2,
  })),
  ...[OKUDA_POS, RISA_POS].map((p) => ({
    minX: p[0] - 0.25,
    maxX: p[0] + 0.25,
    minZ: p[2] - 0.25,
    maxZ: p[2] + 0.25,
  })),
  // 電話して いる 人
  { minX: -9.85, maxX: -9.35, minZ: 9.25, maxZ: 9.75 },
];

/** 広場を 歩く 人（植えこみ・ベンチ・街灯に かからない 道）。 */
const WALKERS: WalkerSpec[] = [
  { from: [-16, 12.4], to: [16, 12.4], at: 0.2 },
  { from: [16, 12.9], to: [-16, 12.9], at: 0.6, casual: true },
  { from: [-16.5, -6.0], to: [-5, -6.0], at: 0.3 },
  { from: [5, -6.0], to: [16.5, -6.0], at: 0.7, casual: true },
  { from: [-12, -7], to: [-12, 11], at: 0.5 },
  { from: [12, 10.5], to: [12, -7], at: 0.1, casual: true },
];
/** 止まって いる 人（ベンチに すわる 人・電話して いる 人）。 */
const STILL: NpcSpec[] = [
  { pos: [-5.2, 0, 7.5], yaw: Math.PI / 2, motion: "sitting", casual: true, holding: null },
  { pos: [-9.6, 0, 9.5], yaw: 0.6, motion: "phone", holding: "phone" },
];

/** V7: 地面の 高さから 入口を 見て、ビルの 上まで 見上げる。 */
const LOOK_UP: CineKey[] = [
  { t: 0, pos: [0.8, 1.3, 3.2], look: [0, 2.5, FACADE_Z], fov: 60 },
  { t: 1.0, pos: [0.8, 1.3, 3.2], look: [0, 2.8, FACADE_Z], fov: 60 },
  { t: 4.4, pos: [0.8, 1.1, 2.6], look: [0, TOWER_TOP - 27, FACADE_Z], fov: 62 },
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function NeonTowerScene() {
  const shots = useMemo<Record<string, Shot>>(
    () => ({
      // 看板（画面の 上の 方に 出す。まん中の 選ぶ 窓に かくれない）
      "tower-sign": { pos: [0.6, 2.2, -1.5], look: [0, 3.15, SIGN.z], fov: 50 },
      "look-up": cineShot(LOOK_UP),
    }),
    [],
  );
  useSceneLayout({
    anchors: { plaza: { pos: SPAWN, yaw: Math.PI } },
    walk: WALK,
    blocks: BLOCKS,
    shots,
    targets: { "tower-sign": [0, SIGN.y, SIGN.z] },
    camera: { mode: "follow", distance: 4.5, height: 2.6 },
    bounds: { minX: -17, maxX: 17, minZ: FACADE_Z + 0.6, maxZ: 16, maxY: 40 },
    showPlayer: true,
  });

  const playCine = useCinematic(shots);
  const line = usePlay((s) => s.line);
  const [friends, setFriends] = useState<"away" | "out" | "wave" | "stand">("away");
  const [lift, setLift] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "look-up") playCine("look-up", LOOK_UP);
        if (id === "friends-wave") setFriends("out");
        if (id === "elevator-up") setLift(true);
      }),
    [playCine],
  );
  useEffect(() => {
    if (friends === "wave") {
      const id = window.setTimeout(() => setFriends("stand"), 4500);
      return () => window.clearTimeout(id);
    }
  }, [friends]);

  const showEntrance = useWaiting("entrance");

  const tower = useMemo(() => towerGeometry(), []);
  const plaza = useMemo(() => plazaGeometry(), []);
  const neighbors = useMemo(() => neighborsGeometry(), []);
  const skyline = useMemo(() => skylineGeometry(), []);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.3,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [tower, plaza, neighbors, skyline]) g.dispose();
      glassMat.dispose();
    },
    [tower, plaza, neighbors, skyline, glassMat],
  );

  const okuda = useMemo(() => okudaSuitLook(), []);
  const risa = useMemo(() => risaLook(), []);
  const friendsOut = friends !== "away";

  return (
    <>
      <Lights preset="day" />
      <color attach="background" args={["#bfe6fa"]} />
      <SkyDome />
      {/* 雲は ビルの 屋上より 上（ビルに ささらない） */}
      <Clouds count={9} y={TOWER_TOP + 16} />
      <mesh geometry={plaza} material={FLAT} raycast={() => null} />
      <mesh geometry={tower} material={FLAT} raycast={() => null} />
      <mesh geometry={neighbors} material={FLAT} raycast={() => null} />
      <mesh geometry={skyline} material={FLAT} raycast={() => null} />
      <WalkSurface size={[34, 30]} center={[0, 2]} />

      {/* 1階の ガラスと 入口の 自動ドア */}
      {LOBBY_GLASS.map((g, i) => (
        <mesh key={i} position={g.pos} material={glassMat} raycast={() => null}>
          <boxGeometry args={g.size} />
        </mesh>
      ))}
      <AutoDoor glass={glassMat} open={friends === "out"} />

      {/* 入口の 上の 看板（V7。ふりがなつき） */}
      <CanvasPanel
        width={SIGN.w}
        height={SIGN.h}
        ppm={260}
        position={[0, SIGN.y, SIGN.z]}
        fontText={t("neon.towerSign")}
        draw={drawTowerSign}
      />
      {/* 屋上の 名前（見上げた ときに 見える） */}
      <CanvasPanel
        width={14}
        height={2.0}
        ppm={60}
        position={[0, TOWER_TOP + 1.3, FACADE_Z - 0.97]}
        fontText={t("neon.brand")}
        draw={drawRoofName}
      />

      {/* ロビーの 中（ガラスの 向こうに 見える） */}
      <CanvasPanel
        width={3.6}
        height={1.0}
        ppm={160}
        position={[0, 2.7, -17.93]}
        fontText={t("neon.brand")}
        draw={drawRoofName}
      />
      <Prop url="office/reception-counter" position={[-0.8, 0, -16.4]} />
      <Prop url="office/reception-counter" position={[0.8, 0, -16.4]} />
      <group position={[0.4, 0, -17.1]}>
        <Suspense fallback={null}>
          <Chibi config={{ ...npcLook(5, "suit"), bag: false }} motion="idle" phase={0.3} />
        </Suspense>
      </group>
      <Prop url="home/plant" position={[-10.8, 0, -16.8]} />
      <Prop url="home/plant" position={[10.8, 0, -16.8]} />
      <Prop url="office/sofa" position={[-6.5, 0, -13]} />
      <Prop url="office/sofa" position={[6.5, 0, -13]} />
      <Prop url="cafe/olive-tree" position={[-3.4, 0, -11]} />
      <Prop url="cafe/olive-tree" position={[3.4, 0, -11]} />

      {/* 広場: 季節の 木・ベンチ・街灯・車止め・自転車・車 */}
      <PlazaTrees />
      <Many url="station/bench" at={BENCHES} />
      <Many url="street/lamp" at={LAMPS} />
      <Many url="street/bollard" at={BOLLARDS} />
      <Prop url="street/bike-rack" position={[-16.5, 0, 9]} rotationY={Math.PI / 2} />
      <Prop url="street/vending" position={[-13.6, 0, -8.6]} />
      <Prop url="street/taxi" position={[7, 0, 16.6]} rotationY={Math.PI / 2} />
      <Prop url="street/kei-van" position={[-14, 0, 19.4]} rotationY={-Math.PI / 2} />
      <Walkers people={WALKERS} seed={3} />
      <Crowd people={STILL} />

      {/* 奥田さん（スーツ）と りささん。friends-wave で 入口から 出て きて、手を ふる */}
      {friendsOut && (
        <>
          <Friend
            look={okuda}
            to={OKUDA_POS}
            waving={friends === "wave"}
            talking={speaking(line, "okuda")}
            onArrive={() => setFriends((f) => (f === "out" ? "wave" : f))}
          />
          <Friend
            look={risa}
            to={RISA_POS}
            waving={friends === "wave"}
            talking={speaking(line, "risa")}
          />
        </>
      )}

      {/* 入口（ドアの 前まで 歩くと 押した ことに なる） */}
      <Interactable
        id="entrance"
        approach={ENTRANCE_STAND}
        marker={[0, DOOR_H + 0.45, FACADE_Z + 0.4]}
        disabled={!showEntrance}
      >
        <mesh position={[0, DOOR_H / 2, FACADE_Z + 0.1]}>
          <boxGeometry args={[DOOR_HALF * 2, DOOR_H, 0.4]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      <ElevatorOverlay active={lift} />
      <Ready />
    </>
  );
}

/** 季節の 木（春は 桜と 散る 花びら・夏は 緑・秋は 紅葉・冬は 葉の 無い 木）。 */
function PlazaTrees() {
  const season = currentSeason();
  const at: Place[] = PLAZA_TREES.map(([x, , z], i) => ({ p: [x, 0.45, z], r: i * 1.3, s: 1.5 }));
  if (season === "winter")
    return <Many url="street/bare-tree" at={at.map((a) => ({ ...a, s: 1.15 }))} />;
  if (season === "spring")
    return (
      <>
        <Many url="street/cherry" at={at} />
        <PetalFall trees={PLAZA_TREES} />
      </>
    );
  return (
    <Many
      url="street/cherry"
      at={at}
      recolor={season === "autumn" ? AUTUMN_MAPLE : SUMMER_CHERRY}
    />
  );
}

/**
 * 入口の 自動ドア（ガラスの 2まい）。自分が 近づくと あく。open のときも あく（人が 出て くる）。
 */
function AutoDoor({ glass, open }: { glass: THREE.Material; open: boolean }) {
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const k = useRef(0);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const near = Math.hypot(player.pos.x, player.pos.z - (FACADE_Z + 0.5)) < 3.2;
    const want = open || near ? 1 : 0;
    k.current += Math.sign(want - k.current) * Math.min(dt * 1.8, Math.abs(want - k.current));
    const slide = k.current * (DOOR_HALF - 0.1);
    if (left.current) left.current.position.x = -DOOR_HALF / 2 - slide;
    if (right.current) right.current.position.x = DOOR_HALF / 2 + slide;
  });
  return (
    <>
      {[left, right].map((ref, i) => (
        <mesh
          key={i}
          ref={ref}
          position={[(i ? 1 : -1) * (DOOR_HALF / 2), DOOR_H / 2, FACADE_Z + 0.03]}
          material={glass}
          raycast={() => null}
        >
          <boxGeometry args={[DOOR_HALF, DOOR_H, 0.05]} />
        </mesh>
      ))}
    </>
  );
}

/** 入口の 中から 決まった 所まで 歩いて 出て きて、広場の 方を 向いて 立つ。 */
function Friend({
  look,
  to,
  waving,
  talking,
  onArrive,
}: {
  look: AvatarConfig;
  to: V3;
  waving: boolean;
  talking: boolean;
  onArrive?: () => void;
}) {
  const ref = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  const done = useRef(false);
  const [arrived, setArrived] = useState(false);
  const from: V3 = [to[0] * 0.3, 0, FACADE_Z - 1.2];
  const dir = Math.atan2(to[0] - from[0], to[2] - from[2]);
  useFrame((s) => {
    const g = ref.current;
    if (!g || done.current) return;
    t0.current ??= s.clock.elapsedTime;
    const k = Math.min(1, (s.clock.elapsedTime - t0.current) / 2.0);
    g.position.set(from[0] + (to[0] - from[0]) * k, 0, from[2] + (to[2] - from[2]) * k);
    g.rotation.y = k < 1 ? dir : 0;
    if (k >= 1) {
      done.current = true;
      setArrived(true);
      onArrive?.();
    }
  });
  const motion: ChibiMotion = !arrived ? "walk" : talking ? "talking" : waving ? "wave" : "idle";
  return (
    <group ref={ref} position={arrived ? to : from} rotation={[0, arrived ? 0 : dir, 0]}>
      <Suspense fallback={null}>
        <Chibi config={look} motion={motion} expression="happy" />
      </Suspense>
    </group>
  );
}

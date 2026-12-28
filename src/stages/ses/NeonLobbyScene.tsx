import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT, glowMaterial } from "@/factory/kit";
import { JpProp } from "@/factory/jp-props";
import { Prop } from "@/factory/props";
import { GATE_H, READER_Z, SecurityGateRow, type GateLane } from "@/factory/security-gate";
import { stoneFloor, WallPicture } from "@/factory/room-finish";
import { SkyDome } from "@/factory/props";
import { Halos, SunRays, type Halo } from "@/factory/atmosphere";
import {
  pool,
  raysOf,
  RoomLight,
  sunOn,
  wallLight,
  type RoomSun,
  type SunWindow,
} from "@/factory/room-light";
import { NEON_WASH, NeonDaylight } from "@/stages/ses/neon-light";
import { Surface } from "@/stages/travel-art/surfaces";
import { playSfx } from "@/lib/audio";
import { useGame, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay, type Line } from "@/stages/play-store";
import { cineShot, useCinematic, type CineKey } from "@/stages/ses/cinematic";
import { ElevatorOverlay } from "@/stages/ses/ElevatorOverlay";
import {
  COUNTER,
  drawLiftSign,
  drawUketsukeSign,
  GATE_AT,
  GATE_BEYOND,
  GATE_FRONT,
  GATE_LANES,
  LANE_BLOCK,
  LANE_X,
  LIFT_BACK_Z,
  LIFT_DOOR_H,
  LIFT_DOOR_W,
  LIFT_HIGH_X,
  LIFT_LOW_X,
  LIFT_SIGN_Y,
  LIFT_STAND_Z,
  LOBBY,
  LOBBY_BLOCKS,
  LOBBY_CEIL,
  LOBBY_WALK,
  lobbyGeometry,
  lobbyLightsGeometry,
  ME_AT_COUNTER,
  MY_LANE,
  OKUDA_AT_COUNTER,
  RECEPTION_POS,
  RECEPTION_WALL_Z,
} from "@/stages/ses/lobby-parts";
import { drawRoofName } from "@/stages/ses/neon-parts";
import { NyukanshoCard, NyukanshoNeck } from "@/stages/ses/nyukansho";
import { neonReceptionLook, neonStrangerLook, okudaLook, speaking } from "@/stages/ses/ses-people";
import { Walker, type Route } from "@/stages/ses/walker";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { Crowd, type NpcSpec } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { useLayout, type Shot, type V3 } from "@/three/layout";
import { placePlayer, player } from "@/three/player";

/**
 * ネオンモール 本社の 1階の ロビー（docs/design/13_はじめての日.md §6 場面2・3、§11 neon-lobby）。
 * 入口（ガラスの 戸）は +z。左の 手前に 受付、奥に ゲート 3台、その 向こうに エレベーターホール（低層階・高層階）。
 *
 * 台本との 約束（§11 の 名前の まま）:
 *   始まる 所: entrance（入口の 戸の 内がわ）
 *   押せる 物: gate（まん中の ゲートの カードを 読む 所。前まで 歩くと 押した ことに なる）・
 *             elevator-low・elevator-high（エレベーターの 戸。2つとも 同じ 光の 印。看板を 読んで 選ぶ）
 *   アップ: reception（受付の カウンター・看板・受付の 人）・gate（ゲート）・elevator-signs（エレベーターの 上の 看板 2つ）
 *   演出（fx）: pass-out（V3。受付の 人が 入館証を 出す。奥田さんの カードが 机に 出て、奥田さんの 首に かかる）・
 *              pass-on（V3。自分の 入館証が 首に かかり、カメラが 胸の カードに 寄る）・
 *              okuda-gate（奥田さんが まん中の ゲートに タッチ →「ピッ」→ 開く → 通る）・
 *              gate-open（V4。自分の タッチで 開く。「ピッ」）・stranger-come（うしろから 知らない 人が 早足で 来る）・
 *              gate-two（V5。2人で 通ろうと すると 赤く 光って 閉じる。ブザーは 鳴らさない）・
 *              stranger-leave（知らない 人が 受付へ 行く）・elevator-up（V6。暗い 画面で 16 から 30 へ）
 *   居る 人: okuda（ビジネスカジュアル）・reception（受付の 人）・people（知らない 人。stranger-come で 出る）。
 *            ほかに ソファの 人が 1人（「かるい」の 画質では 出さない）。ロビーの 人は 自分を 入れて 5人まで。
 */

const HALF = Math.PI / 2;
/** みがいた 石の 床（天井の 明かりが うつる）。 */
const FLOOR: [number, number, number, number] = [LOBBY.minX, LOBBY.minZ, LOBBY.maxX, LOBBY.maxZ];
const floor = stoneFloor(FLOOR, {
  a: "#f6efe3",
  b: "#e9dcc9",
  step: 1,
  lamps: [-6, -2, 2, 6].flatMap((x) =>
    [-11, -6.7, -2.4, 1.9].map((z) => [x, z] as [number, number]),
  ),
  marks: (ctx) => {
    ctx.fillStyle = "#4f8f86";
    ctx.fillRect(-1.1, 2.7, 2.2, 1.0);
    ctx.fillStyle = "#68a89d";
    for (let k = 0; k < 11; k += 1) ctx.fillRect(-1.0 + k * 0.19, 2.78, 0.1, 0.84);
  },
});
/** 入口の 大きい ガラスから さす 朝の 日（みがいた 石の 床を 受付の 方へ のびる）。 */
const ENTRANCE: SunWindow = {
  wall: "z",
  at: LOBBY.maxZ + 0.08,
  from: LOBBY.minX + 0.3,
  to: LOBBY.maxX - 0.3,
  bottom: 0,
  top: 2.7,
  bar: [1.5, 3, 0.07],
  rail: 2.2,
};
const SUN: RoomSun = { dir: [-2.2, -1.9, -6], color: "#fbf0de", power: 0.17 };
const RAYS = raysOf(ENTRANCE, SUN, 0.9);
const WASH = { ...NEON_WASH, glow: 0.16 };
const BACK = RECEPTION_WALL_Z + 0.108;
const LIGHT = [
  sunOn(LOBBY.minX, LOBBY.minZ, LOBBY.maxX, LOBBY.maxZ, 0.022, {
    base: -0.11,
    hue: 0.92,
    edge: 0.1,
    gloss: 0.3,
  }),
  wallLight("x", LOBBY.minX, LOBBY.minZ, LOBBY.maxZ, 1.12, LOBBY_CEIL, 1, {
    ...WASH,
    foot: 0,
    fill: 0.7,
  }),
  wallLight("x", LOBBY.maxX, LOBBY.minZ, LOBBY.maxZ, 1.12, LOBBY_CEIL, -1, {
    ...WASH,
    foot: 0,
    fill: 0.7,
  }),
  wallLight("z", LOBBY.minZ, LOBBY.minX, LOBBY.maxX, 0, LOBBY_CEIL, 1, { ...WASH, lift: 0.065 }),
  // 受付の ミントの 板: 上の 木の 台から おりる 明かりと、下の かげ
  wallLight("z", BACK, COUNTER[0] - 1.95, COUNTER[0] + 1.95, 0, 2.86, 1, {
    glow: 0.36,
    // ミントの 板が 黄みどりに ならない ように、足りない 赤みを 足す
    color: "#ff9cc0",
    foot: 0.14,
    corner: 0.04,
    lift: 0.004,
  }),
  // カウンターの 足もとの 明かり・うしろの かげ
  pool([COUNTER[0], 0.024, COUNTER[2] + 0.75], 2.3, 0.7, 0.16, "#ffe2b8"),
  pool([COUNTER[0], 0.024, COUNTER[2] - 0.6], 2.3, 0.9, -0.36),
  // エレベーターの 前の 明かり
  ...[LIFT_LOW_X, LIFT_HIGH_X].flatMap((x) => [
    pool([x, 0.024, LIFT_BACK_Z + 1.1], 1.4, 1.1, 0.2, "#ffe6bb"),
    pool([x, 2.7, LIFT_BACK_Z + 0.17], 1.1, 1.3, 0.24, "#ffe6bb", "z+"),
  ]),
];
const GLOWS: Halo[] = [-1.3, 0, 1.3].map((dx) => [
  COUNTER[0] + dx,
  2.86,
  RECEPTION_WALL_Z + 0.2,
  0.9,
]);
const SPAWN: V3 = [0, 0, 2.8];
/** 知らない 人が 入って くる 所・止まる 所（自分の 右うしろ）・受付の 前。 */
const STRANGER_IN: [number, number] = [0.7, 3.3];
const STRANGER_WAIT: [number, number] = [GATE_FRONT[0] + 0.75, GATE_FRONT[1] + 0.7];
const STRANGER_PUSH: [number, number] = [GATE_FRONT[0] + 0.25, GATE_FRONT[1] + 0.35];
const STRANGER_DESK: [number, number] = [-2.3, -1.75];
/** 奥田さんが ゲートを 通った あと 待つ 所（こちらを 向く）。 */
const OKUDA_WAIT: [number, number] = GATE_BEYOND;
/** カードを 読む 所（まん中の 道の 右の 台の 上）。 */
const READER: V3 = [LANE_X + 0.475, GATE_H + 0.06, GATE_AT[2] + READER_Z];

/** ソファに すわる 人（ほかの 会社の 人。「かるい」では 出さない）。 */
const SOFA_PEOPLE: NpcSpec[] = [
  { pos: [7.35, 0, -1.6], yaw: -HALF, motion: "sitting", casual: false, holding: "phone" },
];

/** 植木: 受付の かべの 両はし・おくの すみ・エレベーターの 前。 */
const GREENS: GreenAt[] = [
  { p: [-2.6, 0, 3.0], r: 0.6, kind: "leafy" },
  { p: [2.6, 0, 3.0], kind: "palm" },
  { p: [-8.2, 0, -5.5], kind: "tree" },
  { p: [8.2, 0, -5.5], kind: "tree" },
  { p: [-0.9, 0, LIFT_BACK_Z + 0.5], kind: "leafy" },
  { p: [5.9, 0, LIFT_BACK_Z + 0.5], kind: "leafy", r: 1.5 },
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** 2点の 向き（+z が 0）。 */
function yawTo(from: [number, number], to: [number, number]): number {
  return Math.atan2(to[0] - from[0], to[1] - from[1]);
}

export function NeonLobbyScene() {
  const shots = useMemo<Record<string, Shot>>(
    () => ({
      // 受付（右手前から、看板・受付の 人・奥田さんと 自分）
      reception: { pos: [-1.3, 1.85, -0.6], look: [-4.0, 1.15, -3.2], fov: 52 },
      // ゲート（右手前の 高い 所から 3台と、通った 先）
      gate: { pos: [4.9, 2.1, -2.6], look: [2.3, 0.8, -6.3], fov: 50 },
      // うしろから 来た 人の 顔（自分の 前から。下の 半分に 答える 欄が 出る）
      stranger: {
        pos: [STRANGER_WAIT[0] - 0.55, 1.45, STRANGER_WAIT[1] - 1.6],
        look: [STRANGER_WAIT[0], 0.5, STRANGER_WAIT[1]],
        fov: 52,
        tall: {
          pos: [STRANGER_WAIT[0] - 0.55, 1.45, STRANGER_WAIT[1] - 1.6],
          look: [STRANGER_WAIT[0], 0.75, STRANGER_WAIT[1]],
          fov: 62,
        },
      },
      // エレベーターの 上の 看板 2つ（ホールの まん中から 見上げる）
      "elevator-signs": {
        pos: [(LIFT_LOW_X + LIFT_HIGH_X) / 2, 1.6, LIFT_BACK_Z + 5.8],
        look: [(LIFT_LOW_X + LIFT_HIGH_X) / 2, 2.35, LIFT_BACK_Z],
        fov: 52,
      },
      // 自分の 入館証の アップ（pass-on で 自分の 前に 書きかえる）
      pass: cineShot(PASS_KEYS_DUMMY),
    }),
    [],
  );
  useSceneLayout({
    anchors: { entrance: { pos: SPAWN, yaw: Math.PI } },
    walk: LOBBY_WALK,
    blocks: [...LOBBY_BLOCKS, LANE_BLOCK],
    shots,
    targets: {
      reception: [COUNTER[0], 2.3, RECEPTION_WALL_Z],
      gate: [READER[0], READER[1] + 0.1, READER[2]],
      "elevator-signs": [(LIFT_LOW_X + LIFT_HIGH_X) / 2, LIFT_SIGN_Y, LIFT_BACK_Z + 0.2],
      "elevator-low": [LIFT_LOW_X, 2.5, LIFT_BACK_Z + 0.3],
      "elevator-high": [LIFT_HIGH_X, 2.5, LIFT_BACK_Z + 0.3],
    },
    camera: { mode: "follow", distance: 4.2, height: 2.5 },
    bounds: {
      minX: LOBBY.minX + 0.2,
      maxX: LOBBY.maxX - 0.2,
      minZ: LOBBY.minZ + 0.2,
      maxZ: LOBBY.maxZ - 0.2,
      maxY: LOBBY_CEIL - 0.2,
    },
    showPlayer: true,
  });

  const playCine = useCinematic(shots);
  const line = usePlay((s) => s.line);
  const low = useSettings((s) => s.quality) === "low";
  const me = useGame((s) => s.avatar);
  // 場面3から 始めた ときは、奥田さんは もう 入館証を かけて いる
  const sectionId = usePlay((s) => s.sectionId);
  const [okudaPass, setOkudaPass] = useState(sectionId !== "s02-uketsuke");
  const [deskCard, setDeskCard] = useState(false);
  const [lane, setLane] = useState<GateLane>("ready");
  const [okudaRoute, setOkudaRoute] = useState<Route>({ key: 0, pts: [], face: Math.PI });
  const [stranger, setStranger] = useState<Route | null>(null);
  const [lift, setLift] = useState(false);

  // 受付の アップに なったら、自分を 受付の 前に 立たせる（入口から 歩く 間を 省く。カメラは 受付を 見て いる）
  useEffect(
    () =>
      usePlay.subscribe((s, prev) => {
        if (s.focus === "reception" && prev.focus !== "reception")
          placePlayer(ME_AT_COUNTER[0], ME_AT_COUNTER[2], Math.PI);
        // 遅い PCで まだ 歩いて いても、顔の アップの ときは もう 自分の うしろに いる
        if (s.focus === "stranger" && prev.focus !== "stranger")
          setStranger((r) => ({
            key: (r?.key ?? 0) + 1,
            start: STRANGER_WAIT,
            pts: [],
            face: yawTo(STRANGER_WAIT, GATE_FRONT),
          }));
      }),
    [],
  );

  // まん中の 道が あいて いる 間だけ 通れる
  useEffect(() => {
    useLayout.setState({
      blocks: lane === "open" ? LOBBY_BLOCKS : [...LOBBY_BLOCKS, LANE_BLOCK],
    });
  }, [lane]);

  const timers = useRef<number[]>([]);
  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "pass-out") {
          setDeskCard(true);
          later(1600, () => {
            setDeskCard(false);
            setOkudaPass(true);
          });
        }
        if (id === "pass-on") {
          // 自分を 入口の 方へ 向けて、胸の カードに 寄る（持ち物は 台本の give で 入る。首に かけるのは Player）
          placePlayer(ME_AT_COUNTER[0], ME_AT_COUNTER[2], 0);
          playCine("pass", passKeys(me.height ?? 168));
          playSfx("card");
        }
        if (id === "okuda-gate") {
          setOkudaRoute((r) => ({
            key: r.key + 1,
            pts: [
              [OKUDA_AT_COUNTER[0], -1.05],
              [-1.4, -1.05],
              [LANE_X, GATE_FRONT[1]],
            ],
            face: Math.PI,
            onEnd: () => {
              playSfx("pi");
              setLane("open");
              later(500, () =>
                setOkudaRoute((r2) => ({
                  key: r2.key + 1,
                  pts: [[LANE_X, GATE_AT[2] - 1.0], OKUDA_WAIT],
                  face: 0,
                  onEnd: () => setLane("ready"),
                })),
              );
            },
          }));
        }
        if (id === "gate-open") {
          // ゲートの 前に 立って いる（押した ときに 歩いて 来る。ここで そろえる）
          placePlayer(GATE_FRONT[0], GATE_FRONT[1], Math.PI);
          playSfx("pi");
          setLane("open");
        }
        if (id === "stranger-come") {
          setStranger({
            key: 1,
            start: STRANGER_IN,
            pts: [[0.7, -2.4], STRANGER_WAIT],
            face: yawTo(STRANGER_WAIT, GATE_FRONT),
            fast: true,
          });
        }
        if (id === "gate-two") {
          // 2人で 入ろうと する → 赤く 光って 閉じる（ブザーは 鳴らさない）→ 少し して 元に もどる
          setStranger((s) => ({
            key: (s?.key ?? 0) + 1,
            pts: [STRANGER_PUSH],
            face: Math.PI,
            onEnd: () => setLane("red"),
          }));
          later(2600, () => {
            setLane("open");
            setStranger((s) => ({
              key: (s?.key ?? 0) + 1,
              pts: [STRANGER_WAIT],
              face: yawTo(STRANGER_WAIT, GATE_FRONT),
            }));
          });
        }
        if (id === "stranger-leave") {
          setStranger((s) => ({
            key: (s?.key ?? 0) + 1,
            pts: [[0.9, -1.0], STRANGER_DESK],
            face: Math.PI,
          }));
        }
        if (id === "elevator-up") setLift(true);
      }),
    [playCine, me.height],
  );

  const showGate = useWaiting("gate");
  const showLift = useWaiting("elevator-high");

  const room = useMemo(() => lobbyGeometry(low), [low]);
  const lights = useMemo(() => lobbyLightsGeometry(), []);
  const lightMat = useMemo(() => glowMaterial("#ffffff", 1), []);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.28,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      room.dispose();
      lights.dispose();
      lightMat.dispose();
      glassMat.dispose();
    },
    [room, lights, lightMat, glassMat],
  );

  const okuda = useMemo(() => okudaLook(), []);
  const reception = useMemo(() => neonReceptionLook(), []);
  const strangerLook = useMemo(() => neonStrangerLook(), []);
  const gl = GATE_AT[0] - (GATE_LANES / 2) * 0.95 - 0.12;
  const gr = GATE_AT[0] + (GATE_LANES / 2) * 0.95 + 0.12;
  const lanes: GateLane[] = Array.from({ length: GATE_LANES }, (_, i) =>
    i === MY_LANE ? lane : "ready",
  );

  return (
    <>
      <NeonDaylight side={1} />
      <pointLight position={[-3.5, 3.2, -1.5]} intensity={4} distance={9} color="#fff4e2" />
      <pointLight position={[2.5, 3.4, -10]} intensity={5} distance={10} color="#ffffff" />
      <color attach="background" args={["#cfe9f7"]} />

      <mesh geometry={room} material={FLAT} raycast={() => null} />
      <mesh geometry={lights} material={lightMat} raycast={() => null} />
      <Surface extent={FLOOR} y={0.003} draw={floor} />
      {/* 入口から さす 日・受付の 板に おりる 明かり・石の 床の つや（1回で 描く） */}
      <RoomLight patches={LIGHT} window={ENTRANCE} sun={SUN} />
      <SunRays rays={RAYS} color="#ffeecb" strength={0.12} slats={2} />
      <Halos at={GLOWS} color="#ffdca0" strength={0.3} />
      <SkyDome />
      <WallPicture
        src="ui/bg-area-ses.webp"
        w={3}
        h={1.6}
        position={[LOBBY.maxX - 0.04, 2.2, -1.6]}
        yaw={-HALF}
      />
      <WallPicture
        src="ui/bg-area-deliver.webp"
        w={3}
        h={1.6}
        position={[LOBBY.minX + 0.04, 2.2, 0.4]}
        yaw={HALF}
      />
      <WalkSurface size={[18, 18]} center={[0, -5]} />

      {/* 入口の ガラスの かべと 戸（外の 明るさが 見える） */}
      {[
        { x: (LOBBY.minX + -1.35) / 2, w: -1.35 - LOBBY.minX },
        { x: (1.35 + LOBBY.maxX) / 2, w: LOBBY.maxX - 1.35 },
        { x: 0, w: 2.4 },
      ].map((g, i) => (
        <mesh
          key={i}
          position={[g.x, 1.35, LOBBY.maxZ + 0.1]}
          material={glassMat}
          raycast={() => null}
        >
          <boxGeometry args={[g.w, 2.7, 0.05]} />
        </mesh>
      ))}

      {/* ゲートの 両がわの 低い ガラスの かべ（1階の 奥には ゲートからしか 入れない） */}
      <mesh
        position={[(LOBBY.minX + gl) / 2, 0.85, GATE_AT[2]]}
        material={glassMat}
        raycast={() => null}
      >
        <boxGeometry args={[gl - LOBBY.minX, 1.1, 0.05]} />
      </mesh>
      <mesh
        position={[(LOBBY.maxX + gr) / 2, 0.85, GATE_AT[2]]}
        material={glassMat}
        raycast={() => null}
      >
        <boxGeometry args={[LOBBY.maxX - gr, 1.1, 0.05]} />
      </mesh>

      {/* 受付（V2）: カウンター 2つ・うしろの かべの 看板「受付」・ネオンモールの しるし・受付の 人 */}
      {[-0.8, 0.8].map((dx) => (
        <Prop
          key={dx}
          url="office/reception-counter"
          position={[COUNTER[0] + dx, 0, COUNTER[2]]}
          // ちびキャラの 受付の 人の 顔が 見える 高さに する（約 0.85m）
          scale={[1, 0.74, 1]}
        />
      ))}
      <CanvasPanel
        width={1.3}
        height={0.5}
        ppm={400}
        position={[COUNTER[0], 2.35, RECEPTION_WALL_Z + 0.153]}
        fontText={t("neon.uketsuke")}
        draw={drawUketsukeSign}
      />
      <CanvasPanel
        width={1.9}
        height={0.5}
        ppm={260}
        position={[COUNTER[0], 1.6, RECEPTION_WALL_Z + 0.153]}
        fontText={t("neon.brand")}
        draw={drawRoofName}
      />
      <Person
        look={reception}
        pos={RECEPTION_POS}
        yaw={0}
        motion={speaking2(line, "reception") ? "talking" : "idle"}
      />
      {/* 受付の 人が 出した 奥田さんの 入館証（机の 上） */}
      {deskCard && (
        <group position={[COUNTER[0] - 0.35, 0.88, COUNTER[2] + 0.25]} rotation={[-HALF, 0, 0]}>
          <Suspense fallback={null}>
            <NyukanshoCard config={okuda} name={t("neon.okudaName")} />
          </Suspense>
        </group>
      )}

      {/* ゲート 3台（V4・V5。まん中の 道を 使う） */}
      <SecurityGateRow position={GATE_AT} lanes={lanes} />
      <Interactable
        id="gate"
        approach={GATE_FRONT}
        marker={[READER[0], READER[1] + 0.35, READER[2]]}
        disabled={!showGate}
      >
        <mesh position={READER}>
          <boxGeometry args={[0.4, 0.3, 0.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* エレベーターホール（V6）: 上の 看板 2つ・戸を 押して 乗る */}
      {(["low", "high"] as const).map((kind) => {
        const x = kind === "low" ? LIFT_LOW_X : LIFT_HIGH_X;
        const text = t(kind === "low" ? "neon.liftLow" : "neon.liftHigh");
        const floors = t(kind === "low" ? "neon.liftLowFloors" : "neon.liftHighFloors");
        return (
          <group key={kind}>
            <CanvasPanel
              width={1.5}
              height={0.62}
              ppm={400}
              position={[x, LIFT_SIGN_Y, LIFT_BACK_Z + 0.12]}
              emissive
              fontText={text + floors}
              draw={(ctx, w, h) => drawLiftSign(ctx, w, h, kind)}
            />
            <Interactable
              id={`elevator-${kind}`}
              approach={[x, LIFT_STAND_Z]}
              marker={[x, LIFT_DOOR_H + 0.3, LIFT_BACK_Z + 0.4]}
              disabled={!showLift}
            >
              <mesh position={[x, LIFT_DOOR_H / 2, LIFT_BACK_Z + 0.2]}>
                <boxGeometry args={[LIFT_DOOR_W, LIFT_DOOR_H, 0.2]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </Interactable>
          </group>
        );
      })}
      <CanvasPanel
        width={2.2}
        height={0.6}
        ppm={240}
        position={[-2.1, 3.0, LIFT_BACK_Z + 0.075]}
        fontText={t("neon.brand")}
        draw={drawRoofName}
      />

      {/* ソファ・植木（右の かべと すみ） */}
      <JpProp url="neon/sofa3" position={[7.9, 0, -1.0]} rotationY={-HALF} />
      <OfficeGreens at={GREENS} />
      {!low && (
        <>
          <Crowd people={SOFA_PEOPLE} />
        </>
      )}

      {/* 奥田さん（ビジネスカジュアル）。はじめは 受付の 前。okuda-gate で ゲートを 通る */}
      <Walker
        look={okuda}
        start={[OKUDA_AT_COUNTER[0], OKUDA_AT_COUNTER[2]]}
        startYaw={Math.PI}
        route={okudaRoute}
        talking={speaking(line, "okuda")}
        chest={okudaPass ? <NyukanshoNeck config={okuda} name={t("neon.okudaName")} /> : undefined}
      />
      {/* 知らない 人（stranger-come で 出る。悪い 人に しない。困った 顔） */}
      {stranger && (
        <Walker
          look={strangerLook}
          start={stranger.start ?? STRANGER_IN}
          startYaw={Math.PI}
          route={stranger}
          talking={speaking2(line, "people")}
        />
      )}

      <ElevatorOverlay active={lift} from={16} />
      <Ready />
    </>
  );
}

/** 受付の 人・知らない 人が 話して いるか（ses-people の speaking は 主な 3人だけ）。 */
function speaking2(line: Line | null, who: string): boolean {
  return line?.who === who;
}

/** 自分の 入館証の アップ（自分の 前の 少し 上から、胸の カードを 見る）。 */
const PASS_KEYS_DUMMY: CineKey[] = [{ t: 0, pos: [0, 1, 0], look: [0, 0.5, -1], fov: 40 }];
function passKeys(height: number): CineKey[] {
  const s = (height / 168) * player.scale;
  const [x, , z] = ME_AT_COUNTER;
  // 自分は +z（入口）を 向く。カメラは 自分の 前（+z）
  const chest: V3 = [x, 0.42 * s, z];
  return [
    { t: 0, pos: [x + 0.5, 1.2 * s, z + 1.6], look: [x, 0.5 * s, z], fov: 45 },
    { t: 0.2, pos: [x + 0.5, 1.2 * s, z + 1.6], look: [x, 0.5 * s, z], fov: 45 },
    { t: 1.4, pos: [x + 0.06, 0.58 * s, z + 0.62], look: chest, fov: 32 },
  ];
}

function Person({
  look,
  pos,
  yaw,
  motion,
}: {
  look: AvatarConfig;
  pos: V3;
  yaw: number;
  motion: ChibiMotion;
}) {
  return (
    <group position={pos} rotation={[0, yaw, 0]}>
      <Suspense fallback={null}>
        <Chibi config={look} motion={motion} expression="happy" />
      </Suspense>
    </group>
  );
}

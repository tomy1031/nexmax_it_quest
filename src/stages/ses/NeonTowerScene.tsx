import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { OfficeDesign } from "@/factory/office-design";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { ArtQuads } from "@/factory/art";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { Halos, type Halo } from "@/factory/atmosphere";
import { box, cyl, FLAT, merge, paint } from "@/factory/kit";
import { glassSheen, pool, RoomLight, sunOn, treeShade, wallLight } from "@/factory/room-light";
import { Clouds, Many, Prop, SkyDome, type Place } from "@/factory/props";
import { Ajisai, PetalFall } from "@/factory/season-parts";
import { useSceneSeason } from "@/lib/season";
import type { AvatarConfig } from "@/lib/store";
import { drawRuby } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { cineShot, useCinematic, type CineKey } from "@/stages/ses/cinematic";
import { ElevatorOverlay } from "@/stages/ses/ElevatorOverlay";
import {
  DOOR_H,
  MINT,
  DOOR_HALF,
  drawRoofName,
  drawTowerSign,
  FACADE_Z,
  LOBBY_GLASS,
  LOBBY_H,
  neighborsGeometry,
  PLAZA_BLOCKS,
  PLAZA_TREES,
  plazaGeometry,
  SIGN,
  skylineGeometry,
  TOWER_GLASS_ART,
  TOWER_HALF_W,
  TOWER_TOP,
  towerGeometry,
} from "@/stages/ses/neon-parts";
import { okudaLook, okudaSuitLook, risaLook, speaking } from "@/stages/ses/ses-people";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { Crowd, npcLook, Walkers, type NpcSpec, type WalkerSpec } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, Shot, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 梅田の 30階の ビルの 前（docs/design/12_スキルシートと面接.md §6 場面5・§10 neon-tower）。
 * 作り物の 会社「ネオンモール」の 本社。ビルの 正面は z = -10 で、手前（+z）が 広場。広場の 向こうに 車道。
 *
 * 台本との 約束:
 *   始まる 所: plaza
 *   押せる 物: entrance（入口の ガラスの ドア。十字キーで ドアの 前に 入っても 押せる）
 *   アップ: tower-sign（入口の 上の 看板「ネオンモール 本社 30階」。選ぶ 問題の 窓に かくれない ように、画面の 上の 方に 出す）・
 *          clock（広場の 柱の 時計「9:40」。V14。時刻は ステージごとに TOWER_DAYS で 変える）
 *   演出（fx）: plaza-clock（V14。カメラが 広場の 時計に 寄る）・
 *              look-up（V7。カメラが 低い 所から ビルを 見上げて、ビルが 空まで のびて いるのを 見せる）・
 *              friends-wave（奥田さんと りささんが 入口から 出て きて 手を ふる）・
 *              elevator-up（V8。暗い 画面で 階の 数字が 1 から 30 へ。着くと ピンポン）
 *   居る 人: okuda-suit・risa（friends-wave で 出て くる）
 *
 * 「SES：はじめての 日」（hajimete。docs/design/13_はじめての日.md §11 neon-tower）でも 使う。
 * その ときは 時計が「8:45」で、friends-wave で 出て くるのは ビジネスカジュアルの 奥田さんと、紙を 持って 来た りささん。
 */

const SPAWN: V3 = [0, 0, 6];
/** 入口の 前（ここまで 来ると ドアを 押した ことに なる）。 */
const ENTRANCE_STAND: [number, number] = [0, FACADE_Z + 1.8];
/** 奥田さん・りささんが 立つ 所（入口の 両がわ。広場を 向く）。 */
const OKUDA_POS: V3 = [-1.7, 0, FACADE_Z + 2.6];
const RISA_POS: V3 = [1.7, 0, FACADE_Z + 2.6];

const WALK: Rect[] = [{ minX: -14, maxX: 14, minZ: FACADE_Z + 1.3, maxZ: 12.6 }];

/** 広場の 柱の 時計（V14）。入口へ 向かう 道の 右がわ。字は 広場（+z）の 方を 向く。 */
const CLOCK_POS: V3 = [2.7, 0, 2.0];
const CLOCK_Y = 3.1;
/**
 * ステージごとの 広場の 様子（時計の 時刻と、入口から 出て くる 人）。
 * skillsheet: 約束の 9:45 の 前に 着いた ことが 見て 分かる「9:40」。スーツの 奥田さんと りささん。
 * hajimete: 仕事は 9時から。15分 前の「8:45」（V1）。ビジネスカジュアルの 奥田さんと、行く 先の 人の 紙を
 *   持って 来た りささん（はじめの 日だけ。docs/design/24_レクチャーの時間.md §12-3）。
 */
interface TowerDay {
  clock: string;
  /** 入口から 出て くる 人（suit = スーツの 奥田さんと りささん／biz = ビジネスカジュアルの 奥田さんと りささん）。 */
  friends: "suit" | "biz";
}
const TOWER_DAYS: Record<string, TowerDay> = {
  skillsheet: { clock: "9:40", friends: "suit" },
  hajimete: { clock: "8:45", friends: "biz" },
};
const DEFAULT_DAY = TOWER_DAYS.skillsheet!;

/** いまの ステージの 広場の 様子（知らない ステージは「スキルシートと 面接」の 形）。 */
function towerDayOf(stageId: string): TowerDay {
  return TOWER_DAYS[stageId] ?? DEFAULT_DAY;
}

/** ベンチ（広場の 道の 両がわ。道の 方を 向く）。 */
const BENCHES: Place[] = [
  { p: [-5.2, 0, 0.5], r: Math.PI / 2 },
  { p: [-5.2, 0, 7.5], r: Math.PI / 2 },
  { p: [5.2, 0, 0.5], r: -Math.PI / 2 },
  { p: [5.2, 0, 7.5], r: -Math.PI / 2 },
];
/** ロビーの 中の 植木（ガラスの 向こう）。 */
const GREENS: GreenAt[] = [
  { p: [-3.4, 0, -11], kind: "tree", far: true },
  { p: [3.4, 0, -11], kind: "tree", r: 2, far: true },
];
/** ロビーの 中の あたたかい 明かりと、1階・上の 階の ガラスの つや。 */
const LIGHT = [
  wallLight("z", -17.94, -11.4, 11.4, 0.05, LOBBY_H - 0.2, 1, {
    glow: 0.32,
    color: "#ffe9c4",
    foot: 0.06,
    corner: 0.08,
    lift: 0.09,
  }),
  sunOn(-11.6, -17.9, 11.6, FACADE_Z - 0.1, 0.055, { k: 0, base: 0.05, gloss: 0.35 }),
  pool([0, 0.057, -13.6], 5.5, 3.8, 0.26, "#ffe6ba"),
  pool([0, 0.046, FACADE_Z + 1.9], 3.6, 2.2, 0.2, "#ffe6ba"),
  ...[-1, 1].map((s) =>
    glassSheen(
      "z",
      FACADE_Z + 0.04,
      Math.min(s * DOOR_HALF, s * TOWER_HALF_W),
      Math.max(s * DOOR_HALF, s * TOWER_HALF_W),
      0.1,
      LOBBY_H - 0.4,
      1,
      0.13,
    ),
  ),
  // 広場の 木の かげ（日は 右の 手前から。左の おくへ のびて、道に すこし かかる）
  ...PLAZA_TREES.map(([x, , z]) => treeShade([x - 3.2, 0.047, z - 2.4], 4.4, 3.5, 0.24)),
  treeShade([-4.6, 0.047, 9.4], 4.8, 3.4, 0.24),
  glassSheen("z", FACADE_Z + 0.036, -TOWER_HALF_W, TOWER_HALF_W, LOBBY_H, LOBBY_H + 24, 1, 0.12),
];
/** 入口の ひさしの 下と、ロビーの 天井の 明かりの にじみ。 */
const GLOWS: Halo[] = [
  ...[-2.4, 0, 2.4].map((x): Halo => [x, 3.82, FACADE_Z + 1.6, 1]),
  ...[-6, -2, 2, 6].map((x): Halo => [x, 4.0, -13.4, 1.5]),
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
  // 広場の 柱の 時計
  {
    minX: CLOCK_POS[0] - 0.2,
    maxX: CLOCK_POS[0] + 0.2,
    minZ: CLOCK_POS[2] - 0.2,
    maxZ: CLOCK_POS[2] + 0.2,
  },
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

/**
 * V7: 広場の 手前の 低い 所から 入口を 見て、ビルを 下から 上へ 見上げる。
 * さいごの 形は、入口から 屋上までと その 上の 空が 1つの 画面に 入る（ビルが 空まで のびて いるのが 分かる）。
 * 台本は この あと 2.5秒 待ってから「わあ、とても 高い ビルです。」なので、セリフの 間は さいごの 形の まま。
 */
const LOOK_UP_POS: V3 = [0.9, 0.45, 12.4];
const LOOK_UP: CineKey[] = [
  { t: 0, pos: LOOK_UP_POS, look: [0, 2.6, FACADE_Z], fov: 60 },
  { t: 0.3, pos: LOOK_UP_POS, look: [0, 2.6, FACADE_Z], fov: 60 },
  { t: 1.5, pos: LOOK_UP_POS, look: [0, TOWER_TOP * 0.21, FACADE_Z], fov: 84 },
];

/** V14: 時計の アップ（字が 画面の まん中より 上に 大きく 入る）。 */
const CLOCK_SHOT: Shot = {
  pos: [CLOCK_POS[0] - 0.8, 2.6, CLOCK_POS[2] + 2.2],
  look: [CLOCK_POS[0], CLOCK_Y - 0.1, CLOCK_POS[2]],
  fov: 38,
};
/** V14: 自分の うしろから 時計の 方へ 寄る。 */
const CLOCK_VIEW: CineKey[] = [
  { t: 0, pos: [0.2, 2.6, 10.4], look: [CLOCK_POS[0], 2.4, CLOCK_POS[2]], fov: 55 },
  { t: 0.3, pos: [0.2, 2.6, 10.4], look: [CLOCK_POS[0], 2.4, CLOCK_POS[2]], fov: 55 },
  { t: 1.4, pos: CLOCK_SHOT.pos, look: CLOCK_SHOT.look, fov: CLOCK_SHOT.fov },
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function NeonTowerScene() {
  const shots = useMemo<Record<string, Shot>>(
    () => ({
      // 看板（画面の 上の 方に 出す。まん中の 選ぶ 窓に かくれない）
      "tower-sign": { pos: [0, 2.2, 0], look: [0, 2.6, SIGN.z], fov: 50 },
      "look-up": cineShot(LOOK_UP),
      // 紙を 持って 来た りささん（hajimete）
      risa: { pos: [0.7, 1.5, RISA_POS[2] + 2.7], look: [1.6, 0.7, RISA_POS[2]], fov: 46 },
      // 広場の 時計（plaza-clock で この アップの 形を 書きかえて 寄る。さいごは CLOCK_SHOT）
      clock: { pos: [...CLOCK_SHOT.pos], look: [...CLOCK_SHOT.look], fov: CLOCK_SHOT.fov },
    }),
    [],
  );
  useSceneLayout({
    anchors: { plaza: { pos: SPAWN, yaw: Math.PI } },
    walk: WALK,
    blocks: BLOCKS,
    shots,
    targets: {
      "tower-sign": [0, SIGN.y, SIGN.z],
      clock: [CLOCK_POS[0], CLOCK_Y, CLOCK_POS[2]],
    },
    camera: { mode: "follow", distance: 4.5, height: 2.6 },
    bounds: { minX: -17, maxX: 17, minZ: FACADE_Z + 0.6, maxZ: 16, maxY: 40 },
    showPlayer: true,
  });

  const playCine = useCinematic(shots);
  const line = usePlay((s) => s.line);
  const day = towerDayOf(usePlay((s) => s.stageId));
  const [friends, setFriends] = useState<"away" | "out" | "wave" | "stand">("away");
  const [lift, setLift] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "plaza-clock") playCine("clock", CLOCK_VIEW);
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
        opacity: 0.16,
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

  const okuda = useMemo(
    () => (day.friends === "biz" ? okudaLook() : okudaSuitLook()),
    [day.friends],
  );
  const risa = useMemo(() => risaLook(), []);
  const friendsOut = friends !== "away";

  return (
    <>
      {/* 朝の 日（右の 手前から ひくく さす）。広場の 木の かげは この 向きに 合わせて ある */}
      <hemisphereLight args={["#dcefff", "#f0e8d2", 2.1]} />
      <directionalLight position={[8.5, 10.5, 7.5]} intensity={3.1} color="#fff0d2" />
      <ambientLight intensity={0.46} color="#fff9ff" />
      <color attach="background" args={["#bfe6fa"]} />
      <SkyDome />
      {/* 雲は ビルの 屋上より 上（ビルに ささらない） */}
      <Clouds count={9} y={TOWER_TOP + 16} />
      <mesh geometry={plaza} material={FLAT} raycast={() => null} />
      <OfficeDesign room="tower" />
      <mesh geometry={tower} material={FLAT} raycast={() => null} />
      <ArtQuads name="tower-glass" items={TOWER_GLASS_ART} />
      {/* ロビーの 中の あたたかい 明かり・1階の ガラスの つや・入口の 前の 明かり（1回で 描く） */}
      <RoomLight patches={LIGHT} />
      <Halos at={GLOWS} color="#ffe0a6" strength={0.34} />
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

      {/* ロビーの 中（ガラスの 向こうに 見える）。ドアの 枠（高さ 2.7m）に かくれない ように、ドアより 上に 出す */}
      <CanvasPanel
        width={3.0}
        height={0.8}
        ppm={190}
        position={[0, 3.45, -17.93]}
        fontText={t("neon.brand")}
        draw={drawRoofName}
      />
      <Prop url="office/reception-counter" position={[-0.8, 0, -16.4]} />
      <Prop url="office/reception-counter" position={[0.8, 0, -16.4]} />
      <group position={[0.4, 0, -17.1]}>
        <Suspense fallback={null}>
          <Chibi
            detail="far"
            config={{ ...npcLook(7, "suit"), bag: false }}
            motion="idle"
            phase={0.3}
          />
        </Suspense>
      </group>
      <OfficeGreens at={GREENS} />
      <Prop url="office/sofa" position={[-6.5, 0, -13]} />
      <Prop url="office/sofa" position={[6.5, 0, -13]} />

      {/* 広場: 季節の 木・ベンチ・街灯・車止め・自転車・車 */}
      <PlazaTrees />
      <Many url="station/bench" at={BENCHES} />
      <Many url="street/lamp" at={LAMPS} />
      <Many url="street/bollard" at={BOLLARDS} />
      <Prop url="street/bike-rack" position={[-16.5, 0, 9]} rotationY={Math.PI / 2} />
      <Prop url="street/vending" position={[-13.6, 0, -8.6]} />
      <Prop url="street/taxi" position={[7, 0, 16.6]} rotationY={Math.PI / 2} />
      <Prop url="street/kei-van" position={[-14, 0, 19.4]} rotationY={-Math.PI / 2} />
      <PlazaClock time={day.clock} />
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

/** 時計の 形: 花の 台・細い 柱・丸い かどの 箱・小さい 屋根。 */
const CLOCK_GEO = merge([
  cyl(0.3, 0.16, "#f1e4cc", { pos: [0, 0.08, 0] }, 20),
  cyl(0.27, 0.05, "#8a6248", { pos: [0, 0.15, 0] }, 20),
  ...Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    return paint(
      new THREE.IcosahedronGeometry(i % 3 ? 0.075 : 0.05, 0),
      ["#ffb3c1", "#6fae58", "#94c46a"][i % 3]!,
    ).translate(Math.cos(a) * 0.19, 0.21 + (i % 3 ? 0 : 0.06), Math.sin(a) * 0.19);
  }),
  cyl(0.055, CLOCK_Y - 0.3, MINT, { pos: [0, (CLOCK_Y - 0.3) / 2, 0] }, 14),
  box(1.02, 0.56, 0.15, "#fff6e6", { pos: [0, CLOCK_Y, 0], round: 0.05 }),
  box(1.16, 0.05, 0.3, MINT, { pos: [0, CLOCK_Y + 0.31, 0] }),
]);

/** V14: 広場の 柱の 時計。黒い 画面に 白い 数字（字は text-canvas を 通す）。表と うらの 両方に 出す。 */
function PlazaClock({ time }: { time: string }) {
  const face = (rotY: number, z: number) => (
    <CanvasPanel
      width={0.92}
      height={0.46}
      ppm={360}
      position={[0, CLOCK_Y, z]}
      rotation={[0, rotY, 0]}
      emissive
      fontText={time}
      deps={[time]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#1f2530";
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, time, w / 2, h * 0.8, {
          size: h * 0.74,
          color: "#ffffff",
          align: "center",
        });
      }}
    />
  );
  return (
    <group position={CLOCK_POS}>
      <mesh geometry={CLOCK_GEO} material={FLAT} raycast={() => null} />
      {face(0, 0.085)}
      {face(Math.PI, -0.085)}
    </group>
  );
}

/** 入口の 左右の 花だん（office-design.tsx の tower）の 前の はし。6月は あじさいが 咲く。 */
const AJISAI_BEDS = [-1, 1].map((s) => ({
  from: 6.2 * s - 2.3,
  to: 6.2 * s + 2.3,
  y: 0.86,
  z: -8.62,
}));

/** 季節の 木（春は 桜と 散る 花びら・5月は 若葉・夏は 緑・秋は 紅葉・冬は 葉の 無い 木）。 */
const TREES: TreeAt[] = PLAZA_TREES.map(([x, , z], i) => ({
  kind: "sakura",
  p: [x, 0.45, z],
  r: i * 1.3,
  s: 1.4,
  // 広場の 外がわと おくの 木は、あらい 形で よい（近くへ 行くのは まん中の 道だけ）
  far: Math.abs(x) > 12 || z < 0,
}));
function PlazaTrees() {
  const season = useSceneSeason();
  return (
    <>
      <Foliage trees={TREES} />
      {season === "spring" && <PetalFall trees={PLAZA_TREES} />}
      {season === "summer" && <Ajisai beds={AJISAI_BEDS} />}
    </>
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

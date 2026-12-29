import { useFrame } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { ArtQuads, artTexture } from "@/factory/art";
import { SunRays, type Ray } from "@/factory/atmosphere";
import { DocBoard } from "@/factory/doc-board";
import { JpProp } from "@/factory/jp-props";
import { FLAT } from "@/factory/kit";
import { Plate } from "@/factory/plate";
import { SkyDome } from "@/factory/props";
import { carpetFloor, stoneFloor, tactile, WallPicture } from "@/factory/room-finish";
import {
  lampRect,
  Lit,
  PolishedFloor,
  trainBody,
  type CeilingPlan,
} from "@/factory/station-finish";
import { TownBackdrop } from "@/factory/town-backdrop";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  AISLE_X,
  boardFrame,
  DECK_ART,
  DOORS,
  flapGeometry,
  HO_BLOCKS,
  HO_LEN,
  HO_W,
  HO_WALK,
  homeGeometry,
  homeRoof,
  homeTrains,
  KA_BACK,
  KA_FRONT,
  KA_GATES,
  kaisatsuCeiling,
  kaisatsuWash,
  KA_H,
  KA_LAMPS,
  KA_VIEW,
  KA_W,
  KA_WALK,
  kaisatsuGeometry,
  MY_SEAT,
  NORIBA,
  NORIBA_ART,
  SEAT_ROWS,
  SEAT_X,
  seatZ,
  SH_BACK,
  SH_FRONT,
  SH_LEFT,
  SH_RIGHT,
  SH_WALK,
  shanaiGeometry,
  shanaiCeiling,
  TAKEN,
  ticketGeometry,
  TRAIN_X,
} from "@/stages/life/shinkansen-parts";
import { usePlay } from "@/stages/play-store";
import { pool } from "@/stages/travel-art/drawing";
import { Surface } from "@/stages/travel-art/surfaces";
import { lookOf } from "@/stages/stage2/compe-parts";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { Interactable } from "@/three/Interactable";
import type { V3 } from "@/three/layout";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";

/**
 * 東京へ 出張の 新幹線（docs/design/25_生活のステージ2.md §4）。改札・ホーム・車内。形は shinkansen-parts.ts。
 * 進むのに 要る 字（のりば・号車・席の 番号・切符）は 3D の 中に 書く（必ず守るルール10）。会社の しるしは 使わない。
 *
 * 台本との 約束:
 *   shin-kaisatsu … 地点 kaisatsu-mae／押せる 物 kaisatsu・kippu・noriba／アップ kippu-guchi・kippu-out／fx kippu-in・kippu-deru・kippu-toru
 *   shin-home …… 地点 home-mae・home-tokyo／押せる 物 door-11〜13／アップ keijiban・morimoto（東京の 場面 s04-tokyo では お客さまが 待つ）
 *   shin-shanai … 地点 tsuro・my-seat／押せる 物 seat-4E・seat-5E・seat-5A・deck／アップ mado・shanai／fx fuji
 */
const HENDY = lookOf("hendy");
const MORIMOTO = lookOf("morimoto");
const NAVY = "#1d3a6b";
const noHit = () => null;

/** 床の 絵（docs/design/28_画面の見た目の底上げ.md §5）。 */
const KA_FLOOR: [number, number, number, number] = [-KA_W / 2, KA_BACK, KA_W / 2, KA_VIEW];
const kaFloor = stoneFloor(KA_FLOOR, {
  a: "#ebe2d6",
  b: "#dfd3c6",
  step: 0.8,
  marks: (ctx) => {
    // のりばの 階段から さす 外の 光と、旅の 絵を てらす 明かり
    pool(ctx, 0, KA_BACK + 1, 2.2, 3.4, "#fffbeae0");
    pool(ctx, 3.2, KA_BACK + 0.5, 2.1, 1.4, "#ffdba0a0");
    tactile(ctx, -1.3, KA_BACK + 0.4, KA_VIEW);
  },
});
/** 天井の 明かりの 図（床に うつる）。 */
const KA_PLAN: CeilingPlan = {
  extent: KA_FLOOR,
  h: KA_H,
  sky: "#efe2cb",
  draw: (ctx) => {
    const mid = (KA_BACK + KA_VIEW) / 2;
    for (const x of KA_LAMPS) {
      lampRect(ctx, x, mid, 2.3, 20, "#4c4231");
      lampRect(ctx, x, mid, 0.32, 20, "#fff4da");
    }
  },
};
/** ホーム: 屋根の うらの 明かりと、屋根の 外の 明るい 空。 */
const HO_PLAN: CeilingPlan = {
  extent: [-3.4, -30, 12, 14],
  h: 3.5,
  sky: "#dfeefa",
  draw: (ctx) => {
    ctx.fillStyle = "#33291c";
    ctx.fillRect(-3.4, -30, 6.8, 44);
    const g = ctx.createLinearGradient(3.2, 0, 7, 0);
    g.addColorStop(0, "#8fb4cf");
    g.addColorStop(1, "#cfe6f5");
    ctx.fillStyle = g;
    ctx.fillRect(3.3, -30, 9, 44);
    for (let z = -30.6; z < 14; z += 3) lampRect(ctx, 0.1, z + 0.1, 0.3, 2.5, "#fffdf4");
  },
};
const HO_FLOOR: [number, number, number, number] = [-3.1, -16, 3.2, 14];
const hoFloor = stoneFloor(HO_FLOOR, {
  a: "#dcd3c8",
  b: "#cec3b7",
  step: 0.7,
  marks: (ctx) => {
    // 右の 屋根の すき間から さす 朝の 日。柱の 所は ななめの かげに なる
    ctx.save();
    ctx.transform(1, 0, -0.5, 1, 0, 0);
    for (let z = -17; z < 18; z += 5) {
      const g = ctx.createLinearGradient(0.7, 0, 3.6, 0);
      g.addColorStop(0, "#fff1cc00");
      g.addColorStop(0.3, "#fff1cc9c");
      g.addColorStop(1, "#fff6dcc8");
      ctx.fillStyle = g;
      ctx.fillRect(0.7, z + 0.22, 3.6, 4.56);
    }
    ctx.restore();
    tactile(ctx, -2.35, -16, 14, 0.42);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-3.02, -16, 0.13, 30);
  },
});
const SH_FLOOR: [number, number, number, number] = [SH_LEFT, SH_FRONT, SH_RIGHT, SH_BACK];
const shFloor = carpetFloor(SH_FLOOR, {
  a: "#b7a59f",
  b: "#a99690",
  marks: (ctx) => {
    // 通路の じゅうたん（青に 金の 線）
    ctx.fillStyle = "#4d6f9f";
    ctx.fillRect(AISLE_X - 0.25, SH_FRONT, 0.5, SH_BACK - SH_FRONT);
    ctx.fillStyle = "#e3c98d";
    for (const d of [-0.225, 0.205]) ctx.fillRect(AISLE_X + d, SH_FRONT, 0.02, SH_BACK - SH_FRONT);
    ctx.fillStyle = "#6a8cbb";
    for (let z = SH_FRONT + 0.1; z < SH_BACK; z += 0.3)
      for (const d of [-0.1, 0.1]) {
        ctx.beginPath();
        ctx.arc(AISLE_X + d, z + (d > 0 ? 0.15 : 0), 0.045, 0, Math.PI * 2);
        ctx.fill();
      }
  },
});

function Person({
  look,
  pos,
  yaw,
  motion = "idle",
  phase = 0,
  expression,
}: {
  look: ReturnType<typeof lookOf>;
  pos: V3;
  yaw: number;
  motion?: ChibiMotion;
  phase?: number;
  expression?: "happy";
}) {
  return (
    <group position={pos} rotation={[0, yaw, 0]}>
      <Suspense fallback={null}>
        <Chibi config={look} motion={motion} phase={phase} expression={expression} />
      </Suspense>
    </group>
  );
}

/** 場面の 光。kaisatsu = 上の 明かり／home = 右の 上の 朝の 日／shanai = 左の 窓からの 日。 */
const LIGHT = {
  kaisatsu: {
    sky: "#eef2f6",
    hemi: ["#fffaf2", "#f8ecdc", 2.2],
    sun: [0.5, 7.4, 5],
    k: 2.05,
    tint: "#fff1da",
  },
  home: {
    sky: "#bfe3f5",
    hemi: ["#e4f3ff", "#f0e4da", 2.12],
    sun: [6, 9, 5],
    k: 2.6,
    tint: "#fff0d0",
  },
  shanai: {
    sky: "#e9eef2",
    hemi: ["#fbfaff", "#f0e6e2", 2.05],
    sun: [-5, 6, 3],
    k: 2.3,
    tint: "#fff0d2",
  },
} as const;
function Light({ at }: { at: keyof typeof LIGHT }) {
  const { sky, hemi, sun, k, tint } = LIGHT[at];
  return (
    <>
      <hemisphereLight args={[hemi[0], hemi[1], hemi[2]]} />
      <directionalLight position={[sun[0], sun[1], sun[2]]} intensity={k} color={tint} />
      <ambientLight intensity={0.52} color="#f4f0fa" />
      <color attach="background" args={[sky]} />
    </>
  );
}

/** はじめに 1回だけ 作る 形（画面を 出る ときに 捨てる）。 */
function useGeo(make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const [g] = useState(make);
  useEffect(() => () => g.dispose(), [g]);
  return g;
}

const hit = <meshBasicMaterial transparent opacity={0} depthWrite={false} />;

/** 改札機の とびら（まん中は 切符を 入れる までは 閉じて いる）。 */
function GateFlaps({ open }: { open: boolean }) {
  const flap = useGeo(flapGeometry);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#f59d92",
        roughness: 0.4,
        transparent: true,
        opacity: 0.86,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return KA_GATES.slice(0, 3).map((x, i) =>
    [0.36, 0.94].map((d, k) => (
      <mesh
        key={`${x}-${k}`}
        geometry={flap}
        material={mat}
        // 開く ときは 改札機の 中へ 入る
        position={[x + d + (open && i === 1 ? (k ? 0.31 : -0.31) : 0), 0.62, -0.5]}
        raycast={noHit}
      />
    )),
  );
}

/** 新幹線の 改札。 */
export function ShinKaisatsuScene() {
  useSceneLayout({
    anchors: { "kaisatsu-mae": { pos: [0.2, 0, 3.0], yaw: Math.PI } },
    walk: KA_WALK,
    shots: {
      "kippu-guchi": { pos: [0.1, 1.75, 1.75], look: [0.6, 1.0, 0.55], fov: 44 },
      "kippu-out": { pos: [0.1, 1.72, -1.85], look: [0.62, 1.02, -0.7], fov: 42 },
    },
    camera: { mode: "follow", distance: 3.6, height: 2.2 },
    bounds: { minX: -4.8, maxX: 4.8, minZ: KA_BACK + 0.4, maxZ: KA_FRONT + 1.6, maxY: 3.1 },
    showPlayer: true,
  });
  const [step, setStep] = useState<"none" | "in" | "out" | "taken">("none");
  useEffect(
    () =>
      onFx((id) => {
        if (id === "kippu-in") setStep("in");
        if (id === "kippu-deru") setStep("out");
        if (id === "kippu-toru") setStep("taken");
      }),
    [],
  );
  const waiting = usePlay((s) => s.waitingFor);
  const talking = usePlay((s) => s.line?.who === "hendy");
  const room = useGeo(kaisatsuGeometry);
  const low = useSettings((st) => st.quality) === "low";
  const ceiling = useCallback(() => kaisatsuCeiling(low), [low]);
  const ticket = useGeo(ticketGeometry);
  const gx = KA_GATES[2];
  return (
    <>
      <Light at="kaisatsu" />
      <mesh geometry={room} material={FLAT} />
      <PolishedFloor extent={KA_FLOOR} y={0.003} draw={kaFloor} plan={KA_PLAN} />
      <group position={[0, 0, (KA_BACK + KA_VIEW) / 2]}>
        <Lit make={ceiling} />
      </group>
      <Lit make={kaisatsuWash} haze />
      <ArtQuads name="shin-noriba" items={NORIBA_ART} />
      {/* 旅の 絵（日本の 景色） */}
      <WallPicture
        src="jiko/place-fuji.webp"
        w={2.5}
        h={1.3}
        crop={[0, 0.2, 1]}
        position={[3.15, 1.85, KA_BACK + 0.04]}
      />
      <WallPicture
        src="posters/osaka.webp"
        w={0.78}
        h={1.04}
        position={[-4.94, 1.85, -1.1]}
        yaw={Math.PI / 2}
      />
      <WallPicture
        src="posters/ginkgo.webp"
        w={0.78}
        h={1.04}
        position={[-4.94, 1.85, 0.2]}
        yaw={Math.PI / 2}
      />
      <WallPicture
        src="jiko/place-kyoto.webp"
        w={1.3}
        h={1.05}
        crop={[0.04, 0.08, 0.92]}
        position={[4.94, 1.9, 3.0]}
        yaw={-Math.PI / 2}
      />
      <WalkSurface size={[KA_W, KA_FRONT - KA_BACK]} center={[0, (KA_FRONT + KA_BACK) / 2]} />
      <Plate
        text={t("shucho.kaisatsu")}
        w={3.0}
        h={0.5}
        pos={[0, 2.85, -0.3]}
        bg={NAVY}
        doubleSide
      />
      <Plate text={t("shucho.noriba")} w={2.4} h={0.46} pos={[0, 2.42, KA_BACK + 0.42]} bg={NAVY} />
      <DocBoard
        id="shucho-hassha"
        width={2.3}
        height={1.1}
        ppm={380}
        position={[-3.3, 1.9, KA_BACK + 0.03]}
        emissive
      />
      <GateFlaps open={step !== "none"} />
      <Interactable
        id="kaisatsu"
        approach={[0.1, 1.5]}
        marker={[gx, 1.5, 0.7]}
        disabled={waiting !== "click:kaisatsu"}
      >
        <mesh position={[gx, 0.6, 0.6]}>
          <boxGeometry args={[0.5, 1.2, 0.9]} />
          {hit}
        </mesh>
      </Interactable>
      {/* 切符 2枚（重ねて 入れる → 反対側から 出る） */}
      {step === "in" &&
        [0, 1].map((k) => (
          <mesh
            key={k}
            geometry={ticket}
            material={FLAT}
            position={[gx + k * 0.012, 1.022 + k * 0.008, 0.72 + k * 0.016]}
            scale={1.5}
            raycast={noHit}
          />
        ))}
      <Interactable
        id="kippu"
        approach={[0.05, -1.25]}
        marker={[gx, 1.45, -0.72]}
        disabled={waiting !== "click:kippu"}
      >
        {step === "out" &&
          [0, 1].map((k) => (
            <mesh
              key={k}
              geometry={ticket}
              material={FLAT}
              position={[gx + k * 0.02, 1.06 + k * 0.01, -0.74 - k * 0.03]}
              rotation={[0.9, 0, 0]}
              scale={1.6}
            />
          ))}
        <mesh position={[gx, 1.0, -0.7]}>
          <boxGeometry args={[0.45, 0.5, 0.6]} />
          {hit}
        </mesh>
      </Interactable>
      <WordSpot
        word="kaisatsu"
        position={[0, 2.85, -0.27]}
        size={[3, 0.5]}
        marker={[1.75, 2.85, -0.25]}
      />
      <WhySpot why="shucho-nimai" position={[-1.95, 1.3, 0.6]} size={[0.3, 0.4, 0.5]} />
      <Interactable
        id="noriba"
        approach={[0, -3.8]}
        marker={[0, 1.7, NORIBA[2]]}
        disabled={waiting !== "click:noriba"}
      >
        <mesh position={[0, 1.0, NORIBA[2]]}>
          <boxGeometry args={[2.5, 2, 0.6]} />
          {hit}
        </mesh>
      </Interactable>
      <Person look={HENDY} pos={[-1.0, 0, 2.6]} yaw={0.9} motion={talking ? "talking" : "idle"} />
      <JpProp url="station/vending-pair" position={[4.55, 0, -2.6]} rotationY={-Math.PI / 2} />
      <JpProp url="station/map-board" position={[-4.55, 0, 2.5]} rotationY={Math.PI / 2} />
      <Person look={npcLook(5, "suit")} pos={[2.6, 0, -2.8]} yaw={2.6} phase={0.8} />
      <Person look={npcLook(10, "casual")} pos={[-3.4, 0, -2.4]} yaw={3.0} phase={1.6} />
      <Person look={npcLook(7, "casual")} pos={[3.7, 0, 2.2]} yaw={3.4} phase={2.2} />
      <Ready />
    </>
  );
}

/** 新幹線の ホーム（新大阪。s04-tokyo では 東京）。 */
export function ShinHomeScene() {
  const tokyo = usePlay((s) => s.sectionId === "s04-tokyo");
  useSceneLayout({
    anchors: {
      "home-mae": { pos: [-0.4, 0, 8.3], yaw: Math.PI },
      "home-tokyo": { pos: [0.1, 0, 2.9], yaw: Math.PI },
    },
    walk: HO_WALK,
    blocks: HO_BLOCKS,
    shots: {
      keijiban: { pos: [0.9, 1.75, 6.4], look: [1.2, 2.25, 3.0], fov: 46 },
      morimoto: { pos: [0.6, 1.4, 2.35], look: [0.02, 0.62, 0.5], fov: 48 },
    },
    camera: { mode: "follow", distance: 3.8, height: 2.1 },
    bounds: { minX: -2.9, maxX: 3.0, minZ: -11, maxZ: 12, maxY: 3.1 },
    showPlayer: true,
  });
  const who = usePlay((s) => s.line?.who);
  const waiting = usePlay((s) => s.waitingFor);
  const geo = useGeo(homeGeometry);
  const trains = useGeo(homeTrains);
  const board = useGeo(boardFrame);
  const doorOn = waiting?.startsWith("click:door-") ?? false;
  return (
    <>
      <Light at="home" />
      <SkyDome />
      {/* 高い ホームから 見る 町 */}
      <TownBackdrop
        kind="city"
        y={-11}
        near={34}
        far={96}
        landmark="tower"
        landmarkAt={tokyo ? 330 : 40}
        ground="#d5d6c8"
        seed={tokyo ? 14 : 8}
      />
      <mesh geometry={geo} material={FLAT} />
      <ArtQuads name="shin-deck" items={DECK_ART} />
      <mesh geometry={trains} material={trainBody(false, 2.14)} />
      <PolishedFloor extent={HO_FLOOR} y={0.003} draw={hoFloor} plan={HO_PLAN} />
      <Lit make={homeRoof} />
      <WalkSurface size={[HO_W, HO_LEN]} center={[0.1, 0]} />
      <Plate
        text={t(tokyo ? "shucho.eki.tokyo" : "shucho.eki.osaka")}
        w={2.0}
        h={0.62}
        pos={[3.18, 1.75, tokyo ? 0.4 : -0.6]}
        yaw={-Math.PI / 2}
        bg={NAVY}
      />
      {tokyo && (
        <Plate
          text={t("shucho.eki.tokyo")}
          w={1.7}
          h={0.52}
          pos={[0.2, 2.45, -1.6]}
          bg={NAVY}
          doubleSide
        />
      )}
      {!tokyo && <mesh geometry={board} material={FLAT} raycast={noHit} />}
      {!tokyo && (
        <DocBoard
          id="shucho-hassha"
          width={2.4}
          height={0.95}
          ppm={420}
          position={[1.25, 2.35, 3.08]}
          emissive
        />
      )}
      {DOORS.map(({ no, z }) => (
        <group key={no}>
          {/* 号車の 札（車体・上から さがる 札・床） */}
          <Plate
            text={`${no}${t("shucho.gosha")}`}
            w={0.8}
            h={0.34}
            pos={[TRAIN_X + 0.03, 1.95, z + 1.1]}
            yaw={Math.PI / 2}
            bg="#1f4fa3"
          />
          {!tokyo && (
            <Plate
              text={`${no}${t("shucho.gosha")}`}
              w={1.1}
              h={0.42}
              pos={[-1.55, 2.5, z]}
              bg={NAVY}
              doubleSide
            />
          )}
          <Interactable
            id={`door-${no}`}
            approach={[-2.1, z]}
            marker={[TRAIN_X + 0.35, 1.75, z]}
            disabled={!doorOn}
          >
            <mesh position={[TRAIN_X + 0.1, 1.0, z]}>
              <boxGeometry args={[0.4, 2.1, 1.1]} />
              {hit}
            </mesh>
          </Interactable>
        </group>
      ))}
      {!tokyo && (
        <WordSpot
          word="gosha"
          position={[-1.55, 2.5, 6.05]}
          size={[1.1, 0.42]}
          marker={[-0.85, 2.55, 6.05]}
        />
      )}
      <JpProp url="station/bench" position={[1.7, 0, 3.4]} rotationY={-Math.PI / 2} />
      <JpProp url="station/vending-pair" position={[2.75, 0, -5.4]} rotationY={-Math.PI / 2} />
      <WhySpot why="shucho-fuji" position={[3.1, 1.7, -3]} size={[0.2, 0.8, 0.8]} />
      {tokyo ? (
        <Person
          look={MORIMOTO}
          pos={[0.05, 0, 0.6]}
          yaw={0.1}
          motion={who === "morimoto" ? "talking" : "idle"}
        />
      ) : (
        <>
          <Person look={npcLook(6, "suit")} pos={[-1.75, 0, 5.6]} yaw={-Math.PI / 2} />
          <Person
            look={npcLook(11, "casual")}
            pos={[-1.75, 0, -5.9]}
            yaw={-Math.PI / 2}
            phase={1}
          />
        </>
      )}
      <Person
        look={HENDY}
        pos={tokyo ? [-1.0, 0, 1.7] : [0.75, 0, 7.4]}
        yaw={tokyo ? 2.4 : -0.6}
        motion={who === "hendy" ? "talking" : "idle"}
        phase={0.5}
      />
      <Ready />
    </>
  );
}

const PASSENGERS = TAKEN.map((s, i) => ({
  row: Number(s[0]),
  x: SEAT_X[s[1]!]!,
  look: npcLook(i * 3 + 2, i % 2 ? "casual" : "suit"),
}));

/** 左の 窓から さす 光（席の 前の あいだ → 通路の 床）。 */
const SHANAI_RAYS: readonly Ray[] = [3, 4, 5, 6, 7].map((r) => ({
  from: [SH_LEFT + 0.03, 1.15, seatZ(r) - 0.14],
  to: [0.55, 0.15, seatZ(r) - 0.14],
  width: 0.5,
}));

/** 窓の 外。里と 海は ゆっくり 流れる。富士山は 自分の 席の 窓で 止まる（絵の 横 64% の 所）。 */
const OUT_Y = 1.0;
const OUT_SIZE: [number, number] = [9, 1.125];
const OUT_LEFT = [
  {
    at: [SH_LEFT - 0.35, OUT_Y, (SH_BACK + SH_FRONT) / 2] as V3,
    size: OUT_SIZE,
    yaw: Math.PI / 2,
  },
];
const OUT_RIGHT = [
  {
    at: [SH_RIGHT + 0.35, OUT_Y, (SH_BACK + SH_FRONT) / 2] as V3,
    size: OUT_SIZE,
    yaw: -Math.PI / 2,
  },
];
function OutsideView({ fuji }: { fuji: boolean }) {
  const still = useMemo(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);
  const [sato, umi] = useMemo(() => {
    const list = [artTexture("shin-view-sato"), artTexture("shin-view-coast")] as const;
    list.forEach((m) => (m.wrapS = THREE.RepeatWrapping));
    // 富士山の 絵は、はじめから 読んで おく（出る ときに 待たない）
    artTexture("shin-view-fuji");
    return list;
  }, []);
  useFrame((_, dt) => {
    if (still) return;
    const d = Math.min(dt, 0.1) * 0.022;
    sato.offset.x = (sato.offset.x + d) % 1;
    umi.offset.x = (umi.offset.x - d) % 1;
  });
  return (
    <>
      <ArtQuads name={fuji ? "shin-view-fuji" : "shin-view-sato"} items={OUT_LEFT} />
      <ArtQuads name="shin-view-coast" items={OUT_RIGHT} />
    </>
  );
}

/** 新幹線の 車内（12号車。左が D・E 席、右が A・B・C 席）。 */
export function ShinShanaiScene() {
  const myX = SEAT_X[MY_SEAT[1]!]!;
  const z5 = seatZ(5);
  useSceneLayout({
    anchors: {
      tsuro: { pos: [AISLE_X, 0, 2.7], yaw: Math.PI },
      "my-seat": { pos: [myX, 0.02, z5 + 0.05], yaw: Math.PI },
    },
    walk: SH_WALK,
    shots: {
      // 自分の 席から 左の 窓（富士山の 方）
      mado: { pos: [-0.6, 1.3, z5 - 0.95], look: [-3, 1.08, z5 - 1.08], fov: 42 },
      // 席に すわって いる 2人（前から 見る）
      shanai: { pos: [-0.25, 1.62, z5 - 1.9], look: [-0.95, 0.75, z5 + 0.2], fov: 50 },
    },
    camera: { mode: "follow", distance: 2.3, height: 1.95 },
    bounds: { minX: -1.2, maxX: 1.1, minZ: SH_FRONT + 0.3, maxZ: SH_BACK - 0.25, maxY: 2.2 },
    showPlayer: true,
    // 席が すぐ 横なので、通路の 少し 前・席の 背より 上に 浮かぶ
    companionAt: [0.1, 1.12, 0.85],
  });
  const [fuji, setFuji] = useState(false);
  const mado = usePlay((s) => s.focus === "mado");
  useEffect(() => onFx((id) => id === "fuji" && setFuji(true)), []);
  const waiting = usePlay((s) => s.waitingFor);
  const talking = usePlay((s) => s.line?.who === "hendy");
  const geo = useGeo(shanaiGeometry);
  const seatOn = waiting?.startsWith("click:seat-") ?? false;
  const mid = (SH_BACK + SH_FRONT) / 2;
  return (
    <>
      <Light at="shanai" />
      <mesh geometry={geo} material={FLAT} />
      <Surface extent={SH_FLOOR} y={0.003} draw={shFloor} />
      <Lit make={shanaiCeiling} />
      {/* 左の 窓から さす 朝の 光。窓の 富士山の アップでは、山に かかるので 出さない */}
      {!mado && <SunRays rays={SHANAI_RAYS} color="#ffe2a6" strength={0.2} slats={1} />}
      <WalkSurface size={[0.5, SH_BACK - SH_FRONT]} center={[AISLE_X, mid]} />
      {/* 窓の 外（左は 里の 山、右は 海） */}
      <OutsideView fuji={fuji} />
      {/* 席の 札（列の 数字と 字）。通路から 読める 向き */}
      {SEAT_ROWS.map((r) => (
        <group key={r}>
          <Plate
            text={`${r}  ${t("shucho.de")}`}
            w={0.36}
            h={0.13}
            pos={[-1.2, 1.535, seatZ(r) + 0.1]}
            yaw={0.35}
            bg={NAVY}
            ppm={700}
          />
          <Plate
            text={`${r}  ${t("shucho.abc")}`}
            w={0.4}
            h={0.13}
            pos={[1.03, 1.535, seatZ(r) + 0.1]}
            yaw={-0.35}
            bg={NAVY}
            ppm={700}
          />
        </group>
      ))}
      {(["4E", "5E", "5A"] as const).map((s) => {
        const x = SEAT_X[s[1]!]!;
        const z = seatZ(Number(s[0]));
        return (
          <Interactable
            key={s}
            id={`seat-${s}`}
            approach={[AISLE_X, z + 0.2]}
            marker={[x, 1.22, z + 0.2]}
            disabled={!seatOn}
          >
            <mesh position={[x, 0.65, z + 0.1]}>
              <boxGeometry args={[0.42, 0.9, 0.55]} />
              {hit}
            </mesh>
          </Interactable>
        );
      })}
      <WordSpot
        word="madogawa"
        position={[-1.22, 1.52, seatZ(6) + 0.12]}
        size={[0.42, 0.15]}
        markerUp={0.1}
      />
      <Interactable
        id="deck"
        approach={[AISLE_X, 3.4]}
        marker={[AISLE_X, 1.5, SH_BACK - 0.2]}
        disabled={waiting !== "click:deck"}
      >
        <mesh position={[AISLE_X, 0.95, SH_BACK - 0.1]}>
          <boxGeometry args={[0.8, 1.9, 0.2]} />
          {hit}
        </mesh>
      </Interactable>
      {[SH_FRONT + 0.11, SH_BACK - 0.11].map((z, i) => (
        <Plate
          key={z}
          text={t("shucho.deck")}
          w={0.62}
          h={0.18}
          pos={[AISLE_X, 1.86, z]}
          yaw={i ? Math.PI : 0}
          bg={NAVY}
          ppm={600}
        />
      ))}
      {PASSENGERS.map((p, i) => (
        <Person
          key={i}
          look={p.look}
          pos={[p.x, 0.06, seatZ(p.row) + 0.05]}
          yaw={Math.PI}
          motion="sitting"
          phase={i}
        />
      ))}
      <Person
        look={HENDY}
        pos={[SEAT_X.D!, 0.06, z5 + 0.05]}
        yaw={Math.PI}
        motion="sitting"
        expression={talking ? "happy" : undefined}
      />
      <Ready />
    </>
  );
}

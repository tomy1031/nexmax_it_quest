import { Suspense, useEffect, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { DocBoard } from "@/factory/doc-board";
import { JpProp } from "@/factory/jp-props";
import { FLAT } from "@/factory/kit";
import { Plate } from "@/factory/plate";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  AISLE_X,
  DOORS,
  HO_BLOCKS,
  HO_LEN,
  HO_W,
  HO_WALK,
  homeGeometry,
  KA_BACK,
  KA_FRONT,
  KA_GATES,
  KA_W,
  KA_WALK,
  kaisatsuGeometry,
  MY_SEAT,
  NORIBA,
  SEAT_ROWS,
  SEAT_X,
  seatZ,
  SH_BACK,
  SH_FRONT,
  SH_LEFT,
  SH_RIGHT,
  SH_WALK,
  shanaiGeometry,
  TAKEN,
  ticketGeometry,
  TRAIN_X,
} from "@/stages/life/shinkansen-parts";
import { usePlay } from "@/stages/play-store";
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

function Light({ sky }: { sky: string }) {
  return (
    <>
      <hemisphereLight args={["#ffffff", "#c9ced6", 1.75]} />
      <directionalLight position={[3, 8, 4]} intensity={0.9} />
      <ambientLight intensity={0.4} />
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
  const ticket = useGeo(ticketGeometry);
  const gx = KA_GATES[2];
  return (
    <>
      <Light sky="#eef2f6" />
      <mesh geometry={room} material={FLAT} />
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
      {/* 改札機の とびら（切符を 入れる までは 閉じて いる） */}
      {KA_GATES.slice(0, 3).map((x, i) => {
        const open = i === 1 && step !== "none";
        return [0.17, 1.13].map((d, k) => (
          <mesh
            key={`${x}-${k}`}
            position={[x + d + (open ? (k ? 0.04 : -0.04) : k ? -0.2 : 0.2), 0.62, -0.5]}
            raycast={noHit}
          >
            <boxGeometry args={[open ? 0.04 : 0.4, 0.42, 0.05]} />
            <meshStandardMaterial color="#e0564a" />
          </mesh>
        ));
      })}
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
  const doorOn = waiting?.startsWith("click:door-") ?? false;
  return (
    <>
      <Light sky="#bfe3f5" />
      <mesh geometry={geo} material={FLAT} />
      <WalkSurface size={[HO_W, HO_LEN]} center={[0.1, 0]} />
      <Plate
        text={t(tokyo ? "shucho.eki.tokyo" : "shucho.eki.osaka")}
        w={2.0}
        h={0.62}
        pos={[3.18, 1.75, tokyo ? 0.4 : 5]}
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
  });
  const [fuji, setFuji] = useState(false);
  useEffect(() => onFx((id) => id === "fuji" && setFuji(true)), []);
  const waiting = usePlay((s) => s.waitingFor);
  const talking = usePlay((s) => s.line?.who === "hendy");
  const geo = useGeo(shanaiGeometry);
  const seatOn = waiting?.startsWith("click:seat-") ?? false;
  const mid = (SH_BACK + SH_FRONT) / 2;
  return (
    <>
      <Light sky="#e9eef2" />
      <mesh geometry={geo} material={FLAT} />
      <WalkSurface size={[0.5, SH_BACK - SH_FRONT]} center={[AISLE_X, mid]} />
      {/* 窓の 外（左は 山、右は 海） */}
      <CanvasPanel
        key={fuji ? "fuji" : "hatake"}
        width={9}
        height={1.5}
        ppm={150}
        position={[SH_LEFT - 0.35, 1.15, mid]}
        rotation={[0, Math.PI / 2, 0]}
        emissive
        draw={(ctx, w, h) => drawOutside(ctx, w, h, fuji ? "fuji" : "yama")}
      />
      <CanvasPanel
        width={9}
        height={1.5}
        ppm={110}
        position={[SH_RIGHT + 0.35, 1.15, mid]}
        rotation={[0, -Math.PI / 2, 0]}
        emissive
        draw={(ctx, w, h) => drawOutside(ctx, w, h, "umi")}
      />
      {/* 席の 札（列の 数字と 字）。通路から 読める 向き */}
      {SEAT_ROWS.map((r) => (
        <group key={r}>
          <Plate
            text={`${r}  ${t("shucho.de")}`}
            w={0.42}
            h={0.15}
            pos={[-1.22, 1.52, seatZ(r) + 0.1]}
            yaw={0.35}
            bg={NAVY}
            ppm={700}
          />
          <Plate
            text={`${r}  ${t("shucho.abc")}`}
            w={0.5}
            h={0.15}
            pos={[1.0, 1.52, seatZ(r) + 0.1]}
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
      {[SH_FRONT + 0.07, SH_BACK - 0.07].map((z, i) => (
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

/** 窓の 外（空・山か 海・畑）。fuji = 富士山が 見える。 */
function drawOutside(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: "yama" | "fuji" | "umi",
) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#69b9ee");
  g.addColorStop(0.7, "#d9f1fc");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  if (kind === "umi") {
    ctx.fillStyle = "#3f8fc8";
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    ctx.fillStyle = "#7fc0a0";
    ctx.fillRect(0, h * 0.86, w, h * 0.14);
    return;
  }
  // 富士山（自分の 席の 窓の 所）
  if (kind === "fuji") {
    // 大きさの もと（窓 1つに 山 1つが 入る）
    const s = h * 0.56;
    const cx = w * 0.638;
    const base = h * 0.77;
    const top = base - s * 0.62;
    const half = s * 1.05;
    ctx.fillStyle = "#5f7fae";
    ctx.beginPath();
    ctx.moveTo(cx - half, base);
    ctx.quadraticCurveTo(cx - half * 0.35, base - s * 0.14, cx - s * 0.1, top);
    ctx.lineTo(cx + s * 0.1, top);
    ctx.quadraticCurveTo(cx + half * 0.35, base - s * 0.14, cx + half, base);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.1, top);
    ctx.lineTo(cx + s * 0.1, top);
    ctx.lineTo(cx + s * 0.245, top + s * 0.2);
    ctx.lineTo(cx + s * 0.13, top + s * 0.14);
    ctx.lineTo(cx + s * 0.03, top + s * 0.21);
    ctx.lineTo(cx - s * 0.08, top + s * 0.13);
    ctx.lineTo(cx - s * 0.245, top + s * 0.2);
    ctx.fill();
  }
  for (let i = 0; i < 16; i += 1) {
    ctx.fillStyle = i % 2 ? "#6fae7a" : "#86bf87";
    ctx.beginPath();
    ctx.ellipse((i / 15) * w, h * 0.8, w * 0.06, h * (0.06 + (i % 3) * 0.025), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#a9cf86";
  ctx.fillRect(0, h * 0.8, w, h * 0.2);
}

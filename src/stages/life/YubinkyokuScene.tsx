import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { DocBoard } from "@/factory/doc-board";
import { PartsArt } from "@/factory/art-parts";
import { FLAT } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { ShopOutside } from "@/factory/shop-street";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { stoneFloor, WallPicture } from "@/factory/room-finish";
import { Surface } from "@/stages/travel-art/surfaces";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import { EmsLabel } from "@/stages/life/EmsHome";
import { HONNIN_SHOTS, HonninParts } from "@/stages/life/HonninParts";
import { HangSign } from "@/stages/life/KuyakushoScene";
import {
  closedBoxGeometry,
  dividerGeometry,
  HAKARI,
  PO_BACK,
  PO_BLOCKS,
  PO_BLUE,
  PO_CLERK_Y,
  PO_CLERK_Z,
  PO_COUNTER_Y,
  PO_DOOR_X,
  PO_FRONT,
  PO_RED,
  PO_W,
  PO_WALK,
  PO_WALL,
  PO_WINDOWS,
  postOfficeGeometry,
} from "@/stages/life/yubinkyoku-parts";
import { usePlay } from "@/stages/play-store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { Interactable } from "@/three/Interactable";
import type { Rect, V3 } from "@/three/layout";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";

/**
 * 郵便局の 中（国際郵便を 送る。docs/design/25_生活のステージ2.md §4）。形は yubinkyoku-parts.ts。
 * 進むのに 要る 字（窓口の 札・はかりの 重さ・ねだんの 表・番号の 紙）は 3D の 中に 書く（必ず守るルール10）。
 * 実在の 会社の しるしは 使わず、「郵便局」の 字だけに する。
 *
 * 台本との 約束:
 *   地点: door・madoguchi／アップ: madoguchi・hakari・hikae／押せる 物: madoguchi-1〜3・door-out
 * 不在票の ステージの 本人限定受取（s05）でも 使う。窓口の 札を かえ、国際郵便の 小物の 代わりに HonninParts.tsx を 出す。
 *   演出（fx）: put-box（箱を はかりに のせる）・hikae（番号の 紙が 出る）
 */
const CLERK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#3a2a22",
  hairStyle: "tucked",
  height: 160,
  eyes: "softRound",
  suit: "#39506e",
  shirt: "#ffffff",
  tie: "#a3352c",
  pants: "#39506e",
  bag: false,
  eyebrow: "gentle",
  glasses: true,
  glassesStyle: "round",
  glassesColor: "#5a3a2a",
  suitNeck: "scarf",
  bagStyle: "none",
} as AvatarConfig;

const W2 = PO_WINDOWS[1];
const STAND: V3 = [W2, 0, -1.45];
const OTHERS: { look: AvatarConfig; pos: V3; yaw: number; motion: ChibiMotion }[] = [
  {
    look: { ...npcLook(3, "suit"), bag: false },
    pos: [-3.0, PO_CLERK_Y, PO_CLERK_Z],
    yaw: 0,
    motion: "idle",
  },
  {
    look: { ...npcLook(8, "suit"), bag: false },
    pos: [2.2, PO_CLERK_Y, PO_CLERK_Z],
    yaw: 0,
    motion: "idle",
  },
  { look: npcLook(4, "casual"), pos: [-3.0, 0, -1.4], yaw: Math.PI, motion: "talking" },
  { look: npcLook(12, "casual"), pos: [-1.35, 0, 1.6], yaw: Math.PI, motion: "sitting" },
  { look: npcLook(9, "suit"), pos: [-3.45, 0, 1.3], yaw: -Math.PI / 2, motion: "idle" },
];
const BLOCKS: Rect[] = [
  ...PO_BLOCKS,
  ...OTHERS.slice(2).map(({ pos: [x, , z] }) => ({
    minX: x - 0.25,
    maxX: x + 0.25,
    minZ: z - 0.25,
    maxZ: z + 0.25,
  })),
];
const SIGNS: { k: UiKey; bg: string }[] = [
  { k: "ems.w1", bg: "#4d6b57" },
  { k: "ems.w2", bg: PO_RED },
  { k: "ems.w3", bg: PO_BLUE },
];
/** 石の 床と、入口から 窓口への 赤い 線。 */
const FLOOR: [number, number, number, number] = [-PO_W / 2, PO_BACK, PO_W / 2, PO_FRONT];
const PO_LAMPS: [number, number][] = [
  [-2.8, 0.7],
  [0, 0.7],
  [2.8, 0.7],
  [-2.8, -1.5],
  [0, -1.5],
  [2.8, -1.5],
];
const floor = stoneFloor(FLOOR, {
  a: "#f3ecdf",
  b: "#e9dfcf",
  step: 0.6,
  lamps: PO_LAMPS,
  marks: (ctx) => {
    ctx.fillStyle = "#d9695e";
    ctx.fillRect(-0.46, -1.5, 0.12, 3.6);
    ctx.fillStyle = "#f4b3a8";
    ctx.fillRect(-0.43, -1.5, 0.02, 3.6);
    // 入口の マット
    ctx.fillStyle = "#7a4a44";
    ctx.fillRect(2.15, 2.75, 1.7, 0.75);
    ctx.fillStyle = "#96605a";
    for (let k = 0; k < 9; k += 1) ctx.fillRect(2.24 + k * 0.175, 2.82, 0.09, 0.61);
  },
});

/** 本人限定受取（不在票の ステージ）の 札。 */
const SIGNS_HONNIN: typeof SIGNS = [
  { k: "ems.w1", bg: "#4d6b57" },
  { k: "honnin.w2", bg: PO_RED },
  { k: "honnin.w3", bg: PO_BLUE },
];
const HIKAE: V3 = [W2 - 0.38, PO_COUNTER_Y + 0.004, -2.16];

/** 植木（待つ 所の 横）。 */
const GREENS: GreenAt[] = [{ p: [-4.1, 0, 3], kind: "leafy" }];

export function YubinkyokuScene() {
  useSceneLayout({
    anchors: {
      door: { pos: [2.0, 0, 0.95], yaw: Math.PI * 1.1 },
      madoguchi: { pos: STAND, yaw: Math.PI },
    },
    walk: PO_WALK,
    blocks: BLOCKS,
    shots: {
      ...HONNIN_SHOTS,
      madoguchi: { pos: [1.35, 1.75, -0.35], look: [-0.45, 1.25, -2.75], fov: 54 },
      hakari: {
        pos: [HAKARI[0] + 0.2, 1.72, -1.05],
        look: [HAKARI[0] + 0.12, 1.12, HAKARI[2] - 0.05],
        fov: 44,
      },
      hikae: { pos: [HIKAE[0], 1.62, -1.7], look: [HIKAE[0], 0.92, HIKAE[2] + 0.1], fov: 34 },
    },
    camera: { mode: "follow", distance: 3.4, height: 2.3 },
    bounds: { minX: -4.35, maxX: 4.35, minZ: -1.8, maxZ: PO_FRONT - 0.15, maxY: PO_WALL - 0.2 },
    showPlayer: true,
  });
  const honnin = usePlay((s) => s.stageId) === "yubin";
  const signs = honnin ? SIGNS_HONNIN : SIGNS;
  const line = usePlay((s) => s.line);
  const waiting = usePlay((s) => s.waitingFor);
  const [boxOn, setBoxOn] = useState(false);
  const [paper, setPaper] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "put-box") setBoxOn(true);
        if (id === "hikae") setPaper(true);
      }),
    [],
  );
  const room = useMemo(() => postOfficeGeometry(), []);
  const parcel = useMemo(() => closedBoxGeometry(), []);
  const divider = useMemo(() => dividerGeometry(), []);
  const glass = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.2,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      room.dispose();
      parcel.dispose();
      divider.dispose();
      glass.dispose();
    },
    [room, parcel, divider, glass],
  );
  const wait = waiting?.startsWith("click:madoguchi-") ?? false;

  return (
    <>
      <hemisphereLight args={["#ffffff", "#ecdcc4", 1.9]} />
      <directionalLight position={[2, 8, 4]} intensity={0.9} />
      <ambientLight intensity={0.42} color="#fffaf0" />
      <pointLight position={[-1, 2.6, -0.6]} intensity={5} distance={10} color="#fff6e8" />
      <color attach="background" args={["#a9dcf7"]} />
      <mesh geometry={room} material={FLAT} />
      <PartsArt geo={room} />
      <mesh geometry={divider} material={glass} raycast={() => null} />
      <Surface extent={FLOOR} y={0.004} draw={floor} />
      {PO_LAMPS.map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, PO_WALL - 0.02, z]} raycast={() => null}>
          <boxGeometry args={[1.5, 0.04, 0.42]} />
          <meshBasicMaterial color="#fffdf4" toneMapped={false} />
        </mesh>
      ))}
      <WallPicture
        src="ui/bg-area-life.webp"
        w={1.5}
        h={0.86}
        position={[-4.46, 1.86, 1.55]}
        yaw={Math.PI / 2}
      />
      <WalkSurface size={[PO_W, PO_FRONT - PO_BACK]} center={[0, (PO_FRONT + PO_BACK) / 2]} />
      {/* 入口の 外（昼の 通り）と ガラスの ドア */}
      <ShopOutside front={PO_FRONT} far={false} />
      <Interactable
        id="door-out"
        approach={[PO_DOOR_X, 2.9]}
        marker={[PO_DOOR_X, 1.9, PO_FRONT - 0.15]}
        disabled={waiting !== "click:door-out"}
      >
        <mesh position={[PO_DOOR_X, 1.1, PO_FRONT - 0.03]} material={glass}>
          <boxGeometry args={[1.5, 2.2, 0.04]} />
        </mesh>
        {[-0.75, 0, 0.75].map((d) => (
          <mesh key={d} position={[PO_DOOR_X + d, 1.1, PO_FRONT - 0.04]}>
            <boxGeometry args={[0.05, 2.2, 0.05]} />
            <meshStandardMaterial color="#e6eaec" />
          </mesh>
        ))}
        <mesh position={[PO_DOOR_X, 2.24, PO_FRONT - 0.05]}>
          <boxGeometry args={[1.6, 0.12, 0.08]} />
          <meshStandardMaterial color="#6f7a87" />
        </mesh>
      </Interactable>

      {/* 郵便局の 名前（おくの かべ。赤い 板に 白い 字） */}
      <Plate k="ems.post" w={2.2} h={0.46} pos={[-0.4, 2.66, PO_BACK + 0.03]} bg={PO_RED} />
      {/* 窓口（札・番号・押せる 所） */}
      {PO_WINDOWS.map((x, i) => (
        <group key={x}>
          <HangSign k={signs[i]!.k} pos={[x, 2.18, -2.1]} w={1.9} bg={signs[i]!.bg} />
          <CanvasPanel
            width={0.3}
            height={0.3}
            position={[x - 0.78, 1.76, -2.1]}
            doubleSide
            draw={(ctx, w, h) => {
              ctx.fillStyle = signs[i]!.bg;
              ctx.fillRect(0, 0, w, h);
              ctx.fillStyle = "#ffffff";
              ctx.font = `900 ${h * 0.7}px ${FONT_FAMILY}`;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(String(i + 1), w / 2, h * 0.54);
            }}
          />
          <Interactable
            id={`madoguchi-${i + 1}`}
            approach={[x + (i === 0 ? 0.6 : 0), STAND[2]]}
            marker={[x, 1.78, PO_CLERK_Z]}
            disabled={!wait}
          >
            <mesh position={[x, 1.0, -2.7]}>
              <boxGeometry args={[1.5, 1.9, 1.3]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </Interactable>
        </group>
      ))}
      {!honnin && (
        <WordSpot
          word="kokusai-yubin"
          position={[W2, 2.18, -2.07]}
          size={[1.8, 0.34]}
          marker={[W2 + 1.05, 2.24, -2.05]}
        />
      )}
      <group position={[W2, PO_CLERK_Y, PO_CLERK_Z]}>
        <Suspense fallback={null}>
          <Chibi
            config={CLERK}
            motion={line?.who === "clerk" ? "talking" : "idle"}
            expression="happy"
          />
        </Suspense>
      </group>
      {OTHERS.map((o, i) => (
        <group key={i} position={o.pos} rotation={[0, o.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi config={o.look} motion={o.motion} phase={i * 1.1} />
          </Suspense>
        </group>
      ))}

      {/* はかりの 上の 箱と、重さの 画面 */}
      {boxOn && (
        <group position={[HAKARI[0], HAKARI[1] + 0.086, HAKARI[2]]}>
          <mesh geometry={parcel} material={FLAT} raycast={() => null} />
          <EmsLabel />
        </group>
      )}
      <CanvasPanel
        width={0.3}
        height={0.13}
        ppm={1600}
        position={[HAKARI[0] + 0.3, HAKARI[1] + 0.44, HAKARI[2] - 0.09]}
        rotation={[-0.12, 0, 0]}
        emissive
        fontText={t("ems.gram")}
        deps={[boxOn]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#123226";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#ffffff";
          ctx.font = `900 ${h * 0.52}px ${FONT_FAMILY}`;
          ctx.textAlign = "right";
          ctx.fillText(boxOn ? "1,800" : "0", w * 0.66, h * 0.7);
          drawRuby(ctx, t("ems.gram"), w * 0.71, h * 0.72, { size: h * 0.2, color: "#ffffff" });
        }}
      />
      {!honnin && (
        <WordSpot
          word="omosa"
          position={[HAKARI[0] + 0.3, HAKARI[1] + 0.44, HAKARI[2] - 0.08]}
          size={[0.3, 0.13]}
          markerUp={0.1}
        />
      )}
      {/* 番号の 紙（カウンターの 上。読める ように 本物より 大きい） */}
      {paper && (
        <DocBoard
          id="ems-hikae"
          width={0.34}
          height={0.22}
          ppm={1800}
          position={HIKAE}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      )}

      {/* ねだんの 表と ポスター（左右の かべ） */}
      {honnin ? (
        <HonninParts />
      ) : (
        <>
          <DocBoard
            id="ems-nedan"
            width={1.7}
            height={0.86}
            ppm={460}
            position={[-4.48, 1.75, -0.9]}
            rotation={[0, Math.PI / 2, 0]}
          />
          <WordSpot
            word="funabin"
            position={[-4.46, 1.75, -0.9]}
            size={[1.7, 0.86]}
            rotationY={Math.PI / 2}
            marker={[-4.3, 2.28, -1.6]}
          />
          <WhySpot why="ems-fune" position={[-4.4, 1.75, -0.35]} size={[0.2, 0.8, 0.6]} />
        </>
      )}
      <Poster />
      {!honnin && <WhySpot why="ems-eigo" position={[4.4, 2.1, 1.7]} size={[0.2, 0.9, 0.8]} />}
      <Plate
        k="ems.boxShop"
        w={1.7}
        h={0.26}
        pos={[4.46, 1.72, -0.2]}
        yaw={-Math.PI / 2}
        bg="#8a5a24"
      />
      <OfficeGreens at={GREENS} />
      <Prop url="station/wall-clock" position={[1.9, 0.1, PO_BACK + 0.02]} />
      <Ready />
    </>
  );
}

/** こい 色の 板に 白い 字。 */
function Plate({
  k,
  w,
  h,
  pos,
  bg,
  yaw = 0,
}: {
  k: UiKey;
  w: number;
  h: number;
  pos: V3;
  bg: string;
  yaw?: number;
}) {
  return (
    <CanvasPanel
      width={w}
      height={h}
      position={pos}
      rotation={[0, yaw, 0]}
      fontText={t(k)}
      draw={(ctx, cw, ch) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);
        drawRuby(ctx, t(k), cw / 2, ch * 0.8, {
          size: ch * 0.48,
          color: "#ffffff",
          align: "center",
        });
      }}
    />
  );
}

/** 送れない 物の ポスター（絵だけ。右の かべ）。 */
function Poster() {
  return (
    <CanvasPanel
      width={0.9}
      height={1.1}
      ppm={420}
      position={[4.48, 1.75, 1.7]}
      rotation={[0, -Math.PI / 2, 0]}
      fontText={t("ems.poster")}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffdf6";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = PO_RED;
        ctx.fillRect(0, 0, w, h * 0.22);
        drawRuby(ctx, t("ems.poster"), w / 2, h * 0.17, {
          size: h * 0.1,
          color: "#ffffff",
          align: "center",
        });
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ["🧴", "🔋", "💴", "🌸"].forEach((e, i) => {
          const x = w * (0.28 + (i % 2) * 0.44);
          const y = h * (0.42 + Math.floor(i / 2) * 0.36);
          ctx.font = `${h * 0.16}px sans-serif`;
          ctx.fillText(e, x, y);
          ctx.strokeStyle = "#c0392b";
          ctx.lineWidth = h * 0.018;
          ctx.beginPath();
          ctx.arc(x, y, h * 0.14, 0, Math.PI * 2);
          ctx.moveTo(x - h * 0.1, y - h * 0.1);
          ctx.lineTo(x + h * 0.1, y + h * 0.1);
          ctx.stroke();
        });
      }}
    />
  );
}

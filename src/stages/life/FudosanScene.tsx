import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import type { MadoriPlan, SeikatsuSheet } from "@/content/schema";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { PartsArt } from "@/factory/art-parts";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { box, FLAT, merge } from "@/factory/kit";
import { ShopStreet } from "@/factory/shop-street";
import { Prop } from "@/factory/props";
import { drawRuby } from "@/factory/text-canvas";
import {
  ContactShadows,
  FloorLights,
  WallAoStrip,
  WoodFloor,
  type ContactAt,
  type FloorLight,
} from "@/factory/wood-texture";
import { yen } from "@/lib/kyuryo";
import { seikatsuPanelOf } from "@/lib/seikatsu";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  BLUE,
  COUNTER_Y,
  DOOR_X,
  drawPlan,
  drawPlanPaper,
  FRONT_Z,
  FUDOSAN_BLOCKS,
  FUDOSAN_LOOK,
  FUDOSAN_WALK,
  glassGeometry,
  roomGeometry,
  ROOM_D,
  ROOM_W,
  SEAT,
  SEAT2,
  STAFF2_POS,
  STAFF_POS,
  STAFF_Y,
  WALL_H,
} from "@/stages/life/fudosan-parts";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { V3 } from "@/three/layout";

/**
 * 不動産屋（部屋を 紹介する 店）。docs/design/25_生活のステージ2.md。形は fudosan-parts.ts。
 * 間取り図と「はじめに 払う お金」の 紙は、画面と 同じ データ（content/seikatsu/heya.json）から 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: door（外の 歩道）・seat（すわる）・seat-stand
 *   アップ: staff（店の 人と 自分）・plans（間取り図 3まい）・okane（お金の 紙）
 *   押せる 物: fudosan-staff・plans・okane
 *   演出（fx）: plans（間取り図を 出す）・okane（お金の 紙を 出す）
 */

const PLANS = (() => {
  const v = seikatsuPanelOf("heya:madori")?.panel.view;
  return v?.kind === "madori" ? v.plans : [];
})();
/** 学生が 決めた 部屋（台本の 変数 heya）の、はじめに 払う お金の 表。無ければ A。 */
const okaneOf = (room = "A") =>
  seikatsuPanelOf(`heya:okane-${room.toLowerCase()}`)?.panel.view as SeikatsuSheet;

const PAPER_Z = -0.38;
const PAPER_Y = COUNTER_Y + 0.012;
/** 紙の かたむき（手前へ ねかせる）。 */
const LIE: V3 = [-Math.PI / 2 + 0.3, 0, 0];

/** 家具の 下の かげ。 */
const CONTACTS: ContactAt[] = [
  [-0.6, -0.55, 5.8, 1.2, 0.34],
  [SEAT[0], SEAT[2], 0.75, 0.75, 0.32],
  [SEAT2[0], SEAT2[2], 0.75, 0.75, 0.32],
];
/** 窓の 下の 植えこみ（店の 前の はこ）。 */
const PLANTERS: TreeAt[] = [-3.55, -1.85, -0.15].map((x, i) => ({
  kind: "shrub",
  p: [x, 0.22, FRONT_Z + 0.23],
  r: 0,
  size: [1.5, 0.34, 0.25],
  bloom: ["#ffc2d4", "#fff1c9", "#cfc9ff"][i],
}));

/** 店の 前の 木の かげ（画面の 外の 街路樹）。 */
const DAPPLES = [
  [-2.6, 1.5, 1.7],
  [0.4, 2.5, 1.6],
  [5.3, 1.3, 1.3],
  [6.4, 1.9, 1.8],
] as const;
/** 大きい 窓から 店の 床に 入る 日の 光。 */
const SUN_IN: FloorLight[] = [
  {
    kind: "pane",
    corners: [
      [-4.1, 2.75],
      [1.9, 2.75],
      [0.9, 0.05],
      [-4.75, 0.05],
    ],
    panes: [4, 1],
    color: "#ffe6b4",
    strength: 0.75,
  },
];

/** 植木（窓口の 横・入口の 横）。 */
const GREENS: GreenAt[] = [
  { p: [-4.1, 0, 0.55], kind: "leafy" },
  { p: [4.05, 0, 2.55], s: 0.8, kind: "palm" },
];

export function FudosanScene() {
  useSceneLayout({
    anchors: {
      door: { pos: [DOOR_X, 0, 4.6], yaw: Math.PI },
      seat: { pos: SEAT, yaw: Math.PI },
      "seat-stand": { pos: [SEAT[0], 0, SEAT[2] + 0.75], yaw: Math.PI },
    },
    walk: FUDOSAN_WALK,
    blocks: FUDOSAN_BLOCKS,
    shots: {
      staff: { pos: [2.55, 1.65, 1.15], look: [0.62, 0.98, -0.75], fov: 46 },
      plans: { pos: [0.7, 1.52, 0.02], look: [0.7, 0.76, -0.42], fov: 50 },
      okane: { pos: [0.7, 1.5, 0.05], look: [0.7, 0.78, -0.26], fov: 48 },
    },
    camera: { mode: "follow", distance: 3.4, height: 2.4 },
    bounds: { minX: -4.3, maxX: 4.3, minZ: -2.8, maxZ: 7.5, maxY: WALL_H - 0.35 },
    showPlayer: true,
  });
  const line = usePlay((s) => s.line);
  const waiting = usePlay((s) => s.waitingFor);
  const [paper, setPaper] = useState<"plans" | "okane" | null>(null);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "plans" || id === "okane") setPaper(id);
      }),
    [],
  );
  const room = useMemo(() => roomGeometry(), []);
  const glass = useMemo(() => glassGeometry(), []);
  const planters = useMemo(
    () =>
      merge(
        PLANTERS.map(({ p: [x, , z] }) =>
          box(1.58, 0.24, 0.26, "#c98f5e", { pos: [x, 0.125, z], surf: "wood", round: 0.02 }),
        ),
      ),
    [],
  );
  useEffect(() => () => planters.dispose(), [planters]);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.08,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      room.dispose();
      glass.dispose();
      glassMat.dispose();
    },
    [room, glass, glassMat],
  );
  const flyers = [...PLANS, ...PLANS.slice(1), PLANS[0]!];

  return (
    <>
      {/* 通りの 日の 光と、店の 中の 電球色の 明かり */}
      <hemisphereLight args={["#f1f5ff", "#f3dcbf", 1.62]} />
      <directionalLight position={[5, 8.5, 7.5]} intensity={2.0} color="#ffebc8" />
      <ambientLight intensity={0.42} color="#fff8f0" />
      <pointLight position={[0, 2.6, 0.2]} intensity={6.4} distance={9.5} color="#ffe2b2" />
      <FloorLights at={SUN_IN} />
      <color attach="background" args={["#bfe6fb"]} />
      <ShopStreet
        w={ROOM_W}
        h={WALL_H}
        front={FRONT_Z}
        back={-ROOM_D / 2}
        accent={BLUE}
        dapples={DAPPLES}
      />
      <mesh geometry={room} material={FLAT} />
      <PartsArt geo={room} />
      <mesh geometry={glass} material={glassMat} raycast={() => null} />
      <WoodFloor variant="maple" size={[ROOM_W, ROOM_D]} position={[0, 0.002, 0]} repeat={[4, 3]} />
      <WallAoStrip position={[0, -2.98]} length={ROOM_W} depth={0.4} rotationY={0} opacity={0.35} />
      <ContactShadows at={CONTACTS} />
      <Foliage trees={PLANTERS} extra={planters} />
      <WalkSurface size={[ROOM_W + 2, ROOM_D + 6]} center={[0, 2]} />

      {/* 店の 名前（外の 看板と、中の おくの かべ。こい 青に 白い 字） */}
      <Sign w={4.6} h={0.6} pos={[-1.0, 2.76, FRONT_Z + 0.27]} />
      <Sign w={2.6} h={0.62} pos={[-0.15, 2.2, -2.98]} />
      <WordSpot
        word="fudosanya"
        position={[-0.15, 2.2, -2.95]}
        size={[2.4, 0.5]}
        marker={[1.35, 2.5, -2.9]}
      />

      {/* 右の かべ: おすすめの 部屋の 紙 */}
      <CanvasPanel
        width={2.5}
        height={1.7}
        ppm={260}
        position={[4.485, 1.65, 0.9]}
        rotation={[0, -Math.PI / 2, 0]}
        fontText={t("heya.flyers")}
        draw={(ctx, w, h) => {
          // 白い わくの コルクの 板
          ctx.fillStyle = "#fffaf0";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#e3bf8c";
          ctx.fillRect(w * 0.012, h * 0.018, w * 0.976, h * 0.964);
          ctx.fillStyle = BLUE;
          ctx.fillRect(0, 0, w, h * 0.17);
          drawRuby(ctx, t("heya.flyers"), w / 2, h * 0.145, {
            size: h * 0.075,
            color: "#ffffff",
            align: "center",
          });
          flyers.slice(0, 6).forEach((p, i) => {
            const cw = w / 3;
            const ch = (h * 0.8) / 2;
            const x = (i % 3) * cw + cw * 0.08;
            const y = h * 0.2 + Math.floor(i / 3) * ch;
            drawFlyer(ctx, p, x, y, cw * 0.84, ch * 0.92);
          });
        }}
      />

      {/* 不動産屋の 人（押すと 話す） */}
      <Interactable
        id="fudosan-staff"
        approach={[SEAT[0] + 0.75, SEAT[2] + 0.4]}
        marker={[STAFF_POS[0], 1.95, STAFF_POS[2]]}
        disabled={waiting !== "click:fudosan-staff"}
      >
        <group position={STAFF_POS}>
          <group position={[0, STAFF_Y, 0]}>
            <Suspense fallback={null}>
              <Chibi
                config={FUDOSAN_LOOK}
                motion={line?.who === "fudosan" ? "talking" : "idle"}
                expression="happy"
              />
            </Suspense>
          </group>
          <mesh position={[0, 0.9, 0.5]}>
            <boxGeometry args={[1.0, 1.8, 1.0]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      {/* となりの 席（ほかの 客と 店の 人。名前の 無い 人） */}
      <group position={[STAFF2_POS[0], STAFF_Y, STAFF2_POS[2]]}>
        <Suspense fallback={null}>
          <Chibi detail="far" config={npcLook(12, "suit")} motion="idle" phase={0.8} />
        </Suspense>
      </group>
      <group position={SEAT2} rotation={[0, Math.PI, 0]}>
        <Suspense fallback={null}>
          <Chibi detail="far" config={npcLook(6, "casual")} motion="sitting" phase={1.7} />
        </Suspense>
      </group>

      {/* カウンターの 紙（間取り図 3まい・はじめに 払う お金） */}
      {paper === "plans" && (
        <Interactable
          id="plans"
          marker={[SEAT[0], COUNTER_Y + 0.42, PAPER_Z]}
          disabled={waiting !== "click:plans"}
        >
          {PLANS.map((p, i) => (
            <CanvasPanel
              key={p.id}
              width={0.27}
              height={0.3}
              ppm={1500}
              position={[SEAT[0] + (i - 1) * 0.31, PAPER_Y + 0.05, PAPER_Z]}
              rotation={LIE}
              draw={(ctx, w, h) => drawPlanPaper(ctx, p, `${yen(p.rent)}`, w, h)}
            />
          ))}
          <mesh position={[SEAT[0], COUNTER_Y + 0.12, PAPER_Z]}>
            <boxGeometry args={[0.98, 0.26, 0.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
      {paper === "okane" && (
        <Interactable
          id="okane"
          marker={[SEAT[0], COUNTER_Y + 0.46, PAPER_Z]}
          disabled={waiting !== "click:okane"}
        >
          <OkanePaper />
          <mesh position={[SEAT[0], COUNTER_Y + 0.14, PAPER_Z]}>
            <boxGeometry args={[0.6, 0.3, 0.45]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
      <CanvasPanel
        width={0.22}
        height={0.28}
        ppm={700}
        position={[1.75, COUNTER_Y + 0.05, -0.45]}
        rotation={LIE}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fff6e6";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#b0452e";
          ctx.fillRect(0, 0, w, h * 0.32);
          drawRuby(ctx, t("heya.hoken"), w / 2, h * 0.27, {
            size: h * 0.13,
            color: "#ffffff",
            align: "center",
          });
          ctx.font = `${h * 0.36}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText("🔥💧", w / 2, h * 0.8);
        }}
      />

      <OfficeGreens at={GREENS} />
      <Prop url="station/wall-clock" position={[-4.48, 0, -0.6]} rotationY={Math.PI / 2} />
      <Ready />
    </>
  );
}

function Sign({ w, h, pos }: { w: number; h: number; pos: V3 }) {
  return (
    <CanvasPanel
      width={w}
      height={h}
      ppm={200}
      position={pos}
      fontText={t("heya.sign") + t("heya.signSub")}
      draw={(ctx, cw, ch) => {
        ctx.fillStyle = BLUE;
        ctx.fillRect(0, 0, cw, ch);
        ctx.font = `${ch * 0.5}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText("🏠", cw * 0.1, ch * 0.68);
        drawRuby(ctx, t("heya.sign"), cw * 0.55, ch * 0.62, {
          size: ch * 0.36,
          color: "#ffffff",
          align: "center",
        });
        drawRuby(ctx, t("heya.signSub"), cw * 0.55, ch * 0.94, {
          size: ch * 0.15,
          color: "#ffffff",
          align: "center",
        });
      }}
    />
  );
}

function drawFlyer(
  ctx: CanvasRenderingContext2D,
  p: MadoriPlan,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#b0452e";
  ctx.font = `800 ${h * 0.16}px sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(p.type, x + w * 0.06, y + h * 0.18);
  drawPlan(ctx, p, x + w * 0.06, y + h * 0.24, w * 0.88, h * 0.48);
  ctx.textAlign = "center";
  drawRuby(ctx, yen(p.rent), x + w / 2, y + h * 0.95, {
    size: h * 0.12,
    color: "#24343a",
    align: "center",
  });
}

/** はじめに 払う お金の 紙（行と 金額は 画面と 同じ データ。合計は 自分で 計算する）。 */
function OkanePaper() {
  const room = usePlay((s) => s.vars.heya);
  const { rows } = okaneOf(room);
  return (
    <CanvasPanel
      width={0.5}
      height={0.42}
      ppm={1700}
      position={[SEAT[0], PAPER_Y + 0.065, PAPER_Z]}
      rotation={LIE}
      fontText={rows.map((r) => r.cells[0]).join("") + t("heya.okaneTitle")}
      deps={[room]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = BLUE;
        ctx.fillRect(0, 0, w, h * 0.17);
        drawRuby(ctx, t("heya.okaneTitle"), w / 2, h * 0.145, {
          size: h * 0.075,
          color: "#ffffff",
          align: "center",
        });
        rows.forEach((r, i) => {
          const y = h * (0.265 + i * 0.096);
          drawRuby(ctx, r.cells[0]!, w * 0.06, y, { size: h * 0.052, color: "#24343a" });
          drawRuby(ctx, yen(r.yen ?? 0), w * 0.94, y, {
            size: h * 0.052,
            color: "#24343a",
            align: "right",
          });
          ctx.fillStyle = "#e2e6e9";
          ctx.fillRect(w * 0.05, y + h * 0.014, w * 0.9, h * 0.004);
        });
        ctx.fillStyle = "#24343a";
        ctx.fillRect(0, h * 0.88, w, h * 0.12);
        drawRuby(ctx, t("heya.okaneTotal"), w / 2, h * 0.975, {
          size: h * 0.055,
          color: "#ffffff",
          align: "center",
        });
      }}
    />
  );
}

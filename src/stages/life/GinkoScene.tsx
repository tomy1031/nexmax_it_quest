import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT, glowMaterial } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { getWrittenName } from "@/lib/paper-form";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  ATM_X0,
  ATM_XS,
  ATM_Z1,
  atmGlassGeometry,
  BENCH_ROWS,
  CALL_POS,
  CLERK_Z,
  COUNTER_Y,
  COUNTER_Z,
  DESK_X,
  DESK_Y,
  DOOR_X,
  envelopeGeometry,
  GINKO_BLOCKS,
  GINKO_WALK,
  GREEN,
  HAKKEN_POS,
  hakkenGeometry,
  inkanGeometry,
  lightGeometry,
  MY_SEAT,
  ORANGE,
  pinpadGeometry,
  ROOM_D,
  ROOM_W,
  roomGeometry,
  shellGeometry,
  WALL_H,
  WINDOW_X,
} from "@/stages/life/ginko-parts";
import { cardStandGeometry, FRONT_Z } from "@/stages/life/kuyakusho-parts";
import { AutoDoor, HangSign } from "@/stages/life/KuyakushoScene";
import { drawStreet } from "@/stages/life/supermarket-parts";
import { DOOR_H, DOOR_LEAF_W } from "@/stages/life/supermarket-parts";
import { usePlay } from "@/stages/play-store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, Shot, V3 } from "@/three/layout";

/**
 * 銀行（口座を 作る）。docs/design/08_ランチと飲み会.md §5-3。
 * 作り物の「こもれび銀行」の 1階。形は ginko-parts.ts。部屋の 大きさと 入口は 区役所と 同じ。
 * 進むのに 要る 字（番号札の 機械の ボタン・呼び出しの 画面・窓口の 番号・ATM の 札・記入例・通帳）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: door・desk・bench-stand・bench-seat（すわる）・w3-stand（3番 窓口の 前）
 *   アップ: hakken・ticket・kinyudai・call-board・call-side・clerk・pinpad・tsucho・tsucho-side
 *   押せる 物: hakken・kinyudai・bench・madoguchi-3・pinpad・door-out
 *   演出（fx）: take-ticket・calling・call-23・give-card・clerk-away・clerk-back・tsucho・done
 */

/** 復習で とちゅうの 場面から 始める ときの 見た目（その 時点で すんで いる fx）。 */
const DONE_AT: Record<string, string[]> = {
  "s02-moushikomi": ["take-ticket"],
  "s03-madoguchi": ["take-ticket", "calling"],
  "s04-ansho": ["take-ticket", "calling", "call-23", "give-card"],
  "s05-tsucho": ["take-ticket", "calling", "call-23", "give-card"],
};

/** 自分の 番号札。 */
const MY_NO = 23;
/** 呼び出しの 画面の 行（番号 → 窓口）。 */
const CALLS: [number, number][] = [
  [19, 2],
  [20, 1],
  [21, 2],
  [22, 4],
  [MY_NO, 3],
];

/** 窓口の 人（名前の 無い 人）。銀行の 制服の ような 緑の ベスト。 */
const CLERK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "m",
  hair: "#2a2a2a",
  hairStyle: "side",
  height: 168,
  eyes: "smile",
  suit: "#2f6a50",
  shirt: "#ffffff",
  tie: "#c9a54a",
  pants: "#2f3a3c",
  bag: false,
} as AvatarConfig;

/** ほかの 窓口の 人。 */
const STAFF: { look: AvatarConfig; x: number }[] = [
  { look: { ...npcLook(3, "suit"), bag: false }, x: WINDOW_X[0] },
  { look: { ...npcLook(8, "suit"), bag: false }, x: WINDOW_X[1] },
  { look: { ...npcLook(13, "suit"), bag: false }, x: WINDOW_X[3] },
];

/** 待って いる 人・窓口の 客・ATM の 人（名前の 無い 人）。 */
const VISITORS: { look: AvatarConfig; pos: V3; yaw: number; motion: ChibiMotion }[] = [
  { look: npcLook(4, "casual"), pos: [-4.25, 0, BENCH_ROWS[0]], yaw: Math.PI, motion: "sitting" },
  { look: npcLook(12, "suit"), pos: [-3.6, 0, BENCH_ROWS[1]], yaw: Math.PI, motion: "sitting" },
  { look: npcLook(6, "casual"), pos: [0.25, 0, BENCH_ROWS[1]], yaw: Math.PI, motion: "phone" },
  { look: npcLook(15, "casual"), pos: [-1.05, 0, BENCH_ROWS[2]], yaw: Math.PI, motion: "sitting" },
  // 窓口で 話して いる 人（1番・2番・4番）
  { look: npcLook(7, "casual"), pos: [WINDOW_X[0], 0, -2.65], yaw: Math.PI, motion: "talking" },
  { look: npcLook(11, "suit"), pos: [WINDOW_X[1], 0, -2.65], yaw: Math.PI, motion: "idle" },
  { look: npcLook(2, "casual"), pos: [WINDOW_X[3], 0, -2.75], yaw: Math.PI, motion: "talking" },
  // ATM の 前の 人（番号札は 取らない）
  { look: npcLook(9, "casual"), pos: [ATM_XS[0], 0, -3.75], yaw: Math.PI, motion: "idle" },
  { look: npcLook(14, "suit"), pos: [ATM_XS[2], 0, -3.75], yaw: Math.PI, motion: "idle" },
];

/** 立つ 所。 */
const DOOR_STAND: V3 = [DOOR_X, 0, 3.6];
const DESK_STAND: V3 = [DESK_X + 0.85, 0, 1.9];
const BENCH_STAND: V3 = [MY_SEAT[0], 0, MY_SEAT[2] - 0.7];
const W3 = WINDOW_X[2];
/** 3番 窓口の 前（客の いすの 右）。 */
const W3_STAND: V3 = [W3 + 0.45, 0, -2.6];

const BLOCKS: Rect[] = [
  ...GINKO_BLOCKS,
  ...VISITORS.filter((v) => v.motion !== "sitting" && v.motion !== "phone").map((v) => ({
    minX: v.pos[0] - 0.25,
    maxX: v.pos[0] + 0.25,
    minZ: v.pos[2] - 0.25,
    maxZ: v.pos[2] + 0.25,
  })),
  // 案内の 人
  { minX: 3.15, maxX: 3.65, minZ: 1.75, maxZ: 2.25 },
];

/** 窓口の 上の 物（3番）。左から 印鑑と 朱肉・封筒の 見本・通帳・暗証番号の 機械。 */
const INKAN_POS: V3 = [W3 - 0.72, COUNTER_Y, COUNTER_Z + 0.2];
const ENVELOPE_POS: V3 = [W3 - 0.38, COUNTER_Y, COUNTER_Z + 0.18];
const BOOK_POS: V3 = [W3 + 0.02, COUNTER_Y, COUNTER_Z + 0.22];
const PINPAD_POS: V3 = [W3 + 0.5, COUNTER_Y, COUNTER_Z + 0.2];
/** 通帳（読める ように 本物より 大きい。ひらいた 1ページ目）。 */
const BOOK_W = 0.34;
const BOOK_H = 0.22;

/** 札の アップ（札を 画面の 右 3分の1 に 出す。選ぶ 問題の 窓に かくれない）。区役所と 同じ 考え方。 */
function sideShot(tag: V3, n: [number, number], d: number, up: number, angle: number): Shot {
  const side = d * Math.tan(angle);
  const rx = n[1];
  const rz = -n[0];
  const pos: V3 = [tag[0] + n[0] * d, tag[1] + up, tag[2] + n[1] * d];
  const flat = Math.hypot(d, side);
  const lookY = pos[1] - flat * (up / d);
  return { pos, look: [tag[0] - rx * side, lookY, tag[2] - rz * side], fov: 50 };
}

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** 上からの 光の かげを 落とさない・受けない 物に 付ける しるし（`@/three/helpers` の Sun が この しるしを 見る）。 */
const NO_SHADOW = { shadowSet: true };
const INK = "#3b2c23";
const LED = "#ffb347";

export function GinkoScene() {
  const hakkenFace: V3 = [HAKKEN_POS[0], 1.22, HAKKEN_POS[2] + 0.1];
  const bookFace: V3 = [BOOK_POS[0], BOOK_POS[1] + 0.13, BOOK_POS[2] + 0.02];
  useSceneLayout({
    anchors: {
      // 入って すぐ、左の 番号札の 機械の ほうを 向く
      door: {
        pos: DOOR_STAND,
        yaw: Math.atan2(HAKKEN_POS[0] - DOOR_STAND[0], HAKKEN_POS[2] - 1.2 - DOOR_STAND[2]),
      },
      desk: { pos: DESK_STAND, yaw: -Math.PI / 2 },
      "bench-stand": { pos: BENCH_STAND, yaw: Math.PI },
      "bench-seat": { pos: MY_SEAT, yaw: Math.PI },
      "w3-stand": { pos: W3_STAND, yaw: Math.PI },
    },
    walk: GINKO_WALK,
    blocks: BLOCKS,
    shots: {
      // 番号札の 機械の 画面（3つの ボタン。選ぶ 問題の 窓に かくれない ように 右に 出す）
      hakken: sideShot(hakkenFace, [0, 1], 1.9, 0.3, 0.55),
      ticket: {
        pos: [HAKKEN_POS[0] + 0.35, 1.25, HAKKEN_POS[2] + 0.95],
        look: [HAKKEN_POS[0] - 0.05, 0.98, HAKKEN_POS[2] + 0.2],
        fov: 42,
      },
      kinyudai: {
        pos: [DESK_X + 1.9, 1.75, 1.9],
        look: [DESK_X, 1.35, 1.9],
        fov: 52,
      },
      "call-board": {
        pos: [CALL_POS[0] + 0.9, 1.55, CALL_POS[2] + 3.0],
        look: [CALL_POS[0] - 0.35, CALL_POS[1] - 0.05, CALL_POS[2]],
        fov: 46,
      },
      // 窓口の 番号を 読む 問題の 間（画面を 右 3分の1 に 出す。まん中の 選ぶ 窓に かくれない）
      "call-side": sideShot(CALL_POS, [0, 1], 3.7, -0.8, 0.55),
      // 3番 窓口の 横から（前に 立つ 自分と 窓口の 人が ならんで 見える）
      clerk: {
        pos: [W3 + 1.9, 1.65, -1.7],
        look: [W3 - 0.1, 1.1, -3.4],
        fov: 46,
      },
      // 暗証番号の 機械（上から。窓口の 人が うしろを 向いて いる のも 見える）
      pinpad: {
        pos: [PINPAD_POS[0] + 0.55, PINPAD_POS[1] + 0.85, PINPAD_POS[2] + 0.9],
        look: [PINPAD_POS[0] - 0.25, PINPAD_POS[1] + 0.25, PINPAD_POS[2] - 0.4],
        fov: 46,
      },
      // 通帳（左 上から 見下ろす。右に 立つ 自分の 頭が かぶらない）
      tsucho: {
        pos: [bookFace[0] - 0.3, bookFace[1] + 0.5, bookFace[2] + 0.55],
        look: [bookFace[0], bookFace[1] - 0.02, bookFace[2]],
        fov: 42,
      },
      "tsucho-side": sideShot(
        [bookFace[0], bookFace[1] + 0.03, bookFace[2]],
        [0, 1],
        1.0,
        0.35,
        0.55,
      ),
    },
    camera: { mode: "follow", distance: 3.6, height: 2.5 },
    bounds: { minX: -6.85, maxX: 6.85, minZ: -4.85, maxZ: 4.85, maxY: WALL_H - 0.3 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const focus = usePlay((s) => s.focus);
  const done = useMemo(() => DONE_AT[usePlay.getState().sectionId] ?? [], []);
  const [ticket, setTicket] = useState(() => done.includes("take-ticket"));
  const [calls, setCalls] = useState(() =>
    done.includes("call-23") ? 5 : done.includes("calling") ? 4 : 3,
  );
  const [card, setCard] = useState(() => done.includes("give-card"));
  const [away, setAway] = useState(false);
  const [book, setBook] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "take-ticket") setTicket(true);
        if (id === "calling") window.setTimeout(() => setCalls((n) => Math.max(n, 4)), 1200);
        if (id === "call-23") setCalls(5);
        if (id === "give-card") setCard(true);
        if (id === "clerk-away") setAway(true);
        if (id === "clerk-back") setAway(false);
        if (id === "tsucho") {
          setCard(false);
          setBook(true);
        }
        if (id === "done") setBook(false);
      }),
    [],
  );

  const showHakken = useWaiting("hakken");
  const showDesk = useWaiting("kinyudai");
  const showBench = useWaiting("bench");
  const showW3 = useWaiting("madoguchi-3");
  const showPin = useWaiting("pinpad");
  const showDoor = useWaiting("door-out");

  const room = useMemo(() => roomGeometry(), []);
  const shell = useMemo(() => shellGeometry(), []);
  const lights = useMemo(() => lightGeometry(), []);
  const atmGlass = useMemo(() => atmGlassGeometry(), []);
  const hakken = useMemo(() => hakkenGeometry(), []);
  const pinpad = useMemo(() => pinpadGeometry(), []);
  const inkan = useMemo(() => inkanGeometry(), []);
  const envelope = useMemo(() => envelopeGeometry(), []);
  const bookStand = useMemo(() => cardStandGeometry(BOOK_W, BOOK_H), []);
  const lightMat = useMemo(() => glowMaterial("#fffaf0", 1), []);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#e3f4f8",
        transparent: true,
        opacity: 0.18,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [room, shell, lights, atmGlass, hakken, pinpad, inkan, envelope, bookStand])
        g.dispose();
      lightMat.dispose();
      glassMat.dispose();
    },
    [room, shell, lights, atmGlass, hakken, pinpad, inkan, envelope, bookStand, lightMat, glassMat],
  );

  const sign = t("ginko.sign");

  return (
    <>
      {/* 明るい 部屋の 明かり（光の 決まり room ＋ 広い 部屋の 左右を 明るく する 明かり 2つ） */}
      <Lights preset="room" />
      <pointLight position={[-4.5, 2.7, 0]} intensity={3.5} distance={11} color="#fff6e8" />
      <pointLight position={[4.5, 2.7, 0]} intensity={3.5} distance={11} color="#fff6e8" />
      <color attach="background" args={["#d9f0fb"]} />
      <mesh geometry={room} material={FLAT} />
      {/* 天井・外の かべ・天井の 明かりは、かげを 落とさない（部屋の 中まで 上からの 光が 入る） */}
      <mesh geometry={shell} material={FLAT} userData={NO_SHADOW} />
      <mesh geometry={lights} material={lightMat} userData={NO_SHADOW} raycast={() => null} />
      <mesh geometry={atmGlass} material={glassMat} raycast={() => null} />
      <WalkSurface size={[ROOM_W, ROOM_D]} center={[0, 0]} />

      {/* 窓の 外（昼の 町の 通り） */}
      <CanvasPanel
        width={ROOM_W}
        height={2.6}
        ppm={80}
        position={[0, 1.3, FRONT_Z - 0.015]}
        rotation={[0, Math.PI, 0]}
        emissive
        draw={(ctx, w, h) => drawStreet(ctx, w, h, false)}
      />
      <AutoDoor glass={glassMat} />

      {/* 銀行の 名前（おくの かべの 上。緑の 板に 白い 字。木の 葉の しるし） */}
      <CanvasPanel
        width={3.0}
        height={0.5}
        position={[-2.6, 2.84, -4.96]}
        fontText={sign}
        draw={(ctx, w, h) => {
          ctx.fillStyle = GREEN;
          ctx.fillRect(0, 0, w, h);
          // 木の 葉が 3まい（字の 無い しるし）
          const cx = h * 0.6;
          const cy = h * 0.52;
          const leaves = ["#bfe8a8", "#ffd86b", "#8fd3b0"];
          leaves.forEach((c, i) => {
            const a = -Math.PI / 2 + (i - 1) * 0.9;
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.ellipse(
              cx + Math.cos(a) * h * 0.16,
              cy + Math.sin(a) * h * 0.16,
              h * 0.16,
              h * 0.08,
              a,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          });
          drawRuby(ctx, sign, w * 0.56, h * 0.76, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />

      {/* 窓口の グループの 札（天井から。こい 色の 板に 白い 字） */}
      <HangSign k="ginko.btn1" pos={[-4.6, 2.66, -3.0]} w={3.6} bg={ORANGE} />
      <HangSign k="ginko.btn2" pos={[-0.5, 2.66, -3.0]} w={3.8} bg={GREEN} />
      <WordSpot
        word="furikomi"
        position={[-4.6, 2.66, -2.97]}
        size={[3.4, 0.34]}
        marker={[-2.7, 2.7, -2.9]}
      />
      <WordSpot
        word="koza"
        position={[-0.5, 2.66, -2.97]}
        size={[3.6, 0.34]}
        marker={[1.45, 2.7, -2.9]}
      />
      {/* 窓口の 番号（大きい 数字） */}
      {WINDOW_X.map((x, i) => (
        <CanvasPanel
          key={i}
          width={0.42}
          height={0.42}
          position={[x, 2.2, COUNTER_Z + 0.25]}
          doubleSide
          draw={(ctx, w, h) => {
            ctx.fillStyle = i < 2 ? ORANGE : GREEN;
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = w * 0.05;
            ctx.strokeRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88);
            ctx.fillStyle = "#ffffff";
            ctx.font = `900 ${h * 0.66}px sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(i + 1), w / 2, h * 0.54);
          }}
        />
      ))}

      {/* ATM コーナーの 札（天井から）と、番号札は いらない ことの 札 */}
      <HangSign k="ginko.atm" pos={[4.7, 2.66, ATM_Z1 + 0.05]} w={2.6} bg="#6a5041" />
      <CanvasPanel
        width={1.9}
        height={0.22}
        position={[4.7, 2.3, ATM_Z1 + 0.06]}
        doubleSide
        fontText={t("ginko.atmNote")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("ginko.atmNote"), w / 2, h * 0.82, {
            size: h * 0.48,
            color: INK,
            align: "center",
          });
        }}
      />

      {/* 呼び出しの 画面（こい 画面に 白い 字。番号は 光る だいだい色） */}
      <CallBoard calls={calls} />

      {/* 番号札の 機械（押すと 札が 出る） */}
      <Interactable
        id="hakken"
        approach={[HAKKEN_POS[0], HAKKEN_POS[2] + 0.75]}
        marker={[HAKKEN_POS[0], 1.65, HAKKEN_POS[2] + 0.2]}
        disabled={!showHakken}
      >
        <mesh geometry={hakken} material={FLAT} />
        <mesh position={[HAKKEN_POS[0], 0.7, HAKKEN_POS[2]]}>
          <boxGeometry args={[0.7, 1.4, 0.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <HakkenFace />
      <CanvasPanel
        width={0.56}
        height={0.24}
        position={[HAKKEN_POS[0], 2.05, HAKKEN_POS[2] - 0.1]}
        doubleSide
        fontText={t("ginko.hakken")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = GREEN;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("ginko.hakken"), w / 2, h * 0.8, {
            size: h * 0.44,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <WordSpot
        word="bangofuda"
        position={[HAKKEN_POS[0], 2.05, HAKKEN_POS[2] - 0.07]}
        size={[0.56, 0.24]}
        marker={[HAKKEN_POS[0] + 0.45, 2.1, HAKKEN_POS[2]]}
      />
      {ticket && focus === "ticket" && <Ticket />}

      {/* 案内の 人（番号札の 機械の 横） */}
      <group position={[3.4, 0, 2.0]} rotation={[0, -0.5, 0]}>
        <Suspense fallback={null}>
          <Chibi
            config={{ ...CLERK, figure: "f", hairStyle: "bob" } as AvatarConfig}
            motion="idle"
            phase={0.4}
          />
        </Suspense>
      </group>

      {/* 申込書を 書く 台（押すと 申込書の 画面） */}
      <Interactable
        id="kinyudai"
        approach={[DESK_STAND[0], DESK_STAND[2]]}
        marker={[DESK_X + 0.1, DESK_Y + 0.45, DESK_STAND[2]]}
        disabled={!showDesk}
      >
        <mesh position={[DESK_X + 0.05, DESK_Y / 2, DESK_STAND[2]]}>
          <boxGeometry args={[0.7, DESK_Y + 0.2, 1.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <DeskBoards />

      {/* 待つ 長いす（自分が すわる 所） */}
      <Interactable
        id="bench"
        approach={[BENCH_STAND[0], BENCH_STAND[2]]}
        marker={[MY_SEAT[0], 1.0, MY_SEAT[2]]}
        disabled={!showBench}
      >
        <mesh position={[MY_SEAT[0], 0.45, MY_SEAT[2]]}>
          <boxGeometry args={[0.65, 0.9, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 窓口の 人（3番が 話す 人。暗証番号を 入れる 間は うしろを 向く） */}
      <Interactable
        id="madoguchi-3"
        approach={[W3_STAND[0], W3_STAND[2]]}
        marker={[W3, 1.95, CLERK_Z]}
        disabled={!showW3}
      >
        <group position={[W3, 0, CLERK_Z]}>
          <group rotation={[0, away ? Math.PI : 0, 0]}>
            <Suspense fallback={null}>
              <Chibi
                config={CLERK}
                motion={line?.who === "clerk" ? "talking" : "idle"}
                expression="happy"
              />
            </Suspense>
          </group>
          <mesh position={[0, 0.8, 0.3]}>
            <boxGeometry args={[1.2, 1.6, 1.0]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      {STAFF.map((s, i) => (
        <group key={i} position={[s.x, 0, CLERK_Z]}>
          <Suspense fallback={null}>
            <Chibi config={s.look} motion={i % 2 ? "talking" : "idle"} phase={i * 1.3} />
          </Suspense>
        </group>
      ))}
      {VISITORS.map((v, i) => (
        <group key={i} position={v.pos} rotation={[0, v.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi config={v.look} motion={v.motion} phase={i * 1.1} />
          </Suspense>
        </group>
      ))}

      {/* 3番の 窓口の 上: 印鑑と 朱肉（なぜ？）・封筒の 見本（なぜ？）・暗証番号の 機械 */}
      <mesh geometry={inkan} material={FLAT} position={INKAN_POS} raycast={() => null} />
      <WordSpot
        word="inkan"
        position={[INKAN_POS[0], INKAN_POS[1] + 0.03, INKAN_POS[2]]}
        size={[0.2, 0.1]}
        marker={[INKAN_POS[0] - 0.12, INKAN_POS[1] + 0.14, INKAN_POS[2]]}
      />
      <WhySpot
        why="inkan"
        position={[INKAN_POS[0] + 0.05, INKAN_POS[1] + 0.05, INKAN_POS[2]]}
        size={[0.24, 0.12, 0.14]}
      />
      <mesh geometry={envelope} material={FLAT} position={ENVELOPE_POS} raycast={() => null} />
      <WhySpot
        why="card-mail"
        position={[ENVELOPE_POS[0], ENVELOPE_POS[1] + 0.03, ENVELOPE_POS[2]]}
        size={[0.26, 0.08, 0.14]}
      />
      <Interactable
        id="pinpad"
        approach={[W3_STAND[0], W3_STAND[2]]}
        marker={[PINPAD_POS[0], PINPAD_POS[1] + 0.3, PINPAD_POS[2]]}
        disabled={!showPin}
      >
        <group position={PINPAD_POS}>
          <mesh geometry={pinpad} material={FLAT} />
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[0.3, 0.16, 0.3]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      <CanvasPanel
        width={0.2}
        height={0.06}
        ppm={1600}
        position={[PINPAD_POS[0], PINPAD_POS[1] + 0.1, PINPAD_POS[2] - 0.115]}
        rotation={[-0.4, 0, 0]}
        emissive
        fontText={t("ginko.pinpad")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#173f42";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("ginko.pinpad"), w / 2, h * 0.86, {
            size: h * 0.5,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <WordSpot
        word="ansho-bango"
        position={[PINPAD_POS[0], PINPAD_POS[1] + 0.1, PINPAD_POS[2] - 0.1]}
        size={[0.2, 0.08]}
        marker={[PINPAD_POS[0] + 0.16, PINPAD_POS[1] + 0.16, PINPAD_POS[2]]}
      />

      {/* 在留カード（窓口の 人に わたした。字は 見せない） */}
      {card && (
        <mesh position={[BOOK_POS[0], COUNTER_Y + 0.004, COUNTER_Z - 0.05]} raycast={() => null}>
          <boxGeometry args={[0.17, 0.006, 0.11]} />
          <meshStandardMaterial color="#cfe3f3" />
        </mesh>
      )}

      {/* 通帳（窓口の 人が わたした。ひらいた 1ページ目を 立てる） */}
      {book && (
        <group position={BOOK_POS}>
          <group position={[0, 0.01, 0]} rotation={[-0.32, 0, 0]}>
            <mesh geometry={bookStand} material={FLAT} raycast={() => null} />
            <Passbook />
          </group>
          <WordSpot
            word="tsucho"
            position={[0, 0.13, 0.04]}
            size={[BOOK_W, BOOK_H]}
            marker={[-BOOK_W / 2 - 0.08, 0.2, 0.06]}
          />
        </group>
      )}

      {/* 植木・時計・ソファ */}
      <Prop url="home/plant" position={[-6.5, 0, 4.4]} />
      <Prop url="home/plant" position={[1.6, 0, 4.4]} />
      <Prop url="home/plant" position={[2.05, 0, -2.85]} />
      <Prop url="station/wall-clock" position={[-6.98, 0, -2.4]} rotationY={Math.PI / 2} />
      <Prop url="office/recycling" position={[-6.5, 0, -2.7]} rotationY={Math.PI / 2} />
      <Prop url="station/extinguisher" position={[6.85, 0, -0.4]} rotationY={-Math.PI / 2} />

      {/* 出口（自動ドア） */}
      <Interactable
        id="door-out"
        approach={[DOOR_X, 4.4]}
        marker={[DOOR_X, 1.7, 4.75]}
        disabled={!showDoor}
      >
        <mesh position={[DOOR_X, DOOR_H / 2, 4.95]}>
          <boxGeometry args={[DOOR_LEAF_W * 2, DOOR_H, 0.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <AtmHint />
      <Ready />
    </>
  );
}

/** ATM の 画面の 光が ゆっくり 明るく・暗く なる（いる 感じを 出す。字は 無い）。 */
function AtmHint() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = ref.current?.material as THREE.MeshBasicMaterial | undefined;
    if (m) m.opacity = 0.25 + 0.15 * Math.sin(clock.elapsedTime * 1.5);
  });
  return (
    <mesh
      ref={ref}
      position={[(ATM_X0 + 7) / 2, 0.02, ATM_Z1 - 0.6]}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      <planeGeometry args={[3.6, 0.5]} />
      <meshBasicMaterial color="#8fd3b0" transparent opacity={0.3} depthWrite={false} />
    </mesh>
  );
}

/** 呼び出しの 画面。上に「お呼び出し」、下に 番号と 窓口の 表（新しい 番号が いちばん 下）。 */
function CallBoard({ calls }: { calls: number }) {
  const title = t("yakusho.call.title");
  const noL = t("yakusho.call.no");
  const madoL = t("yakusho.call.mado");
  const rows = CALLS.slice(Math.max(0, calls - 3), calls);
  const [blink, setBlink] = useState(true);
  useEffect(() => {
    if (calls < 5) return;
    const id = window.setInterval(() => setBlink((b) => !b), 500);
    return () => window.clearInterval(id);
  }, [calls]);
  return (
    <CanvasPanel
      width={1.6}
      height={0.92}
      ppm={420}
      position={CALL_POS}
      emissive
      deps={[calls, blink]}
      fontText={`${title}${noL}${madoL}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#6a5041";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#173f42";
        ctx.fillRect(w * 0.02, h * 0.03, w * 0.96, h * 0.94);
        ctx.fillStyle = GREEN;
        ctx.fillRect(w * 0.02, h * 0.03, w * 0.96, h * 0.22);
        const white = { color: "#ffffff" } as const;
        drawRuby(ctx, title, w / 2, h * 0.21, { ...white, size: h * 0.12, align: "center" });
        drawRuby(ctx, noL, w * 0.3, h * 0.4, { ...white, size: h * 0.08, align: "center" });
        drawRuby(ctx, madoL, w * 0.72, h * 0.4, { ...white, size: h * 0.08, align: "center" });
        ctx.fillStyle = "#3f6f70";
        ctx.fillRect(w * 0.06, h * 0.43, w * 0.88, h * 0.008);
        rows.forEach(([no, mado], i) => {
          const y = h * (0.58 + i * 0.16);
          const mine = no === MY_NO;
          if (mine && !blink) return;
          ctx.fillStyle = mine ? "#fff1c9" : LED;
          ctx.font = `900 ${h * 0.14}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(no), w * 0.3, y);
          ctx.fillText("→", w * 0.51, y);
          ctx.fillText(String(mado), w * 0.72, y);
        });
      }}
    />
  );
}

/** 番号札の 機械の 画面（3つの ボタン。上に「ご用件の ボタンを 押して ください」）。 */
function HakkenFace() {
  const head = t("ginko.hakkenHead");
  const btns: [UiKey, string][] = [
    ["ginko.btn1", ORANGE],
    ["ginko.btn2", GREEN],
    ["ginko.btn3", "#5a6b8c"],
  ];
  return (
    <CanvasPanel
      width={0.54}
      height={0.38}
      ppm={1100}
      position={[HAKKEN_POS[0], 1.22, HAKKEN_POS[2] + 0.085]}
      rotation={[-0.35, 0, 0]}
      emissive
      fontText={`${head}${btns.map(([k]) => t(k)).join("")}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#eaf6ef";
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, head, w / 2, h * 0.17, { size: h * 0.075, color: INK, align: "center" });
        btns.forEach(([k, bg], i) => {
          const y0 = h * (0.24 + i * 0.25);
          ctx.fillStyle = bg;
          ctx.fillRect(w * 0.06, y0, w * 0.88, h * 0.21);
          drawRuby(ctx, t(k), w / 2, y0 + h * 0.165, {
            size: h * 0.085,
            color: "#ffffff",
            align: "center",
          });
        });
      }}
    />
  );
}

/** 機械の 口から 出た 番号札（白い 紙に 大きい 番号）。 */
function Ticket() {
  const kind = t("ginko.btn2");
  const wait = t("yakusho.ticket.wait");
  const sign = t("ginko.sign");
  return (
    <CanvasPanel
      width={0.16}
      height={0.22}
      ppm={2400}
      position={[HAKKEN_POS[0], 0.9, HAKKEN_POS[2] + 0.27]}
      rotation={[-0.5, 0, 0]}
      fontText={`${kind}${wait}${sign}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, sign, w / 2, h * 0.15, { size: h * 0.06, color: INK, align: "center" });
        ctx.fillStyle = GREEN;
        ctx.fillRect(w * 0.05, h * 0.2, w * 0.9, h * 0.13);
        drawRuby(ctx, kind, w / 2, h * 0.3, { size: h * 0.055, color: "#ffffff", align: "center" });
        ctx.fillStyle = INK;
        ctx.font = `900 ${h * 0.34}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(MY_NO), w / 2, h * 0.6);
        drawRuby(ctx, wait, w / 2, h * 0.92, { size: h * 0.045, color: INK, align: "center" });
      }}
    />
  );
}

/** 台の 上の かべの 記入例と、台に 置いた メモ（+x を 向く）。 */
function DeskBoards() {
  const rei = t("yakusho.kinyurei");
  const desk = t("ginko.desk");
  const ex: [UiKey, UiKey][] = [
    ["yform.name", "yakusho.rei.name"],
    ["yform.kana", "yakusho.rei.kana"],
    ["kform.address", "yakusho.rei.address"],
    ["kform.tel", "ginko.rei.tel"],
    ["kform.work", "ginko.rei.work"],
    ["kform.purpose", "ginko.rei.purpose"],
  ];
  const memo: [UiKey, UiKey][] = [
    ["kform.memo.addr", "yakusho.card.value"],
    ["kform.memo.tel", "kform.memo.telValue"],
    ["kform.memo.work", "kform.memo.workValue"],
    ["kform.memo.news", "kform.memo.newsValue"],
  ];
  const memoTitle = t("kform.memo");
  const exText = ex.map(([a, b]) => `${t(a)}${t(b)}`).join("");
  const memoText = memo.map(([a, b]) => `${t(a)}${t(b)}`).join("");
  return (
    <>
      <CanvasPanel
        width={1.9}
        height={0.3}
        position={[-6.98, 2.55, 1.9]}
        rotation={[0, Math.PI / 2, 0]}
        fontText={desk}
        draw={(ctx, w, h) => {
          ctx.fillStyle = GREEN;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, desk, w / 2, h * 0.8, {
            size: h * 0.44,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      {/* 記入例（作り物の 人。白い 板に こい 字） */}
      <CanvasPanel
        width={1.5}
        height={0.92}
        ppm={700}
        position={[-6.98, 1.82, 1.6]}
        rotation={[0, Math.PI / 2, 0]}
        fontText={`${rei}${exText}`}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = GREEN;
          ctx.lineWidth = h * 0.015;
          ctx.strokeRect(0, 0, w, h);
          ctx.fillStyle = "#c8382e";
          ctx.fillRect(w * 0.03, h * 0.04, w * 0.2, h * 0.12);
          drawRuby(ctx, rei, w * 0.13, h * 0.14, {
            size: h * 0.065,
            color: "#ffffff",
            align: "center",
          });
          ex.forEach(([a, b], i) => {
            const y = h * (0.28 + i * 0.12);
            drawRuby(ctx, t(a), w * 0.03, y, { size: h * 0.045, color: "#57606a", align: "left" });
            const size = b === "yakusho.rei.address" ? h * 0.04 : h * 0.055;
            drawRuby(ctx, t(b), w * 0.3, y, { size, color: INK, align: "left" });
            ctx.fillStyle = "#d9e1ea";
            ctx.fillRect(w * 0.03, y + h * 0.03, w * 0.94, h * 0.004);
          });
        }}
      />
      {/* 自分の メモ（台の 上に 置いた 紙） */}
      <CanvasPanel
        width={0.42}
        height={0.46}
        ppm={1400}
        position={[DESK_X + 0.12, DESK_Y + 0.008, 2.45]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        fontText={`${memoTitle}${memoText}`}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fff9e8";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, memoTitle, w / 2, h * 0.11, {
            size: h * 0.055,
            color: "#7a5418",
            align: "center",
          });
          memo.forEach(([a, b], i) => {
            const y = h * (0.24 + i * 0.19);
            drawRuby(ctx, t(a), w * 0.05, y, { size: h * 0.04, color: "#7a5418", align: "left" });
            const value = t(b);
            const room = w * 0.9;
            const base = h * 0.042;
            const wide = measureRuby(ctx, value, { size: base, color: INK });
            const fit = wide > room ? (base * room) / wide : base;
            drawRuby(ctx, value, w * 0.05, y + h * 0.08, { size: fit, color: INK, align: "left" });
          });
        }}
      />
    </>
  );
}

/** 通帳の 1ページ目（作り物の 銀行の 形）。名前は 学生が 申込書に 書いた ローマ字。本物の 様式・ロゴは 描かない。 */
function Passbook() {
  const title = t("ginko.tsucho.title");
  const sign = t("ginko.sign");
  const branchL = t("ginko.tsucho.branch");
  const branch = t("ginko.tsucho.branchNo");
  const noL = t("ginko.tsucho.no");
  const no = t("ginko.tsucho.number");
  const nameL = t("ginko.tsucho.name");
  const sama = t("ginko.tsucho.sama");
  const name = getWrittenName();
  return (
    <CanvasPanel
      width={BOOK_W}
      height={BOOK_H}
      ppm={2800}
      position={[0, BOOK_H / 2, 0.004]}
      fontText={`${title}${sign}${branchL}${noL}${nameL}${sama}`}
      draw={(ctx, w, h) => {
        // 左の ページ（緑の 表紙の 内がわ）と 右の ページ
        ctx.fillStyle = "#e9f5ee";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = GREEN;
        ctx.fillRect(0, 0, w, h * 0.2);
        drawRuby(ctx, sign, w * 0.04, h * 0.16, {
          size: h * 0.085,
          color: "#ffffff",
          align: "left",
        });
        drawRuby(ctx, title, w * 0.96, h * 0.16, {
          size: h * 0.07,
          color: "#ffffff",
          align: "right",
        });
        ctx.strokeStyle = "#9cc4ad";
        ctx.lineWidth = h * 0.006;
        ctx.beginPath();
        ctx.moveTo(w / 2, h * 0.2);
        ctx.lineTo(w / 2, h);
        ctx.stroke();
        const rows: [string, string][] = [
          [branchL, branch],
          [noL, no],
        ];
        rows.forEach(([l, v], i) => {
          const y = h * (0.38 + i * 0.22);
          drawRuby(ctx, l, w * 0.04, y, { size: h * 0.06, color: INK, align: "left" });
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(w * 0.19, y - h * 0.09, w * 0.28, h * 0.13);
          ctx.fillStyle = INK;
          ctx.font = `800 ${h * 0.09}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(v, w * 0.33, y - h * 0.025);
        });
        drawRuby(ctx, nameL, w * 0.54, h * 0.38, { size: h * 0.06, color: INK, align: "left" });
        if (name) {
          const room = w * 0.38;
          const base = h * 0.075;
          const wide = measureRuby(ctx, name, { size: base, color: INK });
          const fit = wide > room ? (base * room) / wide : base;
          drawRuby(ctx, name, w * 0.54, h * 0.56, { size: fit, color: INK, align: "left" });
        }
        drawRuby(ctx, sama, w * 0.94, h * 0.72, { size: h * 0.06, color: INK, align: "right" });
        ctx.fillStyle = "#cfe3d7";
        for (let i = 0; i < 3; i += 1)
          ctx.fillRect(w * 0.54, h * (0.8 + i * 0.06), w * 0.42, h * 0.004);
      }}
    />
  );
}

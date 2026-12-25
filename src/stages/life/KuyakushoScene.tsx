import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { LifeFinish } from "./LifeFinish";
import yakushoJson from "@content/stages/yakusho.json";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { PartsArt } from "@/factory/art-parts";
import { FLAT, glowMaterial } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { ShopOutside } from "@/factory/shop-street";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { gameDate } from "@/lib/season";
import { t, type UiKey } from "@/lib/t";
import { getWrittenName, HOME_ADDRESS } from "@/lib/yakusho-form";
import { onFx } from "@/stages/events";
import {
  ANNAI_POS,
  BENCH_ROWS,
  CALL_POS,
  cardStandGeometry,
  CLERK_Y,
  CLERK_Z,
  COUNTER_Y,
  COUNTER_Z,
  DESK_X,
  DESK_Y,
  DOOR_X,
  DOOR_Z,
  FRONT_Z,
  HAKKEN_POS,
  hakkenGeometry,
  lightGeometry,
  MY_SEAT,
  NAVY,
  ORANGE,
  PURPLE,
  ROOM_D,
  ROOM_W,
  roomGeometry,
  TEAL,
  WALL_H,
  WINDOW_X,
  YAKUSHO_BLOCKS,
  YAKUSHO_WALK,
} from "@/stages/life/kuyakusho-parts";
import { DOOR_H, DOOR_LEAF_W, doorLeafGeometry } from "@/stages/life/supermarket-parts";
import { usePlay } from "@/stages/play-store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, Shot, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 区役所（休みの日: 住所の 届け出）。docs/design/08_ランチと飲み会.md §5-2。
 * 作り物の「ひまわり区役所」の 1階。形は kuyakusho-parts.ts。
 * 進むのに 要る 字（案内板・窓口の 番号・番号札・呼び出しの 画面・記入例・在留カードの 裏）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: door・desk・bench-stand・bench-seat（すわる）・w2-stand（2番 窓口の 前）
 *   アップ: annai・ticket・kisaidai・call-board・clerk・card・juminhyo
 *   押せる 物: hakken・kisaidai・bench・madoguchi-2・door-out
 *   演出（fx）: take-ticket・calling・call-15・give-card・card-written・juminhyo・card-back
 */

/** 復習で とちゅうの 場面から 始める ときの 見た目（その 時点で すんで いる fx）。 */
const DONE_AT: Record<string, string[]> = {
  "s02-shinsei": ["take-ticket"],
  "s03-madoguchi": ["take-ticket", "calling"],
  "s04-juminhyo": ["take-ticket", "calling", "call-15", "give-card", "card-written"],
};

/** 自分の 番号札。 */
const MY_NO = 15;
/** 呼び出しの 画面の 行（番号 → 窓口）。進むと 下に 足される。 */
const CALLS: [number, number][] = [
  [11, 1],
  [12, 2],
  [13, 3],
  [14, 1],
  [MY_NO, 2],
];

/** 窓口の 人（名前の 無い 人）。区役所の 制服の ような 紺の 上着。 */
const CLERK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#3a2a20",
  hairStyle: "lowpony",
  height: 158,
  eyes: "softAlmond",
  suit: "#34507a",
  shirt: "#ffffff",
  tie: "#c46a2a",
  pants: "#2f3a4c",
  bag: false,
  eyebrow: "gentle",
  neckwear: "lanyard",
  neckColor: "#c46a2a",
  suitNeck: "open",
  bagStyle: "none",
} as AvatarConfig;

/** ほかの 窓口の 人。 */
const STAFF: { look: AvatarConfig; x: number }[] = [
  { look: { ...npcLook(3, "suit"), bag: false }, x: WINDOW_X[0] },
  { look: { ...npcLook(8, "suit"), bag: false }, x: WINDOW_X[2] },
  { look: { ...npcLook(13, "suit"), bag: false }, x: WINDOW_X[3] },
  { look: { ...npcLook(16, "suit"), bag: false }, x: WINDOW_X[5] },
];

/** 待って いる 人・窓口で 話して いる 人（名前の 無い 人）。 */
const VISITORS: { look: AvatarConfig; pos: V3; yaw: number; motion: ChibiMotion }[] = [
  { look: npcLook(4, "casual"), pos: [-4.25, 0, BENCH_ROWS[0]], yaw: Math.PI, motion: "sitting" },
  { look: npcLook(9, "casual"), pos: [0.0, 0, BENCH_ROWS[0]], yaw: Math.PI, motion: "sitting" },
  { look: npcLook(12, "suit"), pos: [-3.6, 0, BENCH_ROWS[1]], yaw: Math.PI, motion: "sitting" },
  { look: npcLook(6, "casual"), pos: [1.25, 0, BENCH_ROWS[1]], yaw: Math.PI, motion: "phone" },
  { look: npcLook(15, "casual"), pos: [-0.65, 0, BENCH_ROWS[2]], yaw: Math.PI, motion: "sitting" },
  // 窓口で 話して いる 人（1番・3番・4番）
  { look: npcLook(7, "casual"), pos: [WINDOW_X[0], 0, -2.65], yaw: Math.PI, motion: "talking" },
  { look: npcLook(11, "casual"), pos: [WINDOW_X[2], 0, -2.65], yaw: Math.PI, motion: "idle" },
  { look: npcLook(2, "suit"), pos: [WINDOW_X[3], 0, -2.75], yaw: Math.PI, motion: "talking" },
];

/** 立つ 所。 */
const DOOR_STAND: V3 = [DOOR_X, 0, 3.6];
const DESK_STAND: V3 = [DESK_X + 0.85, 0, 1.9];
const BENCH_STAND: V3 = [MY_SEAT[0], 0, MY_SEAT[2] - 0.7];
const W2 = WINDOW_X[1];
/** 2番 窓口の 前（客の いすの 右）。 */
const W2_STAND: V3 = [W2 + 0.45, 0, -2.6];

const BLOCKS: Rect[] = [
  ...YAKUSHO_BLOCKS,
  ...VISITORS.filter((v) => v.motion !== "sitting" && v.motion !== "phone").map((v) => ({
    minX: v.pos[0] - 0.25,
    maxX: v.pos[0] + 0.25,
    minZ: v.pos[2] - 0.25,
    maxZ: v.pos[2] + 0.25,
  })),
];

/** 在留カード（読める ように 本物より 大きい）。 */
const CARD_W = 0.32;
const CARD_H = 0.2;
const CARD_POS: V3 = [W2 - 0.1, COUNTER_Y, COUNTER_Z + 0.2];
/** 住民票の 写し（カードの 左。読める ように 本物より 大きい 紙）。 */
const PAPER_W = 0.3;
const PAPER_H = 0.36;
const PAPER_POS: V3 = [W2 - 0.55, COUNTER_Y, COUNTER_Z + 0.24];
/** 住民票の「住民となった年月日」（引っこした 日。届け出た 日 = ステージの 日 とは ちがう）。 */
const MOVED_IN = { m: 4, d: 1 };

/**
 * 札・カードの アップ（札を 画面の 右 3分の1 に 出す。選ぶ 問題の 窓に かくれない）。
 * 薬局の 箱の アップ（DrugstoreScene の sideShot）と 同じ 考え方。n は 札が 向く 向き（xz）。
 */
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

const INK = "#3b2c23";
const LED = "#ffb347";

/** 植木（入口の 両がわ・窓口の 間）。 */
const GREENS: GreenAt[] = [
  { p: [-6.5, 0, 4.4], kind: "leafy" },
  { p: [6.5, 0, 4.4], kind: "palm" },
  { p: [-0.6, 0, -2.75], s: 0.95, kind: "leafy" },
];

export function KuyakushoScene() {
  const annaiFace: V3 = [ANNAI_POS[0], 1.32, ANNAI_POS[2]];
  const cardFace: V3 = [CARD_POS[0], CARD_POS[1] + 0.12, CARD_POS[2] + 0.02];
  const paperFace: V3 = [PAPER_POS[0], PAPER_POS[1] + 0.18, PAPER_POS[2] + 0.04];
  useSceneLayout({
    anchors: {
      // 入って すぐ、左前の 案内板の ほうを 向く（後ろが 入口の かべなので、カメラが 真上に ならない）
      door: {
        pos: DOOR_STAND,
        yaw: Math.atan2(ANNAI_POS[0] - DOOR_STAND[0], ANNAI_POS[2] - DOOR_STAND[2]),
      },
      desk: { pos: DESK_STAND, yaw: -Math.PI / 2 },
      "bench-stand": { pos: BENCH_STAND, yaw: Math.PI },
      "bench-seat": { pos: MY_SEAT, yaw: Math.PI },
      "w2-stand": { pos: W2_STAND, yaw: Math.PI },
    },
    walk: YAKUSHO_WALK,
    blocks: BLOCKS,
    shots: {
      annai: sideShot(annaiFace, [0, 1], 2.1, 0.2, 0.45),
      // 番号札の 機械の 口から 出た 札
      ticket: {
        pos: [HAKKEN_POS[0] + 0.35, 1.25, HAKKEN_POS[2] + 0.95],
        look: [HAKKEN_POS[0] - 0.05, 0.98, HAKKEN_POS[2] + 0.2],
        fov: 42,
      },
      // 台の 上の 記入例と 家の メモ（左の かべ）
      kisaidai: {
        pos: [DESK_X + 1.9, 1.75, 1.9],
        look: [DESK_X, 1.35, 1.9],
        fov: 52,
      },
      "call-board": {
        pos: [CALL_POS[0] + 0.9, 1.55, CALL_POS[2] + 3.0],
        look: [CALL_POS[0] - 0.35, CALL_POS[1] - 0.05, CALL_POS[2]],
        fov: 46,
      },
      // 2番 窓口の 横から（前に 立つ 自分と 窓口の 人が ならんで 見える）
      clerk: {
        pos: [W2 + 1.9, 1.65, -1.7],
        look: [W2 - 0.1, 1.1, -3.4],
        fov: 46,
      },
      // 左 上から 見下ろす（右に 立つ 自分の 頭が カードに かぶらない）
      card: {
        pos: [cardFace[0] - 0.3, cardFace[1] + 0.5, cardFace[2] + 0.55],
        look: [cardFace[0], cardFace[1] - 0.02, cardFace[2]],
        fov: 40,
      },
      // 選ぶ 問題の 間（カード・紙を 画面の 右 3分の1 に 出す。まん中の 選ぶ 窓に かくれない）
      "card-side": sideShot(
        [cardFace[0], cardFace[1] + 0.03, cardFace[2]],
        [0, 1],
        0.95,
        0.35,
        0.58,
      ),
      "juminhyo-side": sideShot(
        [paperFace[0], paperFace[1] + 0.03, paperFace[2]],
        [0, 1],
        1.1,
        0.4,
        0.5,
      ),
      // 住民票の 写し（左 上から 見下ろす。右に 立つ 自分の 頭が 紙に かぶらない）
      juminhyo: {
        pos: [paperFace[0] - 0.3, paperFace[1] + 0.55, paperFace[2] + 0.6],
        look: [paperFace[0], paperFace[1] - 0.03, paperFace[2]],
        fov: 44,
      },
    },
    camera: { mode: "follow", distance: 3.6, height: 2.5 },
    bounds: { minX: -6.85, maxX: 6.85, minZ: -4.85, maxZ: 4.85, maxY: WALL_H - 0.3 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const focus = usePlay((s) => s.focus);
  const done = useMemo(() => DONE_AT[usePlay.getState().sectionId] ?? [], []);
  const [ticket, setTicket] = useState(() => done.includes("take-ticket"));
  // 呼び出しの 画面に 出て いる 行の 数（3 = 13番まで・4 = 14番まで・5 = 15番まで）
  const [calls, setCalls] = useState(() =>
    done.includes("call-15") ? 5 : done.includes("calling") ? 4 : 3,
  );
  const [card, setCard] = useState<"none" | "blank" | "written">(() =>
    done.includes("card-written") ? "written" : "none",
  );
  const [paper, setPaper] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "take-ticket") setTicket(true);
        if (id === "calling") window.setTimeout(() => setCalls((n) => Math.max(n, 4)), 1200);
        if (id === "call-15") setCalls(5);
        if (id === "give-card") setCard("blank");
        if (id === "card-written") setCard("written");
        if (id === "juminhyo") setPaper(true);
        if (id === "card-back") {
          setCard("none");
          setPaper(false);
        }
      }),
    [],
  );

  const showHakken = useWaiting("hakken");
  const showDesk = useWaiting("kisaidai");
  const showBench = useWaiting("bench");
  const showW2 = useWaiting("madoguchi-2");
  const showDoor = useWaiting("door-out");

  const room = useMemo(() => roomGeometry(), []);
  const lights = useMemo(() => lightGeometry(), []);
  const hakken = useMemo(() => hakkenGeometry(), []);
  const stand = useMemo(() => cardStandGeometry(CARD_W, CARD_H), []);
  const paperStand = useMemo(() => cardStandGeometry(PAPER_W, PAPER_H), []);
  const lightMat = useMemo(() => glowMaterial("#ffffff", 1), []);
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
      for (const g of [room, lights, hakken, stand, paperStand]) g.dispose();
      lightMat.dispose();
      glassMat.dispose();
    },
    [room, lights, hakken, stand, paperStand, lightMat, glassMat],
  );

  const sign = t("yakusho.sign");

  return (
    <>
      <hemisphereLight args={["#ffffff", "#d8d2c4", 1.8]} />
      <directionalLight position={[2, 8, 4]} intensity={0.9} color="#ffffff" />
      <ambientLight intensity={0.42} color="#fffaf0" />
      <pointLight position={[-3, 2.8, -1]} intensity={4.5} distance={11} color="#ffffff" />
      <pointLight position={[3, 2.8, 1.5]} intensity={4} distance={11} color="#ffffff" />
      <color attach="background" args={["#b8e8ff"]} />
      <ShopOutside front={FRONT_Z} seed={37} />
      <mesh geometry={room} material={FLAT} />
      <PartsArt geo={room} />
      <LifeFinish kind="ward" />
      <mesh geometry={lights} material={lightMat} raycast={() => null} />
      <WalkSurface size={[ROOM_W, ROOM_D]} center={[0, 0]} />

      <AutoDoor glass={glassMat} />

      {/* 区役所の 名前（おくの かべの 上。紺の 板に 白い 字） */}
      <CanvasPanel
        width={3.2}
        height={0.5}
        position={[0, 2.82, -4.995]}
        fontText={sign}
        draw={(ctx, w, h) => {
          ctx.fillStyle = NAVY;
          ctx.fillRect(0, 0, w, h);
          // ひまわりの 形（字の 無い しるし）
          const cx = h * 0.55;
          const cy = h * 0.5;
          ctx.fillStyle = "#ffd23f";
          for (let i = 0; i < 10; i += 1) {
            const a = (i / 10) * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(
              cx + Math.cos(a) * h * 0.2,
              cy + Math.sin(a) * h * 0.2,
              h * 0.12,
              h * 0.06,
              a,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
          ctx.fillStyle = "#8a5a2b";
          ctx.beginPath();
          ctx.arc(cx, cy, h * 0.12, 0, Math.PI * 2);
          ctx.fill();
          drawRuby(ctx, sign, w * 0.56, h * 0.76, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <WordSpot
        word="kuyakusho"
        position={[0.25, 2.82, -4.95]}
        size={[2.4, 0.5]}
        marker={[1.85, 2.82, -4.85]}
      />

      {/* 窓口の グループの 札（天井から。こい 色の 板に 白い 字） */}
      <HangSign k="yakusho.area.jumin" pos={[-3.6, 2.66, -3.0]} w={5.2} bg={TEAL} />
      <HangSign k="yakusho.area.hoken" pos={[2.4, 2.66, -3.0]} w={3.0} bg={ORANGE} />
      <HangSign k="yakusho.area.zei" pos={[5.6, 2.66, -3.0]} w={1.4} bg={PURPLE} />
      {/* 窓口の 番号（大きい 数字） */}
      {WINDOW_X.map((x, i) => (
        <CanvasPanel
          key={i}
          width={0.42}
          height={0.42}
          position={[x, 2.2, COUNTER_Z + 0.25]}
          doubleSide
          draw={(ctx, w, h) => {
            ctx.fillStyle = i < 3 ? TEAL : i < 5 ? ORANGE : PURPLE;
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
      <WordSpot
        word="madoguchi"
        position={[WINDOW_X[0], 2.2, COUNTER_Z + 0.3]}
        size={[0.42, 0.42]}
        marker={[WINDOW_X[0] - 0.4, 2.3, COUNTER_Z + 0.35]}
      />

      {/* 呼び出しの 画面（こい 画面に 白い 字。番号は 光る だいだい色） */}
      <CallBoard calls={calls} />

      {/* 案内板 */}
      <AnnaiBoard />

      {/* 番号札の 機械（押すと 札が 出る） */}
      <Interactable
        id="hakken"
        approach={[HAKKEN_POS[0], HAKKEN_POS[2] + 0.75]}
        marker={[HAKKEN_POS[0], 1.6, HAKKEN_POS[2] + 0.2]}
        disabled={!showHakken}
      >
        <mesh geometry={hakken} material={FLAT} />
        <mesh position={[HAKKEN_POS[0], 0.7, HAKKEN_POS[2]]}>
          <boxGeometry args={[0.6, 1.4, 0.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <HakkenFace />
      <CanvasPanel
        width={0.5}
        height={0.24}
        position={[HAKKEN_POS[0], 2.0, HAKKEN_POS[2] - 0.1]}
        doubleSide
        fontText={t("yakusho.hakken")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = TEAL;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("yakusho.hakken"), w / 2, h * 0.8, {
            size: h * 0.44,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <WordSpot
        word="bangofuda"
        position={[HAKKEN_POS[0], 2.0, HAKKEN_POS[2] - 0.07]}
        size={[0.5, 0.24]}
        marker={[HAKKEN_POS[0] + 0.4, 2.05, HAKKEN_POS[2]]}
      />
      <WhySpot
        why="bangofuda"
        position={[HAKKEN_POS[0], 0.6, HAKKEN_POS[2]]}
        size={[0.55, 1.2, 0.45]}
        markerUp={-0.55}
      />
      {/* 出て きた 番号札（アップの 間だけ。札の 字は 3D の 中に 書く） */}
      {ticket && focus === "ticket" && <Ticket />}

      {/* 申請書を 書く 台（押すと 申請書の 画面） */}
      <Interactable
        id="kisaidai"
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

      {/* 窓口の 人（2番が 話す 人） */}
      <Interactable
        id="madoguchi-2"
        approach={[W2_STAND[0], W2_STAND[2]]}
        marker={[W2, 1.85, CLERK_Z]}
        disabled={!showW2}
      >
        <group position={[W2, 0, CLERK_Z]}>
          <group position={[0, CLERK_Y, 0]}>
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
        <group key={i} position={[s.x, CLERK_Y, CLERK_Z]}>
          <Suspense fallback={null}>
            <Chibi config={s.look} motion={i % 2 ? "talking" : "idle"} phase={i * 1.3} />
          </Suspense>
        </group>
      ))}

      {/* 待って いる 人・窓口の 客 */}
      {VISITORS.map((v, i) => (
        <group key={i} position={v.pos} rotation={[0, v.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi detail="far" config={v.look} motion={v.motion} phase={i * 1.1} />
          </Suspense>
        </group>
      ))}
      {/* 受付の 人（入口の 右） */}
      <group position={[6.45, 0, 2.5]} rotation={[0, -Math.PI / 2, 0]}>
        <Suspense fallback={null}>
          <Chibi
            detail="far"
            config={{ ...npcLook(5, "suit"), bag: false }}
            motion="idle"
            phase={0.4}
          />
        </Suspense>
      </group>
      {/* 受付の 札（部屋の 側だけに 字。うらから 見ると 字が 左右 逆に なるので、うらは 紺の 板） */}
      <mesh position={[5.7, 1.25, 2.5]} raycast={() => null}>
        <boxGeometry args={[0.02, 0.26, 0.7]} />
        <meshStandardMaterial color={NAVY} />
      </mesh>
      <CanvasPanel
        width={0.7}
        height={0.26}
        position={[5.685, 1.25, 2.5]}
        rotation={[0, -Math.PI / 2, 0]}
        fontText={t("yakusho.annai.title")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = NAVY;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("yakusho.annai.title"), w / 2, h * 0.8, {
            size: h * 0.46,
            color: "#ffffff",
            align: "center",
          });
        }}
      />

      {/* 在留カード（窓口の カウンターの 上。裏を 見せる） */}
      {card !== "none" && (
        <group position={CARD_POS}>
          {/* 台の 板も カードと 同じ だけ 後ろに かたむける（板が カードの 前に 出ない） */}
          <group position={[0, 0.01, 0]} rotation={[-0.32, 0, 0]}>
            <mesh geometry={stand} material={FLAT} raycast={() => null} />
            <CardBack written={card === "written"} />
          </group>
          <WordSpot
            word="zairyu-card"
            position={[0, 0.12, 0.04]}
            size={[CARD_W, CARD_H]}
            marker={[-CARD_W / 2 - 0.08, 0.2, 0.06]}
          />
        </group>
      )}

      {/* 住民票の 写し（カードの 左。窓口の 人が わたした 紙） */}
      {paper && (
        <group position={PAPER_POS}>
          {/* 台の 板も カードと 同じ だけ 後ろに かたむける（板が カードの 前に 出ない） */}
          <group position={[0, 0.01, 0]} rotation={[-0.32, 0, 0]}>
            <mesh geometry={paperStand} material={FLAT} raycast={() => null} />
            <Juminhyo />
          </group>
          <WordSpot
            word="juminhyo"
            position={[0, 0.2, 0.06]}
            size={[PAPER_W, PAPER_H]}
            marker={[PAPER_W / 2 + 0.08, 0.3, 0.06]}
          />
        </group>
      )}

      {/* 植木・時計・ごみ箱 */}
      <OfficeGreens at={GREENS} />
      <Prop url="station/wall-clock" position={[6.98, 0, -1.9]} rotationY={-Math.PI / 2} />
      <Prop url="office/recycling" position={[-6.5, 0, -2.7]} rotationY={Math.PI / 2} />
      <Prop url="office/printer" position={[4.4, 0, -4.6]} />

      {/* 出口（自動ドア） */}
      <Interactable
        id="door-out"
        approach={[DOOR_X, 4.4]}
        marker={[DOOR_X, 1.7, DOOR_Z - 0.2]}
        disabled={!showDoor}
      >
        <mesh position={[DOOR_X, DOOR_H / 2, DOOR_Z]}>
          <boxGeometry args={[DOOR_LEAF_W * 2, DOOR_H, 0.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <Ready />
    </>
  );
}

/** 天井から 下げた 窓口の グループの 札（両面）。銀行（GinkoScene）でも 使う。 */
export function HangSign({ k, pos, w, bg }: { k: UiKey; pos: V3; w: number; bg: string }) {
  const text = t(k);
  return (
    <CanvasPanel
      width={w}
      height={0.34}
      position={pos}
      doubleSide
      fontText={text}
      draw={(ctx, cw, ch) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);
        drawRuby(ctx, text, cw / 2, ch * 0.82, {
          size: ch * 0.46,
          color: "#ffffff",
          align: "center",
        });
      }}
    />
  );
}

/** 呼び出しの 画面。上に「お呼び出し」、下に 番号と 窓口の 表（新しい 番号が いちばん 下）。 */
/** still: 自分の 番号を 点めつ させない（日本の なぜ？の 写真。src/app/why-shots.tsx）。 */
export function CallBoard({ calls, still = false }: { calls: number; still?: boolean }) {
  const title = t("yakusho.call.title");
  const noL = t("yakusho.call.no");
  const madoL = t("yakusho.call.mado");
  const rows = CALLS.slice(Math.max(0, calls - 3), calls);
  const [blink, setBlink] = useState(true);
  useEffect(() => {
    if (calls < 5 || still) return;
    const id = window.setInterval(() => setBlink((b) => !b), 500);
    return () => window.clearInterval(id);
  }, [calls, still]);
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
        ctx.fillStyle = "#3b4350";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#10151c";
        ctx.fillRect(w * 0.02, h * 0.03, w * 0.96, h * 0.94);
        // 上の 帯
        ctx.fillStyle = TEAL;
        ctx.fillRect(w * 0.02, h * 0.03, w * 0.96, h * 0.22);
        const white = { color: "#ffffff" } as const;
        drawRuby(ctx, title, w / 2, h * 0.21, { ...white, size: h * 0.12, align: "center" });
        drawRuby(ctx, noL, w * 0.3, h * 0.4, { ...white, size: h * 0.08, align: "center" });
        drawRuby(ctx, madoL, w * 0.72, h * 0.4, { ...white, size: h * 0.08, align: "center" });
        ctx.fillStyle = "#3b4350";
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

/** 案内板（紺の わくに 白い 板。窓口の 番号と 中身の 表）。 */
function AnnaiBoard() {
  const title = t("yakusho.annai.title");
  const mado = t("yakusho.annai.mado");
  const rows: [UiKey, UiKey, string][] = [
    ["yakusho.annai.n1", "yakusho.annai.r1", TEAL],
    ["yakusho.annai.n2", "yakusho.annai.r2", ORANGE],
    ["yakusho.annai.n3", "yakusho.annai.r3", PURPLE],
    ["yakusho.annai.n4", "yakusho.annai.r4", "#6b7785"],
  ];
  const texts = rows.map(([n, r]) => `${t(n)}${t(r)}`).join("");
  return (
    <CanvasPanel
      width={1.24}
      height={1.14}
      ppm={520}
      position={[ANNAI_POS[0], 1.32, ANNAI_POS[2]]}
      fontText={`${title}${mado}${texts}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, w, h * 0.17);
        drawRuby(ctx, title, w / 2, h * 0.14, {
          size: h * 0.085,
          color: "#ffffff",
          align: "center",
        });
        drawRuby(ctx, mado, w * 0.15, h * 0.27, { size: h * 0.045, color: INK, align: "center" });
        rows.forEach(([n, r, bg], i) => {
          const y0 = h * (0.31 + i * 0.17);
          ctx.fillStyle = bg;
          ctx.fillRect(w * 0.03, y0, w * 0.24, h * 0.14);
          drawRuby(ctx, t(n), w * 0.15, y0 + h * 0.105, {
            size: h * 0.07,
            color: "#ffffff",
            align: "center",
          });
          drawRuby(ctx, t(r), w * 0.31, y0 + h * 0.105, {
            size: h * 0.06,
            color: INK,
            align: "left",
          });
          ctx.fillStyle = "#d9e1ea";
          ctx.fillRect(w * 0.03, y0 + h * 0.155, w * 0.94, h * 0.004);
        });
      }}
    />
  );
}

/** 番号札の 機械の 画面（「住民登録」の ボタン）。 */
export function HakkenFace() {
  const btn = t("yakusho.hakken.btn");
  return (
    <CanvasPanel
      width={0.44}
      height={0.3}
      ppm={900}
      position={[HAKKEN_POS[0], 1.2, HAKKEN_POS[2] + 0.085]}
      rotation={[-0.35, 0, 0]}
      emissive
      fontText={btn}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#eaf3fb";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = TEAL;
        ctx.fillRect(w * 0.08, h * 0.28, w * 0.84, h * 0.46);
        drawRuby(ctx, btn, w / 2, h * 0.62, { size: h * 0.17, color: "#ffffff", align: "center" });
      }}
    />
  );
}

/** 機械の 口から 出た 番号札（白い 紙に 大きい 番号）。 */
export function Ticket() {
  const kind = t("yakusho.ticket.kind");
  const wait = t("yakusho.ticket.wait");
  const sign = t("yakusho.sign");
  return (
    <CanvasPanel
      width={0.16}
      height={0.22}
      ppm={2400}
      position={[HAKKEN_POS[0], 0.9, HAKKEN_POS[2] + 0.26]}
      rotation={[-0.5, 0, 0]}
      fontText={`${kind}${wait}${sign}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, sign, w / 2, h * 0.15, { size: h * 0.06, color: INK, align: "center" });
        ctx.fillStyle = TEAL;
        ctx.fillRect(w * 0.08, h * 0.2, w * 0.84, h * 0.13);
        drawRuby(ctx, kind, w / 2, h * 0.3, { size: h * 0.07, color: "#ffffff", align: "center" });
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

/** 台の 上の かべの 記入例と、台に 置いた 家の 住所の メモ（+x を 向く）。 */
function DeskBoards() {
  const rei = t("yakusho.kinyurei");
  const desk = t("yakusho.desk");
  const ex: [UiKey, UiKey][] = [
    ["yform.name", "yakusho.rei.name"],
    ["yform.kana", "yakusho.rei.kana"],
    ["yform.country", "yakusho.rei.country"],
    ["yform.address", "yakusho.rei.address"],
  ];
  const memo = t("yform.memo");
  const exText = ex.map(([a, b]) => `${t(a)}${t(b)}`).join("");
  const memoText = HOME_ADDRESS.map((a) => `${t(a.key)}${t(a.value)}`).join("");
  return (
    <>
      {/* 台の 上の 札 */}
      <CanvasPanel
        width={1.9}
        height={0.3}
        position={[-6.98, 2.55, 1.9]}
        rotation={[0, Math.PI / 2, 0]}
        fontText={desk}
        draw={(ctx, w, h) => {
          ctx.fillStyle = NAVY;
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
        height={0.82}
        ppm={700}
        position={[-6.98, 1.82, 1.6]}
        rotation={[0, Math.PI / 2, 0]}
        fontText={`${rei}${exText}`}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = NAVY;
          ctx.lineWidth = h * 0.015;
          ctx.strokeRect(0, 0, w, h);
          ctx.fillStyle = "#c8382e";
          ctx.fillRect(w * 0.03, h * 0.05, w * 0.2, h * 0.15);
          drawRuby(ctx, rei, w * 0.13, h * 0.17, {
            size: h * 0.075,
            color: "#ffffff",
            align: "center",
          });
          ex.forEach(([a, b], i) => {
            const y = h * (0.37 + i * 0.17);
            drawRuby(ctx, t(a), w * 0.03, y, { size: h * 0.055, color: "#57606a", align: "left" });
            // 住所の 行は 長いので 字を 小さく する（板から はみ出さない）
            const size = b === "yakusho.rei.address" ? h * 0.046 : h * 0.068;
            drawRuby(ctx, t(b), w * 0.27, y, { size, color: INK, align: "left" });
            ctx.fillStyle = "#d9e1ea";
            ctx.fillRect(w * 0.03, y + h * 0.04, w * 0.94, h * 0.004);
          });
        }}
      />
      {/* 家の 住所の メモ（台の 上に 置いた 紙。小さい 所から 書いて ある） */}
      <CanvasPanel
        width={0.36}
        height={0.42}
        ppm={1400}
        position={[DESK_X + 0.12, DESK_Y + 0.008, 2.45]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        fontText={`${memo}${memoText}`}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fff9e8";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, memo, w / 2, h * 0.12, {
            size: h * 0.06,
            color: "#7a5418",
            align: "center",
          });
          HOME_ADDRESS.forEach((a, i) => {
            const y = h * (0.26 + i * 0.13);
            drawRuby(ctx, t(a.key), w * 0.06, y, {
              size: h * 0.05,
              color: "#7a5418",
              align: "left",
            });
            drawRuby(ctx, t(a.value), w * 0.32, y, { size: h * 0.06, color: INK, align: "left" });
          });
        }}
      />
    </>
  );
}

/**
 * 在留カードの 裏（住居地記載欄）。欄は「届出年月日・住居地・記載者印」（出入国在留管理庁の 見本と 同じ 並び。
 * docs/research/日本の生活.md）。本物の 模様・ロゴは 描かない。written の とき 1行目に 今日の 日と 新しい 住所。
 */
export function CardBack({ written }: { written: boolean }) {
  const title = t("yakusho.card.title");
  const dateL = t("yakusho.card.date");
  const addrL = t("yakusho.card.addr");
  const stampL = t("yakusho.card.stamp");
  const chief = t("yakusho.card.chief");
  const value = t("yakusho.card.value");
  const [m, day] = (yakushoJson.day ?? "04-11").split("-").map(Number);
  const date = t("yakusho.card.dateFmt", { y: gameDate().getFullYear(), m: m ?? 4, d: day ?? 11 });
  return (
    <CanvasPanel
      width={CARD_W}
      height={CARD_H}
      ppm={3000}
      position={[0, CARD_H / 2, 0.004]}
      deps={[written]}
      fontText={`${title}${dateL}${addrL}${stampL}${chief}${value}${date}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#eef5fb";
        ctx.fillRect(0, 0, w, h);
        // 角の まるい カードの ふち
        ctx.strokeStyle = "#a9c3da";
        ctx.lineWidth = h * 0.012;
        ctx.strokeRect(h * 0.01, h * 0.01, w - h * 0.02, h - h * 0.02);
        drawRuby(ctx, title, w / 2, h * 0.13, { size: h * 0.06, color: INK, align: "center" });
        const cols = [0.04, 0.27, 0.78, 0.96];
        ctx.fillStyle = "#d5e4f1";
        ctx.fillRect(w * cols[0]!, h * 0.17, w * (cols[3]! - cols[0]!), h * 0.09);
        drawRuby(ctx, dateL, w * ((cols[0]! + cols[1]!) / 2), h * 0.245, {
          size: h * 0.04,
          color: INK,
          align: "center",
        });
        drawRuby(ctx, addrL, w * ((cols[1]! + cols[2]!) / 2), h * 0.245, {
          size: h * 0.045,
          color: INK,
          align: "center",
        });
        drawRuby(ctx, stampL, w * ((cols[2]! + cols[3]!) / 2), h * 0.245, {
          size: h * 0.035,
          color: INK,
          align: "center",
        });
        // 罫線（4行）
        ctx.strokeStyle = "#8fb0cc";
        ctx.lineWidth = h * 0.005;
        for (let r = 0; r <= 4; r += 1) {
          const y = h * (0.26 + r * 0.13);
          ctx.beginPath();
          ctx.moveTo(w * cols[0]!, y);
          ctx.lineTo(w * cols[3]!, y);
          ctx.stroke();
        }
        for (const c of cols) {
          ctx.beginPath();
          ctx.moveTo(w * c, h * 0.17);
          ctx.lineTo(w * c, h * 0.78);
          ctx.stroke();
        }
        if (written) {
          drawRuby(ctx, date, w * ((cols[0]! + cols[1]!) / 2), h * 0.36, {
            size: h * 0.036,
            color: INK,
            align: "center",
          });
          // 記載者印の わくに 重ならない ように、入らない ときは 字を 小さく する
          const room = w * (cols[2]! - cols[1]! - 0.02);
          const wide = measureRuby(ctx, value, { size: h * 0.036, color: INK });
          drawRuby(ctx, value, w * (cols[1]! + 0.01), h * 0.36, {
            size: h * 0.036 * Math.min(1, room / wide),
            color: INK,
            align: "left",
          });
          // 区長の 印（赤い わく）
          ctx.strokeStyle = "#c8382e";
          ctx.lineWidth = h * 0.008;
          ctx.strokeRect(
            w * (cols[2]! + 0.01),
            h * 0.285,
            w * (cols[3]! - cols[2]! - 0.02),
            h * 0.09,
          );
          drawRuby(ctx, chief, w * ((cols[2]! + cols[3]!) / 2), h * 0.355, {
            size: h * 0.026,
            color: "#c8382e",
            align: "center",
          });
        }
      }}
    />
  );
}

/**
 * 住民票の 写し（作り物の 区役所の 紙）。氏名は 学生が 申請書に 書いた ローマ字。
 * 「住民となった年月日」（引っこした 日）と「届出年月日」（今日）の 2つの 日が ある（docs/research/日本の生活.md）。
 * 本物の 様式・すかし・公印は 描かない。
 */
function Juminhyo() {
  const title = t("yakusho.jumin.title");
  const nameL = t("yakusho.jumin.name");
  const addrL = t("yakusho.jumin.addr");
  const sinceL = t("yakusho.jumin.since");
  const filedL = t("yakusho.jumin.filed");
  const proof = t("yakusho.jumin.proof");
  const chief = t("yakusho.card.chief");
  const addr = t("yakusho.card.value");
  const name = getWrittenName();
  const year = gameDate().getFullYear();
  const [m, day] = (yakushoJson.day ?? "04-11").split("-").map(Number);
  const filed = t("yakusho.card.dateFmt", { y: year, m: m ?? 4, d: day ?? 11 });
  const since = t("yakusho.card.dateFmt", { y: year, m: MOVED_IN.m, d: MOVED_IN.d });
  const rows: [string, string, number][] = [
    [nameL, name, 0.05],
    [addrL, addr, 0.034],
    [sinceL, since, 0.042],
    [filedL, filed, 0.042],
  ];
  return (
    <CanvasPanel
      width={PAPER_W}
      height={PAPER_H}
      ppm={2600}
      position={[0, PAPER_H / 2, 0.004]}
      fontText={`${title}${nameL}${addrL}${sinceL}${filedL}${proof}${chief}${addr}${since}${filed}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffefa";
        ctx.fillRect(0, 0, w, h);
        // 写しの 紙の うすい 地紋（字の 無い 細い 線）
        ctx.strokeStyle = "#e6eef5";
        ctx.lineWidth = h * 0.002;
        for (let y = h * 0.02; y < h; y += h * 0.02) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        drawRuby(ctx, title, w / 2, h * 0.11, { size: h * 0.06, color: INK, align: "center" });
        const x0 = w * 0.05;
        const x1 = w * 0.36;
        const x2 = w * 0.95;
        ctx.strokeStyle = "#8a96a3";
        ctx.lineWidth = h * 0.004;
        rows.forEach(([label, value, size], i) => {
          const top = h * (0.16 + i * 0.15);
          const bottom = top + h * 0.15;
          ctx.fillStyle = "#eef2f6";
          ctx.fillRect(x0, top, x1 - x0, bottom - top);
          ctx.strokeRect(x0, top, x2 - x0, bottom - top);
          ctx.beginPath();
          ctx.moveTo(x1, top);
          ctx.lineTo(x1, bottom);
          ctx.stroke();
          drawRuby(ctx, label, (x0 + x1) / 2, top + h * 0.105, {
            size: h * (label === sinceL ? 0.022 : 0.03),
            color: INK,
            align: "center",
          });
          if (value) {
            // 長い 名前・住所は 枠に 入る まで 字を 小さく する
            const room = x2 - x1 - w * 0.04;
            const wide = measureRuby(ctx, value, { size: h * size, color: INK });
            const fit = wide > room ? (h * size * room) / wide : h * size;
            drawRuby(ctx, value, x1 + w * 0.02, top + h * 0.105, {
              size: fit,
              color: INK,
              align: "left",
            });
          }
        });
        drawRuby(ctx, proof, w / 2, h * 0.86, { size: h * 0.028, color: INK, align: "center" });
        // 区長の 印（赤い わく）
        ctx.strokeStyle = "#c8382e";
        ctx.lineWidth = h * 0.006;
        ctx.strokeRect(w * 0.62, h * 0.885, w * 0.3, h * 0.085);
        drawRuby(ctx, chief, w * 0.77, h * 0.95, {
          size: h * 0.026,
          color: "#c8382e",
          align: "center",
        });
      }}
    />
  );
}

/** 自動ドア（2まいの ガラス）。自分が 近づくと 左右に 開く。薬局・スーパーの 自動ドアと 同じ 形。銀行でも 使う。 */
export function AutoDoor({ glass }: { glass: THREE.Material }) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const open = useRef(0);
  const frame = useMemo(() => doorLeafGeometry(), []);
  useEffect(() => () => frame.dispose(), [frame]);
  useFrame((_, dt) => {
    const near = Math.abs(player.pos.x - DOOR_X) < 1.3 && player.pos.z > 3.6;
    open.current += ((near ? 1 : 0) - open.current) * Math.min(1, dt * 4);
    const slide = open.current * (DOOR_LEAF_W - 0.08);
    if (left.current) left.current.position.x = DOOR_X - DOOR_LEAF_W / 2 - slide;
    if (right.current) right.current.position.x = DOOR_X + DOOR_LEAF_W / 2 + slide;
  });
  return (
    <>
      {[left, right].map((ref, i) => (
        <group
          key={i}
          ref={ref}
          position={[DOOR_X + (i === 0 ? -1 : 1) * (DOOR_LEAF_W / 2), 0, DOOR_Z]}
        >
          <mesh geometry={frame} material={FLAT} raycast={() => null} />
          <mesh position={[0, DOOR_H / 2, 0]} material={glass} raycast={() => null}>
            <boxGeometry args={[DOOR_LEAF_W - 0.1, DOOR_H - 0.18, 0.01]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

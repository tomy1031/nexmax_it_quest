import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { LifeFinish } from "./LifeFinish";
import { Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { ArtQuads } from "@/factory/art";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT, glowMaterial } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { ShopOutside } from "@/factory/town-backdrop";
import { getWrittenName } from "@/lib/paper-form";
import { speakJa } from "@/lib/speak";
import { DEFAULT_AVATAR, useGame, type AvatarConfig } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  BENCH_ROWS,
  CALL_POS,
  CLINIC_BLOCKS,
  CLINIC_POSTERS,
  CLINIC_WALK,
  CLIP_POS,
  COUNTER_FRONT_Z,
  DOC_DESK_X,
  DOC_DESK_Z,
  DOCTOR_POS,
  DOOR_X,
  FRONT_Z,
  KANBAN_POS,
  lightGeometry,
  MINT,
  MY_SEAT,
  paperStandGeometry,
  PART_Z,
  PATIENT_SEAT,
  READER_POS,
  readerGeometry,
  RECEPTION_POS,
  ROOM1_DOOR_X,
  ROOM2_DOOR_X,
  roomGeometry,
  ROOM_D,
  ROOM_W,
  TEAL,
  TRAY_POS,
  WALL_H,
} from "@/stages/life/clinic-parts";
import { AutoDoor, HangSign } from "@/stages/life/KuyakushoScene";
import { DOOR_H, DOOR_LEAF_W, drawStreet } from "@/stages/life/supermarket-parts";
import { usePlay } from "@/stages/play-store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Shot, V3 } from "@/three/layout";

/**
 * クリニック（病院の 受付と 診察）。docs/design/08_ランチと飲み会.md §5-5。
 * 作り物の「わたぐもクリニック」（内科）。形は clinic-parts.ts。部屋の 大きさと 入口は 区役所と 同じ。
 * 進むのに 要る 字（ビルの 案内・受付／会計の 札・カードリーダーの 画面・呼び出しの 画面・診察室の 番号・処方せん）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: street（外の 歩道）・uketsuke-stand・bench-stand・bench-seat（すわる）・patient-seat・patient-stand・room-door
 *   アップ: kanban・kanban-side・reception・reader・call-board・call-side・doctor・shohosen・shohosen-side
 *   押せる 物: uketsuke・card-reader・bench・shinsatsu-2・shinsatsu-out・door-out
 *   演出（fx）: card-read・card-ok・clipboard・hand-in・calling・call-me（名前を 声で 呼ぶ）・aan・pay・shohosen
 */

/** 復習で とちゅうの 場面から 始める ときの 見た目（その 時点で すんで いる fx）。 */
const DONE_AT: Record<string, string[]> = {
  "s04-monshin": ["card-read", "card-ok", "clipboard"],
  "s05-shinsatsu": ["card-read", "card-ok", "clipboard", "hand-in", "calling"],
  "s06-kaikei": ["card-read", "card-ok", "clipboard", "hand-in", "calling", "call-me"],
};

/** 自分の 受付番号。 */
const MY_NO = 12;
/** 呼び出しの 画面の 行（番号 → 診察室）。 */
const CALLS: [number, number][] = [
  [9, 2],
  [10, 1],
  [11, 1],
  [MY_NO, 2],
];

/** 受付の 人（名前の 無い 人。水色の 制服）。 */
const RECEPTION: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#3a2a20",
  hairStyle: "lowbuns",
  height: 158,
  eyes: "softRound",
  suit: "#9fdcd3",
  shirt: "#ffffff",
  tie: "#2f8f9a",
  pants: "#3b4350",
  bag: false,
  suitStyle: "noCollar",
  suitNeck: "scarf",
  bagStyle: "none",
} as AvatarConfig;

/** 医者（名前の 無い 人。白衣と めがね）。 */
const DOCTOR: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "m",
  hair: "#55524f",
  hairStyle: "shichisan",
  height: 170,
  eyes: "softAlmond",
  suit: "#ffffff",
  shirt: "#cfe8f6",
  tie: "#2f8f9a",
  pants: "#3b4350",
  glasses: true,
  glassesStyle: "round",
  bag: false,
  eyebrow: "straight",
  mouth: "soft",
  cheek: "oval",
  faceShape: "oval",
  bagStyle: "none",
} as AvatarConfig;

/** 待合室の 人・会計の 人（名前の 無い 人）。 */
const VISITORS: { look: AvatarConfig; pos: V3; yaw: number; motion: ChibiMotion }[] = [
  { look: npcLook(4, "casual"), pos: [-5.025, 0, BENCH_ROWS[0]], yaw: Math.PI, motion: "sitting" },
  { look: npcLook(12, "suit"), pos: [-1.825, 0, BENCH_ROWS[0]], yaw: Math.PI, motion: "sitting" },
  { look: npcLook(6, "casual"), pos: [-4.375, 0, BENCH_ROWS[1]], yaw: Math.PI, motion: "phone" },
  { look: npcLook(15, "casual"), pos: [-1.175, 0, BENCH_ROWS[1]], yaw: Math.PI, motion: "sitting" },
  { look: npcLook(9, "casual"), pos: [5.7, 0, 1.45], yaw: Math.PI, motion: "idle" },
];

/** 立つ 所。 */
const STREET: V3 = [3.4, 0, 7.6];
const UKETSUKE_STAND: V3 = [RECEPTION_POS[0], 0, 1.55];
const READER_STAND: V3 = [READER_POS[0], 0, 1.55];
const BENCH_STAND: V3 = [MY_SEAT[0], 0, MY_SEAT[2] - 0.7];
const ROOM_DOOR: V3 = [ROOM2_DOOR_X, 0, -0.5];
const PATIENT_STAND: V3 = [PATIENT_SEAT[0], 0, PATIENT_SEAT[2] + 0.7];

/** 処方せん（読める ように 本物より 大きい）と 診察券。 */
const RX_W = 0.3;
const RX_H = 0.36;
const RX_POS: V3 = [TRAY_POS[0] + 0.02, TRAY_POS[1] + 0.02, TRAY_POS[2]];
const CARD_POS: V3 = [TRAY_POS[0] - 0.32, TRAY_POS[1] + 0.02, TRAY_POS[2] + 0.02];

/** 札の アップ（札を 画面の 右 3分の1 に 出す。選ぶ 問題の 窓に かくれない）。区役所・銀行と 同じ 考え方。 */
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

const INK = "#24343a";
const LED = "#ffb347";

/** 植木（入口の 右・待合の すみ）。 */
const GREENS: GreenAt[] = [
  { p: [3.1, 0, 4.45], kind: "leafy", s: 0.9 },
  { p: [-6.5, 0, 4.4], kind: "palm" },
];

export function ClinicScene() {
  const kanbanFace: V3 = [KANBAN_POS[0], 1.75, KANBAN_POS[2] + 0.03];
  const rxFace: V3 = [RX_POS[0], RX_POS[1] + RX_H / 2 + 0.02, RX_POS[2]];
  useSceneLayout({
    anchors: {
      street: { pos: STREET, yaw: Math.PI },
      "uketsuke-stand": { pos: UKETSUKE_STAND, yaw: Math.PI },
      "bench-stand": { pos: BENCH_STAND, yaw: Math.PI },
      "bench-seat": { pos: MY_SEAT, yaw: Math.PI },
      "patient-seat": { pos: PATIENT_SEAT, yaw: Math.PI / 2 },
      "patient-stand": { pos: PATIENT_STAND, yaw: Math.PI / 2 },
      "room-door": { pos: ROOM_DOOR, yaw: 0 },
    },
    walk: CLINIC_WALK,
    blocks: CLINIC_BLOCKS,
    shots: {
      // ビルの 案内（外。歩道から 見上げる）
      kanban: {
        pos: [kanbanFace[0] + 0.5, 1.85, kanbanFace[2] + 2.2],
        look: [kanbanFace[0], 1.7, kanbanFace[2]],
        fov: 46,
      },
      "kanban-side": sideShot(kanbanFace, [0, 1], 2.3, 0.15, 0.55),
      // 受付（自分と 受付の 人が ならんで 見える）
      reception: {
        pos: [RECEPTION_POS[0] - 1.6, 1.75, 3.3],
        look: [RECEPTION_POS[0] + 0.3, 1.15, 0.2],
        fov: 46,
      },
      // カードリーダーの 画面
      reader: {
        pos: [READER_POS[0] + 0.12, READER_POS[1] + 0.48, READER_POS[2] + 0.62],
        look: [READER_POS[0], READER_POS[1] + 0.26, READER_POS[2] - 0.06],
        fov: 40,
      },
      "call-board": {
        pos: [CALL_POS[0] + 0.9, 1.45, CALL_POS[2] + 3.4],
        look: [CALL_POS[0] - 0.2, CALL_POS[1] - 0.05, CALL_POS[2]],
        fov: 46,
      },
      // 診察室の 番号を 読む 問題の 間（画面を 右 3分の1 に 出す）
      "call-side": sideShot(CALL_POS, [0, 1], 3.4, -0.7, 0.55),
      // 診察室 2（入口の 左の すみから。医者と すわった 自分が 見える）
      doctor: {
        pos: [-2.3, 1.75, -1.7],
        look: [0.1, 0.95, -3.1],
        fov: 50,
      },
      shohosen: {
        pos: [rxFace[0] - 0.25, rxFace[1] + 0.35, rxFace[2] + 0.7],
        look: [rxFace[0] - 0.05, rxFace[1] - 0.02, rxFace[2]],
        fov: 42,
      },
      "shohosen-side": sideShot(rxFace, [0, 1], 1.0, 0.3, 0.55),
    },
    camera: { mode: "follow", distance: 3.6, height: 2.5 },
    bounds: { minX: -6.85, maxX: 9.5, minZ: -4.85, maxZ: 9.8, maxY: WALL_H - 0.3 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const done = useMemo(() => DONE_AT[usePlay.getState().sectionId] ?? [], []);
  const [reader, setReader] = useState<0 | 1 | 2>(() =>
    done.includes("card-ok") ? 0 : done.includes("card-read") ? 1 : 0,
  );
  const [calls, setCalls] = useState(() =>
    done.includes("call-me") ? 4 : done.includes("calling") ? 3 : 2,
  );
  const [rx, setRx] = useState(false);
  const [aan, setAan] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "card-read") setReader(1);
        if (id === "card-ok") {
          setReader(2);
          // 少し したら はじめの 画面に もどる（カードは 自分が 持ち帰る）
          window.setTimeout(() => setReader(0), 4000);
        }
        if (id === "calling") window.setTimeout(() => setCalls((n) => Math.max(n, 3)), 1200);
        if (id === "call-me") {
          setCalls(4);
          // 名前を 声で 呼ぶ（聞きとる 練習。同じ ことを 画面にも 出す）
          const p = useGame.getState().profile;
          const nickname = p.nickname || p.name || "";
          speakJa(fill(t("byoin.call.voice"), { ...usePlay.getState().vars, nickname }));
        }
        if (id === "aan") {
          setAan(true);
          window.setTimeout(() => setAan(false), 2500);
        }
        if (id === "shohosen") setRx(true);
      }),
    [],
  );

  const showUketsuke = useWaiting("uketsuke");
  const showReader = useWaiting("card-reader");
  const showBench = useWaiting("bench");
  const showRoom2 = useWaiting("shinsatsu-2");
  const showRoomOut = useWaiting("shinsatsu-out");
  const showDoor = useWaiting("door-out");

  const room = useMemo(() => roomGeometry(), []);
  const lights = useMemo(() => lightGeometry(), []);
  const readerGeo = useMemo(() => readerGeometry(), []);
  const rxStand = useMemo(() => paperStandGeometry(RX_W, RX_H), []);
  const lightMat = useMemo(() => glowMaterial("#ffffff", 1), []);
  const penMat = useMemo(() => glowMaterial("#fff6c2", 3), []);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.18,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [room, lights, readerGeo, rxStand]) g.dispose();
      lightMat.dispose();
      penMat.dispose();
      glassMat.dispose();
    },
    [room, lights, readerGeo, rxStand, lightMat, penMat, glassMat],
  );

  return (
    <>
      <hemisphereLight args={["#ffffff", "#d8e4dc", 1.8]} />
      <directionalLight position={[2, 8, 6]} intensity={0.9} color="#ffffff" />
      <ambientLight intensity={0.45} color="#fbfffd" />
      <pointLight position={[-3, 2.8, 1]} intensity={4.5} distance={11} color="#fffaf0" />
      <pointLight position={[3, 2.8, 1.5]} intensity={4} distance={11} color="#ffffff" />
      <pointLight position={[-0.6, 2.6, -3]} intensity={3} distance={7} color="#ffffff" />
      <color attach="background" args={["#b8e8ff"]} />
      <ShopOutside seed={47} />
      <mesh geometry={room} material={FLAT} />
      <LifeFinish kind="clinic" />
      <mesh geometry={lights} material={lightMat} raycast={() => null} />
      <WalkSurface size={[ROOM_W + 6, ROOM_D + 10]} center={[1.5, 2]} />

      {/* 窓の 外（昼の 町の 通り。中から 見る） */}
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

      {/* 外: クリニックの 名前（入口の 上。わたぐも = 白い 雲の しるし） */}
      <ClinicSign />
      <BuildingGuide face={kanbanFace} />
      {/* 外: 受付の 時間（ガラスの 外がわ） */}
      <CanvasPanel
        width={0.9}
        height={0.36}
        ppm={700}
        position={[DOOR_X + 1.55, 1.45, FRONT_Z + 0.02]}
        fontText={t("byoin.hours")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = TEAL;
          ctx.fillRect(0, 0, w, h * 0.08);
          const [a, b] = t("byoin.hours").split(" / ");
          drawRuby(ctx, a ?? "", w / 2, h * 0.5, { size: h * 0.18, color: INK, align: "center" });
          drawRuby(ctx, b ?? "", w / 2, h * 0.86, { size: h * 0.18, color: INK, align: "center" });
        }}
      />
      {/* 外: 右どなりの 薬局（緑の 帯に 白い 字） */}
      <CanvasPanel
        width={1.6}
        height={0.4}
        position={[9.0, 2.75, FRONT_Z + 0.39]}
        fontText={t("byoin.yakkyoku")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#4a9e5e";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("byoin.yakkyoku"), w / 2, h * 0.84, {
            size: h * 0.48,
            color: "#ffffff",
            align: "center",
          });
        }}
      />

      {/* 受付・会計の 札（天井から。こい 色の 板に 白い 字） */}
      <HangSign
        k="byoin.uketsuke"
        pos={[RECEPTION_POS[0], 2.72, COUNTER_FRONT_Z - 0.1]}
        w={1.2}
        bg={TEAL}
      />
      <HangSign
        k="byoin.kaikei"
        pos={[TRAY_POS[0], 2.72, COUNTER_FRONT_Z - 0.1]}
        w={1.2}
        bg="#c46a2a"
      />
      <WordSpot
        word="uketsuke"
        position={[RECEPTION_POS[0], 2.72, COUNTER_FRONT_Z - 0.07]}
        size={[1.1, 0.34]}
        marker={[RECEPTION_POS[0] - 0.75, 2.75, COUNTER_FRONT_Z]}
      />
      <WordSpot
        word="kaikei"
        position={[TRAY_POS[0], 2.72, COUNTER_FRONT_Z - 0.07]}
        size={[1.1, 0.34]}
        marker={[TRAY_POS[0] + 0.75, 2.75, COUNTER_FRONT_Z]}
      />

      {/* 受付の 人（押すと 話す） */}
      <Interactable
        id="uketsuke"
        approach={[UKETSUKE_STAND[0], UKETSUKE_STAND[2]]}
        marker={[RECEPTION_POS[0], 1.95, RECEPTION_POS[2]]}
        disabled={!showUketsuke}
      >
        <group position={RECEPTION_POS}>
          <Suspense fallback={null}>
            <Chibi
              config={RECEPTION}
              motion={line?.who === "reception" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <mesh position={[0, 0.8, 0.4]}>
            <boxGeometry args={[1.0, 1.6, 1.0]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>

      {/* カードリーダー（顔認証。画面は ClinicScene の 状態で 変わる） */}
      <Interactable
        id="card-reader"
        approach={[READER_STAND[0], READER_STAND[2]]}
        marker={[READER_POS[0], READER_POS[1] + 0.55, READER_POS[2]]}
        disabled={!showReader}
      >
        <mesh geometry={readerGeo} material={FLAT} />
        <mesh position={[READER_POS[0], READER_POS[1] + 0.2, READER_POS[2]]}>
          <boxGeometry args={[0.32, 0.45, 0.3]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <ReaderScreen state={reader} />
      {reader === 1 && (
        <mesh
          position={[READER_POS[0], READER_POS[1] + 0.066, READER_POS[2] + 0.01]}
          raycast={() => null}
        >
          <boxGeometry args={[0.15, 0.006, 0.095]} />
          <meshStandardMaterial color="#f6d7e2" />
        </mesh>
      )}

      {/* 問診票の 台（なぜ？） */}
      <WhySpot
        why="monshinhyo"
        position={[CLIP_POS[0], CLIP_POS[1] + 0.15, CLIP_POS[2]]}
        size={[0.42, 0.3, 0.2]}
      />
      {/* 会計の トレー（なぜ 薬局？） */}
      <WhySpot
        why="yakkyoku"
        position={[TRAY_POS[0] + 0.32, TRAY_POS[1] + 0.06, TRAY_POS[2]]}
        size={[0.24, 0.12, 0.2]}
      />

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
      {VISITORS.map((v, i) => (
        <group key={i} position={v.pos} rotation={[0, v.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi detail="far" config={v.look} motion={v.motion} phase={i * 1.1} />
          </Suspense>
        </group>
      ))}

      {/* 呼び出しの 画面（こい 画面に 白い 字。番号は 光る だいだい色） */}
      <CallBoard calls={calls} />

      {/* 診察室の 札（入口の 上。こい 色に 白い 字） */}
      <RoomSign k="byoin.room1" x={ROOM1_DOOR_X} />
      <RoomSign k="byoin.room2" x={ROOM2_DOOR_X} />
      <WordSpot
        word="shinsatsu"
        position={[ROOM2_DOOR_X, 2.45, PART_Z + 0.1]}
        size={[1.0, 0.3]}
        marker={[ROOM2_DOOR_X + 0.62, 2.5, PART_Z + 0.1]}
      />
      <Interactable
        id="shinsatsu-2"
        approach={[ROOM_DOOR[0], ROOM_DOOR[2]]}
        marker={[ROOM2_DOOR_X, 2.0, PART_Z + 0.2]}
        disabled={!showRoom2}
      >
        <mesh position={[ROOM2_DOOR_X, 1.0, PART_Z]}>
          <boxGeometry args={[1.0, 2.0, 0.3]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <Interactable
        id="shinsatsu-out"
        approach={[ROOM_DOOR[0], ROOM_DOOR[2]]}
        marker={[ROOM2_DOOR_X, 2.0, PART_Z - 0.2]}
        disabled={!showRoomOut}
      >
        <mesh position={[ROOM2_DOOR_X, 1.0, PART_Z - 0.05]}>
          <boxGeometry args={[1.0, 2.0, 0.3]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 医者（診察室 2。いすに すわって、自分の ほうを 向く） */}
      <group position={DOCTOR_POS} rotation={[0, -Math.PI / 2, 0]}>
        <Suspense fallback={null}>
          <Chibi config={DOCTOR} motion="sitting" expression="happy" />
        </Suspense>
      </group>
      {aan && (
        <mesh position={[DOCTOR_POS[0] - 0.35, 1.05, DOCTOR_POS[2] + 0.1]} material={penMat}>
          <sphereGeometry args={[0.03, 10, 8]} />
        </mesh>
      )}
      {/* 医者の 机（なぜ「お大事に」？） */}
      <WhySpot
        why="odaijini"
        position={[DOC_DESK_X - 0.05, 0.78, DOC_DESK_Z + 0.35]}
        size={[0.34, 0.12, 0.26]}
      />
      {/* 診察室 1 の 看護師さん（名前の 無い 人。入らない 部屋） */}
      <group position={[-4.0, 0, -2.6]} rotation={[0, Math.PI / 2, 0]}>
        <Suspense fallback={null}>
          <Chibi
            config={{ ...RECEPTION, suit: "#f4c6d4" } as AvatarConfig}
            motion="idle"
            phase={0.7}
          />
        </Suspense>
      </group>

      {/* 処方せんと 診察券（会計の あと。読める ように 立てる） */}
      {rx && (
        <>
          <group position={RX_POS} rotation={[-0.25, 0, 0]}>
            <mesh geometry={rxStand} material={FLAT} raycast={() => null} />
            <Prescription />
          </group>
          <WordSpot
            word="shohosen"
            position={[RX_POS[0], rxFace[1] + RX_H * 0.36, RX_POS[2] + 0.04]}
            size={[RX_W * 0.6, 0.06]}
            marker={[RX_POS[0] - RX_W / 2 - 0.06, rxFace[1] + 0.2, RX_POS[2] + 0.05]}
          />
          <PatientCard />
        </>
      )}

      <ArtQuads name="health-posters" items={CLINIC_POSTERS} grid={[3, 1]} />
      {/* 植木・時計・本 */}
      <OfficeGreens at={GREENS} />
      <Prop url="station/wall-clock" position={[-6.98, 0, 0.6]} rotationY={Math.PI / 2} />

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
      <Ready />
    </>
  );
}

/** 入口の 上の クリニックの 名前（外を 向く。白い 雲の しるし＋白い 字）。 */
function ClinicSign() {
  const name = t("byoin.sign");
  const dept = t("byoin.k.naika");
  return (
    <CanvasPanel
      width={3.6}
      height={0.52}
      position={[DOOR_X - 0.9, 2.9, FRONT_Z + 0.21]}
      fontText={`${name}${dept}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = TEAL;
        ctx.fillRect(0, 0, w, h);
        // わたぐも（白い 雲）の しるし。字は 無い
        ctx.fillStyle = "#ffffff";
        for (const [cx, cy, r] of [
          [0.07, 0.58, 0.17],
          [0.11, 0.42, 0.22],
          [0.16, 0.56, 0.18],
        ] as const) {
          ctx.beginPath();
          ctx.arc(w * cx, h * cy, h * r, 0, Math.PI * 2);
          ctx.fill();
        }
        drawRuby(ctx, name, w * 0.56, h * 0.8, {
          size: h * 0.4,
          color: "#ffffff",
          align: "center",
        });
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(w * 0.86, h * 0.22, w * 0.12, h * 0.66);
        drawRuby(ctx, dept, w * 0.92, h * 0.8, { size: h * 0.3, color: TEAL, align: "center" });
      }}
    />
  );
}

/** 外の ビルの 案内（1〜4階。階ごとに こい 色の 帯に 白い 字）。 */
function BuildingGuide({ face }: { face: V3 }) {
  const title = t("byoin.k.title");
  const rows: [UiKey, UiKey, UiKey, string][] = [
    ["byoin.k.f4", "byoin.k.seikei", "byoin.k.seikeiSub", "#7a5bc7"],
    ["byoin.k.f3", "byoin.k.ganka", "byoin.k.gankaSub", "#2f5d8a"],
    ["byoin.k.f2", "byoin.k.shika", "byoin.k.shikaSub", "#c46a2a"],
    ["byoin.k.f1", "byoin.k.naika", "byoin.k.naikaSub", TEAL],
  ];
  const text = `${title}${rows.map(([a, b, c]) => `${t(a)}${t(b)}${t(c)}`).join("")}`;
  return (
    <>
      <CanvasPanel
        width={1.2}
        height={1.5}
        ppm={520}
        position={face}
        fontText={text}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fbfcfd";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#3b4350";
          ctx.fillRect(0, 0, w, h * 0.14);
          drawRuby(ctx, title, w / 2, h * 0.115, {
            size: h * 0.06,
            color: "#ffffff",
            align: "center",
          });
          rows.forEach(([f, dept, sub, bg], i) => {
            const y0 = h * (0.17 + i * 0.205);
            const rh = h * 0.18;
            ctx.fillStyle = bg;
            ctx.fillRect(w * 0.04, y0, w * 0.92, rh);
            drawRuby(ctx, t(f), w * 0.13, y0 + rh * 0.78, {
              size: rh * 0.3,
              color: "#ffffff",
              align: "center",
            });
            const d = t(dept);
            const base = rh * 0.38;
            const wide = measureRuby(ctx, d, { size: base, color: "#ffffff" });
            const fit = wide > w * 0.44 ? (base * w * 0.44) / wide : base;
            drawRuby(ctx, d, w * 0.26, y0 + rh * 0.8, {
              size: fit,
              color: "#ffffff",
              align: "left",
            });
            drawRuby(ctx, t(sub), w * 0.93, y0 + rh * 0.8, {
              size: rh * 0.26,
              color: "#ffffff",
              align: "right",
            });
          });
        }}
      />
      <WordSpot
        word="naika"
        position={[
          face[0] - 0.12,
          face[1] - 0.75 + 1.5 * (1 - 0.17 - 3 * 0.205 - 0.09),
          face[2] + 0.02,
        ]}
        size={[0.5, 0.2]}
        marker={[face[0] + 0.72, face[1] - 0.5, face[2] + 0.05]}
      />
    </>
  );
}

/** 診察室の 入口の 上の 札。 */
function RoomSign({ k, x }: { k: UiKey; x: number }) {
  const text = t(k);
  return (
    <CanvasPanel
      width={1.0}
      height={0.3}
      position={[x, 2.45, PART_Z + 0.08]}
      doubleSide
      fontText={text}
      draw={(ctx, w, h) => {
        ctx.fillStyle = TEAL;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = MINT;
        ctx.lineWidth = h * 0.06;
        ctx.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
        drawRuby(ctx, text, w / 2, h * 0.82, { size: h * 0.46, color: "#ffffff", align: "center" });
      }}
    />
  );
}

/** カードリーダーの 画面。0: カードを 置く / 1: 顔を 向ける / 2: 確認 できました。 */
function ReaderScreen({ state }: { state: 0 | 1 | 2 }) {
  const title = t("byoin.reader.title");
  const msg = t(
    state === 0 ? "byoin.reader.put" : state === 1 ? "byoin.reader.face" : "byoin.reader.ok",
  );
  return (
    <CanvasPanel
      width={0.18}
      height={0.13}
      ppm={2600}
      position={[READER_POS[0], READER_POS[1] + 0.3, READER_POS[2] - 0.04]}
      rotation={[-0.25, 0, 0]}
      emissive
      deps={[state]}
      fontText={`${title}${msg}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = state === 2 ? "#1f7a4d" : "#1d3a4a";
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, title, w / 2, h * 0.3, { size: h * 0.13, color: "#ffffff", align: "center" });
        if (state === 1) {
          // 顔の 形の わく（カメラに 顔を 向ける）
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = h * 0.025;
          ctx.beginPath();
          ctx.ellipse(w / 2, h * 0.55, h * 0.1, h * 0.13, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        const base = h * 0.11;
        const wide = measureRuby(ctx, msg, { size: base, color: "#ffffff" });
        const fit = wide > w * 0.92 ? (base * w * 0.92) / wide : base;
        drawRuby(ctx, msg, w / 2, h * 0.93, { size: fit, color: "#ffffff", align: "center" });
      }}
    />
  );
}

/** 呼び出しの 画面。上に「お呼び出し」、下に 番号と 診察室の 表（新しい 番号が いちばん 下）。 */
function CallBoard({ calls }: { calls: number }) {
  const title = t("byoin.call.title");
  const noL = t("byoin.call.no");
  const roomL = t("byoin.call.room");
  const rows = CALLS.slice(Math.max(0, calls - 3), calls);
  const [blink, setBlink] = useState(true);
  useEffect(() => {
    if (calls < 4) return;
    const id = window.setInterval(() => setBlink((b) => !b), 500);
    return () => window.clearInterval(id);
  }, [calls]);
  return (
    <CanvasPanel
      width={1.4}
      height={0.82}
      ppm={420}
      position={CALL_POS}
      emissive
      doubleSide
      deps={[calls, blink]}
      fontText={`${title}${noL}${roomL}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#3b4350";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#10151c";
        ctx.fillRect(w * 0.02, h * 0.03, w * 0.96, h * 0.94);
        ctx.fillStyle = TEAL;
        ctx.fillRect(w * 0.02, h * 0.03, w * 0.96, h * 0.22);
        const white = { color: "#ffffff" } as const;
        drawRuby(ctx, title, w / 2, h * 0.21, { ...white, size: h * 0.12, align: "center" });
        drawRuby(ctx, noL, w * 0.3, h * 0.4, { ...white, size: h * 0.08, align: "center" });
        drawRuby(ctx, roomL, w * 0.72, h * 0.4, { ...white, size: h * 0.08, align: "center" });
        ctx.fillStyle = "#3b4350";
        ctx.fillRect(w * 0.06, h * 0.43, w * 0.88, h * 0.008);
        rows.forEach(([no, room], i) => {
          const y = h * (0.58 + i * 0.16);
          const mine = no === MY_NO;
          if (mine && !blink) return;
          ctx.fillStyle = mine ? "#fff1c9" : LED;
          ctx.font = `900 ${h * 0.14}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(no), w * 0.3, y);
          ctx.fillText("→", w * 0.51, y);
          ctx.fillText(String(room), w * 0.72, y);
        });
      }}
    />
  );
}

/** 処方せん（作り物の 形）。名前は 学生が 問診票に 書いた フリガナ。薬の 名前は 字に しない（線だけ）。 */
function Prescription() {
  const title = t("byoin.rx.title");
  const sign = t("byoin.sign");
  const patient = t("byoin.rx.patient");
  const drug = t("byoin.rx.drug");
  const limit = t("byoin.rx.limit");
  const name = getWrittenName();
  return (
    <CanvasPanel
      width={RX_W}
      height={RX_H}
      ppm={2400}
      position={[0, RX_H / 2 + 0.02, 0.004]}
      fontText={`${title}${sign}${patient}${drug}${limit}${name}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = TEAL;
        ctx.lineWidth = h * 0.01;
        ctx.strokeRect(w * 0.03, h * 0.03, w * 0.94, h * 0.94);
        drawRuby(ctx, title, w / 2, h * 0.15, { size: h * 0.08, color: INK, align: "center" });
        drawRuby(ctx, patient, w * 0.08, h * 0.3, {
          size: h * 0.045,
          color: "#57606a",
          align: "left",
        });
        if (name) {
          const room = w * 0.6;
          const base = h * 0.055;
          const wide = measureRuby(ctx, name, { size: base, color: INK });
          const fit = wide > room ? (base * room) / wide : base;
          drawRuby(ctx, name, w * 0.32, h * 0.3, { size: fit, color: INK, align: "left" });
        }
        ctx.fillStyle = "#d9e1ea";
        ctx.fillRect(w * 0.08, h * 0.33, w * 0.84, h * 0.004);
        drawRuby(ctx, drug, w * 0.08, h * 0.45, {
          size: h * 0.045,
          color: "#57606a",
          align: "left",
        });
        ctx.fillStyle = "#c9d3dc";
        for (let i = 0; i < 3; i += 1)
          ctx.fillRect(w * 0.2, h * (0.42 + i * 0.06), w * (0.6 - i * 0.12), h * 0.02);
        drawRuby(ctx, sign, w * 0.92, h * 0.68, { size: h * 0.04, color: INK, align: "right" });
        // 使用期間（赤い わくの 中）
        ctx.strokeStyle = "#c8382e";
        ctx.lineWidth = h * 0.008;
        ctx.strokeRect(w * 0.06, h * 0.76, w * 0.88, h * 0.16);
        const base = h * 0.05;
        const wide = measureRuby(ctx, limit, { size: base, color: "#b03a2e" });
        const fit = wide > w * 0.84 ? (base * w * 0.84) / wide : base;
        drawRuby(ctx, limit, w / 2, h * 0.89, { size: fit, color: "#b03a2e", align: "center" });
      }}
    />
  );
}

/** 診察券（小さい カード。こい 色に 白い 字）。 */
function PatientCard() {
  const card = t("byoin.card");
  const sign = t("byoin.sign");
  return (
    <CanvasPanel
      width={0.17}
      height={0.11}
      ppm={2600}
      position={[CARD_POS[0], CARD_POS[1] + 0.06, CARD_POS[2]]}
      rotation={[-0.25, 0, 0]}
      fontText={`${card}${sign}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = TEAL;
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, card, w / 2, h * 0.45, { size: h * 0.2, color: "#ffffff", align: "center" });
        drawRuby(ctx, sign, w / 2, h * 0.86, { size: h * 0.13, color: "#ffffff", align: "center" });
      }}
    />
  );
}

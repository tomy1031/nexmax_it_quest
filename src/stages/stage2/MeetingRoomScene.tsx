import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import {
  drawTownView,
  mergeAt,
  Projector,
  rolledScreenGeo,
  ScreenBank,
  teaBottleGeo,
  WARM_OFFICE,
  WARM_SEAT_TEAL,
  type ScreenSpec,
} from "@/factory/office-parts";
import { Many, Prop, type Place } from "@/factory/props";
import { LAPTOP_SCREEN } from "@/factory/small-parts";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { ListeningBoard3D } from "@/factory/ListeningBoard3D";
import { useListeningStage } from "@/lib/listening/stage-store";
import { NameTag } from "@/stages/stage1/OfficeScenes";
import { useBoard } from "@/stages/stage2/board-store";
import { useSeatedTeam } from "@/stages/stage2/team-seats";
import { Whiteboard } from "@/stages/stage2/Whiteboard";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { LEFT_X, RIGHT_X, ROWS, SEATS, TABLE } from "@/stages/stage2/meeting-seats";

/**
 * 会議室A（docs/design/03_ステージ2.md §6）。長い テーブル・キャスターの 無い いす 8つ・かべの ホワイトボードと モニター。
 * 席: ホワイトボードに 近い 側に 山本社長（左）と ヘンディさん（右）が 向かい合う。手前に 自分と チームの 人。
 * 山本社長は fx: yamamoto-enter で 戸から 入って くる。話して いる 人は「話す 動き」に なる。
 * インテリア（docs/design/00_全体設計.md「オフィスの インテリア」）: 天井の プロジェクターと 巻いた スクリーン・
 * 席ごとの ペットボトルの お茶・ヘンディさんの ノートパソコン（Aoba の 画面の 下書き）・フリップチャートの サイトの 図。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };
const YAMAMOTO = {
  ...DEFAULT_AVATAR,
  ...LOOKS.find((c) => c.id === "yamamoto")!.look,
  bag: false,
  bagStyle: "none" as const,
};

const DOOR: V3 = [-3.0, 0, 3.3];
const YAMAMOTO_STAND: V3 = [-1.9, 0, 2.4];

const WALK: Rect[] = [{ minX: -3.7, maxX: 3.7, minZ: -3.2, maxZ: 3.2 }];
const BLOCKS: Rect[] = [
  TABLE,
  { minX: LEFT_X - 0.25, maxX: LEFT_X + 0.25, minZ: -1.8, maxZ: 1.5 },
  { minX: RIGHT_X - 0.25, maxX: RIGHT_X + 0.25, minZ: -1.8, maxZ: 1.5 },
  // 右の かべ: お茶の 台と ごみ箱・書類の たな・フリップチャート
  { minX: 3.1, maxX: 3.7, minZ: -2.8, maxZ: -0.6 },
  { minX: 3.4, maxX: 3.7, minZ: 1.2, maxZ: 2.2 },
  { minX: 2.8, maxX: 3.7, minZ: 2.4, maxZ: 3.2 },
  // 窓ぎわ: 植木の 仕切り・コートかけ
  { minX: -3.7, maxX: -3.5, minZ: -1.75, maxZ: -0.05 },
  { minX: -3.7, maxX: -3.25, minZ: 2.4, maxZ: 2.9 },
];

const HALF = Math.PI / 2;
/** 会議の テーブル（2.4m × 1.2m）を 2つ ならべて、TABLE の 大きさに 合わせる。 */
const TABLE_LEN = (TABLE.maxZ - TABLE.minZ) / 2;
const TABLE_SCALE: [number, number, number] = [TABLE_LEN / 2.4, 1, (TABLE.maxX - TABLE.minX) / 1.2];
const AT_MUG: Place[] = [
  { p: [-0.1, 0.73, -1.25], r: 0.5 },
  { p: [0.1, 0.73, -0.9], r: 2.6 },
  { p: [-0.1, 0.73, 0.75], r: 1.2 },
  // お茶の 台の 上
  { p: [3.66, 0.9, -2.4], r: -HALF },
  { p: [3.72, 0.9, -2.22], r: 2.0 },
];
const AT_ART: Place[] = [
  { p: [0.6, 0, 3.47], r: Math.PI },
  { p: [1.5, 0, 3.47], r: Math.PI },
];

/** 席ごとの ペットボトルの お茶（テーブルの はし、紙の 右）。 */
const AT_TEA = ROWS.flatMap((z, i) => [
  { p: [-0.45, 0.73, z + 0.2] as [number, number, number], r: i },
  { p: [0.45, 0.73, z - 0.2] as [number, number, number], r: -i },
]);
/** ヘンディさんの 前の ノートパソコン（画面は ヘンディさんの 方＝+x を 向く）。 */
const HENDY_LAPTOP: [number, number, number] = [0.34, 0.736, ROWS[0]! + 0.05];
const LAPTOP_SCREENS: ScreenSpec[] = [
  {
    at: HENDY_LAPTOP,
    yaw: HALF,
    offset: LAPTOP_SCREEN.offset,
    tilt: LAPTOP_SCREEN.rotation[0],
    w: LAPTOP_SCREEN.width,
    h: LAPTOP_SCREEN.height,
    kind: "design",
    seed: 0,
  },
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function MeetingRoomScene() {
  useSceneLayout({
    anchors: {
      door: { pos: [2.4, 0, 0.6], yaw: Math.PI },
      "my-seat": { pos: SEATS.me!.pos, yaw: SEATS.me!.yaw },
      "my-seat-stand": { pos: [1.65, 0, ROWS[2]!], yaw: -Math.PI / 2 },
    },
    walk: WALK,
    blocks: BLOCKS,
    shots: {
      yamamoto: { pos: [0.5, 1.45, 3.15], look: [-1.9, 0.95, 2.2], fov: 50 },
      "yamamoto-seat": { pos: [0.7, 1.45, 0.3], look: [-1.0, 0.65, -1.55], fov: 52 },
      "talk-view": { pos: [-0.2, 1.85, 2.9], look: [0.7, 1.15, -2.6], fov: 55 },
      // 2まいの カードが 下に 出るので、ホワイトボードと 山本社長が 画面の 上の 55% に 入る 向き
      board: { pos: [0.1, 1.45, 1.1], look: [-0.75, 0.5, -3.47], fov: 58 },
    },
    camera: { mode: "follow", distance: 3.6, height: 2.4 },
    bounds: { minX: -3.85, maxX: 3.85, minZ: -3.3, maxZ: 3.35, maxY: 2.85 },
    showPlayer: true,
  });

  const sectionId = usePlay((s) => s.sectionId);
  // アップの 間は 名前の 札を 出さない（手前の 人の 札が 大きく なって ホワイトボードを かくすため）
  const showTags = usePlay((s) => !s.focus);
  const line = usePlay((s) => s.line);
  const talking = useBoard((s) => s.talking);
  const turnId = useBoard((s) => s.turnId);
  // リスニングの 間は、チームの 人が ノートに メモする
  const listening = usePlay((s) => s.panel?.id === "listening");
  // リスニングで 声が 鳴っている 人（ヘンディさん・山本社長）は 話す 動きに する
  const listenSpeaker = useListeningStage((s) => (s.speaking ? s.speaker : null));
  const listenActive = useListeningStage((s) => s.id !== null);
  const team = useSeatedTeam();

  // 山本社長: まだ いない → 戸から 入って くる → 立って あいさつ → 席に 座る
  const [entered, setEntered] = useState(() => usePlay.getState().sectionId !== "s02-team");
  useEffect(() => {
    useBoard.setState({ known: usePlay.getState().sectionId === "s04-question" });
    return onFx((id) => {
      if (id === "yamamoto-enter") setEntered(true);
      if (id === "board-known") useBoard.setState({ known: true });
    });
  }, []);
  const seated = sectionId !== "s02-team";

  const showYamamoto = useWaiting("yamamoto");
  const showSeat = useWaiting("my-seat");

  // 色の 決まり: 地は クリームの かべ・あたたかい ベージュの 床・明るい 木。さし色は ミントの じゅうたんと ティールの いす
  const WALL = "#fdf6e8";
  const BASE = "#e2cba6";
  /** 天井と かべ（上からの 光の かげを 落とさない。部屋の 中まで 光が 入る）。 */
  const shell = useMemo(
    () =>
      merge([
        box(8, 0.1, 7, "#fffaf0", { pos: [0, 3.0, 0] }),
        box(8, 3.0, 0.2, WALL, { pos: [0, 1.5, -3.6] }),
        box(0.2, 3.0, 7, WALL, { pos: [4.1, 1.5, 0] }),
        // 左の かべ（窓）
        box(0.2, 0.85, 7, WALL, { pos: [-4.1, 0.42, 0] }),
        box(0.2, 0.55, 7, WALL, { pos: [-4.1, 2.72, 0] }),
        ...[-2.4, 0, 2.4].map((z) => box(0.22, 1.6, 0.18, "#f0e0c6", { pos: [-4.1, 1.65, z] })),
        // 戸の ある かべ（左の 手前に 戸）
        box(6.5, 3.0, 0.2, WALL, { pos: [0.75, 1.5, 3.6] }),
        box(0.5, 3.0, 0.2, WALL, { pos: [-3.85, 1.5, 3.6] }),
        box(1.1, 0.8, 0.2, WALL, { pos: [-3.05, 2.6, 3.6] }),
      ]),
    [],
  );
  const geo = useMemo(
    () =>
      merge([
        box(8, 0.1, 7, "#f1e1c6", { pos: [0, -0.05, 0] }),
        // 床の じゅうたん（うすい ミント。ふちは 少し こい ミント）
        box(3.7, 0.008, 5.5, "#a9d8c4", { pos: [0, 0.004, -0.2] }),
        box(3.4, 0.01, 5.2, "#d5eee0", { pos: [0, 0.006, -0.2] }),
        // かべの 下の はば木（木の 色）と、窓の 下の 木の 台
        box(7.8, 0.12, 0.05, BASE, { pos: [0, 0.06, -3.48] }),
        box(0.05, 0.12, 6.8, BASE, { pos: [3.98, 0.06, 0] }),
        box(0.05, 0.12, 6.8, BASE, { pos: [-3.98, 0.06, 0] }),
        box(6.5, 0.12, 0.05, BASE, { pos: [0.75, 0.06, 3.48] }),
        box(0.14, 0.05, 6.8, BASE, { pos: [-3.96, 0.87, 0] }),
        // 窓の 上の、ミントの 細い ロールスクリーン（巻いて ある）
        box(0.1, 0.1, 6.8, "#a9d8c4", { pos: [-3.96, 2.4, 0] }),
        // テーブルの 上の 紙
        ...[...ROWS.map((z) => [-0.3, z] as const), ...ROWS.map((z) => [0.3, z] as const)].map(
          ([x, z]) => box(0.24, 0.006, 0.32, "#ffffff", { pos: [x, 0.735, z] }),
        ),
      ]),
    [],
  );

  const extras = useMemo(
    () =>
      merge([
        mergeAt(teaBottleGeo(), AT_TEA),
        // 白板の 上に 巻いた スクリーン（プロジェクターを 使う ときに 下ろす）
        mergeAt(rolledScreenGeo(2.6), [{ p: [-0.8, 2.72, -3.42] }]),
      ]),
    [],
  );

  const yamamotoTalking =
    line?.who === "yamamoto" || talking === "yamamoto" || listenSpeaker === "yamamoto";
  const hendyTalking = line?.who === "hendy" || talking === "hendy" || listenSpeaker === "hendy";

  return (
    <>
      <Lights preset="room" />
      <color attach="background" args={["#f8efdc"]} />
      <mesh geometry={shell} material={FLAT} userData={{ shadowSet: true }} receiveShadow />
      <mesh geometry={geo} material={FLAT} />
      <mesh geometry={extras} material={FLAT} />
      <WalkSurface size={[8, 7]} center={[0, 0]} />

      {/* 天井の プロジェクター（白板の 方を 向く） */}
      <Projector position={[-0.4, 2.62, -0.4]} ceiling={2.95} />

      {/* 窓の 外（春の 空） */}
      <CanvasPanel
        width={7}
        height={1.6}
        ppm={160}
        position={[-4.19, 1.65, 0]}
        rotation={[0, Math.PI / 2, 0]}
        emissive
        draw={(ctx, w, h) => drawTownView(ctx, w, h, { buildings: 12, floorUp: true })}
      />
      {/* 戸 */}
      <mesh position={[-3.05, 1.1, 3.62]}>
        <boxGeometry args={[1.0, 2.2, 0.06]} />
        <meshStandardMaterial color="#c99a6b" />
      </mesh>

      <Whiteboard position={[-0.8, 1.6, -3.47]} />

      {/*
        かべの モニター（会議の 題）。リスニングの 間は、ヘンディさんと 山本社長の 会話の いまの 文（虫食い）を 出す。
      */}
      <group position={[2.55, 1.65, -3.47]}>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[1.62, 0.96, 0.05]} />
          <meshStandardMaterial color="#6a5041" />
        </mesh>
        {listenActive ? (
          <ListeningBoard3D width={1.5} height={0.85} />
        ) : (
          <CanvasPanel
            width={1.5}
            height={0.85}
            emissive
            fontText={t("s2.monitorTitle") + t("s2.monitorSub")}
            draw={(ctx, w, h) => {
              const g = ctx.createLinearGradient(0, 0, w, h);
              g.addColorStop(0, "#1f6a4f");
              g.addColorStop(1, "#2f8a66");
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, w, h);
              drawRuby(ctx, t("s2.monitorTitle"), w / 2, h * 0.5, {
                size: h * 0.16,
                color: "#ffffff",
                align: "center",
              });
              drawRuby(ctx, t("s2.monitorSub"), w / 2, h * 0.78, {
                size: h * 0.1,
                color: "#ffffff",
                align: "center",
              });
            }}
          />
        )}
      </group>

      <Prop url="home/plant" recolor={WARM_OFFICE} position={[3.6, 0, -3.1]} />
      <Prop url="home/plant" recolor={WARM_OFFICE} position={[-3.6, 0, -3.1]} scale={0.8} />
      <Prop url="station/wall-clock" position={[3.98, 0, 0.5]} rotationY={-Math.PI / 2} />

      {/* 長い テーブル（会議の テーブルを 2つ ならべる）と、上の スピーカーフォン・マグカップ */}
      {[TABLE.minZ + TABLE_LEN / 2, TABLE.maxZ - TABLE_LEN / 2].map((z) => (
        <Prop
          key={z}
          url="office/boardroom-table"
          recolor={WARM_OFFICE}
          position={[0, 0, z]}
          rotationY={HALF}
          scale={TABLE_SCALE}
        />
      ))}
      <Prop url="office/speakerphone" position={[0, 0.73, -0.15]} />
      <group position={HENDY_LAPTOP} rotation={[0, HALF, 0]}>
        <Prop url="home/laptop" position={[0, 0, 0]} />
      </group>
      <ScreenBank items={LAPTOP_SCREENS} />
      <Many url="home/mug" at={AT_MUG} />

      {/* 右の かべ: お茶の 台（コーヒーの 機械）・書類の たな・フリップチャート */}
      <Prop
        url="office/tea-counter"
        recolor={WARM_OFFICE}
        position={[3.7, 0, -1.9]}
        rotationY={-HALF}
      />
      <Prop
        url="office/coffee-machine"
        recolor={WARM_OFFICE}
        position={[3.72, 0.9, -1.4]}
        rotationY={-HALF}
      />
      <Prop url="office/bin" recolor={WARM_OFFICE} position={[3.55, 0, -0.85]} />
      <Prop
        url="office/cupboard"
        recolor={WARM_OFFICE}
        position={[3.77, 0, 1.7]}
        rotationY={-HALF}
      />
      <group position={[3.25, 0, 2.85]} rotation={[0, -2.4, 0]}>
        <Prop url="office/flipchart" position={[0, 0, 0]} />
        <FlipchartSketch />
      </group>

      {/* 窓ぎわの 植木の 仕切りと、戸の 横の コートかけ・かべの 絵 */}
      <Prop
        url="office/planter-divider"
        recolor={WARM_OFFICE}
        position={[-3.78, 0, -0.9]}
        rotationY={HALF}
      />
      <Prop url="office/coat-rack" recolor={WARM_OFFICE} position={[-3.5, 0, 2.65]} />
      <Many url="home/wall-art" at={AT_ART} />

      {/* いす（キャスターの 無い いす。入社式と 同じ） */}
      {ROWS.flatMap((z) => [
        <Prop
          key={`l${z}`}
          url="office/seminar-chair"
          recolor={WARM_SEAT_TEAL}
          position={[LEFT_X, 0, z]}
          rotationY={Math.PI / 2}
        />,
        <Prop
          key={`r${z}`}
          url="office/seminar-chair"
          recolor={WARM_SEAT_TEAL}
          position={[RIGHT_X, 0, z]}
          rotationY={-Math.PI / 2}
        />,
      ])}

      {/* ヘンディさん（はじめから 席に いる） */}
      <Seated seat={SEATS.hendy!} look={HENDY} talking={hendyTalking} />

      {/* 山本社長 */}
      {entered && (
        <Interactable
          id="yamamoto"
          approach={[-0.9, 2.5]}
          marker={[YAMAMOTO_STAND[0], 1.5, YAMAMOTO_STAND[2]]}
          disabled={!showYamamoto}
        >
          {seated ? (
            <Seated seat={SEATS.yamamoto!} look={YAMAMOTO} talking={yamamotoTalking} />
          ) : (
            <Walker from={DOOR} to={YAMAMOTO_STAND} look={YAMAMOTO} talking={yamamotoTalking} />
          )}
        </Interactable>
      )}

      {/* チームの 人（えらんだ 順。頭の 上に 名前） */}
      {team.map((m, i) => {
        const seat = SEATS[`team${i + 1}`];
        if (!seat) return null;
        return (
          <Seated
            key={m.id}
            seat={seat}
            look={m.look}
            talking={talking === m.id}
            raise={turnId === m.id}
            writing={listening}
            name={showTags ? m.name : undefined}
            phase={i * 0.41}
          />
        );
      })}

      {/* 自分の 席 */}
      <Interactable
        id="my-seat"
        approach={[1.65, ROWS[2]!]}
        marker={[RIGHT_X, 1.25, ROWS[2]!]}
        disabled={!showSeat}
      >
        <mesh position={[RIGHT_X, 0.5, ROWS[2]!]}>
          <boxGeometry args={[0.6, 1.0, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <Ready />
    </>
  );
}

function Seated({
  seat,
  look,
  talking,
  name,
  phase = 0,
  raise = false,
  writing = false,
}: {
  seat: { pos: V3; yaw: number };
  look: AvatarConfig;
  talking: boolean;
  name?: string;
  phase?: number;
  /** 質問の 番（手を あげる）。 */
  raise?: boolean;
  /** リスニングの 間（ノートに メモする）。 */
  writing?: boolean;
}) {
  const motion: ChibiMotion = talking ? "talking" : raise ? "raise" : writing ? "writing" : "idle";
  return (
    <group position={[seat.pos[0], seat.pos[1], seat.pos[2]]}>
      <group rotation={[0, seat.yaw, 0]}>
        <Suspense fallback={null}>
          <Chibi
            config={look}
            motion={motion}
            seated
            holding={writing && !talking ? "notebook" : undefined}
            phase={phase}
            expression="happy"
          />
        </Suspense>
        <mesh position={[0, 0.6, 0]}>
          <boxGeometry args={[0.6, 1.2, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
      {name && <NameTag name={name} />}
    </group>
  );
}

/** 戸から 決まった 所まで 歩いて、こちらを 向いて 立つ（山本社長が 入って くる）。 */
function Walker({
  from,
  to,
  look,
  talking,
}: {
  from: V3;
  to: V3;
  look: AvatarConfig;
  talking: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  const [arrived, setArrived] = useState(false);
  const dir = Math.atan2(to[0] - from[0], to[2] - from[2]);
  useFrame((s) => {
    const g = ref.current;
    if (!g) return;
    t0.current ??= s.clock.elapsedTime;
    const k = Math.min(1, (s.clock.elapsedTime - t0.current) / 1.8);
    g.position.set(from[0] + (to[0] - from[0]) * k, 0, from[2] + (to[2] - from[2]) * k);
    // 着いたら 右（自分が いる 方）を 向く
    g.rotation.y = k < 1 ? dir : Math.PI / 2;
    if (k >= 1 && !arrived) setArrived(true);
  });
  return (
    <group ref={ref} position={from}>
      <Suspense fallback={null}>
        <Chibi
          config={look}
          motion={!arrived ? "walk" : talking ? "talking" : "idle"}
          expression="happy"
        />
      </Suspense>
      <mesh position={[0, 0.75, 0]}>
        <boxGeometry args={[0.6, 1.5, 0.6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * フリップチャートの 紙に 書いた、採用ページの 下書きの 図（TOP → JOBS・ABOUT → ENTRY）。英語の ページ名だけ。
 * 紙は うしろへ 少し かたむいて いる（モデルの 紙の 下は 前へ 0.37m・上は 0.23m）。
 */
function FlipchartSketch() {
  return (
    <CanvasPanel
      width={0.6}
      height={0.92}
      ppm={500}
      position={[0, 1.13, 0.316]}
      rotation={[-0.127, 0, 0]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fdfdfb";
        ctx.fillRect(0, 0, w, h);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const pen = (c: string, lw: number) => {
          ctx.strokeStyle = c;
          ctx.fillStyle = c;
          ctx.lineWidth = lw;
        };
        const boxAt = (
          cx: number,
          cy: number,
          bw: number,
          bh: number,
          label: string,
          c: string,
        ) => {
          pen(c, w * 0.012);
          ctx.strokeRect(cx - bw / 2, cy - bh / 2, bw, bh);
          ctx.font = `800 ${h * 0.045}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.fillText(label, cx, cy + h * 0.016);
        };
        const arrow = (x1: number, y1: number, x2: number, y2: number) => {
          pen("#555b66", w * 0.01);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          const a = Math.atan2(y2 - y1, x2 - x1);
          ctx.lineTo(x2 - Math.cos(a - 0.5) * w * 0.04, y2 - Math.sin(a - 0.5) * w * 0.04);
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - Math.cos(a + 0.5) * w * 0.04, y2 - Math.sin(a + 0.5) * w * 0.04);
          ctx.stroke();
        };
        pen("#2f8a5f", 1);
        ctx.font = `900 ${h * 0.06}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.fillText("Aoba Recruit", w / 2, h * 0.09);
        pen("#2f8a5f", w * 0.008);
        ctx.beginPath();
        ctx.moveTo(w * 0.2, h * 0.11);
        ctx.lineTo(w * 0.8, h * 0.11);
        ctx.stroke();
        boxAt(w * 0.5, h * 0.24, w * 0.4, h * 0.08, "TOP", "#2b6cb0");
        boxAt(w * 0.27, h * 0.47, w * 0.36, h * 0.08, "JOBS", "#c0504d");
        boxAt(w * 0.73, h * 0.47, w * 0.36, h * 0.08, "ABOUT", "#c0504d");
        boxAt(w * 0.5, h * 0.7, w * 0.44, h * 0.08, "ENTRY", "#2f8a5f");
        arrow(w * 0.45, h * 0.29, w * 0.3, h * 0.42);
        arrow(w * 0.55, h * 0.29, w * 0.7, h * 0.42);
        arrow(w * 0.3, h * 0.52, w * 0.45, h * 0.65);
        arrow(w * 0.7, h * 0.52, w * 0.55, h * 0.65);
        // 「?」の メモと 星（まだ 決まって いない 所）
        pen("#e3a21a", w * 0.01);
        ctx.font = `900 ${h * 0.07}px ${FONT_FAMILY}`;
        ctx.fillText("?", w * 0.88, h * 0.72);
        ctx.fillText("★", w * 0.14, h * 0.25);
        ctx.textAlign = "left";
        ctx.fillStyle = "#ffe27a";
        ctx.fillRect(w * 0.62, h * 0.8, w * 0.3, h * 0.14);
      }}
    />
  );
}

import { Suspense, useMemo, useRef } from "react";
import { Billboard, useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import {
  BookRow,
  headphonesGeo,
  mergeAt,
  MONITOR_SCREEN,
  monitorStickiesGeo,
  ScreenBank,
  ServerRack,
  type ScreenSpec,
} from "@/factory/office-parts";
import { OfficeWelfareCorner } from "@/factory/office-perks";
import { Many, Prop, type Place } from "@/factory/props";
import { LAPTOP_SCREEN, LaptopScreen } from "@/factory/small-parts";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { ContactShadow, SunbeamPatch, WallAoStrip, WoodFloor } from "@/factory/wood-texture";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { BosaiParts } from "@/stages/stage2/bosai-parts";
import { BOSAI_ANCHORS, BOSAI_SHOTS } from "@/stages/stage2/bosai-shots";
import { DenwaParts } from "@/stages/stage2/denwa-parts";
import { KyuryoParts } from "@/stages/stage2/kyuryo-parts";
import { KYURYO_ANCHORS, KYURYO_SHOTS } from "@/stages/stage2/kyuryo-shots";
import { KintaiParts } from "@/stages/stage2/kintai-parts";
import { KINTAI_ANCHORS, KINTAI_SHOTS } from "@/stages/stage2/kintai-shots";
import { useKintaiScene } from "@/stages/stage2/kintai-state";
import { YukyuParts } from "@/stages/stage2/yukyu-parts";
import { YUKYU_SHOTS } from "@/stages/stage2/yukyu-shots";
import { useHendyCalling } from "@/stages/stage2/denwa-hooks";
import { DENWA_SHOTS } from "@/stages/stage2/denwa-shots";
import { useToritsugiScene } from "@/stages/stage2/toritsugi-state";
import { MailParts } from "@/stages/stage2/mail-parts";
import { MAIL_SHOTS } from "@/stages/stage2/mail-shots";
import { NippoEvening } from "@/stages/stage2/nippo-parts";
import { drawSecurityLaptop, SecurityParts } from "@/stages/stage2/security-parts";
import { SECURITY_SHOTS } from "@/stages/stage2/security-shots";
import { useSecurity } from "@/lib/security";
import { NIPPO_SHOTS } from "@/stages/stage2/nippo-shots";
import { ShitsumonParts } from "@/stages/stage2/shitsumon-parts";
import { SHITSUMON_SHOTS } from "@/stages/stage2/shitsumon-shots";
import { IraiParts } from "@/stages/stage2/irai-parts";
import { IRAI_SHOTS } from "@/stages/stage2/irai-shots";
import { CiBoard, KanbanBoard, WallCalendar } from "@/stages/stage2/office-wall";
import { useTester } from "@/stages/stage2/tester-store";
import { Chibi, type ChibiHolding, type ChibiMotion } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * ネクストメイクの オフィス（7階。docs/design/03_ステージ2.md §6）。明るい 春の 朝。
 * つくえの 島が 2つ（ノートパソコン）・ヘンディさんの 席・自分の 席（my-desk。パソコンが 光る）・植木・窓・
 * エレベーターの 戸（はじめに 立つ 所）・おくの かべに「会議室A」の 戸（door-a。上に 看板）。名前の 無い 社員が 3人。
 * テスター業務（ステージ2）では ヘンディさんの 状態（電話中・話し中・いそがしい・話しかけOK）が 3D で 変わる。
 * IT の 会社らしい インテリア（docs/design/00_全体設計.md「オフィスの インテリア」）: 机の 画面（コード・ターミナル・ブラウザ）・
 * おくの かべの カンバン（学生の チケットの 付せんが 動く）・CI の 大きい 画面・カレンダー・サーバーの たな・技術書・ヘッドホン。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };

/** 島の まん中（x）。1つの 島に つくえ 4つ（2つずつ 向かい合う）。 */
const ISLANDS = [-3.4, 1.0];
const DESK_DX = [-0.8, 0.8];
/** 手前の 列（人は +z 側に 座る）と おくの 列（-z 側に 座る）。 */
const FRONT_Z = 0.4;
const BACK_Z = -0.4;
const HENDY_DESK: [number, number] = [ISLANDS[0]! + DESK_DX[1]!, FRONT_Z];
const MY_DESK: [number, number] = [ISLANDS[1]! + DESK_DX[1]!, FRONT_Z];
const DOOR_A_X = 4.6;

const WALK: Rect[] = [{ minX: -6.5, maxX: 6.5, minZ: -4.5, maxZ: 4.5 }];
const BLOCKS: Rect[] = [
  ...ISLANDS.flatMap((cx, i) => [
    // つくえ（島の 外がわの はしに 引き出しが ある）
    { minX: cx - (i === 0 ? 2.25 : 1.6), maxX: cx + (i === 1 ? 2.25 : 1.6), minZ: -0.8, maxZ: 0.8 },
    // いす
    { minX: cx - 1.6, maxX: cx + 1.6, minZ: 0.85, maxZ: 1.35 },
    { minX: cx - 1.6, maxX: cx + 1.6, minZ: -1.35, maxZ: -0.85 },
  ]),
  // おくの かべ: 書類の たな・お茶の コーナー（オフィスグリコ・エスプレッソマシン・ウォーターサーバー）
  { minX: -5.95, maxX: -3.45, minZ: -4.5, maxZ: -4.3 },
  { minX: 0.85, maxX: 3.45, minZ: -4.5, maxZ: -4.0 },
  // 右の かべ: ロッカー・分別の ごみ箱・シュレッダー・プリンター
  { minX: 5.95, maxX: 6.5, minZ: -3.45, maxZ: 2.2 },
  // 右の おくの すみ: サーバーの たなと 植木
  { minX: 5.45, maxX: 6.5, minZ: -4.5, maxZ: -4.05 },
  // 手前の かべ: ソファ・植木の 仕切り・福利厚生リフレッシュコーナー
  { minX: -5.5, maxX: -2.0, minZ: 4.0, maxZ: 4.5 },
  { minX: -0.35, maxX: 1.55, minZ: 4.1, maxZ: 4.5 },
];

/** つくえ（2人が 向かい合う 机）の まん中（x）。 */
const BENCH_X = ISLANDS.flatMap((cx) => DESK_DX.map((dx) => cx + dx));
const HALF = Math.PI / 2;

// 家具（polyfork の Office キット）。同じ 部品は Many で まとめて 置く
const AT_BENCH: Place[] = BENCH_X.map((x) => ({ p: [x, 0, 0] }));
const AT_SCREEN: Place[] = BENCH_X.map((x) => ({ p: [x, 0, -0.035] }));
const AT_CHAIR: Place[] = BENCH_X.flatMap((x) => [
  { p: [x, 0, FRONT_Z + 0.85], r: Math.PI },
  { p: [x, 0, BACK_Z - 0.85] },
]);
/** 手前の 列は ノートパソコン（自分の 席は 光る 画面が 要るので 別に 置く）。 */
const AT_LAPTOP: Place[] = BENCH_X.filter((x) => x !== MY_DESK[0]).map((x) => ({
  p: [x, 0.72, FRONT_Z - 0.05],
}));
/** おくの 列は モニターと キーボードと マウス（人は -z 側に 座る）。 */
const AT_MONITOR: Place[] = BENCH_X.map((x) => ({ p: [x, 0, -0.15], r: Math.PI }));
const AT_KEYBOARD: Place[] = BENCH_X.map((x) => ({ p: [x, 0.72, -0.52], r: Math.PI }));
const AT_MOUSE: Place[] = BENCH_X.map((x) => ({ p: [x - 0.33, 0.72, -0.52], r: Math.PI }));
const AT_PEDESTAL: Place[] = [
  { p: [ISLANDS[0]! - 1.9, 0, 0.45], r: -HALF },
  { p: [ISLANDS[0]! - 1.9, 0, -0.45], r: -HALF },
  { p: [ISLANDS[1]! + 1.9, 0, 0.45], r: HALF },
  { p: [ISLANDS[1]! + 1.9, 0, -0.45], r: HALF },
];
const AT_MUG: Place[] = [
  { p: [HENDY_DESK[0] + 0.5, 0.72, HENDY_DESK[1]] },
  { p: [BENCH_X[0]! + 0.55, 0.72, -0.45], r: 2.2 },
  { p: [BENCH_X[3]! - 0.55, 0.72, -0.4], r: 1.0 },
  // お茶の コーナーの 台の 上
  { p: [1.1, 0.9, -4.52], r: 0.6 },
];
const AT_PAPER: Place[] = [
  { p: [HENDY_DESK[0] - 0.5, 0.72, 0.5], r: 0.2 },
  { p: [BENCH_X[2]! + 0.5, 0.72, 0.5], r: -0.15 },
  { p: [BENCH_X[1]! + 0.5, 0.72, -0.5], r: 0.3 },
  { p: [ISLANDS[1]! + 1.9, 0.6, -0.45], r: HALF },
];
const AT_CUPBOARD: Place[] = [-5.5, -4.7, -3.9].map((x) => ({ p: [x, 0, -4.67] }));
const AT_LOCKER: Place[] = [-3.2, -2.8, -2.4, -2.0].map((z) => ({ p: [6.65, 0, z], r: -HALF }));
const AT_PLANTER: Place[] = [
  // 窓ぎわ
  { p: [-6.68, 0, -2.2], r: HALF },
  { p: [-6.68, 0, 1.4], r: HALF },
  // ソファの 横
  { p: [-2.9, 0, 4.68], r: Math.PI },
];
const AT_BIN: Place[] = [{ p: [3.3, 0, -4.65] }, { p: [6.6, 0, 1.95] }];
const AT_ART: Place[] = [
  { p: [0.35, 0.25, 4.87], r: Math.PI },
  { p: [1.15, 0.25, 4.87], r: Math.PI },
  { p: [3.3, 0, -4.87] },
  { p: [6.87, 0.15, -1.25], r: -HALF },
  { p: [6.87, 0.15, -0.55], r: -HALF },
];

/** 机の 画面（おくの 列は モニター、手前の 列は ノートパソコン。自分の 席は 別）。 */
const MONITOR_KINDS = ["code", "design", "terminal", "sheet"] as const;
const LAPTOP_KINDS = ["chat", "browser", "code"] as const;
const SCREENS: ScreenSpec[] = [
  ...AT_MONITOR.map((m, i) => ({
    at: m.p,
    yaw: m.r,
    offset: MONITOR_SCREEN.offset,
    w: MONITOR_SCREEN.w,
    h: MONITOR_SCREEN.h,
    kind: MONITOR_KINDS[i % MONITOR_KINDS.length]!,
    seed: i * 3 + 1,
  })),
  ...AT_LAPTOP.map((l, i) => ({
    at: l.p,
    offset: LAPTOP_SCREEN.offset,
    tilt: LAPTOP_SCREEN.rotation[0],
    w: LAPTOP_SCREEN.width,
    h: LAPTOP_SCREEN.height,
    kind: LAPTOP_KINDS[i % LAPTOP_KINDS.length]!,
    seed: i * 2 + 1,
  })),
];
/** 机の 上の 小物: ヘッドホン・小さい 植木・モニターの ふちの 付せん。 */
const AT_HEADPHONES = [
  { p: [BENCH_X[1]! + 0.32, 0.72, -0.62] as [number, number, number], r: 0.4 },
  { p: [BENCH_X[0]! - 0.42, 0.72, 0.55] as [number, number, number], r: -0.3 },
  { p: [BENCH_X[2]! - 0.42, 0.72, 0.58] as [number, number, number], r: 2.6 },
];
const AT_HERB: Place[] = [
  { p: [BENCH_X[0]! + 0.6, 0.72, -0.32] },
  { p: [BENCH_X[3]! + 0.58, 0.72, -0.45], r: 1.2 },
  { p: [MY_DESK[0] - 0.5, 0.72, 0.22], r: 0.6 },
];
const STICKY_MONITORS = [0, 2, 3];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** 大きな窓の外に貼る青空とふわふわ雲（bg-sky-clouds.webp をそのまま活かす軽量背景）。 */
function OfficeWindowSky({ evening }: { evening: boolean }) {
  const sky = useTexture(`${import.meta.env.BASE_URL}img/ui/bg-sky-clouds.webp`);
  useMemo(() => {
    sky.colorSpace = THREE.SRGBColorSpace;
  }, [sky]);
  return (
    <mesh position={[-7.16, 1.85, 0]} rotation={[0, Math.PI / 2, 0]} raycast={() => null}>
      <planeGeometry args={[10.4, 2.05]} />
      <meshBasicMaterial map={sky} color={evening ? "#ffbe8c" : "#ffffff"} />
    </mesh>
  );
}

export function OfficeFloorScene() {
  useSceneLayout({
    anchors: {
      elevator: { pos: [3.2, 0, 2.1], yaw: -Math.PI / 2 },
      // 地震の そなえ（自分の 席）
      ...BOSAI_ANCHORS,
      // はじめての 給料明細（自分の 席）
      ...KYURYO_ANCHORS,
      // 勤怠と 退勤（自分の 席）
      ...KINTAI_ANCHORS,
    },
    walk: WALK,
    blocks: BLOCKS,
    shots: {
      hendy: { pos: [HENDY_DESK[0] + 1.5, 1.55, 4.3], look: [HENDY_DESK[0], 0.75, 1.6], fov: 48 },
      "my-desk": { pos: [MY_DESK[0] + 0.15, 1.3, 1.9], look: [MY_DESK[0], 0.8, 0.3], fov: 46 },
      // 夕方の 日報（時計・カンバン・帰る ときの あいさつ）
      ...NIPPO_SHOTS,
      // 会社の 電話（会議中の 札・電話・ヘンディさんの 机の 伝言メモ）
      ...DENWA_SHOTS,
      // チャットで 質問（自分の 席の ターミナルの 画面）
      ...SHITSUMON_SHOTS,
      // 先輩の 依頼（自分の 席の 画面の 見本と 依頼メモ）
      ...IRAI_SHOTS,
      // 日程の メール（かべの 画面の 来週の 予定）
      ...MAIL_SHOTS,
      // セキュリティの 研修（机の 札・紙・引き出し・山田さんの 席・スマホ・USB・ポスター）
      ...SECURITY_SHOTS,
      // 地震の そなえ（机の 上の スマホ・机の 下・ゆれの あとの 部屋）
      ...BOSAI_SHOTS,
      // はじめての 給料明細（机の 上の スマホ・給与明細の 紙）
      ...KYURYO_SHOTS,
      // 勤怠と 退勤（退勤の 機械・机の 上）
      ...KINTAI_SHOTS,
      // 有給休暇（かべの 画面の 11月の 予定）
      ...YUKYU_SHOTS,
    },
    camera: { mode: "follow", distance: 3.8, height: 2.0 },
    bounds: { minX: -6.8, maxX: 6.8, minZ: -4.8, maxZ: 4.8, maxY: 3.1 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const stageId = usePlay((s) => s.stageId);
  const testerActive = useTester((s) => s.active);
  const hendyState = useTester((s) => s.hendyState);
  const showHendy = useWaiting("hendy");
  const showDesk = useWaiting("my-desk");
  const showDoor = useWaiting("door-a");
  // 夕方の 日報: 17時30分の 夕やけ（窓の 外が オレンジ色）
  // 勤怠と 退勤（1日目の 17時30分）: 時計・かばん・戸は 日報と 同じ。窓は 退勤を 押すと 夕方に なる
  const kintai = stageId === "kintai";
  // 有給休暇: パソコンの 画面と かべの 画面は yukyu-parts.tsx が 出す
  const yukyu = stageId === "yukyu";
  const kintaiOut = useKintaiScene((s) => s.out);
  const evening = stageId === "nippo" || (kintai && kintaiOut);
  const closing = stageId === "nippo" || kintai;
  // 会社の 電話: ヘンディさんは 会議中（もどる 場面まで 席に いない）。もどったら 折り返しの 電話を かける
  const sectionId = usePlay((s) => s.sectionId);
  const denwaStage = stageId === "denwa" || stageId === "denwa-adv";
  // 電話の 取り次ぎ（2日目の 朝）: お礼の あと、ヘンディさんは 下の コンビニへ（台本の fx で もどる）
  const toritsugi = stageId === "toritsugi";
  const toritsugiOut = useToritsugiScene((s) => s.hendyOut);
  const hendyAway = (denwaStage && sectionId !== "s03-modoru") || (toritsugi && toritsugiOut);
  // 地震の そなえ: ヘンディさんと 社員は bosai-parts.tsx が 出す（ゆれの 間は 机の 下）
  const bosai = stageId === "bosai";
  const hendyCalling = useHendyCalling();
  // チャットで 質問: ヘンディさんは 自分の 仕事で いそがしい（解決の 場面までは パソコンを 打って いる）
  const shitsumonStage = stageId === "shitsumon" || stageId === "shitsumon-adv";
  const hendyTyping = shitsumonStage && sectionId !== "s03-kaiketsu";
  // セキュリティの 研修: 自分の パソコンの 画面の ロック（台本の fx で 変わる）
  const secLocked = useSecurity((s) => s.locked);
  const security = stageId === "security";

  const coworkerLook = useMemo(() => ({ ...npcLook(2, "suit"), bag: false }), []);

  const hendyMotion: ChibiMotion =
    hendyCalling || (testerActive && hendyState === "phone")
      ? "calling"
      : testerActive && hendyState === "talking"
        ? "talking"
        : testerActive && hendyState === "busy"
          ? "writing"
          : line?.who === "hendy"
            ? "talking"
            : hendyTyping
              ? "writing"
              : "idle";

  const hendyHolding: ChibiHolding | undefined =
    hendyCalling || (testerActive && hendyState === "phone")
      ? "phone"
      : testerActive && hendyState === "busy"
        ? "notebook"
        : undefined;

  const hendyExpr =
    (testerActive && hendyState === "busy") || hendyTyping
      ? "thinking"
      : testerActive && hendyState === "phone"
        ? "normal"
        : "happy";

  const hendyYaw = testerActive && hendyState === "talking" ? -1.1 : 0.25;

  const badgeInfo =
    testerActive && hendyState !== "idle"
      ? hendyState === "phone"
        ? { text: t("tester.badgePhone"), bg: "#1f3b6e" }
        : hendyState === "talking"
          ? { text: t("tester.badgeTalking"), bg: "#6e4b3a" }
          : hendyState === "busy"
            ? { text: t("tester.badgeBusy"), bg: "#8f5616" }
            : { text: t("tester.badgeFree"), bg: "#187a52" }
      : hendyTyping
        ? { text: t("tester.badgeBusy"), bg: "#8f5616" }
        : null;

  const geo = useMemo(
    () =>
      merge([
        // 床の下地（表面は WoodFloor のゴールデンバーチ木目フローリング）
        box(14, 0.1, 10, "#e2b87c", { pos: [0, -0.052, 0] }),
        box(14, 0.1, 10, "#fffdf7", { pos: [0, 3.3, 0] }),
        // おくの かべ（会議室A の 戸の 所は あける）
        box(DOOR_A_X - 0.55 + 7, 3.3, 0.2, "#fffaf0", {
          pos: [(-7 + DOOR_A_X - 0.55) / 2, 1.65, -5],
        }),
        box(7 - DOOR_A_X - 0.55, 3.3, 0.2, "#fffaf0", {
          pos: [(7 + DOOR_A_X + 0.55) / 2, 1.65, -5],
        }),
        box(1.1, 1.1, 0.2, "#fffaf0", { pos: [DOOR_A_X, 2.75, -5] }),
        box(0.2, 3.3, 10, "#fffaf0", { pos: [7, 1.65, 0] }),
        // 左の かべ（大きな窓と白枠・窓台）
        box(0.2, 0.9, 10, "#fffaf0", { pos: [-7, 0.45, 0] }),
        box(0.24, 0.06, 10, "#f5efe4", { pos: [-6.98, 0.91, 0] }),
        box(0.2, 0.6, 10, "#fffaf0", { pos: [-7, 3.0, 0] }),
        ...[-3.4, -1, 1.4, 3.8].map((z) => box(0.22, 1.8, 0.16, "#ffffff", { pos: [-7, 1.8, z] })),
        // 手前の かべ（エレベーター）
        box(14, 3.3, 0.2, "#fffaf0", { pos: [0, 1.65, 5] }),
        // きれいな白い幅木（壁の下端の縁取り）
        box(14, 0.09, 0.03, "#f2ebe0", { pos: [0, 0.045, -4.89] }),
        box(14, 0.09, 0.03, "#f2ebe0", { pos: [0, 0.045, 4.89] }),
        box(0.03, 0.09, 10, "#f2ebe0", { pos: [-6.89, 0.045, 0] }),
        box(0.03, 0.09, 10, "#f2ebe0", { pos: [6.89, 0.045, 0] }),
      ]),
    [],
  );

  const clutter = useMemo(
    () =>
      merge([
        mergeAt(headphonesGeo(), AT_HEADPHONES),
        mergeAt(
          monitorStickiesGeo(),
          STICKY_MONITORS.map((i) => ({ p: AT_MONITOR[i]!.p, r: AT_MONITOR[i]!.r })),
        ),
      ]),
    [],
  );

  return (
    <>
      <Lights preset="room" />
      <color attach="background" args={[evening ? "#ffe5cc" : "#d8f2ff"]} />
      <mesh geometry={geo} material={FLAT} />
      {/* 軽量なゴールデンバーチ木目フローリング＋壁の陰影（AO）＋窓の日だまり＋家具の接地影 */}
      <WoodFloor
        variant="birch"
        size={[14, 10]}
        position={[0, 0.001, 0]}
        repeat={[4.5, 4.2]}
        rotatePlanks
      />
      <WallAoStrip position={[0, -4.88]} length={14} depth={0.46} rotationY={0} opacity={0.44} />
      <WallAoStrip
        position={[0, 4.88]}
        length={14}
        depth={0.46}
        rotationY={Math.PI}
        opacity={0.44}
      />
      <WallAoStrip
        position={[-6.88, 0]}
        length={10}
        depth={0.42}
        rotationY={Math.PI / 2}
        opacity={0.34}
      />
      <WallAoStrip
        position={[6.88, 0]}
        length={10}
        depth={0.46}
        rotationY={-Math.PI / 2}
        opacity={0.42}
      />
      {/* 左の大きな窓から床へ差し込むやわらかな日だまり（夕方はオレンジ色） */}
      {[-2.2, 0.2, 2.6].map((z) => (
        <SunbeamPatch
          key={z}
          position={[-3.4, z]}
          size={[6.4, 2.1]}
          rotationY={0.04}
          color={evening ? "#ffd094" : "#fff2c2"}
          opacity={evening ? 0.24 : 0.2}
        />
      ))}
      <SunbeamPatch
        position={[1.8, 2.2]}
        size={[4.4, 2.2]}
        rotationY={0.04}
        color={evening ? "#ffd094" : "#fff2c2"}
        opacity={0.16}
      />
      {/* 机の島・引き出し・ソファ・棚・福利厚生コーナーのやわらかい接地影 */}
      <ContactShadow position={[ISLANDS[0]!, 0]} size={[4.3, 2.3]} opacity={0.4} />
      <ContactShadow position={[ISLANDS[1]!, 0]} size={[4.3, 2.3]} opacity={0.4} />
      <ContactShadow position={[-4.7, -4.6]} size={[2.75, 1.0]} opacity={0.4} />
      <ContactShadow position={[2.0, -4.55]} size={[2.8, 1.0]} opacity={0.4} />
      <ContactShadow position={[-4.6, 4.4]} size={[2.45, 1.3]} opacity={0.4} />
      <ContactShadow position={[0.55, 4.5]} size={[2.25, 1.0]} opacity={0.42} />
      <ContactShadow position={[5.8, -4.45]} size={[1.15, 1.05]} opacity={0.4} />
      <ContactShadow position={[6.55, -1.2]} size={[1.0, 5.2]} opacity={0.38} />

      <mesh geometry={clutter} material={FLAT} />
      <ScreenBank items={SCREENS} />
      <WalkSurface size={[14, 10]} center={[0, 0]} />

      {/* 窓の 外（bg-sky-clouds.webp の青空とふわふわ雲） */}
      <Suspense
        fallback={
          <mesh position={[-7.16, 1.85, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[10.4, 2.05]} />
            <meshBasicMaterial color={evening ? "#ffc08a" : "#78d4ff"} />
          </mesh>
        }
      >
        <OfficeWindowSky evening={evening} />
      </Suspense>

      {/* つくえの 島（手前の 列は 人が +z 側、おくの 列は -z 側）。向かい合う 机の 間に 布の 仕切り */}
      <Many url="office/bench-desk" at={AT_BENCH} />
      <Many url="office/desk-screen" at={AT_SCREEN} />
      <Many url="office/task-chair" at={AT_CHAIR} />
      <Many url="home/laptop" at={AT_LAPTOP} />
      <Many url="office/monitor-arm" at={AT_MONITOR} />
      <Many url="office/keyboard" at={AT_KEYBOARD} />
      <Many url="office/mouse" at={AT_MOUSE} />
      <Many url="office/pedestal" at={AT_PEDESTAL} />
      <Many url="home/mug" at={AT_MUG} />
      <Many url="office/paper-stack" at={AT_PAPER} />
      <Many url="cafe/herb-pot" at={AT_HERB} />
      <Prop url="home/table-lamp" position={[ISLANDS[0]! - 1.9, 0.6, 0.45]} rotationY={-HALF} />

      {/*
        おくの かべ: 書類の たな（上に 技術書）・カンバン（ホワイトボードに 付せん）・CI の 大きい 画面・
        お茶の コーナー（エスプレッソマシン・ウォーターサーバー・上に 時計）・カレンダー
      */}
      <Many url="office/cupboard" at={AT_CUPBOARD} />
      <BookRow position={[-4.7, 1.6, -4.56]} width={2.3} seed={3} />
      <KanbanBoard position={[-2.3, 0, -4.84]} />
      {/* 日程の メールでは、同じ 画面に 来週の 予定の 表を 出す（mail-parts.tsx） */}
      {stageId !== "mail" && !yukyu && <CiBoard position={[-0.3, 0, -4.82]} />}
      <Prop url="office/tea-counter" position={[1.7, 0, -4.6]} />
      <Prop url="office/coffee-machine" position={[2.18, 0.9, -4.6]} />
      <Prop url="home/mug" position={[1.38, 0.9, -4.56]} rotationY={1.8} />
      <Prop url="home/mug" position={[1.56, 0.9, -4.62]} rotationY={0.4} />
      {/* 夕方の 日報では、5時30分を さす 時計に 置きかえる（nippo-parts.tsx） */}
      {!closing && <Prop url="station/wall-clock" position={[1.55, 0.2, -4.88]} />}
      <WallCalendar position={[2.72, 1.55, -4.885]} />

      {/* 手前の 入口ラウンジ壁: 社員の 福利厚生リフレッシュコーナー（オフィスグリコ・エスプレッソマシン・ウォーターサーバー） */}
      <OfficeWelfareCorner position={[0.6, 0, 4.56]} rotationY={Math.PI} />

      {/* 右の おくの すみ: サーバーの たな（ランプが ちかちか） */}
      <ServerRack position={[5.8, 0, -4.5]} />

      {/* 右の かべ: ロッカー・分別の ごみ箱・シュレッダー・プリンター */}
      <Many url="office/locker-bank" at={AT_LOCKER} />
      <Prop url="office/recycling" position={[6.68, 0, -0.9]} rotationY={-HALF} />
      <Prop url="office/shredder" position={[6.6, 0, 0.25]} rotationY={-HALF} />
      <Prop url="office/printer" position={[6.45, 0, 1.2]} rotationY={-HALF} />
      <Many url="office/bin" at={AT_BIN} />

      {/* 手前の かべ: 休む 所（ソファ・ラグ）と コートかけ */}
      <Prop url="office/sofa" position={[-4.6, 0, 4.48]} rotationY={Math.PI} />
      <Prop url="home/rug" position={[-4.6, 0, 3.55]} />
      <Prop url="office/coat-rack" position={[4.6, 0, 4.6]} />
      <Many url="office/planter-divider" at={AT_PLANTER} />
      <Many url="home/wall-art" at={AT_ART} />

      {/* 名前の 無い 社員（座って いる 2人・歩いて いる 1人）。地震の そなえでは bosai-parts.tsx */}
      {!bosai && (
        <Suspense fallback={null}>
          {[
            { x: ISLANDS[0]! + DESK_DX[0]!, i: 4 },
            { x: ISLANDS[1]! + DESK_DX[0]!, i: 7 },
          ].map((p) => (
            <group key={p.x} position={[p.x, 0, BACK_Z - 0.85]}>
              <Chibi
                config={{ ...npcLook(p.i, "suit"), bag: false }}
                motion="sitting"
                phase={p.i * 0.2}
              />
            </group>
          ))}
          <Strolling />
          {/* ヘンディさんと 話して いる 社員（話し中の ときだけ 出る） */}
          {testerActive && hendyState === "talking" && (
            <group position={[HENDY_DESK[0] - 0.88, 0, 1.65]} rotation={[0, 1.35, 0]}>
              <Chibi config={coworkerLook} motion="talking" expression="happy" phase={0.7} />
            </group>
          )}
        </Suspense>
      )}

      <Prop url="home/plant" position={[-6.4, 0, -4.4]} />
      <Prop url="home/plant" position={[6.5, 0, -4.45]} scale={0.85} />
      <Prop url="home/plant" position={[-6.4, 0, 4.4]} scale={0.8} />

      {/* エレベーターの 戸（はじめに 立つ 所の うしろ） */}
      <mesh position={[3.2, 1.1, 4.88]}>
        <boxGeometry args={[1.2, 2.2, 0.06]} />
        <meshStandardMaterial color="#b9bec6" metalness={0.3} roughness={0.45} />
      </mesh>
      <CanvasPanel
        width={1.6}
        height={0.42}
        position={[-1.5, 2.3, 4.88]}
        rotation={[0, Math.PI, 0]}
        fontText={t("s2.officeSign")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#235d6e";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("s2.officeSign"), w / 2, h * 0.72, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />

      {/* ヘンディさん（自分の 席の 横に 立って いる。会社の 電話では 会議中で いない） */}
      {!hendyAway && !bosai && (
        <Interactable
          id="hendy"
          approach={[HENDY_DESK[0] + 0.2, 2.35]}
          marker={[HENDY_DESK[0], 1.75, 1.6]}
          disabled={!showHendy}
        >
          <group position={[HENDY_DESK[0], 0, 1.6]} rotation={[0, hendyYaw, 0]}>
            <Suspense fallback={null}>
              <Chibi
                config={HENDY}
                motion={hendyMotion}
                holding={hendyHolding}
                expression={hendyExpr}
              />
            </Suspense>
            <mesh position={[0, 0.7, 0]}>
              <boxGeometry args={[0.6, 1.4, 0.6]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
        </Interactable>
      )}

      {/* ヘンディさんの いまの 状態の 3D プレート（どの 向きから 見ても 読める ように Billboard に する） */}
      {badgeInfo && (
        <Billboard position={[HENDY_DESK[0], 2.02, 1.6]}>
          <CanvasPanel
            key={hendyState}
            width={1.25}
            height={0.36}
            position={[0, 0, 0]}
            fontText={badgeInfo.text}
            draw={(ctx, w, h) => {
              ctx.fillStyle = badgeInfo.bg;
              ctx.fillRect(0, 0, w, h);
              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = Math.max(4, h * 0.06);
              ctx.strokeRect(4, 4, w - 8, h - 8);
              drawRuby(ctx, badgeInfo.text, w / 2, h * 0.72, {
                size: h * 0.36,
                color: "#ffffff",
                align: "center",
              });
            }}
          />
        </Billboard>
      )}

      {/* 自分の 席（パソコンが 光る） */}
      <Interactable
        id="my-desk"
        approach={[MY_DESK[0], 1.7]}
        marker={[MY_DESK[0], 1.15, MY_DESK[1]]}
        disabled={!showDesk}
      >
        <Prop url="home/laptop" position={[MY_DESK[0], 0.72, MY_DESK[1] - 0.05]} />
        {/* 勤怠と 退勤では、勤怠の 画面と ロックの 画面を kintai-parts.tsx が 出す */}
        {!kintai && !yukyu && (
          <LaptopScreen
            key={security ? `${stageId}-${String(secLocked)}-${sectionId}` : stageId}
            position={[MY_DESK[0], 0.72, MY_DESK[1] - 0.05]}
            fontText={security ? `${t("sec.3d.locked")}${t("sec.lock.file")}` : undefined}
            ppm={900}
            draw={(ctx, w, h) => {
              if (security) {
                drawSecurityLaptop(ctx, w, h, secLocked, sectionId);
              } else if (stageId === "review") {
                // 自分の プルリクエスト（Changes requested の 赤い 帯と、コードの 行）
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#24292f";
                ctx.fillRect(0, 0, w, h * 0.2);
                ctx.fillStyle = "#ffffff";
                ctx.font = `800 ${h * 0.11}px ${FONT_FAMILY}`;
                ctx.fillText("PR #15", w * 0.05, h * 0.14);
                ctx.fillStyle = "#cf222e";
                ctx.fillRect(w * 0.05, h * 0.27, w * 0.6, h * 0.13);
                ctx.fillStyle = "#ffffff";
                ctx.font = `800 ${h * 0.085}px ${FONT_FAMILY}`;
                ctx.fillText("Changes requested", w * 0.08, h * 0.37);
                const rows = ["#ffffff", "#dafbe1", "#dafbe1", "#ffffff", "#ffebe9", "#dafbe1"];
                rows.forEach((c, i) => {
                  ctx.fillStyle = c;
                  ctx.fillRect(w * 0.05, h * (0.46 + i * 0.085), w * 0.9, h * 0.075);
                  ctx.fillStyle = "#8c959f";
                  ctx.fillRect(
                    w * 0.12,
                    h * (0.48 + i * 0.085),
                    w * (0.3 + ((i * 37) % 40) / 100),
                    h * 0.03,
                  );
                });
              } else if (stageId === "mail") {
                // 新しい メール（紺の 帯・宛先・件名・本文の 行・送信の 青い ボタン）
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#1d3557";
                ctx.fillRect(0, 0, w, h * 0.18);
                ctx.fillStyle = "#ffffff";
                ctx.font = `800 ${h * 0.1}px ${FONT_FAMILY}`;
                ctx.fillText("Mail", w * 0.05, h * 0.13);
                ctx.fillStyle = "#e7eef7";
                ctx.fillRect(w * 0.05, h * 0.25, w * 0.6, h * 0.08);
                ctx.fillRect(w * 0.05, h * 0.37, w * 0.75, h * 0.08);
                [0.52, 0.61, 0.7].forEach((y, i) => {
                  ctx.fillStyle = "#1f9b6c";
                  ctx.fillRect(w * 0.05, h * y, w * 0.04, h * 0.05);
                  ctx.fillStyle = "#8c959f";
                  ctx.fillRect(w * 0.12, h * y + h * 0.01, w * (0.45 - i * 0.05), h * 0.03);
                });
                ctx.fillStyle = "#2d87d0";
                ctx.fillRect(w * 0.72, h * 0.8, w * 0.22, h * 0.12);
              } else if (stageId === "stage2") {
                // テスター業務の テスト画面 プレビュー
                ctx.fillStyle = "#fffdf6";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#1f9b6c";
                ctx.fillRect(0, 0, w, h * 0.22);
                ctx.fillStyle = "#ffffff";
                ctx.font = `800 ${h * 0.11}px ${FONT_FAMILY}`;
                ctx.fillText("TEST APP", w * 0.06, h * 0.15);
                ctx.fillStyle = "#ffe5e8";
                ctx.fillRect(w * 0.06, h * 0.3, w * 0.52, h * 0.58);
                ctx.fillStyle = "#e25868";
                ctx.font = `800 ${h * 0.24}px ${FONT_FAMILY}`;
                ctx.fillText("BUG", w * 0.14, h * 0.66);
                ctx.fillStyle = "#e6f5ee";
                ctx.fillRect(w * 0.64, h * 0.3, w * 0.3, h * 0.58);
              } else {
                ctx.fillStyle = "#1b2a5c";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(w * 0.32, h * 0.1, w * 0.62, h * 0.8);
                ctx.fillStyle = "#38e1ff";
                ctx.font = `800 ${h * 0.1}px ${FONT_FAMILY}`;
                ctx.fillText("NMChat", w * 0.035, h * 0.2);
                ctx.fillStyle = "#ffd23f";
                ctx.fillRect(w * 0.04, h * 0.36, w * 0.24, h * 0.08);
                ctx.fillStyle = "#e25868";
                ctx.beginPath();
                ctx.arc(w * 0.9, h * 0.16, h * 0.06, 0, Math.PI * 2);
                ctx.fill();
              }
            }}
          />
        )}
        <mesh position={[MY_DESK[0], 0.95, MY_DESK[1]]}>
          <boxGeometry args={[1.2, 0.5, 0.8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 日本の なぜ？（レビューの ステージだけ。パソコンの 横の「ご確認 お願いします」の 付せん） */}
      {stageId === "review" && (
        <>
          <mesh
            position={[MY_DESK[0] + 0.42, 0.735, MY_DESK[1] + 0.12]}
            rotation={[-Math.PI / 2, 0, 0.2]}
          >
            <planeGeometry args={[0.12, 0.12]} />
            <meshStandardMaterial color="#ffe066" />
          </mesh>
          <WhySpot
            why="go-kakunin"
            position={[MY_DESK[0] + 0.42, 0.76, MY_DESK[1] + 0.12]}
            size={[0.2, 0.08, 0.2]}
            markerUp={0.2}
          />
        </>
      )}

      {/* 会議室A の 戸と 看板 */}
      <CanvasPanel
        width={1.3}
        height={0.42}
        position={[DOOR_A_X, 2.5, -4.88]}
        fontText={t("s2.signRoomA")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#2f5d50";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("s2.signRoomA"), w / 2, h * 0.78, {
            size: h * 0.5,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <Interactable
        id="door-a"
        approach={[DOOR_A_X, -4.1]}
        marker={[DOOR_A_X, 1.9, -4.8]}
        disabled={!showDoor}
      >
        <mesh position={[DOOR_A_X, 1.1, -4.95]}>
          <boxGeometry args={[1.0, 2.2, 0.08]} />
          <meshStandardMaterial color="#b88b5e" />
        </mesh>
        <mesh position={[DOOR_A_X + 0.35, 1.05, -4.88]}>
          <boxGeometry args={[0.06, 0.2, 0.06]} />
          <meshStandardMaterial color="#e0c27a" metalness={0.5} roughness={0.3} />
        </mesh>
      </Interactable>
      {closing && <NippoEvening myDesk={MY_DESK} />}
      {denwaStage && <DenwaParts adv={stageId === "denwa-adv"} />}
      {toritsugi && <DenwaParts toritsugi />}
      {shitsumonStage && <ShitsumonParts adv={stageId === "shitsumon-adv"} />}
      {stageId === "mail" && <MailParts />}
      {security && <SecurityParts />}
      {bosai && <BosaiParts />}
      {stageId === "kyuryo" && <KyuryoParts />}
      {stageId === "irai" && <IraiParts />}
      {kintai && <KintaiParts />}
      {yukyu && <YukyuParts />}
      <Ready />
    </>
  );
}

/** 通路を 行ったり 来たり する 社員（名前の 無い 人）。 */
function Strolling() {
  const ref = useRef<THREE.Group>(null);
  const look = useMemo(() => ({ ...npcLook(10, "suit"), bag: false }), []);
  const path: [V3, V3] = [
    [-5.6, 0, 3.4],
    [1.6, 0, 3.4],
  ];
  useFrame((s) => {
    const g = ref.current;
    if (!g) return;
    const span = path[1][0] - path[0][0];
    const tt = (s.clock.elapsedTime * 0.7) % (span * 2);
    const forward = tt < span;
    g.position.x = path[0][0] + (forward ? tt : span * 2 - tt);
    g.rotation.y = forward ? Math.PI / 2 : -Math.PI / 2;
  });
  return (
    <group ref={ref} position={path[0]}>
      <Chibi config={look} motion="walk" holding="coffee" />
    </group>
  );
}

import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { OfficeDesign, OfficePictures, type OfficePicture } from "@/factory/office-design";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import {
  mergeAt,
  Projector,
  rolledScreenGeo,
  meetingTable,
  ScreenBank,
  teaBottleGeo,
  type ScreenSpec,
} from "@/factory/office-parts";
import { JpMany, JpProp } from "@/factory/jp-props";
import { Many, Prop, SkyDome, type Place } from "@/factory/props";
import { Falling, SunRays } from "@/factory/atmosphere";
import {
  ceilingLight,
  glassSheen,
  pool,
  raysOf,
  RoomLight,
  sunOn,
  wallLight,
  type RoomSun,
  type Shade,
  type SunWindow,
} from "@/factory/room-light";
import { LAPTOP_SCREEN } from "@/factory/small-parts";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { Panorama } from "@/factory/art";
import { wainscot } from "@/factory/room-finish";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { ListeningBoard3D } from "@/factory/ListeningBoard3D";
import { useListeningStage } from "@/lib/listening/stage-store";
import { NameTag } from "@/stages/stage1/OfficeScenes";
import { useBoard } from "@/stages/stage2/board-store";
import { useSeatedTeam } from "@/stages/stage2/team-seats";
import { BOARD_H, BOARD_W, Whiteboard } from "@/stages/stage2/Whiteboard";
import { SeiriBoard } from "@/stages/stage2/seiri-parts";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { LEFT_X, RIGHT_X, ROWS, SEATS, TABLE } from "@/stages/stage2/meeting-seats";
import {
  RolePlate,
  SesBoard,
  SesMeetingParts,
  SesMonitor,
} from "@/stages/stage2/ses-meeting-parts";
import { SES_SHOTS, useSesState, useYaku } from "@/stages/stage2/ses-meeting-state";
import { HorensoBoard } from "@/stages/stage2/horenso-parts";
import { HORENSO_SHOTS, useHorensoBoard } from "@/stages/stage2/horenso-state";
import { MarineCards, MarineWhiteboard, useMarineBoard } from "@/stages/juta/MarineBoard";
import { KishaBoard } from "@/stages/stage2/kisha-board";
import { CompeScreen, HappyoStand, lookOf } from "@/stages/stage2/compe-parts";
import { MiseruPeople, MiseruScreen } from "@/stages/stage2/miseru-parts";
import {
  BlankBoard,
  OldGameMachine,
  TAKI_MEETING_SHOTS,
  TAKI_SECTION,
} from "@/stages/stage2/taki-parts";
import { ZoomScreen } from "@/stages/stage2/zoom-parts";
import { MISERU_STAND } from "@/stages/stage2/miseru-state";
import { useMiseruStage } from "@/lib/miseru-store";
import { useZoom, ZOOM_STAGES } from "@/lib/yoyaku-store";
import { COMPE_SHOTS, HAPPYO_STAND, useCompe, useCompeStage } from "@/stages/stage2/compe-state";

/**
 * 会議室A（docs/design/03_ステージ2.md §6）。長い テーブル・キャスターの 無い いす 8つ・かべの ホワイトボードと モニター。
 * 席: ホワイトボードに 近い 側に 山本社長（左）と ヘンディさん（右）が 向かい合う。手前に 自分と チームの 人。
 * 山本社長は fx: yamamoto-enter で 戸から 入って くる。話して いる 人は「話す 動き」に なる。
 * インテリア（docs/design/00_全体設計.md「オフィスの インテリア」）: 天井の プロジェクターと 巻いた スクリーン・
 * 席ごとの ペットボトルの お茶・ヘンディさんの ノートパソコン（Aoba の 画面の 下書き）・フリップチャートの サイトの 図。
 * 机・いす・観葉植物・ごみ箱・コートかけ・書類の たなは 日本の 3D 素材（docs/design/12_日本の3D素材.md §10）。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };
const YAMAMOTO = {
  ...DEFAULT_AVATAR,
  ...LOOKS.find((c) => c.id === "yamamoto")!.look,
  bag: false,
  bagStyle: "none" as const,
};

const MATSUI = lookOf("matsui");
const RISA = lookOf("risa");
const MORIMOTO = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "morimoto")!.look };
const OKUDA = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "okuda")!.look };
const SAWADA = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "sawada")!.look };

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
/** かべの 色（あたたかい 白）。 */
const WALL = "#fffaf0";
/** 会議の 机（TABLE の 大きさ。天板の 上の 面は 0.73m。上の 紙・お茶・パソコンが 浮かない）。 */
const TABLE_TOP = 0.73;
const TABLE_Z = (TABLE.minZ + TABLE.maxZ) / 2;
/**
 * いす（キャスターの 無い 会議の いす。入社式の 会場と 同じ 素材）。素材の 座面 約0.56m を、
 * 前の いすの 座面 0.46m に そろえて 0.83 倍（座る 人の 位置は SEATS の まま）。素材は +z が 前。
 */
const CHAIR_SCALE = 0.83;
const AT_CHAIR: Place[] = ROWS.flatMap((z) => [
  { p: [LEFT_X, 0, z] as [number, number, number], r: HALF, s: CHAIR_SCALE },
  { p: [RIGHT_X, 0, z] as [number, number, number], r: -HALF, s: CHAIR_SCALE },
]);
/** 窓ぎわ（前の 植木の 仕切りの 所に 3つ）と、すみの 観葉植物。 */
const AT_PLANT: GreenAt[] = [
  { p: [-3.7, 0, -1.55], s: 0.8 },
  { p: [-3.7, 0, -0.9], r: 1.7, s: 0.72 },
  { p: [-3.7, 0, -0.25], r: 3.4, s: 0.78 },
  { p: [-3.55, 0, -3.05], r: 2.2, s: 0.95 },
  { p: [3.55, 0, -3.05], s: 0.95 },
];
const AT_MUG: Place[] = [
  { p: [-0.1, 0.73, -1.25], r: 0.5 },
  { p: [0.1, 0.73, -0.9], r: 2.6 },
  { p: [-0.1, 0.73, 0.75], r: 1.2 },
  // お茶の 台の 上
  { p: [3.66, 0.9, -2.4], r: -HALF },
  { p: [3.72, 0.9, -2.22], r: 2.0 },
];
const ART: OfficePicture[] = [
  { at: [-0.7, 1.72, 3.465], yaw: Math.PI, cell: 0 },
  { at: [0.4, 1.72, 3.465], yaw: Math.PI, cell: 1 },
  { at: [1.5, 1.72, 3.465], yaw: Math.PI, cell: 2 },
];

/** 左の 窓から さす 日。机の 天板と 床に、窓の わくの かげごと ななめに おちる。 */
const WINDOW: SunWindow = {
  wall: "x",
  at: -4.02,
  from: -3.5,
  to: 3.5,
  bottom: 0.86,
  top: 2.44,
  bar: [-2.4, 2.4, 0.06],
  leaves: 1.02,
};
const SUN: RoomSun = { dir: [6, -2.6, -2.2], color: "#fbf3e4", power: 0.34 };
const RAYS = raysOf(WINDOW, SUN, 0.95);
const SHADES: Shade[] = [[TABLE.minX, TABLE.minZ, TABLE.maxX, TABLE.maxZ, TABLE_TOP - 0.02]];
const LAMP_GLOW = { glow: 0.12, color: "#f0eefc", foot: 0.09, corner: 0.11 };
const LIGHT = [
  sunOn(-3.99, -3.48, 3.98, 3.48, 0.022, { base: -0.06, edge: 0.13 }),
  sunOn(TABLE.minX - 0.02, TABLE.minZ, TABLE.maxX + 0.02, TABLE.maxZ, TABLE_TOP + 0.0012, {
    gloss: 0.45,
    k: 0.55,
  }),
  // 机の 下の かげ
  pool([0, 0.02, TABLE_Z], 1.5, 2.7, -0.34),
  // 前の かべは 日が まっすぐ 当たって もう 明るいので、上の 明かりは 弱く（白が 黄色く とばない）
  wallLight("z", -3.5, -4, 4, 0, 2.95, 1, { ...LAMP_GLOW, glow: 0.04, lift: 0.045 }),
  wallLight("z", 3.5, -2.42, 4, 0.9, 2.95, -1, { ...LAMP_GLOW, foot: 0 }),
  wallLight("x", 4, -3.5, 3.5, 0, 2.95, -1, { ...LAMP_GLOW, lift: 0.09 }),
  wallLight("x", -4, -3.5, 3.5, 0, 0.78, 1, { glow: 0, foot: 0.12 }),
  glassSheen("x", -4.06, -3.5, 3.5, 0.86, 2.44, 1, 0.2),
  // 天井と、2本の 明かりの まわり
  ceilingLight(-3.99, -3.48, 3.98, 3.48, 2.94),
  ...[-1.24, 1.24].map((x) => pool([x, 2.935, -0.12], 0.75, 2.7, 0.1, "#ffe8c0", "down")),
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
      // 社内コンペで 発表する 所（みんなの 方を 向く）
      "happyo-stand": { pos: HAPPYO_STAND, yaw: 0 },
      // ページを 見せる 所（スクリーンの 右。山本社長の 方を 向く）
      "miseru-stand": { pos: MISERU_STAND, yaw: -0.9 },
    },
    walk: WALK,
    blocks: BLOCKS,
    shots: {
      yamamoto: { pos: [0.5, 1.45, 3.15], look: [-1.9, 0.95, 2.2], fov: 50 },
      "yamamoto-seat": { pos: [0.7, 1.45, 0.3], look: [-1.0, 0.65, -1.55], fov: 52 },
      "talk-view": { pos: [-0.2, 1.85, 2.9], look: [0.7, 1.15, -2.6], fov: 55 },
      // 2まいの カードが 下に 出るので、ホワイトボードと 山本社長が 画面の 上の 55% に 入る 向き
      board: { pos: [0.1, 1.45, 1.1], look: [-0.75, 0.5, -3.47], fov: 58 },
      // SES の ステージ（skillsheet・kisha）だけで 使う（docs/design/12 §10）
      ...SES_SHOTS,
      // 3つの 伝え方（horenso）だけで 使う（docs/design/19_案件の構成.md §5）
      ...HORENSO_SHOTS,
      // 社内コンペ（ido-compe）だけで 使う（docs/design/19_案件の構成.md §26）
      ...COMPE_SHOTS,
      // 古い ゲーム機（stage3 の s01-taki）だけで 使う（docs/design/24_レクチャーの時間.md）
      ...TAKI_MEETING_SHOTS,
      // ページを 見せる（aoba-miseru）だけで 使う（docs/design/26_ページを見せる.md §4）
    },
    camera: { mode: "follow", distance: 3.6, height: 2.4 },
    bounds: { minX: -3.85, maxX: 3.85, minZ: -3.3, maxZ: 3.35, maxY: 2.85 },
    showPlayer: true,
  });

  const sectionId = usePlay((s) => s.sectionId);
  // SES の ステージ（スキルシートと 面接）: 山本社長・チームの 人・Aoba の 白板は 出さない
  // 整理と 見積もり（aoba-seiri）: 山本社長は いない。白板は 3つの 列（docs/design/19_案件の構成.md §15）
  const seiri = usePlay((s) => s.stageId === "aoba-seiri");
  // ページを 見せる: 白板の 所に スクリーン。山本社長と ヘンディさんだけ（docs/design/26_ページを見せる.md §4）
  const shacho = usePlay((s) => s.stageId === "aoba-miseru");
  // 予約の ページの 打ち合わせ・公開の 前: スクリーンに Zoomの 画面（2人の 顔と ページ）。部屋には ヘンディさんだけ
  // （docs/design/28_予約のページ.md §4）
  const zoom = usePlay((s) => ZOOM_STAGES.includes(s.stageId));
  /** 白板の 所が スクリーンの ステージ。 */
  const miseru = shacho || zoom;
  // 古い ゲーム機の 場面: ヘンディさんと 2人だけ。かべの モニターの 所に ゲーム機を 置く
  const taki = usePlay((s) => s.stageId === "stage3" && s.sectionId === TAKI_SECTION);
  const miseruTalking = useMiseruStage((s) => s.talking);
  const zoomTalking = useZoom((s) => s.talking);
  // SES の ステージ（スキルシートと 面接・帰社日）: 山本社長・チームの 人・Aoba の 白板は 出さない
  const ses = usePlay((s) => s.stageId === "skillsheet" || s.stageId === "kisha");
  // 帰社日: ホワイトボードは ふりかえりの 2つの 箱（docs/design/19_案件の構成.md §14）
  const kisha = usePlay((s) => s.stageId === "kisha");
  const sesState = useSesState();
  // 3つの 伝え方（第4週の 金曜の レクチャー）: 山本社長は 出さない。ホワイトボードは このステージの 板
  const horenso = usePlay((s) => s.stageId === "horenso");
  const horensoPhase = useHorensoBoard();
  // 社内コンペ: 松井社長・りささん・ヘンディさんが 聞く。ホワイトボードの 前に スクリーンを 下ろす
  // 3つの 働き方の おわり（ido-release）も 同じ 3人。ホワイトボードは ふりかえりの 2つの 箱で、おわりに スクリーンを 下ろす（§27）
  const release = usePlay((s) => s.stageId === "ido-release");
  const compe = usePlay((s) => s.stageId === "ido-compe") || release;
  useCompeStage(compe);
  const owari = useCompe((s) => s.slide === "owari");
  const clap = useCompe((s) => s.clap) && compe;
  // 受託（要件定義の 後半・見積もり）: 山本社長は いない。お客さまの 森本さんと 沢田部長（s05 だけ）。白板は 場面ごと
  // （docs/design/19_案件の構成.md §19・§20）
  const juta = usePlay((s) => s.stageId === "youken" || s.stageId === "mitsumori");
  const jutaMeeting = usePlay((s) => s.stageId === "youken" && /^s05b?-/.test(s.sectionId));
  const mitsumori = usePlay((s) => s.stageId === "mitsumori");
  const marineBoard = useMarineBoard();
  // 金曜の 練習（docs/design/24_レクチャーの時間.md §11）: 向かいの 席の 先輩が お客さま・社長の 役を する
  const renshu = usePlay((s) => s.stageId === "youken" && s.sectionId === "s04b-renshu");
  const kikaku = usePlay((s) => s.stageId === "ido-kikaku");
  const yaku = useYaku();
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
    const adv = usePlay.getState().stageId === "stage3-adv";
    const youken = usePlay.getState().stageId === "youken";
    useBoard.setState({
      known: youken || usePlay.getState().sectionId === "s04-question",
      // 上級（stage3-adv）は 開いた ときの 短い 答えが ちがう。半分の カードは 毎回 はじめから
      meetingId: youken ? "mg-kickoff" : adv ? "aoba-kickoff-adv" : "aoba-kickoff",
      half: [],
    });
    return onFx((id) => {
      if (id === "yamamoto-enter") setEntered(true);
      if (id === "board-known") useBoard.setState({ known: true });
    });
  }, []);
  const seated = sectionId !== "s02-team";

  const low = useSettings((s) => s.quality) === "low";
  const showYamamoto = useWaiting("yamamoto");
  const showSeat = useWaiting("my-seat");

  const geo = useMemo(
    () =>
      merge([
        // 資料は壁から3cmの位置。額縁と下の木格子はその奥に収める。
        ...meetingTable({
          at: [0, TABLE_Z],
          long: TABLE.maxZ - TABLE.minZ,
          wide: TABLE.maxX - TABLE.minX,
          top: TABLE_TOP,
          along: "z",
        }),
        box(7.98, 1.26, 0.026, "#b9ddd2", { pos: [0, 0.63, -3.485], surf: "fabric" }),
        ...Array.from({ length: low ? 38 : 76 }, (_, i) =>
          box(low ? 0.134 : 0.068, 0.69, 0.022, i % 3 ? "#d8a672" : "#e6bd8c", {
            pos: [-3.94 + i * (low ? 0.21 : 0.105), 0.35, -3.46],
            surf: null,
          }),
        ),
        box(7.94, 0.036, 0.046, "#efcf99", { pos: [0, 0.704, -3.455] }),
        // 右の かべの 板: 明るい 木と、うすい 緑の 布を 1まい おきに
        ...[-2.55, -1.41, -0.27, 0.87, 2.01].map((z, i) =>
          box(0.052, 1.12, 1.06, i % 2 ? "#c4ddd2" : "#ecd2a9", {
            pos: [3.965, 1.76, z],
            surf: i % 2 ? "fabric" : "wood",
          }),
        ),
        ...[-1, 1].flatMap((side) => [
          box(0.32, 0.046, 4.3, "#c99a6c", { pos: [side * 1.24, 2.92, -0.12] }),
          box(0.22, 0.024, 4.21, "#fff2d7", { pos: [side * 1.24, 2.886, -0.12] }),
          box(0.024, 0.003, 5.13, "#bf9c6d", { pos: [side * 1.63, 0.012, -0.2] }),
        ]),
        box(0.14, 0.085, 7, "#c19265", { pos: [-3.965, 0.819, 0] }),
        box(8, 0.1, 7, "#d9cbb4", { pos: [0, -0.05, 0] }),
        box(8, 0.1, 7, "#fffdf7", { pos: [0, 3.0, 0], surf: "ceiling" }),
        box(8, 3.0, 0.2, WALL, { pos: [0, 1.5, -3.6], surf: null }),
        box(0.2, 3.0, 7, WALL, { pos: [4.1, 1.5, 0], surf: null }),
        // 左の かべ（窓）
        box(0.2, 0.85, 7, WALL, { pos: [-4.1, 0.42, 0] }),
        box(0.2, 0.55, 7, WALL, { pos: [-4.1, 2.72, 0] }),
        ...[-2.4, 0, 2.4].map((z) => box(0.22, 1.6, 0.12, "#fffdf6", { pos: [-4.1, 1.65, z] })),
        // 戸の ある かべ（左の 手前に 戸）
        box(6.5, 3.0, 0.2, WALL, { pos: [0.75, 1.5, 3.6], surf: null }),
        box(0.5, 3.0, 0.2, WALL, { pos: [-3.85, 1.5, 3.6], surf: null }),
        box(1.1, 0.8, 0.2, WALL, { pos: [-3.05, 2.6, 3.6], surf: null }),
        // 戸（木の 板・細い ガラスの 窓・取っ手）と わく・かべの 下の 木の 板
        box(1.1, 2.2, 0.06, "#dcb183", { pos: [-3.05, 1.1, 3.6] }),
        box(1.1, 0.03, 0.24, "#b98350", { pos: [-3.05, 0, 3.58] }),
        box(0.16, 1.3, 0.02, "#d9eff2", { pos: [-2.78, 1.3, 3.56] }),
        box(0.21, 1.35, 0.014, "#b98350", { pos: [-2.78, 1.3, 3.565] }),
        box(0.03, 0.4, 0.03, "#8a5a36", { pos: [-3.43, 1.05, 3.53] }),
        ...[-3.62, -2.48].map((x) => box(0.08, 2.28, 0.1, "#b98350", { pos: [x, 1.12, 3.49] })),
        box(1.22, 0.08, 0.1, "#b98350", { pos: [-3.05, 2.24, 3.49] }),
        ...wainscot("x", 3.5, -2.42, 4, -1, {
          h: 0.86,
          face: "#ecd4ae",
          rib: "#e2c398",
          cap: "#cda275",
        }),
        // 床の じゅうたん
        box(3.4, 0.01, 5.2, "#839d99", { pos: [0, 0.005, -0.2] }),
        // テーブルの 上の 紙（うすい 文の 線つき）
        ...ROWS.flatMap((z) =>
          [-0.3, 0.3].flatMap((x) => [
            box(0.24, 0.006, 0.32, "#ffffff", { pos: [x, 0.735, z] }),
            ...(low ? [] : [-0.11, -0.05, -0.01, 0.03, 0.07]).map((dz, i) =>
              box(i ? 0.17 : 0.1, 0.001, i ? 0.007 : 0.018, i ? "#c3ccd2" : "#7cbcb2", {
                pos: [x - (i ? 0 : 0.035), 0.7386, z + dz],
              }),
            ),
          ]),
        ),
      ]),
    [low],
  );

  const extras = useMemo(
    () =>
      merge([
        // Zoomの 画面の ときは 出さない（スマホの 縦だと、画面の 前に 立つ）
        ...(zoom ? [] : [mergeAt(teaBottleGeo(), AT_TEA)]),
        // 白板の 上に 巻いた スクリーン（プロジェクターを 使う ときに 下ろす）
        mergeAt(rolledScreenGeo(2.6), [{ p: [-0.8, 2.72, -3.42] }]),
      ]),
    [zoom],
  );

  const monitorTitle =
    compe || kikaku
      ? release
        ? "release.monitorTitle"
        : "compe.monitorTitle"
      : juta
        ? "marine.roomTitle"
        : horenso
          ? "horenso.monitorTitle"
          : "s2.monitorTitle";
  const monitorSub =
    compe || kikaku
      ? release
        ? "release.monitorSub"
        : "compe.monitorSub"
      : juta
        ? "marine.roomSub"
        : horenso
          ? "horenso.monitorSub"
          : seiri
            ? "seiri.monitor"
            : "s2.monitorSub";
  const yamamotoTalking =
    line?.who === "yamamoto" || talking === "yamamoto" || listenSpeaker === "yamamoto";
  const hendyTalking =
    line?.who === "hendy" ||
    miseruTalking === "hendy" ||
    zoomTalking === "hendy" ||
    talking === "hendy" ||
    listenSpeaker === "hendy";

  return (
    <>
      <hemisphereLight args={["#f3f7ff", "#ffeedb", 1.88]} />
      <directionalLight position={[-6, 4.6, 2.4]} intensity={1.6} color="#fff6ea" />
      <directionalLight position={[3, 5, 4]} intensity={1} color="#fff4e8" />
      <ambientLight intensity={0.34} color="#fff8ee" />
      <color attach="background" args={["#dcf2ff"]} />
      <mesh geometry={geo} material={FLAT} />
      <OfficeDesign room="meeting" />
      {/* 窓から ななめに さす 日・かべに おりる 明かり・机の つや（1回で 描く） */}
      <RoomLight patches={LIGHT} window={WINDOW} sun={SUN} shades={SHADES} />
      <SunRays rays={RAYS} color="#ffeecb" strength={0.11} />
      <Falling kind="dust" center={[-2.4, 0.4, 0]} box={[2.8, 2, 6]} count={26} opacity={0.6} />
      <mesh geometry={extras} material={FLAT} />
      <WalkSurface size={[8, 7]} center={[0, 0]} />

      {/* 天井の プロジェクター（白板の 方を 向く） */}
      {!miseru && <Projector position={[-0.4, 2.62, -0.4]} ceiling={2.95} />}

      {/* 窓の 外（空と、上から 見る 大阪の 町。窓の ある 左がわだけ 建てる） */}
      <SkyDome />
      <Panorama name="city-7f" radius={40} height={31} y={-15} from={-178} to={-2} repeat={1} />

      {juta && listenActive ? (
        // 受託: 聞く 練習の 間は、ホワイトボードの 所に 大きい 画面を 出す（いまの 文の 虫食い）
        <group position={[-0.8, 1.6, -3.47]}>
          <mesh>
            <boxGeometry args={[BOARD_W + 0.12, BOARD_H + 0.12, 0.04]} />
            <meshStandardMaterial color="#2a2f38" />
          </mesh>
          <ListeningBoard3D width={BOARD_W} height={BOARD_H} position={[0, 0, 0.03]} />
        </group>
      ) : kisha ? (
        <KishaBoard />
      ) : ses ? (
        <SesBoard cards={sesState.cards} card={sesState.card} />
      ) : zoom ? (
        <ZoomScreen />
      ) : miseru ? (
        <MiseruScreen />
      ) : seiri ? (
        <SeiriBoard />
      ) : horenso ? (
        <HorensoBoard phase={horensoPhase} />
      ) : release && !owari && !listenActive ? (
        <KishaBoard sortId="owari" />
      ) : compe ? (
        <CompeScreen />
      ) : taki || kikaku ? (
        <BlankBoard />
      ) : marineBoard ? (
        <MarineWhiteboard kind={marineBoard} />
      ) : (
        <Whiteboard position={[-0.8, 1.6, -3.47]} />
      )}

      {/*
        かべの モニター（会議の 題）。リスニングの 間は、ヘンディさんと 山本社長の 会話の いまの 文（虫食い）を 出す。
      */}
      {ses && <SesMonitor frame={sesState.monitor} />}
      <group position={[2.55, 1.65, -3.47]} visible={!ses && !taki}>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[1.62, 0.96, 0.05]} />
          <meshStandardMaterial color="#2a2f38" />
        </mesh>
        {listenActive && !compe && !juta && !miseru ? (
          <ListeningBoard3D width={1.5} height={0.85} />
        ) : (
          <CanvasPanel
            width={1.5}
            height={0.85}
            emissive
            deps={[horenso, seiri, compe, kikaku, release, juta]}
            fontText={t(monitorTitle) + t(monitorSub)}
            draw={(ctx, w, h) => {
              const g = ctx.createLinearGradient(0, 0, w, h);
              g.addColorStop(0, "#1f6a4f");
              g.addColorStop(1, "#2f8a66");
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, w, h);
              drawRuby(ctx, t(monitorTitle), w / 2, h * 0.5, {
                size: h * 0.16,
                color: "#ffffff",
                align: "center",
              });
              drawRuby(ctx, t(monitorSub), w / 2, h * 0.78, {
                size: h * 0.1,
                color: "#ffffff",
                align: "center",
              });
            }}
          />
        )}
      </group>

      <Prop url="station/wall-clock" position={[3.98, 0, 0.5]} rotationY={-Math.PI / 2} />

      {/* 机の 上の スピーカーフォン・マグカップ */}
      <Prop url="office/speakerphone" position={[0, 0.73, -0.15]} />
      <group position={HENDY_LAPTOP} rotation={[0, HALF, 0]}>
        <Prop url="home/laptop" position={[0, 0, 0]} />
      </group>
      <ScreenBank items={LAPTOP_SCREENS} />
      <Many url="home/mug" at={AT_MUG} />

      {/* 右の かべ: お茶の 台（コーヒーの 機械）・書類の たな・フリップチャート */}
      <Prop url="office/tea-counter" position={[3.7, 0, -1.9]} rotationY={-HALF} />
      <Prop url="office/coffee-machine" position={[3.72, 0.9, -1.4]} rotationY={-HALF} />
      {!low && <JpProp url="office/bin" position={[3.55, 0, -0.85]} />}
      <JpProp url="office/steel-bookcase" position={[3.8, 0, 1.7]} rotationY={-HALF} scale={0.85} />
      <group position={[3.25, 0, 2.85]} rotation={[0, -2.4, 0]}>
        <Prop url="office/flipchart" position={[0, 0, 0]} />
        {!compe && !kikaku && <FlipchartSketch />}
      </group>

      {/* 窓ぎわの 観葉植物と、戸の 横の コートかけ・かべの 絵 */}
      <OfficeGreens at={AT_PLANT} />
      {!low && <JpProp url="office/coat-rack" position={[-3.5, 0, 2.65]} />}
      <OfficePictures list={ART} />

      {/* いす（キャスターの 無い いす。入社式と 同じ） */}
      <JpMany url="office/meeting-chair" at={AT_CHAIR} />

      {/* ヘンディさん（はじめから 席に いる。ミーティングの 練習では 向かいの 席で 森本さんの 役） */}
      <Seated
        seat={renshu ? SEATS.yamamoto! : SEATS.hendy!}
        look={HENDY}
        talking={hendyTalking}
        clap={clap}
      />

      {/* 社内コンペの 練習: りささんが 社長の 役 */}
      {kikaku && <Seated seat={SEATS.yamamoto!} look={RISA} talking={line?.who === "risa"} />}
      {yaku && <RolePlate text={t(`yaku.${yaku}`)} />}

      {/* 社内コンペの 松井社長（山本社長の 席）と りささん */}
      {compe && (
        <>
          {!release && <HappyoStand />}
          <Seated
            seat={SEATS.yamamoto!}
            look={MATSUI}
            talking={line?.who === "matsui" || listenSpeaker === "matsui"}
            clap={clap}
            name={showTags ? t("speaker.matsui") : undefined}
          />
          <Seated
            seat={SEATS.team1!}
            look={RISA}
            talking={line?.who === "risa"}
            clap={clap}
            name={showTags ? t("speaker.risa") : undefined}
            phase={0.4}
          />
        </>
      )}

      {/* 受託の お客さま（森本さん・沢田部長） */}
      {jutaMeeting && (
        <>
          <Seated
            seat={SEATS.yamamoto!}
            look={MORIMOTO}
            talking={
              line?.who === "morimoto" || talking === "morimoto" || listenSpeaker === "morimoto"
            }
          />
          <Seated
            seat={{ pos: [LEFT_X, 0, ROWS[1]!], yaw: HALF }}
            look={SAWADA}
            talking={line?.who === "sawada" || talking === "sawada"}
            phase={0.6}
          />
        </>
      )}

      {/* 見積もり: 奥田さんと、テーブルの 日数の カード（docs/design/19_案件の構成.md §20-3） */}
      {mitsumori && (
        <>
          <Seated seat={SEATS.yamamoto!} look={OKUDA} talking={line?.who === "okuda"} />
          <MarineCards />
        </>
      )}

      {/* ページを 見せる: 山本社長（顔と 目が 変わる） */}
      {shacho && <MiseruPeople />}

      {/* 山本社長 */}
      {taki && <OldGameMachine />}
      {entered && !taki && !miseru && !ses && !seiri && !horenso && !compe && !kikaku && !juta && (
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
      {ses && <SesMeetingParts state={sesState} />}
      {(ses || compe || kikaku || juta || miseru || taki ? [] : team).map((m, i) => {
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
  clap = false,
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
  /** 拍手（社内コンペの 発表の あと）。 */
  clap?: boolean;
}) {
  const motion: ChibiMotion = clap
    ? "clap"
    : talking
      ? "talking"
      : raise
        ? "raise"
        : writing
          ? "writing"
          : "idle";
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

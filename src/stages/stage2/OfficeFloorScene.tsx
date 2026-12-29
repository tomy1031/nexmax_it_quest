import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import {
  CityView,
  LIFT_DOOR,
  OfficeDesign,
  OfficePictures,
  type OfficePicture,
} from "@/factory/office-design";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { Billboard, useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { Falling, SunRays } from "@/factory/atmosphere";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import {
  BookRow,
  deskLifeGeo,
  headphonesGeo,
  mergeAt,
  MONITOR_SCREEN,
  monitorStickiesGeo,
  ScreenBank,
  ServerRack,
  type DeskLife,
  type ScreenSpec,
} from "@/factory/office-parts";
import { OfficeWelfareCorner } from "@/factory/office-perks";
import { JpMany, JpProp, type JpPlace } from "@/factory/jp-props";
import { Many, Prop, type Place } from "@/factory/props";
import { LAPTOP_SCREEN, LaptopScreen } from "@/factory/small-parts";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import {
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
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { sceneDay } from "@/lib/season";
import { t } from "@/lib/t";
import { useListenTalk } from "@/lib/listening/stage-store";
import { usePlay } from "@/stages/play-store";
import { BosaiParts } from "@/stages/stage2/bosai-parts";
import { BOSAI_ANCHORS, BOSAI_SHOTS } from "@/stages/stage2/bosai-shots";
import { DenwaParts } from "@/stages/stage2/denwa-parts";
import { KurashiOfficeParts } from "@/stages/stage2/kurashi-office";
import { KURASHI_SHOTS } from "@/stages/stage2/kurashi-shots";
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
import {
  HendyAtMap,
  TAKI_ANCHORS,
  TAKI_OFFICE_SHOTS,
  TakiWallMap,
  useHendyAtMap,
} from "@/stages/stage2/taki-parts";
import { MiseruKeepsake, MiseruWall } from "@/stages/stage2/miseru-office-parts";
import { SEIRI_SHOTS, SeiriScreen } from "@/stages/stage2/seiri-parts";
import { RELEASE_SHOTS, ReleaseScreen } from "@/stages/stage2/release-parts";
import { SEKKEI_SHOTS, SekkeiScreen } from "@/stages/stage2/sekkei-parts";
import { NippoEvening } from "@/stages/stage2/nippo-parts";
import { drawSecurityLaptop, Security2Parts, SecurityParts } from "@/stages/stage2/security-parts";
import { SECURITY_SHOTS, SECURITY2_SHOTS } from "@/stages/stage2/security-shots";
import { useSecurity } from "@/lib/security";
import { NIPPO_SHOTS } from "@/stages/stage2/nippo-shots";
import { ShitsumonParts } from "@/stages/stage2/shitsumon-parts";
import { SHITSUMON_SHOTS } from "@/stages/stage2/shitsumon-shots";
import { IraiParts } from "@/stages/stage2/irai-parts";
import { IRAI_SHOTS } from "@/stages/stage2/irai-shots";
import { TicketParts } from "@/stages/stage2/ticket-parts";
import { TICKET_SHOTS } from "@/stages/stage2/ticket-shots";
import { MITTSU_SHOTS } from "@/stages/stage2/mittsu-shots";
import {
  HendyAtShigotoMap,
  SHIGOTO_SHOTS,
  ShigotoWallMap,
  useHendyAtShigotoMap,
  useShigotoMapView,
} from "@/stages/stage2/shigoto-parts";
import { ChoreiPeople } from "@/stages/stage2/chorei-people";
import { KeihiParts } from "@/stages/stage2/keihi-parts";
import { OfficeManga } from "@/stages/stage2/manga-parts";
import { MANGA_SHOTS } from "@/stages/stage2/manga-shots";
import { KEIHI_SHOTS } from "@/stages/stage2/keihi-shots";
import { KenshinOfficeParts } from "@/stages/stage2/kenshin-parts";
import { KISHA_SHOTS, KishaOfficeParts } from "@/stages/stage2/kisha-office-parts";
import { officeDay } from "@/stages/stage2/office-day";
import {
  GreySky,
  OFFICE_TONES,
  type OfficeTone,
  OfficeCrew,
  OfficeDayProps,
  CREW,
  START_AT,
  TABLE_BLOCK,
  WindowRain,
} from "@/stages/stage2/office-day-parts";
import { CiBoard, KanbanBoard, WallCalendar } from "@/stages/stage2/office-wall";
import { useTester } from "@/stages/stage2/tester-store";
import { Chibi, type ChibiHolding, type ChibiMotion } from "@/three/Chibi";
import { hideNearCamera, npcLook } from "@/three/Crowd";
import { MarineScreen, useMarineBoard } from "@/stages/juta/MarineBoard";
import { Interactable } from "@/three/Interactable";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { cameraAim, player } from "@/three/player";

/**
 * ネクストメイクの オフィス（7階。docs/design/03_ステージ2.md §6）。明るい 春の 朝。
 * つくえの 島が 2つ（ノートパソコン）・ヘンディさんの 席・自分の 席（my-desk。パソコンが 光る）・植木・窓・
 * エレベーターの 戸（はじめに 立つ 所）・おくの かべに「会議室A」の 戸（door-a。上に 看板）。名前の 無い 社員が 3人。
 * テスター業務（ステージ2）では ヘンディさんの 状態（電話中・話し中・いそがしい・話しかけOK）が 3D で 変わる。
 * IT の 会社らしい インテリア（docs/design/00_全体設計.md「オフィスの インテリア」）: 机の 画面（コード・ターミナル・ブラウザ）・
 * おくの かべの カンバン（学生の チケットの 付せんが 動く）・CI の 大きい 画面・カレンダー・サーバーの たな・技術書・ヘッドホン。
 * 机・いす・袖机・卓上の 仕切り・書類の たな・ロッカー・分別の ごみ箱・ソファ・観葉植物・ごみ箱・コートかけは
 * 日本の 3D 素材（docs/design/12_日本の3D素材.md §10）。天板 0.72m・座面・当たりの 四角は 前と 同じ。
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
  // 手前の かべ: みんなの 台（おみやげ・花）
  TABLE_BLOCK,
];

/** つくえ（2人が 向かい合う 机）の まん中（x）。 */
const BENCH_X = ISLANDS.flatMap((cx) => DESK_DX.map((dx) => cx + dx));
const HALF = Math.PI / 2;

// 家具（日本の 素材は JpMany で、polyfork の 小物は Many で まとめて 置く）
/**
 * 机（日本の 素材 office/steel-desk。スチールの 平机 1.2m × 0.7m・高さ 0.70m。+z が 座る がわ）。
 * 2人が 向かい合う 前の 机（1.6m × 1.6m・天板 0.72m）の 大きさに 合わせて、1人 1つを 背中あわせに 置く。
 * 天板は 前と 同じ 0.72m（上の パソコン・マグカップ・紙が 浮かない）。机の 下は あいて いる（地震の そなえで もぐる）。
 */
const DESK_SCALE: [number, number, number] = [1.6 / 1.2, 0.72 / 0.7, 0.8 / 0.7];
const AT_DESK: JpPlace[] = BENCH_X.flatMap((x) => [
  { p: [x, 0, FRONT_Z] as [number, number, number], s: DESK_SCALE },
  { p: [x, 0, BACK_Z] as [number, number, number], r: Math.PI, s: DESK_SCALE },
]);
/** 向かい合う 机の 間の 卓上の 仕切り（office/desk-panel 0.7m を 2まいで 1.6m。はさむ 金具の 上が 天板 0.72m）。 */
const AT_SCREEN: JpPlace[] = BENCH_X.flatMap((x) =>
  [-0.4, 0.4].map((dx) => ({
    p: [x + dx, 0.64, 0] as [number, number, number],
    s: [0.8 / 0.7, 1, 1] as [number, number, number],
  })),
);
/**
 * いす（office/oa-chair。メッシュの 背・キャスター。素材は +z が 前）。素材の 座面 約0.45m を、
 * 前の いすの 座面 約0.42m に そろえて 0.94 倍（座る 人の 位置は 前と 同じ）。
 */
const CHAIR_SCALE = 0.94;
const AT_CHAIR: Place[] = BENCH_X.flatMap((x) => [
  { p: [x, 0, FRONT_Z + 0.85] as [number, number, number], r: Math.PI, s: CHAIR_SCALE },
  { p: [x, 0, BACK_Z - 0.85] as [number, number, number], s: CHAIR_SCALE },
]);
/** 手前の 列は ノートパソコン（自分の 席は 光る 画面が 要るので 別に 置く）。 */
const AT_LAPTOP: Place[] = BENCH_X.filter((x) => x !== MY_DESK[0]).map((x) => ({
  p: [x, 0.72, FRONT_Z - 0.05],
}));
/** おくの 列は モニターと キーボードと マウス（人は -z 側に 座る）。 */
const AT_MONITOR: Place[] = BENCH_X.map((x) => ({ p: [x, 0, -0.15], r: Math.PI }));
const AT_KEYBOARD: Place[] = BENCH_X.map((x) => ({ p: [x, 0.72, -0.52], r: Math.PI }));
const AT_MOUSE: Place[] = BENCH_X.map((x) => ({ p: [x - 0.33, 0.72, -0.52], r: Math.PI }));
/**
 * 袖机（office/desk-wagon。0.4 × 0.6 × 0.55m・引き出しは +z）。前の 袖机と 同じ 0.4 × 0.6 × 0.6m に（奥行きだけ 1.08 倍）。
 * 島の 外がわの はし。右の 島の 手前は セキュリティの 研修の 引き出し（上の 面 0.6m に かぎ・紙・スタンド）。
 */
const WAGON_SCALE: [number, number, number] = [1, 1, 0.6 / 0.554];
const AT_PEDESTAL: JpPlace[] = [
  { p: [ISLANDS[0]! - 1.9, 0, 0.45], r: -HALF, s: WAGON_SCALE },
  { p: [ISLANDS[0]! - 1.9, 0, -0.45], r: -HALF, s: WAGON_SCALE },
  { p: [ISLANDS[1]! + 1.9, 0, 0.45], r: HALF, s: WAGON_SCALE },
  { p: [ISLANDS[1]! + 1.9, 0, -0.45], r: HALF, s: WAGON_SCALE },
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
/**
 * 書類の たな（office/steel-bookcase。引き違いの 書庫 0.9 × 1.8 × 0.4m）を 0.89 倍して、
 * 前の たなと 同じ はば 0.8m・高さ 1.6m（上に 技術書が のる）。かべに つける。
 */
const AT_CUPBOARD: Place[] = [-5.5, -4.7, -3.9].map((x) => ({ p: [x, 0, -4.71], s: 0.8 / 0.9 }));
/** ロッカー（office/locker。3段の スチールロッカー 0.3m はば）を 前と 同じ 0.4m はばに して 4列。 */
const AT_LOCKER: JpPlace[] = [-3.2, -2.8, -2.4, -2.0].map((z) => ({
  p: [6.62, 0, z] as [number, number, number],
  r: -HALF,
  s: [0.4 / 0.3, 1, 1] as [number, number, number],
}));
/** 観葉植物: 窓ぎわ（前の 植木の 仕切りの 所に 2つずつ）・ソファの 横・へやの すみ。 */
const AT_PLANT: GreenAt[] = [
  { p: [-6.6, 0, -2.6], r: 0.4, s: 0.85 },
  { p: [-6.6, 0, -1.8], r: 2.1, s: 0.78 },
  { p: [-6.6, 0, 1.0], r: 1.2, s: 0.78 },
  { p: [-6.6, 0, 1.8], r: 3.0, s: 0.85 },
  { p: [-2.9, 0, 4.55], r: 0.8, kind: "leafy", s: 0.95 },
  { p: [-6.35, 0, -4.35], kind: "tree", s: 0.95 },
  { p: [6.45, 0, -4.4], r: 1.4, kind: "palm", s: 0.95 },
  { p: [-6.35, 0, 4.35], r: 2.6, kind: "palm", s: 0.9 },
];
/** 分別の ごみ箱（station/recycle-box。駅と 同じ 1つの 箱を 3つ ならべて、前の 分別の ごみ箱と 同じ はば 1.2m）。 */
const AT_RECYCLE: Place[] = [-1.32, -0.9, -0.48].map((z) => ({
  p: [6.66, 0, z],
  r: -HALF,
  s: 0.95,
}));
const AT_BIN: Place[] = [{ p: [3.3, 0, -4.65] }, { p: [6.6, 0, 1.95] }];
const AT_ART: Place[] = [
  { p: [3.3, 0, -4.87] },
  { p: [6.87, 0.15, -1.25], r: -HALF },
  { p: [6.87, 0.15, -0.55], r: -HALF },
];

/** 手前の かべの 町の 絵。 */
const TOWN_ART: OfficePicture[] = [
  { at: [0.2, 1.72, 4.86], yaw: Math.PI, cell: 0 },
  { at: [1.1, 1.72, 4.86], yaw: Math.PI, cell: 3 },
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
/** 机ごとに ちがう くらしの 小物（おくの 列は -z 側に、手前の 列は +z 側に 座る）。 */
const DESK_LIFE: { kind: DeskLife; p: [number, number, number]; r: number }[] = [
  { kind: "photo", p: [BENCH_X[0]! - 0.6, 0.722, 0.18], r: 0.3 },
  { kind: "pens", p: [BENCH_X[0]! + 0.44, 0.722, 0.14], r: 0 },
  { kind: "photo", p: [BENCH_X[1]! + 0.6, 0.722, 0.17], r: -0.35 },
  { kind: "plant", p: [BENCH_X[1]! - 0.62, 0.722, 0.16], r: 1 },
  { kind: "notes", p: [BENCH_X[1]! + 0.38, 0.722, 0.32], r: 0.2 },
  { kind: "pens", p: [BENCH_X[2]! + 0.6, 0.722, 0.15], r: 1.4 },
  { kind: "photo", p: [BENCH_X[2]! - 0.62, 0.722, 0.18], r: 0.35 },
  { kind: "photo", p: [BENCH_X[0]! - 0.58, 0.722, -0.3], r: Math.PI - 0.3 },
  { kind: "plant", p: [BENCH_X[1]! - 0.6, 0.722, -0.26], r: 0 },
  { kind: "pens", p: [BENCH_X[1]! + 0.62, 0.722, -0.24], r: 2 },
  { kind: "photo", p: [BENCH_X[2]! + 0.6, 0.722, -0.28], r: Math.PI + 0.3 },
  { kind: "notes", p: [BENCH_X[2]! - 0.52, 0.722, -0.42], r: 0.3 },
  { kind: "plant", p: [BENCH_X[3]! + 0.66, 0.722, -0.22], r: 2 },
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** 左の かべの 大きな 窓（日が 入る 所）と、日を さえぎる 机。 */
const OFFICE_WINDOW: SunWindow = {
  wall: "x",
  at: -6.95,
  from: -5,
  to: 5,
  bottom: 0.94,
  top: 2.7,
  bar: [-3.4, 2.4, 0.08],
  rail: 2.39,
  leaves: 1.12,
};
const OFFICE_SHADES: Shade[] = ISLANDS.map((x) => [x - 1.62, -0.82, x + 1.62, 0.82, 0.7] as const);

/** その日の 光（床・机・かべ・窓の ガラス）。 */
function officeLight(tone: OfficeTone) {
  const { glow } = tone;
  const wall = { glow: glow.power, color: glow.color };
  const [x, , z] = tone.sun.pos;
  const sun: RoomSun | undefined = tone.beam
    ? {
        dir: [-x, -Math.hypot(x, z) * tone.beam.slope, -z],
        color: tone.beam.color,
        power: tone.beam.power,
      }
    : undefined;
  return {
    sun,
    rays: sun ? raysOf(OFFICE_WINDOW, sun, 0.92) : null,
    patches: [
      sunOn(-6.9, -4.9, 6.9, 4.9, 0.02, {
        base: tone.floor,
        edge: 0.14,
        // 日の 無い 日は、みがいた 床に 部屋の 明かりが うつる
        gloss: tone.beam ? 0 : 0.2,
      }),
      ...ISLANDS.map((cx) => sunOn(cx - 1.6, -0.8, cx + 1.6, 0.8, 0.7246)),
      wallLight("z", -4.9, -6.9, 6.9, 0, 3.24, 1, { ...wall, lift: 0.03 }),
      wallLight("z", 4.9, -6.9, 6.9, 0, 3.24, -1, { ...wall, lift: 0.03 }),
      wallLight("x", 6.9, -4.9, 4.9, 0, 3.24, -1, wall),
      wallLight("x", -6.9, -4.9, 4.9, 0, 0.86, 1, { glow: 0, foot: 0.1 }),
      glassSheen("x", -6.99, -5, 5, 0.94, 2.7, 1, tone.glass),
      // 天井の 明かりの 下
      ...ISLANDS.flatMap((cx) =>
        [-2.4, 2.4].map((cz) => pool([cx, 0.024, cz], 1.9, 1.1, glow.power * 0.95, glow.color)),
      ),
      ...ISLANDS.map((cx) => pool([cx, 0.7248, 0], 1.7, 0.95, glow.power * 0.5, glow.color)),
    ],
  };
}

/** 動かない家具と窓枠の陰は床1枚にまとめる。床のクリックには反応させない。 */
function FloorShade({ low }: { low: boolean }) {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    const unit = low ? 32 : 64;
    canvas.width = 14 * unit;
    canvas.height = 10 * unit;
    const pen = canvas.getContext("2d")!;
    pen.scale(unit, unit);
    pen.translate(7, 5);
    function pool(x: number, z: number, w: number, d: number, alpha: number) {
      pen.save();
      pen.translate(x, z);
      pen.scale(w / 2, d / 2);
      const blur = pen.createRadialGradient(0, 0, 0.08, 0, 0, 1);
      blur.addColorStop(0, `rgba(50,32,43,${alpha})`);
      blur.addColorStop(0.55, `rgba(67,42,38,${alpha * 0.52})`);
      blur.addColorStop(1, "rgba(74,44,22,0)");
      pen.fillStyle = blur;
      pen.fillRect(-1, -1, 2, 2);
      pen.restore();
    }
    for (const x of ISLANDS) pool(x, 0, 4.8, 2.9, 0.47);
    for (const {
      p: [x, , z],
    } of AT_CHAIR)
      pool(x, z, 0.96, 0.78, 0.35);
    for (const {
      p: [x, , z],
    } of AT_PEDESTAL)
      pool(x, z, 0.91, 1.25, 0.46);
    for (const {
      p: [x, , z],
    } of AT_PLANT)
      pool(x, z, 0.76, 0.63, 0.39);
    pool(-4.7, -4.6, 3.35, 1.35, 0.45);
    pool(2, -4.55, 3.3, 1.2, 0.44);
    pool(-4.6, 4.4, 2.9, 1.7, 0.42);
    pool(0.55, 4.5, 2.65, 1.3, 0.43);
    pool(5.8, -4.45, 1.3, 1.35, 0.45);
    pool(6.55, -1.2, 1.3, 6, 0.4);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [low]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[14, 10]} />
      <meshBasicMaterial map={map} transparent depthWrite={false} />
    </mesh>
  );
}

/** 執務席はワークマットと配線口、休憩コーナーは縦格子と飾り棚で色を分ける。 */
function officeTrim(low: boolean) {
  const pieces = BENCH_X.flatMap((x, i) => [
    box(0.8, 0.0015, 0.52, i < 2 ? "#578d93" : "#547690", { pos: [x, 0.7202, 0.415] }),
    box(0.87, 0.0015, 0.43, "#476473", { pos: [x, 0.7205, -0.52] }),
    box(0.12, 0.004, 0.043, "#344a57", { pos: [x + 0.44, 0.723, 0.125] }),
  ]);
  for (const x of ISLANDS) {
    // 机の配線を収める横桟と、左右の脚元のアジャスター。
    pieces.push(box(3.01, 0.094, 0.094, "#77888e", { pos: [x, 0.55, 0] }));
    for (const dx of [-1.51, 1.51]) {
      for (const z of [-0.66, 0.66])
        pieces.push(box(0.115, 0.029, 0.14, "#465964", { pos: [x + dx, 0.015, z] }));
    }
  }
  if (low) return pieces;
  for (let n = 0; n < 21; n++) {
    const x = 0.78 + n * 0.15;
    pieces.push(box(0.058, 0.35, 0.045, n % 2 ? "#ad7856" : "#c68b60", { pos: [x, 2.83, -4.86] }));
  }
  pieces.push(box(3.19, 0.055, 0.18, "#ab7350", { pos: [2.28, 2.64, -4.8] }));
  for (const x of ISLANDS) {
    // 天井の細い木のリブ。カメラの上限より上に収める。
    for (const dx of [-1.75, 1.75])
      pieces.push(box(0.115, 0.095, 9.7, "#d4ab82", { pos: [x + dx, 3.195, 0] }));
  }
  for (const z of [-2.2, 0.2, 2.6]) {
    pieces.push(box(0.09, 0.055, 2.25, "#ffedd2", { pos: [-6.95, 2.39, z] }));
  }
  return pieces;
}

/** 大きな窓の外に貼る青空とふわふわ雲（bg-sky-clouds.webp をそのまま活かす軽量背景）。 */
function OfficeWindowSky({ tint }: { tint: string }) {
  const sky = useTexture(`${import.meta.env.BASE_URL}img/ui/bg-sky-clouds.webp`);
  useMemo(() => {
    sky.colorSpace = THREE.SRGBColorSpace;
  }, [sky]);
  return (
    <mesh position={[-7.16, 1.85, 0]} rotation={[0, Math.PI / 2, 0]} raycast={() => null}>
      <planeGeometry args={[10.4, 2.05]} />
      <meshBasicMaterial map={sky} color={tint} />
    </mesh>
  );
}

export function OfficeFloorScene() {
  // その日の ようす（天気・時間・季節の かざり・社員の いる 所・はじめに 立つ 所。office-day.ts）
  const stageId = usePlay((s) => s.stageId);
  const sectionId = usePlay((s) => s.sectionId);
  const day = useMemo(() => officeDay(stageId ?? "", sectionId, sceneDay()), [stageId, sectionId]);
  useSceneLayout({
    anchors: {
      elevator: START_AT[day.start]!,
      // 地震の そなえ（自分の 席）
      ...BOSAI_ANCHORS,
      // はじめての 給料明細（自分の 席）
      ...KYURYO_ANCHORS,
      // 勤怠と 退勤（自分の 席）
      ...KINTAI_ANCHORS,
      // 滝の 地図の 前（stage3 の s01-chizu）
      ...TAKI_ANCHORS,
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
      // はじめての チケット（自分の 席の モニターの チケット #31）
      ...TICKET_SHOTS,
      // 仕事が 3つ 来る 日（資料を たのみに 来た りささん）
      ...MITTSU_SHOTS,
      // 日程の メール（かべの 画面の 来週の 予定）
      ...MAIL_SHOTS,
      // 整理と 見積もり（かべの 画面の 基準の ページと 作る ページ）
      ...SEIRI_SHOTS,
      // 自分の IDOの 数の 画面（ido-release）だけで 使う（docs/design/19_案件の構成.md §27）
      ...RELEASE_SHOTS,
      // 設計書を 読む（かべの 画面の 設計書の 表）
      ...SEKKEI_SHOTS,
      // セキュリティの 研修（机の 札・紙・引き出し・山田さんの 席・スマホ・USB・ポスター）
      ...SECURITY_SHOTS,
      // 3週目の security2（となりの 席の パソコン・オフィスの 全部の 席・前の 話）
      ...SECURITY2_SHOTS,
      // 地震の そなえ（机の 上の スマホ・机の 下・ゆれの あとの 部屋）
      ...BOSAI_SHOTS,
      // はじめての 給料明細（机の 上の スマホ・給与明細の 紙）
      ...KYURYO_SHOTS,
      // 生活の ステージの 後半（自分の 机の 資料）
      ...KURASHI_SHOTS,
      // 経費の 精算（りささんが 申請書を 戻しに 来る）
      ...KEIHI_SHOTS,
      // 先輩が 貸して くれる まんが（自分の 机の 上の 本と、りささん）
      ...MANGA_SHOTS,
      // 勤怠と 退勤（退勤の 機械・机の 上）
      ...KINTAI_SHOTS,
      // 有給休暇（かべの 画面の 11月の 予定）
      ...YUKYU_SHOTS,
      // かべの 滝の 地図
      ...TAKI_OFFICE_SHOTS,
      // かべの 仕事の 地図（SES・受託開発・自社開発）
      ...SHIGOTO_SHOTS,
      // 帰社日の はじめ（エレベーターの 前の 松井社長）
      ...KISHA_SHOTS,
    },
    camera: { mode: "follow", distance: 3.8, height: 2.0 },
    bounds: { minX: -6.8, maxX: 6.8, minZ: -4.8, maxZ: 4.8, maxY: 3.1 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const testerActive = useTester((s) => s.active);
  const hendyState = useTester((s) => s.hendyState);
  const showHendy = useWaiting("hendy");
  const showDesk = useWaiting("my-desk");
  const showDoor = useWaiting("door-a");
  // SES の ステージ: 「会議室Aへ 行こう」に なったら、戸の 方を 見せる
  // （席で チケットを 読んだ あと、カメラが 窓を 向いた ままで、戸が 画面の 外だった。ほかの ステージは 変えない）
  const aimDoor = showDoor && (stageId === "skillsheet" || stageId === "kisha");
  useEffect(() => {
    if (aimDoor) cameraAim.yaw = Math.atan2(DOOR_A_X - player.pos.x, -4.9 - player.pos.z);
  }, [aimDoor]);
  // 夕方の 日報: 17時30分の 夕やけ（窓の 外が オレンジ色）
  // 勤怠と 退勤（1日目の 17時30分）: 時計・かばん・戸は 日報と 同じ。窓は 退勤を 押すと 夕方に なる
  const kintai = stageId === "kintai";
  // 受託の 要件定義（後半）と 見積もり: おくの かべの 画面に、作って いる 物を 出す（docs/design/19 §19・§20）
  const marineBoard = useMarineBoard();
  // 有給休暇: パソコンの 画面と かべの 画面は yukyu-parts.tsx が 出す
  const yukyu = stageId === "yukyu";
  // ページを 見せる（第3章）: かべに 自分と 奥田さんの ページを 出す
  // 6月 30日（採用ページの 公開）の 朝
  const saiyo = stageId === "mail" && sectionId.startsWith("s00-");
  const miseruWall = stageId === "aoba-miseru" && sectionId === "s04-kurabe";
  const kintaiOut = useKintaiScene((s) => s.out);
  const skyKind = kintai && kintaiOut ? "sunset" : day.sky;
  const evening = skyKind === "sunset";
  const tone = OFFICE_TONES[skyKind];
  const roomLight = useMemo(() => officeLight(tone), [tone]);
  const closing = stageId === "nippo" || kintai;
  // 会社の 電話: ヘンディさんは 会議中（もどる 場面まで 席に いない）。もどったら 折り返しの 電話を かける
  const denwaStage = stageId === "denwa" || stageId === "denwa-adv";
  // 電話の 取り次ぎ（2日目の 朝）: お礼の あと、ヘンディさんは 下の コンビニへ（台本の fx で もどる）
  const toritsugi = stageId === "toritsugi";
  const toritsugiOut = useToritsugiScene((s) => s.hendyOut);
  const hendyAtMap = useHendyAtMap();
  // 仕事の 地図の 前（skillsheet の はじめ）
  const hendyAtShigoto = useHendyAtShigotoMap();
  const shigotoView = useShigotoMapView();
  // 帰社日: 社長と 話す 間も、前を 歩く 社員を 出さない
  const shachoView = usePlay((s) => s.focus === "shacho-ev");
  const hendyAway =
    hendyAtMap ||
    hendyAtShigoto ||
    (denwaStage && sectionId !== "s03-modoru" && sectionId !== "s04-orikaeshi") ||
    (toritsugi && toritsugiOut);
  // 地震の そなえ: ヘンディさんと 社員は bosai-parts.tsx が 出す（ゆれの 間は 机の 下）
  const bosai = stageId === "bosai";
  const hendyCalling = useHendyCalling();
  // チャットで 質問: ヘンディさんは 自分の 仕事で いそがしい（解決の 場面までは パソコンを 打って いる）
  const shitsumonStage = stageId === "shitsumon" || stageId === "shitsumon-adv";
  const hendyTyping = shitsumonStage && sectionId !== "s03-kaiketsu";
  // セキュリティの 研修: 自分の パソコンの 画面の ロック（台本の fx で 変わる）
  const secLocked = useSecurity((s) => s.locked);
  const security = stageId === "security";
  // 3週目の security2: 自分の 席の 画面は セキュリティの 研修と 同じ（メール）。ほかの 席は security2-parts
  const security2 = stageId === "security2";

  const low = useSettings((s) => s.quality) === "low";
  const coworkerLook = useMemo(() => ({ ...npcLook(2, "suit"), bag: false }), []);

  const hendyHeard = useListenTalk("hendy");
  const hendyMotion: ChibiMotion =
    hendyCalling || (testerActive && hendyState === "phone")
      ? "calling"
      : testerActive && hendyState === "talking"
        ? "talking"
        : testerActive && hendyState === "busy"
          ? "writing"
          : line?.who === "hendy" || hendyHeard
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
        ...officeTrim(low),
        // 仕事の掲示板は青緑、お茶のコーナーは木の色でひとまとまりにする。
        box(4.1, 3.24, 0.012, "#79bdb1", { pos: [-1.34, 1.62, -4.891], surf: "fabric" }),
        ...[-2.24, -1.34, -0.44].map((x) =>
          box(0.012, 3.24, 0.016, "#5b9d93", { pos: [x, 1.62, -4.89] }),
        ),
        box(3.15, 3.24, 0.004, "#eed1a5", { pos: [2.29, 1.62, -4.897] }),
        box(14, 0.15, 0.19, "#b6835c", { pos: [0, 3.16, -4.8] }),
        box(0.33, 0.14, 10, "#bc8e69", { pos: [-6.75, 2.78, 0] }),
        // 床の下地（表面は OfficeDesign の寄せ木）
        box(14, 0.1, 10, "#e2b87c", { pos: [0, -0.052, 0] }),
        box(14, 0.1, 10, "#fffdf7", { pos: [0, 3.3, 0], surf: "ceiling" }),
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
        box(0.38, 0.06, 10, "#d69d66", { pos: [-6.94, 0.91, 0] }),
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
    [low],
  );

  // 光のラインと机の上の照明は、光源や反射処理を足さず1回で描く。
  const lightStrips = useMemo(() => {
    const { accent, lamp: white } = tone;
    return merge([
      ...(!low ? [box(3.11, 0.018, 0.025, white, { pos: [2.28, 2.61, -4.72] })] : []),
      box(4.06, 0.045, 0.018, accent, { pos: [-1.34, 2.94, -4.87] }),
      // 机の光は使う一席だけに。島の端にはマットと同じ色の見切りを入れる。
      box(0.82, 0.018, 0.019, accent, { pos: [MY_DESK[0], 0.716, 0.793] }),
      ...[-1, 1].map((side) =>
        box(0.024, 0.005, 0.535, accent, { pos: [MY_DESK[0] + side * 0.413, 0.723, 0.415] }),
      ),
      ...ISLANDS.flatMap((x) => [
        box(3.15, 0.018, 0.018, "#50606b", { pos: [x, 0.7, 0.775] }),
        ...[-2.4, 0, 2.4].flatMap((z) => [
          box(2.88, 0.065, 0.31, "#c99a6c", { pos: [x, 3.21, z] }),
          box(2.82, 0.021, 0.26, white, { pos: [x, 3.17, z] }),
          box(2.86, 0.013, 0.32, "#ba9679", { pos: [x, 3.2, z] }),
        ]),
      ]),
    ]);
  }, [tone, low]);

  const clutter = useMemo(
    () =>
      merge([
        mergeAt(headphonesGeo(), AT_HEADPHONES),
        mergeAt(
          monitorStickiesGeo(),
          STICKY_MONITORS.map((i) => ({ p: AT_MONITOR[i]!.p, r: AT_MONITOR[i]!.r })),
        ),
        // みんなの 机の くらし（写真立て・ペン立て・付せんの たば・小さな 植木）
        ...DESK_LIFE.map(({ kind, p, r }) => mergeAt(deskLifeGeo(kind), [{ p, r }])),
      ]),
    [],
  );

  return (
    <>
      <hemisphereLight args={tone.hemi} />
      <directionalLight position={tone.sun.pos} intensity={tone.sun.power} color={tone.sun.color} />
      <directionalLight position={[3, 2, -4]} intensity={0.55} color="#e3efff" />
      <color attach="background" args={[tone.bg]} />
      <mesh geometry={geo} material={FLAT} />
      <mesh geometry={lightStrips} raycast={() => null}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      {/* 寄せ木の 床と、部屋の 光（窓から ななめに さす 日・かべに おりる 明かり・すみの かげ。1回で 描く） */}
      <OfficeDesign room="office" evening={evening} />
      <RoomLight
        patches={roomLight.patches}
        window={OFFICE_WINDOW}
        sun={roomLight.sun}
        shades={OFFICE_SHADES}
      />
      {roomLight.rays && (
        <>
          <SunRays rays={roomLight.rays} color={tone.beam!.color} strength={tone.beam!.rays} />
          <Falling
            kind="dust"
            center={[-3.6, 0.3, 0]}
            box={[6.4, 2.2, 8.4]}
            count={46}
            opacity={0.7}
          />
        </>
      )}
      {/* 机の島・引き出し・ソファ・棚・福利厚生コーナーのやわらかい接地影 */}
      <FloorShade low={low} />

      <mesh geometry={clutter} material={FLAT} />
      <ScreenBank items={SCREENS} />
      <WalkSurface size={[14, 10]} center={[0, 0]} />

      {/* 窓の 外（晴れの 日は bg-sky-clouds.webp の青空とふわふわ雲。くもり・雨は 灰色の 雲） */}
      {tone.sky ? (
        <Suspense
          fallback={
            <mesh position={[-7.16, 1.85, 0]} rotation={[0, Math.PI / 2, 0]}>
              <planeGeometry args={[10.4, 2.05]} />
              <meshBasicMaterial color={evening ? "#ffc08a" : "#78d4ff"} />
            </mesh>
          }
        >
          <OfficeWindowSky tint={tone.sky} />
        </Suspense>
      ) : (
        <GreySky rain={skyKind === "rain"} />
      )}
      <CityView x={-7.12} w={10.4} top={2.72} bottom={0.9} tone={tone.town} />
      {skyKind === "rain" && <WindowRain />}
      {/* 季節の かざり・みんなの 台（おみやげ）・自分の 机に ふえて いく 物 */}
      <OfficeDayProps decor={day.decor} sweets={day.sweets} desk={day.desk} myDeskX={MY_DESK[0]} />

      {/* つくえの 島（手前の 列は 人が +z 側、おくの 列は -z 側）。向かい合う 机の 間に 布の 仕切り */}
      <JpMany url="office/steel-desk" at={AT_DESK} />
      {!low && <JpMany url="office/desk-panel" at={AT_SCREEN} />}
      <JpMany url="office/oa-chair" at={AT_CHAIR} />
      <Many url="home/laptop" at={AT_LAPTOP} />
      <Many url="office/monitor-arm" at={AT_MONITOR} />
      <Many url="office/keyboard" at={AT_KEYBOARD} />
      <Many url="office/mouse" at={AT_MOUSE} />
      <JpMany url="office/desk-wagon" at={AT_PEDESTAL} />
      <Many url="home/mug" at={AT_MUG} />
      <Many url="office/paper-stack" at={AT_PAPER} />
      <Many url="cafe/herb-pot" at={AT_HERB} />
      <Prop url="home/table-lamp" position={[ISLANDS[0]! - 1.9, 0.6, 0.45]} rotationY={-HALF} />

      {/*
        おくの かべ: 書類の たな（上に 技術書）・カンバン（ホワイトボードに 付せん）・CI の 大きい 画面・
        お茶の コーナー（エスプレッソマシン・ウォーターサーバー・上に 時計）・カレンダー
      */}
      <JpMany url="office/steel-bookcase" at={AT_CUPBOARD} />
      <BookRow position={[-4.7, 1.6, -4.56]} width={2.3} seed={3} />
      <KanbanBoard position={[-2.3, 0, -4.84]} />
      {/* 日程の メールでは、同じ 画面に 来週の 予定の 表を 出す（mail-parts.tsx） */}
      {stageId !== "mail" &&
        stageId !== "aoba-seiri" &&
        stageId !== "sekkei" &&
        stageId !== "ido-release" &&
        !yukyu &&
        !miseruWall &&
        !marineBoard && <CiBoard position={[-0.3, 0, -4.82]} />}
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
      <JpMany url="office/locker" at={AT_LOCKER} />
      <JpMany url="station/recycle-box" at={AT_RECYCLE} />
      <Prop url="office/shredder" position={[6.6, 0, 0.25]} rotationY={-HALF} />
      <Prop url="office/printer" position={[6.45, 0, 1.2]} rotationY={-HALF} />
      {!low && <JpMany url="office/bin" at={AT_BIN} />}

      {/* 手前の かべ: 休む 所（ソファ・ラグ）と コートかけ */}
      <JpProp url="office/sofa" position={[-4.6, 0, 4.48]} rotationY={Math.PI} />
      <Prop url="home/rug" position={[-4.6, 0, 3.55]} />
      {!low && <JpProp url="office/coat-rack" position={[4.6, 0, 4.6]} />}
      <OfficeGreens at={AT_PLANT} />
      {/* 情報セキュリティの 研修では、右の かべの 額の 絵を 外す（研修の ポスターと 同じ 所に なるため） */}
      <OfficePictures list={TOWN_ART} />
      <Many url="home/wall-art" at={security ? AT_ART.slice(0, 1) : AT_ART} />

      {/* 名前の 無い 社員（日によって いる 所が ちがう。office-day-parts.tsx の CREW）。地震の そなえでは bosai-parts.tsx */}
      {!bosai && (
        <Suspense fallback={null}>
          <OfficeCrew crew={day.crew} />
          {/* 仕事の 地図を 見る 間は、地図の 前を 歩かない */}
          {CREW[day.crew]!.stroll && !shigotoView && !shachoView && <Strolling />}
          {/* ヘンディさんと 話して いる 社員（話し中の ときだけ 出る） */}
          {testerActive && hendyState === "talking" && (
            <group position={[HENDY_DESK[0] - 0.88, 0, 1.65]} rotation={[0, 1.35, 0]}>
              <Chibi config={coworkerLook} motion="talking" expression="happy" phase={0.7} />
            </group>
          )}
        </Suspense>
      )}

      {/* エレベーターの 戸（はじめに 立つ 所の うしろ） */}
      <mesh position={[3.2, 1.1, 4.88]}>
        <boxGeometry args={[1.2, 2.2, 0.06]} />
        <meshStandardMaterial color={LIFT_DOOR} />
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
            key={
              security || security2
                ? `${stageId}-${String(secLocked)}-${sectionId}`
                : `${stageId}-${String(saiyo)}`
            }
            position={[MY_DESK[0], 0.72, MY_DESK[1] - 0.05]}
            fontText={
              security || security2 ? `${t("sec.3d.locked")}${t("sec.lock.file")}` : undefined
            }
            ppm={900}
            draw={(ctx, w, h) => {
              if (security || security2) {
                drawSecurityLaptop(ctx, w, h, secLocked, sectionId);
              } else if (stageId === "review") {
                // 自分の プルリクエスト（Changes requested の 赤い 帯と、コードの 行）
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#24292f";
                ctx.fillRect(0, 0, w, h * 0.2);
                ctx.fillStyle = "#ffffff";
                ctx.font = `800 ${h * 0.11}px ${FONT_FAMILY}`;
                ctx.fillText("PR #33", w * 0.05, h * 0.14);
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
              } else if (stageId === "skillsheet") {
                // 新しい チケットの 知らせ（SES の ステージ。docs/design/12 §6 場面1）
                ctx.fillStyle = "#f6f8fa";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#24292f";
                ctx.fillRect(0, 0, w, h * 0.2);
                ctx.fillStyle = "#ffffff";
                ctx.font = `800 ${h * 0.11}px ${FONT_FAMILY}`;
                ctx.fillText("Issues", w * 0.05, h * 0.14);
                ctx.fillStyle = "#1f883d";
                ctx.fillRect(w * 0.05, h * 0.3, w * 0.9, h * 0.22);
                ctx.fillStyle = "#ffffff";
                ctx.font = `800 ${h * 0.1}px ${FONT_FAMILY}`;
                ctx.fillText("NEW  #51", w * 0.09, h * 0.45);
                ctx.fillStyle = "#d0d7de";
                ctx.fillRect(w * 0.05, h * 0.6, w * 0.7, h * 0.06);
                ctx.fillRect(w * 0.05, h * 0.74, w * 0.5, h * 0.06);
                ctx.fillStyle = "#e25868";
                ctx.beginPath();
                ctx.arc(w * 0.9, h * 0.1, h * 0.06, 0, Math.PI * 2);
                ctx.fill();
              } else if (stageId === "aoba-kokai" || (stageId === "mail" && saiyo)) {
                // できた ページ（mail の 6月 30日 = 採用ページ ／ aoba-kokai = 予約の フォーム）
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#2f6b45";
                ctx.fillRect(0, 0, w, h * (saiyo ? 0.46 : 0.2));
                ctx.fillStyle = "#ffffff";
                ctx.font = `800 ${h * (saiyo ? 0.16 : 0.12)}px ${FONT_FAMILY}`;
                ctx.fillText("Aoba", w * 0.07, h * (saiyo ? 0.28 : 0.15));
                if (saiyo) {
                  ctx.fillStyle = "#dfeee3";
                  for (const x of [0.07, 0.38, 0.69])
                    ctx.fillRect(w * x, h * 0.56, w * 0.25, h * 0.34);
                } else {
                  for (const y of [0.29, 0.43, 0.57]) {
                    ctx.fillStyle = "#8c959f";
                    ctx.fillRect(w * 0.08, h * (y + 0.03), w * 0.16, h * 0.04);
                    ctx.fillStyle = "#e8efe4";
                    ctx.fillRect(w * 0.32, h * y, w * 0.58, h * 0.1);
                  }
                  ctx.fillStyle = "#2f6b45";
                  ctx.fillRect(w * 0.32, h * 0.76, w * 0.36, h * 0.13);
                }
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
              } else if (stageId === "aoba-miseru") {
                // 作りかけの ページ（いちばん 上の 大きい 絵と、下の 四角。まだ 色が 無い）
                ctx.fillStyle = "#eceef1";
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = "#6b7280";
                ctx.fillRect(0, 0, w, h * 0.46);
                ctx.fillStyle = "#ffffff";
                ctx.font = `800 ${h * 0.16}px ${FONT_FAMILY}`;
                ctx.fillText("Aoba", w * 0.07, h * 0.28);
                for (const x of [0.07, 0.38, 0.69])
                  ctx.fillRect(w * x, h * 0.56, w * 0.25, h * 0.34);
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
      {stageId === "aoba-seiri" && <SeiriScreen />}
      {miseruWall && <MiseruWall />}
      <MiseruKeepsake />
      <TakiWallMap />
      {hendyAtMap && <HendyAtMap />}
      <ShigotoWallMap />
      {hendyAtShigoto && <HendyAtShigotoMap />}
      {/* 朝礼: りささん・奥田さんも ヘンディさんの となりで 話す */}
      <ChoreiPeople />
      {stageId === "ido-release" && <ReleaseScreen />}
      {stageId === "sekkei" && sectionId !== "s01-hyo" && <SekkeiScreen />}
      {marineBoard && <MarineScreen kind={marineBoard} />}
      {security && <SecurityParts />}
      {security2 && <Security2Parts />}
      {bosai && <BosaiParts />}
      {stageId === "kyuryo" && <KyuryoParts />}
      <KurashiOfficeParts />
      <OfficeManga />
      {stageId === "keihi" && <KeihiParts />}
      {stageId === "kenshin" && <KenshinOfficeParts />}
      {stageId === "irai" && <IraiParts />}
      {stageId === "ticket" && <TicketParts />}
      {kintai && <KintaiParts />}
      {yukyu && <YukyuParts />}
      {stageId === "kisha" && <KishaOfficeParts hendy={HENDY_DESK} />}
      <Ready />
    </>
  );
}

/** 話す 場面の カメラは 通路の すぐ 横に 来る。画面の はしに 顔が 大きく 映らない ように、早めに 隠す（m）。 */
const STROLL_TOO_CLOSE = 3.6;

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
    hideNearCamera(g, s.camera, STROLL_TOO_CLOSE);
  });
  return (
    <group ref={ref} position={path[0]}>
      <Chibi config={look} motion="walk" holding="coffee" />
    </group>
  );
}

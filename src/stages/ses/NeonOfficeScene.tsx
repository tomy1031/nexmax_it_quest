import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Billboard } from "@react-three/drei";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, glowMaterial, merge } from "@/factory/kit";
import { JpProp } from "@/factory/jp-props";
import { Clouds, Prop } from "@/factory/props";
import { HighriseView } from "@/factory/office-design";
import { Falling, SunRays } from "@/factory/atmosphere";
import {
  ceilingLight,
  glassSheen,
  pool,
  raysOf,
  RoomLight,
  sunOn,
  wallLight,
  type Shade,
  type SunWindow,
} from "@/factory/room-light";
import { HIGH_SUN, NEON_WASH, NeonDaylight, HighSky } from "@/stages/ses/neon-light";
import { LaptopScreen } from "@/factory/small-parts";
import { playSfx } from "@/lib/audio";
import { useGame, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { MangaBook, mangaShot, useMangaFx } from "@/stages/manga-book";
import { useListenTalk } from "@/lib/listening/stage-store";
import { usePlay } from "@/stages/play-store";
import { cineShot, useCinematic, writeShot, type CineKey } from "@/stages/ses/cinematic";
import { ElevatorOverlay } from "@/stages/ses/ElevatorOverlay";
import { cityGeometry } from "@/stages/ses/neon-parts";
import { NyukanshoNeck, usePassLost } from "@/stages/ses/nyukansho";
import {
  CHAIR_Z,
  CLOCK,
  DESIGN_MONITOR,
  DESK_Z,
  DOOR_H,
  DOOR_W,
  DOOR_WALK,
  DOOR_X,
  drawBoardScribble,
  drawDesignDiagram,
  drawPassStopped,
  drawLockerNo,
  drawNda,
  drawOfficeLaptop,
  drawRules,
  drawShelfSpines,
  drawShops,
  drawWallClock,
  HALL_WALK,
  HALLWAY,
  laptopAt,
  LOCKER,
  LOCKER_Z,
  MY_LOCKER_COL,
  MY_X,
  myLockerCenter,
  NDA,
  NDA_H,
  NDA_W,
  OFFICE,
  OFFICE_BLOCKS,
  OFFICE_H,
  officeGeometry,
  officeLightsGeometry,
  OKUDA_X,
  READER,
  ROOM_WALK,
  RULE_H,
  RULE_W,
  RULE_Y,
  RULE_Z,
  SEAT_STAND_Z,
  SHELF,
  SIDE_GLASS,
  TABLE,
  WHITEBOARD,
} from "@/stages/ses/office30-parts";
import { haradaLook, kimuraLook, okudaLook, speaking } from "@/stages/ses/ses-people";
import { drawRuby } from "@/factory/text-canvas";
import { carpetFloor, stoneFloor, WallPicture } from "@/factory/room-finish";
import { Surface } from "@/stages/travel-art/surfaces";
import { Walker, type Route } from "@/stages/ses/walker";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { useLayout, type Shot, type V3 } from "@/three/layout";
import { placePlayer } from "@/three/player";

/**
 * ネオンモール 本社 30階の オフィス（docs/design/13_はじめての日.md §6 場面4・5、§11 neon-office）。
 * おくの かべ（-z）は 大きい 窓で、下に 小さく 大阪の 町（面接の 会議室と 同じ 町）。手前の かべの 左に 入口の ドア、外は ろうか。
 *
 * 台本との 約束（§11 の 名前の まま）:
 *   始まる 所: door-out（ドアの 外の ろうか）。場面5から 始めた ときは、ドアは 開いて いて、窓の 前に 立つ（同じ 名前の まま 置く 所を 変える）
 *   押せる 物: door（ドアの 横の カードを 読む 機械）・nda（約束の 紙）・locker（自分の ロッカー 3番）・my-pc（自分の パソコン）・shelf（資料の 棚）
 *   アップ: door・window（動く）・rule-monitor・nda・locker・okuda-pc・clock・shelf（動く）
 *   すわる 所: my-seat（立つ ときは my-seat-stand）
 *   演出（fx）: door-open（V7）・window-view（V8）・kimura-come・rule-1〜3（V10）・sign（V11）・
 *              phone-in・phone-out（V12）・okuda-lock（V13）・my-lock・
 *              shelf-pan（V14。棚の 前に 立ち、カメラが 棚を 左から 右へ）・my-unlock（資料を 読む 前に 自分の 画面を 開く）・
 *              clock-18（V16。壁の 時計が 18:00）・kimura-bye（木村さんが ロッカーの 近くへ 来る）・elevator-down（30 から 1 へ）
 *              kimura-come（木村さんと 原田部長が 2人で 来る）・harada-go（原田部長が 会議へ 行く）・
 *   居る 人: okuda（ビジネスカジュアル。入館証）・kimura（はじめは 窓の 横の ホワイトボードの 前）
 * 場面6・7から 始めた ときは、奥田さんは 自分の 席に すわって いて、木村さんは ルールの モニターの 横に いる。
 * 自分の 画面は、場面6から なら ロックした まま（場面5の おわりの 形）、場面7から なら 開いて いる。
 *
 * 「SES：社員食堂」（shokudo の 場面1。docs/design/19_案件の構成.md §2-3）でも 使う。その ときは 昼の 前（時計は 11:55 →
 * fx clock-12 で 12:00）で、奥田さんは 自分の 席・木村さんは モニターの 横・自分の 画面は 開いて いる。
 * ドアは 部屋の 中から 押す（ロックより 先に 押すと「不正解」）。自分が ロックすると 奥田さんが 立って ドアの 前へ 行く。
 * fx elevator-up で 30 から 32（社員食堂）へ。
 * 次の ステージ「仕様書の とおりに 作る」（shiyosho。docs/design/19_案件の構成.md §9・§10）も この 部屋を 使う:
 *   場面1（s01-ticket）は ドアの 外から（画面は きのうの まま ロック）。ドアが 開くと、自分の 席の うしろへ 入る。場面2からは 部屋の 中。
 *   奥田さんは はじめから 自分の 席、木村さんは ルールの モニターの 横。
 *   演出（fx）: shops-an（窓の 横の モニターに 2つの 数え方）・shops-mismatch・shops-match（同じ 所に 2つの 店の レシート）・shops-off。アップ: design-monitor。
 * 「SES：カードが ない！」（card。docs/design/19_案件の構成.md §13）の 場面1〜3も この 部屋の ろうか:
 *   始まりは ろうか（door-out）。奥田さんも ろうか、木村さんは ドアの 内がわ。ドアは 開かない。首の 入館証は 無い（usePassLost）。
 *   アップ: my-chest（自分の 胸）・pass-screen（停止の 画面）。
 *   演出（fx）: door-ng・pass-check・okuda-away（飲み物を 買いに 行く）・okuda-come（もどって 来る）・okuda-phone・kimura-out・card-stop・elevator-up。
 */

const HALF = Math.PI / 2;
/** 部屋の タイルカーペット（机の 島は ミント）と、ろうかの 石の 床。 */
const FLOOR: [number, number, number, number] = [
  OFFICE.minX,
  OFFICE.minZ,
  OFFICE.maxX,
  OFFICE.maxZ,
];
const floor = carpetFloor(FLOOR, {
  a: "#d9cbb6",
  b: "#cfbfa8",
  lamps: [
    [-1.6, 0.2],
    [1.6, -1.6],
    [3.6, 1.6],
    [-3.6, -1.8],
  ],
  marks: (ctx) => {
    ctx.fillStyle = "#8fbfb4";
    ctx.fillRect(-3.7, -1.2, 4.2, 3.2);
    ctx.fillStyle = "#a6d0c6";
    for (let x = 0; x < 8; x += 1)
      for (let z = 0; z < 6; z += 1)
        if ((x + z) % 2) ctx.fillRect(-3.6 + x * 0.5, -1.1 + z * 0.5, 0.5, 0.5);
    ctx.strokeStyle = "#5f978c";
    ctx.lineWidth = 0.05;
    ctx.strokeRect(-3.62, -1.12, 4.04, 3.04);
  },
});
const HALL_FLOOR: [number, number, number, number] = [
  HALLWAY.minX,
  OFFICE.maxZ,
  HALLWAY.maxX,
  HALLWAY.maxZ,
];
const hallFloor = stoneFloor(HALL_FLOOR, {
  a: "#f1e8da",
  b: "#e6dac8",
  step: 0.6,
  lamps: [[-4.2, 5.3]],
});
/** 30階の 大きい 窓と、床・机に ななめに さす 日（入口の ドアから まっすぐ 見える）。 */
const WINDOW: SunWindow = {
  wall: "z",
  at: OFFICE.minZ - 0.02,
  from: OFFICE.minX,
  to: OFFICE.maxX,
  bottom: 0.46,
  top: 2.46,
  bar: [0, 1.5, 0.045],
};
const RAYS = raysOf(WINDOW, HIGH_SUN, 0.95);
const SHADES: Shade[] = [
  [OKUDA_X - 0.6, DESK_Z - 0.36, MY_X + 0.6, DESK_Z + 0.36, 0.7],
  [
    TABLE.x - TABLE.w / 2,
    TABLE.z - TABLE.d / 2,
    TABLE.x + TABLE.w / 2,
    TABLE.z + TABLE.d / 2,
    TABLE.y - 0.03,
  ],
];
const LIGHT = [
  sunOn(OFFICE.minX, OFFICE.minZ, OFFICE.maxX, OFFICE.maxZ, 0.014, {
    k: 0.72,
    base: -0.12,
    edge: 0.12,
  }),
  sunOn(
    TABLE.x - TABLE.w / 2,
    TABLE.z - TABLE.d / 2,
    TABLE.x + TABLE.w / 2,
    TABLE.z + TABLE.d / 2,
    TABLE.y + 0.0012,
  ),
  // 天井（部屋と ろうか）
  ceilingLight(OFFICE.minX, OFFICE.minZ, OFFICE.maxX, OFFICE.maxZ, OFFICE_H - 0.008, 0.12),
  ceilingLight(HALLWAY.minX, HALLWAY.minZ, HALLWAY.maxX, HALLWAY.maxZ, OFFICE_H - 0.008, 0.1),
  // 机と 棚の 足もとの かげ
  pool([(MY_X + OKUDA_X) / 2, 0.016, DESK_Z], 1.75, 0.85, -0.3),
  pool([SHELF.x + 0.1, 0.016, (SHELF.minZ + SHELF.maxZ) / 2], 0.8, 3.9, -0.3),
  wallLight("x", OFFICE.maxX, OFFICE.minZ, OFFICE.maxZ, 0.96, OFFICE_H, -1, {
    ...NEON_WASH,
    foot: 0,
    lift: 0.045,
  }),
  wallLight("x", OFFICE.minX, OFFICE.minZ, OFFICE.maxZ, 0.96, OFFICE_H, 1, {
    ...NEON_WASH,
    foot: 0,
  }),
  wallLight("z", OFFICE.maxZ, DOOR_X + 0.6, OFFICE.maxX, 0.96, OFFICE_H, -1, {
    ...NEON_WASH,
    foot: 0,
  }),
  glassSheen("z", OFFICE.minZ - 0.05, OFFICE.minX, OFFICE.maxX, 0.46, 2.46, 1, 0.15),
  // ろうか: 床の つや・かべに おりる 明かり・ドアの 前の 明かり
  sunOn(HALLWAY.minX, HALLWAY.minZ, HALLWAY.maxX, HALLWAY.maxZ, 0.014, {
    k: 0,
    base: -0.04,
    edge: 0.14,
    gloss: 0.3,
  }),
  wallLight("z", HALLWAY.minZ, DOOR_X + 0.62, HALLWAY.maxX, 0.96, OFFICE_H, 1, {
    ...NEON_WASH,
    foot: 0,
    glow: 0.2,
  }),
  wallLight("x", HALLWAY.maxX, HALLWAY.minZ, HALLWAY.maxZ, 0.96, OFFICE_H, -1, {
    ...NEON_WASH,
    foot: 0,
  }),
  wallLight("x", HALLWAY.minX, HALLWAY.minZ, HALLWAY.maxZ, 0.96, OFFICE_H, 1, {
    ...NEON_WASH,
    foot: 0,
  }),
  pool([DOOR_X, OFFICE_H - 0.012, 5.3], 1.6, 0.95, 0.14, "#fff0d8", "down"),
  pool([DOOR_X, 0.016, 5.1], 1.5, 0.95, 0.2, "#ffedd0"),
  pool([DOOR_X + 1.78, 2.05, HALLWAY.minZ + 0.034], 0.75, 0.75, 0.2, "#ffe4b4", "z+"),
];
const DOOR_OUT: V3 = [DOOR_X, 0, 5.5];
/** 窓の 前（自分・奥田さん）。 */
const ME_WINDOW: V3 = [0.4, 0, -2.85];
const OKUDA_OUT: [number, number] = [DOOR_X - 0.9, 5.3];
const OKUDA_WINDOW: [number, number] = [-0.6, -2.7];
/** 木村さん: はじめは ホワイトボードの 前 → 窓の 前で あいさつ → ルールの モニターの 横。 */
const KIMURA_BOARD: [number, number] = [4.3, -2.2];
const KIMURA_GREET: [number, number] = [1.7, -2.3];
/** 原田部長: 木村さんと 2人で あいさつに 来て（どちらに 先に あいさつするかを 学生が 選ぶ）、会議へ 行く（docs/design/24 §12-3）。 */
const HARADA_FROM: [number, number] = [4.6, -1.3];
const HARADA_GREET: [number, number] = [0.85, -0.95];
/** 朝の ミーティング（shiyosho）: 奥田さんと 自分の いすの 後ろに 来て 話す。 */
const KIMURA_ASA_FROM: [number, number] = [-0.35, 1.6];
const KIMURA_ASA: [number, number] = [(OKUDA_X + MY_X) / 2, SEAT_STAND_Z + 0.05];
const KIMURA_FUTARI: [number, number] = [1.65, -1.25];
const HARADA_OUT: [number, number][] = [
  [0.35, 0.4],
  [0.3, 2.2],
  [DOOR_X, 2.9],
  [DOOR_X, 5.0],
];
const KIMURA_RULE: [number, number] = [5.15, 1.55];
/** カードが ない！: 木村さんは ドアの 内がわで 待ち、ドアが 開くと ろうかへ 出る。 */
const KIMURA_DOOR_IN: [number, number] = [DOOR_X + 0.6, 2.9];
/** カードが ない！: 奥田さんが 飲み物を 買いに 行く 方（ろうかの 右の はし。ここで 見えなく なる）。 */
const OKUDA_AWAY: [number, number] = [DOOR_X + 1.55, 5.95];
const KIMURA_HALL: [number, number] = [DOOR_X + 1.0, 5.35];
/** カードが ない！: ドアの 前で 自分の 胸を 見る 所。 */
const CHEST_AT: [number, number] = [DOOR_X + 0.7, 5.25];
/** 停止の 画面（カードを 読む 機械の 上）。 */
const PASS_SCREEN: V3 = [READER[0], READER[1] + 0.47, READER[2] + 0.015];

/** 奥田さんが 貸して くれる まんが（自分の パソコンの 横）。 */
const MANGA_AT: V3 = [MY_X + 0.38, laptopAt(MY_X)[1] + 0.002, DESK_Z + 0.16];

const MY_LOCKER = myLockerCenter();
/** 自分の パソコンの 目印の 高さ。 */
const LAPTOP_TOP = 1.0;
const LOCKER_STAND: [number, number] = [MY_LOCKER[0], OFFICE.maxZ - 0.95];
/** 帰りの あいさつの とき、木村さんが 立つ 所（ロッカーの 前の 少し 部屋の 中）。 */
const KIMURA_BYE: [number, number] = [MY_LOCKER[0] + 1.3, OFFICE.maxZ - 1.6];

/** V14: 棚の 前に 立つ 所と、カメラが 棚を 左（窓の 方）から 右（入口の 方）へ 動いて、さいごに 棚 全体を 見せる 動き。 */
const SHELF_FRONT: V3 = [SHELF.x + 1.1, 0, -0.5];
const SHELF_PAN: CineKey[] = [
  { t: 0, pos: [SHELF.x + 2.3, 1.5, -2.9], look: [SHELF.x, 1.2, -3.1], fov: 52 },
  { t: 0.5, pos: [SHELF.x + 2.3, 1.5, -2.9], look: [SHELF.x, 1.2, -3.0], fov: 52 },
  { t: 3.2, pos: [SHELF.x + 2.3, 1.5, 1.6], look: [SHELF.x, 1.2, 1.9], fov: 52 },
  { t: 4.8, pos: [SHELF.x + 5.0, 1.75, -1.8], look: [SHELF.x, 1.05, -0.45], fov: 66 },
];

/**
 * V8: ドアの 所から 部屋の 中と 窓を 見て、窓へ 近づき、下の 町を 見下ろして から、遠くの 山の 方へ 上げる。
 * さいごの 形は、ふだんの アップ window と 同じ。
 */
const WINDOW_SHOT: Shot = { pos: [1.9, 1.6, -1.7], look: [3.0, -3.5, -12], fov: 55 };
const WINDOW_VIEW: CineKey[] = [
  { t: 0, pos: [-3.9, 1.75, 3.3], look: [0.5, 1.1, -4], fov: 55 },
  { t: 0.6, pos: [-3.9, 1.75, 3.3], look: [0.5, 1.0, -4], fov: 55 },
  { t: 3.0, pos: [1.6, 1.65, -2.2], look: [2.0, -6.0, -10], fov: 55 },
  { t: 4.6, pos: WINDOW_SHOT.pos, look: WINDOW_SHOT.look, fov: 55 },
];

/** ドアの アップの さいごの 形（ドアと カードを 読む 機械）。 */
const DOOR_SHOT: Shot = {
  pos: [DOOR_X + 1.55, 1.85, 6.2],
  look: [DOOR_X + 0.2, 0.95, OFFICE.maxZ],
  fov: 64,
};
/** はじめの 見せ場: ガラスの ドアごしに 30階の 窓と 町を 見て、ドアの 前まで 下がる。 */
const DOOR_OPENING: CineKey[] = [
  { t: 0, pos: [DOOR_X - 0.22, 1.55, 4.42], look: [DOOR_X + 3.4, 0.7, -4], fov: 60 },
  { t: 2.4, pos: [DOOR_X - 0.18, 1.6, 4.55], look: [DOOR_X + 3.1, 0.75, -4], fov: 58 },
  { t: 4.6, pos: DOOR_SHOT.pos, look: DOOR_SHOT.look, fov: DOOR_SHOT.fov },
];

/** カメラが 出ない 範囲（ろうかに いる 間と、部屋に 入った あと）。 */
const HALL_BOUNDS = {
  minX: HALLWAY.minX + 0.15,
  maxX: HALLWAY.maxX - 0.15,
  minZ: OFFICE.maxZ + 0.35,
  maxZ: HALLWAY.maxZ - 0.15,
  maxY: OFFICE_H - 0.15,
};
const ROOM_BOUNDS = {
  minX: OFFICE.minX + 0.15,
  maxX: OFFICE.maxX - 0.15,
  minZ: OFFICE.minZ + 0.2,
  maxZ: OFFICE.maxZ - 0.15,
  maxY: OFFICE_H - 0.15,
};

function yawTo(from: [number, number], to: [number, number]): number {
  return Math.atan2(to[0] - from[0], to[1] - from[1]);
}

type Anim = { kind: "in" | "out"; t0: number } | null;

/** 植木（窓の 両はし・ろうか・手前の かべぎわ）。 */
const GREENS: GreenAt[] = [
  { p: [OFFICE.minX + 0.9, 0, OFFICE.minZ + 0.5], kind: "leafy" },
  { p: [OFFICE.maxX - 0.5, 0, 3.4], kind: "palm" },
  { p: [HALLWAY.maxX - 0.5, 0, HALLWAY.maxZ - 0.4], kind: "leafy" },
  { p: [2.6, 0, OFFICE.maxZ - 0.5], kind: "tree" },
];

export function NeonOfficeScene() {
  // 場面5から（とちゅうから）始めた ときは、もう 部屋の 中に いる
  const [startSection] = useState(() => usePlay.getState().sectionId);
  // 社員食堂の ステージ（昼の 前。docs/design/19_案件の構成.md §2-3）
  const [lunch] = useState(() => usePlay.getState().stageId === "shokudo");
  // 仕様書の とおりに 作る（はじめての 日の 次の 日）
  const [shiyosho] = useState(() => usePlay.getState().stageId === "shiyosho");
  // カードが ない！（場面1〜3は ドアの 外の ろうか）
  const [lost] = useState(() => usePlay.getState().stageId === "card");
  const inside =
    !lost && (lunch || (shiyosho ? startSection !== "s01-ticket" : startSection !== "s04-mado"));
  // 場面6・7から 始めた ときは、ルールの 話が おわって いる（奥田さんは 席・木村さんは モニターの 横）
  const late =
    lunch || shiyosho || lost || startSection === "s06-shiryo" || startSection === "s07-kaeru";
  const sectionId = usePlay((s) => s.sectionId);
  const shots = useMemo<Record<string, Shot>>(
    () => ({
      door: inside ? DOOR_SHOT : cineShot(DOOR_OPENING),
      window: { pos: [...WINDOW_SHOT.pos], look: [...WINDOW_SHOT.look], fov: WINDOW_SHOT.fov },
      // あいさつに 来た 2人（自分の 横から 見る）
      futari: {
        pos: [1.3, 1.5, -3.3],
        look: [1.61, 1.08, -1.1],
        fov: 50,
        tall: { pos: [1.25, 1.6, -3.75], look: [1.25, 0.75, -1.1], fov: 66 },
      },
      "rule-monitor": {
        pos: [2.5, 1.65, RULE_Z + 0.25],
        look: [OFFICE.maxX, 1.5, RULE_Z],
        fov: 50,
      },
      nda: { pos: [NDA[0] - 0.42, 1.3, NDA[2]], look: [NDA[0] + 0.03, TABLE.y, NDA[2]], fov: 40 },
      locker: {
        pos: [MY_LOCKER[0] + 1.1, 1.65, 1.5],
        look: [MY_LOCKER[0], 1.15, OFFICE.maxZ],
        fov: 52,
      },
      "okuda-pc": { pos: [-1.6, 1.95, 2.05], look: [-1.7, 0.78, DESK_Z - 0.1], fov: 44 },
      // 奥田さんの 顔（机の 向こうから。下の 半分に 答える 欄が 出る）
      "okuda-kao": {
        pos: [OKUDA_X + 0.25, 1.45, DESK_Z - 1.0],
        look: [OKUDA_X + 0.1, 0.5, CHAIR_Z],
        fov: 52,
        tall: {
          pos: [OKUDA_X + 0.25, 1.45, DESK_Z - 1.0],
          look: [OKUDA_X, 0.68, CHAIR_Z],
          fov: 62,
        },
      },
      clock: { pos: [CLOCK[0] - 0.3, 1.6, 1.6], look: CLOCK, fov: 40 },
      shelf: cineShot(SHELF_PAN),
      "design-monitor": {
        pos: [DESIGN_MONITOR[0] - 0.2, 1.5, DESIGN_MONITOR[2] + 1.75],
        look: [DESIGN_MONITOR[0], 1.38, DESIGN_MONITOR[2]],
        fov: 42,
      },
      "my-chest": {
        pos: [CHEST_AT[0] + 0.1, 0.62, CHEST_AT[1] - 0.88],
        look: [CHEST_AT[0], 0.45, CHEST_AT[1]],
        fov: 44,
      },
      "manga-kashi": mangaShot(MANGA_AT),
      "pass-screen": {
        pos: [PASS_SCREEN[0] - 0.25, PASS_SCREEN[1] - 0.05, PASS_SCREEN[2] + 0.75],
        look: [PASS_SCREEN[0], PASS_SCREEN[1] - 0.12, PASS_SCREEN[2]],
        fov: 46,
      },
    }),
    [inside],
  );
  useSceneLayout({
    anchors: {
      "door-out": inside ? { pos: ME_WINDOW, yaw: Math.PI } : { pos: DOOR_OUT, yaw: Math.PI },
      "my-seat": { pos: [MY_X, 0, CHAIR_Z], yaw: Math.PI },
      "my-seat-stand": { pos: [MY_X, 0, SEAT_STAND_Z], yaw: Math.PI },
    },
    walk: inside ? [ROOM_WALK, HALL_WALK, DOOR_WALK] : [HALL_WALK],
    blocks: OFFICE_BLOCKS,
    shots,
    targets: {
      door: [READER[0], READER[1] + 0.15, READER[2]],
      window: [0.5, 1.4, OFFICE.minZ],
      futari: [HARADA_GREET[0], 1.5, HARADA_GREET[1]],
      "rule-monitor": [OFFICE.maxX - 0.1, RULE_Y + 0.4, RULE_Z],
      nda: [NDA[0], NDA[1] + 0.05, NDA[2]],
      locker: [MY_LOCKER[0], MY_LOCKER[1] + 0.2, MY_LOCKER[2] - 0.05],
      "my-pc": [MY_X, LAPTOP_TOP, DESK_Z - 0.05],
      shelf: [SHELF.x + 0.25, 1.4, -0.5],
      clock: CLOCK,
      "design-monitor": [DESIGN_MONITOR[0], 1.4, DESIGN_MONITOR[2] + 0.05],
    },
    camera: { mode: "follow", distance: 3.4, height: 2.3 },
    bounds: inside ? ROOM_BOUNDS : HALL_BOUNDS,
    showPlayer: true,
  });

  const manga = useMangaFx();
  const playCine = useCinematic(shots);
  const line = usePlay((s) => s.line);
  const okudaHeard = useListenTalk("okuda");
  const kimuraHeard = useListenTalk("kimura");
  const waiting = usePlay((s) => s.waitingFor);
  const low = useSettings((s) => s.quality) === "low";
  const name = useGame((s) => s.profile.name.trim() || s.profile.nickname.trim());

  const [doorOpen, setDoorOpen] = useState(inside);
  const [lit, setLit] = useState(0);
  const [sign, setSign] = useState(0);
  const signT0 = useRef<number | null>(null);
  const [myLocked, setMyLocked] = useState(
    lost || (shiyosho ? startSection === "s01-ticket" : startSection === "s06-shiryo"),
  );
  // 窓の 横の モニター（ふだんは 設計の 図。shiyosho の 場面5・6で 2つの 店の レシート）
  const [shops, setShops] = useState<"off" | "mismatch" | "match" | "an">("off");
  const [okudaLocked, setOkudaLocked] = useState(false);
  const [okudaSeated, setOkudaSeated] = useState(late && !lost);
  // カードが ない！: 気づいた ときは 1人（奥田さんは 飲み物を 買いに 行って いる）
  const [okudaAway, setOkudaAway] = useState(lost && startSection === "s02-dou");
  // カードが ない！: 機械の 光（ng = ドアが 開かない・stopped = 停止）
  const [reader, setReader] = useState<"idle" | "ng" | "stopped">(
    lost && startSection === "s03-kiroku" ? "stopped" : "idle",
  );
  // エレベーター（帰りは 30 から 1 へ。社員食堂へは 30 から 32 へ）
  const [lift, setLift] = useState<{ from: number; to: number } | null>(null);
  const [okudaRoute, setOkudaRoute] = useState<Route>({ key: 0, pts: [], face: Math.PI });
  const [kimuraRoute, setKimuraRoute] = useState<Route>({
    key: 0,
    pts: [],
    face: lost
      ? 0
      : late
        ? -HALF
        : inside
          ? yawTo(KIMURA_GREET, [ME_WINDOW[0], ME_WINDOW[2]])
          : HALF,
  });
  const [haradaRoute, setHaradaRoute] = useState<Route | null>(null);
  const lockerAnim = useRef<Anim>(null);
  // 時計の 時刻（はじめは 9時。場面7の clock-18 で 18時）
  const [clock, setClock] = useState<[number, number]>(lunch ? [11, 55] : lost ? [12, 55] : [9, 0]);

  // ドアが 開いて いる 間だけ、ろうかと 部屋が つながる
  useEffect(() => {
    useLayout.setState({ walk: doorOpen ? [ROOM_WALK, HALL_WALK, DOOR_WALK] : [HALL_WALK] });
  }, [doorOpen]);

  const timers = useRef<number[]>([]);
  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  // カードが ない！: この 場面の 間は、首に 入館証が 無い（ひもと 開いた 金具だけ）
  useEffect(() => {
    if (lost) usePassLost.setState({ lost: true });
  }, [lost]);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "door-open" && shiyosho) {
          setKimuraRoute((r) => ({ key: r.key + 1, pts: [KIMURA_ASA], face: Math.PI }));
          // 2日目の 朝: 奥田さんは もう 席。ドアが 開くと、自分の 席の うしろへ 入る
          playSfx("pi");
          setDoorOpen(true);
          later(900, () => {
            placePlayer(MY_X, SEAT_STAND_Z, Math.PI);
            useLayout.setState({ bounds: ROOM_BOUNDS });
          });
          return;
        }
        if (id === "shops-mismatch" || id === "shops-match") {
          setShops(id === "shops-match" ? "match" : "mismatch");
          playSfx(id === "shops-match" ? "ok" : "click");
        }
        if (id === "shops-an") setShops("an");
        if (id === "shops-off") setShops("off");
        if (id === "door-open") {
          playSfx("pi");
          setDoorOpen(true);
          setOkudaRoute((r) => ({
            key: r.key + 1,
            pts: [
              [DOOR_X, 4.7],
              [DOOR_X, 3.0],
            ],
            face: Math.PI,
          }));
        }
        if (id === "window-view") {
          placePlayer(ME_WINDOW[0], ME_WINDOW[2], Math.PI);
          // ここからは 部屋の 中（カメラが ろうかの かべの 外に 出ない）
          useLayout.setState({ bounds: ROOM_BOUNDS });
          // カメラが 窓へ 動く 間に、奥田さんも 窓の 前へ（歩く 間を 省く）
          setOkudaRoute((r) => ({ key: r.key + 1, start: OKUDA_WINDOW, pts: [], face: Math.PI }));
          playCine("window", WINDOW_VIEW);
        }
        if (id === "harada-go")
          setHaradaRoute((r) => ({
            key: (r?.key ?? 0) + 1,
            pts: HARADA_OUT,
            face: 0,
            onEnd: () => setHaradaRoute(null),
          }));
        if (id === "kimura-come") {
          // 自分も 奥田さんも、来た 2人の 方を 向く
          placePlayer(ME_WINDOW[0], ME_WINDOW[2], yawTo([ME_WINDOW[0], ME_WINDOW[2]], [1.3, -1.8]));
          setOkudaRoute((r) => ({
            key: r.key + 1,
            pts: [],
            face: yawTo(OKUDA_WINDOW, HARADA_GREET),
          }));
          setHaradaRoute({
            key: 1,
            pts: [HARADA_GREET],
            face: yawTo(HARADA_GREET, [ME_WINDOW[0], ME_WINDOW[2]]),
          });
          setKimuraRoute((r) => ({
            key: r.key + 1,
            pts: [KIMURA_FUTARI],
            face: yawTo(KIMURA_FUTARI, [ME_WINDOW[0], ME_WINDOW[2]]),
          }));
        }
        if (id === "rule-1") {
          setLit(1);
          setKimuraRoute((r) => ({
            key: r.key + 1,
            pts: [[3.2, -0.8], KIMURA_RULE],
            face: -HALF,
          }));
        }
        if (id === "rule-2") setLit(2);
        if (id === "rule-3") {
          setLit(3);
          // カメラが モニターを 見て いる 間に、奥田さんも 自分の 席に すわる
          setOkudaSeated(true);
        }
        if (id === "sign") {
          signT0.current = performance.now();
          playSfx("page");
        }
        if (id === "phone-in" || id === "phone-out") {
          lockerAnim.current = { kind: id === "phone-in" ? "in" : "out", t0: performance.now() };
          playSfx("click");
        }
        if (id === "okuda-lock") {
          setOkudaLocked(true);
          playSfx("click");
        }
        if (id === "my-lock") {
          setMyLocked(true);
          playSfx("click");
          if (lunch) {
            // 社員食堂へ: 奥田さんも 立って、ドアの 前で 待つ
            setOkudaSeated(false);
            setOkudaRoute((r) => ({
              key: r.key + 1,
              start: [OKUDA_X, SEAT_STAND_Z],
              pts: [[DOOR_X + 0.6, OFFICE.maxZ - 1.0]],
              face: 0,
            }));
          }
        }
        if (id === "shelf-pan") {
          placePlayer(SHELF_FRONT[0], SHELF_FRONT[2], -HALF);
          playCine("shelf", SHELF_PAN);
        }
        if (id === "my-unlock") {
          setMyLocked(false);
          playSfx("click");
          if (shiyosho)
            setKimuraRoute((r) => ({
              key: r.key + 1,
              pts: [KIMURA_ASA_FROM, [3.2, 1.2], KIMURA_RULE],
              face: -HALF,
            }));
        }
        if (id === "clock-12") {
          setClock([12, 0]);
          playSfx("chime");
        }
        if (id === "elevator-up") setLift({ from: 30, to: 32 });
        if (id === "clock-18") {
          setClock([18, 0]);
          playSfx("chime");
        }
        if (id === "kimura-bye") {
          setKimuraRoute((r) => ({
            key: r.key + 1,
            pts: [[3.2, 1.6], KIMURA_BYE],
            face: yawTo(KIMURA_BYE, LOCKER_STAND),
          }));
        }
        if (id === "elevator-down") setLift({ from: 30, to: 1 });
        // ── カードが ない！ ──
        if (id === "door-ng") {
          // ドアが 開かない（叱る 音・ブザーは 使わない）
          playSfx("click");
          setReader("ng");
          later(1600, () => setReader((r) => (r === "ng" ? "idle" : r)));
        }
        if (id === "pass-check") placePlayer(CHEST_AT[0], CHEST_AT[1], Math.PI);
        if (id === "okuda-away")
          setOkudaRoute((r) => ({
            key: r.key + 1,
            pts: [[DOOR_X, 6.05], OKUDA_AWAY],
            face: HALF,
            onEnd: () => setOkudaAway(true),
          }));
        if (id === "okuda-come") {
          setOkudaAway(false);
          setOkudaRoute((r) => ({
            key: r.key + 1,
            start: OKUDA_AWAY,
            pts: [[DOOR_X, 6.05], OKUDA_OUT],
            face: yawTo(OKUDA_OUT, CHEST_AT),
            fast: true,
          }));
        }
        if (id === "okuda-phone") playSfx("pi");
        if (id === "kimura-out") {
          // 木村さんが 中から ドアを 開けて ろうかへ。出たら しまる
          playSfx("pi");
          setDoorOpen(true);
          setKimuraRoute((r) => ({
            key: r.key + 1,
            pts: [[DOOR_X, 3.6], [DOOR_X, 4.9], KIMURA_HALL],
            face: yawTo(KIMURA_HALL, CHEST_AT),
          }));
          later(2600, () => setDoorOpen(false));
        }
        if (id === "card-stop") {
          playSfx("click");
          setReader("stopped");
        }
      }),
    [playCine, lunch, shiyosho],
  );

  // 約束の 紙: ペンが 動く 間、名前を 少しずつ 書く（10回だけ 描きなおす）
  useFrame(() => {
    const t0 = signT0.current;
    if (t0 === null) return;
    const p = Math.min(1, (performance.now() - t0) / 1800);
    const step = Math.ceil(p * 10) / 10;
    if (step !== sign) setSign(step);
    if (p >= 1) signT0.current = null;
  });

  const room = useMemo(() => officeGeometry(), []);
  const lights = useMemo(() => officeLightsGeometry(), []);
  const city = useMemo(() => cityGeometry(), []);
  const lightMat = useMemo(() => glowMaterial("#ffffff", 1), []);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#e3f4fb",
        transparent: true,
        opacity: 0.12,
        roughness: 0.1,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [room, lights, city]) g.dispose();
      lightMat.dispose();
      glassMat.dispose();
    },
    [room, lights, city, lightMat, glassMat],
  );

  const okuda = useMemo(() => okudaLook(), []);
  const kimura = useMemo(() => kimuraLook(), []);
  const harada = useMemo(() => haradaLook(), []);
  // どちらに 先に あいさつするか（2人の どちらかを 押す）
  const futari = waiting === "click:harada";
  const okudaChest = <NyukanshoNeck config={okuda} name={t("neon.okudaName")} />;
  const pcOn = waiting === "click:my-pc" || waiting === "click:shelf";
  // ロックを 先に する 場面: 場面5は 棚、場面7は ロッカーを 先に 押すと「不正解」（自分の パソコンと 両方 押せる）
  // 社員食堂の 場面1は ドアを 先に 押すと「不正解」
  const lockFirst = lunch
    ? "door"
    : sectionId === "s05-rule"
      ? "shelf"
      : sectionId === "s07-kaeru"
        ? "locker"
        : null;
  const doorOn = waiting === "click:door" || (lockFirst === "door" && waiting === "click:my-pc");
  const shelfOn = waiting === "click:shelf" || (lockFirst === "shelf" && waiting === "click:my-pc");
  const lockerOn =
    waiting === "click:locker" || (lockFirst === "locker" && waiting === "click:my-pc");

  return (
    <>
      <NeonDaylight />
      <pointLight position={[-1.5, 2.6, 0.5]} intensity={3} distance={9} color="#fff6e8" />
      <pointLight position={[3.5, 2.6, 1.0]} intensity={2.6} distance={8} color="#ffffff" />
      <pointLight position={[-4.2, 2.6, 5.3]} intensity={3} distance={5} color="#ffffff" />
      <color attach="background" args={["#c4e7f8"]} />
      <HighSky />
      {!low && <Clouds count={8} y={22} />}

      {/* 窓の 下の 町（40m 下。かるい 画質でも 出す） */}
      <HighriseView />
      <mesh geometry={city} material={FLAT} raycast={() => null} />

      <mesh geometry={room} material={FLAT} raycast={() => null} />
      <mesh geometry={lights} material={lightMat} raycast={() => null} />
      <mesh
        position={[0, 0.12 + (OFFICE_H - 0.42) / 2, OFFICE.minZ - 0.06]}
        material={glassMat}
        raycast={() => null}
      >
        <planeGeometry args={[OFFICE.maxX - OFFICE.minX, OFFICE_H - 0.42]} />
      </mesh>
      <Surface extent={FLOOR} y={0.003} draw={floor} />
      <Surface extent={HALL_FLOOR} y={0.003} draw={hallFloor} />
      {/* 窓から さす 日・かべに おりる 明かり・ガラスと 石の つや（1回で 描く） */}
      <RoomLight patches={LIGHT} window={WINDOW} sun={HIGH_SUN} shades={SHADES} />
      <SunRays rays={RAYS} color="#ffeecb" strength={0.16} />
      <Falling kind="dust" center={[-1, 0.4, -1.6]} box={[9, 2, 4.4]} count={30} opacity={0.6} />
      {/* ろうかと 部屋の 絵 */}
      <WallPicture
        src="ui/bg-area-ses.webp"
        w={0.86}
        h={0.62}
        crop={[0.12, 0.05, 0.75]}
        position={[DOOR_X + 1.78, 1.72, OFFICE.maxZ + 0.23]}
      />
      <WallPicture
        src="ui/bg-area-deliver.webp"
        w={1.5}
        h={0.84}
        position={[3.4, 1.75, OFFICE.maxZ - 0.03]}
        yaw={Math.PI}
      />
      <WalkSurface size={[13, 11]} center={[0, 1.2]} />

      {/* 入口の ドア（V7。横に すべって 開く）と カードを 読む 機械 */}
      <SlidingDoor open={doorOpen} glass={glassMat} />
      <mesh
        position={[
          (SIDE_GLASS.x0 + SIDE_GLASS.x1) / 2,
          (SIDE_GLASS.y0 + DOOR_H) / 2,
          OFFICE.maxZ + 0.1,
        ]}
        material={glassMat}
        raycast={() => null}
      >
        <planeGeometry args={[SIDE_GLASS.x1 - SIDE_GLASS.x0, DOOR_H - SIDE_GLASS.y0]} />
      </mesh>
      {!inside && <DoorOpening shot={shots.door!} />}
      <mesh position={[READER[0], READER[1] + 0.02, READER[2] + 0.012]} raycast={() => null}>
        <planeGeometry args={[0.08, 0.08]} />
        <meshBasicMaterial
          color={doorOpen ? "#5fd38d" : reader === "idle" ? "#4fb3ff" : "#ff4d4f"}
          toneMapped={false}
        />
      </mesh>
      {/* カードが ない！: 停止の 画面（機械の 上）と「もしも」の 絵（ドアの 左の かべ） */}
      {reader === "stopped" && (
        <CanvasPanel
          width={0.42}
          height={0.27}
          ppm={700}
          position={PASS_SCREEN}
          transparent
          deps={[name]}
          fontText={`${t("card.passTitle")}${t("card.stopped")}${name}`}
          draw={(ctx, w, h) => drawPassStopped(ctx, w, h, name)}
        />
      )}
      <Interactable
        id="door"
        approach={lunch ? [DOOR_X + 0.3, OFFICE.maxZ - 0.75] : [DOOR_X + 0.7, OFFICE.maxZ + 0.75]}
        marker={[READER[0], READER[1] + 0.4, READER[2] + 0.05]}
        disabled={!doorOn}
      >
        <mesh position={[READER[0], READER[1], READER[2] + 0.05]}>
          <boxGeometry args={[0.35, 0.45, 0.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 窓の 横の モニター（設計の 図。読めない 作り物）と ホワイトボード */}
      <CanvasPanel
        width={1.04}
        height={0.62}
        ppm={420}
        position={[DESIGN_MONITOR[0], 1.4, DESIGN_MONITOR[2] + 0.035]}
        emissive
        deps={[shops]}
        fontText={
          shops === "off"
            ? ""
            : [
                t("neon.shopsTitle"),
                t("neon.halfItem"),
                t("neon.shopA"),
                t("neon.shopB"),
                t("neon.pointsN", { n: 24 }),
                t(shops === "match" ? "neon.match" : "neon.mismatch"),
              ].join("")
        }
        draw={(ctx, w, h) =>
          shops === "off" ? drawDesignDiagram(ctx, w, h) : drawShops(ctx, w, h, shops)
        }
      />
      <group position={WHITEBOARD} rotation={[0, -HALF, 0]}>
        <Prop url="office/whiteboard" position={[0, 0, 0]} />
        <CanvasPanel
          width={1.48}
          height={1.08}
          ppm={300}
          position={[0, 1.5, 0.068]}
          transparent
          draw={drawBoardScribble}
        />
      </group>

      {/* 撮った 写真（V9） */}

      {/* 机 2つ（左が 奥田さん・右が 自分）と いすと ノートパソコン */}
      {[OKUDA_X, MY_X].map((x) => (
        <group key={x}>
          <JpProp url="office/steel-desk" position={[x, 0, DESK_Z]} scale={[1, 0.72 / 0.7, 1]} />
          <JpProp
            url="office/oa-chair"
            position={[x, 0, CHAIR_Z]}
            rotationY={Math.PI}
            scale={0.94}
          />
          <Prop url="home/laptop" position={laptopAt(x)} />
        </group>
      ))}
      <LaptopScreen
        key={`okuda-${String(okudaLocked)}`}
        position={laptopAt(OKUDA_X)}
        ppm={900}
        fontText={t("sec.3d.locked")}
        draw={(ctx, w, h) => drawOfficeLaptop(ctx, w, h, okudaLocked)}
      />
      <LaptopScreen
        key={`me-${String(myLocked)}`}
        position={laptopAt(MY_X)}
        ppm={900}
        fontText={t("sec.3d.locked")}
        draw={(ctx, w, h) => drawOfficeLaptop(ctx, w, h, myLocked)}
      />
      {manga && <MangaBook manga={manga} at={MANGA_AT} />}
      <Interactable
        id="my-pc"
        approach={[MY_X, SEAT_STAND_Z]}
        marker={[MY_X, 1.15, DESK_Z - 0.05]}
        disabled={!pcOn}
      >
        <mesh position={[MY_X, 0.85, DESK_Z - 0.1]}>
          <boxGeometry args={[0.5, 0.35, 0.4]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* ロッカー（V12。自分のは 3番。戸が 開いて スマホが 入る） */}
      <Lockers anim={lockerAnim} />
      <Interactable
        id="locker"
        approach={LOCKER_STAND}
        marker={[MY_LOCKER[0], MY_LOCKER[1] + 0.6, MY_LOCKER[2] - 0.1]}
        disabled={!lockerOn}
      >
        <mesh position={[MY_LOCKER[0], MY_LOCKER[1], MY_LOCKER[2] - 0.03]}>
          <boxGeometry args={[LOCKER.colW, LOCKER.rowH, 0.1]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 壁の ルールの モニター（V10） */}
      <CanvasPanel
        width={RULE_W}
        height={RULE_H}
        ppm={360}
        position={[OFFICE.maxX - 0.09, RULE_Y, RULE_Z]}
        rotation={[0, -HALF, 0]}
        emissive
        deps={[lit]}
        fontText={[t("neon.rulesTitle"), t("neon.rule1"), t("neon.rule2"), t("neon.rule3")].join(
          "",
        )}
        draw={(ctx, w, h) => drawRules(ctx, w, h, lit)}
      />

      {/* 約束の 紙（V11）と ペン */}
      <group position={NDA} rotation={[0, -HALF, 0]}>
        <CanvasPanel
          width={NDA_W}
          height={NDA_H}
          ppm={1500}
          position={[0, 0, 0]}
          rotation={[-HALF, 0, 0]}
          deps={[sign, name]}
          fontText={`${t("neon.ndaTitle")}${t("neon.ndaName")}${name}`}
          draw={(ctx, w, h) => drawNda(ctx, w, h, name, sign)}
        />
      </group>
      <Pen t0={signT0} />
      <Interactable
        id="nda"
        approach={[TABLE.x - TABLE.w / 2 - 0.4, TABLE.z]}
        marker={[NDA[0], NDA[1] + 0.35, NDA[2]]}
        disabled={waiting !== "click:nda"}
      >
        <mesh position={[NDA[0], NDA[1] + 0.03, NDA[2]]}>
          <boxGeometry args={[NDA_H + 0.1, 0.08, NDA_W + 0.1]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 資料の 棚（左の かべ いっぱい。背に 番号の ある ファイル） */}
      <CanvasPanel
        width={SHELF.maxZ - SHELF.minZ}
        height={SHELF.h - 0.08}
        ppm={160}
        position={[SHELF.x + 0.02, SHELF.h / 2, (SHELF.minZ + SHELF.maxZ) / 2]}
        rotation={[0, HALF, 0]}
        transparent
        draw={drawShelfSpines}
      />
      <Interactable
        id="shelf"
        approach={[SHELF.x + 0.8, -0.5]}
        marker={[SHELF.x + 0.2, SHELF.h + 0.25, -0.5]}
        disabled={!shelfOn}
      >
        <mesh position={[SHELF.x, SHELF.h / 2, (SHELF.minZ + SHELF.maxZ) / 2]}>
          <boxGeometry args={[0.5, SHELF.h, SHELF.maxZ - SHELF.minZ]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 壁の 時計（V16。場面7の clock-18 で 18:00） */}
      <CanvasPanel
        width={0.42}
        height={0.42}
        ppm={600}
        position={CLOCK}
        rotation={[0, Math.PI, 0]}
        transparent
        deps={[clock[0], clock[1]]}
        draw={(ctx, w, h) => drawWallClock(ctx, w, h, clock[0], clock[1])}
      />

      {/* 植木（窓の 両はし・ろうか） */}
      <OfficeGreens at={GREENS} />

      {/* 人: 奥田さん（ろうか → 窓の 前 → 自分の 席）・木村さん */}
      {okudaSeated ? (
        <Seated
          look={okuda}
          pos={[OKUDA_X, 0, CHAIR_Z]}
          talking={speaking(line, "okuda") || okudaHeard}
          chest={okudaChest}
        />
      ) : okudaAway ? null : (
        <Walker
          look={okuda}
          start={inside ? OKUDA_WINDOW : OKUDA_OUT}
          startYaw={Math.PI}
          route={okudaRoute}
          talking={speaking(line, "okuda") || okudaHeard}
          chest={okudaChest}
        />
      )}
      <Walker
        look={kimura}
        start={
          lost
            ? startSection === "s03-kiroku"
              ? KIMURA_HALL
              : KIMURA_DOOR_IN
            : shiyosho && startSection === "s01-ticket"
              ? KIMURA_ASA_FROM
              : late
                ? KIMURA_RULE
                : inside
                  ? KIMURA_GREET
                  : KIMURA_BOARD
        }
        startYaw={
          lost
            ? 0
            : late
              ? -HALF
              : inside
                ? yawTo(KIMURA_GREET, [ME_WINDOW[0], ME_WINDOW[2]])
                : HALF
        }
        route={kimuraRoute}
        talking={speaking(line, "kimura") || kimuraHeard}
      />
      {haradaRoute && (
        <Walker
          look={harada}
          start={HARADA_FROM}
          startYaw={-HALF}
          route={haradaRoute}
          talking={speaking(line, "harada")}
        />
      )}
      {futari && (
        <>
          <PersonPick id="harada" at={HARADA_GREET} name={t("neon.tag.harada")} />
          <PersonPick id="kimura" at={KIMURA_FUTARI} name={t("speaker.kimura")} />
        </>
      )}

      {/* 帰りの エレベーター（30 から 1 へ。カメラの すぐ 前の 暗い 板） */}
      <ElevatorOverlay active={lift !== null} from={lift?.from ?? 30} to={lift?.to ?? 1} />

      <Ready />
    </>
  );
}

/** 押して 選ぶ 人（頭の 上に 名前だけの 札。役職は、もらった 紙で 思い出す）。 */
function PersonPick({ id, at, name }: { id: string; at: [number, number]; name: string }) {
  return (
    <Interactable id={id} marker={[at[0], 1.85, at[1]]}>
      <mesh position={[at[0], 0.7, at[1]]}>
        <boxGeometry args={[0.6, 1.4, 0.6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <Billboard position={[at[0], 1.52, at[1]]}>
        <CanvasPanel
          width={0.56}
          height={0.24}
          ppm={600}
          fontText={name}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#1d3a5f";
            ctx.fillRect(0, 0, w, h);
            drawRuby(ctx, name, w / 2, h * 0.82, {
              size: h * 0.46,
              color: "#ffffff",
              align: "center",
            });
          }}
        />
      </Billboard>
    </Interactable>
  );
}

/**
 * 台本の アップ door の 間に、カメラを 動かす（1回だけ）。アップを 始める・やめるのは 台本。
 * ことばの 予告の 間は 止める。「動きを へらす」設定では、さいごの 形だけを 見せる。
 */
function DoorOpening({ shot }: { shot: Shot }) {
  const t = useRef(0);
  const end = DOOR_OPENING[DOOR_OPENING.length - 1]!.t;
  useFrame((_, dt) => {
    if (t.current > end) return;
    const play = usePlay.getState();
    if (play.wordPreview) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // アップが おわって いたら、つぎの ための さいごの 形に する
    if (still || (t.current > 0 && play.focus !== "door")) t.current = end;
    if (play.focus === "door" || t.current >= end) {
      writeShot(shot, DOOR_OPENING, t.current);
      t.current += Math.min(dt, 0.05) + (t.current >= end ? 1 : 0);
    }
  });
  return null;
}

/** 横に すべって 開く ガラスの ドア（木の 枠。ろうかの がわ）。 */
function SlidingDoor({ open, glass }: { open: boolean; glass: THREE.Material }) {
  const ref = useRef<THREE.Group>(null);
  const frame = useMemo(
    () =>
      merge([
        ...[-1, 1].map((k) =>
          box(0.08, DOOR_H, 0.05, "#dcb588", { pos: [k * (DOOR_W / 2 - 0.04), DOOR_H / 2, 0] }),
        ),
        box(DOOR_W, 0.22, 0.05, "#dcb588", { pos: [0, 0.11, 0] }),
        // 下の けとばし板（銀色）・上の わく
        box(DOOR_W - 0.16, 0.16, 0.012, "#d5dbdf", { pos: [0, 0.12, 0.03], surf: "metal" }),
        box(DOOR_W, 0.09, 0.05, "#dcb588", { pos: [0, DOOR_H - 0.045, 0] }),
        // 長い 取っ手（木と 金具）
        box(0.035, 0.62, 0.03, "#a9713f", { pos: [0.41, 1.05, 0.06] }),
        ...[-0.24, 0.24].map((y) =>
          box(0.022, 0.022, 0.04, "#d5dbdf", { pos: [0.41, 1.05 + y, 0.04] }),
        ),
      ]),
    [],
  );
  useEffect(() => () => frame.dispose(), [frame]);
  const closedX = DOOR_X;
  const openX = DOOR_X - DOOR_W + 0.05;
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const target = open ? openX : closedX;
    g.position.x += (target - g.position.x) * Math.min(1, dt * 4);
  });
  return (
    <group ref={ref} position={[open ? openX : closedX, 0, OFFICE.maxZ + 0.24]}>
      <mesh geometry={frame} material={FLAT} raycast={() => null} />
      <mesh position={[0, DOOR_H / 2, 0]} material={glass} raycast={() => null}>
        <planeGeometry args={[DOOR_W - 0.18, DOOR_H - 0.3]} />
      </mesh>
    </group>
  );
}

/** ロッカー 8つ の 番号と、自分の 3番の 戸（開く・しまる）と スマホ。 */
function Lockers({ anim }: { anim: React.RefObject<Anim> }) {
  const door = useRef<THREE.Group>(null);
  const phone = useRef<THREE.Mesh>(null);
  const L = LOCKER;
  const front = LOCKER_Z - L.depth / 2;
  const hingeX = L.x0 + L.colW * MY_LOCKER_COL + 0.015;
  const [mx, my] = MY_LOCKER;
  const outPos = new THREE.Vector3(mx, my - 0.05, front - 0.45);
  const inPos = new THREE.Vector3(mx, my - 0.15, front + 0.2);
  useFrame(() => {
    const d = door.current;
    const p = phone.current;
    const a = anim.current;
    if (!d || !p) return;
    if (!a) {
      d.rotation.y = 0;
      p.visible = false;
      return;
    }
    const s = (performance.now() - a.t0) / 1000;
    const ramp = (x0: number, x1: number) => Math.min(1, Math.max(0, (s - x0) / (x1 - x0)));
    const open = ramp(0, 0.5) * (1 - ramp(1.4, 1.9));
    d.rotation.y = open * 1.8;
    const m = ramp(0.5, 1.3);
    const k = a.kind === "in" ? m : 1 - m;
    p.position.lerpVectors(outPos, inPos, k);
    p.visible = a.kind === "in" ? s < 1.4 : s > 0.4 && s < 2.4;
    if (s > 2.6) anim.current = null;
  });
  const nos: { n: number; c: number; r: number }[] = [];
  for (let r = 0; r < 2; r += 1)
    for (let c = 0; c < L.cols; c += 1) nos.push({ n: lockerNo(c, r), c, r });
  return (
    <>
      {nos
        .filter((o) => !(o.c === MY_LOCKER_COL && o.r === 1))
        .map((o) => (
          <CanvasPanel
            key={o.n}
            width={0.1}
            height={0.06}
            ppm={800}
            position={[
              L.x0 + L.colW * (o.c + 0.5),
              L.base + L.rowH * (o.r + 1) - 0.12,
              front - 0.025,
            ]}
            rotation={[0, Math.PI, 0]}
            draw={(ctx, w, h) => drawLockerNo(ctx, w, h, o.n)}
          />
        ))}
      {/* 自分の 戸（ちょうつがいは 左はし。開くと 手前に 回る） */}
      <group ref={door} position={[hingeX, L.base + L.rowH * 1.5, front - 0.01]}>
        <mesh position={[(L.colW - 0.03) / 2, 0, 0]} raycast={() => null}>
          <boxGeometry args={[L.colW - 0.03, L.rowH - 0.03, 0.02]} />
          <meshStandardMaterial color="#c4cbd3" />
        </mesh>
        <mesh position={[L.colW - 0.09, 0, -0.02]} raycast={() => null}>
          <boxGeometry args={[0.02, 0.12, 0.02]} />
          <meshStandardMaterial color="#6b7280" />
        </mesh>
        <CanvasPanel
          width={0.1}
          height={0.06}
          ppm={800}
          position={[(L.colW - 0.03) / 2, L.rowH / 2 - 0.12, -0.015]}
          rotation={[0, Math.PI, 0]}
          draw={(ctx, w, h) => drawLockerNo(ctx, w, h, lockerNo(MY_LOCKER_COL, 1))}
        />
      </group>
      {/* ロッカーの 中（戸が 開くと 見える こい 灰色） */}
      <mesh position={[mx, L.base + L.rowH * 1.5, front + 0.02]} raycast={() => null}>
        <planeGeometry args={[L.colW - 0.05, L.rowH - 0.05]} />
        <meshStandardMaterial color="#59616b" side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={phone} visible={false} raycast={() => null}>
        <boxGeometry args={[0.075, 0.15, 0.012]} />
        <meshStandardMaterial color="#22252c" />
      </mesh>
    </>
  );
}

/** ロッカーの 番号（部屋の 中から 見て 左上が 1。上の 段 1〜4・下の 段 5〜8）。 */
function lockerNo(c: number, r: number): number {
  return (1 - r) * LOCKER.cols + (LOCKER.cols - 1 - c) + 1;
}

/** 約束の 紙の 上を 動く ペン（sign の 間だけ）。 */
function Pen({ t0 }: { t0: React.RefObject<number | null> }) {
  const ref = useRef<THREE.Group>(null);
  const done = useRef(false);
  // 名前の 行（紙の 下の 方）。紙の 上は +x、字の 左から 右は +z（約束の 紙の 置き方）
  const lineX = NDA[0] - 0.365 * NDA_H;
  const z0 = NDA[2] - NDA_W / 2 + 0.3 * NDA_W;
  const z1 = z0 + 0.6 * NDA_W;
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const s = t0.current;
    if (s === null) {
      g.visible = done.current;
      return;
    }
    const p = Math.min(1, (performance.now() - s) / 1800);
    if (p >= 1) done.current = true;
    g.visible = true;
    g.position.set(lineX + Math.sin(p * 40) * 0.006, NDA[1] + 0.045, z0 + (z1 - z0) * p);
  });
  return (
    <group ref={ref} visible={false} rotation={[0.5, 0, 0.35]}>
      <mesh position={[0, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.006, 0.006, 0.14, 8]} />
        <meshStandardMaterial color="#1f2d6b" />
      </mesh>
    </group>
  );
}

function Seated({
  look,
  pos,
  talking,
  chest,
}: {
  look: AvatarConfig;
  pos: V3;
  talking: boolean;
  chest?: React.ReactNode;
}) {
  return (
    <group position={pos} rotation={[0, Math.PI, 0]}>
      <Suspense fallback={null}>
        <Chibi
          config={look}
          motion={talking ? "talking" : "idle"}
          seated
          expression="happy"
          chest={chest}
        />
      </Suspense>
    </group>
  );
}

import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { HighriseView, OfficeDesign } from "@/factory/office-design";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT, glowMaterial, merge, box } from "@/factory/kit";
import { mergeAt, teaBottleGeo } from "@/factory/office-parts";
import { Clouds, Many, Prop, SkyDome, type Place } from "@/factory/props";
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
import { HIGH_SUN, NEON_WASH, NeonDaylight } from "@/stages/ses/neon-light";
import { PetalFall } from "@/factory/season-parts";
import { FONT_FAMILY } from "@/factory/text-canvas";
import { useGame, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { useCinematic, type CineKey } from "@/stages/ses/cinematic";
import {
  cityGeometry,
  drawAppScreen,
  drawReji,
  drawRoofName,
  drawSheet,
  drawWelcome,
  FAR_STAND_Z,
  FAR_Z,
  HALL,
  HALL_BLOCKS,
  hallGeometry,
  LIFT_ZS,
  MINT_DEEP,
  meetingRoomGeometry,
  NEAR_STAND_Z,
  NEAR_Z,
  ROOM,
  ROOM_DOOR_X,
  ROOM_H,
  roomLightsGeometry,
  SEAT_XS,
  TABLE,
  TABLE_Y,
  WINDOW_GLASS,
} from "@/stages/ses/neon-parts";
import { kimuraLook, okudaLook, okudaSuitLook, risaLook, speaking } from "@/stages/ses/ses-people";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { useLayout, type Rect, type Shot, type V3 } from "@/three/layout";
import { placePlayer, player } from "@/three/player";
import { drawRuby } from "@/factory/text-canvas";

/**
 * ネオンモール 本社 30階の 会議室（docs/design/12_スキルシートと面接.md §6 場面6・§10 neon-meeting）。
 * おくの かべ（z = -3.5）は 大きい 窓で、下に 小さく 大阪の 町（40m 下に 4割の 大きさで 作った 町）と 遠くの 山が 見える。
 * 長い テーブルは x に 長い。向こうの 列の まん中に 木村さん、手前の 列の まん中が 自分の いす（右に 奥田さん・左に りささん）。
 * 会議室の 右（かべの 向こう）に エレベーターの 前（hall）が ある。
 *
 * 台本との 約束:
 *   始まる 所: door（戸から 入った 所）・hall（エレベーターの 前。fx: to-hall で ここへ 行く）
 *   押せる 物: chair-me（自分の いす。いすの うしろに 立つと 押した ことに なる）
 *   アップ: window・monitor・sheets・chair（「いすの 前へ 行こう」の 間。テーブル・自分の いすと 矢印・木村さんが 入る）
 *   すわる 所: chair-me-seat（台本の pose sit でも 使える。立つ ときは chair-me-seat-stand に もどる）
 *   演出（fx）: window-view（V9）・sit-early（自分だけ すわる）・stand-up・all-sit・sheets-on-table（V10）・app-screen（V11）・
 *              all-bow（V12）・to-hall・cheer（花びら）
 *   居る 人: kimura（テーブルの 向こう）・okuda-suit（自分の 右）・risa（自分の 左）
 *
 * ステージ shiyosho の 場面7（作った 物を 木村さんに 見せる。docs/design/29_ネオンモールの仕事.md §6）でも 使う:
 *   はじめから すわって いる。りささんは 居ない・奥田さんは ふだんの 服・テーブルに テスト用の レジ・モニターは レジの 画面。
 *   演出（fx）: kimura-come（木村さんが 来て、おじぎを して すわる）・reji-clear・reji-show（レジに 通した 金額と ポイント）
 *   アップ: reji（モニター。下の 半分は 答える 欄が 出る）・kimura
 */

const HALF = Math.PI / 2;
const CHAIR_ME: V3 = [0, 0, NEAR_Z];
const STAND_ME: V3 = [0, 0, NEAR_STAND_Z];
const DOOR_STAND: V3 = [2.9, 0, 1.0];

interface Spot {
  stand: V3;
  seat: V3;
  yaw: number;
}
/** 手前の 列は -z（窓）を 向き、向こうの 列は +z を 向く。自分が -z を 向くと、右は +x。 */
const OKUDA: Spot = {
  stand: [SEAT_XS[2], 0, NEAR_STAND_Z],
  seat: [SEAT_XS[2], 0, NEAR_Z],
  yaw: Math.PI,
};
const RISA: Spot = {
  stand: [SEAT_XS[0], 0, NEAR_STAND_Z],
  seat: [SEAT_XS[0], 0, NEAR_Z],
  yaw: Math.PI,
};
const KIMURA: Spot = { stand: [SEAT_XS[1], 0, FAR_STAND_Z], seat: [SEAT_XS[1], 0, FAR_Z], yaw: 0 };

/** エレベーターの 前（自分は 会議室の 方を 向く。うしろに エレベーター）。-x を 向くと、右は -z。 */
const HALL_ME: V3 = [11.3, 0, 1.0];
const HALL_YAW = -HALF;
const HALL_OKUDA: V3 = [11.3, 0, 0.15];
const HALL_RISA: V3 = [11.3, 0, 1.85];

const WALK: Rect[] = [
  { minX: ROOM.minX + 0.3, maxX: ROOM.maxX - 0.3, minZ: ROOM.minZ + 0.3, maxZ: ROOM.maxZ - 0.3 },
];
const HALL_WALK: Rect[] = [
  { minX: HALL.minX + 0.3, maxX: HALL.maxX - 0.4, minZ: HALL.minZ + 0.3, maxZ: HALL.maxZ - 0.3 },
];

function personBlock(p: V3): Rect {
  return { minX: p[0] - 0.25, maxX: p[0] + 0.25, minZ: p[2] - 0.25, maxZ: p[2] + 0.25 };
}

const BLOCKS: Rect[] = [
  TABLE,
  // いすの 列（手前・向こう）
  { minX: -1.45, maxX: 1.45, minZ: NEAR_Z - 0.25, maxZ: NEAR_Z + 0.25 },
  { minX: -1.45, maxX: 1.45, minZ: FAR_Z - 0.25, maxZ: FAR_Z + 0.25 },
  // 立って いる 人
  personBlock(OKUDA.stand),
  personBlock(RISA.stand),
  personBlock(KIMURA.stand),
  // 左の かべ: お茶の 台・書類の たな
  { minX: ROOM.minX, maxX: -3.65, minZ: 0.8, maxZ: 2.4 },
  { minX: ROOM.minX, maxX: -4.0, minZ: -1.8, maxZ: -1.0 },
  // すみの 植木（窓の 両はし・手前の 左・戸の 右）
  { minX: ROOM.minX, maxX: -3.6, minZ: ROOM.minZ, maxZ: -2.6 },
  { minX: 3.6, maxX: ROOM.maxX, minZ: ROOM.minZ, maxZ: -2.6 },
  { minX: ROOM.minX, maxX: -3.3, minZ: 2.8, maxZ: ROOM.maxZ },
  { minX: 3.75, maxX: ROOM.maxX, minZ: 2.95, maxZ: ROOM.maxZ },
];
const HALL_BLOCKS_ALL: Rect[] = [...HALL_BLOCKS, personBlock(HALL_OKUDA), personBlock(HALL_RISA)];

/**
 * V9: 戸の 近くから 窓へ 近づき、下の 町を 見下ろして から、遠くの 山の 方へ 上げる。
 * アップ window の 形を 書きかえて 動かす（台本は fx: window-view の すぐ あとに focus: window に する ので、同じ アップの まま 動く）。
 * さいごの 形は、ふだんの アップ window と 同じ。
 */
const WINDOW_SHOT: Shot = { pos: [2.6, 1.6, -2.3], look: [1.4, -3.0, -12], fov: 55 };
const WINDOW_VIEW: CineKey[] = [
  { t: 0, pos: [3.0, 1.75, 2.4], look: [0.5, 0.9, -8], fov: 55 },
  { t: 0.6, pos: [3.0, 1.75, 2.4], look: [0.5, 0.8, -8], fov: 55 },
  { t: 3.0, pos: [2.6, 1.6, -2.3], look: [1.6, -5.5, -10], fov: 55 },
  { t: 4.6, pos: WINDOW_SHOT.pos, look: WINDOW_SHOT.look, fov: 55 },
];

/** テーブルの 2まいの 紙（木村さんの 前。手前から 読める 向き）。左が 自分・右が 奥田さん。 */
const SHEET_W = 0.27;
const SHEET_H = 0.38;
const SHEET_Z = -0.8;
const SHEET_XS = [-0.2, 0.2] as const;

const TEA: Place[] = [
  ...SEAT_XS.map((x) => ({ p: [x + 0.32, TABLE_Y, -0.05] as V3, r: x })),
  ...SEAT_XS.map((x) => ({ p: [x + 0.42, TABLE_Y, -0.72] as V3, r: -x })),
];
/** 植木: 窓の 両はし・手前の すみ・エレベーターの 前。 */
const GREENS: GreenAt[] = [
  { p: [ROOM.minX + 0.5, 0, ROOM.minZ + 0.5], kind: "leafy" },
  { p: [ROOM.maxX - 0.5, 0, ROOM.minZ + 0.5], kind: "palm" },
  { p: [ROOM.minX + 0.6, 0, ROOM.maxZ - 0.55], kind: "tree" },
  { p: [ROOM.maxX - 0.4, 0, ROOM.maxZ - 0.4], kind: "leafy", s: 0.75 },
  { p: [6.0, 0, 2.6], kind: "leafy" },
];
/** テスト用の レジ（自分の 右の 前。画面は 自分の 方）。 */
const REJI: V3 = [0.56, TABLE_Y, -0.36];
/** 木村さんが 来て、おじぎを して から すわるまで。 */
const KIMURA_SIT_MS = 2300;

const HERBS: Place[] = [
  { p: [-3.0, 0.445, ROOM.minZ + 0.2] },
  { p: [-2.6, 0.445, ROOM.minZ + 0.22] },
  { p: [2.3, 0.445, ROOM.minZ + 0.2] },
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

function sitMe(): void {
  player.target = null;
  player.path = [];
  player.onArrive = null;
  player.pose = { kind: "sit", pos: CHAIR_ME, yaw: Math.PI };
}

/** 30階の 大きい 窓と、床・机に ななめに さす 日。 */
const WINDOW: SunWindow = {
  wall: "z",
  at: ROOM.minZ - 0.02,
  from: ROOM.minX,
  to: ROOM.maxX,
  bottom: 0.46,
  top: 2.46,
  bar: [0, 1.5, 0.045],
};
const RAYS = raysOf(WINDOW, HIGH_SUN, 0.85);
const SHADES: Shade[] = [[TABLE.minX, TABLE.minZ, TABLE.maxX, TABLE.maxZ, TABLE_Y - 0.02]];
const LIGHT = [
  sunOn(ROOM.minX, ROOM.minZ, ROOM.maxX, ROOM.maxZ, 0.024, { base: -0.09, edge: 0.13 }),
  sunOn(TABLE.minX, TABLE.minZ + 0.02, TABLE.maxX, TABLE.maxZ - 0.02, TABLE_Y + 0.0012, {
    gloss: 0.45,
    k: 0.3,
    base: -0.06,
  }),
  pool([0, 0.026, (TABLE.minZ + TABLE.maxZ) / 2], 2.5, 1.35, -0.32),
  ceilingLight(ROOM.minX, ROOM.minZ, ROOM.maxX, ROOM.maxZ, ROOM_H - 0.008, 0.12),
  wallLight("x", ROOM.minX, ROOM.minZ, ROOM.maxZ, 0, ROOM_H, 1, NEON_WASH),
  wallLight("x", ROOM.maxX, ROOM.minZ, ROOM.maxZ, 0, ROOM_H, -1, NEON_WASH),
  wallLight("z", ROOM.maxZ, ROOM.minX, ROOM.maxX, 0, ROOM_H, -1, NEON_WASH),
  // モニターの 板に 上から おりる 明かり
  pool([ROOM.maxX - 0.05, 2.15, -0.5], 1.5, 0.62, 0.22, "#ffe8c2", "x-"),
  glassSheen("z", ROOM.minZ - 0.05, ROOM.minX, ROOM.maxX, 0.46, 2.46, 1, 0.15),
  // エレベーターの 前（同じ 階）
  sunOn(HALL.minX, HALL.minZ, HALL.maxX, HALL.maxZ, 0.014, { k: 0, base: -0.04, edge: 0.13 }),
  wallLight("z", HALL.minZ, HALL.minX, HALL.maxX, 0, ROOM_H, 1, NEON_WASH),
  wallLight("z", HALL.maxZ, HALL.minX, HALL.maxX, 0, ROOM_H, -1, NEON_WASH),
  wallLight("x", HALL.maxX, HALL.minZ, HALL.maxZ, 0, ROOM_H, -1, { ...NEON_WASH, lift: 0.16 }),
  ...[9.2, 12].map((x) => pool([x, 0.016, 1], 1.5, 1.4, 0.18, "#ffedd0")),
];

export function NeonMeetingScene() {
  const shots = useMemo<Record<string, Shot>>(
    () => ({
      // 窓の 外（下の 町と 遠くの 山）
      window: { pos: [...WINDOW_SHOT.pos], look: [...WINDOW_SHOT.look], fov: WINDOW_SHOT.fov },
      // 右の かべの モニター（奥田さんの 右から）
      monitor: { pos: [2.1, 1.45, 0.5], look: [ROOM.maxX - 0.08, 1.27, -0.5], fov: 45 },
      // テーブルの 2まいの 紙（紙の すぐ 上から 見下ろす。2まいが 画面に 大きく 入る）
      sheets: { pos: [0, 1.36, SHEET_Z + 0.2], look: [0, TABLE_Y, SHEET_Z - 0.02], fov: 46 },
      // 「いすの 前へ 行こう」の 間: 自分の いすの うしろの 高い 所から、テーブル・自分の いす（矢印）・向こうの 木村さん
      chair: { pos: [0, 2.15, ROOM.maxZ - 0.35], look: [0, 0.75, -1.0], fov: 55 },
      // 木村さんに 見せる 日: レジの 画面（下の 半分に 答える 欄が 出るので、モニターは 上の 半分に 写す）
      reji: {
        pos: [2.25, 1.42, -0.35],
        look: [ROOM.maxX - 0.08, 0.86, -0.5],
        fov: 52,
        tall: { pos: [1.15, 1.5, -0.42], look: [ROOM.maxX - 0.08, 0.55, -0.5], fov: 62 },
      },
      // 木村さんの 顔（下の 半分に 答える 欄が 出る）
      kimura: {
        pos: [0.12, 1.45, 0.05],
        look: [KIMURA.seat[0], 0.52, KIMURA.seat[2]],
        fov: 52,
        tall: { pos: [0.12, 1.5, 0.05], look: [KIMURA.seat[0], 0.74, KIMURA.seat[2]], fov: 62 },
      },
      // エレベーターの 前（会議室の 方から、3人と うしろの エレベーター）
      hall: { pos: [8.0, 1.75, 1.0], look: [11.6, 1.05, 1.0], fov: 55 },
    }),
    [],
  );
  useSceneLayout({
    anchors: {
      door: { pos: DOOR_STAND, yaw: Math.PI },
      hall: { pos: HALL_ME, yaw: HALL_YAW },
      "chair-me-seat": { pos: CHAIR_ME, yaw: Math.PI },
      "chair-me-seat-stand": { pos: STAND_ME, yaw: Math.PI },
    },
    walk: WALK,
    blocks: BLOCKS,
    shots,
    targets: {
      window: [0, 1.4, ROOM.minZ],
      monitor: [ROOM.maxX - 0.1, 1.9, -0.5],
      sheets: [0, TABLE_Y + 0.05, SHEET_Z],
      reji: [ROOM.maxX - 0.1, 1.9, -0.5],
      kimura: [KIMURA.seat[0], 1.3, KIMURA.seat[2]],
    },
    camera: { mode: "follow", distance: 3.4, height: 2.3 },
    bounds: {
      minX: ROOM.minX + 0.15,
      maxX: ROOM.maxX - 0.15,
      minZ: ROOM.minZ + 0.2,
      maxZ: ROOM.maxZ - 0.15,
      maxY: ROOM_H - 0.15,
    },
    showPlayer: true,
  });

  const playCine = useCinematic(shots);
  const line = usePlay((s) => s.line);
  // 木村さんに 見せる 日（はじめから すわって いる）
  const miseru = usePlay((s) => s.stageId === "shiyosho");
  const [seated, setSeated] = useState(miseru);
  const [kimuraAt, setKimuraAt] = useState<"none" | "stand" | "seat">(miseru ? "none" : "stand");
  const [reji, setReji] = useState<{ yen: string; pt: string } | null>(null);
  const [bowing, setBowing] = useState(false);
  const [cheering, setCheering] = useState(false);
  const [jumping, setJumping] = useState(false);
  const [inHall, setInHall] = useState(false);
  const [sheets, setSheets] = useState(false);
  const [app, setApp] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "window-view") playCine("window", WINDOW_VIEW);
        if (id === "sit-early") sitMe();
        if (id === "stand-up") placePlayer(STAND_ME[0], STAND_ME[2], Math.PI);
        if (id === "all-sit") {
          setSeated(true);
          sitMe();
        }
        if (id === "kimura-come") setKimuraAt("stand");
        if (id === "reji-clear") setReji(null);
        if (id === "reji-show") {
          const { rejien, rejipt } = usePlay.getState().vars;
          setReji({ yen: rejien ?? "", pt: rejipt ?? "" });
        }
        if (id === "sheets-on-table") setSheets(true);
        if (id === "app-screen") setApp(true);
        if (id === "all-bow") {
          setSeated(false);
          setBowing(true);
          if (player.pose) placePlayer(STAND_ME[0], STAND_ME[2], Math.PI);
          player.emote = { kind: "bow", until: performance.now() + 1800 };
        }
        if (id === "to-hall") {
          setInHall(true);
          setBowing(false);
          placePlayer(HALL_ME[0], HALL_ME[2], HALL_YAW);
          useLayout.setState({
            walk: HALL_WALK,
            blocks: HALL_BLOCKS_ALL,
            bounds: {
              minX: HALL.minX + 0.15,
              maxX: HALL.maxX - 0.2,
              minZ: HALL.minZ + 0.15,
              maxZ: HALL.maxZ - 0.15,
              maxY: ROOM_H - 0.15,
            },
          });
          usePlay.setState({ focus: "hall" });
        }
        // 音は 台本の sfx: cheer が 鳴らす
        if (id === "cheer") {
          setCheering(true);
          setJumping(true);
        }
      }),
    [playCine],
  );
  useEffect(() => {
    if (!bowing) return;
    const id = window.setTimeout(() => setBowing(false), 2400);
    return () => window.clearTimeout(id);
  }, [bowing]);
  useEffect(() => {
    if (!miseru || kimuraAt !== "stand") return;
    const id = window.setTimeout(() => setKimuraAt("seat"), KIMURA_SIT_MS);
    return () => window.clearTimeout(id);
  }, [miseru, kimuraAt]);
  useEffect(() => {
    if (!jumping) return;
    const id = window.setTimeout(() => setJumping(false), 3500);
    return () => window.clearTimeout(id);
  }, [jumping]);

  const showChair = useWaiting("chair-me");
  // 「いすの 前へ 行こう」の 間は アップ chair（ネクマックスと 自分が 手前に 大きく 写って、いすが 見えなく なる ため）。
  // アップの 間は 歩けないので、いすを 押したら いすの うしろに 立たせる（Interactable は その場で 合図を 出す）
  const chairWait = useRef(false);
  useEffect(() => {
    if (showChair) {
      chairWait.current = true;
      usePlay.setState({ focus: "chair" });
      return;
    }
    if (!chairWait.current) return;
    chairWait.current = false;
    if (usePlay.getState().focus === "chair") usePlay.setState({ focus: null });
    placePlayer(STAND_ME[0], STAND_ME[2], Math.PI);
  }, [showChair]);

  const room = useMemo(() => meetingRoomGeometry(), []);
  const hall = useMemo(() => hallGeometry(), []);
  const city = useMemo(() => cityGeometry(), []);
  const lights = useMemo(() => roomLightsGeometry(), []);
  const extras = useMemo(
    () =>
      merge([
        mergeAt(teaBottleGeo(), TEA),
        // 手前の 席の メモ帳と ペン
        ...SEAT_XS.flatMap((x) => [
          box(0.15, 0.012, 0.21, "#fffdf6", { pos: [x - 0.2, TABLE_Y + 0.006, -0.05] }),
          box(0.012, 0.012, 0.14, "#3b5a8c", { pos: [x - 0.08, TABLE_Y + 0.012, -0.05] }),
        ]),
        // 木村さんの 前の メモ帳
        box(0.15, 0.012, 0.21, "#fffdf6", { pos: [-0.55, TABLE_Y + 0.006, -0.95] }),
      ]),
    [],
  );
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
      for (const g of [room, hall, city, lights, extras]) g.dispose();
      lightMat.dispose();
      glassMat.dispose();
    },
    [room, hall, city, lights, extras, lightMat, glassMat],
  );

  const kimura = useMemo(() => kimuraLook(), []);
  const okuda = useMemo(() => (miseru ? okudaLook() : okudaSuitLook()), [miseru]);
  const risa = useMemo(() => risaLook(), []);
  const me = useGame((s) => s.avatar);
  const nickname = useGame((s) => s.profile.nickname.trim());

  const petals = useMemo<V3[]>(
    () =>
      inHall
        ? [
            [11.3, 0, 0.4],
            [11.3, 0, 1.6],
            [9.9, 0, 1.0],
          ]
        : [
            [0, 0, 1.0],
            [-1.2, 0, 1.0],
            [1.2, 0, 1.0],
          ],
    [inHall],
  );

  const pose = (who: "okuda" | "risa" | "kimura"): ChibiMotion => {
    if (jumping && who !== "kimura") return "cheer";
    if (bowing || (miseru && who === "kimura" && kimuraAt === "stand")) return "bow";
    if (speaking(line, who)) return "talking";
    return "idle";
  };

  return (
    <>
      <NeonDaylight />
      <pointLight position={[0, 2.6, -0.5]} intensity={3} distance={9} color="#fff6e8" />
      <pointLight position={[9.8, 2.6, 1.0]} intensity={3.5} distance={8} color="#ffffff" />
      <color attach="background" args={["#c4e7f8"]} />
      <SkyDome />
      <Clouds count={8} y={22} />

      {/* 窓の 下の 町（40m 下） */}
      <HighriseView />
      <mesh geometry={city} material={FLAT} raycast={() => null} />

      {/* 会議室・エレベーターの 前・天井の あかり */}
      <OfficeDesign room="neon" />
      <mesh geometry={room} material={FLAT} raycast={() => null} />
      <mesh geometry={hall} material={FLAT} raycast={() => null} />
      <mesh geometry={lights} material={lightMat} raycast={() => null} />
      <mesh geometry={extras} material={FLAT} raycast={() => null} />
      {/* 窓から さす 日・かべに おりる 明かり・机と ガラスの つや（1回で 描く） */}
      <RoomLight patches={LIGHT} window={WINDOW} sun={HIGH_SUN} shades={SHADES} />
      <SunRays rays={RAYS} color="#ffeecb" strength={0.16} />
      <Falling kind="dust" center={[0, 0.4, -1.4]} box={[8, 2, 3.6]} count={30} opacity={0.6} />
      <mesh position={WINDOW_GLASS.pos} material={glassMat} raycast={() => null}>
        <planeGeometry args={WINDOW_GLASS.size} />
      </mesh>
      <WalkSurface size={[20, 10]} center={[5, 0.5]} />

      {/* 戸（手前の かべ） */}
      <mesh position={[ROOM_DOOR_X, 1.1, ROOM.maxZ - 0.02]} raycast={() => null}>
        <boxGeometry args={[1.0, 2.2, 0.05]} />
        <meshStandardMaterial color="#c99a6b" />
      </mesh>
      <mesh position={[ROOM_DOOR_X - 0.38, 1.05, ROOM.maxZ - 0.06]} raycast={() => null}>
        <boxGeometry args={[0.05, 0.18, 0.04]} />
        <meshStandardMaterial color="#d8dce2" />
      </mesh>

      {/* 長い テーブル（neon-parts.ts）の まん中の スピーカーフォン */}
      <Prop url="office/speakerphone" position={[0, TABLE_Y, -0.32]} />

      {/* いす 6つ */}
      {SEAT_XS.flatMap((x) => [
        <Prop
          key={`n${x}`}
          url="office/seminar-chair"
          position={[x, 0, NEAR_Z]}
          rotationY={Math.PI}
        />,
        // 向こうの 列は 背が 低い いす（うしろに 立つ 人の 顔が かくれない ように）
        <Prop
          key={`f${x}`}
          url="office/seminar-chair"
          position={[x, 0, FAR_Z]}
          scale={[1, 0.84, 1]}
        />,
      ])}

      {/* かべの モニター（右の かべ。ふだんは ネオンモールの しるし。V11 で アプリの 画面） */}
      <group position={[ROOM.maxX - 0.07, 0, -0.5]} rotation={[0, -HALF, 0]}>
        <CanvasPanel
          width={1.6}
          height={1.05}
          ppm={420}
          position={[0, 1.265, 0.075]}
          emissive
          deps={[app, miseru, reji]}
          fontText={
            miseru
              ? `${t("neon.rejiTitle")}${t("neon.rejiDay")}${t("neon.rejiYen")}${t("neon.rejiPt")}`
              : app
                ? `${t("neon.appName")}${t("neon.appPoints")}`
                : t("neon.brand")
          }
          draw={
            miseru ? (ctx, w, h) => drawReji(ctx, w, h, reji) : app ? drawAppScreen : drawWelcome
          }
        />
      </group>

      {/* 左の かべ: お茶の 台・コーヒーの 機械・書類の たな・時計・ネオンモールの しるし */}
      <Prop url="office/tea-counter" position={[ROOM.minX + 0.3, 0, 1.6]} rotationY={HALF} />
      <Prop url="office/coffee-machine" position={[ROOM.minX + 0.28, 0.9, 1.2]} rotationY={HALF} />
      <Prop url="office/cupboard" position={[ROOM.minX + 0.24, 0, -1.4]} rotationY={HALF} />
      <Prop url="station/wall-clock" position={[ROOM.minX + 0.03, 0, 0.0]} rotationY={HALF} />
      <CanvasPanel
        width={1.6}
        height={0.46}
        ppm={260}
        position={[ROOM.minX + 0.02, 2.2, -1.4]}
        rotation={[0, HALF, 0]}
        fontText={t("neon.brand")}
        draw={drawRoofName}
      />
      <Prop url="home/wall-art" position={[-1.6, 0, ROOM.maxZ - 0.03]} rotationY={Math.PI} />
      <Prop url="home/wall-art" position={[0.2, 0, ROOM.maxZ - 0.03]} rotationY={Math.PI} />

      {/* 植木（窓の 両はし・手前の すみ）と 窓ぎわの 小さい 鉢 */}
      <OfficeGreens at={GREENS} />
      <Many url="cafe/herb-pot" at={HERBS} />

      {/* テーブルの 2まいの スキルシート（V10） */}
      {sheets && (
        <>
          <CanvasPanel
            width={SHEET_W}
            height={SHEET_H}
            ppm={1600}
            position={[SHEET_XS[0], TABLE_Y + 0.004, SHEET_Z]}
            rotation={[-HALF, 0, 0]}
            fontText={`${t("neon.sheetTitle")}${nickname}`}
            draw={(ctx, w, h) =>
              drawSheet(
                ctx,
                w,
                h,
                { skin: me.skin, hair: me.hair, glasses: me.glasses },
                nickname || null,
                [3, 1],
              )
            }
          />
          <CanvasPanel
            width={SHEET_W}
            height={SHEET_H}
            ppm={1600}
            position={[SHEET_XS[1], TABLE_Y + 0.004, SHEET_Z]}
            rotation={[-HALF, 0, 0]}
            fontText={t("neon.sheetTitle")}
            draw={(ctx, w, h) =>
              drawSheet(
                ctx,
                w,
                h,
                { skin: okuda.skin, hair: okuda.hair, glasses: true },
                null,
                [3, 3, 1],
              )
            }
          />
        </>
      )}

      {/* 木村さんに 見せる 日: テーブルの テスト用の レジ */}
      {miseru && <Prop url="cafe/pos" position={REJI} />}

      {/* 人（会議室: 立つ・すわる・おじぎ。エレベーターの 前: 奥田さんと りささん） */}
      {kimuraAt !== "none" && (
        <Person
          look={kimura}
          spot={KIMURA}
          seated={miseru ? kimuraAt === "seat" : seated}
          motion={pose("kimura")}
        />
      )}
      {inHall ? (
        <>
          <Standing look={okuda} pos={HALL_OKUDA} yaw={HALL_YAW} motion={pose("okuda")} />
          <Standing look={risa} pos={HALL_RISA} yaw={HALL_YAW} motion={pose("risa")} />
        </>
      ) : (
        <>
          <Person look={okuda} spot={OKUDA} seated={seated} motion={pose("okuda")} />
          {!miseru && <Person look={risa} spot={RISA} seated={seated} motion={pose("risa")} />}
        </>
      )}
      {cheering && <PetalFall trees={petals} />}

      {/* 自分の いす（うしろに 立つと 押した ことに なる） */}
      <Interactable
        id="chair-me"
        approach={[STAND_ME[0], STAND_ME[2]]}
        // いすの 背の 手前（立つ 人の 側）。いすの 上に 出すと、矢印が 向かいの お客さまの 顔に 重なる
        marker={[CHAIR_ME[0], 0.45, CHAIR_ME[2] + 0.35]}
        disabled={!showChair}
      >
        <mesh position={[CHAIR_ME[0], 0.5, CHAIR_ME[2]]}>
          <boxGeometry args={[0.6, 1.0, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      <HallParts />
      <Ready />
    </>
  );
}

/** 立つ・すわる 人。すわる ときは いすの 所（seated の 形）、立つ ときは いすの うしろ。 */
function Person({
  look,
  spot,
  seated,
  motion,
}: {
  look: AvatarConfig;
  spot: Spot;
  seated: boolean;
  motion: ChibiMotion;
}) {
  if (seated)
    return (
      <group position={spot.seat} rotation={[0, spot.yaw, 0]}>
        <Suspense fallback={null}>
          <Chibi
            config={look}
            motion={motion === "bow" || motion === "cheer" ? "idle" : motion}
            seated
            expression="happy"
          />
        </Suspense>
      </group>
    );
  return <Standing look={look} pos={spot.stand} yaw={spot.yaw} motion={motion} />;
}

function Standing({
  look,
  pos,
  yaw,
  motion,
}: {
  look: AvatarConfig;
  pos: V3;
  yaw: number;
  motion: ChibiMotion;
}) {
  return (
    <group position={pos} rotation={[0, yaw, 0]}>
      <Suspense fallback={null}>
        <Chibi config={look} motion={motion} expression="happy" />
      </Suspense>
    </group>
  );
}

/** エレベーターの 前の 物（階の 数字・30階の 札・よぶ ボタン・ネオンモールの しるし・ソファ・植木）。 */
function HallParts() {
  const floor = t("neon.floor", { n: 30 });
  return (
    <>
      {LIFT_ZS.map((z) => (
        <CanvasPanel
          key={z}
          width={0.42}
          height={0.2}
          ppm={500}
          position={[HALL.maxX - 0.06, 2.6, z]}
          rotation={[0, -HALF, 0]}
          emissive
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#1b1f27";
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = "#ffb347";
            ctx.font = `800 ${h * 0.72}px ${FONT_FAMILY}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("30", w / 2, h * 0.55);
          }}
        />
      ))}
      {/* 30階の 札（こい ティールの 地に 白い 字。ふりがなも 白） */}
      <CanvasPanel
        width={0.5}
        height={0.3}
        ppm={600}
        position={[HALL.maxX - 0.06, 1.75, 1.0]}
        rotation={[0, -HALF, 0]}
        fontText={floor}
        draw={(ctx, w, h) => {
          ctx.fillStyle = MINT_DEEP;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, floor, w / 2, h * 0.82, {
            size: h * 0.5,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      {/* よぶ ボタン（光る 丸） */}
      <mesh position={[HALL.maxX - 0.065, 1.15, 1.0]} rotation={[0, -HALF, 0]} raycast={() => null}>
        <circleGeometry args={[0.035, 16]} />
        <meshBasicMaterial color="#ffb347" toneMapped={false} />
      </mesh>
      {/* エレベーターの 前の カメラ（hall）で 左の かべの はしで 切れない ように、エレベーター寄りに 置く */}
      <CanvasPanel
        width={1.6}
        height={0.45}
        ppm={260}
        position={[12.1, 1.9, HALL.minZ + 0.02]}
        fontText={t("neon.brand")}
        draw={drawRoofName}
      />
      <Prop url="office/sofa" position={[8.5, 0, HALL.minZ + 0.45]} />
    </>
  );
}

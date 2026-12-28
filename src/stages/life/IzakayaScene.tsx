import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { LifeFinish } from "./LifeFinish";
import { Halos, type Halo } from "@/factory/atmosphere";
import { plankFloor } from "@/factory/room-finish";
import { LightPools, type Pool, type Puff, type Shell, SoftSteam } from "@/stages/life/light-pools";
import { pool } from "@/stages/travel-art/drawing";
import { Surface } from "@/stages/travel-art/surfaces";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import ui from "@content/ui.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { JpDish } from "@/factory/jp-food";
import { JpMany, JpProp } from "@/factory/jp-props";
import { artPart, mergeArt, PartsArt } from "@/factory/art-parts";
import { block, box, cyl, FLAT, merge, paint, pastelize } from "@/factory/kit";
import { Many, Prop } from "@/factory/props";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { Getabako, WoodTag } from "@/factory/why-parts";
import {
  fusumaGeo,
  lowTableGeo,
  rammaGeo,
  shojiGeo,
  tatamiGeo,
  ZABUTON_TOP,
  zabutonGeo,
} from "@/factory/zashiki";
import { addWorldBoxUv, surfaceTexture, texturedFlatMaterial } from "@/factory/surface-textures";
import { playSfx } from "@/lib/audio";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx, questEvents } from "@/stages/events";
import { BONENKAI_SHOTS, BonenkaiTable } from "@/stages/life/BonenkaiTable";
import { usePlay } from "@/stages/play-store";
import { Chibi, type FloorSit } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import type { AvatarLook } from "@/three/face-parts";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { useLayout, type Rect, type Shot, type V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 居酒屋「とり吉」（docs/design/08_ランチと飲み会.md §3。はじめての 飲み会）。夜の 店。
 * 部屋: x -5〜5・z -4〜4。入口は 手前（+z）の かべ、おく（-z）に カウンターと お酒の たな。
 * まん中に 6人の 長い テーブル（z の 向きに 長い）。入口に 近い はしが 下座、おくの はしが 上座。
 *   A の 列（通路の 側。x = AX）: A1 = 自分の 席（seat-door）・A2 = seat-mid・A3 = 同僚
 *   B の 列（かべの 側。x = BX）: B1 = 同僚・B2 = ヘンディさん・B3 = 上座（seat-back。はじめは 空き。fx: boss-come で 部長）
 * A2 は 席を 選ぶ 間は 空き。自分が すわった あとに、もう 1人の 同僚が 来て すわる。
 * 進むのに 要る 物（看板・メニューの 札・飲み物・料理・レジ）は 3D の 中に 置く（必ず守るルール10）。
 * 上級（nomikai-adv）で 足した fx: glass-empty（部長の グラスが 空）・pour（注いで また いっぱい）・
 * bottle（ビールの びん）・receipt（伝票。合計の 字は 3D の 中に 書く）。
 * 上級は、長い テーブルの 所を 座敷（たたみの 小上がり・座卓・座布団・げた箱）に する（§3-5）。
 * 座敷の fx: shoes-in（げた箱に くつを 入れて 12番の 札を 取る）・shoes-out（帰りに 札で くつを 出す）。
 */

/** 画面の 言葉（content/ui.json）。まだ 無い キーは 空の 文に する（看板は 無地で 出る）。 */
const UI_TEXT = ui.text as Record<string, string>;
const label = (key: string): string => UI_TEXT[key] ?? "";
const SIGN_KEY = "nomikai.sign";
/** 伝票の 字（上級の 割り勘）。 */
const RECEIPT_KEYS = {
  title: "nomikai.receiptTitle",
  people: "nomikai.receiptPeople",
  items: "nomikai.receiptItems",
  total: "nomikai.receiptTotal",
  price: "nomikai.receiptPrice",
} as const;
const MENU_KEYS = [
  "nomikai.menu1",
  "nomikai.menu2",
  "nomikai.menu3",
  "nomikai.menu4",
  "nomikai.menu5",
];

/**
 * 復習で とちゅうの 場面から 始める ときの 見た目。台本の section の id → その 時点で すんでいる fx。
 * （台本が できたら ここに 書く。無ければ、はじめの 見た目から 始まる。）
 */
const DONE_AT: Record<string, string[]> = {};
/** 短冊の メニュー（左から 3まい）の ことば（content/words.json の id。押すと ことばの カードが 出る）。 */
const WORD_STRIPS = ["yakitori", "karaage", "edamame"];

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };
/** 店員（名前の 無い 人）。こん色の 服。 */
const WAITER: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  figure: "f",
  hair: "#2b2019",
  hairStyle: "highpony",
  height: 160,
  eyes: "softCat",
  suit: "#27375a",
  shirt: "#ffffff",
  tie: "#27375a",
  pants: "#2c2f36",
  bag: false,
  casualStyle: "happi",
  coat: "#27375a",
  coat2: "#fff6e6",
  mouth: "happy",
  hat: "hachimaki",
  hatColor: "#ffffff",
  bagStyle: "none",
} as AvatarConfig;
/** カウンターの 中の 店の 人（名前の 無い 人）。 */
const MASTER: AvatarConfig = {
  ...npcLook(3, "suit"),
  hairStyle: "buzz",
  hair: "#3a3a3a",
  height: 170,
  suit: "#f4f1ea",
  shirt: "#ffffff",
  tie: "#f4f1ea",
  pants: "#27375a",
  glasses: false,
  bag: false,
  outfit: "casual",
  casualStyle: "apron",
  coat: "#27375a",
  coat2: "#f4f1ea",
  eyes: "small",
  eyebrow: "thick",
  beard: "stubble",
  mouth: "grin",
  hat: "towel",
  hatColor: "#ffffff",
  faceShape: "classic",
  bagStyle: "none",
};
/** 部長（名前の 無い 人。年上の 上司）。 */
const BOSS: AvatarLook = {
  ...npcLook(0, "suit"),
  figure: "m",
  hairStyle: "allback",
  hair: "#8d8d8d",
  height: 172,
  glasses: true,
  suit: "#3a3d45",
  tie: "#7a1c2b",
  eyes: "calm",
  bag: false,
  glassesStyle: "square",
  eyebrow: "thick",
  cheek: "oval",
  wrinkle: true,
  suitStyle: "three",
};
const mate = (i: number): AvatarConfig => ({ ...npcLook(i, "suit"), bag: false });
const guest = (i: number): AvatarConfig => ({ ...npcLook(i, "casual"), bag: false });

// ── テーブルと 席 ──
const TX = -1.3;
/** 店の 名前と 短冊の まん中（x）。入口から 見て、テーブルの 上の 明かりに かくれない ように 少し 右へ。 */
const SIGN_X = TX + 0.3;
const TZ = -0.6;
const TOP_Y = 0.74;
const TABLE: Rect = { minX: TX - 0.55, maxX: TX + 0.55, minZ: -2.3, maxZ: 1.1 };
const AX = TX + 1.0;
const BX = TX - 1.0;
const YAW_A = -Math.PI / 2;
const YAW_B = Math.PI / 2;
const ROW_Z = [0.5, -0.6, -1.7] as const;

interface Seat {
  id: "a1" | "a2" | "a3" | "b1" | "b2" | "b3";
  pos: V3;
  yaw: number;
  /** 飲み物を 置く 所と、乾杯で 上げる 所。 */
  glass: V3;
  cheers: V3;
}
const SEATS: Seat[] = (["a", "b"] as const).flatMap((row) =>
  ROW_Z.map((z, i) => {
    const side = row === "a" ? 1 : -1;
    return {
      id: `${row}${i + 1}` as Seat["id"],
      pos: [row === "a" ? AX : BX, 0, z] as V3,
      yaw: row === "a" ? YAW_A : YAW_B,
      glass: [TX + side * 0.37, TOP_Y, z + side * 0.2] as V3,
      cheers: [TX + side * 0.11, TOP_Y + 0.44, z + (TZ - z) * 0.45] as V3,
    };
  }),
);
const seat = (id: Seat["id"]): Seat => SEATS.find((s) => s.id === id)!;
const MY_SEAT = seat("a1");
const MID_SEAT = seat("a2");
const BACK_SEAT = seat("b3");
const HENDY_SEAT = seat("b2");

// ── 上級の 座敷（docs/design/08_ランチと飲み会.md §3-5）──
// 長い テーブルの 所を、一段 高い たたみの 床（小上がり）に する。席・飲み物・料理・伝票の 場所は 初級と 同じ。
// 床の 高さ ＋ 座卓の 高さ ＝ 初級の テーブルの 高さ（TOP_Y）なので、テーブルの 上の 物は そのまま 使える。
/** 上級（nomikai-adv）の ときだけ 座敷に する。初級は テーブルの まま。 */
const ZASHIKI_STAGE = "nomikai-adv";
/** 忘年会（docs/design/13_週ごとの並び.md §21）。席は 初級と 同じで、部長も はじめから いる。みんな お茶で、鍋を 食べる。 */
const BONENKAI_STAGE = "bonenkai";
/** 立って 話す 人（自分の 席の うしろ）の 方へ、いすの 上で 少し 向く。 */
const toSpeaker = (s: Seat): number => {
  const to = Math.atan2(AX + 0.75 - s.pos[0], MY_SEAT.pos[2] - s.pos[2]);
  const turn = Math.atan2(Math.sin(to - s.yaw), Math.cos(to - s.yaw));
  return s.yaw + THREE.MathUtils.clamp(turn, -0.95, 0.95);
};
/** 立つ ときの、いすの うしろへの 下がり（大阪締め）。 */
const STAND_BACK = 0.62;
/** 座敷の 床の 高さ（m）。 */
const ZA_H = 0.34;
/**
 * 座布団に 座った 人の 高さ（座布団の 上の 面）。座敷では Chibi を 床に 座る 形（正座・くずす）に して、
 * Chibi の 原点（おしりを のせる 面）を ここに 置く。
 */
const ZA_SIT_Y = ZA_H + ZABUTON_TOP;
/** 座敷の 人が 足を くずす 間（ミリ秒。1人ずつ 少し おくれて くずす）。 */
const KUZUSU_STEP = 380;
const ZA: Rect = { minX: BX - 0.6, maxX: AX + 0.42, minZ: -2.65, maxZ: 1.3 };
// 座敷は 個室（ふすまと しょうじの かべで かこむ。tomy さん 2026-12-09「座敷の 場合は 個室が ほとんど」）。
// 入口は 右の かべ（通路の 側）の 引き戸。戸の 前に くつぬぎ石。
/** 個室の かべの 線（座敷の 床の はしの 少し 外）。 */
const ROOM: Rect = {
  minX: ZA.minX - 0.03,
  maxX: ZA.maxX + 0.03,
  minZ: ZA.minZ - 0.03,
  maxZ: ZA.maxZ + 0.03,
};
/** ふすま・しょうじの 高さ（たたみから 鴨居の 下まで）と、上の らんま（木の 格子）の 高さ。 */
const ROOM_PANEL_H = 1.78;
const ROOM_RAMMA_H = 0.42;
/** 個室の 入口の 引き戸（右の かべ。自分の 席の 横）。 */
const ROOM_DOOR_Z = MY_SEAT.pos[2];
const ROOM_DOOR_W = 0.86;
/** カメラが かべの 外に ある とき、その かべを うすく する（中の 物が 見える ように）。 */
const WALL_FADE = 0.12;
/** 座敷の 全体を 見せる アップの ときの うすさ（しょうじの 紙が すける くらい。個室だと 分かる）。 */
const WALL_FADE_OVERVIEW = 0.55;
/** くつを ぬぐ 石（個室の 入口の 引き戸の 前）。 */
const STEP_STONE: V3 = [ZA.maxX + 0.2, 0, ROOM_DOOR_Z];
// げた箱は 店の 入口（tomy さん 2026-12-09「座敷で 下駄箱が ある 場合は 店の 入口」）。
// 入口の 内がわは 石の 土間。げた箱は 土間の 左の はしに、前を 入口の 方（+x）に 向けて 立てる。
/** げた箱（店の 入口の 土間の 左。前は +x）。 */
const GETA: V3 = [-1.0, 0, 3.36];
const GETA_W = 1.1;
const GETA_RECT: Rect = {
  minX: GETA[0] - 0.22,
  maxX: GETA[0] + 0.22,
  minZ: GETA[2] - GETA_W / 2 - 0.04,
  maxZ: 4,
};
/** げた箱の 前（くつを ぬぐ 所）。 */
const GETA_FRONT: [number, number] = [GETA[0] + 0.65, GETA[2] - 0.05];
/** 入口の 土間（石の 床）の はんい。おくの はしに 上がりかまち（木の ふち）。 */
const DOMA: Rect = { minX: GETA[0] - 0.25, maxX: 1.45, minZ: 2.75, maxZ: 3.95 };
/** 重ねた 予備の 座布団（座敷の 左の おくの すみ。「なぜ？」の 印を 置く）。 */
const ZA_SPARE: V3 = [ZA.minX + 0.36, ZA_H, ZA.minZ + 0.3];
/** 自分の げた箱の 番号（札の 字。3D の 中に 書く）。 */
const MY_GETA = 12;
/** 札を 持って いる 所（げた箱の 前。げた箱の アップの カメラの 方を 向く）。 */
const TAG_POS: V3 = [GETA[0] + 0.5, 0.98, GETA[2] - 0.4];

const DOOR_X = 0.5;
const WAITER_DOOR: V3 = [1.5, 0, 1.6];
const WAITER_DOOR_YAW = -0.62;
const WAITER_TABLE: V3 = [TX - 0.55, 0, 1.8];
const WAITER_TABLE_YAW = 2.27;
/** 上級: 店員は 個室の 開いた 引き戸の 前に 立つ（テーブルの 横は、しょうじの かべの 外に なる）。 */
const WAITER_ROOM: V3 = [ROOM.maxX + 0.55, 0, ROOM_DOOR_Z];
const WAITER_ROOM_YAW = -Math.PI / 2;
const REGISTER: V3 = [3.9, 0, 3.1];

const WAITER_SHOT_DOOR: Shot = { pos: [0.2, 1.45, 3.5], look: [1.5, 1.0, 1.6], fov: 50 };
const WAITER_SHOT_TABLE: Shot = { pos: [-0.1, 1.35, 0.9], look: [-1.85, 0.95, 1.8], fov: 50 };
/** 上級: 座卓の 上から、自分の 頭ごしに 引き戸の 店員を 見る。 */
const WAITER_SHOT_ROOM: Shot = {
  // 座って いる 自分の 頭に かくれない ように、少し 上の 横から 見る
  pos: [WAITER_ROOM[0] - 1.45, 1.95, ROOM_DOOR_Z + 0.45],
  look: [WAITER_ROOM[0], 0.9, ROOM_DOOR_Z],
  fov: 50,
};

const WALK: Rect[] = [{ minX: -4.7, maxX: 4.7, minZ: -3.7, maxZ: 3.7 }];
const BLOCKS: Rect[] = [
  TABLE,
  ...SEATS.map((s) => ({
    minX: s.pos[0] - 0.25,
    maxX: s.pos[0] + 0.25,
    minZ: s.pos[2] - 0.25,
    maxZ: s.pos[2] + 0.25,
  })),
  // 左の かべの 長いすの 席（2つ）
  { minX: -5, maxX: -3.55, minZ: -3.3, maxZ: 1.0 },
  // 左の おくの すみ（ビールの ケース）
  { minX: -5, maxX: -4.2, minZ: -4, maxZ: -3.3 },
  // 左の 手前の テーブル
  { minX: -4.35, maxX: -2.45, minZ: 2.2, maxZ: 3.0 },
  // おくの カウンターと いす
  { minX: 0.9, maxX: 5, minZ: -4, maxZ: -1.45 },
  // 右の かべの 冷蔵庫
  { minX: 4.15, maxX: 5, minZ: -1.45, maxZ: -0.15 },
  // 右の 2人がけの テーブル
  { minX: 3.5, maxX: 4.3, minZ: 0.05, maxZ: 1.75 },
  // レジの 台
  { minX: 2.85, maxX: 5, minZ: 2.7, maxZ: 3.6 },
  // 入口の 横の コートかけ
  { minX: 1.8, maxX: 2.3, minZ: 3.35, maxZ: 3.9 },
];

/** 赤ちょうちんの 場所（x・z）。高さは 同じ。 */
const LANTERN_Y = 2.28;
const LANTERNS: [number, number][] = [
  [1.2, -2.05],
  [2.2, -2.05],
  [3.2, -2.05],
  [4.2, -2.05],
  [-0.75, 3.55],
  [1.75, 3.55],
  [-4.3, -3.0],
  [-4.3, 1.3],
  [4.4, 1.9],
];
/** 赤ちょうちん（日本の 素材 shop/chochin）の 大きさと、下の はしの 高さ（ちょうちんの まん中が LANTERN_Y）。 */
const CHOCHIN_S = 0.85;
const CHOCHIN_Y = LANTERN_Y - 0.28 * CHOCHIN_S;
/** ちょうちんの 上の はし（つるす ひもの 下の はし）。 */
const CHOCHIN_TOP = CHOCHIN_Y + 0.72 * CHOCHIN_S;
/** おくの カウンター（shop/counter は 1.2 m。横に のばして 3つで x 0.9〜4.9）。 */
const COUNTER_SX = 4.0 / 3.6;
const COUNTER_X = [0, 1, 2].map((i) => 0.9 + 1.2 * COUNTER_SX * (i + 0.5));
/** ほかの 客の テーブルと カウンターの 料理。 */
const OTHER_DISHES: { dish: "yakitori" | "karaage"; p: V3; r: number }[] = [
  { dish: "karaage", p: [-3.52, 0.75, 2.68], r: 0 },
  { dish: "yakitori", p: [3.78, 0.75, 0.98], r: Math.PI / 2 },
  { dish: "yakitori", p: [-4.07, 0.75, -2.12], r: Math.PI / 2 },
  { dish: "karaage", p: [-4.07, 0.75, -0.02], r: 0 },
  { dish: "yakitori", p: [1.2, 0.95, -2.2], r: 0 },
  { dish: "karaage", p: [3.0, 0.95, -2.2], r: 0 },
];
/** 長い テーブルの 上の 明かり（紙の かさ）。 */
const LAMP_Z = [0.5, -0.7];
const LAMP_Y = 2.2;
const LAMP_R = 0.21;
const LAMP_H = 0.24;

/** 床（つやの ある こい 木の 板。明かりの 下が あたたかく 光る）。 */
const FLOOR: [number, number, number, number] = [-5, -4, 5, 4];
const floorWith = (zashiki: boolean) =>
  plankFloor(FLOOR, {
    tones: ["#a86a43", "#9a5f3d", "#b1744a", "#a2663f", "#ba7d50"],
    wide: 0.2,
    marks: (ctx) => {
      // すみは 青むらさきに しずむ
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = "#e9d3c4";
      ctx.fillRect(-5, -4, 10, 8);
      ctx.globalCompositeOperation = "source-over";
      // 明かりの 下
      const lit = (x: number, z: number, w: number, d: number, k: number) => {
        const a = (v: number) => Math.round(v * k * 255).toString(16);
        pool(ctx, x, z, w, d, `#ff9646${a(0.34)}`);
        pool(ctx, x, z, w * 0.6, d * 0.6, `#ffd68c${a(0.36)}`);
      };
      lit(TX, TZ, 2.7, 3.1, 1);
      lit(2.7, -1.3, 2.9, 1.3, 0.9);
      lit(DOOR_X, 2.9, 2.3, 1.5, 0.85);
      lit(-4.1, -3.0, 1.3, 1.2, 0.6);
      lit(-3.6, 1.9, 1.7, 1.7, 0.55);
      lit(3.9, 1.6, 1.8, 1.9, 0.75);
      if (zashiki) {
        // 土間の 石の 目地
        ctx.fillStyle = "#77726a";
        ctx.fillRect(DOMA.minX, DOMA.minZ, DOMA.maxX - DOMA.minX, DOMA.maxZ - DOMA.minZ);
      }
    },
  });
const FLOOR_TABLE = floorWith(false);
const FLOOR_ZASHIKI = floorWith(true);

/** かべの 明かり（cafe/sconce）の 場所と、かべの 向き。 */
const SCONCES: readonly { p: V3; r: number; face: Pool["face"] }[] = [
  { p: [-4.96, 0, 0.75], r: Math.PI / 2, face: "x+" },
  { p: [-4.96, 0, -2.95], r: Math.PI / 2, face: "x+" },
  { p: [-2.6, 0, 3.96], r: Math.PI, face: "z-" },
  { p: [3.0, 0, 3.96], r: Math.PI, face: "z-" },
  { p: [-3.3, 0, -3.96], r: 0, face: "z+" },
  { p: [0.45, 0, -3.96], r: 0, face: "z+" },
];
/** 中から 光る 赤ちょうちんと、和紙の かさ。 */
const SHELLS: Shell[] = [
  ...LANTERNS.map(([x, z]) => ({
    at: [x, LANTERN_Y, z] as V3,
    r: 0.142,
    h: 0.5,
    color: "#ff7a1a",
    k: 0.62,
  })),
  ...LAMP_Z.map((z) => ({
    at: [TX, LAMP_Y, z] as V3,
    r: LAMP_R,
    h: 0.26,
    color: "#ffb45c",
    k: 0.34,
  })),
];
const LAMP_HALOS: Halo[] = [
  ...LANTERNS.map(([x, z]): Halo => [x, LANTERN_Y, z, 0.5, "#ff5a20"]),
  ...LAMP_Z.map((z): Halo => [TX, LAMP_Y - 0.06, z, 0.62, "#ffb765"]),
  ...SCONCES.map(({ p, r }): Halo => [
    p[0] + Math.sin(r) * 0.2,
    1.86,
    p[2] + Math.cos(r) * 0.2,
    0.34,
    "#ffb060",
  ]),
];
/** 店の 明かりが 当たる 所（かべ・天井・机・たなの うしろ）。 */
const lightAt = (zashiki: boolean): Pool[] => [
  // かべの 明かり: かべに 丸い 光
  ...SCONCES.map(({ p, face }): Pool => {
    const [x, , z] = p;
    const side = face[0] === "x";
    return {
      at: [side ? Math.sign(x) * 4.985 : x, 1.95, side ? z : Math.sign(z) * 3.985],
      face,
      size: [1.7, 1.5],
      color: "#ff9d4a",
      k: 0.42,
    };
  }),
  // ちょうちんと かさの 上の 天井
  ...LANTERNS.map(([x, z]): Pool => ({
    at: [x, 2.985, z],
    face: "down",
    size: [1.7, 1.7],
    color: "#ff7d3c",
    k: 0.24,
  })),
  { at: [TX, 2.985, TZ], face: "down", size: [2.9, 3.6], color: "#ffb060", k: 0.34 },
  // テーブルの 上
  { at: [TX, TOP_Y + 0.004, TZ], face: "up", size: [1.5, 3.9], color: "#ffbf78", k: 0.22 },
  // カウンターの 上と、お酒の たなの うしろ
  { at: [2.9, 0.956, -2.4], face: "up", size: [4.4, 1.0], color: "#ffb066", k: 0.24 },
  ...[1.35, 2.45, 3.35, 4.45].map((x): Pool => ({
    at: [x, 1.62, -3.9],
    face: "z+",
    size: [1.5, 1.7],
    color: "#ffb25c",
    k: 0.5,
  })),
  // 看板の 下・のれんの まわり
  { at: [SIGN_X, 2.05, -3.985], face: "z+", size: [3.6, 1.9], color: "#ff9d4a", k: 0.2 },
  { at: [DOOR_X, 1.9, 3.985], face: "z-", size: [3.0, 2.0], color: "#ff8f44", k: 0.26 },
  // 座敷の たたみ
  ...(zashiki
    ? [
        {
          at: [TX, ZA_H + 0.008, TZ] as V3,
          face: "up" as const,
          size: [3.4, 4.2] as const,
          color: "#ffb873",
          k: 0.2,
        },
      ]
    : []),
];
const LIGHT_TABLE = lightAt(false);
const LIGHT_ZASHIKI = lightAt(true);
/** カウンターの 中の 湯気（やきとりの 焼き台・なべ）。顔と 字の 前には 出さない。 */
const STEAMS: Puff[] = [
  [1.75, 1.0, -2.62, 0.5, 0.75],
  [2.35, 1.0, -2.75, 0.42, 0.62],
  [3.75, 1.0, -2.68, 0.55, 0.8],
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

// ── 形を 作る 道具 ──
function lump(r: number, color: string, pos: V3, scale: V3 = [1, 1, 1]): THREE.BufferGeometry {
  const g = paint(new THREE.DodecahedronGeometry(r, 0), color);
  g.scale(...scale);
  g.translate(...pos);
  return g;
}
function ball(r: number, color: string, pos: V3, sy = 1): THREE.BufferGeometry {
  const g = paint(new THREE.SphereGeometry(r, 10, 8), color);
  g.scale(1, sy, 1);
  g.translate(...pos);
  return g;
}
/** 昔ふうの ポスター（izakaya-posters の 絵。木の 細い わく）。face: かべが 向いて いる 向き。 */
function poster(
  pos: V3,
  face: "x+" | "x-" | "z+" | "z-",
  w: number,
  h: number,
  cell: number,
): THREE.BufferGeometry[] {
  const yaw = { "x+": Math.PI / 2, "x-": -Math.PI / 2, "z+": 0, "z-": Math.PI }[face];
  const parts = [
    box(w + 0.05, h + 0.05, 0.02, "#d9ab74", { surf: null }),
    artPart("izakaya-posters", { at: [0, 0, 0.0125], size: [w, h], cell }),
  ];
  for (const g of parts) g.rotateY(yaw).translate(...pos);
  return parts;
}

/** ビールの ジョッキ（下の 面が 原点）。 */
function beerGeo(): THREE.BufferGeometry {
  return merge([
    cyl(0.047, 0.12, "#f2ad2e", { pos: [0, 0.06, 0] }, 10),
    cyl(0.05, 0.035, "#fffdf5", { pos: [0, 0.137, 0] }, 10),
    box(0.02, 0.075, 0.03, "#e6eef2", { pos: [0.062, 0.065, 0] }),
  ]);
}
/** ウーロン茶の 細長い グラス（下の 面が 原点）。 */
function teaGeo(): THREE.BufferGeometry {
  return merge([
    cyl(0.036, 0.15, "#8a4a1c", { pos: [0, 0.075, 0] }, 10),
    cyl(0.038, 0.016, "#e3f2f8", { pos: [0, 0.158, 0] }, 10),
    box(0.03, 0.02, 0.03, "#f4fbff", { pos: [0.005, 0.146, 0.004], rot: [0, 0.5, 0] }),
  ]);
}
/** えだまめ（青い 小さい はち）。 */
function edamameGeo(): THREE.BufferGeometry {
  return merge([
    cyl(0.11, 0.05, "#3f5f8a", { pos: [0, 0.025, 0] }, 12),
    cyl(0.095, 0.012, "#e9f1f7", { pos: [0, 0.05, 0] }, 12),
    ...Array.from({ length: 9 }, (_, i) => {
      const a = i * 2.4;
      const r = 0.02 + (i % 3) * 0.022;
      return box(0.075, 0.02, 0.026, i % 2 === 0 ? "#6fbf4a" : "#84cf5a", {
        pos: [Math.cos(a) * r, 0.062 + (i % 3) * 0.012, Math.sin(a) * r],
        rot: [0, a * 1.3, 0.15],
      });
    }),
  ]);
}
/** 取りばし（赤い はし 2本と、白い はしおき）。 */
function toribashiGeo(): THREE.BufferGeometry {
  return merge([
    box(0.07, 0.018, 0.03, "#fffaf0", { pos: [0, 0.009, 0.11] }),
    box(0.009, 0.009, 0.3, "#c0392b", { pos: [-0.012, 0.024, 0], rot: [0.03, 0.03, 0] }),
    box(0.009, 0.009, 0.3, "#c0392b", { pos: [0.012, 0.024, 0], rot: [0.03, -0.03, 0] }),
    box(0.011, 0.011, 0.06, "#2b2422", { pos: [-0.015, 0.027, 0.125], rot: [0.03, 0.03, 0] }),
    box(0.011, 0.011, 0.06, "#2b2422", { pos: [0.015, 0.027, 0.125], rot: [0.03, -0.03, 0] }),
  ]);
}

/** 空の ジョッキ（下の 面が 原点。底に 少し 泡が 残る）。 */
function emptyGlassGeo(): THREE.BufferGeometry {
  return merge([
    cyl(0.047, 0.12, "#e3eef3", { pos: [0, 0.06, 0] }, 10),
    cyl(0.044, 0.012, "#fffdf5", { pos: [0, 0.008, 0] }, 10),
    box(0.02, 0.075, 0.03, "#e6eef2", { pos: [0.062, 0.065, 0] }),
  ]);
}
/** ビールの びん（茶色・白い ラベル。下の 面が 原点）。 */
function bottleGeo(): THREE.BufferGeometry {
  return merge([
    cyl(0.038, 0.2, "#6b3a16", { pos: [0, 0.1, 0] }, 12),
    cyl(0.039, 0.07, "#fffaf0", { pos: [0, 0.1, 0] }, 12),
    cyl(0.039, 0.018, "#c0392b", { pos: [0, 0.14, 0] }, 12),
    cyl(0.016, 0.09, "#6b3a16", { pos: [0, 0.245, 0] }, 8),
    cyl(0.019, 0.012, "#d9b24a", { pos: [0, 0.295, 0] }, 8),
  ]);
}

/** 大皿の サラダ（白い 大きい はちに レタス・トマト・きゅうり。下の 面が 原点）。 */
function saladGeo(): THREE.BufferGeometry {
  const parts = [
    cyl(0.15, 0.06, "#fffaf0", { pos: [0, 0.03, 0] }, 16),
    cyl(0.13, 0.012, "#f1ead8", { pos: [0, 0.058, 0] }, 16),
  ];
  for (let i = 0; i < 9; i += 1) {
    const a = i * 2.3;
    const r = 0.03 + (i % 3) * 0.03;
    parts.push(
      lump(
        0.045,
        i % 2 === 0 ? "#8fcf6a" : "#a9dc7c",
        [Math.cos(a) * r, 0.08, Math.sin(a) * r],
        [1.2, 0.6, 1],
      ),
    );
  }
  for (const [x, z] of [
    [0.05, 0.03],
    [-0.06, 0.05],
    [0.0, -0.07],
  ] as const)
    parts.push(ball(0.022, "#e2442c", [x, 0.105, z]));
  for (const [x, z] of [
    [-0.04, -0.03],
    [0.07, -0.04],
  ] as const)
    parts.push(cyl(0.02, 0.008, "#d8f0b0", { pos: [x, 0.11, z] }, 8));
  return merge(parts);
}
/** 取り皿（小さい 白い 皿）。full: サラダが のって いる。 */
function plateGeo(full: boolean): THREE.BufferGeometry {
  const parts = [
    cyl(0.075, 0.012, "#fffaf0", { pos: [0, 0.006, 0] }, 14),
    cyl(0.06, 0.004, "#efe6d2", { pos: [0, 0.013, 0] }, 14),
  ];
  if (full) {
    parts.push(lump(0.035, "#8fcf6a", [-0.01, 0.03, 0], [1.3, 0.55, 1]));
    parts.push(lump(0.028, "#a9dc7c", [0.022, 0.034, 0.012], [1.2, 0.5, 1]));
    parts.push(ball(0.014, "#e2442c", [0.0, 0.045, -0.02]));
  }
  return merge(parts);
}

const KARAAGE_POS: V3 = [TX, TOP_Y, 0.0];
const YAKITORI_POS: V3 = [TX, TOP_Y, -0.62];
const EDAMAME_POS: V3 = [TX, TOP_Y, -1.2];
const TORIBASHI_POS: V3 = [TX + 0.24, TOP_Y, 0.0];
const BOTTLE_POS: V3 = [TX + 0.1, TOP_Y, 0.4];
/** 自分の 席が テーブルの どちら側か（+1 = x が 大きい 側）。 */
const MY_SIDE = MY_SEAT.pos[0] > TX ? 1 : -1;
/** 伝票（テーブルの 入口の はし。自分の 席の 側を 向いて 少し 寝かせる）。 */
const RECEIPT_POS: V3 = [TX + 0.3, TOP_Y, 0.95];

// ── 上級の 空気読み（docs/design/08_ランチと飲み会.md §3-7）──
/** 大皿の サラダ（自分の 席の 近く。取りばしと びんの 横）。 */
const SALAD_POS: V3 = [TX - 0.12, TOP_Y, 0.72];
/** 取り皿（1人 1まい。その 人の 前）。 */
const plateAt = (s: Seat): V3 => {
  const side = s.pos[0] > TX ? 1 : -1;
  return [TX + side * 0.32, TOP_Y, s.pos[2] - side * 0.12];
};
/** 部長と 乾杯する ときの 部長の グラス（下の 面）と、自分の グラスを 出す 3つの 高さ（台本の 選ぶ 所で 決まる）。 */
const TOAST_BOSS: V3 = [TX - 0.11, TOP_Y + 0.44, -1.2];
const TOAST_X = TOAST_BOSS[0];
const TOAST_Z = TOAST_BOSS[2];
const TOAST_LEVELS = {
  high: TOAST_BOSS[1] + 0.17,
  same: TOAST_BOSS[1],
  low: TOAST_BOSS[1] - 0.13,
} as const;
type ToastLevel = keyof typeof TOAST_LEVELS;
/** 選んだ あと、自分の グラスが 行く 所（部長の グラスの すぐ 横。自分の 席の 側）。 */
const toastAt = (lv: ToastLevel): V3 => [TOAST_X, TOAST_LEVELS[lv], TOAST_Z + 0.1];
/** 注文の タブレット（自分の 席の 前。自分の 方を 向いて 少し 寝かせる）。 */
const TABLET_POS: V3 = [TX + 0.42, TOP_Y, -0.08];
const TABLET_TILT = -0.38;
const TABLET_W = 0.4;
const TABLET_H = 0.28;
/** 画面の 下の はしの 高さ（台の 上）。 */
const TABLET_BASE = 0.03;
/** タブレットの 1ページ目（メニュー）。「飲み物」を 押すと、2ページ目（飲み物 4つ）が 開く。 */
const TABLET_MENU = [
  { id: "tablet-drinks", key: "nomikai.tabletMenu1", color: "#d9921c" },
  { id: "tablet-food", key: "nomikai.tabletMenu2", color: "#4f8a4a" },
] as const;

/** 2ページ目の 飲み物（左上・右上・左下・右下）。id は 押した 合図の 名前。どれを 選んでも よい（自分の 飲み物）。 */
const TABLET_ITEMS = [
  { id: "tablet-beer", key: "nomikai.tablet1", color: "#d9921c" },
  { id: "tablet-highball", key: "nomikai.tablet2", color: "#b98a2a" },
  { id: "tablet-ginger", key: "nomikai.tablet3", color: "#c7a23a" },
  { id: "tablet-oolong", key: "nomikai.tablet4", color: "#8a4a1c" },
] as const;
/** 飲み物を 選んだ 合図。変数 nomimono に 名前が 入る。 */
const TABLET_CHOSEN = "tablet:chosen";
/** タブレットの 画面の 上の 点（u: 横・v: たて。画面の まん中が 0）→ 世界の 座標。 */
function tabletPoint(u: number, v: number, out = 0): V3 {
  // 画面の 横（local x）→ 世界の -z。たて（local y）→ 少し おくへ 寝た 上。表（local z）→ 自分の 方（+x）
  const c = Math.cos(TABLET_TILT);
  const s = Math.sin(TABLET_TILT);
  const y = TABLET_H / 2 + v;
  return [
    TABLET_POS[0] + y * s + out * c,
    TABLET_POS[1] + TABLET_BASE + y * c - out * s,
    TABLET_POS[2] - u,
  ];
}

/** 植木（コートかけの 横・台所の 横）。 */
const GREENS: GreenAt[] = [
  { p: [-4.5, 0, 3.5], s: 0.8, kind: "leafy" },
  { p: [4.55, 0, 0], s: 0.6, kind: "palm" },
];

export function IzakayaScene() {
  // 上級は 座敷（場面の 間は 変わらない）
  const zashiki = useMemo(() => usePlay.getState().stageId === ZASHIKI_STAGE, []);
  const bonenkai = useMemo(() => usePlay.getState().stageId === BONENKAI_STAGE, []);
  useSceneLayout({
    anchors: {
      // 入口から 少し 入った 所（入口の すぐ 前だと、カメラが 手前の かべに 当たって 真上からに なる）
      door: { pos: [0.0, 0, 1.9], yaw: Math.PI },
      "my-seat": {
        pos: zashiki ? [MY_SEAT.pos[0], ZA_SIT_Y, MY_SEAT.pos[2]] : MY_SEAT.pos,
        yaw: MY_SEAT.yaw,
      },
      "my-seat-stand": { pos: [AX + 0.75, 0, MY_SEAT.pos[2]], yaw: YAW_A },
      // 上級: 店の 入口の 土間（入って すぐ。げた箱の 方を 向く）
      entrance: { pos: [0.4, 0, 3.05], yaw: -1.35 },
      register: { pos: [REGISTER[0], 0, REGISTER[2] - 0.9], yaw: 0 },
    },
    walk: WALK,
    blocks: zashiki ? [ROOM, GETA_RECT, ...BLOCKS] : BLOCKS,
    shots: {
      ...(bonenkai ? BONENKAI_SHOTS : {}),
      // 上級: 店の 中から 座敷の 個室（しょうじの かべ・引き戸・中の たたみと 座卓）
      zashiki: { pos: [1.9, 2.05, 2.7], look: [-1.2, 0.7, -0.6], fov: 52 },
      // 上級: 自分の 座布団を 横の 前から（正座 → 足を くずす。くつしたの 足・座布団・座卓）
      "zashiki-seat": {
        pos: [AX - 0.55, 1.3, MY_SEAT.pos[2] + 1.55],
        look: [AX - 0.15, ZA_H + 0.3, MY_SEAT.pos[2] - 0.1],
        fov: 46,
      },
      // 上級: げた箱の アップ（札の 番号が 読める）
      getabako: { pos: [0.55, 1.55, 1.55], look: [GETA[0], 0.5, GETA[2] + 0.1], fov: 46 },
      // 上級: 個室の 入口の 引き戸（くつぬぎ石と 上がりかまち）
      "zashiki-door": {
        pos: [ROOM.maxX + 1.85, 1.45, ROOM_DOOR_Z + 0.45],
        look: [ROOM.maxX, 0.85, ROOM_DOOR_Z - 0.25],
        fov: 50,
      },
      waiter: WAITER_SHOT_DOOR,
      hendy: { pos: [TX + 0.55, 1.25, 0.0], look: [BX, 0.85, TZ], fov: 50 },
      // 自分の 席の 側から、テーブルの 全部と おくの かべ（看板・メニューの 札）
      table: { pos: [0.9, 2.1, 1.6], look: [TX - 0.2, 0.95, -1.0], fov: 55 },
      // テーブルの 上から、おくの 席（上座）
      "seat-back": { pos: [TX + 0.2, 1.7, 0.6], look: [BX, 0.75, BACK_SEAT.pos[2]], fov: 50 },
      // 上級の 空気読み（§3-7）: 部長と 乾杯する グラスの 高さ（横から。部長の 顔も 入る）
      toast: {
        pos: [TX + 0.95, TOAST_BOSS[1] + 0.16, TOAST_Z + 0.3],
        look: [TX - 0.2, TOAST_BOSS[1] + 0.08, TOAST_Z + 0.2],
        fov: 46,
      },
      // 上級の 空気読み: 注文の タブレットの アップ（自分の 席の 方から）
      tablet: {
        pos: [TABLET_POS[0] + 0.8, TOP_Y + 0.5, TABLET_POS[2]],
        look: [TABLET_POS[0], TOP_Y + 0.14, TABLET_POS[2]],
        fov: 44,
      },
      // 伝票の アップ（上級の 割り勘）
      receipt: {
        pos: [RECEIPT_POS[0] + 0.62, TOP_Y + 0.42, RECEIPT_POS[2]],
        look: [RECEIPT_POS[0], TOP_Y + 0.12, RECEIPT_POS[2]],
        fov: 45,
      },
    },
    camera: { mode: "follow", distance: 3.6, height: 2.4 },
    bounds: { minX: -4.85, maxX: 4.85, minZ: -3.8, maxZ: 3.85, maxY: 2.85 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const done = useMemo(() => DONE_AT[usePlay.getState().sectionId] ?? [], []);
  const [atTable, setAtTable] = useState(() => done.includes("waiter-come"));
  const [drinks, setDrinks] = useState(() => bonenkai || done.includes("drinks-come"));
  const [cheers, setCheers] = useState(false);
  const [food, setFood] = useState(() => done.includes("food-come"));
  const [lastOne, setLastOne] = useState(() => done.includes("karaage-last"));
  const [boss, setBoss] = useState(() => bonenkai || done.includes("boss-come"));
  // 忘年会: みんなが 立つ・手を たたく（大阪締め）
  const [stand, setStand] = useState(false);
  const [claps, setClaps] = useState(false);
  // 上級: 部長の グラスが 空・ビールの びん・伝票
  const [bossEmpty, setBossEmpty] = useState(false);
  const [bottle, setBottle] = useState(false);
  const [receipt, setReceipt] = useState(false);
  // 上級の 座敷: くつを げた箱に 入れた（札を ぬいた）・札を 手に 持って いる
  // （復習で 座敷に 上がった あとの 場面から 始める ときは、もう 入れて ある）
  const [shoesIn, setShoesIn] = useState(
    () => zashiki && usePlay.getState().sectionId !== "a00-zashiki",
  );
  const [tagInHand, setTagInHand] = useState(false);
  // 個室の 引き戸（座敷の 場面で 押して 開ける。ほかの 場面は 開いて いる）
  const [roomOpen, setRoomOpen] = useState(
    () => !zashiki || usePlay.getState().sectionId !== "a00-zashiki",
  );
  // 座敷の 座り方: はじめ（座敷の 場面）は 正座。部長の「足を くずして」の あと（fx: kuzusu）で くずす。
  // kuzushi は 足を くずした 人の 数（0 = みんな 正座。自分 → ほかの 人の 順に 1人ずつ）
  const [kuzushi, setKuzushi] = useState(() =>
    usePlay.getState().sectionId === "a00-zashiki" ? 0 : 99,
  );
  // 上級の 空気読み（§3-7）: 部長と 乾杯（部長の グラスが 上がる・自分の グラスを 出した 高さ）・
  // 大皿の サラダと 取り皿（みんなの 皿に のったか）・ヘンディさんの グラスが 空・注文の タブレット
  const [toastBoss, setToastBoss] = useState(false);
  const [toastMine, setToastMine] = useState<ToastLevel | null>(null);
  const [salad, setSalad] = useState(false);
  const [served, setServed] = useState(false);
  const [hendyEmpty, setHendyEmpty] = useState(false);
  const [tablet, setTablet] = useState<"off" | "menu" | "on" | "done">("off");
  // もう 1人の 同僚（A2）。自分が すわった あとに 来る
  // 忘年会の あいさつ: 立って 話す 自分の 方を みんなが 見る
  const speech = usePlay((s) => bonenkai && s.focus === "speech");
  const [joined, setJoined] = useState(() => bonenkai || done.length > 0);

  useEffect(() => {
    let timer = 0;
    let clapTimer = 0;
    const kuzusuTimers: number[] = [];
    const off = onFx((id) => {
      if (id === "tatsu") setStand(true);
      if (id === "suwaru") setStand(false);
      // 手拍子（うつ 数だけ 音を 出す）
      const te = /^te-(2|3)$/.exec(id);
      if (te) {
        setClaps(true);
        for (const s of te[1] === "3" ? [0, 260, 780] : [0, 520])
          kuzusuTimers.push(window.setTimeout(() => playSfx("clap"), s));
        window.clearTimeout(clapTimer);
        clapTimer = window.setTimeout(() => setClaps(false), 1500);
      }
      if (id === "waiter-come") setAtTable(true);
      if (id === "drinks-come") setDrinks(true);
      if (id === "food-come") setFood(true);
      if (id === "karaage-last") {
        setFood(true);
        setLastOne(true);
      }
      if (id === "boss-come") setBoss(true);
      if (id === "glass-empty") setBossEmpty(true);
      if (id === "bottle") setBottle(true);
      if (id === "pour") {
        setBottle(true);
        setBossEmpty(false);
      }
      if (id === "receipt") setReceipt(true);
      if (id === "shoes-in") {
        setShoesIn(true);
        setTagInHand(true);
      }
      if (id === "shoes-out") setShoesIn(false);
      if (id === "room-open") setRoomOpen(true);
      if (id === "kuzusu") {
        setKuzushi(1);
        for (let i = 1; i <= 5; i += 1)
          kuzusuTimers.push(window.setTimeout(() => setKuzushi(i + 1), i * KUZUSU_STEP));
      }
      // 部長と 乾杯（グラスの 高さ）。toast-high・toast-same・toast-low で 自分の グラスを その 高さへ
      if (id === "toast-boss") setToastBoss(true);
      if (id.startsWith("toast-") && id.slice(6) in TOAST_LEVELS) {
        setToastMine(id.slice(6) as ToastLevel);
        if (player.pose?.kind === "sit")
          player.emote = { kind: "raise", until: performance.now() + 2400 };
      }
      if (id === "toast-end") {
        setToastBoss(false);
        setToastMine(null);
      }
      // 大皿の サラダを 取り分ける
      if (id === "salad-come") setSalad(true);
      if (id === "salad-all") setServed(true);
      // ヘンディさんの グラスが 空 → タブレットで 注文 → 新しい 飲み物が 来る
      if (id === "hendy-empty") setHendyEmpty(true);
      if (id === "tablet") setTablet("menu");
      if (id === "tablet-page-drinks") setTablet("on");
      if (id === "tablet-done") setTablet("done");
      if (id === "hendy-refill") {
        setHendyEmpty(false);
        setTablet("off");
      }
      if (id === "kanpai") {
        setDrinks(true);
        setCheers(true);
        // 自分も 手を あげる（すわって いる とき）
        if (player.pose?.kind === "sit")
          player.emote = { kind: "raise", until: performance.now() + 2400 };
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setCheers(false), 2400);
      }
      // 座敷に 上がる 前（部長が 来る・くつを 入れる）は、まだ 来ない
      const beforeSit = zashiki && (id === "boss-come" || id === "shoes-in" || id === "room-open");
      if (id !== "waiter-come" && !beforeSit) setJoined(true);
    });
    return () => {
      off();
      window.clearTimeout(timer);
      window.clearTimeout(clapTimer);
      for (const k of kuzusuTimers) window.clearTimeout(k);
    };
  }, [zashiki]);

  // タブレットで 飲み物を 押したら、台本の 変数に 名前を 入れて 合図を 出す（コンビニの 商品と 同じ 形）
  useEffect(
    () =>
      questEvents.on((name) => {
        if (usePlay.getState().waitingFor !== TABLET_CHOSEN) return;
        const hit = TABLET_ITEMS.find((it) => name === `click:${it.id}`);
        if (!hit) return;
        usePlay.setState((s) => ({ vars: { ...s.vars, nomimono: label(hit.key) } }));
        // 台本は いま「click:tablet-…」を 受け取って、待ち直す ところ。待ち直した あとに 合図を 出す
        window.setTimeout(() => questEvents.emit(TABLET_CHOSEN), 0);
      }),
    [],
  );

  // 自分の 足（座敷: げた箱に くつを 入れたら くつした。座ると 正座 → くずす）。ほかの 場面では もどす
  const floorOf = (i: number): FloorSit | null =>
    zashiki ? (kuzushi > i ? "kuzusu" : "seiza") : null;
  useEffect(() => {
    player.socks = zashiki && shoesIn;
    player.floor = floorOf(0);
  });
  useEffect(
    () => () => {
      player.socks = false;
      player.floor = null;
    },
    [],
  );

  // 自分が すわったら、もう 1人の 同僚が 来る。札は かばんに しまう
  useFrame(() => {
    if (player.pose?.kind !== "sit") return;
    if (!joined) setJoined(true);
    if (tagInHand) setTagInHand(false);
  });

  // 店員の アップは、店員が いま いる 所を 写す
  useEffect(() => {
    useLayout.setState((s) => ({
      shots: {
        ...s.shots,
        waiter: atTable ? (zashiki ? WAITER_SHOT_ROOM : WAITER_SHOT_TABLE) : WAITER_SHOT_DOOR,
      },
    }));
  }, [atTable, zashiki]);

  const showWaiter = useWaiting("waiter");
  const choosing = useWaiting("seat-door");
  const showRegister = useWaiting("register");
  const showGeta = useWaiting("getabako");
  const showRoomDoor = useWaiting("zashiki-door");
  const focus = usePlay((s) => s.focus);
  const pickTablet = usePlay((s) => s.waitingFor === TABLET_CHOSEN);
  const pickTabletMenu = useWaiting("tablet-drinks");

  const low = useSettings((st) => st.quality) === "low";
  const geo = useMemo(() => roomGeometry(zashiki, low), [zashiki, low]);
  useEffect(() => () => geo.dispose(), [geo]);
  const zashikiExtra = useMemo(() => {
    if (!zashiki) return null;
    const w = ZA.maxX - ZA.minX;
    const d = ZA.maxZ - ZA.minZ;
    const cx = (ZA.minX + ZA.maxX) / 2;
    const cz = (ZA.minZ + ZA.maxZ) / 2;
    const tatami = tatamiGeo(w - 0.08, d - 0.08);
    tatami.translate(cx, ZA_H, cz);
    addWorldBoxUv(tatami, 0.9);
    const table = lowTableGeo(1.0, 3.3, ZA_H, TOP_Y);
    table.translate(TX, 0, TZ);
    addWorldBoxUv(table, 1.2);
    return { tatami, table };
  }, [zashiki]);
  const tatamiMat = useMemo(() => texturedFlatMaterial("tatami.webp", { roughness: 0.9 }), []);
  const oakMat = useMemo(() => texturedFlatMaterial("oak-grain.webp", { roughness: 0.78 }), []);
  useEffect(
    () => () => {
      zashikiExtra?.tatami.dispose();
      zashikiExtra?.table.dispose();
    },
    [zashikiExtra],
  );
  const beer = useMemo(() => beerGeo(), []);
  const tea = useMemo(() => teaGeo(), []);
  const edamame = useMemo(() => edamameGeo(), []);
  const toribashi = useMemo(() => toribashiGeo(), []);
  const emptyGlass = useMemo(() => emptyGlassGeo(), []);
  const beerBottle = useMemo(() => bottleGeo(), []);
  const saladBowl = useMemo(() => saladGeo(), []);
  const plateEmpty = useMemo(() => plateGeo(false), []);
  const plateFull = useMemo(() => plateGeo(true), []);

  const sign = label(SIGN_KEY);
  const menu = MENU_KEYS.map(label);

  // 席に いる 人（自分の 席 A1 は 入れない）
  const people: {
    seat: Seat;
    look: AvatarConfig;
    show: boolean;
    hendy?: boolean;
    boss?: boolean;
  }[] = useMemo(
    () => [
      { seat: HENDY_SEAT, look: HENDY, show: true, hendy: true },
      { seat: seat("b1"), look: mate(1), show: true },
      { seat: seat("a3"), look: mate(9), show: true },
      { seat: MID_SEAT, look: mate(4), show: joined },
      { seat: BACK_SEAT, look: BOSS, show: boss, boss: true },
    ],
    [joined, boss],
  );

  const waiterAt = atTable ? (zashiki ? WAITER_ROOM : WAITER_TABLE) : WAITER_DOOR;
  const waiterYaw = atTable ? (zashiki ? WAITER_ROOM_YAW : WAITER_TABLE_YAW) : WAITER_DOOR_YAW;

  return (
    <>
      {/* 夜の 店の あたたかい 明かり */}
      <hemisphereLight args={["#ffe2bd", "#a56a50", 1.4]} />
      <directionalLight position={[-3, 5, 2]} intensity={1.15} color="#ffe0b4" />
      <ambientLight intensity={0.42} color="#f3cfc4" />
      <pointLight position={[TX, 2.0, TZ]} intensity={12} distance={8} color="#ffc987" />
      <pointLight position={[2.9, 2.0, -1.7]} intensity={8} distance={7} color="#ff9e58" />
      <pointLight position={[DOOR_X, 2.2, 2.6]} intensity={6.5} distance={6} color="#ffa45c" />
      <color attach="background" args={["#2a1c18"]} />
      <mesh geometry={geo} material={FLAT} />
      <PartsArt geo={geo} tone="#f0dcc0" />
      {zashikiExtra && (
        <>
          <mesh geometry={zashikiExtra.tatami} material={tatamiMat} raycast={() => null} />
          <mesh geometry={zashikiExtra.table} material={oakMat} raycast={() => null} />
        </>
      )}
      <LifeFinish kind="izakaya" />
      <Surface draw={zashiki ? FLOOR_ZASHIKI : FLOOR_TABLE} extent={FLOOR} y={0.0172} />
      <LightPools pools={zashiki ? LIGHT_ZASHIKI : LIGHT_TABLE} shells={SHELLS} low={low} />
      <Halos at={LAMP_HALOS} strength={0.62} />
      {!low && <SoftSteam at={STEAMS} />}
      {/* 赤ちょうちん（日本の 素材。天井から つるす） */}
      <JpMany
        url="shop/chochin"
        at={LANTERNS.map(([x, z]) => ({ p: [x, CHOCHIN_Y, z] as V3, s: CHOCHIN_S }))}
      />
      {/* 入口の のれん（こん色。日本の 素材） */}
      <JpProp
        url="shop/noren"
        position={[DOOR_X, 1.56, 3.92]}
        rotationY={Math.PI}
        scale={[0.87, 1, 1]}
      />
      <WalkSurface size={[10, 8]} center={[0, 0]} />

      {/* 店の 名前（おくの かべ。こい 色の 板に 白い 字） */}
      <CanvasPanel
        width={2.7}
        height={0.56}
        position={[SIGN_X, 2.6, -3.96]}
        fontText={sign}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#3a1f18";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "#c9a15a";
          ctx.lineWidth = h * 0.05;
          ctx.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
          if (sign)
            drawRuby(ctx, sign, w / 2, h * 0.7, {
              size: h * 0.42,
              color: "#ffffff",
              align: "center",
            });
        }}
      />
      {/* 短冊の メニュー（おくの かべ。たてに 書く） */}
      {menu.map((name, i) => (
        <CanvasPanel
          key={i}
          width={0.24}
          height={0.6}
          position={[SIGN_X - 0.68 + i * 0.3, 1.95, -3.955]}
          fontText={name}
          deps={[name]}
          draw={(ctx, w, h) => drawStrip(ctx, w, h, name)}
        />
      ))}
      {/* 看板と 短冊の 字を 押すと、ことばの カードが 出る（docs/design/04_ことばと読む補助.md §3） */}
      {/* 日本の なぜ？（入口の のれん・カウンターの 上の 赤ちょうちん） */}
      <WhySpot why="noren" position={[DOOR_X, 1.86, 3.83]} size={[1.7, 0.5, 0.1]} markerUp={-0.7} />
      <WhySpot
        why="akachochin"
        position={[2.7, LANTERN_Y, -2.05]}
        size={[3.4, 0.45, 0.3]}
        markerUp={-0.62}
      />
      <WordSpot
        word="izakaya"
        position={[SIGN_X, 2.6, -3.93]}
        size={[2.7, 0.56]}
        markerUp={-0.72}
      />
      {WORD_STRIPS.map((word, i) => (
        <WordSpot
          key={word}
          word={word}
          position={[SIGN_X - 0.68 + i * 0.3, 1.95, -3.93]}
          size={[0.24, 0.6]}
          markerUp={-0.72}
        />
      ))}
      <WordSpot
        word="reji"
        position={[REGISTER[0], 1.75, REGISTER[2]]}
        size={[0.6, 0.3]}
        markerUp={0.16}
      />

      {/* おくの カウンター・お酒の たな・いす */}
      <Many
        url="cafe/bar-shelf"
        at={[
          { p: [1.9, 0, -3.66], r: 0 },
          { p: [3.9, 0, -3.66], r: 0 },
        ]}
      />
      {/* おくの カウンター（木の カウンター 3つ。日本の 素材。上の 面を 0.95 m に そろえ、x 0.9〜4.9 に のばす） */}
      {COUNTER_X.map((x) => (
        <JpProp key={x} url="shop/counter" position={[x, -0.05, -2.4]} scale={[COUNTER_SX, 1, 1]} />
      ))}
      {/* レジの 台 */}
      <Prop url="cafe/counter" position={[REGISTER[0], 0, REGISTER[2]]} rotationY={Math.PI} />
      {/* いす（木の いす）と、カウンターの ビールケースの いす（日本の 素材） */}
      <JpMany
        url="shop/chair"
        at={[
          // 座敷（上級）には いすを 置かない（座布団は 店の 形の 中）
          // 大阪締めで 立つ 間は、むこうがわの いすを かたづける（背もたれが 顔に かさなる）
          ...(zashiki
            ? []
            : SEATS.filter((s) => !(bonenkai && stand && s.id.startsWith("b"))).map((s) => ({
                p: s.pos,
                r: s.yaw,
              }))),
          { p: [-4.05, 0, 2.6], r: Math.PI / 2 },
          { p: [-2.75, 0, 2.6], r: -Math.PI / 2 },
          { p: [3.9, 0, 0.3], r: 0 },
          { p: [3.9, 0, 1.5], r: Math.PI },
        ]}
      />
      <JpMany
        url="shop/stool-crate"
        at={[1.3, 2.2, 3.1, 4.0].map((x) => ({ p: [x, 0, -1.75] as V3, r: Math.PI }))}
      />
      {/* ほかの 客の 料理（やきとり・からあげ。画質「軽い」では 置かない） */}
      {!low &&
        OTHER_DISHES.map((d, i) => (
          <JpDish key={i} dish={d.dish} position={d.p} rotationY={d.r} scale={0.95} count={3} />
        ))}
      <Many
        url="cafe/carafe"
        at={[
          { p: [1.25, 0.95, -2.5] },
          { p: [1.4, 0.95, -2.55] },
          { p: [3.5, 0.95, -2.5] },
          { p: [-3.95, 0.75, -2.35] },
          { p: [-3.4, 0.75, 2.75] },
          { p: [3.9, 0.75, 1.0] },
        ]}
      />
      <Many
        url="cafe/lantern"
        at={[{ p: [2.65, 0.95, -2.6] }, { p: [4.5, 0.95, -2.55] }, { p: [-3.95, 0.75, 0.05] }]}
      />
      <Many url="cafe/tray" at={[{ p: [1.9, 0.95, -2.45] }, { p: [4.0, 0.95, -2.45] }]} />
      <Many
        url="cafe/caddy"
        at={[
          { p: [2.3, 0.95, -2.2] },
          { p: [3.2, 0.95, -2.2] },
          ...(bonenkai ? [] : [{ p: [TX, TOP_Y, 0.85] as V3 }]),
          { p: [TX, TOP_Y, -2.05] },
          { p: [-3.95, 0.75, -2.0], r: Math.PI / 2 },
          { p: [-3.95, 0.75, -0.3], r: Math.PI / 2 },
        ]}
      />
      <Many
        url="cafe/menu-holder"
        at={[
          { p: [-4.1, 0.75, -2.2], r: Math.PI / 2 },
          { p: [-4.1, 0.75, -0.1], r: Math.PI / 2 },
          { p: [-3.4, 0.75, 2.45], r: 0 },
          { p: [3.9, 0.75, 0.75], r: Math.PI / 2 },
        ]}
      />
      <Prop url="cafe/herb-pot" position={[4.6, 0.95, -2.2]} />
      <Prop url="cafe/herb-pot" position={[REGISTER[0] + 0.75, 0.95, REGISTER[2]]} />
      <Prop url="cafe/pos" position={[REGISTER[0], 0.95, REGISTER[2]]} rotationY={Math.PI} />
      <Prop url="cafe/drinks-fridge" position={[4.62, 0, -0.8]} rotationY={-Math.PI / 2} />

      {/* 左の かべの 長いすの 席（2つ）と、左の 手前・右の 小さい テーブル */}
      <Many
        url="cafe/banquette"
        at={[
          { p: [-4.62, 0, -2.2], r: Math.PI / 2 },
          { p: [-4.62, 0, -0.1], r: Math.PI / 2 },
        ]}
      />
      <Many
        url="cafe/bistro-table"
        at={[
          { p: [-3.95, 0, -2.2] },
          { p: [-3.95, 0, -0.1] },
          { p: [-3.4, 0, 2.6] },
          { p: [3.9, 0, 0.9] },
        ]}
      />

      {/* 植物・時計・黒板・かべの 明かり・コートかけ */}
      <OfficeGreens at={GREENS} />
      <Prop url="office/coat-rack" position={[2.05, 0.17, 3.6]} />
      <Prop url="station/wall-clock" position={[4.98, 0, 2.3]} rotationY={-Math.PI / 2} />
      <Prop url="cafe/menu-board" position={[4.96, 0, 0.9]} rotationY={-Math.PI / 2} />
      <Many url="cafe/sconce" at={SCONCES.map(({ p, r }) => ({ p, r }))} />

      {/* 席に いる 人たち（ヘンディさん・同僚・部長） */}
      <Suspense fallback={null}>
        {people.map(
          (p, i) =>
            p.show && (
              <group
                key={p.seat.id}
                position={[
                  p.seat.pos[0] + (stand ? Math.sign(p.seat.pos[0] - TX) * STAND_BACK : 0),
                  zashiki ? ZA_SIT_Y : 0,
                  p.seat.pos[2],
                ]}
                rotation={[0, speech ? toSpeaker(p.seat) : p.seat.yaw, 0]}
              >
                <Chibi
                  config={p.look}
                  motion={
                    stand
                      ? claps
                        ? "clap"
                        : p.hendy && line?.who === "hendy"
                          ? "talking"
                          : "idle"
                      : cheers || (p.boss && toastBoss)
                        ? "sit-raise"
                        : (p.hendy && line?.who === "hendy") || (p.boss && line?.who === "boss")
                          ? "talking"
                          : "sitting"
                  }
                  seated={!stand}
                  floor={floorOf(i + 1)}
                  socks={zashiki}
                  phase={i * 0.31}
                  expression={p.hendy || cheers ? "happy" : "normal"}
                />
              </group>
            ),
        )}
        {/* カウンターの 客（2人）と 店の 人、左の 手前の テーブルの 客（2人）。
            上級の 店は 入口で くつを ぬぐ 店なので、客は みんな くつした */}
        <group position={[1.3, 0, -1.75]} rotation={[0, Math.PI, 0]}>
          <Chibi
            detail="far"
            socks={zashiki}
            config={guest(6)}
            motion="sitting"
            seated
            phase={0.2}
          />
        </group>
        <group position={[3.1, 0, -1.75]} rotation={[0, Math.PI, 0]}>
          <Chibi
            detail="far"
            socks={zashiki}
            config={mate(7)}
            motion="sitting"
            seated
            phase={0.55}
          />
        </group>
        <group position={[2.6, 0, -3.05]}>
          <Chibi config={MASTER} motion="idle" phase={0.4} expression="happy" />
        </group>
        <group position={[-4.05, 0, 2.6]} rotation={[0, Math.PI / 2, 0]}>
          <Chibi
            detail="far"
            socks={zashiki}
            config={guest(10)}
            motion="talking"
            seated
            phase={0.7}
            expression="happy"
          />
        </group>
        <group position={[-2.75, 0, 2.6]} rotation={[0, -Math.PI / 2, 0]}>
          <Chibi
            detail="far"
            socks={zashiki}
            config={guest(12)}
            motion="sitting"
            seated
            phase={0.9}
          />
        </group>
      </Suspense>

      {/* 飲み物（fx: drinks-come。同僚は ビール、自分は ウーロン茶。fx: kanpai で 上げる） */}
      {drinks &&
        SEATS.map((s) => {
          const mine = s.id === "a1";
          const taken = mine || people.some((p) => p.seat.id === s.id && p.show);
          if (!taken) return null;
          const empty =
            (s.id === BACK_SEAT.id && bossEmpty) || (s.id === HENDY_SEAT.id && hendyEmpty);
          // 部長と 乾杯（§3-7）: 部長の グラスと、自分が 選んだ 高さの グラスだけ 上がる
          const toastTo =
            s.id === BACK_SEAT.id && toastBoss
              ? TOAST_BOSS
              : mine && toastMine
                ? toastAt(toastMine)
                : null;
          return (
            <Glass
              key={s.id}
              geo={mine || bonenkai ? tea : empty ? emptyGlass : beer}
              from={s.glass}
              to={toastTo ?? s.cheers}
              up={cheers || toastTo !== null}
            />
          );
        })}
      {/* 大皿の サラダと 取り皿（§3-7）。どう 取るかは 台本で 選ぶ。みんなの 皿に のったら、大皿は 少し 減る */}
      {salad && (
        <>
          <mesh
            geometry={saladBowl}
            material={FLAT}
            position={SALAD_POS}
            scale={served ? [1, 0.7, 1] : 1}
            raycast={() => null}
          />
          {SEATS.map((s) => (
            <mesh
              key={s.id}
              geometry={served ? plateFull : plateEmpty}
              material={FLAT}
              position={plateAt(s)}
              raycast={() => null}
            />
          ))}
        </>
      )}
      {/* 注文の タブレット（§3-7）。自分の 飲み物の 名前を 押して 注文する（字は 3D の 中に 書く。必ず守るルール10） */}
      {tablet !== "off" && (
        <OrderTablet
          page={tablet === "menu" ? "menu" : "drinks"}
          done={tablet === "done"}
          on={tablet === "menu" ? pickTabletMenu : pickTablet}
        />
      )}

      {/* 料理（fx: food-come。大皿の から揚げ・えだまめ・やきとり・取りばし） */}
      {food && (
        <>
          <JpDish dish="karaage" position={KARAAGE_POS} count={lastOne ? 1 : 5} scale={1.35} />
          <JpDish dish="yakitori" position={YAKITORI_POS} scale={1.25} />
          <mesh geometry={edamame} material={FLAT} position={EDAMAME_POS} />
          <mesh geometry={toribashi} material={FLAT} position={TORIBASHI_POS} />
        </>
      )}

      {bonenkai && <BonenkaiTable />}

      {/* 上級: ビールの びん（fx: bottle）と 伝票（fx: receipt） */}
      {bottle && (
        <mesh geometry={beerBottle} material={FLAT} position={BOTTLE_POS} raycast={() => null} />
      )}
      {receipt && <Receipt />}
      {receipt && (
        <WordSpot
          word="denpyo"
          position={[RECEIPT_POS[0], RECEIPT_POS[1] + 0.12, RECEIPT_POS[2]]}
          size={[0.3, 0.24]}
          markerUp={0.14}
        />
      )}
      {/* 上級の 座敷: 店の 入口の げた箱（押すと くつを 入れて 札を 取る）・手に 持った 札・
          個室の かべと 引き戸・「なぜ？」2つ */}
      {zashiki && (
        <>
          <Getabako
            position={GETA}
            rotationY={Math.PI / 2}
            width={GETA_W}
            taken={shoesIn ? MY_GETA : undefined}
          />
          {tagInHand && (
            <WoodTag position={TAG_POS} rotation={[0, 2.75, 0.1]} num={MY_GETA} scale={1.2} />
          )}
          <Interactable
            id="getabako"
            approach={GETA_FRONT}
            marker={[GETA[0], 1.45, GETA[2]]}
            disabled={!showGeta}
          >
            <mesh position={[GETA[0], 0.55, GETA[2]]}>
              <boxGeometry args={[0.4, 1.1, GETA_W]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </Interactable>
          <WhySpot
            why="getabako"
            position={[GETA[0] + 0.05, 0.75, GETA[2] + 0.3]}
            size={[0.3, 0.5, 0.4]}
            markerUp={0.45}
          />
          <RoomWalls open={roomOpen} overview={focus === "zashiki" || focus === "zashiki-door"} />
          <Interactable
            id="zashiki-door"
            approach={[ROOM.maxX + 0.62, ROOM_DOOR_Z]}
            marker={[ROOM.maxX + 0.05, ZA_H + 1.25, ROOM_DOOR_Z]}
            disabled={!showRoomDoor}
          >
            <mesh position={[ROOM.maxX + 0.03, ZA_H + ROOM_PANEL_H / 2, ROOM_DOOR_Z]}>
              <boxGeometry args={[0.12, ROOM_PANEL_H, ROOM_DOOR_W]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </Interactable>
        </>
      )}
      {/* 日本の なぜ？（自分の 席の おしぼり） */}
      {!bonenkai && (
        <WhySpot
          why="oshibori"
          position={[TX + MY_SIDE * 0.4, TOP_Y + 0.04, MY_SEAT.pos[2] - MY_SIDE * 0.28]}
          size={[0.14, 0.1, 0.2]}
          markerUp={0.16}
        />
      )}

      {/* 店員 */}
      <Interactable
        id="waiter"
        approach={atTable ? undefined : [WAITER_DOOR[0] - 0.45, WAITER_DOOR[2] + 0.8]}
        marker={[waiterAt[0], 1.5, waiterAt[2]]}
        disabled={!showWaiter}
      >
        <group position={waiterAt} rotation={[0, waiterYaw, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={WAITER}
              motion={line?.who === "waiter" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <mesh position={[0, 0.75, 0]}>
            <boxGeometry args={[0.6, 1.5, 0.6]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>

      {/* 席を 選ぶ（入口に 近い 席・まん中の 席・おくの 席） */}
      <SeatPick
        id="seat-door"
        at={MY_SEAT.pos}
        approach={[AX + 0.75, MY_SEAT.pos[2]]}
        on={choosing}
      />
      <SeatPick
        id="seat-mid"
        at={MID_SEAT.pos}
        approach={[AX + 0.75, MID_SEAT.pos[2]]}
        on={choosing}
      />
      <SeatPick
        id="seat-back"
        at={BACK_SEAT.pos}
        approach={[BX - 0.75, BACK_SEAT.pos[2]]}
        on={choosing}
      />

      {/* レジ */}
      <Interactable
        id="register"
        approach={[REGISTER[0], REGISTER[2] - 0.9]}
        marker={[REGISTER[0], 1.6, REGISTER[2]]}
        disabled={!showRegister}
      >
        <mesh position={[REGISTER[0], 0.6, REGISTER[2]]}>
          <boxGeometry args={[1.2, 1.2, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <CanvasPanel
        width={0.6}
        height={0.3}
        position={[REGISTER[0], 1.75, REGISTER[2]]}
        doubleSide
        fontText={t("food.register")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#27375a";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("food.register"), w / 2, h * 0.62, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <Ready />
    </>
  );
}

/** 選べる 席（押せる 間は、光の 玉と 足元の 輪を 出す）。 */
function SeatPick({
  id,
  at,
  approach,
  on,
}: {
  id: string;
  at: V3;
  approach: [number, number];
  on: boolean;
}) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    const m = ring.current;
    if (!m) return;
    const k = 1 + Math.sin(s.clock.elapsedTime * 3.5) * 0.07;
    m.scale.set(k, k, 1);
  });
  return (
    <Interactable id={id} approach={approach} marker={[at[0], 1.25, at[2]]} disabled={!on}>
      <mesh position={[at[0], 0.5, at[2]]}>
        <boxGeometry args={[0.6, 1.0, 0.6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {on && (
        <mesh
          ref={ring}
          position={[at[0], 0.02, at[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={() => null}
        >
          <ringGeometry args={[0.36, 0.44, 28]} />
          <meshBasicMaterial color="#7ff6ff" toneMapped={false} transparent opacity={0.9} />
        </mesh>
      )}
    </Interactable>
  );
}

/** 伝票（木の 台に はさんだ 白い 紙。合計の 字は 3D の 中に 書く。必ず守るルール10）。 */
function Receipt() {
  const text = Object.fromEntries(
    Object.entries(RECEIPT_KEYS).map(([k, key]) => [k, label(key)]),
  ) as Record<keyof typeof RECEIPT_KEYS, string>;
  return (
    <group position={RECEIPT_POS} rotation={[0, Math.PI / 2, 0]}>
      {/* 台（木の 板） */}
      <mesh position={[0, 0.012, -0.05]} material={FLAT} raycast={() => null}>
        <boxGeometry args={[0.24, 0.024, 0.14]} />
      </mesh>
      <group position={[0, 0.17, -0.02]} rotation={[-0.38, 0, 0]}>
        <mesh position={[0, 0, -0.006]} raycast={() => null}>
          <boxGeometry args={[0.23, 0.32, 0.01]} />
          <meshLambertMaterial color="#8f5e36" />
        </mesh>
        <CanvasPanel
          width={0.2}
          height={0.29}
          ppm={1600}
          fontText={Object.values(text).join("")}
          draw={(ctx, w, h) => drawReceipt(ctx, w, h, text)}
        />
      </group>
    </group>
  );
}

function drawReceipt(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: Record<keyof typeof RECEIPT_KEYS, string>,
): void {
  const ink = "#2f241d";
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, w, h);
  // 上の クリップ
  ctx.fillStyle = "#6e5648";
  ctx.fillRect(w * 0.3, 0, w * 0.4, h * 0.045);
  const pad = w * 0.09;
  if (text.title)
    drawRuby(ctx, text.title, w / 2, h * 0.2, { size: w * 0.13, color: ink, align: "center" });
  if (text.people) drawRuby(ctx, text.people, pad, h * 0.36, { size: w * 0.085, color: ink });
  if (text.items) drawRuby(ctx, text.items, pad, h * 0.52, { size: w * 0.085, color: ink });
  ctx.strokeStyle = ink;
  ctx.lineWidth = h * 0.006;
  ctx.setLineDash([w * 0.03, w * 0.02]);
  ctx.beginPath();
  ctx.moveTo(pad, h * 0.62);
  ctx.lineTo(w - pad, h * 0.62);
  ctx.stroke();
  ctx.setLineDash([]);
  if (text.total) drawRuby(ctx, text.total, pad, h * 0.8, { size: w * 0.1, color: ink });
  if (text.price)
    drawRuby(ctx, text.price, w - pad, h * 0.8, {
      size: w * 0.13,
      color: "#b8321f",
      align: "right",
    });
}

/** 飲み物 1つ。up の 間は、テーブルの まん中の 上へ 上がる（乾杯）。 */
function Glass({
  geo,
  from,
  to,
  up,
}: {
  geo: THREE.BufferGeometry;
  from: V3;
  to: V3;
  up: boolean;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s, dt) => {
    const m = ref.current;
    if (!m) return;
    const k = Math.min(1, dt * 7);
    const goal = up ? to : from;
    const bob = up ? Math.sin(s.clock.elapsedTime * 9) * 0.015 : 0;
    m.position.x += (goal[0] - m.position.x) * k;
    m.position.y += (goal[1] + bob - m.position.y) * k;
    m.position.z += (goal[2] - m.position.z) * k;
  });
  return <mesh ref={ref} geometry={geo} material={FLAT} position={from} raycast={() => null} />;
}

/** 短冊（たてに 長い 紙の 札）。かなは たてに 1字ずつ。漢字が あれば、ふりがなつきで 横に ねかせて 書く。 */
function drawStrip(ctx: CanvasRenderingContext2D, w: number, h: number, name: string): void {
  ctx.fillStyle = "#fff6e0";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#b8462f";
  ctx.lineWidth = w * 0.06;
  ctx.strokeRect(w * 0.03, w * 0.03, w * 0.94, h - w * 0.06);
  ctx.fillStyle = "#c0392b";
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.075, w * 0.11, 0, Math.PI * 2);
  ctx.fill();
  if (!name) return;
  if (/[㐀-鿿]/.test(name)) {
    ctx.save();
    ctx.translate(w * 0.36, h * 0.55);
    ctx.rotate(Math.PI / 2);
    drawRuby(ctx, name, 0, 0, { size: w * 0.4, color: "#3b2c23", align: "center" });
    ctx.restore();
    return;
  }
  const chars = [...name.replace(/\s/g, "")];
  const size = Math.min(w * 0.62, (h * 0.8) / chars.length);
  ctx.font = `800 ${size}px ${FONT_FAMILY}`;
  ctx.fillStyle = "#3b2c23";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const top = h * 0.16 + (h * 0.8 - size * chars.length) / 2;
  chars.forEach((c, i) => ctx.fillText(c, w / 2, top + size * (i + 0.5)));
}

/**
 * 上級の 座敷（たたみの 小上がり・座卓・座布団・くつぬぎ石・スリッパ・個室の 柱）と、店の 入口の 土間
 * （石の 床と、おくの はしの 上がりかまち）。個室の ふすま・しょうじは RoomWalls（カメラで うすく する）。
 */
function zashikiGeometry(): THREE.BufferGeometry {
  const w = ZA.maxX - ZA.minX;
  const d = ZA.maxZ - ZA.minZ;
  const cx = (ZA.minX + ZA.maxX) / 2;
  const cz = (ZA.minZ + ZA.maxZ) / 2;
  const cushions = SEATS.map((s) => {
    const g = zabutonGeo();
    g.translate(s.pos[0], ZA_H, s.pos[2]);
    return g;
  });
  // 予備の 座布団（3まい 重ねる）
  const spare = [0, 1, 2].map((i) => {
    const g = zabutonGeo(i === 1 ? "#3f5f8a" : "#a8344e", i === 1 ? "#2c4466" : "#7d2238");
    g.rotateY(i * 0.12);
    g.translate(ZA_SPARE[0], ZA_SPARE[1] + i * 0.085, ZA_SPARE[2]);
    return g;
  });
  const slipper = (x: number, z: number, rot: number) => [
    block(0.1, 0.025, 0.25, "#7a5a44", { pos: [x, 0, z], rot: [0, rot, 0] }),
    block(0.1, 0.035, 0.1, "#5d4232", {
      pos: [x + Math.sin(rot) * 0.06, 0.02, z + Math.cos(rot) * 0.06],
      rot: [0, rot, 0],
    }),
  ];
  return merge([
    // 床の 台（木）と、上の はしの かまち（こい 木）
    block(w, ZA_H - 0.02, d, "#8f5e36", { pos: [cx, 0, cz] }),
    box(w + 0.02, 0.06, 0.08, "#5b3d28", { pos: [cx, ZA_H - 0.03, ZA.maxZ] }),
    box(0.08, 0.06, d + 0.02, "#5b3d28", { pos: [ZA.maxX, ZA_H - 0.03, cz] }),
    box(0.08, 0.06, d + 0.02, "#5b3d28", { pos: [ZA.minX, ZA_H - 0.03, cz] }),
    ...cushions,
    ...spare,
    // くつを ぬぐ 石（平らな 灰色の 石）
    block(0.42, 0.05, 0.5, "#a6a196", { pos: STEP_STONE }),
    // 石の 横の スリッパ（トイレに 行く とき 用。つま先を 外に 向けて そろえる）
    ...slipper(STEP_STONE[0] + 0.12, STEP_STONE[2] + 0.62, Math.PI / 2),
    ...slipper(STEP_STONE[0] + 0.12, STEP_STONE[2] + 0.75, Math.PI / 2),
    ...slipper(STEP_STONE[0] + 0.12, STEP_STONE[2] + 0.93, Math.PI / 2),
    ...slipper(STEP_STONE[0] + 0.12, STEP_STONE[2] + 1.06, Math.PI / 2),
    ...domaGeometry(),
  ]);
}

/** 店の 入口の 土間（灰色の 石の 床）と、おくの はしの 上がりかまち（こい 木の ふち）。 */
function domaGeometry(): THREE.BufferGeometry[] {
  const w = DOMA.maxX - DOMA.minX;
  const d = DOMA.maxZ - DOMA.minZ;
  const cx = (DOMA.minX + DOMA.maxX) / 2;
  const cz = (DOMA.minZ + DOMA.maxZ) / 2;
  const p = [box(w, 0.012, d, "#77726a", { pos: [cx, 0.006, cz] })];
  // 石の 板（40 cm の 四角。少し 色を 変えて ならべる）
  const n = Math.round(w / 0.4);
  const m = Math.round(d / 0.4);
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < m; j += 1)
      p.push(
        box(w / n - 0.025, 0.008, d / m - 0.025, (i + j) % 3 === 0 ? "#a39d92" : "#958f84", {
          pos: [DOMA.minX + (w / n) * (i + 0.5), 0.014, DOMA.minZ + (d / m) * (j + 0.5)],
        }),
      );
  p.push(block(w + 0.04, 0.07, 0.1, "#4a3222", { pos: [cx, 0, DOMA.minZ] }));
  return p;
}

/** 個室の かべの 1つの 面（ふすま か しょうじ を ならべて、上に 鴨居・らんま・かべ）。a〜b は 面の 横の はんい。 */
function wallRun(
  a: number,
  b: number,
  kind: "fusuma" | "shoji",
  gaps: [number, number][] = [],
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 戸の 所（gaps）を よけて、ふすま・しょうじを ならべる
  let x0 = a;
  for (const [g0, g1] of [...gaps, [b, b] as [number, number]]) {
    const len = g0 - x0;
    const n = Math.max(1, Math.round(len / 0.9));
    for (let i = 0; i < n && len > 0.05; i += 1) {
      const pw = len / n;
      const g =
        kind === "shoji" ? shojiGeo(pw, ROOM_PANEL_H) : fusumaGeo(pw, ROOM_PANEL_H, i % 2 ? -1 : 1);
      g.translate(x0 + pw * (i + 0.5), 0, 0);
      parts.push(g);
    }
    x0 = g1;
  }
  const top = rammaGeo(b - a, ROOM_RAMMA_H, 3.0 - ZA_H - ROOM_PANEL_H - ROOM_RAMMA_H);
  top.translate((a + b) / 2, ROOM_PANEL_H, 0);
  parts.push(top);
  return merge(parts);
}

type WallSide = "back" | "left" | "front" | "right";
/** 個室の 4つの かべ（どの 面が カメラの 方か を 決める 式つき）。 */
const WALL_SIDES: { side: WallSide; outside: (c: THREE.Vector3) => boolean }[] = [
  { side: "back", outside: (c) => c.z < ROOM.minZ },
  { side: "left", outside: (c) => c.x < ROOM.minX },
  { side: "front", outside: (c) => c.z > ROOM.maxZ },
  { side: "right", outside: (c) => c.x > ROOM.maxX },
];
/** 個室の 柱（天井まで）。その 面と いっしょに うすく なる ように、面ごとに 持つ。 */
const ROOM_POSTS: Record<WallSide, [number, number][]> = {
  back: [
    [ROOM.minX, ROOM.minZ],
    [ROOM.maxX, ROOM.minZ],
  ],
  front: [
    [ROOM.minX, ROOM.maxZ],
    [ROOM.maxX, ROOM.maxZ],
  ],
  left: [],
  right: [
    [ROOM.maxX, ROOM_DOOR_Z - ROOM_DOOR_W / 2],
    [ROOM.maxX, ROOM_DOOR_Z + ROOM_DOOR_W / 2],
  ],
};
function roomWallGeo(side: WallSide): THREE.BufferGeometry {
  return merge([
    roomPanelsGeo(side),
    ...ROOM_POSTS[side].map(([x, z]) => block(0.08, 3.0, 0.08, "#4a3222", { pos: [x, 0, z] })),
  ]);
}
function roomPanelsGeo(side: WallSide): THREE.BufferGeometry {
  if (side === "back" || side === "front") {
    const g = wallRun(ROOM.minX, ROOM.maxX, side === "back" ? "fusuma" : "shoji");
    g.translate(0, ZA_H, side === "back" ? ROOM.minZ : ROOM.maxZ);
    return g;
  }
  // 横の 面: 面の 横（x）を 世界の z に 回す
  const door: [number, number][] =
    side === "right" ? [[ROOM_DOOR_Z - ROOM_DOOR_W / 2, ROOM_DOOR_Z + ROOM_DOOR_W / 2]] : [];
  const g = wallRun(ROOM.minZ, ROOM.maxZ, side === "left" ? "fusuma" : "shoji", door);
  g.rotateY(-Math.PI / 2);
  g.translate(side === "left" ? ROOM.minX : ROOM.maxX, ZA_H, 0);
  return g;
}

/**
 * 個室の かべ（ふすま・しょうじ）と 入口の 引き戸。カメラが かべの 外に ある 面は うすく する
 * （中の 席・グラス・伝票が いつも 見える ように。クリックは かべに 当たらない）。
 */
function RoomWalls({ open, overview }: { open: boolean; overview: boolean }) {
  const geos = useMemo(() => WALL_SIDES.map((w) => addWorldBoxUv(roomWallGeo(w.side), 0.8)), []);
  const door = useMemo(() => {
    const g = shojiGeo(ROOM_DOOR_W, ROOM_PANEL_H);
    g.rotateY(-Math.PI / 2);
    return addWorldBoxUv(g, 0.8);
  }, []);
  const washiMap = useMemo(() => surfaceTexture("washi.webp"), []);
  const fusumaMap = useMemo(
    () => surfaceTexture("fusuma-mountain.webp", { color: true, clampY: true }),
    [],
  );
  const mats = useMemo(
    () =>
      WALL_SIDES.map(() =>
        pastelize(
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            flatShading: true,
            roughness: 0.86,
            metalness: 0.02,
            map: washiMap,
            transparent: true,
          }),
        ),
      ),
    [washiMap],
  );
  const backArtMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: fusumaMap,
        transparent: true,
        opacity: 0.55,
        roughness: 0.9,
        depthWrite: false,
      }),
    [fusumaMap],
  );
  const leftArtMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: fusumaMap,
        transparent: true,
        opacity: 0.55,
        roughness: 0.9,
        depthWrite: false,
      }),
    [fusumaMap],
  );
  useEffect(
    () => () => {
      for (const g of geos) g.dispose();
      door.dispose();
      for (const m of mats) m.dispose();
      backArtMat.dispose();
      leftArtMat.dispose();
    },
    [geos, door, mats, backArtMat, leftArtMat],
  );
  const doorRef = useRef<THREE.Mesh>(null);
  const back = WALL_SIDES.findIndex((w) => w.side === "back");
  const left = WALL_SIDES.findIndex((w) => w.side === "left");
  const right = WALL_SIDES.findIndex((w) => w.side === "right");
  useFrame(({ camera }, dt) => {
    const k = Math.min(1, dt * 8);
    WALL_SIDES.forEach((w, i) => {
      const m = mats[i]!;
      const want = w.outside(camera.position) ? (overview ? WALL_FADE_OVERVIEW : WALL_FADE) : 1;
      m.opacity += (want - m.opacity) * k;
      if (Math.abs(want - m.opacity) < 0.01) m.opacity = want;
      m.depthWrite = m.opacity > 0.99;
    });
    backArtMat.opacity = mats[back]!.opacity * 0.55;
    leftArtMat.opacity = mats[left]!.opacity * 0.55;
    // 引き戸は、開けると 外がわを 通って -z の 方へ すべる
    const d = doorRef.current;
    if (d) {
      const z = open ? ROOM_DOOR_Z - ROOM_DOOR_W + 0.04 : ROOM_DOOR_Z;
      d.position.z += (z - d.position.z) * Math.min(1, dt * 5);
    }
  });
  const roomW = ROOM.maxX - ROOM.minX;
  const roomD = ROOM.maxZ - ROOM.minZ;
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={mats[i]} raycast={() => null} />
      ))}
      <mesh
        position={[(ROOM.minX + ROOM.maxX) / 2, ZA_H + ROOM_PANEL_H / 2, ROOM.minZ + 0.025]}
        material={backArtMat}
        raycast={() => null}
      >
        <planeGeometry args={[roomW - 0.14, ROOM_PANEL_H - 0.12]} />
      </mesh>
      <mesh
        position={[ROOM.minX + 0.025, ZA_H + ROOM_PANEL_H / 2, (ROOM.minZ + ROOM.maxZ) / 2]}
        rotation={[0, Math.PI / 2, 0]}
        material={leftArtMat}
        raycast={() => null}
      >
        <planeGeometry args={[roomD - 0.14, ROOM_PANEL_H - 0.12]} />
      </mesh>
      <mesh
        ref={doorRef}
        geometry={door}
        material={mats[right]}
        position={[ROOM.maxX + 0.07, ZA_H, open ? ROOM_DOOR_Z - ROOM_DOOR_W + 0.04 : ROOM_DOOR_Z]}
        raycast={() => null}
      />
    </group>
  );
}

/** かべの フックに かけた 上着 1まい（えり・そで・前の 合わせ）。z は まん中。 */
function coat(z: number, c: string, dark: string): THREE.BufferGeometry[] {
  const o = { surf: "fabric" as const };
  return [
    box(0.1, 0.62, 0.34, c, { pos: [-4.87, 1.38, z], round: 0.04, ...o }),
    box(0.08, 0.1, 0.42, c, { pos: [-4.88, 1.655, z], round: 0.035, ...o }),
    ...[-1, 1].flatMap((k) => [
      // そで・えり
      box(0.085, 0.54, 0.1, dark, {
        pos: [-4.872, 1.42, z + k * 0.215],
        rot: [-k * 0.09, 0, 0],
        round: 0.035,
        ...o,
      }),
      box(0.02, 0.18, 0.07, dark, { pos: [-4.814, 1.6, z + k * 0.05], rot: [k * 0.4, 0, 0], ...o }),
    ]),
    box(0.006, 0.5, 0.012, dark, { pos: [-4.817, 1.33, z] }),
    ...[1.46, 1.34, 1.22].map((y) =>
      cyl(0.012, 0.008, "#fff3dc", { pos: [-4.814, y, z + 0.03], rot: [0, 0, Math.PI / 2] }, 8),
    ),
  ];
}

/** カウンターの うしろの たなに ならぶ お酒の びん（字は ない）と、つんだ 皿・とっくり。 */
function barShelf(low: boolean): THREE.BufferGeometry[] {
  const p: THREE.BufferGeometry[] = [];
  const GLASS = ["#4f7d52", "#8a4f2c", "#3f6f9c", "#d8a24a", "#6c8f4a", "#a83f34"];
  const LABEL = ["#fff6e2", "#f6d9a0", "#f3efe6", "#e8574a"];
  const z = -3.8;
  for (const [row, y] of [1.245, 1.645].entries())
    for (let i = 0; i < (low ? 8 : 17); i += 1) {
      const step = (low ? 2.1 : 1) * 0.222;
      const x = 1.08 + i * step + (row ? 0.05 : 0);
      if (Math.abs(x - 2.9) < 0.09 || x > 4.78) continue;
      const kind = (i * 5 + row * 3) % 7;
      if (kind === 6) {
        // つんだ 皿
        for (let k = 0; k < 4; k += 1)
          p.push(
            cyl(
              0.075,
              0.016,
              k % 2 ? "#dfe9f2" : "#fffaf0",
              { pos: [x, y + 0.01 + k * 0.024, z] },
              9,
            ),
          );
        continue;
      }
      const h = 0.19 + ((i * 3 + row) % 4) * 0.018;
      const c = GLASS[(i + row * 2) % GLASS.length]!;
      p.push(
        cyl(0.043, h, c, { pos: [x, y + h / 2, z] }, low ? 6 : 8),
        cyl(0.017, 0.09, c, { pos: [x, y + h + 0.04, z] }, low ? 5 : 6),
        // ふたは 小さくて 遠いので、「かるい」では 出さない
        ...(low ? [] : [cyl(0.021, 0.022, "#f1d28a", { pos: [x, y + h + 0.095, z] }, 6)]),
        box(0.066, 0.1, 0.01, LABEL[(i * 3 + row) % LABEL.length]!, {
          pos: [x, y + h * 0.48, z + 0.041],
        }),
      );
    }
  return p;
}

function roomGeometry(zashiki = false, low = false): THREE.BufferGeometry {
  const WOOD = "#a8703f";
  const DARK = "#8a5a36";
  const WALL = "#f3dfb8";
  const umb = zashiki ? 0.22 : 0;
  const parts: THREE.BufferGeometry[] = [
    // 床の 下地（木の 板の 絵は Surface）・天井・かべ
    box(10.2, 0.1, 8.2, "#9a6f48", { pos: [0, -0.05, 0] }),
    ...barShelf(low),
    box(10.2, 0.1, 8.2, "#b98a5c", { pos: [0, 3.05, 0] }),
    box(10.2, 3.0, 0.2, WALL, { pos: [0, 1.5, -4.1] }),
    box(10.2, 3.0, 0.2, WALL, { pos: [0, 1.5, 4.1] }),
    box(0.2, 3.0, 8.2, WALL, { pos: [5.1, 1.5, 0] }),
    box(0.2, 3.0, 8.2, WALL, { pos: [-5.1, 1.5, 0] }),
    // かべの 下の 木の 板と、上の 横の 木（長押）
    box(10, 1.0, 0.05, WOOD, { pos: [0, 0.5, -3.975] }),
    box(10, 1.0, 0.05, WOOD, { pos: [0, 0.5, 3.975] }),
    box(0.05, 1.0, 8, WOOD, { pos: [4.975, 0.5, 0] }),
    box(0.05, 1.0, 8, WOOD, { pos: [-4.975, 0.5, 0] }),
    ...[1.03, 2.28].flatMap((y) => [
      box(10, 0.07, 0.07, DARK, { pos: [0, y, -3.965] }),
      box(10, 0.07, 0.07, DARK, { pos: [0, y, 3.965] }),
      box(0.07, 0.07, 8, DARK, { pos: [4.965, y, 0] }),
      box(0.07, 0.07, 8, DARK, { pos: [-4.965, y, 0] }),
    ]),
    // 柱（かべの すみと とちゅう）
    ...[-4.93, -2.9, 0.75, 4.93].flatMap((x) => [
      box(0.14, 3.0, 0.14, DARK, { pos: [x, 1.5, -3.93] }),
      box(0.14, 3.0, 0.14, DARK, { pos: [x, 1.5, 3.93] }),
    ]),
    ...[-0.0, 1.15].flatMap((z) => [
      box(0.14, 3.0, 0.14, DARK, { pos: [-4.93, 1.5, z + 0.3] }),
      box(0.14, 3.0, 0.14, DARK, { pos: [4.93, 1.5, z - 0.2] }),
    ]),
    // 天井の 木の はり
    ...[-2.6, 0, 2.6].map((z) => box(10, 0.18, 0.2, DARK, { pos: [0, 2.9, z] })),
    ...[-2.5, 2.5].map((x) => box(0.16, 0.12, 8, DARK, { pos: [x, 2.94, 0] })),

    // 6人の 長い テーブル（木の 天板と 6本の 足）。上級は 座敷（たたみの 小上がりと 座卓）
    ...(zashiki
      ? [zashikiGeometry()]
      : [
          block(1.1, 0.06, 3.4, "#c98f55", { pos: [TX, TOP_Y - 0.06, TZ] }),
          ...[-0.45, 0.45].flatMap((x) =>
            [0.95, TZ, -2.15].map((z) =>
              block(0.08, TOP_Y - 0.06, 0.08, DARK, { pos: [TX + x, 0, z] }),
            ),
          ),
        ]),
    // 1人ずつの 取り皿・はし・おしぼり
    ...SEATS.flatMap((s) => {
      const side = s.pos[0] > TX ? 1 : -1;
      const x = TX + side * 0.38;
      const z = s.pos[2] - side * 0.08;
      return [
        cyl(0.075, 0.014, "#fffaf0", { pos: [x, TOP_Y + 0.007, z] }, 12),
        box(0.012, 0.01, 0.2, "#5b3d28", { pos: [x - side * 0.13, TOP_Y + 0.005, z] }),
        box(0.012, 0.01, 0.2, "#5b3d28", { pos: [x - side * 0.15, TOP_Y + 0.005, z] }),
        block(0.07, 0.025, 0.15, "#ffffff", { pos: [x + side * 0.02, TOP_Y, z - side * 0.2] }),
      ];
    }),
    // テーブルの 上の 明かり（ひも・木の わくの 和紙の かさ。光は LightPools）
    ...LAMP_Z.flatMap((z) => [
      cyl(0.008, 3.0 - LAMP_Y - 0.12, DARK, { pos: [TX, (3.0 + LAMP_Y + 0.12) / 2, z] }),
      cyl(0.07, 0.03, DARK, { pos: [TX, LAMP_Y + 0.135, z] }, 10),
      cyl(LAMP_R, LAMP_H, "#ffe3ae", { pos: [TX, LAMP_Y, z], surf: null }, low ? 10 : 16),
      ...[-1, 1].map((k) =>
        cyl(
          LAMP_R + 0.008,
          0.016,
          "#7a4a2c",
          { pos: [TX, LAMP_Y + (k * LAMP_H) / 2, z] },
          low ? 10 : 16,
        ),
      ),
    ]),
    // 赤ちょうちんの ひも（ちょうちんは 日本の 素材）
    ...LANTERNS.map(([x, z]) =>
      cyl(0.006, 3.0 - CHOCHIN_TOP, "#2b2422", { pos: [x, (3.0 + CHOCHIN_TOP) / 2, z] }),
    ),

    // 入口: 木の 格子の 引き戸（のれんは 日本の 素材）
    box(1.6, 2.15, 0.05, "#f1e3c2", { pos: [DOOR_X, 1.08, 3.96] }),
    ...Array.from({ length: 9 }, (_, i) =>
      box(i % 4 === 0 ? 0.07 : 0.03, 2.15, 0.07, DARK, {
        pos: [DOOR_X - 0.8 + i * 0.2, 1.08, 3.94],
      }),
    ),
    box(1.7, 0.08, 0.08, DARK, { pos: [DOOR_X, 2.19, 3.94] }),
    box(1.6, 0.05, 0.07, DARK, { pos: [DOOR_X, 0.75, 3.94] }),
    // かさ立て（入口の 左）
    // （上級は げた箱が 入口の 左に あるので、少し 右へ）
    cyl(0.15, 0.5, "#4a4a52", { pos: [-0.75 + umb, 0.25, 3.7] }, 10),
    cyl(0.015, 0.85, "#3b6ea5", { pos: [-0.8 + umb, 0.5, 3.7], rot: [0.1, 0, 0.08] }),
    cyl(0.015, 0.85, "#c0392b", { pos: [-0.7 + umb, 0.5, 3.72], rot: [-0.08, 0, -0.1] }),
    cyl(0.015, 0.8, "#f2f2f2", { pos: [-0.74 + umb, 0.48, 3.64], rot: [0.12, 0, -0.04] }),

    // おくの かべ: お酒の びんの たな（メニューの 札の 下）
    box(2.9, 0.04, 0.2, DARK, { pos: [TX, 1.2, -3.86] }),
    ...[-1.3, 0, 1.3].map((x) => box(0.05, 0.16, 0.16, DARK, { pos: [TX + x, 1.1, -3.88] })),
    ...Array.from({ length: 9 }, (_, i) => {
      const x = TX - 1.24 + i * 0.31;
      const c = ["#3f6b4a", "#5a3a24", "#2f4a6b", "#7a2e2e"][i % 4]!;
      return [
        cyl(0.05, 0.25, c, { pos: [x, 1.345, -3.86] }, 8),
        cyl(0.02, 0.1, c, { pos: [x, 1.52, -3.86] }, 6),
        cyl(0.024, 0.025, "#d9b24a", { pos: [x, 1.58, -3.86] }, 6),
        box(0.075, 0.11, 0.01, "#fffaf0", { pos: [x, 1.35, -3.808] }),
      ];
    }).flat(),
    // おくの かべの ポスター
    ...poster([-3.95, 1.8, -3.955], "z+", 0.64, 0.86, 1),
    ...poster([-0.05, 1.75, -3.955], "z+", 0.54, 0.72, 5),
    // 左の おくの すみ: ビールの ケース（黄色と 赤）と びん
    block(0.5, 0.3, 0.38, "#f2c230", { pos: [-4.62, 0, -3.62] }),
    block(0.5, 0.3, 0.38, "#f2c230", { pos: [-4.62, 0.3, -3.62] }),
    block(0.5, 0.3, 0.38, "#c0392b", { pos: [-4.6, 0.6, -3.6], rot: [0, 0.12, 0] }),
    ...[-0.14, 0, 0.14].map((x) => cyl(0.035, 0.2, "#5a3a24", { pos: [-4.6 + x, 0.95, -3.6] }, 6)),
    // 左の かべの 窓（夜の 町の 絵と 木の わく）
    artPart("izakaya-night", { at: [-4.955, 1.9, -1.1], size: [2.6, 1.0], yaw: Math.PI / 2 }),
    ...[1.4, 2.4].map((y) => box(0.06, 0.07, 2.72, DARK, { pos: [-4.94, y, -1.1] })),
    ...[-1.33, -0.44, 0.44, 1.33].map((d) =>
      box(0.05, 1.0, Math.abs(d) > 1 ? 0.07 : 0.035, DARK, { pos: [-4.94, 1.9, -1.1 + d] }),
    ),
    // 左の かべ: 窓の 下の たな と 小さい 物
    box(0.16, 0.04, 2.7, DARK, { pos: [-4.9, 1.34, -1.1] }),
    cyl(0.06, 0.14, "#e9f1f7", { pos: [-4.9, 1.43, -2.1] }, 8),
    cyl(0.05, 0.2, "#3f6b4a", { pos: [-4.9, 1.46, -1.75] }, 8),
    box(0.1, 0.16, 0.14, "#f2c94c", { pos: [-4.9, 1.44, -0.3] }),
    cyl(0.07, 0.1, "#c0392b", { pos: [-4.9, 1.41, 0.0] }, 8),
    // 左の かべの 手前: コートの フック（木の 板・コート 3まい・かばん）
    box(0.04, 0.1, 2.0, DARK, { pos: [-4.95, 1.78, 2.5] }),
    ...[1.75, 2.3, 2.85, 3.3].map((z) => box(0.1, 0.03, 0.03, "#2b2422", { pos: [-4.9, 1.78, z] })),
    ...coat(1.75, "#3f5f94", "#2f4a78"),
    ...coat(2.3, "#8fa6b8", "#6f889c"),
    ...coat(2.85, "#dcc49a", "#c0a478"),
    // かばん（ふたと 肩ひも）
    box(0.1, 0.24, 0.32, "#a8703f", { pos: [-4.87, 1.42, 3.3], round: 0.03, surf: null }),
    box(0.11, 0.11, 0.33, "#8a5a36", { pos: [-4.87, 1.49, 3.3], round: 0.03, surf: null }),
    box(0.012, 0.03, 0.05, "#e9c05a", { pos: [-4.81, 1.44, 3.3] }),
    ...[-1, 1].map((k) =>
      box(0.02, 0.26, 0.02, "#8a5a36", {
        pos: [-4.89, 1.66, 3.3 + k * 0.07],
        rot: [k * 0.5, 0, 0],
      }),
    ),
    // 左の かべの ポスター（窓の 手前）
    ...poster([-4.955, 1.75, 1.0], "x+", 0.6, 0.8, 0),
    // 手前の かべの ポスター（入口の 左と 右）
    ...poster([-1.7, 1.7, 3.955], "z-", 0.64, 0.86, 3),
    ...poster([-3.6, 1.72, 3.955], "z-", 0.6, 0.8, 7),
    ...poster([3.9, 1.7, 3.955], "z-", 0.6, 0.8, 6),
    // 右の かべの ポスターと、小さい たな（まねきの 置物の かわりの つぼ）
    ...poster([4.955, 1.75, -0.2], "x-", 0.6, 0.8, 2),
    ...poster([4.955, 1.75, 3.2], "x-", 0.6, 0.8, 4),
    // カウンターの 上の 短い のれん（こい 赤）
    block(4.1, 0.05, 0.05, DARK, { pos: [2.9, 2.3, -2.75] }),
    ...Array.from({ length: 6 }, (_, i) =>
      box(0.62, 0.32, 0.02, i % 2 ? "#c04a3e" : "#ad3d34", {
        pos: [1.2 + i * 0.68, 2.14, -2.75],
        surf: "fabric",
      }),
    ),
    // 左の テーブルと 右の テーブルの 上の グラス（ほかの 客の 物。料理は 日本の 素材）
    ...(
      [
        [-3.4, 2.6],
        [3.9, 0.9],
        [-3.95, -2.2],
        [-3.95, -0.1],
      ] as [number, number][]
    ).flatMap(([x, z]) => [
      cyl(0.04, 0.11, "#f2ad2e", { pos: [x + 0.15, 0.805, z - 0.1] }, 8),
      cyl(0.042, 0.025, "#fffdf5", { pos: [x + 0.15, 0.872, z - 0.1] }, 8),
    ]),
    // カウンターの 客の 前の ジョッキ（料理は 日本の 素材）
    ...[1.3, 3.1].flatMap((x) => [
      cyl(0.04, 0.11, "#f2ad2e", { pos: [x + 0.16, 1.005, -2.18] }, 8),
      cyl(0.042, 0.025, "#fffdf5", { pos: [x + 0.16, 1.072, -2.18] }, 8),
    ]),
  ];
  return mergeArt(parts);
}

/** タブレットの ボタン i の まん中と 大きさ（u・v: 画面の まん中から の m）。 */
function tabletCell(i: number): { u: number; v: number; w: number; h: number } {
  const top = TABLET_H * 0.25;
  const bottom = -TABLET_H * 0.46;
  const rowH = (top - bottom) / 2;
  const col = i % 2;
  const row = Math.floor(i / 2);
  return {
    u: (col === 0 ? -1 : 1) * (TABLET_W / 4),
    v: top - rowH * (row + 0.5),
    w: TABLET_W / 2 - 0.03,
    h: rowH - 0.025,
  };
}

/** タブレットの 置き方（台の 上で 自分の 方を 向き、少し おくへ 寝かせる）。中の 物は 画面の 下の はしが 原点。 */
function TabletFrame({ children }: { children: React.ReactNode }) {
  return (
    <group
      position={[TABLET_POS[0], TABLET_POS[1] + TABLET_BASE, TABLET_POS[2]]}
      rotation={[0, Math.PI / 2, 0]}
    >
      <group rotation={[TABLET_TILT, 0, 0]}>{children}</group>
    </group>
  );
}

/** タブレットの 1ページ目の ボタン i（左・右の 大きな 2つ）。 */
function tabletMenuCell(i: number): { u: number; v: number; w: number; h: number } {
  const top = TABLET_H * 0.25;
  const bottom = -TABLET_H * 0.46;
  return {
    u: (i === 0 ? -1 : 1) * (TABLET_W / 4),
    v: (top + bottom) / 2,
    w: TABLET_W / 2 - 0.03,
    h: top - bottom - 0.025,
  };
}

/**
 * 注文の タブレット（§3-7）。こい 紺の 画面に 白い 字（色の 濃い 背景の 上の 字は 白）。
 * 1ページ目は「飲み物」「食べ物」。「飲み物」を 押すと 2ページ目で、飲み物 4つの ボタンを 押せる。
 * done の あとは「注文しました」を 出す。
 */
function OrderTablet({ page, done, on }: { page: "menu" | "drinks"; done: boolean; on: boolean }) {
  const menu = page === "menu";
  const items = menu ? TABLET_MENU : TABLET_ITEMS;
  const names = items.map((it) => label(it.key));
  const title = label("nomikai.tabletTitle");
  const doneText = label("nomikai.tabletDone");
  return (
    <>
      {/* 台 */}
      <mesh
        position={[TABLET_POS[0] - 0.04, TABLET_POS[1] + 0.015, TABLET_POS[2]]}
        material={FLAT}
        raycast={() => null}
      >
        <boxGeometry args={[0.12, 0.03, 0.16]} />
      </mesh>
      <TabletFrame>
        {/* わく（黒い ふち） */}
        <mesh position={[0, TABLET_H / 2, -0.008]} raycast={() => null}>
          <boxGeometry args={[TABLET_W + 0.03, TABLET_H + 0.03, 0.014]} />
          <meshStandardMaterial color="#2a2d33" />
        </mesh>
        <CanvasPanel
          width={TABLET_W}
          height={TABLET_H}
          ppm={1400}
          position={[0, TABLET_H / 2, 0.001]}
          emissive
          fontText={[title, doneText, ...names].join("")}
          deps={[done, menu, names.join("|")]}
          draw={(ctx, w, h) =>
            drawTablet(ctx, w, h, title, names, done ? doneText : "", menu ? "menu" : "drinks")
          }
        />
      </TabletFrame>
      {items.map((it, i) => {
        const c = menu ? tabletMenuCell(i) : tabletCell(i);
        return (
          <Interactable
            key={it.id}
            id={it.id}
            // 印は 画面の 外（左の 列は 左・右の 列は 右）に 出す（字に かからない）
            marker={tabletPoint(Math.sign(c.u) * (TABLET_W / 2 + 0.1), c.v, 0.03)}
            disabled={!on}
          >
            <TabletFrame>
              <mesh position={[c.u, TABLET_H / 2 + c.v, 0.01]}>
                <planeGeometry args={[c.w, c.h]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </TabletFrame>
          </Interactable>
        );
      })}
    </>
  );
}

/** タブレットの 画面（上に 題、1ページ目は 大きな 2つ・2ページ目は 2×2 の 飲み物の ボタン。done が あれば「注文しました」を 重ねる）。 */
function drawTablet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  names: string[],
  done: string,
  page: "menu" | "drinks" = "drinks",
): void {
  const px = (u: number) => ((u + TABLET_W / 2) / TABLET_W) * w;
  const py = (v: number) => ((TABLET_H / 2 - v) / TABLET_H) * h;
  ctx.fillStyle = "#1c2640";
  ctx.fillRect(0, 0, w, h);
  // 上の 帯（店の のれんの 色）と 題
  ctx.fillStyle = "#8a2f22";
  ctx.fillRect(0, 0, w, h * 0.2);
  if (title)
    drawRuby(ctx, title, w / 2, h * 0.16, { size: h * 0.1, color: "#ffffff", align: "center" });
  const menu = page === "menu";
  names.forEach((name, i) => {
    const c = menu ? tabletMenuCell(i) : tabletCell(i);
    const x = px(c.u - c.w / 2);
    const y = py(c.v + c.h / 2);
    const cw = (c.w / TABLET_W) * w;
    const ch = (c.h / TABLET_H) * h;
    ctx.fillStyle = "#2f4170";
    ctx.fillRect(x, y, cw, ch);
    // 上の 細い 帯（飲み物の 色）
    ctx.fillStyle = (menu ? TABLET_MENU : TABLET_ITEMS)[i]!.color;
    ctx.fillRect(x, y, cw, ch * (menu ? 0.06 : 0.12));
    if (!name) return;
    const size = Math.min(ch * (menu ? 0.2 : 0.3), (cw * 0.88) / [...name].length);
    drawRuby(ctx, name, x + cw / 2, y + ch * (menu ? 0.6 : 0.76), {
      size,
      color: "#ffffff",
      align: "center",
    });
  });
  if (done) {
    ctx.fillStyle = "rgba(20, 90, 60, 0.94)";
    ctx.fillRect(w * 0.08, h * 0.34, w * 0.84, h * 0.4);
    drawRuby(ctx, done, w / 2, h * 0.62, { size: h * 0.13, color: "#ffffff", align: "center" });
  }
}

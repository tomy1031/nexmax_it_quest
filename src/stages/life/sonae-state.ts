/**
 * 家での そなえ（地震の ステージ「bosai」の s05-ie。docs/design/08_ランチと飲み会.md §5-6）の 部屋の 様子。
 * 画面に よらない 形（tests/bosai.test.ts）。台本の fx を 1つずつ 当てて 変わる。
 * 3つ さがす・3日分の 水を 入れる のように 順番が 決まって いない ものは、そろった ことを ここで 計算し、
 * 場面（SonaeHome.tsx）が 台本の 待って いる 合図（sonae-found など）を 出す。
 */

/** 倒れる 物・落ちる 物（3D の id。closet = たんす）。 */
export const KAGU = ["closet", "tv", "renji"] as const;
export type Kagu = (typeof KAGU)[number];

/** 水: 1本 2リットル。ひとり 1日 3リットルが 目安 × 3日分 = 9リットル（docs/research/日本の生活.md）。 */
export const BOTTLE_L = 2;
export const NEED_L = 9;
export const BOTTLES = 6;

export interface SonaeState {
  /** 見つけた 物（「！」の 印）。 */
  found: Kagu[];
  /** ゆれて いる 間。 */
  yure: boolean;
  /** 3つとも 倒れて いる。 */
  fallen: boolean;
  /** つっぱり棒と マット。none = まだ 出て いない・table = テーブルの 上・hand = 持って いる・done = 使った。 */
  bou: "none" | "table" | "hand" | "done";
  mat: "none" | "table" | "hand";
  /** マットを 入れた 物。 */
  matAt: Kagu[];
  /** 水と 食べ物の 箱。 */
  hako: boolean;
  bottles: number;
  tabemono: boolean;
  /** スリッパと 懐中電灯。 */
  yoru: "none" | "table" | "bed";
  garasu: boolean;
  light: boolean;
  slipper: boolean;
}

export function initialSonae(): SonaeState {
  return {
    found: [],
    yure: false,
    fallen: false,
    bou: "none",
    mat: "none",
    matAt: [],
    hako: false,
    bottles: 0,
    tabemono: false,
    yoru: "none",
    garasu: false,
    light: false,
    slipper: false,
  };
}

const add = (list: Kagu[], id: string): Kagu[] =>
  KAGU.some((k) => k === id) && !list.includes(id as Kagu) ? [...list, id as Kagu] : list;

export const SONAE_FX = [
  "found-closet",
  "found-tv",
  "found-renji",
  "yure",
  "yure-stop",
  "taoreru",
  "naosu",
  "dogu",
  "bou-hand",
  "bou-closet",
  "mat-hand",
  "mat-tv",
  "mat-renji",
  "hako",
  "mizu",
  "tabemono",
  "yoru-dogu",
  "yoru-bed",
  "garasu",
  "light-on",
  "slipper-on",
] as const;

export function applySonaeFx(s: SonaeState, id: string): SonaeState {
  if (id.startsWith("found-")) return { ...s, found: add(s.found, id.slice(6)) };
  switch (id) {
    case "yure":
      return { ...s, yure: true };
    case "yure-stop":
      return { ...s, yure: false };
    case "taoreru":
      return { ...s, fallen: true };
    case "naosu":
      return { ...s, fallen: false, yure: false, found: [] };
    case "dogu":
      return { ...s, bou: "table", mat: "table" };
    case "bou-hand":
      return { ...s, bou: "hand" };
    case "bou-closet":
      // 棒だけでなく、下に マットも 入れる（2つ 使うと 強い。東京消防庁）
      return { ...s, bou: "done", matAt: add(s.matAt, "closet") };
    case "mat-hand":
      return { ...s, mat: "hand" };
    case "mat-tv":
    case "mat-renji":
      return { ...s, matAt: add(s.matAt, id.slice(4)) };
    case "hako":
      return { ...s, hako: true };
    case "mizu":
      return { ...s, bottles: Math.min(BOTTLES, s.bottles + 1) };
    case "tabemono":
      return { ...s, tabemono: true };
    case "yoru-dogu":
      return { ...s, yoru: "table" };
    case "yoru-bed":
      return { ...s, yoru: "bed" };
    case "garasu":
      return { ...s, garasu: true };
    case "light-on":
      return { ...s, light: true };
    case "slipper-on":
      return { ...s, slipper: true };
    default:
      return s;
  }
}

/** 3つとも 見つけた。 */
export const allFound = (s: SonaeState): boolean => KAGU.every((k) => s.found.includes(k));
/** 3つとも 下に マットが 入って いる。 */
export const allMat = (s: SonaeState): boolean => KAGU.every((k) => s.matAt.includes(k));
/** 箱の 水（リットル）。 */
export const waterL = (s: SonaeState): number => s.bottles * BOTTLE_L;
/** 箱を 押した ときの 合図（3日分より 多い 分は よい）。 */
export const waterEvent = (s: SonaeState): "sonae-mizu-ok" | "sonae-mizu-few" =>
  waterL(s) >= NEED_L ? "sonae-mizu-ok" : "sonae-mizu-few";

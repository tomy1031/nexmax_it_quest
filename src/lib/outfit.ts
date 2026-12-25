import type { WearKind, YukataColor } from "../content/wear-kinds";
import type { AvatarConfig, CasualStyle, Outfit, ShoeType } from "@/lib/store";
import { YUKATA_COLORS } from "../three/yukata-colors";

/**
 * 服の 分け（docs/design/12_1日目の流れ.md §1-1-1・§1-1-2）。
 * 朝は どの服でも 選べて、その 場では 判定しない。入社式の 会場で ヘンディさんが 服を 見て ツッコミ、
 * スーツで ない 人には「スーツに 着がえて ください」と 言う（tomy さん 2026-12-15）。
 * 変な服（寝巻き・着ぐるみ・アロハ・サンタ）は、服ごとの ツッコミが ある。
 */
export const FUNNY_OUTFITS: readonly Outfit[] = ["pajama", "kigurumi", "aloha", "santa"];

export function isFunnyOutfit(o: Outfit): boolean {
  return FUNNY_OUTFITS.includes(o);
}

/** by-outfit の 台本で 服ごとに 書ける 名前（suit・other は いつも ある）。 */
export const OUTFIT_BRANCH_KEYS = [
  "suit",
  "other",
  "funny",
  "casual",
  "pajama",
  "kigurumi",
  "aloha",
  "santa",
] as const;

type Branches<T> = { suit: T[]; other: T[] } & Partial<
  Record<(typeof OUTFIT_BRANCH_KEYS)[number], T[]>
>;

/** 服に 合う 台本を 選ぶ（スーツ → 服の 名前 → 変な服なら funny → other）。 */
export function outfitBranch<T>(beat: Branches<T>, outfit: Outfit): T[] {
  if (outfit === "suit") return beat.suit;
  const own = outfit === "yukata" ? undefined : beat[outfit];
  if (own) return own;
  if (isFunnyOutfit(outfit) && beat.funny) return beat.funny;
  return beat.other;
}

/**
 * 着がえを 終えた 合図の 名前（台本の wait で 待つ。src/stages/runner.ts）。
 * スーツなら "outfit:suit"、ほかの 服は "outfit:other"。
 */
export function outfitEvent(o: Outfit): string {
  return o === "suit" ? "outfit:suit" : "outfit:other";
}

/** 台本の wear で 着る 服（src/content/wear-kinds.ts）。 */
export interface Wear {
  outfit: WearKind;
  /** casual の ときの 服の 形（SES の 現場の ジャケット など）。 */
  style?: CasualStyle;
  /** yukata の ときの 色。 */
  color?: YukataColor;
}

/** 浴衣を 着た 見た目（髪・顔は そのまま。上着の 小物と かばんは 外す）。 */
export function yukataLook(saved: AvatarConfig, color: YukataColor = "kon"): AvatarConfig {
  return {
    ...saved,
    ...YUKATA_COLORS[color],
    outfit: "yukata",
    neckwear: "none",
    bagStyle: "none",
    bag: false,
    shoeType: "sandal",
    shoes: "#6b4630",
  };
}

/** 会社で はかない くつ。 */
const NOT_AT_WORK: readonly (ShoeType | undefined)[] = ["sandal", "geta", "fluffy"];
/** ふだんの 服（色と 形は 学生が 選んだ もの）。会社では 短い ズボンと サンダルを はかない（content/dress-code.json）。 */
function everyday(saved: AvatarConfig, office: boolean): AvatarConfig {
  return {
    ...saved,
    outfit: "casual",
    ...(office && NOT_AT_WORK.includes(saved.shoeType) ? { shoeType: "sneaker" as const } : {}),
    ...(office && saved.bottomStyle === "shorts" ? { bottomStyle: "slim" as const } : {}),
  };
}

/** ステージの 中で 着て いる 服の 見た目。wear が 無ければ 自分の 服の まま。 */
export function wornLook(saved: AvatarConfig, wear: Wear | null): AvatarConfig {
  if (!wear) return saved;
  const choseSuit = saved.outfit === "suit" && saved.outfitBy === "self";
  if (wear.outfit === "office") return choseSuit ? saved : everyday(saved, true);
  if (wear.outfit === "own") {
    if (choseSuit || ["kigurumi", "aloha", "santa"].includes(saved.outfit)) return saved;
    return everyday(saved, false);
  }
  if (wear.outfit === "yukata") return yukataLook(saved, wear.color);
  if (wear.outfit === saved.outfit && !wear.style) return saved;
  return {
    ...saved,
    outfit: wear.outfit,
    ...(wear.style ? { casualStyle: wear.style } : {}),
  };
}

/** 広場・顔写真の 見た目。まだ 服を 選んで いない 人（はじめの 寝巻き）は ふだんの 服で 立つ。 */
export function plazaLook(saved: AvatarConfig): AvatarConfig {
  return saved.outfit === "pajama" && saved.outfitBy !== "self" ? everyday(saved, false) : saved;
}

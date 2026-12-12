import type { Outfit } from "@/lib/store";

/**
 * 服の 分け（docs/design/12_1日目の流れ.md §1-1-1）。
 * 変な服（寝巻き・着ぐるみ・アロハ・サンタ）は、会場で ツッコミが 入り、服の きまりの 話に つながる。
 * どの服でも 進める（止めない）。入社式の 日の 正解は スーツ。ほかの 服は「不正解」と はっきり 言う
 * （tomy さん 2026-12-12「スーツはスーツ。何を選ぶかは自由。スーツ以外を選ぶのはあくまで間違い」）。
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
  const own = beat[outfit];
  if (own) return own;
  if (isFunnyOutfit(outfit) && beat.funny) return beat.funny;
  return beat.other;
}

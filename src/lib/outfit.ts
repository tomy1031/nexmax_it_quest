import type { Outfit } from "@/lib/store";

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
  const own = beat[outfit];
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

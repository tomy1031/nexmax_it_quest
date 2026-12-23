import dictJson from "@content/dict.json";
import type { WordEntry } from "@/content/schema";
import { addDictWords, WORDS } from "@/lib/words";

/**
 * 押すと 意味が 出るだけの ことば（content/dict.json。docs/design/04_ことばと読む補助.md §18）。
 * 場面の 予告・単語 セット・絵の 残りには 使わない（それは content/words.json）。
 * 大きいので、はじめの 読みこみには 入れない（src/lib/gloss.ts と いっしょに 届く）。
 */
export const DICT = dictJson.words as WordEntry[];

addDictWords(DICT);

/** 文の 中で さがす ことば 全部。 */
export const ALL_WORDS: readonly WordEntry[] = [...WORDS, ...DICT];

import type { Beat } from "../content/schema";

/**
 * 学生が 自分の ことばで 答える 所（台本の hanasu）の、返事の 名前の 一覧。
 * docs/design/29_ネオンモールの仕事.md §2。見かたは src/lib/hanasu.ts、調べるのは scripts/lint_content.ts。
 * other（もう 一度 聞く）は どれにも ある ので、ここには 書かない。
 */
export type HanasuBeat = Extract<Beat, { t: "hanasu" }>;

export const HANASU_KEYS = {
  /** 面接「何を 作りましたか。」「何に 使いましたか。」 */
  tsukutta: ["nai", "game", "site", "app", "tsukuru"],
  /** 面接「今、何を 作って いますか。」 */
  tsukuru: ["nai", "game", "site", "app", "tsukuru"],
  /** 面接「どこが 難しかったですか。」 */
  muzukashi: ["nai", "error", "kotoba", "aru"],
  /** ゲートで「一緒に 入っても いいですか。」 */
  gate: ["annai", "kotowaru", "ok"],
  /** 断った あと、どこへ 行けば いいかを 教える。 */
  uketsuke: ["annai"],
  /** 割引の 時の 案の 理由。 */
  riyuu: ["ari", "nashi"],
  /** 木村さんに 見せる「600円で、6ポイントです。」 */
  miseru: ["ok", "kin", "chigau"],
  /** 「お客さんに、どう 話しますか。」 */
  hanashi: ["ato", "kara", "ayamaru", "kimari"],
  /** 社員食堂の となりの 人「次は、どんな 機能が 出ますか。」 */
  tonari: ["wadai", "kotowaru", "moreta"],
  /** 「どこで なくしたと 思いますか。」 */
  doko: ["jikan", "shokudo", "hoka"],
  /** 帰社日の 田中さん「今、何を 作って いるの？」 */
  tanaka: ["ryouhou", "kotowaru", "daijoubu", "moreta"],
  /** 部屋を 借りる「どうして その 部屋ですか。」（heya） */
  heyariyuu: ["eki", "yasui", "hiroi", "aru"],
} as const satisfies Record<string, readonly string[]>;
export type HanasuId = keyof typeof HANASU_KEYS;

/** 画面 neon の mode（content/neon.json）。 */
export const NEON_MODES: readonly string[] = [
  "shashin",
  "wakeru",
  "erabu",
  "toosu:a",
  "toosu:b",
  "toosu:c",
  "toosu:han",
  "point",
  "tokei",
  "tomatta",
  "ichipun",
];

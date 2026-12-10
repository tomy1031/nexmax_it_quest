/**
 * クエストの メッセージログの 文（academy の `src/lib/quest/log.ts` の 写し。文と 色の 分け方は 同じ）。
 *
 * ログの 箱には 2種類の 字が 並ぶ。
 *   - 教材の 字 … `option.resultText`（読みは 教材の 読み方 → content/furigana.json）
 *   - 画面の 字 … ここで 組み立てる 文（content/ui.json の `library.quest.log.*`。読みは content/furigana.json だけ）
 *
 * academy は 画面の 字の 読みを この ファイルに 持って いた（QUEST_LOG_FURIGANA）。IT Quest では
 * 画面の 字は content/ui.json に 置き、読みは content/furigana.json が 持つ（`npm run lint:content` が 見張る）。
 * どちらの 字かを `source` で 持つので、画面は 教材の 字だけに 教材の 読み方を わたせる
 *（画面の「レベルが 上がった」を 教材の `["上","うえ"]` で 読まない。academy で 2026-09-11 に 起きた まちがい）。
 *
 * **UI を 含まない。** React も 色も ここには 無い（`state.ts` と 同じ）。
 */

import type { Quest } from "@/content/schema";
import { t } from "@/lib/t";
import { currentPhase, type QuestState } from "./state";

/** ログの 色の 分け方（原典の critical / hit / miss / system と 同じ）。 */
export type QuestLogTone = "normal" | "critical" | "hit" | "miss" | "system";

export interface QuestLogLine {
  readonly text: string;
  readonly tone: QuestLogTone;
  /** 教材の 字（quest）か 画面の 字（ui）か。教材の 字にだけ 教材の 読み方を 使う。 */
  readonly source: "quest" | "ui";
}

const ui = (text: string, tone: QuestLogTone): QuestLogLine => ({ text, tone, source: "ui" });

/** まだ 1手も 打って いない ときの 1行（教材の 名前が 入るので、教材の 読み方も 要る）。 */
export function questLogOpening(quest: Quest): string {
  return t("library.quest.log.opening", { title: quest.title });
}

/**
 * いまの 出来事（`state.event`）を ログの 行に 直す。出来事が 無ければ 空。
 *
 * 場面は `state` から 引く——手を えらんだ 直後は まだ 場面が 進んで いないので、
 * `currentPhase` は「その 手を 打った 場面」を 返す。
 */
export function questLogLines(quest: Quest, state: QuestState): QuestLogLine[] {
  const event = state.event;
  const phase = currentPhase(quest, state);
  if (!event || !phase) return [];

  const lines: QuestLogLine[] = [];

  if (event.kind === "turn") {
    const option = phase.options[event.optionIndex];
    const player = state.players[event.playerIndex];
    if (player) lines.push(ui(t("library.quest.log.action", { name: player.name }), "normal"));
    if (option) lines.push({ text: option.resultText, tone: option.type, source: "quest" });
    if (event.moneyLost > 0) {
      lines.push(ui(t("library.quest.log.money", { n: event.moneyLost }), "miss"));
    }
    if (event.hpLost > 0 && player) {
      lines.push(ui(t("library.quest.log.damage", { name: player.name, n: event.hpLost }), "miss"));
      if (player.hp <= 0) {
        lines.push(ui(t("library.quest.log.down", { name: player.name }), "miss"));
      }
    }
    if (event.leveledUp && player) {
      lines.push(ui(t("library.quest.levelUp", { name: player.name }), "critical"));
    }
    return lines;
  }

  if (event.kind === "revive") {
    if (event.revived) lines.push(ui(t("library.quest.revive.revived"), "critical"));
    lines.push(ui(t("library.quest.revive.restart"), "system"));
    if (event.relief > 0) {
      lines.push(ui(t("library.quest.revive.relief", { n: event.relief }), "hit"));
    }
    return lines;
  }

  lines.push(ui(t("library.quest.log.testStart"), "system"));
  lines.push(ui(t("library.quest.risk.boom"), "miss"));
  if (event.damage === 0) {
    lines.push(ui(t("library.quest.risk.none"), "critical"));
  } else {
    lines.push(ui(t("library.quest.log.warning", { n: event.risk }), "miss"));
    lines.push(ui(t("library.quest.log.redo", { cost: event.cost, damage: event.damage }), "miss"));
    if (event.survived) lines.push(ui(t("library.quest.risk.survived"), "system"));
  }
  return lines;
}

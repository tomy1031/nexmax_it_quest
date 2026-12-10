import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuestLogBox } from "../src/app/library/games/waterfall/QuestPlay";
import { QuestResult } from "../src/app/library/games/waterfall/QuestResult";
import { questFile, type Quest } from "../src/content/schema";
import { createQuestState, type QuestMember, type QuestState } from "../src/lib/quest/state";
import { KANJI } from "../src/lib/text/furigana";

/**
 * 画面の ふりがな（academy の tests/quest_result_ruby.test.tsx と quest_log_ruby.test.tsx の 写し。
 * IT Quest の テストは .ts だけを 読むので、JSX を createElement に 直した）。
 *
 * 終わりの 画面は クリアするか 倒れるかしないと 出ないので、e2e では 全部の 終わり方を 見られない。
 * 効果（useEffect）を 使わない 見せるだけの 部品なので、ここで そのまま 描いて 数える。
 */

const quest: Quest = questFile.parse(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, "..", "content", "library", "quests", "waterfall_quest.json"),
      "utf8",
    ),
  ),
);

/** 名前は カタカナ（名前の 漢字は 画面の 責任では ない）。 */
const MEMBERS: QuestMember[] = [
  { id: "a", name: "アン", type: "ISTJ", gender: "female" },
  { id: "b", name: "ソカ", type: null, gender: "male" },
];

function ending(status: QuestState["status"], relief = 0): QuestState {
  return { ...createQuestState(quest, MEMBERS), clearedPhases: 12, teamExp: 640, status, relief };
}

/** `<ruby>` の 外に 残った 漢字。 */
function bareKanji(html: string): string[] {
  const text = html.replace(/<ruby>.*?<\/ruby>/g, "").replace(/<[^>]*>/g, "");
  return [...new Set([...text].filter((char) => KANJI.test(char)))];
}

const result = (state: QuestState) =>
  renderToStaticMarkup(
    createElement(QuestResult, { quest, state, onRestart: () => {}, onContinue: () => {} }),
  );

const ENDINGS: readonly { name: string; status: QuestState["status"]; relief?: number }[] = [
  { name: "クリア", status: { kind: "cleared" } },
  { name: "特別救済つきの クリア", status: { kind: "cleared" }, relief: 300 },
  { name: "お金が つきた", status: { kind: "over", reason: "budget" } },
  { name: "みんな 倒れた", status: { kind: "over", reason: "hp" } },
];

describe("終わりの 画面に 裸の 漢字が 無い", () => {
  it.each(ENDINGS)("$name", ({ status, relief }) => {
    expect(bareKanji(result(ending(status, relief)))).toEqual([]);
  });

  it("ルビを 外すと 見つかる（数えかたが 空回りして いない）", () => {
    const html = result(ending({ kind: "cleared" }));
    expect(html).toContain("<ruby>");
    expect(bareKanji(html.replace(/<\/?ruby>|<rt[^>]*>.*?<\/rt>/g, "")).length).toBeGreaterThan(0);
  });
});

describe("ログの 箱の ルビ", () => {
  const log = (text: string, source: "quest" | "ui") =>
    renderToStaticMarkup(
      createElement(QuestLogBox, { quest, lines: [{ id: 1, text, tone: "critical", source }] }),
    );

  it("画面の 字「レベルが 上がった！」は あがった（うえ では ない）", () => {
    const html = log("ソカは レベルが 上がった！", "ui");
    expect(html).toMatch(/<ruby>上<rt[^>]*>あ<\/rt><\/ruby>/);
    expect(html).not.toContain("うえ");
  });

  it("画面の 字「【警告】N個の…」は ぜんぶ ルビが 付く", () => {
    const html = log("【警告】3個の 大きな バグが 見つかった！", "ui");
    expect(bareKanji(html)).toEqual([]);
    expect(html).toMatch(/<ruby>警告<rt[^>]*>けいこく<\/rt><\/ruby>/);
  });

  it("教材の 字（解説の ひとこと）は 教材の 読み方で 読める", () => {
    const text = quest.phases[0]!.options[0]!.resultText;
    expect(bareKanji(log(text, "quest"))).toEqual([]);
  });

  it("1行も 無い ときの「〜が 始まった！」にも ルビが 付く", () => {
    const html = renderToStaticMarkup(createElement(QuestLogBox, { quest, lines: [] }));
    expect(html).toContain(quest.title);
    expect(bareKanji(html)).toEqual([]);
  });
});

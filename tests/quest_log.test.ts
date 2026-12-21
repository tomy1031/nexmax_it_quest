import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { questFile, type Quest, type QuestOption } from "../src/content/schema";
import { FURIGANA } from "../src/lib/furigana-index";
import { questLogLines, questLogOpening, type QuestLogLine } from "../src/lib/quest/log";
import {
  createQuestState,
  currentPhase,
  isGoodOption,
  questReducer,
  reflectionPhase,
  RISK_PHASE_ID,
  type QuestMember,
  type QuestState,
} from "../src/lib/quest/state";
import { annotateRuby, buildFuriganaIndex, uncoveredKanji } from "../src/lib/text/furigana";

/**
 * ログの 読み（academy の tests/quest_log.test.ts の 写し。IT Quest の しくみに 合わせて 直した）
 *
 * academy では 画面が 書く 文の 読みを log.ts が 持って いた。IT Quest では 文は content/ui.json、
 * 読みは content/furigana.json。教材の 字（option.resultText）だけが 教材の 読み方を 使う（`source: "quest"`）。
 * ここは **遊んで 出た 文を そのまま** 検査する（文を 直書きすると、ログの 中身が 変わった ときに テストだけ 古い まま 緑に なる）。
 */

const quest: Quest = questFile.parse(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, "..", "content", "library", "quests", "waterfall_quest.json"),
      "utf8",
    ),
  ),
);

/** 教材の 字に 使う 索引（教材の 読み方が 先、無い 言葉は content/furigana.json）。 */
const questIndex = buildFuriganaIndex([...(quest.furigana ?? []), ...FURIGANA.entries]);

const MEMBER: QuestMember = { id: "a", name: "アン", type: "ISTJ", gender: "female" };

function optionIndex(state: QuestState, type: QuestOption["type"]): number {
  const phase = currentPhase(quest, state)!;
  return phase.options.findIndex(
    (option, index) => option.type === type && !state.chosen.includes(index),
  );
}

/** 1手 打って、出た ログを 集めて、解説を 閉じる。 */
function play(state: QuestState, type: QuestOption["type"], into: QuestLogLine[]): QuestState {
  const chosen = questReducer(quest, state, {
    type: "choose",
    optionIndex: optionIndex(state, type),
  });
  into.push(...questLogLines(quest, chosen));
  const next = questReducer(quest, chosen, { type: "advance" });
  if (next.event?.kind === "risk") {
    into.push(...questLogLines(quest, next));
    return questReducer(quest, next, { type: "advance" });
  }
  return next;
}

/** 出た ログを ぜんぶ 集める（良い 手・外した 手・倒れる・爆発・やり直し）。 */
function everyLine(): QuestLogLine[] {
  const lines: QuestLogLine[] = [];

  // 1) 通しで いちばん 良い 手（場面クリア・レベルアップ・リスク0の 爆発が 出る）
  let state = createQuestState(quest, [MEMBER]);
  for (let i = 0; i < quest.phases.length; i += 1) {
    state = play(play(state, "critical", lines), "hit", lines);
  }

  // 2) 外した 手（お金の 減り・ダメージ）
  play(createQuestState(quest, [MEMBER]), "miss", lines);

  // 3) 倒れる（体力を 1 にして 外す）
  const fresh = createQuestState(quest, [MEMBER]);
  play({ ...fresh, players: fresh.players.map((p) => ({ ...p, hp: 1 })) }, "miss", lines);

  // 4) リスクが 溜まった ままの 爆発（爆発する 場面の 入口に 座らせる）
  const at = quest.phases.findIndex((phase) => phase.id === RISK_PHASE_ID);
  const loaded: QuestState = {
    ...fresh,
    phaseIndex: at - 1,
    hiddenRisk: 12,
    budget: 100000,
    players: fresh.players.map((p) => ({ ...p, hp: 999, maxHp: 999 })),
  };
  play(play(loaded, "critical", lines), "hit", lines);

  // 5) 倒れて「やり直す」→ 反省クイズ → 再開（復活・特別救済の しらせ）
  const broke: QuestState = {
    ...fresh,
    budget: 5,
    players: fresh.players.map((p) => ({ ...p, hp: 1 })),
  };
  let over = questReducer(quest, broke, {
    type: "choose",
    optionIndex: optionIndex(broke, "miss"),
  });
  over = questReducer(quest, over, { type: "advance" });
  let quiz = questReducer(quest, over, { type: "continue" });
  for (let guard = 0; guard < 10; guard += 1) {
    const phase = reflectionPhase(quest, quiz);
    if (!phase) break;
    const good = phase.options.findIndex(
      (option, index) => isGoodOption(option) && !quiz.reflection!.picked.includes(index),
    );
    quiz = questReducer(quest, quiz, { type: "reflect", optionIndex: good });
  }
  lines.push(...questLogLines(quest, questReducer(quest, quiz, { type: "resume" })));

  return lines;
}

const LINES = everyLine();
const UI_LINES = LINES.filter((line) => line.source === "ui");

/** ログが 書く 文の 型。1つでも 出て いなければ 検査が 空っぽに なっている。 */
const TEMPLATES: readonly { name: string; match: RegExp }[] = [
  { name: "行動", match: /の 行動！$/ },
  { name: "お金が 減った", match: /^お金が \d+万 減った！$/ },
  { name: "ダメージ", match: /は \d+の ダメージ！$/ },
  { name: "たおれた", match: /は たおれて しまった！$/ },
  { name: "レベルアップ", match: /は レベルが 上がった！$/ },
  { name: "テスト スタート", match: /^===== テスト スタート =====$/ },
  { name: "爆発するぞ", match: /^たまって いた「バグ」が 爆発するぞ…！$/ },
  { name: "バグ ゼロ", match: /^すごい！ バグは ひとつも なかった！ テストは 順調だ！$/ },
  { name: "警告", match: /^【警告】\d+個の 大きな バグが 見つかった！$/ },
  { name: "やり直し", match: /^やり直しだ！ お金 -\d+万、みんなに \d+の ダメージ！$/ },
  { name: "生き残った", match: /^なんとか 生き残った…テストを 続けよう…$/ },
  { name: "復活", match: /^【復活】倒れて いた メンバーの HPが 全回復した！$/ },
  { name: "場面の 最初から", match: /^場面の 最初から やり直します。$/ },
  { name: "特別救済", match: /^【特別救済】特別予算 \d+万が 支給された！$/ },
];

describe("ログの 文が 出そろって いる", () => {
  it.each(TEMPLATES)("$name の 行が 出る", ({ match }) => {
    expect(UI_LINES.some((line) => match.test(line.text))).toBe(true);
  });

  it("教材の 字（解説の ひとこと）は source: quest", () => {
    const resultTexts = new Set(quest.phases.flatMap((p) => p.options.map((o) => o.resultText)));
    const questLines = LINES.filter((line) => line.source === "quest");
    expect(questLines.length).toBeGreaterThan(0);
    expect(questLines.every((line) => resultTexts.has(line.text))).toBe(true);
  });
});

describe("ふりがなの 覆い（必ず守るルール2）", () => {
  it("画面が 書く 文は content/furigana.json だけで 読める", () => {
    const bare = UI_LINES.filter((line) => uncoveredKanji(line.text, FURIGANA).length > 0);
    expect(bare.map((line) => line.text)).toEqual([]);
  });

  it("教材の 字は 教材の 読み方で 読める", () => {
    const bare = LINES.filter(
      (line) => line.source === "quest" && uncoveredKanji(line.text, questIndex).length > 0,
    );
    expect(bare.map((line) => line.text)).toEqual([]);
  });

  it("はじめの 1行にも 裸の 漢字が 無い", () => {
    expect(uncoveredKanji(questLogOpening(quest), questIndex)).toEqual([]);
  });
});

describe("読みの 中身（academy で 起きた 読みちがいを くり返さない）", () => {
  const readingOf = (text: string, surface: string) =>
    annotateRuby(text, FURIGANA).find((segment) => segment.text === surface)?.reading;

  it("「レベルが 上がった」は あがった", () => {
    const line = UI_LINES.find((item) => /レベルが 上がった/.test(item.text))!;
    expect(annotateRuby(line.text, FURIGANA).some((s) => s.reading === "うえ")).toBe(false);
    expect(annotateRuby(line.text, FURIGANA).some((s) => s.reading === "あ")).toBe(true);
  });

  it("「生き残った」は いきのこった", () => {
    const line = UI_LINES.find((item) => /生き残った/.test(item.text))!;
    expect(readingOf(line.text, "生")).toBe("い");
    expect(readingOf(line.text, "残")).toBe("のこ");
  });

  it("「警告」は けいこく、「個」は こ", () => {
    const line = UI_LINES.find((item) => /^【警告】/.test(item.text))!;
    expect(readingOf(line.text, "警告")).toBe("けいこく");
    expect(readingOf(line.text, "個")).toBe("こ");
  });

  it("教材の 読み方が 先に 当たる（同じ 表記なら 教材が 勝つ）", () => {
    const clashes = (quest.furigana ?? []).filter(([surface, reading]) =>
      FURIGANA.entries.some(([s, r]) => s === surface && r !== reading),
    );
    for (const entry of clashes) {
      expect(annotateRuby(entry[0], questIndex)).toEqual(
        annotateRuby(entry[0], buildFuriganaIndex([entry])),
      );
    }
  });
});

/** 社長の 話（全体を 聞いて うめる）の 計算（docs/design/16_社長の話.md）。 */
import { describe, expect, it } from "vitest";
import shachoJson from "../content/listenings/shacho-speech.json";
import { listeningFile } from "../src/content/schema";
import {
  canOpenQuestions,
  hearResult,
  lineFull,
  linePercent,
  nextStep,
  splitHeard,
  startLine,
  submitWhole,
  toGlobal,
  wholePercent,
} from "../src/lib/listening/lines";
import { wholeBest } from "../src/lib/listening/practice";
import { submitHeard } from "./listening-one";

const file = listeningFile.parse(shachoJson);
const lines = file.lines!;

describe("社長の 話の 教材", () => {
  it("12文で、選ぶ 問題は 無い（すぐ あとの 会話で、大事な ことを 自分の 言葉で 言う）", () => {
    expect(file.script).toHaveLength(12);
    expect(lines.questions).toHaveLength(0);
    expect(lines.actions).toHaveLength(0);
  });
  it("「信頼 ゼロから」の 文で コップが 出る・信頼は チャレンジの 言葉", () => {
    expect(file.script[lines.cupAt!]!.text).toContain("信頼 ゼロから");
    expect(lines.challenge.map((c) => c.word)).toContain("信頼");
  });
});

describe("① 聞いて 書く（％）", () => {
  it("はじめは 0％より 大きく 100％より 小さい（です・ます だけ 先に 開く）", () => {
    const s = startLine(file, 4);
    expect(linePercent(s)).toBeGreaterThanOrEqual(0);
    expect(linePercent(s)).toBeLessThan(100);
  });
  it("書いた 文は 空白・読点で 言葉に 分けて 入れる", () => {
    expect(splitHeard("時間を 守る、こと。")).toEqual(["時間を", "守る", "こと"]);
    // 数字の けたの 点では 切らない（4,000円 と 4000円 は 同じ）
    expect(splitHeard("会費は、1人 4,000円です。")).toEqual(["会費は", "1人", "4000円です"]);
  });
  it("言葉を 書くと ％が 上がり、文を 全部 書くと 100％", () => {
    const s0 = startLine(file, 4);
    const { state: s1, accepted } = submitHeard(s0, "時間");
    expect(accepted).toEqual(["時間"]);
    expect(linePercent(s1)).toBeGreaterThan(linePercent(s0));
    const { state: s2 } = submitHeard(s1, file.script[4]!.text);
    expect(lineFull(s2)).toBe(true);
    expect(linePercent(s2)).toBe(100);
  });
  it("前に 書いた 言葉から 状態を 作り直せる（同じ ％）", () => {
    const { state } = submitHeard(startLine(file, 4), "時間 守る");
    expect(linePercent(startLine(file, 4, ["時間", "守る"]))).toBe(linePercent(state));
  });
  it("ほかの 文の キーワードは その 文に 入らない", () => {
    const s = startLine(file, 0);
    expect(s.keywords.every((k) => file.script[0]!.text.includes(k))).toBe(true);
  });
});

describe("① 話の 全部の 文に 入れる", () => {
  const fresh = () => file.script.map((_, i) => startLine(file, i));
  it("1つの 入れる 所で、どの 文の 言葉でも 当たる（当たった 文だけ 変わる）", () => {
    const s0 = fresh();
    const r = submitWhole(s0, "おめでとうございます、時間");
    expect(r.pieces.every((p) => p.kind !== "miss")).toBe(true);
    expect(r.accepted[0]).toEqual(["おめでとうございます"]);
    expect(r.accepted[4]).toEqual(["時間"]);
    expect(r.states[11]).toBe(s0[11]);
    expect(wholePercent(r.states)).toBeGreaterThan(wholePercent(s0));
  });
  it("同じ 言葉が ある 文は、いっしょに 開く", () => {
    const at = file.script.flatMap((l, i) => (l.text.includes("信頼") ? [i] : []));
    expect(at.length).toBeGreaterThan(1);
    expect(Object.keys(submitWhole(fresh(), "信頼").accepted).map(Number)).toEqual(at);
  });
  it("話に 無い 言葉は はずれで、何も 変わらない", () => {
    const s0 = fresh();
    const r = submitWhole(s0, "ぬぬぬ");
    expect(r.pieces).toEqual([{ text: "ぬぬぬ", kind: "miss" }]);
    expect(r.accepted).toEqual({});
    expect(r.states).toEqual(s0);
  });
  it("もう 書いた 言葉は「もう 見つけた」", () => {
    const { states } = submitWhole(fresh(), "信頼");
    expect(submitWhole(states, "信頼").pieces[0]!.kind).toBe("repeat");
  });
  it("全部の 文を 書くと 100％・はじめは 50％より 下", () => {
    let s = fresh();
    expect(wholePercent(s)).toBeLessThanOrEqual(50);
    for (const l of file.script) s = submitWhole(s, l.text).states;
    expect(wholePercent(s)).toBe(100);
  });
});

describe("② 問題を 開く 条件（50％を こえる か パスワード）", () => {
  it("50％ ちょうどでは 開かない・51％で 開く", () => {
    expect(canOpenQuestions(50, 50, false)).toBe(false);
    expect(canOpenQuestions(51, 50, false)).toBe(true);
  });
  it("パスワードで 開けたら ％に よらず 開く", () => {
    expect(canOpenQuestions(0, 50, true)).toBe(true);
  });
  it("先生の 画面の 判定: 100＝正解・50を こえた＝おしい・ほか＝不正解", () => {
    expect(hearResult(100, 50)).toBe("ok");
    expect(hearResult(80, 50)).toBe("part");
    expect(hearResult(50, 50)).toBe("ng");
  });
});

describe("つぎの 問題", () => {
  it("中身の 問題 → 行動 → まとめ。答えた ものは とばす", () => {
    const action = {
      question: "電車が 止まりました。どう しますか。",
      options: [{ text: "連絡する", correct: true }, { text: "待つ" }],
      ok: "正解！",
      ng: "不正解。",
    };
    const question = {
      question: "あなたの 仕事は、どれですか。",
      line: 0,
      picture: { options: [], answer: "a" },
    } as unknown as (typeof lines.questions)[number];
    const asked = { ...lines, questions: [question, question] };
    const both = { ...asked, actions: [action, action] };
    expect(nextStep(both, {})).toEqual({ phase: "question", at: 0 });
    expect(nextStep(both, { questions: { 0: "ng" } })).toEqual({ phase: "question", at: 1 });
    const questions = { 0: "ok", 1: "ng" } as const;
    expect(nextStep(both, { questions })).toEqual({ phase: "action", at: 0 });
    expect(nextStep(both, { questions, actions: { 0: "ok" } })).toEqual({ phase: "action", at: 1 });
    expect(nextStep(both, { questions, actions: { 0: "ok", 1: "ok" } })).toEqual({
      phase: "finish",
    });
    // 行動の 問題が 無い 教材は、中身の 問題の あと すぐ まとめ
    expect(nextStep(asked, { questions })).toEqual({ phase: "finish" });
    // 中身の 問題が 無い 教材は、行動の 問題か まとめへ すぐ 進む（2026-12-28）
    expect(nextStep({ ...lines, actions: [action] }, {})).toEqual({ phase: "action", at: 0 });
    expect(nextStep(lines, {})).toEqual({ phase: "finish" });
  });
  it("前の 形（1文ずつ）の 記録だけの 人は、文の ％の 平均から 始まる", () => {
    const f = file as Parameters<typeof wholeBest>[0];
    const mine = Object.fromEntries(file.script.map((_, i) => [i, { best: i < 6 ? 100 : 50 }]));
    expect(wholeBest(f, undefined, mine)).toBe(75);
    expect(wholeBest(f, { best: 90 }, mine)).toBe(90);
    expect(wholeBest(f, undefined, undefined)).toBe(0);
  });
  it("文の 中の 位置を 全体の 位置に 直す", () => {
    expect([...toGlobal([new Set([0, 1]), new Set([2])], [0, 10])].sort((a, b) => a - b)).toEqual([
      0, 1, 12,
    ]);
  });
});

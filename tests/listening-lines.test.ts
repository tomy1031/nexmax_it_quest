/** 社長の 話（1文ずつ 3段階で 聞く）の 計算（docs/design/16_社長の話.md）。 */
import { describe, expect, it } from "vitest";
import shachoJson from "../content/listenings/shacho-speech.json";
import { listeningFile } from "../src/content/schema";
import {
  canOpenPicture,
  hearResult,
  lineDone,
  lineFull,
  linePercent,
  nextLine,
  splitHeard,
  startLine,
  submitHeard,
  toGlobal,
} from "../src/lib/listening/lines";

const file = listeningFile.parse(shachoJson);
const lines = file.lines!;

describe("社長の 話の 教材", () => {
  it("12文で、どの 文にも 絵の 問題が あり、正解は 1つ", () => {
    expect(file.script).toHaveLength(12);
    expect(lines.works).toHaveLength(12);
    for (const w of lines.works) {
      expect(w.picture.options).toHaveLength(3);
      expect(w.picture.options.map((o) => o.id)).toContain(w.picture.answer);
      if (w.action) expect(w.action.options.filter((o) => o.correct)).toHaveLength(1);
    }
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

describe("② 絵を 開く 条件（50％を こえる か パスワード）", () => {
  it("50％ ちょうどでは 開かない・51％で 開く", () => {
    expect(canOpenPicture(50, 50, false)).toBe(false);
    expect(canOpenPicture(51, 50, false)).toBe(true);
  });
  it("パスワードで 開けたら ％に よらず 開く", () => {
    expect(canOpenPicture(0, 50, true)).toBe(true);
  });
  it("先生の 画面の 判定: 100＝正解・50を こえた＝おしい・ほか＝不正解", () => {
    expect(hearResult(100, 50)).toBe("ok");
    expect(hearResult(80, 50)).toBe("part");
    expect(hearResult(50, 50)).toBe("ng");
  });
});

describe("文の 終わりと 次の 文", () => {
  it("絵だけの 文は 絵に 答えれば 終わり・行動の ある 文は 行動にも 答える", () => {
    expect(lines.works[0]!.action).toBeUndefined();
    expect(lineDone(lines, 0, { picture: "ng" })).toBe(true);
    expect(lines.works[2]!.action).toBeDefined();
    expect(lineDone(lines, 2, { picture: "ok" })).toBe(false);
    expect(lineDone(lines, 2, { picture: "ok", action: "ok" })).toBe(true);
  });
  it("次の 文は、まだ 終わって いない いちばん 前の 文", () => {
    expect(nextLine(lines, {})).toBe(0);
    expect(nextLine(lines, { 0: { picture: "ok" }, 1: { picture: "ok" } })).toBe(2);
  });
  it("文の 中の 位置を 全体の 位置に 直す", () => {
    expect([...toGlobal([new Set([0, 1]), new Set([2])], [0, 10])].sort((a, b) => a - b)).toEqual([
      0, 1, 12,
    ]);
  });
});

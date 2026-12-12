import { describe, expect, it } from "vitest";
import dressJson from "../content/dress-code.json";
import wordsJson from "../content/words.json";
import { dressCodeFile } from "../src/content/schema";
import { dressReasonOk, judgeDays } from "../src/lib/dress-code";

const DATA = dressCodeFile.parse(dressJson);
const WORD_IDS = new Set(wordsJson.words.map((w) => w.id));
const CARD_IDS = new Set(DATA.cards.map((c) => c.id));

describe("服装の きまりの 謎解き（docs/design/12_1日目の流れ.md §1-2）", () => {
  it("データ: 日の 正解の カード・書く 日・ヒントの 言葉が ある", () => {
    for (const d of DATA.days) for (const c of d.ok) expect(CARD_IDS.has(c)).toBe(true);
    expect(DATA.days.some((d) => d.id === DATA.write.day)).toBe(true);
    for (const id of [...DATA.ladder.words, ...DATA.hintQuiz.ladder.words])
      expect(WORD_IDS.has(id)).toBe(true);
    expect(DATA.rules.some((r) => r.id === DATA.ladder.look.target)).toBe(true);
    expect(DATA.hintQuiz.card.some((c) => c.id === DATA.hintQuiz.ladder.look.target)).toBe(true);
    expect(DATA.hintQuiz.options[DATA.hintQuiz.answer]).toBeTruthy();
  });
  it("どの 日も、だめな カードが 1つ 以上 ある（考える 所が ある）", () => {
    for (const d of DATA.days) expect(d.ok.length).toBeLessThan(DATA.cards.length);
  });
  it("お客さまの 会社へ 行く 日は スーツだけ。短パンは どの 日も ✕", () => {
    const visit = DATA.days.find((d) => d.id === "day-visit")!;
    expect(visit.ok).toEqual(["suit"]);
    for (const d of DATA.days) expect(d.ok).not.toContain("tanpan");
  });
  it("judgeDays: 合う カードだけ 正解。置いて いない 日は 不正解", () => {
    const r = judgeDays(DATA.days, { "day-normal": "hoodie", "day-come": "oc", "day-visit": null });
    expect(r).toEqual({ "day-normal": true, "day-come": false, "day-visit": false });
  });
  it("理由の 1文: お客さま などの 言葉が あれば 正解（書かない・短すぎは ✕）", () => {
    expect(dressReasonOk("お客さまの 会社へ 行く から、スーツです。", DATA.write.keys)).toBe(true);
    expect(dressReasonOk("I meet a Customer.", DATA.write.keys)).toBe(true);
    expect(dressReasonOk("スーツが すきだから。", DATA.write.keys)).toBe(false);
    expect(dressReasonOk("客", DATA.write.keys)).toBe(false);
  });
});

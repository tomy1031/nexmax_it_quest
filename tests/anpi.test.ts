import { describe, expect, it } from "vitest";
import { anpiMiss } from "@/lib/anpi";

describe("anpiMiss for the fictional safety check", () => {
  it.each([
    "無事です。いま ひかり公園に います。",
    "大丈夫です。公園にいます。",
    "けがはありません。公園にいます。",
    "ケガをしていません。避難場所にいます。",
    "今、公園にいる。けがなし。",
    "ぶじです\nこうえんにいます",
  ])("accepts a clear, truthful report: %s", (text) => {
    expect(anpiMiss(text)).toBeNull();
  });

  it.each([
    "けがはあります。公園にいます。",
    "大丈夫ではありません。公園にいます。",
    "無事ではありません。公園にいます。",
    "だいじょうぶじゃないです。公園にいます。",
    "無事です。でも、怪我をしました。公園にいます。",
    "公園にいます。けがをしています。",
  ])("does not mark an injury or negative status as safe: %s", (text) => {
    expect(anpiMiss(text)).toBe("unsafe");
  });

  it.each([
    ["", "safe"],
    ["公園にいます。", "safe"],
    ["無事かどうか知りません。公園にいます。", "safe"],
    ["けがは、えっと。公園にいます。", "safe"],
    ["無事です。", "place"],
    ["けががないです。今は公園です。", "iru"],
    ["大丈夫です。公園にいません。", "iru"],
  ])("returns the first missing element: %s", (text, miss) => {
    expect(anpiMiss(text)).toBe(miss);
  });
});

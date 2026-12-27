import { describe, expect, it } from "vitest";
import aobaJson from "../content/listenings/aoba-kickoff.json";
import { listeningFile } from "../src/content/schema";
import { FURIGANA } from "../src/lib/furigana-index";
import {
  hiddenKeywords,
  isLineRevealed,
  keywordHint,
  lineStarts,
  newlyRevealed,
  preOpenListening,
  createListening,
  revealRate,
  submitListening,
} from "../src/lib/listening/checks";
import { startListening, transcriptOf } from "../src/lib/listening/content";
import { kanaOf } from "../src/lib/text/furigana";

const aoba = listeningFile.parse(aobaJson);

describe("虫食い（preOpen）", () => {
  it("はじめから 文の 終わりが 開いて、中身の 言葉は かくれている", () => {
    const s = startListening(aoba);
    const t = transcriptOf(aoba);
    const starts = lineStarts(aoba.script.map((l) => l.text));
    // 5行目「Aobaは、プノンペンに 新しい 店を 出します。」: ます は 見え、プノンペン は かくれる
    const line = aoba.script[4]!.text;
    const at = starts[4]!;
    expect(s.revealed.has(at + line.indexOf("ます"))).toBe(true);
    expect(s.revealed.has(at + line.indexOf("プノンペン"))).toBe(false);
    expect(t.slice(at, at + line.length)).toBe(line);
    // 点は 増えない
    expect(s.score).toBe(0);
    expect(revealRate(s)).toBeGreaterThan(0);
    expect(revealRate(s)).toBeLessThan(aoba.revealGoal);
  });

  it("漢字の 語の 中の 読みでは 開けない（書いた 字の 所だけ）", () => {
    const fresh = createListening("会議です。", ["会議"], { minLength: 2, maxMiss: 5 }, FURIGANA);
    const s = preOpenListening(fresh, ["かい"]);
    expect(s.revealed.has(0)).toBe(false);
  });

  it("開けた 言葉を 打つと「もう 見つけたよ」（点なし・ミスでない）", () => {
    const s = submitListening(startListening(aoba), "わかりました");
    expect(s.log[0]?.kind).toBe("repeat");
    expect(s.misses).toBe(0);
  });
});

describe("山本社長の 話で 当てる", () => {
  it("キーワードは 漢字でも かなでも 見つかり、全部の 場所が 開く", () => {
    for (const kw of aoba.keywords) {
      const byKanji = submitListening(startListening(aoba), kw);
      expect(byKanji.foundKeywords, kw).toContain(kw);
      const kana = keywordHint(startListening(aoba), kw, 2).reading;
      const byKana = submitListening(startListening(aoba), kana);
      expect(byKana.foundKeywords, `${kw}→${kana}`).toContain(kw);
    }
  });

  it("「てんちょう」で はじめに 出る「店長」が 開く（よみで せいかい）", () => {
    const before = startListening(aoba);
    const after = submitListening(before, "てんちょう");
    expect(after.log[0]?.kind).toBe("hiragana");
    const t = transcriptOf(aoba);
    const at = t.indexOf("店長");
    expect(newlyRevealed(before, after)).toEqual(expect.arrayContaining([at, at + 1]));
  });

  it("数字の 語も 聞いた とおりに 打てる（さんじゅっぷん・ふたり）", () => {
    expect(submitListening(startListening(aoba), "さんじゅっぷん").foundKeywords).toContain("30分");
    expect(submitListening(startListening(aoba), "ふたり").foundKeywords).toContain("二人");
  });

  it("本文に ない 言葉・ローマ字・とちゅうまで を 見分ける", () => {
    expect(submitListening(startListening(aoba), "りんご").log[0]?.kind).toBe("miss");
    expect(submitListening(startListening(aoba), "boshuu").log[0]?.kind).toBe("romaji");
    const partway = submitListening(startListening(aoba), "ぼしゅうしない");
    expect(["partway", "close"]).toContain(partway.log[0]?.kind);
  });

  it("ヒント: 1回目は はじめの 1字と 字の 数、2回目は 読みを 全部", () => {
    const s = startListening(aoba);
    expect(keywordHint(s, "募集", 1)).toEqual({
      reading: "ぼしゅう",
      masked: "ぼ□□□",
      count: 4,
    });
    expect(keywordHint(s, "募集", 2).masked).toBe("ぼしゅう");
    expect(hiddenKeywords(s)).toContain("募集");
    expect(hiddenKeywords(submitListening(s, "募集"))).not.toContain("募集");
  });

  it("入れた 言葉で つづきから（開いた 所が 同じ）", () => {
    const played = ["ぷのんぺん", "じかん", "募集"].reduce(submitListening, startListening(aoba));
    const resumed = startListening(aoba, ["ぷのんぺん", "じかん", "募集"]);
    expect(revealRate(resumed)).toBe(revealRate(played));
    expect(resumed.misses).toBe(0);
  });

  it("文を かなで 打てば 全部の 文が 開く（数字は 聞いた とおりの 読みで）", () => {
    let s = startListening(aoba);
    const t = transcriptOf(aoba);
    for (const line of aoba.script) {
      const spelled = aoba.sounds.reduce((x, [w, r]) => x.replaceAll(w, r), line.text);
      const kana = kanaOf(spelled, FURIGANA);
      expect(kana, line.text).not.toBeNull();
      s = submitListening(s, kana!);
    }
    const starts = lineStarts(aoba.script.map((l) => l.text));
    const closed = aoba.script.filter((l, i) => !isLineRevealed(s, starts[i]!, l.text));
    expect(closed.map((l) => l.text)).toEqual([]);
    expect(t.length).toBeGreaterThan(0);
  });
});

describe("リスニングの データ", () => {
  it.each([aoba])("$id: キーワード・preOpen・sounds の 字が 台本に ある", (file) => {
    const t = transcriptOf(file);
    for (const kw of file.keywords) expect(t, kw).toContain(kw);
    for (const [w] of file.sounds) expect(t, w).toContain(w);
    for (const work of file.works) {
      if (work.kind !== "situation") continue;
      for (const item of work.items) {
        expect(item.line).toBeLessThan(file.script.length);
        expect(item.options.filter((o) => o.correct)).toHaveLength(1);
      }
    }
  });

  it("aoba-kickoff: 話す人が 2人で、sort の ワークが ある", () => {
    expect(aoba.participants.map((p) => p.id)).toEqual(["hendy", "yamamoto"]);
    expect(aoba.works[0]?.kind).toBe("sort");
    const s = submitListening(startListening(aoba), "ぼしゅう");
    expect(s.foundKeywords).toContain("募集");
    expect(submitListening(startListening(aoba), "さんじゅっぷん").foundKeywords).toContain("30分");
  });
});

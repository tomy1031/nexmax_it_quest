import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CHIPS_MAX, chipWords, findGloss, glossHitsFor } from "@/lib/gloss";
import { WORDS } from "@/lib/words";
import { GlossChips } from "@/ui/GlossChips";
import { GlossOff } from "@/ui/GlossOff";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

/** どの 画面の 文でも ことばを 押せる（docs/design/04_ことばと読む補助.md §16）。 */

const html = (node: ReactNode) => renderToStaticMarkup(node);
const ruby = (text: string) => createElement(RubyText, { text });
const glossIds = (markup: string) => [...markup.matchAll(/data-gloss="([^"]+)"/g)].map((m) => m[1]);
/** ふりがなを 除いた 文。 */
const plain = (markup: string) => markup.replace(/<rt[^>]*>.*?<\/rt>/g, "").replace(/<[^>]+>/g, "");

const TEXT = "入社式の 会場で 受付を します。";

describe("RubyText の 中の ことば", () => {
  it("何も しなくても、ことばの データに ある ことばを 包む", () => {
    expect(glossIds(html(ruby(TEXT)))).toEqual(["nyushashiki", "kaijo", "uketsuke"]);
  });

  it("包んでも、文の 字と ふりがなは 変わらない", () => {
    const on = html(ruby(TEXT));
    const off = html(createElement(GlossOff, null, ruby(TEXT)));
    expect(plain(on)).toBe(TEXT);
    expect(
      on.replace(/<span data-gloss="[^"]*">(.*?)<\/span>(?=<|$)/g, "$1").match(/<rt/g),
    ).toEqual(off.match(/<rt/g));
  });

  it("GlossText も 同じ 包み方で、2重に 包まない", () => {
    const g = html(createElement(GlossText, { text: TEXT }));
    expect(glossIds(g)).toEqual(glossIds(html(ruby(TEXT))));
  });

  it("GlossOff の 中では 何も 包まない（答えの ヒントに なる 属性も 残らない）", () => {
    const off = html(createElement(GlossOff, null, ruby(TEXT)));
    expect(off).not.toContain("data-gloss");
    expect(plain(off)).toBe(TEXT);
  });

  it("GlossOff に ことばを わたすと、その ことばだけ 包まない（言葉カードの 見出し）", () => {
    const one = html(createElement(GlossOff, { word: "kaijo" }, ruby(TEXT)));
    expect(glossIds(one)).toEqual(["nyushashiki", "uketsuke"]);
    // 外側で 全部 止めて いる ときは、止めた まま
    const both = html(
      createElement(GlossOff, null, createElement(GlossOff, { word: "kaijo" }, ruby(TEXT))),
    );
    expect(glossIds(both)).toEqual([]);
  });
});

describe("意味を 聞く 問い", () => {
  const words = (text: string) => glossHitsFor(text).map((h) => text.slice(h.start, h.end));

  it("聞いて いる ことばは 押せない（答えが 出て しまう）", () => {
    expect(findGloss("「最終」は、どんな 意味ですか？").length).toBeGreaterThan(0);
    expect(words("「最終」は、どんな 意味ですか？")).not.toContain("最終");
    expect(words("「納期」の 意味は どれですか。")).not.toContain("納期");
    expect(words("「ラストオーダー」は、どんな 意味ですか。")).toEqual(["意味"]);
  });

  it("意味を 説明する 文では 押せる", () => {
    expect(words("「最終」は、いちばん 最後と いう 意味です。")).toContain("最終");
    expect(words("「納期」を 守りましょう。")).toContain("納期");
  });
});

describe("選択肢の「ことば」の 札", () => {
  it("出た 順に、重なり なしで 多くて 5つ", () => {
    const got = chipWords([
      "納期を 報告します。",
      "納期を 相談します。",
      "予算と 条件を 確認します。",
      "会場の 受付に 連絡します。",
    ]);
    expect(got.length).toBe(CHIPS_MAX);
    expect(new Set(got.map((w) => w.id)).size).toBe(got.length);
    expect(got[0]?.word).toBe("納期");
  });

  it("N5 の やさしい ことばは 出さない", () => {
    const easy = WORDS.filter((w) => w.jlpt === "N5").map((w) => w.word);
    expect(chipWords(easy)).toEqual([]);
  });

  it("問いが 意味を 聞いて いる ことばは 出さない", () => {
    const ids = chipWords(["納期の ことです。"], "「納期」は、どんな 意味ですか。").map(
      (w) => w.word,
    );
    expect(ids).not.toContain("納期");
  });

  it("選ぶ 物が ことば 1つだけで、札の 無い 物が ある ときは 出さない（答えが 目立つ）", () => {
    const ask = "のどが 痛いです。どこへ 行きますか。";
    expect(chipWords(["ふるい みせ", "内科", "あたらしい みせ"], ask)).toEqual([]);
    expect(chipWords(["内科", "受付"], ask).map((w) => w.word)).toEqual(["内科", "受付"]);
  });

  it("テストの 画面（GlossOff）と、ことばが 無い ときは 何も 出さない", () => {
    const chips = createElement(GlossChips, { texts: ["納期を 守ります。"] });
    expect(html(chips)).toContain('data-testid="gloss-chips"');
    expect(html(createElement(GlossOff, null, chips))).toBe("");
    expect(html(createElement(GlossChips, { texts: ["はい", undefined] }))).toBe("");
  });
});

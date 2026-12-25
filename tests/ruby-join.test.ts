import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import type { RubySegment } from "@/lib/text/furigana";
import { RubyParts } from "@/ui/RubyText";

const html = (parts: RubySegment[]) => renderToStaticMarkup(createElement(RubyParts, { parts }));
const text = (s: string) => s.replace(/<rt[^>]*>.*?<\/rt>/g, "").replace(/<[^>]*>/g, "");

describe("ふりがなの 前で 行が 折れない", () => {
  test("数字と 円は 1つに まとまる", () => {
    const s = html([{ text: "税込で 110" }, { text: "円", reading: "えん" }, { text: "です。" }]);
    expect(s).toContain('<span class="whitespace-nowrap">110<ruby>円');
    expect(text(s)).toBe("税込で 110円です。");
  });
  test("「お願い」の おも まとまる。ことばの 途中の おは そのまま", () => {
    const s = html([
      { text: "印鑑を お" },
      { text: "願", reading: "ねが" },
      { text: "いします。" },
    ]);
    expect(s).toContain('<span class="whitespace-nowrap">お<ruby>願');
    expect(text(s)).toBe("印鑑を お願いします。");
    expect(html([{ text: "なお" }, { text: "店", reading: "みせ" }])).not.toContain("nowrap");
  });
  test("閉じかっこと 句読点は、前の 字と 1つに まとまる", () => {
    const s = html([
      { text: "1か" },
      { text: "月分", reading: "げつぶん" },
      { text: "）を 見ます。" },
    ]);
    expect(s).toMatch(
      /nowrap">か?<ruby>月分.*<\/ruby><span class="inline-block">）<\/span><\/span>/,
    );
    expect(text(s)).toBe("1か月分）を 見ます。");
    const cut = renderToStaticMarkup(
      createElement(RubyParts, { parts: [{ text: "見られません" }], after: "」" }),
    );
    expect(cut).toContain('<span class="whitespace-nowrap">ん<span class="inline-block">」');
    expect(text(cut)).toBe("見られません」");
    const rest = renderToStaticMarkup(
      createElement(RubyParts, { parts: [{ text: "」と 出ます" }], skip: 1 }),
    );
    expect(text(rest)).toBe("と 出ます");
  });
  test("断片が 1字ずつでも、つづく 閉じ記号は ぜんぶ 前の 字に 付く", () => {
    const s = html([
      { text: "行" },
      { text: "く" },
      { text: "。" },
      { text: "」" },
      { text: "と" },
    ]);
    expect(s).toContain('nowrap">く<span class="inline-block">。」</span></span>');
    expect(text(s)).toBe("行く。」と");
    // 閉じ記号だけの 断片は、前の ことばに わたして いたら 何も 出さない
    const given = createElement(RubyParts, {
      parts: [{ text: "。" }, { text: "」と" }],
      after: "！",
      skip: 2,
    });
    expect(text(renderToStaticMarkup(given))).toBe("と！");
  });
  test("文の 中の 句読点も、前の 字と まとまる", () => {
    const s = html([{ text: "〜、ありがとう ございました。" }]);
    expect(s).toContain('nowrap">〜、</span>');
    expect(s).toContain('nowrap">た。</span>');
    expect(text(s)).toBe("〜、ありがとう ございました。");
  });
});

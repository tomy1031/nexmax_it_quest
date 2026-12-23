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
});

import { describe, expect, it } from "vitest";
import { annotateRuby, buildFuriganaIndex, rubyInnerPositions } from "@/lib/text/furigana";

const idx = buildFuriganaIndex([
  ["何を", "なにを"],
  ["飲み", "のみ"],
  ["取り分け", "とりわけ"],
]);

describe("送りがなを ルビの 外に 出す", () => {
  it("後ろの かなを 外に 出す", () => {
    const segs = annotateRuby("何を 飲みますか", idx);
    expect(segs.filter((s) => s.reading)).toEqual([
      { text: "何", reading: "なに" },
      { text: "飲", reading: "の" },
    ]);
    expect(segs.map((s) => s.text).join("")).toBe("何を 飲みますか");
  });
  it("途中の かなが 一意に 決まるときは 外に 出す（一意でない ときは そのまま）", () => {
    expect(annotateRuby("取り分け", idx)).toEqual([
      { text: "取", reading: "と" },
      { text: "り" },
      { text: "分", reading: "わ" },
      { text: "け" },
    ]);
    const ambig = buildFuriganaIndex([
      ["入り日", "いりび"],
      ["乗り降り", "のりおり"],
    ]);
    expect(annotateRuby("入り日", ambig)).toEqual([
      { text: "入", reading: "い" },
      { text: "り" },
      { text: "日", reading: "び" },
    ]);
    expect(annotateRuby("乗り降り", ambig)).toEqual([
      { text: "乗", reading: "の" },
      { text: "り" },
      { text: "降", reading: "お" },
      { text: "り" },
    ]);
  });
  it("ことばの 途中では 切らせない（辞書の 下線が 漢字を 裸に しない）", () => {
    expect([...rubyInnerPositions("飲み", idx)]).toEqual([1]);
  });
});

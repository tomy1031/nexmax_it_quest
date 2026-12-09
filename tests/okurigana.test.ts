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
  it("途中の かなは そのまま（ルビは ことば 全体）", () => {
    expect(annotateRuby("取り分け", idx)).toEqual([
      { text: "取り分", reading: "とりわ" },
      { text: "け" },
    ]);
  });
  it("ことばの 途中では 切らせない（辞書の 下線が 漢字を 裸に しない）", () => {
    expect([...rubyInnerPositions("飲み", idx)]).toEqual([1]);
  });
});

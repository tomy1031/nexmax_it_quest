import { describe, expect, it } from "vitest";
import idoJson from "@content/ido.json";
import { idoFile, type IdoData } from "@/content/schema";
import { idoPlaceOfStory, idoWriteMiss } from "@/lib/ido";

const IDO = idoJson as IdoData;

describe("IDO の スマホの 画面の データ", () => {
  it("形が 正しく、どの 場所にも 無料の 物語が ちょうど 1本 ある", () => {
    expect(idoFile.safeParse(idoJson).success).toBe(true);
    for (const p of IDO.places) expect(p.stories.filter((s) => s.free)).toHaveLength(1);
  });
  it("物語の 文は 30字まで", () => {
    for (const p of IDO.places)
      for (const s of p.stories)
        for (const f of s.frames) expect(f.text.length).toBeLessThanOrEqual(30);
  });
  it("物語の id から 場所が 分かる", () => {
    expect(idoPlaceOfStory(IDO, "takoishi").id).toBe("osaka-castle");
    expect(idoPlaceOfStory(IDO, "nai").id).toBe(IDO.places[0]!.id);
  });
});

describe("どこが 見たいかの 1文", () => {
  it("日本語が 4字より 少ないと 書き直す", () => {
    expect(idoWriteMiss("")).toBe(true);
    expect(idoWriteMiss("castle")).toBe(true);
    expect(idoWriteMiss("城")).toBe(true);
    expect(idoWriteMiss("大手門が 見たいです。")).toBe(false);
  });
});

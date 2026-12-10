import { describe, expect, it } from "vitest";
import { GRAMMAR } from "@/lib/grammar";
import { WORDS } from "@/lib/words";

describe("ことばの JLPT レベル・カテゴリ・例文", () => {
  it("全 364 語に JLPT レベル（N5〜N1）と 例文が 付いて いる", () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(364);
    for (const w of WORDS) {
      expect(w.jlpt, `${w.id} に jlpt が無い`).toMatch(/^N[1-5]$/);
      expect(["it", "work", "life"]).toContain(w.kind);
      expect(w.example?.trim(), `${w.id} に example が無い`).toBeTruthy();
      if (w.minna !== undefined) {
        expect(w.minna).toBeGreaterThanOrEqual(1);
        expect(w.minna).toBeLessThanOrEqual(50);
      }
    }
  });

  it("実際に 使われた 文（used）が 300 語以上に 紐づいて いる", () => {
    const withUsed = WORDS.filter((w) => Boolean(w.used?.text));
    expect(withUsed.length).toBeGreaterThanOrEqual(300);
  });
});

describe("N4 以上の 文法ノート（content/grammar.json）", () => {
  it("重複 ID が なく、すべて N4 以上で 実際に 使われた 文と 例文を 持つ", () => {
    expect(GRAMMAR.length).toBeGreaterThanOrEqual(30);
    const ids = new Set<string>();
    for (const g of GRAMMAR) {
      expect(ids.has(g.id), `重複 id: ${g.id}`).toBe(false);
      ids.add(g.id);
      expect(["N4", "N3", "N2"]).toContain(g.jlpt);
      expect(g.used.text.trim()).toBeTruthy();
      expect(g.example.trim()).toBeTruthy();
      if (g.minna !== undefined) {
        expect(g.minna).toBeGreaterThanOrEqual(1);
        expect(g.minna).toBeLessThanOrEqual(50);
      }
    }
  });

  it("みんなの日本語の 課番号つきの 文法が 25 こ以上 ある", () => {
    expect(GRAMMAR.filter((g) => g.minna !== undefined).length).toBeGreaterThanOrEqual(25);
  });
});

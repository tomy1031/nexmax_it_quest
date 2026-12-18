import stage1 from "@content/stages/stage1.json";
import asakaiArticle from "@content/library/articles/asakai_team.json";
import { describe, expect, it } from "vitest";
import { defaultGrammarFilter, GRAMMAR, selectGrammar } from "@/lib/grammar";
import { grammarEntry, grammarFile } from "@/content/schema";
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

describe("文法ノート（みんなの日本語 初級 第2版）", () => {
  it("全IDは一意。実際の用例と独自例を持ち、JLPT は従来の32項目だけ", () => {
    expect(grammarFile.parse({ items: GRAMMAR }).items).toHaveLength(81);
    expect(new Set(GRAMMAR.map((g) => g.id)).size).toBe(81);
    for (const g of GRAMMAR) {
      expect(g.used.text.trim()).toBeTruthy();
      expect(g.used.where.trim()).toBeTruthy();
      expect(g.example.trim()).toBeTruthy();
      if (g.id.startsWith("add-")) expect(g.jlpt).toBeUndefined();
      else expect(["N4", "N3", "N2"]).toContain(g.jlpt);
    }
    expect(GRAMMAR.filter((g) => g.jlpt === "N4")).toHaveLength(30);
    expect(GRAMMAR.filter((g) => g.jlpt === "N3").map((g) => g.id)).toEqual(["ni-tsuite", "zutsu"]);
  });

  it("対応は72件・49課。初級Ⅰ・Ⅱは各36件。比較用の課は件数に足さない", () => {
    const { matches, others } = selectGrammar(defaultGrammarFilter);
    expect(matches).toHaveLength(72);
    expect(new Set(matches.map((g) => g.minna)).size).toBe(49);
    expect(selectGrammar({ ...defaultGrammarFilter, scope: "first" }).matches).toHaveLength(36);
    expect(selectGrammar({ ...defaultGrammarFilter, scope: "second" }).matches).toHaveLength(36);
    expect(others).toHaveLength(9);
    expect(others.every((g) => g.minna === undefined)).toBe(true);
    expect(others.filter((g) => g.reference?.kind === "unverified")).toHaveLength(5);
    for (let scope = 1; scope <= 50; scope++) {
      const group = selectGrammar({ ...defaultGrammarFilter, scope });
      expect(group.matches.length > 0).toBe(scope !== 48);
      expect(group.matches.every((g) => g.minna === scope)).toBe(true);
      expect(group.others.some((g) => g.reference?.kind === "unverified")).toBe(false);
    }
  });

  it.each([
    [17, "add-nakutemo-ii", "nakutemo", "context"],
    [25, "temo", "nakutemo", "context"],
    [26, "add-te-itadakemasenka", "te-itadakemasuka", "related"],
    [21, "add-opinion", "deshou", "context"],
    [32, "add-deshou-prediction", "deshou", "context"],
    [48, null, "add-causative", "related"],
  ] as const)("第%i課の比較用法を別に表示", (scope, exact, ref, kind) => {
    const { matches, others } = selectGrammar({ ...defaultGrammarFilter, scope });
    if (exact) expect(matches.map((g) => g.id)).toContain(exact);
    else expect(matches).toEqual([]);
    expect(others.map((g) => [g.id, g.reference?.kind])).toEqual([[ref, kind]]);
    expect(grammarEntry.safeParse({ ...others[0], minna: scope }).success).toBe(false);
  });

  it("可能形と丁寧な依頼の用例は、実際のステージと読み物にある", () => {
    const potential = GRAMMAR.find((g) => g.id === "kanoukei")!;
    expect(JSON.stringify(stage1)).toContain(potential.used.text);
    expect(potential.minna).toBe(27);
    const request = GRAMMAR.find((g) => g.id === "te-itadakemasuka")!;
    expect(JSON.stringify(asakaiArticle)).toContain(request.used.text);
    expect(request.used.where).toContain(asakaiArticle.title);
    expect(request.reference).toMatchObject({ kind: "related", lessons: [26] });
  });

  it("空白・波ダッシュ・全半角をそろえて検索。似た表現を課で見分けられる", () => {
    const find = (query: string) => selectGrammar({ ...defaultGrammarFilter, query }).matches;
    expect(find(" ～ていただけませんか ").map((g) => g.minna)).toEqual([26]);
    expect(find("そうです").map((g) => g.minna)).toEqual([43, 47]);
    expect(find("ｎｍｃｈａｔ").map((g) => g.id)).toContain("add-kore");
    const thank = find("早く直していただき");
    expect(thank.map((g) => g.id)).toEqual(["te-itadaku"]);
    expect(find("奥田と申します").map((g) => g.minna)).toEqual([50]);
    expect(find("23番が出たら").map((g) => g.minna)).toEqual([25, 37]);
    expect(
      selectGrammar({
        ...defaultGrammarFilter,
        scope: 41,
        category: "polite",
        jlpt: "N4",
      }).matches.map((g) => g.id),
    ).toEqual(["te-itadaku"]);
  });
});

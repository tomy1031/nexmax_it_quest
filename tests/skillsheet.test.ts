import { describe, expect, it } from "vitest";
import { skillsheetFile } from "@/content/schema";
import { judgePr, judgeTokui } from "@/lib/ai/skillsheet-decision";
import {
  availableKeiken,
  defaultSheet,
  EMPTY_SHEET,
  firstKeiken,
  judgePrRule,
  judgeTokuiRule,
  keikenOk,
  keikenTexts,
  langRows,
  langsOk,
  nextLevel,
  sheetForReading,
  SKILLSHEET,
  toggleKeiken,
  toggleLang,
} from "@/lib/skillsheet";

/** Decisions API の 代わり（noul の 値だけ 返す）。呼ばれた 回数も 数える。 */
function fakeFetch(noul: number) {
  const calls: unknown[] = [];
  const impl = (async (_url: unknown, init?: { body?: string }) => {
    calls.push(JSON.parse(init?.body ?? "{}"));
    return new Response(
      JSON.stringify({ answers: { fits: { type: "noul", noul, confidence: 0.9 } } }),
      { status: 200 },
    );
  }) as typeof fetch;
  return { impl, calls };
}

describe("スキルシートの データ", () => {
  it("content/skillsheet.json が 形に 合う", () => {
    expect(skillsheetFile.safeParse(SKILLSHEET).success).toBe(true);
  });
  it("見本・仮の 中身の 言語と カードが データに ある", () => {
    const ids = new Set(SKILLSHEET.langs.map((l) => l.id));
    for (const l of SKILLSHEET.example.langs) expect(ids.has(l.id)).toBe(true);
    for (const l of SKILLSHEET.defaults.langs) expect(ids.has(l.id)).toBe(true);
    const cards = new Set(SKILLSHEET.keiken.cards.map((c) => c.id));
    for (const id of SKILLSHEET.defaults.keiken) expect(cards.has(id)).toBe(true);
  });
  it("仮の 中身は 決まりの 判定に 合格する", () => {
    expect(judgeTokuiRule(SKILLSHEET.defaults.tokui)).toBe(true);
    const d = defaultSheet();
    expect(judgePrRule(d.pr, d.prMode)).toBe(true);
  });
});

describe("言語の 札", () => {
  it("押す たびに 無し → ★ → ★★★ → 無し", () => {
    expect(nextLevel(undefined)).toBe(1);
    expect(nextLevel(1)).toBe(3);
    expect(nextLevel(3)).toBeUndefined();
    let langs = toggleLang({}, "java");
    expect(langs).toEqual({ java: 1 });
    langs = toggleLang(langs, "java");
    expect(langs).toEqual({ java: 3 });
    langs = toggleLang(langs, "java");
    expect(langs).toEqual({});
  });
  it("1つ 以上で 次へ。並びは データの 順", () => {
    expect(langsOk({})).toBe(false);
    expect(langsOk({ sql: 1 })).toBe(true);
    expect(langRows({ sql: 1, java: 3 }).map((r) => r.id)).toEqual(["java", "sql"]);
  });
});

describe("経験の カード", () => {
  const cards = SKILLSHEET.keiken.cards;
  it("終えた ステージの カードと、だれにでも 出る カード", () => {
    const got = availableKeiken(cards, (id) => id === "stage2").map((c) => c.id);
    expect(got).toEqual(["test-bug", "school-app"]);
    const review = availableKeiken(cards, (id) => id === "shogai").map((c) => c.id);
    expect(review).toContain("code-fix");
    expect(review).not.toContain("test-bug");
  });
  it("当てはまる ステージが 1つも 無い 人には 全部 出す", () => {
    expect(availableKeiken(cards, () => false)).toHaveLength(cards.length);
  });
  it("1〜3枚。選んだ 順を 残し、4枚目は 入らない", () => {
    let c = toggleKeiken([], "school-app", 3);
    c = toggleKeiken(c, "test-bug", 3);
    expect(c).toEqual(["school-app", "test-bug"]);
    c = toggleKeiken(c, "code-fix", 3);
    c = toggleKeiken(c, "kyaku-shitsumon", 3);
    expect(c).toHaveLength(3);
    expect(keikenOk(c)).toBe(true);
    expect(keikenOk([])).toBe(false);
    expect(toggleKeiken(c, "school-app", 3)).toEqual(["test-bug", "code-fix"]);
  });
});

describe("得意な こと（決まり）", () => {
  it("型の ことばが 入って、4字より 長い", () => {
    expect(judgeTokuiRule("テストが 得意です。")).toBe(true);
    expect(judgeTokuiRule("調べる ことが 好きです。")).toBe(true);
    expect(judgeTokuiRule("デザインが できます。")).toBe(true);
  });
  it("短い・型の ことばが 無い 文は ✕", () => {
    expect(judgeTokuiRule("得意です")).toBe(false);
    expect(judgeTokuiRule("")).toBe(false);
    expect(judgeTokuiRule("私は プログラマーです。")).toBe(false);
  });
});

describe("自己PR（決まり）", () => {
  it("1文: です・ます で 終わり、型の ことばが ある", () => {
    expect(judgePrRule(["私は 分からない ことを すぐ 聞きます。"], "one")).toBe(true);
    expect(judgePrRule(["私は 毎日 勉強します"], "one")).toBe(true);
    expect(judgePrRule(["私は 学生です。"], "one")).toBe(false);
    expect(judgePrRule(["毎日 勉強する"], "one")).toBe(false);
    expect(judgePrRule([], "one")).toBe(false);
  });
  it("3文: 3つの 欄が どれも です・ます で 終わる", () => {
    const ok = [
      "私は テストが 得意です。",
      "分からない ことは 先輩に 聞きます。",
      "日本語を がんばります。",
    ];
    expect(judgePrRule(ok, "three")).toBe(true);
    expect(judgePrRule([ok[0]!, "先輩に 聞く", ok[2]!], "three")).toBe(false);
    expect(judgePrRule(ok.slice(0, 2), "three")).toBe(false);
  });
});

describe("読む ための スキルシート", () => {
  it("書いて いない ときは 仮の 中身。経験の 1つ目の 文が 面接の 見本", () => {
    expect(sheetForReading(EMPTY_SHEET).done).toBe(true);
    expect(firstKeiken(EMPTY_SHEET)).toBe("学校で アプリを 作りました。");
  });
  it("書いた ときは 自分の 中身（選んだ 順）", () => {
    const mine = { ...EMPTY_SHEET, keiken: ["test-bug", "school-app"], done: true };
    expect(keikenTexts(mine)).toEqual([
      "テストを して、バグを 報告しました。",
      "学校で アプリを 作りました。",
    ]);
    expect(firstKeiken(mine)).toBe("テストを して、バグを 報告しました。");
  });
});

describe("AI の 判定（Gemini Decision）", () => {
  it("キーが 無い ときは 決まりの まま（API を 呼ばない）", async () => {
    const f = fakeFetch(0);
    expect(await judgeTokui("", "テストが 得意です。", undefined, f.impl)).toEqual({
      ok: true,
      source: "rule",
    });
    expect(f.calls).toHaveLength(0);
  });
  it("決まりで ✕なら AI に 聞かない", async () => {
    const f = fakeFetch(1);
    expect((await judgeTokui("key", "はい", undefined, f.impl)).ok).toBe(false);
    expect((await judgePr("key", ["学生です。"], "one", undefined, f.impl)).ok).toBe(false);
    expect(f.calls).toHaveLength(0);
  });
  it("決まりで ○の 文は AI の 答えに したがう", async () => {
    const yes = fakeFetch(0.9);
    expect(await judgeTokui("key", "テストが 得意です。", undefined, yes.impl)).toEqual({
      ok: true,
      source: "ai",
    });
    const no = fakeFetch(0.1);
    expect(
      (await judgePr("key", ["私の 友だちは 勉強します。"], "one", undefined, no.impl)).ok,
    ).toBe(false);
    expect(no.calls).toHaveLength(1);
  });
  it("AI が 失敗したら 決まりの 判定", async () => {
    const broken = (async () => new Response("", { status: 500 })) as typeof fetch;
    expect(await judgeTokui("key", "テストが 得意です。", undefined, broken)).toEqual({
      ok: true,
      source: "rule",
    });
  });
});

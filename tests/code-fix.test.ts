import { describe, expect, it } from "vitest";
import myPullsJson from "../content/my-pulls.json";
import { myPullsFile } from "../src/content/schema";
import { codeTokens, diffOf, fileOf, fixedPull, judgeConstFix } from "../src/lib/code-fix";

const pull = myPullsFile.parse(myPullsJson).pulls[0]!;
const base = fileOf(pull.before);
const judge = (src: string) => judgeConstFix(src, base, pull.fix.value);
const PEOPLE = "  people: { required: true, min: 1, max: 8 },";
const TEXT = "export const peopleText = { from: 1, to: 8 };";
/** 2つの 8を name に かえて、上に decl を 足した ファイル。 */
const edit = (decl: string, name = "MAX_PEOPLE", src = base) =>
  `${decl}\n${src.replace("max: 8", `max: ${name}`).replace("to: 8", `to: ${name}`)}`;
const DECL = "const MAX_PEOPLE = 8;";
const GOOD = edit(DECL);

describe("自分で 打って 直した コードの 見かた（docs/design/09_チケットと朝礼.md §10-6）", () => {
  it("もとの ファイルには、直す 8が 2つの 行に ある", () => {
    expect(base).toContain(PEOPLE);
    expect(base).toContain(TEXT);
    expect(base.split("\n").filter((l) => l.includes(pull.fix.mark))).toHaveLength(1);
  });

  it.each([
    ["見本の とおり", GOOD],
    ["セミコロンなし", edit("const MAX_PEOPLE = 8").replaceAll(";", "")],
    ["空白の ちがい", edit("const MAX_PEOPLE=8;").replace("max: MAX_PEOPLE", "max:MAX_PEOPLE")],
    ["ほかの 名前", edit("const maxPeople = 8;", "maxPeople")],
    ["短い 名前", edit("const MAX = 8;", "MAX")],
    ["コメント付き", edit("// 予約の 人数\nconst MAX_PEOPLE = 8;")],
  ])("通る: %s", (_, src) => expect(judge(src)).toMatchObject({ ok: true }));

  it.each([
    ["same", base],
    ["same", base.replace("max: 8", "max: 4 + 4")],
    ["zenkaku", edit("const MAX_PEOPLE ＝ 8;")],
    ["zenkaku", edit("const　MAX_PEOPLE = 8;")],
    ["undefined", base.replace("max: 8", "max: MAX_PEOPLE")],
    ["undefined", edit("").replace("\n", "")],
    ["keyword", edit("let MAX_PEOPLE = 8;")],
    ["keyword", edit("MAX_PEOPLE = 8;")],
    ["value", edit("const MAX_PEOPLE = 10;")],
    ["taken", edit("const name = 8;", "name")],
    ["name", edit("const a = 8;", "a")],
    ["name", edit("const EIGHT = 8;", "EIGHT")],
    ["unused", `${DECL}\n${base}`],
    ["order", `${edit("")}\n${DECL}`],
    ["rest", `${DECL}\n${base.replace("max: 8", "max: MAX_PEOPLE")}`],
    ["rest", `${DECL}\n${base.replace("to: 8", "to: MAX_PEOPLE")}`],
    ["other", GOOD.replace("maxLength: 20", "maxLength: 30")],
    ["other", GOOD.replace("required: true", "required: false")],
    ["other", GOOD.replace('  date:   { required: true, from: "tomorrow" },\n', "")],
  ] as const)("止める（%s）", (miss, src) => {
    expect(judge(src)).toMatchObject({ ok: false, miss });
    expect(pull.fix.misses[miss]).toBeTruthy();
  });

  it("8が 1つ 残って いる ときは、その 行を 言う", () => {
    const src = `${DECL}\n${base.replace("max: 8", "max: MAX_PEOPLE")}`;
    const at = src.split("\n").indexOf(TEXT) + 1;
    expect(judge(src)).toMatchObject({ miss: "rest", line: at });
  });

  it("ほかの 所が 変わった ときは、その 行を 言う", () => {
    const src = GOOD.replace("maxLength: 13", "maxLength: 15");
    const at = src.split("\n").findIndex((l) => l.includes("maxLength: 15")) + 1;
    expect(judge(src)).toMatchObject({ miss: "other", line: at });
  });

  it("使う 所が 関数の 中なら、ファイルの 下で 作っても よい（いちばん 外だけ）", () => {
    const fn = "function ok(n) {\n  return n <= 8;\n}";
    const below = `${fn.replace("<= 8", "<= MAX_PEOPLE")}\n${DECL}`;
    expect(judgeConstFix(below, fn, "8")).toMatchObject({ ok: true });
  });

  it("打った コードを 動かさない（危ない 文字列は ただの まちがい）", () => {
    const w = globalThis as { hacked?: boolean };
    expect(judge(`globalThis.hacked = true;\n${base}`).ok).toBe(false);
    expect(w.hacked).toBeUndefined();
  });

  it("引用符・空白・セミコロンの ちがいは 同じ 部品に なる", () => {
    const text = (s: string) => codeTokens(s).map((x) => x.text);
    expect(text("a = 'x';")).toEqual(text('a="x"'));
  });

  it("打った コードから 変わった 所を 作り、コメントは その 行に 付く", () => {
    const same = fixedPull(pull, fileOf(pull.after));
    expect(same.diff).toEqual(pull.after);
    expect(same.lines).toEqual({ const: 7, why: 9 });
    const mine = fixedPull(pull, edit("const LIMIT = 8;", "LIMIT"));
    const at = (no: number) => mine.diff.find((l) => l.no === no)!;
    expect(at(mine.lines["const"]!)).toMatchObject({ sign: "+" });
    expect(at(mine.lines["const"]!).code).toContain("max: LIMIT");
    expect(at(mine.lines["why"]!).code).toContain("memo:");
    // 途中から 始めた とき・合わない コードは、データの 形
    expect(fixedPull(pull, null).diff).toEqual(pull.after);
    expect(diffOf(["a", "b"], ["a", "c"]).map((l) => l.sign)).toEqual([" ", "-", "+"]);
  });
});

import { describe, expect, it } from "vitest";
import myPullsJson from "../content/my-pulls.json";
import { myPullsFile } from "../src/content/schema";
import { codeTokens, diffOf, fileOf, fixedPull, judgeConstFix } from "../src/lib/code-fix";

const pull = myPullsFile.parse(myPullsJson).pulls[0]!;
const base = fileOf(pull.before);
const judge = (src: string) => judgeConstFix(src, base, pull.fix.value);
const LIMIT = "  if (message.length > 500) return false;";
/** 上に decl を 足し、500の 行を line に かえた ファイル。 */
const edit = (decl: string, line: string) => `${decl}\n${base.replace(LIMIT, line)}`;
const USE = "  if (message.length > MAX_MESSAGE) return false;";

describe("自分で 打って 直した コードの 見かた（docs/design/09_チケットと朝礼.md §10-6）", () => {
  it("もとの ファイルには、消した 行が 無く、直す 行が 1つ ある", () => {
    expect(base).toContain(LIMIT);
    expect(base).not.toContain('message === ""');
    expect(base.split("\n").filter((l) => l.includes(pull.fix.mark))).toHaveLength(1);
  });

  it.each([
    ["見本の とおり", edit("const MAX_MESSAGE = 500;", USE)],
    ["セミコロンなし", edit("const MAX_MESSAGE = 500", USE.replace(";", ""))],
    ["空白の ちがい", edit("const MAX_MESSAGE=500;", "if(message.length>MAX_MESSAGE)return false")],
    ["ほかの 名前", edit("const maxLength = 500;", USE.replace("MAX_MESSAGE", "maxLength"))],
    [
      "{ } で 書く",
      edit("const LIMIT = 500;", "  if (message.length > LIMIT) {\n    return false;\n  }"),
    ],
    ["反対の 向き", edit("const LIMIT = 500;", "  if (LIMIT < message.length) return false;")],
    [
      "コメント付き",
      edit(
        "// 最大の 文字数\nconst LIMIT = 500;",
        "  if (message.length > LIMIT) return false; // OK",
      ),
    ],
    [
      "関数の 中で 作る",
      base.replace(LIMIT, `  const LIMIT = 500;\n  if (message.length > LIMIT) return false;`),
    ],
    ["ファイルの 下で 作る", `${base.replace(LIMIT, USE)}\nconst MAX_MESSAGE = 500;`],
  ])("通る: %s", (_, src) => expect(judge(src)).toMatchObject({ ok: true }));

  it.each([
    ["same", base],
    ["same", base.replace("500", "499 + 1")],
    ["zenkaku", edit("const MAX_MESSAGE ＝ 500;", USE)],
    ["zenkaku", edit("const　MAX_MESSAGE = 500;", USE)],
    ["undefined", base.replace("500", "max")],
    ["keyword", edit("let MAX_MESSAGE = 500;", USE)],
    ["keyword", edit("MAX_MESSAGE = 500;", USE)],
    ["value", edit("const MAX_MESSAGE = 50;", USE)],
    ["taken", edit("const name = 500;", USE.replace("MAX_MESSAGE", "name"))],
    ["name", edit("const a = 500;", USE.replace("MAX_MESSAGE", "a"))],
    ["name", edit("const NUM_500 = 500;", USE.replace("MAX_MESSAGE", "NUM_500"))],
    ["unused", edit("const MAX_MESSAGE = 500;", LIMIT)],
    ["order", base.replace(LIMIT, `${USE}\n  const MAX_MESSAGE = 500;`)],
    ["other", edit("const MAX_MESSAGE = 500;", USE.replace(">", "<"))],
    ["other", edit("const MAX_MESSAGE = 500;", USE).replace("return true", "return false")],
    ["other", edit("const MAX_MESSAGE = 500;", USE).replace("  return true;\n", "")],
    ["other", edit("const MAX_MESSAGE = 500;", USE.replace("return false", "return\n false"))],
  ] as const)("止める（%s）", (miss, src) => {
    expect(judge(src)).toMatchObject({ ok: false, miss });
    expect(pull.fix.misses[miss]).toBeTruthy();
  });

  it("ほかの 所が 変わった ときは、その 行を 言う", () => {
    const src = edit("const MAX_MESSAGE = 500;", USE).replace("return true", "return 1");
    const at = src.split("\n").findIndex((l) => l.includes("return 1")) + 1;
    expect(judge(src)).toMatchObject({ miss: "other", line: at });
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
    expect(same.lines).toEqual({ const: 9, why: 4 });
    const mine = fixedPull(
      pull,
      base.replace(LIMIT, "  const LIMIT = 500;\n  if (message.length > LIMIT) return false;"),
    );
    const at = (no: number) => mine.diff.find((l) => l.no === no)!;
    expect(at(mine.lines["const"]!)).toMatchObject({ sign: "+" });
    expect(at(mine.lines["const"]!).code).toContain("> LIMIT");
    expect(at(mine.lines["why"]!).code).toContain("form.name");
    // 途中から 始めた とき・合わない コードは、データの 形
    expect(fixedPull(pull, null).diff).toEqual(pull.after);
    expect(diffOf(["a", "b"], ["a", "c"]).map((l) => l.sign)).toEqual([" ", "-", "+"]);
  });
});

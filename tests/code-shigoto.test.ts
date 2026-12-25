import { describe, expect, it } from "vitest";
import type { CodeCase, MakeTask, ShitsumonField } from "@/content/schema";
import { judgeCode, readValue, RUN_BODY, type RunResult } from "@/lib/code-run";
import { CODE_TASKS, codeMode, isMake, JUNBAN_TASKS, startOf, wrongTurn } from "@/lib/code-shigoto";
import { judgeRenrakuRule, RENRAKU_TELLS } from "@/lib/renraku";

/** 画面の Worker と 同じ 中身を、ここで 動かす。 */
const run = (code: string, fn: string, cases: CodeCase[]): RunResult =>
  (new Function("input", RUN_BODY) as (x: unknown) => RunResult)({
    code,
    fn,
    cases: cases.map((c) => c.args),
  });
const judge = (task: MakeTask, code: string, own: CodeCase[]) => {
  const T = task.tsukuru;
  return judgeCode(task, own, run(code, T.fn, own), run(code, T.fn, T.checks));
};
const make = CODE_TASKS.filter(isMake);
const task = (id: string) => make.find((x) => x.id === id)!;

describe("1人で 進める 仕事（docs/design/32_1人で進める仕事.md）", () => {
  it("見本の コードと テストは 合格。書き始めの コードは 不合格", () => {
    expect(make.map((x) => x.id)).toEqual(["soryo", "soryo-henko", "yasumi"]);
    for (const x of make) {
      const T = x.tsukuru;
      expect(judge(x, T.model.join("\n"), T.modelCases), x.id).toEqual({ ok: true });
      expect(judge(x, T.start.join("\n"), T.modelCases).ok, x.id).toBe(false);
    }
  });

  it("ほかの 書き方の コードでも、動きが 正しければ 合格", () => {
    const x = task("soryo");
    for (const code of [
      "const shippingFee = (total) => (total < 3000 ? 500 : 0);",
      "export function shippingFee(total) { return total >= 3000 ? 0 : 500 }",
      "function shippingFee(t){ let fee = 500; if (t > 2999) fee = 0; return fee; }",
    ])
      expect(judge(x, code, x.tsukuru.modelCases), code).toEqual({ ok: true });
  });

  it("「より 大きい」の まちがい・足りない テスト・動かない コードを 見つける", () => {
    const x = task("soryo");
    const wrong = "function shippingFee(t) { return t > 3000 ? 0 : 500; }";
    expect(judge(x, wrong, [{ args: [8000], want: 0 }])).toMatchObject({ ok: false, why: "check" });
    expect(judge(x, wrong, [{ args: [3000], want: 0 }])).toMatchObject({ ok: false, why: "own" });
    const right = x.tsukuru.model.join("\n");
    expect(judge(x, right, [{ args: [8000], want: 0 }])).toMatchObject({ ok: false, why: "must" });
    expect(judge(x, "function shippingFee(t) { return", x.tsukuru.modelCases)).toMatchObject({
      ok: false,
      why: "error",
    });
    expect(judge(x, "function fee(t) { return 0; }", x.tsukuru.modelCases)).toMatchObject({
      why: "error",
    });
  });

  it("決まりが 変わった 仕事は、自分の 前の コードと テストから 始まる（前の テストは 不合格に なる）", () => {
    const x = task("soryo-henko");
    const mine = {
      code: "const shippingFee = (t) => t < 3000 ? 500 : 0;",
      cases: [{ args: [3000], want: 0 }],
    };
    const start = startOf(x, { soryo: mine });
    expect(start).toEqual({ code: mine.code, cases: [{ args: [3000, "大阪"], want: 0 }] });
    expect(startOf(x, {}).cases[0]!.args).toHaveLength(2);
    expect(judge(x, x.tsukuru.model.join("\n"), start.cases)).toMatchObject({ why: "own" });
  });

  it("数の 欄は、全角・「,」・「円」も 読む", () => {
    expect(readValue("３，０００円", false)).toBe(3000);
    expect(readValue("abc", false)).toBeNull();
    expect(readValue("", false)).toBeNull();
    expect(readValue("沖縄", true)).toBe("沖縄");
  });

  it("台本の mode を 読む。無い 手順は 開かない", () => {
    expect(codeMode("soryo:kiku")?.step).toBe("kiku");
    expect(codeMode("ninzu-review:tsukuru")).toBeNull();
    expect(codeMode("nai:kiku")).toBeNull();
  });

  it("書く 欄の 見本は、画面の 決まりで 合格する", () => {
    const check = (fields: ShitsumonField[], model: string[], id: string) =>
      expect(
        judgeRenrakuRule(Object.fromEntries(fields.map((f, i) => [f.id, model[i]!])), fields)
          .passed,
        id,
      ).toBe(true);
    for (const x of CODE_TASKS)
      for (const w of [x.kiku, x.dasu]) if (w) check(w.fields, w.model, x.id);
    for (const x of JUNBAN_TASKS) check(x.why.fields, x.why.model, x.id);
    for (const x of RENRAKU_TELLS.filter((r) => r.id.startsWith("mittsu-")))
      check(x.tell.fields, x.tell.model, x.id);
  });

  it("学生が 書きそうな 文を 認めて、大事な ことが 無い 文は 認めない", () => {
    const one = (fields: ShitsumonField[], id: string, text: string) =>
      judgeRenrakuRule(
        { [id]: text },
        fields.filter((f) => f.id === id),
      ).passed;
    const t = (id: string) => RENRAKU_TELLS.find((x) => x.id === id)!.tell.fields;
    const c = (id: string) => CODE_TASKS.find((x) => x.id === id)!;
    expect(one(c("soryo").kiku!.fields, "kingaku", "税金は入っていますか。")).toBe(true);
    expect(one(c("soryo").kiku!.fields, "itsu", "締め切りはいつですか。")).toBe(true);
    expect(one(c("soryo").kiku!.fields, "kingaku", "分かりました。")).toBe(false);
    expect(one(c("soryo-henko").kiku!.fields, "maniau", "はい、間に合います。")).toBe(true);
    expect(one(t("mittsu-tochu"), "itsu", "15時30分に終わります。")).toBe(true);
    expect(one(t("mittsu-tochu"), "itsu", "15時に終わります。")).toBe(false);
    expect(one(t("mittsu-kawari"), "dekiru", "1ページだけできます。")).toBe(true);
    expect(one(t("mittsu-kawari"), "muri", "すみません。全部はできません。")).toBe(true);
  });

  it("反対の 意味の 文・関係の 無い 文は 通さない。言い方が ちがっても 正しい 文は 通す", () => {
    const fieldsOf: Record<string, ShitsumonField[]> = {
      ...Object.fromEntries(
        CODE_TASKS.flatMap((x) =>
          (["kiku", "dasu"] as const).map((s) => [`${x.id}:${s}`, x[s]?.fields ?? []]),
        ),
      ),
      ...Object.fromEntries(RENRAKU_TELLS.map((x) => [x.id, x.tell.fields])),
      why: JUNBAN_TASKS[0]!.why.fields,
    };
    const ok = (at: string, id: string, text: string) =>
      judgeRenrakuRule(
        { [id]: text },
        fieldsOf[at]!.filter((f) => f.id === id),
      ).passed;
    const NG: [string, string, string][] = [
      ["ninzu-review:kiku", "doko", "田中さん、問題ありません。"],
      ["ninzu-review:kiku", "dou", "n >= 4 にしてください。"],
      ["ninzu-review:kiku", "dou", "14行目を直してください。"],
      ["mittsu-tochu", "ima", "今、まじめにがんばっています。"],
      ["mittsu-tochu", "ima", "3つ見ました。"],
      ["mittsu-tochu", "itsu", "13時半に終わります。"],
      ["soryo:dasu", "tashikameta", "3000円と2999円です。"],
      ["soryo:dasu", "tashikameta", "2999円は無料になりました。"],
      ["mittsu-kawari", "muri", "3ページできます。"],
      ["mittsu-kawari", "muri", "間に合います。"],
      ["mittsu-kawari", "dekiru", "明日はできません。"],
      ["mittsu-owari", "owatta", "予約とレビューは終わっていません。"],
      ["mittsu-owari", "nokori", "資料は今日全部終わりました。明日は休みます。"],
      ["why", "jun", "まず資料、次にレビュー、最後に予約ページです。"],
      ["yasumi:dasu", "naoshita", "休みの日も予約できます。"],
      ["soryo:kiku", "itsu", "いつも使います。"],
    ];
    for (const x of NG) expect(ok(...x), x.join(" ")).toBe(false);
    const OK: [string, string, string][] = [
      ["why", "wake", "山本社長が困っていますので。"],
      ["why", "wake", "緊急だからです。"],
      ["why", "jun", "最初にお店のページ、次にレビュー、最後に資料です。"],
      ["ninzu-review:kiku", "dou", "n > 4 にしてください。"],
      ["ninzu-review:kiku", "doko", "三行目がちがいます。"],
      ["soryo-henko:kiku", "maniau", "17時までには難しいです。"],
      ["soryo-henko:kiku", "maniau", "大丈夫です。"],
      ["soryo-henko:kiku", "kawaru", "5千円以上は無料、沖縄は千円です。"],
      ["soryo-henko:dasu", "tashikameta", "古いテストを直して、全部合格しました。"],
      ["soryo:kiku", "itsu", "納期を教えてください。"],
      ["yasumi:dasu", "onegai", "ご迷惑をおかけしました。"],
      ["yasumi:dasu", "naoshita", "8/13から8/15は予約不可にしました。"],
      ["mittsu-tochu", "itsu", "午後3時30分に終わります。"],
      ["mittsu-tochu", "itsu", "30分ほど遅れそうです。"],
      ["mittsu-owari", "nokori", "残りは明日やります。"],
      ["mittsu-owari", "owatta", "レビューが済みました。"],
      ["mittsu-kawari", "dekiru", "一枚なら作れます。"],
    ];
    for (const x of OK) expect(ok(...x), x.join(" ")).toBe(true);
  });

  it("module.exports と、日本語の 入力の “ ” でも 動く。「無料」は 0", () => {
    const x = task("yasumi");
    expect(
      judge(
        x,
        "module.exports = (day) => (day > 12 && day < 16 ? “closed” : “open”);",
        x.tsukuru.modelCases,
      ),
    ).toEqual({ ok: true });
    expect(readValue("無料", false)).toBe(0);
  });

  it("仕事の 順番: 今 困って いる 人 → 期限が 早い 物。最初に ちがう カードの 文を 出す", () => {
    const x = JUNBAN_TASKS[0]!;
    expect(wrongTurn(x, ["yoyaku", "review", "shiryo"])).toBeNull();
    expect(wrongTurn(x, ["review", "yoyaku", "shiryo"])?.id).toBe("review");
    expect(wrongTurn(x, ["yoyaku", "shiryo", "review"])?.id).toBe("shiryo");
    expect([...x.order].sort()).toEqual(x.cards.map((k) => k.id).sort());
  });
});

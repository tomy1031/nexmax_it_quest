import { describe, expect, it } from "vitest";
import sekkeiJson from "@content/sekkei.json";
import talkJson from "@content/listenings/mg-shigoto.json";
import { AI_TASKS, aiTaskOf, judgeAiFix, secretIds, wrongLines } from "@/lib/ai-shigoto";
import { judgeRenrakuRule, RENRAKU_TELLS } from "@/lib/renraku";

const lineOf = (id: string, no: number) =>
  aiTaskOf(id)!.answer.kurabe!.lines.find((l) => l.no === no)!;

describe("会社の AIと 働く（docs/design/31_AIと働く.md）", () => {
  it("頼む 文の 見本は 合格し、何も 頼まない 文は 合格しない", () => {
    for (const task of AI_TASKS) {
      const { fields, model } = task.ask;
      expect(model).toHaveLength(fields.length);
      const texts = (f: (i: number) => string) =>
        Object.fromEntries(fields.map((x, i) => [x.id, f(i)]));
      expect(
        judgeRenrakuRule(
          texts((i) => model[i]!),
          fields,
        ).passed,
        task.id,
      ).toBe(true);
      expect(
        judgeRenrakuRule(
          texts(() => "お願いします。"),
          fields,
        ).passed,
        task.id,
      ).toBe(false);
    }
  });

  it("AIの まちがいは、そのままでは 通らず、見本で 直る", () => {
    for (const task of AI_TASKS.filter((x) => x.answer.kurabe)) {
      expect(wrongLines(task).length, task.id).toBeGreaterThan(0);
      for (const l of task.answer.kurabe!.lines) {
        if (l.wrong) {
          expect(judgeAiFix(l, l.text), `${task.id} ${l.no}`).toBe(false);
          expect(judgeAiFix(l, l.wrong.model), `${task.id} ${l.no}`).toBe(true);
        } else expect(judgeAiFix(l, l.text)).toBe(false);
      }
    }
  });

  it("書き方が ちがっても 直った ことに する", () => {
    expect(judgeAiFix(lineOf("ticket-naosu", 5), "return Math.round( sum )")).toBe(true);
    expect(judgeAiFix(lineOf("ticket-naosu", 5), "return sum;")).toBe(false);
    expect(judgeAiFix(lineOf("test-koumoku", 4), "メモを 空に する → エラーが 出ない")).toBe(true);
    expect(judgeAiFix(lineOf("test-koumoku", 4), "メモを 空に する → 予約 できない")).toBe(false);
    expect(judgeAiFix(lineOf("youken-matome", 2), "シフト表は、管理部が 作ります。")).toBe(true);
    expect(judgeAiFix(lineOf("youken-matome", 5), "アプリを 作る。")).toBe(false);
  });

  it("チケット: AIの 計算は テストが 緑でも、99円の 物で 1円 ちがう", () => {
    const TAX = 1.1;
    expect(Math.floor(1000 * TAX)).toBe(1100);
    expect(Math.round(1000 * TAX)).toBe(1100);
    expect(Math.round(99 * TAX)).toBe(109);
    expect(Math.floor(99 * TAX)).toBe(108);
  });

  it("くらべる 物は、学生が 前に 見た 設計書・聞いた 話と 同じ", () => {
    const doc = aiTaskOf("test-koumoku")!.answer.kurabe!.source.lines;
    for (const it of sekkeiJson.shiryo.items.filter((x) => x.id !== "date")) {
      const row = doc.find((l) => l.startsWith(it.label))!;
      expect(row).toContain(it.hissu ? "必須" : "任意");
      expect(row).toContain(it.limit);
    }
    const said = talkJson.script.map((x) => x.text);
    for (const l of aiTaskOf("youken-matome")!.answer.kurabe!.source.lines)
      expect(said).toContain(l);
  });

  it("消す 物は 4つ。エラーの 文は 残す", () => {
    expect(secretIds(aiTaskOf("security-kesu")!)).toEqual(["namae", "denwa", "mail", "pass"]);
  });

  it("先輩に 話す: 見本は 通り、わけが ない 文は 通らない", () => {
    const tells = RENRAKU_TELLS.filter((x) => x.id.startsWith("ai-"));
    expect(tells).toHaveLength(5);
    for (const { id, tell } of tells) {
      const heard = tell.model.join(" ");
      const all = (s: string) => Object.fromEntries(tell.fields.map((f) => [f.id, s]));
      expect(judgeRenrakuRule(all(heard), tell.fields, { spoken: true }).passed, id).toBe(true);
      expect(judgeRenrakuRule(all("できました。"), tell.fields).passed, id).toBe(false);
      if (tell.fields.some((f) => f.id === "wake"))
        expect(
          judgeRenrakuRule({ nani: tell.model[0]!, wake: "直しました。" }, tell.fields).passed,
          id,
        ).toBe(false);
    }
  });

  it("学生が 書きそうな 文を、正しい 答えと 認める（学生の 目で 見て もらって 見つけた 文）", () => {
    const ask = (id: string, field: string, text: string) => {
      const f = aiTaskOf(id)!.ask.fields.filter((x) => x.id === field);
      expect(judgeRenrakuRule({ [field]: text }, f).passed, text).toBe(true);
    };
    for (const x of ["ほかのコードは変更しないでください", "他の部分はいじらないで下さい。"])
      ask("ticket-naosu", "mamoru", x);
    ask("youken-matome", "nani", "森本さんの話を要約してください。");
    ask("youken-matome", "mamoru", "言わなかったことは入れないでください。");
    ask("security-kesu", "tanomu", "なんで404が出ますか。");
    ask("test-koumoku", "mamoru", "仕様書を見て書いてください。");
    const tell = (id: string, field: string, text: string) => {
      const f = RENRAKU_TELLS.find((x) => x.id === id)!.tell.fields.filter((x) => x.id === field);
      expect(judgeRenrakuRule({ [field]: text }, f).passed, text).toBe(true);
    };
    tell("ai-ticket", "nani", "AIがMath.roundをMath.floorにしました。");
    tell("ai-ticket", "wake", "頼んでいないので、修正しました。");
    tell("ai-youken", "nani", "リーダーではなくて管理部です。");
    tell("ai-youken", "wake", "話にないので、削除しました。");
    tell("ai-neon", "kiku", "AIを使ってもかまいませんか。");
    tell("ai-irai", "kekka", "お知らせを書く画面が表示されました。");
    expect(judgeAiFix(lineOf("youken-matome", 2), "管理部が 作る。")).toBe(true);
    expect(judgeAiFix(lineOf("youken-matome", 2), "かんりぶが しふとひょうを つくる。")).toBe(true);
    expect(judgeAiFix(lineOf("youken-matome", 2), "管理部が シフト表を 出す。")).toBe(false);
    for (const x of ["予約 可能", "エラーに ならない", "OK"])
      expect(judgeAiFix(lineOf("test-koumoku", 2), `名前に 20文字 入れる → ${x}`), x).toBe(true);
    for (const x of ["名前に 21文字 入れる → 予約 できる", "名前に 20文字 入れる → 予約 不可能"])
      expect(judgeAiFix(lineOf("test-koumoku", 2), x), x).toBe(false);
  });
});

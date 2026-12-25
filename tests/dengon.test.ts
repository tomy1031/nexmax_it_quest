import { describe, expect, it } from "vitest";
import { judgeDengon } from "@/lib/ai/dengon-decision";
import { DENGON_MEMOS, dengonFixOne, judgeDengonRule, type DengonTexts } from "@/lib/dengon";

/** 電話の 伝言メモの 決まりの 判定（docs/design/09_チケットと朝礼.md §10）。 */
describe("伝言メモ（aoba-yamamoto）", () => {
  const memo = DENGON_MEMOS.find((m) => m.id === "aoba-yamamoto")!;
  const good: DengonTexts = {
    dare: "Aobaの 山本社長",
    ken: "予約の 画面の 件",
    bango: "06-1357-2468",
    jikan: "4時までに",
    kawari: "",
  };

  it("4つ 書けて いれば 合格", () => {
    const r = judgeDengonRule(good, memo);
    expect(r.items).toEqual({ dare: "ok", ken: "ok", bango: "ok", jikan: "ok", kawari: "ok" });
    expect(r.passed).toBe(true);
  });

  it("山田さんの「電話が ありました。」だけは 不合格", () => {
    const r = judgeDengonRule(
      { dare: "電話が ありました。", ken: "", bango: "", jikan: "", kawari: "" },
      memo,
    );
    expect(r.passed).toBe(false);
    expect(r.items.dare).toBe("missing");
    expect(dengonFixOne(r, memo)?.id).toBe("dare");
  });

  it("番号は 数字が 全部 合って いないと ✕（全角・ハイフン なし・空白は よい）", () => {
    expect(judgeDengonRule({ ...good, bango: "０６ １３５７ ２４６８" }, memo).items.bango).toBe(
      "ok",
    );
    expect(judgeDengonRule({ ...good, bango: "0613572468" }, memo).items.bango).toBe("ok");
    expect(judgeDengonRule({ ...good, bango: "06-1357-2486" }, memo).items.bango).toBe("missing");
    expect(judgeDengonRule({ ...good, bango: "06-1357" }, memo).items.bango).toBe("missing");
  });

  it("時間は 4時 か 16時。会議の 14時30分 では ✕", () => {
    expect(judgeDengonRule({ ...good, jikan: "16:00まで" }, memo).items.jikan).toBe("ok");
    expect(judgeDengonRule({ ...good, jikan: "４時" }, memo).items.jikan).toBe("partial");
    expect(judgeDengonRule({ ...good, jikan: "14時30分" }, memo).items.jikan).toBe("missing");
    expect(judgeDengonRule({ ...good, jikan: "2時30分まで" }, memo).items.jikan).toBe("missing");
  });

  it("会社の 名前が 無いと △（合格は する）、件の ことばが 無いと ✕", () => {
    const r = judgeDengonRule({ ...good, dare: "山本さま" }, memo);
    expect(r.items.dare).toBe("partial");
    expect(r.passed).toBe(true);
    expect(dengonFixOne(r, memo)?.id).toBe("dare");
    expect(judgeDengonRule({ ...good, ken: "大事な 件" }, memo).items.ken).toBe("missing");
  });

  it("キーが 無ければ 決まりで 見る。AI が clear でも、決まりで ✕の 欄は ✕の まま", async () => {
    expect((await judgeDengon("", memo, good)).source).toBe("rule");
    const fake = (async () =>
      new Response(
        JSON.stringify({
          answers: Object.fromEntries(
            ["dare", "ken", "jikan"].map((id) => [
              id,
              { type: "choice", choice: "clear", probabilities: {}, confidence: 1 },
            ]),
          ),
        }),
        { status: 200 },
      )) as unknown as typeof fetch;
    const r = await judgeDengon("k", memo, { ...good, bango: "06-1111-2222" }, fake);
    expect(r.source).toBe("ai");
    expect(r.items.bango).toBe("missing");
    expect(r.items.dare).toBe("ok");
    expect(r.passed).toBe(false);
  });
});

describe("伝言メモ（aoba-ogawa。何が どう 変わるか）", () => {
  const memo = DENGON_MEMOS.find((m) => m.id === "aoba-ogawa")!;
  const good: DengonTexts = {
    dare: "Aobaの 小川さん",
    ken: "予約の 人数の 件",
    bango: "",
    jikan: "",
    kawari: "10人から 8人に",
  };
  const kawari = (text: string) => judgeDengonRule({ ...good, kawari: text }, memo).items.kawari;

  it("番号と 時間が 無い メモ。3つ 書けて いれば 合格", () => {
    expect(memo.fields.map((f) => f.id)).toEqual(["dare", "ken", "kawari"]);
    expect(judgeDengonRule(good, memo).passed).toBe(true);
  });

  it.each([
    "10人から8人に",
    "10人→8人",
    "10→8",
    "10人を 8人に します",
    "１０人から ８人に",
    "十人から 八人に",
    "10人までを 8人までに",
    "8人に（10人から）",
  ])("前の 数と 新しい 数: %s", (text) => expect(kawari(text)).toBe("ok"));

  it.each(["８人に 変わります", "8人まで", "八人"])("新しい 数だけは △: %s", (text) => {
    expect(kawari(text)).toBe("partial");
  });

  it.each([
    "8人から10人",
    "8→10",
    "8を 10に",
    "10人",
    "18人",
    "十八人",
    "8時",
    "8人では ありません",
    "",
  ])("新しい 数が 8で ない: %s", (text) => expect(kawari(text)).toBe("missing"));
});

describe("電話の折り返し期限。分を時と混同しない", () => {
  for (const [id, correct, wrong] of [
    [
      "aoba-yamamoto",
      ["午後四時まで", "１６：００まで", "十六時までに", "ごごよじまで"],
      ["15:04", "午後4時半まで", "16時05分", "午前4時まで", "14:16まで"],
    ],
    [
      "umeda-tencho",
      ["午後六時まで", "6時まで", "18:00までに", "十八時まで", "18時00分まで"],
      ["17:06", "午前6時", "18時30分", "18:30", "午前六時まで", "5時と6時まで"],
    ],
  ] as const) {
    it(id + ": 午後の正時だけを認める", () => {
      const memo = DENGON_MEMOS.find((m) => m.id === id)!;
      const check = (jikan: string) =>
        judgeDengonRule({ dare: "", ken: "", bango: "", jikan, kawari: "" }, memo).items.jikan;
      for (const s of correct) expect(check(s), s).toBe("ok");
      for (const s of wrong) expect(check(s), s).toBe("missing");
      expect(check(correct[0].replace("まで", ""))).toBe("partial");
    });
  }
});

it("電話番号の欄はAIに渡さず、壊れた判定は端末内で再判定する", async () => {
  const memo = DENGON_MEMOS.find((m) => m.id === "aoba-yamamoto")!;
  const data = {
    dare: "Aobaの 山本社長",
    ken: "予約の 画面の 件",
    bango: "非送信の練習番号",
    jikan: "4時までに",
    kawari: "",
  };
  for (const choice of ["unknown", "toString", null]) {
    let body = "";
    const result = await judgeDengon("k", memo, data, async (_, init) => {
      body = String(init?.body);
      return Response.json({
        answers: Object.fromEntries(
          ["dare", "ken", "jikan"].map((id) => [id, { type: "choice", choice }]),
        ),
      });
    });
    expect(body).not.toContain(data.bango);
    expect(body).toContain(data.ken);
    expect(result).toEqual(judgeDengonRule(data, memo));
  }
});

import { describe, expect, it } from "vitest";
import { judgeMail } from "@/lib/ai/decisions";
import {
  EMPTY_MAIL,
  initialMailTexts,
  judgeMailField,
  judgeMailRule,
  mailFixOne,
  MAILS,
  type MailTexts,
} from "@/lib/mail";

/** お客さまへの メール（docs/design/09_チケットと朝礼.md §6）の 決まりの 判定。 */
const mail = MAILS.find((m) => m.id === "yamamoto-thanks")!;

const GOOD: MailTexts = {
  ...EMPTY_MAIL,
  subject: "本日の ミーティングの お礼",
  atena: "Aoba株式会社 山本様",
  nanori: "ネクストメイクの ソク ピセットです。",
  orei: "本日は お時間を いただき、ありがとう ございました。",
  yotei: "聞いた ことを 整理して、来週 ページの 案を 送ります。",
  musubi: "よろしく お願いいたします。",
};

describe("お客さまへの メール", () => {
  it("形の そろった ていねいな メールは 合格（全部 ○）", () => {
    const r = judgeMailRule(GOOD, mail);
    expect(r.passed).toBe(true);
    expect(Object.values(r.items).every((s) => s === "ok")).toBe(true);
    expect(mailFixOne(r)).toBeNull();
  });

  it("山田さんの 下書きの まま（くだけた 言葉・宛名 なし）は 不合格", () => {
    const r = judgeMailRule(
      {
        ...EMPTY_MAIL,
        nanori: "おつかれさまです！",
        orei: "今日は ありがとう。",
        yotei: "来週、案を 送るっす。",
        musubi: "じゃ、また。",
      },
      mail,
    );
    expect(r.passed).toBe(false);
    expect(r.items.subject).toBe("missing");
    expect(r.items.atena).toBe("missing");
    expect(r.items.musubi).toBe("missing");
    expect(r.casual).not.toBeNull();
    expect(mailFixOne(r)).toEqual({ kind: "field", id: "subject" });
  });

  it("宛名が「さん」だと ✕（様 が 要る）", () => {
    const r = judgeMailRule({ ...GOOD, atena: "山本さん" }, mail);
    expect(r.items.atena).toBe("missing");
    expect(r.passed).toBe(false);
    expect(mailFixOne(r)).toEqual({ kind: "field", id: "atena" });
  });

  it("会社の 名前の ない 宛名・「お願いします」は △（合格は する）", () => {
    const r = judgeMailRule({ ...GOOD, atena: "山本様", musubi: "よろしく お願いします。" }, mail);
    expect(r.items.atena).toBe("partial");
    expect(r.items.musubi).toBe("partial");
    expect(r.passed).toBe(true);
  });

  it("「了解です」が あると 不合格（直す ことは くだけた 言葉）", () => {
    const r = judgeMailRule({ ...GOOD, yotei: "ページの こと、了解です。案を 送ります。" }, mail);
    expect(r.casual).toBe("了解");
    expect(r.polite).toBe(false);
    expect(r.passed).toBe(false);
    expect(mailFixOne(r)).toEqual({ kind: "casual", word: "了解" });
  });

  it("文の 終わりが です・ます で ないと 不合格", () => {
    const r = judgeMailRule(
      { ...GOOD, orei: "今日は ありがとう ございました。楽しかった。" },
      mail,
    );
    expect(r.polite).toBe(false);
    expect(mailFixOne(r)).toEqual({ kind: "polite" });
  });
});

/** 障害の おわびの メール（docs/design/09_チケットと朝礼.md §8）。おわび・直した ことの 欄を 使う。 */
describe("おわびの メール", () => {
  const owabi = MAILS.find((m) => m.id === "shogai-owabi")!;
  const OK: MailTexts = {
    ...EMPTY_MAIL,
    subject: "予約の ボタンの エラーに ついて",
    atena: "Aoba株式会社 山本様",
    nanori: "ネクストメイクの ソクです。",
    owabi: "ご迷惑を おかけして、申し訳 ございません。",
    hokoku: "スマホで 予約の ボタンが 押せない エラーを 直しました。",
    korekara: "これからは、スマホでも 必ず 確認します。",
    musubi: "よろしく お願いいたします。",
  };

  it("使う 欄は 件名・宛名・名乗り・おわび・直した こと・これからの こと・結び", () => {
    expect(owabi.fields.map((f) => f.id)).toEqual([
      "subject",
      "atena",
      "nanori",
      "owabi",
      "hokoku",
      "korekara",
      "musubi",
    ]);
  });

  it("おわびと 直した ことが ある ていねいな メールは 合格（使わない 欄は 見ない）", () => {
    const r = judgeMailRule(OK, owabi);
    expect(r.passed).toBe(true);
    expect(r.items.owabi).toBe("ok");
    expect(r.items.hokoku).toBe("ok");
    expect(r.items.orei).toBe("ok");
  });

  it("田中さんの 下書きのように「バグでした。」だけでは 不合格（おわびが ✕）", () => {
    const r = judgeMailRule({ ...OK, owabi: "バグでした。" }, owabi);
    expect(r.items.owabi).toBe("missing");
    expect(r.passed).toBe(false);
    expect(
      mailFixOne(
        r,
        owabi.fields.map((f) => f.id),
      ),
    ).toEqual({ kind: "field", id: "owabi" });
  });

  it("はじめから 入って いる 欄（件名・宛名・名乗り・結び）は、そのままで ○", () => {
    const first = initialMailTexts(owabi, () => "", "ソク");
    expect(first.nanori).toBe("ネクストメイクの ソクです。");
    expect(owabi.fields.filter((f) => !f.given).map((f) => f.id)).toEqual([
      "owabi",
      "hokoku",
      "korekara",
    ]);
    const { items } = judgeMailRule(first, owabi);
    for (const f of owabi.fields.filter((x) => x.given)) expect(items[f.id], f.id).toBe("ok");
  });

  it("これからの ことが 無いと ✕。ふつうの 形は ていねいの ✕（です・ますを 学生が 直す）", () => {
    expect(judgeMailRule({ ...OK, korekara: "" }, owabi).items.korekara).toBe("missing");
    const plain = judgeMailRule(
      { ...OK, korekara: "これからは、何かを 足したら、スマホでも 見る。" },
      owabi,
    );
    expect(plain.items.korekara).not.toBe("missing");
    expect(plain.polite).toBe(false);
    expect(plain.passed).toBe(false);
  });

  it("テストの 表に 足した 1行は、はじめから 入る（「これからは、」を つける。直せる 欄の 中身だけ）", () => {
    const rule = "何かを 足したら、スマホでも 見る。";
    const at = (saved: string) => initialMailTexts(owabi, () => saved).korekara;
    expect(at(rule)).toBe(`これからは、${rule}`);
    expect(at("これから、スマホも 見ます。")).toBe("これから、スマホも 見ます。");
    expect(at("")).toBe("");
    expect(initialMailTexts(mail, () => rule)).toEqual(EMPTY_MAIL);
  });

  it("直した ことが 書いて いないと ✕", () => {
    const r = judgeMailRule({ ...OK, hokoku: "これから 気を つけます。" }, owabi);
    expect(r.items.hokoku).toBe("missing");
    expect(r.passed).toBe(false);
  });
});

it("予定表で判定する候補日はAIへ渡さない", async () => {
  const task = MAILS.find((m) => m.fields.some((f) => f.kind === "slot"))!;
  let payload = "";
  const res = await judgeMail(
    "k",
    task,
    { ...GOOD, kouho1: "候補日・非送信1", kouho2: "候補日・非送信2", kouho3: "候補日・非送信3" },
    async (_, init) => {
      payload = String(init?.body);
      return Response.json({ answers: {} });
    },
  );
  expect(payload).toContain(GOOD.atena);
  expect(payload).not.toContain("候補日・非送信");
  expect(res.source).toBe("rule");
});

/** 点検の 直し: 宛名の 人・「どうも ありがとう」・次の 予定（docs/design/09_チケットと朝礼.md §6）。 */
describe("お客さまへの メール: 宛名・どうも・次の 予定", () => {
  const field = (id: string, mailId = "yamamoto-thanks") =>
    MAILS.find((m) => m.id === mailId)!.fields.find((f) => f.id === id)!;

  it("正しい 宛名は ○（山本様 が 入る）", () => {
    for (const a of [
      "Aoba株式会社 山本様",
      "Aoba株式会社 山本社長様",
      "株式会社Aoba 山本様",
      "アオバ株式会社 山本 様",
      "Aoba 山本様",
      "Aoba株式会社 山本 社長 様",
      "Aoba株式会社\n山本様",
      "AOBA株式会社 山本さま",
      "Aoba株式会社 やまもと様",
      "株式会社Aoba 代表取締役 山本様",
    ])
      expect(judgeMailRule({ ...GOOD, atena: a }, mail).items.atena).not.toBe("missing");
  });

  it("宛名: 違う 人・「さん」・名前なしは ✕", () => {
    for (const a of [
      "ミドリ印刷 山元様",
      "Aoba株式会社 山元様",
      "山元様",
      "Aoba株式会社 様",
      "Aoba株式会社 田中様",
      "Aoba株式会社 山本さん",
      "ミドリ印刷 山本様",
    ])
      expect(judgeMailRule({ ...GOOD, atena: a }, mail).items.atena).toBe("missing");
  });

  it("宛名の 山元は、山本社長の 名前を 直す ことを 出す", () => {
    const r = judgeMailRule({ ...GOOD, atena: "ミドリ印刷 山元様" }, mail);
    expect(r.passed).toBe(false);
    expect(r.notes?.atena).toContain("山元");
    expect(mailFixOne(r)).toEqual({ kind: "field", id: "atena" });
    // 名前が 無い ときは 山本社長の 名前を 書く ことを 出す
    expect(judgeMailRule({ ...GOOD, atena: "Aoba株式会社 様" }, mail).notes?.atena).toContain(
      "山本",
    );
  });

  it("全部の メールの 宛名が 同じ 決まり（日程・見積もり）", () => {
    for (const id of ["aoba-nittei", "aoba-mitsumori"]) {
      const m = MAILS.find((x) => x.id === id)!;
      const atena = m.fields.find((f) => f.id === "atena")!;
      expect(judgeMailField("Aoba株式会社 山本様", atena)).toBe("ok");
      expect(judgeMailField("ミドリ印刷 山元様", atena)).toBe("missing");
      expect(judgeMailField("Aoba株式会社 山本さん", atena)).toBe("missing");
    }
  });

  it("「どうも ありがとう ございました」は くだけた 言葉に しない", () => {
    for (const o of [
      "今日は どうも ありがとう ございました。",
      "本日は どうもありがとうございました。",
      "どうも ありがとう ございます。",
      "本日は お時間を いただき、どうも ありがとう ございました。",
    ]) {
      const r = judgeMailRule({ ...GOOD, orei: o }, mail);
      expect(r.casual).toBeNull();
      expect(r.passed).toBe(true);
    }
    // 単なる「どうも」は 今まで どおり くだけた 言葉
    const r = judgeMailRule({ ...GOOD, orei: "どうも。ありがとう ございました。" }, mail);
    expect(r.casual).toBe("どうも");
    expect(r.passed).toBe(false);
  });

  it("次の 予定: する ことが 無い・しない は ✕", () => {
    const y = field("yotei");
    for (const t of [
      "聞いた ことを 整理して、来週 ページの 案を 送ります。",
      "来週、ページの 案を お送りします。",
      "明日から ページの 形を 考えます。",
      "聞いた ことを まとめて、ご連絡します。",
      "ページの デザインを 作ります。",
      "内容を 確認して、メールを 送ります。",
      "会議の ことを 整理します。",
      "来週までに ページの 案を 作って 送ります。",
      "チームで 相談して、案を おくります。",
      "お話しした ことを まとめて、ご連絡いたします。",
    ])
      expect(judgeMailField(t, y)).not.toBe("missing");
    for (const t of [
      "何もしません。",
      "なにもしません。",
      "連絡しません。",
      "来週です。",
      "はい。",
    ])
      expect(judgeMailField(t, y)).toBe("missing");
    expect(judgeMailRule({ ...GOOD, yotei: "何も しません。" }, mail).passed).toBe(false);
  });

  it("件名の 型は「〜の お礼」", () => {
    const s = field("subject");
    expect(s.frame).toBe("〜の お礼");
    expect(judgeMailField("本日の ミーティングの お礼", s)).toBe("ok");
    expect(judgeMailField("ミーティングの お礼", s)).toBe("ok");
  });
});

describe("3回 続けて 合格できない ときの 見本", () => {
  it("見本は 全部 合格する（見本どおりに 書けば 先へ 進める）", () => {
    for (const id of ["yamamoto-thanks", "aoba-mitsumori"]) {
      const m = MAILS.find((x) => x.id === id)!;
      expect(m.model, id).toBeDefined();
      const texts = { ...EMPTY_MAIL } as MailTexts;
      for (const f of m.fields) {
        const v = (m.model?.[f.id] ?? "").replace(/%name%/g, "ソク ピセット");
        expect(v, `${id}:${f.id}`).not.toBe("");
        texts[f.id] = v;
      }
      const r = judgeMailRule(texts, m);
      expect(r.passed, id).toBe(true);
      expect(
        Object.values(r.items).every((s) => s === "ok"),
        id,
      ).toBe(true);
    }
  });
});

describe("Aobaへの メール（はじめから 入って いる 欄）", () => {
  it.each([
    ["aoba-nittei", ["kouho1", "kouho2", "kouho3"]],
    ["aoba-mitsumori", ["atena"]],
  ])("%s: 学生が 書くのは、その 日に 考える 欄だけ。ほかは そのままで ○", (id, own) => {
    const m = MAILS.find((x) => x.id === id)!;
    expect(m.fields.filter((f) => !f.given).map((f) => f.id)).toEqual(own);
    const first = initialMailTexts(m, () => "", "ソク");
    const { items } = judgeMailRule(first, m);
    for (const f of m.fields.filter((x) => x.given)) expect(items[f.id], f.id).toBe("ok");
    for (const x of own) expect(items[x as keyof typeof items], x).toBe("missing");
  });
});

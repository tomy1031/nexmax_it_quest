import { describe, expect, it } from "vitest";
import { judgeMail } from "@/lib/ai/decisions";
import { EMPTY_MAIL, judgeMailRule, mailFixOne, MAILS, type MailTexts } from "@/lib/mail";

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
    musubi: "よろしく お願いいたします。",
  };

  it("使う 欄は 件名・宛名・名乗り・おわび・直した こと・結び", () => {
    expect(owabi.fields.map((f) => f.id)).toEqual([
      "subject",
      "atena",
      "nanori",
      "owabi",
      "hokoku",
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

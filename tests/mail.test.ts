import { describe, expect, it } from "vitest";
import { judgeMailRule, mailFixOne, MAILS, type MailTexts } from "@/lib/mail";

/** お客さまへの メール（docs/design/09_チケットと朝礼.md §6）の 決まりの 判定。 */
const mail = MAILS.find((m) => m.id === "yamamoto-thanks")!;

const GOOD: MailTexts = {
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
        subject: "",
        atena: "",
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

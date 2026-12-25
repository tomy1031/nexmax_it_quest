import { describe, expect, it } from "vitest";
import stageJson from "../content/stages/mail.json";
import { annotateRuby } from "@/lib/text/furigana";
import { FURIGANA } from "@/lib/furigana-index";
import { EMPTY_MAIL, judgeMailRule, mailFixOne, MAILS, type MailTexts } from "@/lib/mail";
import {
  busyAt,
  dayDate,
  formatCell,
  freeCells,
  judgeReply,
  judgeSlot,
  mondayAfter,
  NITTEI_TASKS,
  parseSlot,
  nitteiOutcome,
  pickedCell,
} from "@/lib/nittei";

/** 会議の 日を 決める（docs/design/09_チケットと朝礼.md §13）。年は 決めて 計算する（曜日は 年で かわる）。 */
const task = NITTEI_TASKS.find((x) => x.id === "aoba-meeting")!;
const mail = MAILS.find((m) => m.id === "aoba-nittei")!;
const Y = 2027; // 7月2日は 金曜日 → 来週は 7月5日（月）〜 23日（金）

const GOOD: MailTexts = {
  ...EMPTY_MAIL,
  subject: "予約の 画面の 打ち合わせの 日程の ご相談",
  atena: "Aoba株式会社 山本様",
  kouho1: "7月6日（火）10:00〜11:00",
  kouho2: "7月8日（木）10:00〜11:00",
  kouho3: "7月9日（金）13:00〜14:00",
  musubi: "よろしく お願いいたします。",
};

describe("予定の 表（来週の 月〜金）", () => {
  it("weekAfter の 次の 月曜日から 数える（年で 曜日が かわっても 正しい）", () => {
    const d27 = mondayAfter("04-16", 2027);
    expect([d27.getMonth() + 1, d27.getDate(), d27.getDay()]).toEqual([4, 19, 1]);
    const d26 = mondayAfter("04-16", 2026); // 2026年の 7月2日は 木曜日
    expect([d26.getMonth() + 1, d26.getDate(), d26.getDay()]).toEqual([4, 20, 1]);
    // 月曜日の 次の 月曜日は 1週間 あと
    const d = mondayAfter("04-19", 2027);
    expect(d.getDate()).toBe(26);
    expect(dayDate("04-16", 5, 2027).getDay()).toBe(5);
  });

  it("2人とも 空いて いる こまは 4つ（候補日 3つが 書ける）", () => {
    expect(freeCells(task).map((c) => `${c.day}-${c.slot}`)).toEqual([
      "2-am",
      "2-pm2",
      "4-am",
      "5-pm1",
    ]);
    expect(busyAt(task, { day: 1, slot: "pm1" })[0]!.what).toBe("お休み");
  });

  it("日本の 書き方（7月6日（火）10:00〜11:00）で 出し、曜日に ふりがなが 付く", () => {
    const s = formatCell(task, task.weekAfter, { day: 2, slot: "am" }, Y);
    expect(s).toBe("7月6日（火）10:00〜11:00");
    const segs = annotateRuby(s, FURIGANA);
    expect(segs.find((x) => x.text === "火")?.reading).toBe("か");
    expect(annotateRuby("（金）", FURIGANA).find((x) => x.text === "金")?.reading).toBe("きん");
    // ( ) の 中で ない「金」は 今までどおり
    expect(annotateRuby("お金", FURIGANA).some((x) => x.reading === "きん")).toBe(false);
  });
});

describe("書いた 日時を 読む", () => {
  it("全角・「4/20」・半角の かっこ・「〜」の ちがいを 読める", () => {
    expect(parseSlot("４月２０日（火）１０：００～１１：００")).toMatchObject({
      month: 4,
      date: 20,
      week: "火",
      start: "10:00",
      end: "11:00",
      jiForm: false,
    });
    expect(parseSlot("4/20(火) 10:00-11:00")).toMatchObject({ month: 4, date: 20, week: "火" });
    expect(parseSlot("7月6日（火曜日）10時〜11時")).toMatchObject({
      week: "火",
      start: "10:00",
      end: "11:00",
      jiForm: true,
    });
    expect(parseSlot("7月6日 10:00")).toMatchObject({ week: null, start: "10:00", end: null });
  });
});

describe("候補日の 欄の 判定（決まりだけ）", () => {
  const j = (text: string, before = [] as { day: number; slot: string }[]) =>
    judgeSlot(text, task, Y, before);
  it("2人とも 空いて いて 形が 正しいと ○", () => {
    expect(j("7月6日（火）10:00〜11:00").status).toBe("ok");
    expect(j("7月9日（金）13:00〜14:00").cell).toEqual({ day: 5, slot: "pm1" });
  });
  it("まちがいは 上から 1つ（日付 → 週 → 曜日 → 時間 → 予定 → 重なり）", () => {
    expect(j("火曜日の 10時").problem).toBe("date");
    expect(j("7月13日（火）10:00〜11:00").problem).toBe("week");
    expect(j("7月6日 10:00〜11:00").problem).toBe("weekday");
    expect(j("7月6日（水）10:00〜11:00").problem).toBe("weekdayWrong");
    expect(j("7月6日（火）").problem).toBe("time");
    expect(j("7月6日（火）10:00").problem).toBe("timeEnd");
    expect(j("7月6日（火）10:00〜12:00").problem).toBe("slot");
    // 月曜日の 13時: ヘンディさんは 空き、山本社長は お休み
    const busy = j("7月5日（月）13:00〜14:00");
    expect(busy.problem).toBe("busy");
    expect(busy.note).toContain("山本社長");
    expect(busy.note).toContain("お休み");
    // 水曜日の 13時: 山本社長は 空き、ヘンディさんは 研修
    expect(j("7月7日（水）13:00〜14:00").note).toContain("研修");
    expect(j("7月6日（火）10:00〜11:00", [{ day: 2, slot: "am" }]).problem).toBe("dup");
  });
  it("「10時〜11時」は △（合格は する）", () => {
    const r = j("7月6日（火）10時〜11時");
    expect(r.status).toBe("partial");
    expect(r.cell).toEqual({ day: 2, slot: "am" });
  });
});

describe("日程の メール（mails.json の aoba-nittei）", () => {
  it("形の そろった メールは 合格（候補日の こまも 返す）", () => {
    const r = judgeMailRule(GOOD, mail, Y);
    expect(r.passed).toBe(true);
    expect(r.cells?.map((c) => `${c.day}-${c.slot}`)).toEqual(["2-am", "4-am", "5-pm1"]);
    expect(mailFixOne(r)).toBeNull();
  });
  it("山田さんの ような メール（件名 なし・「いつが いいですか？」）は 不合格", () => {
    const r = judgeMailRule(
      { ...EMPTY_MAIL, atena: "山本さん", kouho1: "いつが いいですか？", musubi: "じゃ、また。" },
      mail,
      Y,
    );
    expect(r.passed).toBe(false);
    expect(r.items.subject).toBe("missing");
    expect(r.items.atena).toBe("missing");
    expect(r.items.kouho1).toBe("missing");
    expect(r.casual).not.toBeNull();
    const fix = mailFixOne(
      r,
      mail.fields.map((f) => f.id),
    );
    expect(fix).toEqual({ kind: "field", id: "subject" });
  });
  it("予定が ある 日時は ✕で、直す ことに だれの 何の 予定かが 出る", () => {
    const r = judgeMailRule({ ...GOOD, kouho2: "7月8日（木）15:00〜16:00" }, mail, Y);
    expect(r.passed).toBe(false);
    expect(r.items.kouho2).toBe("missing");
    expect(r.notes?.kouho2).toContain("ヘンディさん");
    expect(r.notes?.kouho2).toContain("会議");
    expect(r.items.kouho1).toBe("ok");
  });
  it("同じ 日時を 2回 書くと ✕", () => {
    const r = judgeMailRule({ ...GOOD, kouho3: "7月6日（火）10:00〜11:00" }, mail, Y);
    expect(r.items.kouho3).toBe("missing");
  });
  it("件名に 用件が 無いと ✕・「お願いします」は △（合格）", () => {
    expect(judgeMailRule({ ...GOOD, subject: "こんにちは" }, mail, Y).items.subject).toBe(
      "missing",
    );
    const r = judgeMailRule({ ...GOOD, musubi: "よろしく お願いします。" }, mail, Y);
    expect(r.items.musubi).toBe("partial");
    expect(r.passed).toBe(true);
  });
});

describe("山本社長の 返事と 1行の 返信", () => {
  const kouho = [
    { day: 2, slot: "am" },
    { day: 4, slot: "am" },
    { day: 5, slot: "pm1" },
  ];
  it("山本社長は 候補日の 2つ目を えらぶ（無い ときは 空いて いる 2つ目）", () => {
    // この 3つ（水・金を ふくむ）では、2つ目は 金曜日（content/nittei.json の changes の kinyo）
    expect(nitteiOutcome(task, kouho).change?.id).toBe("kinyo");
    expect(pickedCell(task, kouho)).toEqual({ day: 5, slot: "pm1" });
    expect(pickedCell(task, [])).toEqual({ day: 2, slot: "pm2" });
  });
  it("火曜日を 2つ 書くと、火曜日は 断られて のこりの 候補日に 決まる", () => {
    const o = nitteiOutcome(task, [
      { day: 2, slot: "am" },
      { day: 2, slot: "pm2" },
      { day: 5, slot: "pm1" },
    ]);
    expect(o.change?.id).toBe("not-tuesday");
    expect(o.cell).toEqual({ day: 5, slot: "pm1" });
  });
  it("3つとも だめな ときは、2人とも 空いて いる ほかの 日を 聞く", () => {
    const sent = [
      { day: 4, slot: "am" },
      { day: 2, slot: "pm2" },
      { day: 2, slot: "am" },
    ];
    const o = nitteiOutcome(task, sent);
    expect(o.change?.id).toBe("other-day");
    expect(o.cell).toEqual({ day: 5, slot: "pm1" });
    for (const c of sent) expect(busyAt(o.task, c)).toHaveLength(1);
  });
  it("どの 候補日の 組でも、決まる こまは 2人とも 空いて いる", () => {
    const free = freeCells(task);
    for (const a of free)
      for (const b of free)
        for (const c of free) {
          const o = nitteiOutcome(task, [a, b, c]);
          expect(busyAt(o.task, o.cell)).toEqual([]);
          expect(freeCells(task)).toContainEqual(o.cell);
        }
    // もとの 表は 変わらない
    expect(freeCells(task)).toEqual(free);
  });
  const cell = { day: 4, slot: "am" };
  const r = (text: string) => judgeReply(text, task, cell, Y);
  it("「承知いたしました。」＋ 日時の 復唱で 合格", () => {
    expect(r("承知いたしました。7月8日（木）10:00〜11:00に うかがいます。").status).toBe("ok");
    expect(r("承知いたしました。7月8日（木）10:00から、よろしく お願いいたします。").status).toBe(
      "ok",
    );
    expect(r("承知しました。7月8日 10:00〜11:00で お願いします。").status).toBe("partial");
  });
  it("くだけた 言葉・承知 なし・日付 なし・ちがう 日・曜日・時間・文の 終わりは 不合格", () => {
    expect(r("了解です。7月8日（木）10:00で。").problem).toBe("casual");
    expect(r("ありがとう ございます。7月8日（木）10:00〜11:00です。").problem).toBe("shochi");
    expect(r("承知いたしました。").problem).toBe("date");
    expect(r("承知いたしました。7月6日（火）10:00〜11:00です。").problem).toBe("date");
    expect(r("承知いたしました。7月8日（金）10:00〜11:00です。").problem).toBe("weekday");
    expect(r("承知いたしました。7月8日（木）です。").problem).toBe("time");
    expect(r("承知いたしました。7月8日（木）9:00〜11:00です。").problem).toBe("timeWrong");
    expect(r("承知いたしました。7月8日（木）10:00〜19:00です。").problem).toBe("endWrong");
    expect(r("承知いたしました。7月8日（木）10時〜11時です。").status).toBe("ok");
    expect(r("承知いたしました。7月8日（木）10:00〜11:00に 行く").problem).toBe("polite");
  });
});

describe("台本（content/stages/mail.json）", () => {
  it("予定を 見る → 見本 → 書く → 山田さん → 返事 の 順に 画面が 出る", () => {
    const panels = stageJson.sections.flatMap((s) =>
      s.beats.flatMap((b) =>
        b.t === "panel" && "id" in b ? [`${b.id}:${"mode" in b ? (b.mode ?? "") : ""}`] : [],
      ),
    );
    expect(panels).toEqual([
      "kokai:saiyo:miru",
      "kokai:saiyo:kokai",
      "listening-lines:mtg-uchiawase",
      "nittei:aoba-meeting:find",
      "nittei:aoba-meeting:sample",
      "mail:aoba-nittei",
      "nittei:aoba-meeting:yamada",
      "nittei:aoba-meeting:reply",
      "certificate:",
    ]);
  });
});

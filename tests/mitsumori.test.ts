import { describe, expect, it } from "vitest";
import stageJson from "../content/stages/mitsumori.json";
import { judgeMailRule, EMPTY_MAIL, MAILS, type MailTexts } from "../src/lib/mail";
import { judgeMarineWrite, marineWork } from "../src/lib/marine";
import reportsJson from "../content/reports.json";
import { judgeWrapOne } from "../src/lib/wrap-report";
import { judgeRenrakuRule, judgeSpokenRule, renrakuItem } from "../src/lib/renraku";

/** 受託：見積もり（docs/design/19_案件の構成.md §20）。日数・金額の 計算と、書く 所の 判定。 */

describe("試作で 気づいた こと", () => {
  const s = marineWork("shisaku")!.steps.find((x) => x.id === "kizuki")!;
  const rule = s.kind === "write" ? s.rule : null!;
  it.each([
    "承認は、どこで しますか。",
    "現場の リーダーの 承認は、どこで しますか。",
    "リーダーは どこで 実績を 見ますか。",
    "スタッフは、自分の シフトを どこで 見ますか。",
    "自分の シフトは、どこで 見る ことが できますか？",
    "深夜と 残業は、どこで 分けますか。",
    "深夜の お金は、分けて 計算しますか。",
    "給与の 表に、残業が ありますか。",
    "だれが 実績を 承認しますか。",
    "承認の 画面は ありますか。",
    "シフト表は 印刷できますか。",
  ])("○ %s", (x) => expect(judgeMarineWrite(rule, x).ok).toBe(true));
  it.each([
    "承認が ありません。",
    "どこで しますか。",
    "いいと 思います。",
    "シフト",
    "これは 何ですか。",
  ])("✕ %s", (x) => expect(judgeMarineWrite(rule, x).ok).toBe(false));
});

const mailOk = (id: string, texts: Partial<MailTexts>) => {
  const m = MAILS.find((x) => x.id === id)!;
  return judgeMailRule({ ...EMPTY_MAIL, ...m.model, ...texts }, m).passed;
};
describe("質問の メール（mg-shitsumon）", () => {
  it.each<Partial<MailTexts>>([
    {},
    { subject: "システムの 質問" },
    { subject: "ご確認の お願い" },
    { subject: "教えて ください" },
    { hokoku: "1. リーダーの 承認は、スマホで しますか。" },
    { hokoku: "だれが 承認しますか。" },
    { hokoku: "1. 現場の リーダーは、どこで 承認を しますか？" },
    { hokoku: "1. 承認の 方法を 教えて ください。" },
    { yotei: "2. スタッフは、スマホで シフトを 見ますか。" },
    { yotei: "2. 自分の シフトは、どこで 見る ことが できますか。" },
    { yotei: "スタッフも シフトを 見ますか。" },
    { atena: "森本様" },
  ])("○ %o", (x) => expect(mailOk("mg-shitsumon", x)).toBe(true));
  it.each<Partial<MailTexts>>([
    { atena: "森本さん" },
    { subject: "こんにちは" },
    { hokoku: "よろしく お願いします。" },
    { yotei: "給与は 計算しますか。" },
    { yotei: "じゃあ、シフトは どこで 見ますか。" },
  ])("✕ %o", (x) => expect(mailOk("mg-shitsumon", x)).toBe(false));
});

describe("ヘンディさんに 伝える・チームに 知らせる（hani-mg）", () => {
  const { tell, post } = renrakuItem("hani-mg");
  it("見本は 合格する", () => {
    expect(judgeSpokenRule(tell.model.join(""), tell.fields).passed).toBe(true);
    expect(judgeSpokenRule(post.model!.join(""), post.fields).passed).toBe(true);
  });
  const t = (nani: string) =>
    judgeRenrakuRule({ yobikake: "ヘンディさん、今 いいですか。", nani }, tell.fields).passed;
  it.each([
    "スタッフにも、全員の 時給が 見えます。",
    "試作の 画面で、時給が 見えます。",
    "ほかの 人の 時給が 見えました。",
    "だれでも 給料を 見る ことが できます。",
    "みんなの お金が 見えて います。",
    "給与の 表で、全員の 時給が 見られます。",
    "スタッフの 画面に、時給が 出て います。",
    "時給が スタッフに 見えます。",
    "全員の 時給が スタッフにも 見えて しまいます。",
    "スタッフも 時給を 見る ことが できます。",
  ])("伝える: ○ %s", (x) => expect(t(x)).toBe(true));
  it.each(["シフトが 見えます。", "時給は 1,200円です。", "見えます。"])("伝える: ✕ %s", (x) =>
    expect(t(x)).toBe(false),
  );
  const p = (nani: string, onegai = "画面の 一覧を 見て ください。") =>
    judgeRenrakuRule({ dare: "みなさん、", nani, onegai }, post.fields).passed;
  it.each([
    "画面が 9枚に なりました。",
    "範囲が 決まりました。",
    "する ことと、しない ことが 決まりました。",
    "社員の 給与は 計算しません。",
    "給与の システムと つなぎません。",
    "承認の 画面を 足しました。",
    "お客さまの 返事で、画面が 2枚 ふえました。",
    "リーダーは スマホで 承認する ことに なりました。",
    "今回、社員の 給与の 計算は しません。",
    "新しい 機能が 決まりました。",
  ])("知らせる: ○ %s", (x) => expect(p(x)).toBe(true));
  it.each(["おはよう ございます。", "画面です。", "がんばります。"])("知らせる: ✕ %s", (x) =>
    expect(p(x)).toBe(false),
  );
});

const wrapOk = (id: string, text: string) => {
  const { one } = reportsJson.reports.find((x) => x.id === id)!;
  return judgeWrapOne(text, one!.keywords, one!.need);
};
describe("範囲の 報告（1文）", () => {
  it.each([
    "お客さまに 聞いて、画面が 9枚に なりました。",
    "お客さまの 返事で、範囲が 決まりました。",
    "5つの 質問を しました。",
    "お客さまに 質問の メールを 送りました。",
    "社員の 給与は 計算しない ことに なりました。",
    "リーダーが スマホで 承認する ことに 決まりました。",
    "お客さまから 返事が 来ました。",
    "画面を 2枚 足しました。",
    "する ことと しない ことを 決めました。",
    "スタッフが シフトを 見る 機能を 足しました。",
  ])("○ %s", (x) => expect(wrapOk("mitsumori-hani", x)).toBe(true));
  it.each(["がんばりました。", "画面です。", "つかれました。"])("✕ %s", (x) =>
    expect(wrapOk("mitsumori-hani", x)).toBe(false),
  );
});

describe("台本", () => {
  it("章と 場面が つながって いる・セリフは 場面ごとに 少ない", () => {
    const nos = stageJson.chapters.map((c) => c.no);
    for (const s of stageJson.sections) {
      expect(nos).toContain(s.chapter);
      const says = s.beats.filter((b) => b.t === "say").length;
      expect(says, s.id).toBeLessThanOrEqual(7);
    }
  });
});

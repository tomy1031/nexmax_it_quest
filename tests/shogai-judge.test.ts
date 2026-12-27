import { describe, expect, it } from "vitest";
import { INCIDENTS, judgeIssue, type IssueTexts } from "@/lib/incident";
import { judgeMailRule, MAILS, EMPTY_MAIL, type MailTexts } from "@/lib/mail";
import { PULL_REQUESTS } from "@/lib/pullreqs";
import { judgeTicketComment, TICKET_BOARDS } from "@/lib/tickets";
import reportsJson from "@content/reports.json";
import type { WrapReportData } from "@/content/schema";

/**
 * 「本番で エラー」（shogai）の 書く 判定。学生が 書きそうな 正しい 短い 答えを 落とさず、
 * 意味が 反対の 文（直って いません・押せません・問題が あります）は 止める。
 */
const incident = INCIDENTS.find((x) => x.id === "aoba-reserve")!;
const GOOD: IssueTexts = {
  title: "スマホで、予約の ボタンが 押せない",
  where: "Aobaの 予約の ページ",
  action: "スマホの 幅で、「席を 予約する」を 押しました",
  actual: "何も 起きません",
  expected: "予約の 画面が 開く はずです",
  why: "お客さまが 予約 できないので、重要度が 高いです。",
};
const judge = (over: Partial<IssueTexts>) =>
  judgeIssue(incident.issue, { ...GOOD, ...over }, "high");

describe("イシューの 題（A139）", () => {
  it.each([
    "スマホで、予約の ボタンが 押せない",
    "スマホで、予約が できない",
    "スマホで 予約が できません",
    "スマホで 予約できない",
    "スマホで、予約の ボタンが 動かない",
    "スマホで 予約ボタンが 使えない",
    "スマホの 幅で、予約の ボタンが 押せません",
    "スマホで ボタンが 押せない",
    "スマホで 予約の ボタンが 反応しない",
    "スマホで 予約が 開きません",
  ])("正しい: %s", (title) => {
    expect(judge({ title }).items.title).toBe(true);
  });
  it.each([
    "予約の ボタンが 動かない",
    "スマホで、予約が できる",
    "スマホで エラー",
    "バグ",
    "予約の ページ",
  ])("まちがい（幅 か 何が できないかが ない）: %s", (title) => {
    // 「予約が できる」は できないの ことばが 無いので ✕。
    expect(judge({ title }).items.title).toBe(false);
  });
});

describe("重要度の 理由（A146・A147）", () => {
  it("理由の 質問は 重要度を 決めつけない", () => {
    expect(incident.issue.priority.why.ask).not.toContain("高い");
    expect(incident.issue.priority.why.frame).not.toContain("高い");
  });
  it.each([
    "お客さまが 予約 できないので、重要度が 高いです。",
    "ボタンが 押せないので、重要度が 高いです。",
    "予約が できないので、高いです。",
    "予約が とれなくて 困るので、高いです。",
    "スマホの お客さまは、予約が できません。",
    "予約の ボタンが 押せないから です。",
  ])("正しい: %s", (why) => {
    expect(judge({ why }).why).toBe(true);
  });
  it.each([
    "高いです。",
    "重要だから です。",
    "バグだから です。",
    "お客さまが 困るので、重要度が 高いです。",
  ])("まちがい: %s", (why) => {
    expect(judge({ why }).why).toBe(false);
  });
});

describe("確認の コメント（A140）", () => {
  const pull = PULL_REQUESTS.find((p) => p.id === "shogai-fix")!;
  const board = TICKET_BOARDS.find((b) => b.id === "shogai")!;
  const j = (c: NonNullable<typeof pull.comment> | typeof board.comment, text: string) =>
    judgeTicketComment(text, c.keywords, c.reject);

  it.each([
    "確認しました。問題 ありません。",
    "確認しました。大丈夫です。",
    "コードを 見ました。問題 ありません。",
    "読みました。いいです。",
    "確認しました。直って います。",
    "確認しました。問題ありません。OK です。",
  ])("レビュー 正しい: %s", (text) => {
    expect(j(pull.comment!, text)).toBe(true);
  });
  it.each([
    "確認しました。問題が あります。",
    "確認しました。問題 あります。",
    "確認しました。まだ 直って いません。",
    "確認しました。直って いません。",
    "確認しました。ダメです。",
  ])("レビュー まちがい（反対の 意味）: %s", (text) => {
    expect(j(pull.comment!, text)).toBe(false);
  });

  it.each([
    "本番で 確認しました。直って います。",
    "本番で 確認しました。スマホで 押せました。",
    "本番で 確認しました。ボタンが 押せる ように なりました。",
    "本番で 確認しました。大丈夫です。",
    "本番で 確認しました。問題 ありません。",
    "本番で 確認しました。前は 押せませんでしたが、今は 押せます。直りました。",
  ])("本番の 確認 正しい: %s", (text) => {
    expect(j(board.comment, text)).toBe(true);
  });
  it.each([
    "本番で 確認しました。まだ 押せません。",
    "本番で 確認しました。直って いません。",
    "本番で 確認しました。問題が あります。",
    "本番で 確認しました。まだ 直って いない。",
    "本番で 確認しました。",
  ])("本番の 確認 まちがい: %s", (text) => {
    expect(j(board.comment, text)).toBe(false);
  });
});

describe("おわびの メール（A141）", () => {
  const owabi = MAILS.find((m) => m.id === "shogai-owabi")!;
  const OK: MailTexts = {
    ...EMPTY_MAIL,
    subject: "予約の ボタンの エラーに ついて",
    atena: "Aoba株式会社 山本様",
    nanori: "ネクストメイクの ソクです。",
    owabi: "ご迷惑を おかけして、申し訳 ございません。",
    hokoku: "スマホで 予約の ボタンを 直しました。",
    musubi: "よろしく お願いいたします。",
  };
  const hokoku = (text: string) => judgeMailRule({ ...OK, hokoku: text }, owabi).items.hokoku;
  it.each([
    "スマホで 予約の ボタンを 直しました。",
    "スマホで ボタンを 押せる ように しました。",
    "スマホで 予約の ボタンが 押せる ように なりました。",
    "予約の ボタンの エラーを 修正しました。",
    "予約の ボタンを 直しました。",
  ])("直した こと 正しい: %s", (text) => {
    expect(hokoku(text)).not.toBe("missing");
  });
  it.each([
    "予約の ボタンは、まだ 直して いません。",
    "予約の ボタンは 直って いません。",
    "ボタンを 直しません。",
    "ボタンは まだ 押せません。",
  ])("直した こと まちがい: %s", (text) => {
    expect(hokoku(text)).toBe("missing");
  });
  it("件名が「こんにちは」だけでは ✕。何の メールかが 要る", () => {
    expect(judgeMailRule({ ...OK, subject: "こんにちは" }, owabi).items.subject).toBe("missing");
    expect(judgeMailRule({ ...OK, subject: "バグ" }, owabi).items.subject).toBe("missing");
    expect(judgeMailRule({ ...OK, subject: "おわびと ご報告" }, owabi).items.subject).toBe("ok");
    expect(judgeMailRule({ ...OK, subject: "予約の エラーの おわび" }, owabi).items.subject).toBe(
      "ok",
    );
  });
  it("欄の 名前に 意味が 付いて いる（A149）", () => {
    const labels = owabi.fields.map((f) => f.label);
    expect(labels).toContain("名乗り（自分の 名前）");
    expect(labels).toContain("結び（さいごの あいさつ）");
  });
});

describe("障害の 報告 1文（A143・A144）", () => {
  const report = (reportsJson as unknown as { reports: WrapReportData[] }).reports.find(
    (r) => r.id === "shogai-renraku",
  )!;
  const one = report.one!;
  const ok = (text: string) => {
    const s = text.replace(/\s+/g, "");
    return one.keywords.filter((g) => g.some((k) => s.includes(k))).length >= one.need;
  };
  it.each([
    "山本社長から、予約の ボタンが 押せないと 連絡が ありました。",
    "山本社長が、予約の ボタンが 押せないと 言いました。",
    "山本社長から、予約の ボタンが 押せないと 聞きました。",
    "山本社長から 予約の エラーの 電話が ありました。",
    "Aobaの 山本社長が 予約の ボタンが 押せないと 教えて くれました。",
  ])("正しい: %s", (text) => {
    expect(ok(text)).toBe(true);
  });
  it.each(["エラーが 出ました。", "山本社長から 連絡が ありました。", "予約の ボタンです。"])(
    "まちがい（だれから・何が・伝え方の どれかが ない）: %s",
    (text) => {
      expect(ok(text)).toBe(false);
    },
  );
  it("3文の 説明が 3つの 欄と 同じ 順", () => {
    expect(report.threeSub).toBe("何が 起きたか → だれから → 次に する こと の 順に 書きます。");
    expect(report.three.map((i) => i.label)).toEqual([
      "何が 起きたか",
      "だれからの 連絡か",
      "次に する こと",
    ]);
  });
});

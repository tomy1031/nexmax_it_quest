import { describe, expect, it } from "vitest";
import talksJson from "@content/talks.json";
import renrakuJson from "@content/renraku.json";
import ticketsJson from "@content/tickets.json";
import type { ShitsumonField, Talk } from "@/content/schema";
import { judgeRenrakuField } from "@/lib/renraku";
import { delayReportCheck, usedOsoi } from "@/lib/report-check";
import { judgePromise, kindsOf, inboxMails, SECURITY } from "@/lib/security";
import { judgeShitsumonField } from "@/lib/shitsumon";
import { conflictsWithTask } from "@/lib/talk-feedback";
import { judgeTicketComment } from "@/lib/tickets";
import { repeatOk } from "@/lib/voice-check";

/**
 * 点検の改善案（security・security2・irai・ame）の判定。
 * 場面ごとに「学生が書きそうな正しい答え」と「まちがい」を並べ、全部ねらいどおりか確かめる。
 * 正しい答えを落とさないことを先に見て、意味が反対の文は止める。
 */

const talks = (talksJson as unknown as { talks: Talk[] }).talks;
const talk = (id: string) => talks.find((t) => t.id === id)!;
const status = (text: string, f: ShitsumonField) => judgeShitsumonField(text, f).status;

describe("security: ヘンディさんへの報告（会話）", () => {
  const step = talk("sec-hokoku").steps![0]!;
  const ok = (s: string) =>
    repeatOk(s, step.check!, step.need ?? 1) && !conflictsWithTask("sec-hokoku", 0, s);
  it.each([
    "ヘンディさん、怪しい メールが 来ました。",
    "怪しい メールが 来ました。",
    "ヘンディさん、変な メールが 来ました。",
    "変な メールが 来ました。",
    "ヘンディさん、おかしい メールが 来ました。",
    "あやしい メールが きました。",
    "へんな メールが きました。",
    "怪しい メールが 来て います。",
    "変な メールが 届きました。",
    "怪しい メールを 見つけました。",
  ])("通る: %s", (s) => expect(ok(s)).toBe(true));
  it.each(["メールが 来ました。", "お知らせが 来ました。", "ヘンディさん、おはよう ございます。"])(
    "通らない: %s",
    (s) => expect(ok(s)).toBe(false),
  );
});

describe("security: チームへの連絡（何が来たか・した こと）", () => {
  const fields = Object.fromEntries(SECURITY.report.fields.map((f) => [f.id, f]));
  it.each([
    "怪しい メールが 来ました。",
    "変な メールが 来ました。",
    "おかしい メールが 来ました。",
    "おかしな メールが 来ました。",
    "あやしい メールが 来て います。",
    "怪しい メールを 見つけました。",
    "変な メールが 届きました。",
    "へんな メールが きました。",
    "怪しい メールが ありました。",
    "不審な メールが 来ました。",
  ])("何が来たか 通る: %s", (s) => expect(status(s, fields.nani!)).not.toBe("missing"));
  it.each(["メールが 来ました。", "お知らせが 来ました。", "怪しい 電話が 来ました。"])(
    "何が来たか 通らない: %s",
    (s) => expect(status(s, fields.nani!)).toBe("missing"),
  );
  it("「変な」は通るが、「怪しい メール」と言うよう添える", () => {
    const r = judgeShitsumonField("変な メールが 来ました。", fields.nani!);
    expect(r.status).toBe("partial");
    expect(r.fix).toContain("怪しい メール");
  });
  it.each([
    "リンクは 押して いません。",
    "リンクは 押していません。",
    "リンクは クリックして いません。",
    "クリックは して いません。",
    "ログインは して いません。",
    "リンクは 開いて いません。",
    "リンクは 押して いないです。",
    "添付は 開いて いません。",
    "リンクは 押しませんでした。",
    "ログインして いません。",
  ])("した こと 通る: %s", (s) => expect(status(s, fields.shita!)).toBe("ok"));
  it.each([
    "リンクは 押しません。",
    "リンクを 押しました。",
    "リンクは 開きました。",
    "ログインしました。",
  ])("した こと 通らない: %s", (s) => expect(status(s, fields.shita!)).toBe("missing"));
  it("「押しません」は、もう終わったことだと教える", () => {
    expect(judgeShitsumonField("リンクは 押しません。", fields.shita!).fix).toContain(
      "もう 終わった",
    );
  });
});

describe("security: 今日の約束", () => {
  const field = SECURITY.promise.field;
  it.each([
    "席を 立つ ときは、画面を ロックします。",
    "席を 立つ ときは、ロックします。",
    "席を 立つ ときは、パソコンを ロックします。",
    "席を 立つ ときは、画面を 閉じます。",
    "席を 立つ ときは、ログアウトします。",
    "怪しい メールは、すぐ 報告します。",
    "パスワードは、使い回しません。",
    "お客さまの データを 持ち出しません。",
    "付せんに パスワードを 書きません。",
    "紙は 引き出しに しまって、かぎを かけます。",
    "落ちて いた USBは さしません。",
  ])("通る: %s", (s) => expect(judgePromise(s, field).status).not.toBe("missing"));
  it.each([
    "席を 立つ ときは、ロックしません。",
    "席を 立つ ときは、ロックしないです。",
    "席を 立つ ときは、メールです。",
    "怪しい メールは 報告しません。",
    "パスワードを 使い回します。",
    "お客さまの データを 持ち出します。",
    "がんばります。",
  ])("通らない: %s", (s) => expect(judgePromise(s, field).status).toBe("missing"));
});

describe("security2: 全員に来たメールと約束", () => {
  const pw = inboxMails("inbox:security2")[0]!;
  it("リンクも怪しい所に入る（見える字と行き先がちがう）", () => {
    expect(kindsOf(pw)).toEqual(["from", "urgent", "link"]);
    expect(pw.link!.text).not.toBe(pw.link!.href);
  });
  const field = SECURITY.security2!.promise.field;
  const head = "怪しい メールを 見つけたら、";
  it.each([
    "先輩に 伝えます。",
    "全員に 知らせます。",
    "差出人を 1字ずつ 見ます。",
    "リンクを 押しません。",
    "ヘンディさんに 言います。",
    "チャットで みなさんに 知らせます。",
    "すぐ 伝えます。",
    "開きません。",
    "アドレスを 確認します。",
    "押さないで 先輩に 伝えます。",
  ])("通る: %s", (s) => expect(judgePromise(head + s, field).status).not.toBe("missing"));
  it.each([
    "先輩に 言いません。",
    "全員に 知らせません。",
    "伝えません。",
    "リンクを 押します。",
    "返信します。",
    "がんばります。",
  ])("通らない: %s", (s) => expect(judgePromise(head + s, field).status).toBe("missing"));
});

describe("security2: ヘンディさんに伝える・全員に知らせる", () => {
  const item = renrakuJson.items.find((i) => i.id === "ayashii-mail")!;
  const shita = item.tell.fields.find((f) => f.id === "shita") as ShitsumonField;
  const onegai = item.post.fields.find((f) => f.id === "onegai") as ShitsumonField;
  it.each([
    "リンクは 押して いません。",
    "クリックは して いません。",
    "ログインは して いません。",
    "リンクは 開いて いません。",
    "リンクは クリックして いません。",
    "ダウンロードは して いません。",
    "リンクは 押して いないです。",
    "返信は して いません。",
    "リンクは 押しませんでした。",
    "入力は して いません。",
  ])("した こと 通る: %s", (s) => expect(judgeRenrakuField(s, shita).status).toBe("ok"));
  it.each(["リンクを 押しました。", "気を つけます。", "押しません。"])(
    "した こと 通らない: %s",
    (s) => expect(judgeRenrakuField(s, shita).status).toBe("missing"),
  );
  it.each([
    "リンクを 押さないで ください。",
    "ログインしないで ください。",
    "クリックしないで ください。",
    "開かないで ください。",
    "リンクを 開かないで ください。",
    "入力しないで ください。",
    "返信しないで ください。",
    "ダウンロードしないで ください。",
    "メールを 触らないで ください。",
    "押さないで ください。",
  ])("お願い 通る: %s", (s) => expect(judgeRenrakuField(s, onegai).status).toBe("ok"));
  it("「気を つけて」だけでは、何を しないでほしいか聞く", () => {
    const r = judgeRenrakuField("気を つけて ください。", onegai);
    expect(r.status).toBe("missing");
    expect(r.fix).toContain("何を しないで ほしいですか");
  });
});

describe("irai: イシューの確認", () => {
  const board = ticketsJson.boards.find((b) => b.comment?.frame?.startsWith("（どこ）に、ボタン"))!;
  const kw = board.comment!.keywords as string[][];
  it.each([
    "一覧の 右上に、ボタンを 足します。あしたの 3時までです。これで よろしいですか。",
    "右上に ボタンを 足します。あしたの 3時までです。これで いいですか。",
    "お知らせの 右上に ボタンを 付けます。明日の 3時までです。よろしいですか。",
    "一覧の 右上に ボタンを 足します。あした 3時までに 作ります。よろしいですか。",
    "右上に ボタンを 足します。明日 3時までです。いいですか？",
    "みぎうえに ボタンを 足します。あしたの 3時までです。よろしいですか。",
    "一覧の 右上に ボタンを 作ります。あしたの 3時に 終わります。これで よろしいでしょうか。",
    "右上に ボタンを 足します。あしたの 15時までです。これで よろしいですか。",
    "右上に 足します。明日の 3時までです。よろしいですか。",
    "一覧の 右上に ボタンを 付けます。あしたの 3時までです。大丈夫ですか。",
  ])("通る: %s", (s) => expect(judgeTicketComment(s, kw)).toBe(true));
  it.each([
    "右上に ボタンを 足します。あしたの 5時までです。これで よろしいですか。",
    "右上に ボタンを 足します。あしたまでです。これで よろしいですか。",
    "右上に ボタンを 足します。来週の 月曜日までです。これで よろしいですか。",
    "左の メニューに ボタンを 足します。あしたの 3時までです。よろしいですか。",
    "右上に ボタンを 足します。あしたの 3時までです。",
  ])("通らない（時間・場所・確認の たりない文）: %s", (s) =>
    expect(judgeTicketComment(s, kw)).toBe(false),
  );
});

describe("irai: ヘンディさんへの質問（会話）", () => {
  const ok = (id: string, s: string) => {
    const step = talk(id).steps![0]!;
    return repeatOk(s, step.check!, step.need ?? 1) && !conflictsWithTask(id, 0, s);
  };
  it.each([
    "いつまでですか。",
    "いつまでに お願いしますか。",
    "締め切りは いつですか。",
    "期限は いつですか。",
    "何時までですか。",
    "何時までに 作りますか。",
    "何日までですか。",
    "何曜日までですか。",
    "いつまでに 終わりますか。",
    "納期は いつですか。",
  ])("いつまで 通る: %s", (s) => expect(ok("irai-itsu", s)).toBe(true));
  it.each(["今 何時ですか。", "どこに 置きますか。", "ボタンの 色は 何ですか。"])(
    "いつまで 通らない: %s",
    (s) => expect(ok("irai-itsu", s)).toBe(false),
  );
  it.each([
    "ボタンを 押すと、どう なりますか。",
    "押したら 何が 出ますか。",
    "ボタンを 押すと 何が 起きますか。",
    "ボタンは 何を しますか。",
    "押すと どう なりますか。",
    "クリックしたら どう なりますか。",
    "どう なれば OKですか。",
    "ボタンを 押したら どの 画面に なりますか。",
    "ボタンは どう 動きますか。",
    "ボタンを タップすると、何が 出ますか。",
  ])("どう なれば OK 通る: %s", (s) => expect(ok("irai-ok", s)).toBe(true));
  it.each(["ボタンは どこに 置きますか。", "いつまでですか。", "ボタンの 色は 何色ですか。"])(
    "どう なれば OK 通らない: %s",
    (s) => expect(ok("irai-ok", s)).toBe(false),
  );
});

describe("ame: おくれる連絡", () => {
  it.each([
    "電車が おそいです。15分です。",
    "電車が おそいです。15分 おそく 着きます。",
    "15分 おそく 着きます。",
    "電車が おくれて います。15分 ほど おくれます。",
    "すみません、9時15分に 着きます。",
    "すみません、9:15に 会社に 着きます。",
    "すみません。電車が おそいです。9時20分ごろに 着きます。",
    "電車が 遅いです。20分 ぐらい おくれます。",
    "おくれます。分かったら また 連絡します。",
    "電車が おそいです。分かったら また 連絡します。",
  ])("通る: %s", (s) => expect(delayReportCheck(s)).toBe("ok"));
  it.each([
    "おはよう ございます。",
    "15分です。",
    "電車は おそく ありません。15分です。",
    "9時に 着きます。",
    "すみません、8時50分に 着きます。",
    "おくれません。9時15分に 着きます。",
  ])("おくれる連絡に ならない: %s", (s) => expect(delayReportCheck(s)).toBe("late"));
  it.each(["電車が おそいです。", "すみません、おそく 着きます。"])("何分か たりない: %s", (s) =>
    expect(delayReportCheck(s)).toBe("minutes"),
  );
  it("「おそい」と書いた学生には「おくれます」と言うよう添える", () => {
    expect(usedOsoi("電車が おそいです。15分です。")).toBe(true);
    expect(usedOsoi("電車が おくれて います。15分です。")).toBe(false);
    expect(usedOsoi("すみません、9時15分に 着きます。")).toBe(false);
  });
});

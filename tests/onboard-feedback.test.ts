import { describe, expect, it } from "vitest";
import {
  arrivalReportCheck,
  delayReportCheck,
  reportOk,
  sickReportCheck,
} from "@/lib/report-check";
import { dressReasonOk } from "@/lib/dress-code";
import dress from "@content/dress-code.json";

describe("到着は事実。予定・否定・別の意味は区別する", () => {
  it.each([
    "着きました。",
    "阿波座に 着いた！",
    "天王寺駅に つきました。今日は ありがとう ございました。",
    "アワザニツキマシタ",
    "阿波座駅に到着いたしました。",
    "駅にとうちゃくしました。",
    "I arrived at Awaza.",
  ])("%s", (text) => expect(reportOk(text)).toBe(true));
  it.each([
    "まだ着いていません",
    "阿波座駅には着きませんでした。",
    "もうすぐ着きます。",
    "服を着ます",
    "ごはんについてです",
    "到着しておりません。",
    "I have not yet arrived.",
    "I will arrive at 8:40.",
  ])("%s", (text) => expect(reportOk(text)).toBe(false));
});
describe("雨の朝の報告は肯定と正の分数。到着の見込みは電車のおくれと同じとは限らない", () => {
  it.each([
    "電車が１５分おくれます。",
    "電車が遅延しています。会社には20分ほど遅れます。",
    "十五分ほどちこくします。",
    "15分遅くなります。",
    "The train is delayed by 15 minutes.",
  ])("%s", (text) => expect(delayReportCheck(text)).toBe("ok"));
  it.each([
    "15分でおくります",
    "電車が15分おくれません",
    "電車は15分遅れていません。",
    "電車が15分遅延していません。",
    "15分の遅れはありません",
    "電車が遅れても、会社には15分も遅れません。",
    "The train is not late. 15 min",
  ])("%s", (text) => expect(delayReportCheck(text)).toBe("late"));
  it.each(["電車が0分遅れます", "電車が遅れます。", "15ほど遅れます。"])("%s", (text) =>
    expect(delayReportCheck(text)).toBe("minutes"),
  );
});
describe("体調不良の報告はおわび、体調、休むことを別々に確認する", () => {
  it.each([
    "すみません、熱があるので、今日は休みます。",
    "すみません。かぜです。きょうはやすみます。",
    "申し訳ありません。体調不良のため、本日はお休みをいただきます。",
    "熱があります。今日は休ませてください。すみません。",
    "もうしわけありません。ねつがあり、しゅっきんできません。",
    "すいません。具合が悪いので、本日欠勤します。",
  ])("%s", (text) => expect(sickReportCheck(text)).toBe("ok"));
  it.each([
    ["熱があるので、今日は休みます。", "apology"],
    ["すみません。休みます。", "reason"],
    ["すみません、元気ですから休みません", "reason"],
    ["すみません、熱があるので休みません", "absence"],
    ["すみません、熱があるから休まないです。", "absence"],
    ["すみません、熱があります。", "absence"],
  ])("%s", (text, result) => expect(sickReportCheck(text!)).toBe(result));
});
describe("4月10日：客先への訪問と来客を区別する", () => {
  it.each([
    "お客さまの 会社へ 行く から、スーツです。",
    "おきゃくさまのかいしゃにいくからです。",
    "お客様を訪問するためです。",
    "客先に伺います。",
    "お客さんに会うから。",
    "I meet a Customer.",
  ])("%s", (text) => expect(dressReasonOk(text, dress.write.keys)).toBe(true));
  it.each([
    "お客さまが来るからです",
    "お客さまが会社に来ます。",
    "おきゃくさまがくるからです。",
    "お客さまの会社には行きません。",
    "お客さま",
    "お客さまはスーツを着ます。",
  ])("%s", (text) => expect(dressReasonOk(text, dress.write.keys)).toBe(false));
});

describe("朝と帰りの駅を区別する", () => {
  it("場所と到着の両方を確認する", () => {
    expect(arrivalReportCheck("阿波座駅に着きました。", false)).toBe("ok");
    expect(arrivalReportCheck("あわざに つきました。", false)).toBe("ok");
    expect(arrivalReportCheck("てんのうじに つきました。", true)).toBe("ok");
    expect(arrivalReportCheck("家の駅に着きました。", true)).toBe("ok");
    expect(arrivalReportCheck("天王寺に着きました。", false)).toBe("place");
    expect(arrivalReportCheck("阿波座に着きました。", true)).toBe("place");
    expect(arrivalReportCheck("阿波座駅です。", false)).toBe("arrival");
    expect(arrivalReportCheck("いま着きました。", false)).toBe("place");
  });
  it("二文と丁寧な言い方を受けつける", () => {
    expect(sickReportCheck("熱があります。今日は休みます。すみません。")).toBe("ok");
    expect(sickReportCheck("申し訳ありません。発熱のため、本日はお休みします。")).toBe("ok");
    expect(sickReportCheck("熱があります。")).toBe("absence");
  });
});

describe("学習者の言い換えと、似ているが意味の違う文", () => {
  it("出発駅を降りた駅と取り違えない", () => {
    expect(arrivalReportCheck("阿波座から天王寺に着きました。", false)).toBe("place");
    expect(arrivalReportCheck("阿波座駅から天王寺に着きました。", true)).toBe("ok");
    expect(arrivalReportCheck("天王寺から阿波座に着きました。", false)).toBe("ok");
  });
  it("質問ではなく、到着済みの報告を受け取る", () => {
    expect(arrivalReportCheck("阿波座に着きましたか？", false)).toBe("arrival");
    expect(arrivalReportCheck("阿波座に着いています", false)).toBe("ok");
    expect(arrivalReportCheck("阿波座に着きました。次はどこに行きますか？", false)).toBe("ok");
  });
  it("明日だけの欠勤は今日の欠勤ではない", () => {
    expect(sickReportCheck("すみません。熱が出たので明日休みます。")).toBe("absence");
    expect(sickReportCheck("すみません。熱があるので今日と明日は休みます。")).toBe("ok");
    expect(sickReportCheck("すみません。体調が悪いので、今日は会社に行けません。")).toBe("ok");
  });
});

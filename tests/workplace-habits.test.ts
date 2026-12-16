import { describe, expect, it } from "vitest";
import reports from "@content/reports.json";
import leave from "@content/stages/yukyu.json";
import { stageFile, type WrapReportData } from "@/content/schema";
import { delayReportCheck, sickReportCheck } from "@/lib/report-check";
import { judgeWrapRule } from "@/lib/wrap-report";
import { checkHandover, checkLeaveReason } from "@/lib/yukyu";

describe("急な休みと、前から決めていた休みを区別する", () => {
  it.each([
    "すみません。具合が悪いので今日は休みます。",
    "すみません。たいちょうがよくないので、きょうはやすみます。",
    "すみません。熱はないですが、のどが痛いので休みます。",
    "すみません、気分が悪いです。会社に行けません。",
    "すみません、体調が良くありません。今日は休ませてください。",
  ])("病名を書かずに短く伝えられる: %s", (text) => {
    expect(sickReportCheck(text)).toBe("ok");
  });

  it.each([
    "すみません。熱はありません。今日は休みます。",
    "すみません。熱が出ていません。今日は休みます。",
    "すみません。かぜをひいていません。休みます。",
    "すみません。ねつがないのできょうはやすみます。",
    "すみません。体調がいいので休みます。",
    "すみません。風邪ではありません。今日は休みます。",
    "すみません。具合は悪くありません。今日は休みます。",
    "すみません。熱はうそです。休みます。",
  ])("否定だけのときは場面を見直す: %s", (text) => {
    expect(sickReportCheck(text)).toBe("fact");
  });

  it.each(["私用", "私用のため", "家族が来ます", "しようのため"])(
    "予定の理由は短くてよい: %s",
    (text) => {
      expect(checkLeaveReason(text).ok).toBe(true);
    },
  );

  it.each([
    "発熱のため",
    "かぜです",
    "熱があります",
    "病気のため",
    "熱です",
    "ねつのため",
    "熱で休みます",
    "体調が悪いので",
  ])("今回の家族との予定と異なる: %s", (text) => {
    expect(checkLeaveReason(text)).toEqual({ ok: false, fix: "yukyu.e.reasonStory" });
  });

  it.each([
    "ヘンディさんにテストをお願いします。",
    "すみません。チケットを ヘンディさんに 引き継ぎます。",
    "へんでぃさんにてすとをおねがいします。",
    "テストはHendyさんに頼みました。",
    "ヘンディさんにテストをしてもらいます。",
  ])("引きつぐ仕事と相手の両方が分かる: %s", (text) => {
    expect(checkHandover(text).ok).toBe(true);
  });
  it.each([
    ["テストをお願いします。", "yukyu.e.handWho"],
    ["山田さんにテストをお願いします。", "yukyu.e.handWho"],
    ["ヘンディさんではなく、山田さんにテストを頼みます。", "yukyu.e.handWho"],
    ["ヘンディさんにお願いします。", "yukyu.e.handTask"],
    ["ヘンディさんにテストをお願いしません。", "yukyu.e.handWhat"],
    ["ヘンディさんにテストを引き継ぎません。", "yukyu.e.handWhat"],
  ])("1つだけ直す: %s", (text, fix) => {
    expect(checkHandover(text!)).toEqual({ ok: false, fix });
  });
  it("相談してから、引き継ぐ内容を考え、自分で申請書を書く", () => {
    const beats = stageFile.parse(leave).sections.flatMap((s) => s.beats);
    const talk = beats.findIndex(
      (b) => b.t === "panel" && b.id === "talk" && b.mode === "yukyu-sodan",
    );
    const question = beats.findIndex((b) => b.t === "choice" && b.prompt.includes("テスト"));
    const form = beats.findIndex((b) => b.t === "panel" && b.id === "form" && b.mode === "yukyu");
    expect(talk).toBeGreaterThanOrEqual(0);
    expect(question).toBeGreaterThan(talk);
    expect(form).toBeGreaterThan(question);
    const step = beats[question]!;
    if (step.t !== "choice") throw new Error("引きつぎの問題がありません");
    expect(step.options.filter((o) => o.correct).map((o) => o.text)).toEqual([
      expect.stringMatching(/テスト.*締め切り/),
    ]);
  });
});

describe("おくれそうなときは、時刻を作らず先に連絡する", () => {
  it.each([
    "電車がおくれています。着く時間が分かったら、また連絡します。",
    "遅刻しそうです。分かり次第、お知らせします。",
    "おくれます。わかったらまたれんらくします。",
    "電車が遅れています。8時50分にまた連絡します。",
    "遅れます。１０分後に連絡します。",
    "遅刻しそうです。9時に着きます。",
    "おくれます。9:15ごろに到着します。",
    "電車が遅れています。動いたらお伝えします。",
    "遅れます。１５分後に着きます。",
  ])("見込みか次の連絡がある: %s", (text) => {
    expect(delayReportCheck(text)).toBe("ok");
  });
  it.each([
    ["分かったら連絡します。", "late"],
    ["遅れません。次の駅で連絡します。", "late"],
    ["遅れます。まだ分かりません。", "minutes"],
    ["10分前の電車が遅れました。", "minutes"],
    ["10ぷんまえのでんしゃがおくれました。", "minutes"],
    ["電車が遅れています。分かったらまた連絡しません。", "minutes"],
    ["電車が遅れています。15分後に連絡しません。", "minutes"],
    ["遅れます。8時30分にまた連絡しません。", "minutes"],
    ["おくれます。連絡します。", "minutes"],
  ])("見込みも次に伝える時もなければ直す: %s", (text, expected) => {
    expect(delayReportCheck(text!)).toBe(expected);
  });
});

describe("夕方のカンバンと日報", () => {
  const data = reports.reports.find((r) => r.id === "nippo-yugata") as WrapReportData;
  const check = (result: string) =>
    judgeWrapRule(
      { result, reason: "明日は #43を テストします。", next: "特にありません。" },
      data,
    );
  it("一つ正しくても、まだの仕事を完了と書くと通らない", () => {
    expect(check("#41をテストしました。#43も完了です。").items.result).toBe("missing");
    expect(check("#42は完了です。予約のテストもしました。").passed).toBe(false);
    expect(check("#41をテストしました。#43は終わりです。").passed).toBe(false);
  });
  it("ほかの番号の一部を #41 や #43 と読まない", () => {
    expect(check("#141は完了です。").passed).toBe(false);
    expect(check("#41をテストしました。#143は完了です。").passed).toBe(true);
  });
  it("同じ文で結果を分けてもよい", () => {
    expect(check("#41のテストは完了しましたが、#43はまだです。").passed).toBe(true);
    expect(check("#41は完了です、#43も完了です。").passed).toBe(false);
  });
  it("明日の分がまだであると書いてもよい", () => {
    expect(check("#41をテストしました。#43は終わっていません。").passed).toBe(true);
    expect(check("#41をテストしました。#43はあしたです。").passed).toBe(true);
    expect(check("#41をテストしました。#43は完了ではありません。").passed).toBe(true);
  });
});

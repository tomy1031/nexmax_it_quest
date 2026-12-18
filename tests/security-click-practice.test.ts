import { describe, expect, it } from "vitest";
import { checkClickedMailPractice } from "@/lib/security-click-practice";

describe("別の架空練習：押したもの・時刻を事実のまま伝える", () => {
  it.each([
    ["怪しいメールのリンクを押しました。", "午後1時15分です。"],
    ["リンクをクリックしてしまいました。", "１３：１５"],
    ["りんくを おしてしまった", "ごごいちじじゅうごふんごろ"],
    ["誤ってメールのリンクを開いてしまいました。", "十三時十五分でした。"],
    ["リンクをタップしました。", "押したのは午後1時15分ごろです。"],
    ["リンクです。", "1時15分"],
    ["リンクを押しました。もう押さないです。", "13時15分"],
  ])("自然な報告：「%s」／「%s」", (what, when) => {
    expect(checkClickedMailPractice(what, when)).toEqual({ what: true, when: true });
  });
  it.each([
    "リンクを押していません。",
    "添付ファイルを開きました。",
    "メールを開きました。",
    "押しました。",
    "リンクを押しましたか？",
    "リンクを押しました。でも押していません。",
    "開いていません。リンクです。",
  ])("押したものを確認：「%s」", (what) => {
    expect(checkClickedMailPractice(what, "午後1時15分")).toEqual({ what: false, when: true });
  });
  it.each([
    "13時150分",
    "13:1.5",
    "午後13:15",
    "午前1時15分",
    "午後1時50分",
    "19:15",
    "午後1時15分ではありません",
    "1時15分ですか？",
    "分かりません",
  ])("架空記録の時刻を確認：「%s」", (when) => {
    expect(checkClickedMailPractice("リンク", when)).toEqual({ what: true, when: false });
  });
});

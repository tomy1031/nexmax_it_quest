import { describe, expect, it } from "vitest";
import data from "@content/talks.json";
import dress from "@content/dress-code.json";
import type { Talk } from "@/content/schema";
import { dressReasonOk } from "@/lib/dress-code";
import { conflictsWithTask, lacksTalkDetail } from "@/lib/talk-feedback";
import { judgeTsutaeru, TICKET } from "@/lib/ticket";
import { looksJapanese, repeatOk } from "@/lib/voice-check";
import { judgeWorkplaceReply } from "@/lib/workplace-replies";

/**
 * 全ステージの 点検（2026-12-21）で 直した 判定。学生が 書きそうな 正しい 答えが 通り、
 * 中身の ない 答え・反対の 答えが 通らない ことを、画面（TalkPanel）と 同じ 順で 確かめる。
 */
const NAME = "ソピア";
function passes(id: string, step: number, said: string, alt?: number): boolean {
  const talk = (data.talks as Talk[]).find((x) => x.id === id)!;
  const base = talk.steps[step]!;
  const s = alt === undefined || base.kind !== "answer" ? base : { ...base, ...base.alts![alt]! };
  const exact = judgeWorkplaceReply(id, step, said, NAME);
  if (lacksTalkDetail(id, step, said, false, ("ask" in s && s.ask) || "")) return false;
  if (exact !== true && conflictsWithTask(id, step, said)) return false;
  return (
    exact ?? (s.check ? repeatOk(said, s.check, s.need ?? s.check.length) : looksJapanese(said))
  );
}

describe("入社の 日", () => {
  it.each([
    "私の 名前は ソピアです。入社式に 来ました。",
    "はじめまして、ソピアです。入社式に 来ました。",
    "ソピアです。今日から ネクストメイクで 働きます。",
    "おはようございます。カンボジアから 来た ソピアです。入社式です。",
    "ソフィアです。入社式に 来ました。",
    "本日 入社する ソピアと 申します。",
  ])("受付で 通る: %s", (said) => expect(passes("reception", 0, said)).toBe(true));
  it.each([
    "ソピアです。",
    "入社式に 来ました。",
    "ダラです。入社式に 来ました。",
    "ソピアの 友だちです。入社式に 来ました。",
    "ソピアです。入社式には 来ません。",
  ])("受付で 通らない: %s", (said) => expect(passes("reception", 0, said)).toBe(false));

  it("社長の 話は、質問する・おくれない・連絡する でも よい", () => {
    for (const s of ["わからない とき、質問します。", "おくれない ことです。", "すぐ 連絡します。"])
      expect(passes("shacho-check", 0, s), s).toBe(true);
    expect(passes("shacho-check", 0, "時間を 守らない ことです。")).toBe(false);
  });

  it("スーツの 理由は「お客さまの 会社だから」でも よい。来る 日と まちがえたら 通らない", () => {
    const keys = dress.write.keys;
    expect(dressReasonOk("お客さまの 会社だから、スーツです。", keys)).toBe(true);
    expect(dressReasonOk("お客さまが 会社に 来るから、スーツです。", keys)).toBe(false);
    expect(dressReasonOk("お客さまの 会社へ 行かないから、スーツです。", keys)).toBe(false);
  });

  it("ランチの 質問は、短い 答えでも 通る。「はい」だけでは 通らない", () => {
    expect(passes("lunch-eat", 1, "はい。")).toBe(true);
    expect(passes("lunch-eat", 2, "すしです。")).toBe(true);
    expect(passes("lunch-eat", 2, "はい。")).toBe(false);
    expect(passes("lunch-eat", 2, "本を 読みます。", 0)).toBe(true);
    expect(passes("lunch-eat", 2, "京都です。", 1)).toBe(true);
    expect(passes("lunch-eat", 2, "いいえ。", 2)).toBe(true);
    expect(passes("lunch-adv-eat", 1, "アモックです。")).toBe(true);
    expect(passes("lunch-adv-eat", 1, "はい。")).toBe(false);
  });

  it("コンビニの 支払いは、払う 物が 分かれば 通る", () => {
    for (const s of ["ICOCAで お願いします。", "イコカで。", "現金です。", "カードで 払います。"])
      expect(passes("konbini-register", 2, s), s).toBe(true);
    for (const s of ["はい。", "お願いします。", "現金は ありません。"])
      expect(passes("konbini-register", 2, s), s).toBe(false);
  });
});

describe("はじめての チケット", () => {
  it("朝礼は、何の 仕事かが 分かれば 通る。短すぎて 分からない 文は 通らない", () => {
    for (const s of [
      "今日は 注文の 画面の バグを 直します。",
      "注文の 画面の チケットを 始めます。",
      "合計の バグを 調べます。",
    ])
      expect(passes("ticket-chorei", 0, s), s).toBe(true);
    for (const s of ["今日は チケットを します。", "バグを 直します。", "仕事を がんばります。"])
      expect(passes("ticket-chorei", 0, s), s).toBe(false);
  });
  it("確かめる・別の バグ・お礼", () => {
    expect(passes("ticket-kakunin", 0, "合計を 直します。金曜日までですか。")).toBe(true);
    expect(passes("ticket-betsu", 0, "ボタンの 字が 変です。")).toBe(true);
    expect(passes("ticket-betsu", 0, "ボタンの まちがいを 見つけました。")).toBe(true);
    expect(passes("ticket-betsu", 0, "ボタンを 見つけました。")).toBe(false);
    expect(passes("ticket-betsu", 0, "ヘンディさん、ボタンが あります。")).toBe(false);
    expect(passes("ticket-rei", 0, "ありがとう ございます。直します。")).toBe(true);
    expect(passes("ticket-rei", 0, "ありがとう ございます。直しません。")).toBe(false);
  });
  it("数字を 反対に 書いた バグの 文は、反対だと 伝える", () => {
    const k = "消費税を 2回 計算して いると 思います。";
    const miss = TICKET.tsutaeru.mita.missReverse;
    expect(judgeTsutaeru("合計が 1,100円に なります。正しくは 1,210円です。", k).mita).toBe(miss);
    expect(judgeTsutaeru("1,210円が 正しいです。画面は 1,100円です。", k).mita).toBe(miss);
    expect(judgeTsutaeru("正しくは 1,100円ですが、1,210円に なります。", k).ok).toBe(true);
    expect(judgeTsutaeru("1,100円が 正しいです。画面は 1,210円です。", k).ok).toBe(true);
  });
});

describe("6ステージの 判定（正しい 短い 答えと、反対の 文）", () => {
  const all = (id: string, step: number, good: string[], bad: string[]) => {
    for (const s of good) expect(passes(id, step, s), `通る ${id}: ${s}`).toBe(true);
    for (const s of bad) expect(passes(id, step, s), `通らない ${id}: ${s}`).toBe(false);
  };

  it("社長の 話", () =>
    all(
      "shacho-check",
      0,
      [
        "時間を 守る ことです。",
        "時間です。",
        "話を 聞く ことです。",
        "よく 聞きます。",
        "情報を 外に 出さない ことです。",
        "会社の 情報を 守ります。",
        "分からない とき、質問します。",
        "おくれない ことです。",
        "おくれる ときは 連絡します。",
        "連絡する ことです。",
      ],
      [
        "時間を 守らない ことです。",
        "おくれる とき、連絡しません。",
        "連絡しない ことです。",
        "質問は しません。",
        "話を 聞きません。",
        "はい。",
        "分かりません。",
      ],
    ));

  it("ランチの 味", () =>
    all(
      "lunch-eat",
      1,
      [
        "はい、おいしいです。",
        "おいしいです。",
        "とても おいしい。",
        "おいしくないです。",
        "ちょっと からいです。",
        "あまり 好きじゃ ありません。",
        "はい。",
        "すっぱいです。",
        "熱いです。でも、おいしいです。",
        "うまい！",
      ],
      ["いただきます。", "ラーメンです。", "分かりません。", "水を ください。"],
    ));

  it("分からない 料理を 店員さんに 聞く", () =>
    all(
      "lunch-adv-nani",
      0,
      [
        "これは 何ですか。",
        "何ですか。",
        "これは なんですか？",
        "これ、何？",
        "すみません、これは 何ですか。",
        "どんな 料理ですか。",
        "これは どんな 味ですか。",
        "この 料理は 何ですか。",
        "この 料理を 教えて ください。",
        "かつ丼は 何ですか。",
      ],
      [
        "これを ください。",
        "これに します。",
        "はい。",
        "何でも いいです。",
        "おいしいですか。",
        "お願いします。",
      ],
    ));

  it("別の バグの 話", () =>
    all(
      "ticket-betsu",
      0,
      [
        "ボタンの まちがいを 見つけました。",
        "ボタンの 字が まちがって います。",
        "ボタンの 字が 違います。",
        "ボタンの 字が 変です。",
        "ボタンが おかしいです。",
        "ボタンに 誤字が あります。",
        "ボタンの ミスを 見つけました。",
        "ボタンの「る」が 1つ 多いです。",
        "別の バグが ありました。ボタンの 字です。",
        "ボタンが「注文するる」に なって います。",
      ],
      [
        "ボタンに まちがいは ありません。",
        "ボタンの バグは ないです。",
        "ボタンを 見つけました。",
        "まちがいを 見つけました。",
        "はい。",
        "何も ありません。",
      ],
    ));
});

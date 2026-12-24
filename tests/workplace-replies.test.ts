import { describe, expect, it } from "vitest";
import data from "@content/talks.json";
import { talksFile, type Talk } from "@/content/schema";
import { conflictsWithTask } from "@/lib/talk-feedback";
import { normalizeJa, repeatOk } from "@/lib/voice-check";
import { judgeWorkplaceReply, politePracticeModel } from "@/lib/workplace-replies";

const talks = data.talks as Talk[];
const name = "ソク ピセット";
const getTalk = (id: string) => talks.find((t) => t.id === id)!;

describe("場面ごとの内容の判定", () => {
  const count = [
    ["2人です", true],
    ["２名です。", true],
    ["二名で お願いします", true],
    ["2名", true],
    ["二人だ", true],
    ["ふたりです", true],
    ["にめい", true],
    ["ヘンディさんと 私の ２名です", true],
    ["大人2人で お願いします", true],
    ["全部で 二人です", true],
    ["2名です。お願いします。", true],
    ["12人です", false],
    ["１２名 です", false],
    ["20名です", false],
    ["2人じゃないです", false],
    ["二名では ありません", false],
    ["二人分です", false],
    ["2皿です", false],
    ["2人追加です", false],
    ["前の予約は2名です。今日は3人です。", false],
    ["2人ですが、もう1人 来ます。", false],
    ["3人です", false],
    ["いいえ、二名です", false],
  ] as const;
  it.each(count)("ランチ2問: %s → %s", (reply, ok) => {
    for (const id of ["lunch-enter", "lunch2-enter"]) {
      expect(judgeWorkplaceReply(id, 0, reply)).toBe(ok);
      expect(judgeWorkplaceReply(id, 1, reply)).toBeUndefined();
    }
    expect(judgeWorkplaceReply("lunch-order", 0, reply)).toBeUndefined();
  });

  it.each([
    ["今日入社するソク ピセットです。", true],
    ["ソクピセットです。きょう、にゅうしゃします。", true],
    ["本日入社するソクピセットだ。", true],
    ["僕は ソクピセットです。入社式に 来ました。", true],
    ["ソク ピセットです。入社式に 来ました。", true],
    ["今日は入社式に来ました。ソク ピセットです。", true],
    ["今日の入社式に来ました。ソクピセットです。", true],
    ["わたくし、本日入社するソクピセットと申します。よろしくお願いいたします。", true],
    ["本日入社するソク ピセットともーします。", false],
    ["わかりません", false],
    ["本日 入社する と申します。よろしくお願いします。", false],
    ["本日 入社する レーです。", false],
    ["ソク ピセットです。", false],
    ["ソク ピセットです。面接に来ました。", false],
    ["本日は 入社式には 来ません。ソクピセットです。", false],
    ["ソク ピセットです。本日入社しません。", false],
    ["今日入社するソクピセットの友だちです。", false],
  ])("受付: %s → %s", (reply, ok) => {
    expect(judgeWorkplaceReply("reception", 0, reply, name)).toBe(ok);
  });

  it("受付の見本は本人名を再表示せず、元の用件を保つ", () => {
    const talk = getTalk("reception");
    expect(politePracticeModel(talk, 0, "今日入社するソクピセットです。", name)).toContain("〇〇");
    expect(politePracticeModel(talk, 0, "ソクピセットです。入社式に来ました。", name)).toContain(
      "入社式",
    );
    expect(politePracticeModel(talk, 0, "本日入社するソクピセットと申します。", name)).toBeNull();
    expect(politePracticeModel(talk, 0, "本日入社するリンです。", name)).toBeNull();
    expect(judgeWorkplaceReply("reception", 0, "本日入社するソクピセットです。")).toBe(false);
  });

  it.each([
    ["担当者に 確認します。", true],
    ["先輩に 聞く。", true],
    ["先輩には聞かず、担当者に確認します。", true],
    ["奥田さんに助けを求めます。", true],
    ["先輩には 聞かずに 勝手に 進めます。", false],
    ["担当者には 確認しません。", false],
    ["音楽を 聞きます。", false],
  ])("面接の仕事のしかた: %s → %s", (reply, ok) => {
    expect(judgeWorkplaceReply("mensetsu-renshu-komatta", 0, reply)).toBe(ok);
    expect(judgeWorkplaceReply("mensetsu-komatta", 0, reply)).toBe(ok);
  });

  it.each([
    ["開発で 使う 言語を 教えて ください。", true],
    ["チームの 人数を 教えて ください。", true],
    ["研修について おしえて もらえますか。", true],
    ["言語は何？", true],
    ["教えて ください。", false],
    ["質問は ありません。", false],
    ["何ですか？", false],
    ["昼ご飯を 教えて ください。", false],
  ])("面接の逆質問: %s → %s", (reply, ok) => {
    expect(judgeWorkplaceReply("mensetsu-renshu-shitsumon", 0, reply)).toBe(ok);
    expect(judgeWorkplaceReply("mensetsu-shitsumon", 0, reply)).toBe(ok);
  });

  it("初めての来院を聞く質問には『はい』も内容が成り立つ", () => {
    expect(judgeWorkplaceReply("byoin-uketsuke", 0, "はい、そうです。")).toBe(true);
    expect(judgeWorkplaceReply("byoin-uketsuke", 0, "初めてではありません。")).toBe(false);
    expect(judgeWorkplaceReply("byoin-uketsuke", 0, "いいえ、前に来ました。")).toBe(false);
    expect(judgeWorkplaceReply("yukyu-sodan", 0, "はい。")).toBeUndefined();
  });
});

describe("正答後の任意復唱", () => {
  it("設定は最終の採点対象だけ、書く形がある場合は実際に同じ質問だけ", () => {
    expect(talksFile.safeParse(data).success).toBe(true);
    const deadline = getTalk("irai-itsu");
    expect(
      talksFile.safeParse({
        talks: [{ ...deadline, politePractice: { ...deadline.politePractice, after: 1 } }],
      }).success,
    ).toBe(false);
    expect(talksFile.safeParse({ talks: [{ ...deadline, write: undefined }] }).success).toBe(false);
  });

  it("すべての登録例がその場面の内容を満たし、同じ表現は二つの見本に当たらない", () => {
    expect(talks.filter((talk) => talk.politePractice)).toHaveLength(9);
    for (const talk of talks) {
      const practice = talk.politePractice;
      if (!practice) continue;
      const step = talk.steps[practice.after]!;
      const normalized = new Map<string, string>();
      for (const entry of practice.examples) {
        for (const casual of entry.informal) {
          expect(conflictsWithTask(talk.id, practice.after, casual), `${talk.id}: ${casual}`).toBe(
            false,
          );
          expect(repeatOk(casual, step.check!, step.need ?? 1), `${talk.id}: ${casual}`).toBe(true);
          expect(normalized.get(normalizeJa(casual)) ?? entry.model).toBe(entry.model);
          normalized.set(normalizeJa(casual), entry.model);
          expect(politePracticeModel(talk, practice.after, casual, name)).toBe(entry.model);
          if (practice.alsoWriting) {
            expect(repeatOk(casual, talk.write!.check, talk.write!.need)).toBe(true);
            expect(politePracticeModel(talk, 0, casual, name, true)).toBe(entry.model);
          }
        }
        expect(politePracticeModel(talk, practice.after, entry.model, name)).toBeNull();
      }
    }
  });

  it("違う意図・既に丁寧な文・否定・聞き返しを復唱の対象にしない", () => {
    const samples = [
      ["morning", 0, "おはようございます。"],
      ["morning-thanks", 0, "昨日はありがとう。明日は行きません。"],
      ["toritsugi-shosho", 0, "少しお待ちください。"],
      ["irai-doko", 0, "トイレはどこにありますか。"],
      ["irai-doko", 0, "ボタンはどこですか。"],
      ["irai-itsu", 0, "いつから？"],
      ["irai-ok", 0, "どこを押しますか。"],
      ["jikan-kakunin", 0, "9時45分に会う。"],
      ["jikan-kakunin", 1, "連絡しない。"],
      ["jikan-kakunin", 1, "もう 一度 お願いします。"],
      ["lunch-enter", 0, "2人です。"],
      ["shacho-check", 0, "時間を守る。"],
    ] as const;
    for (const [id, step, reply] of samples) {
      expect(politePracticeModel(getTalk(id), step, reply, name)).toBeNull();
    }
  });
});

describe("実際に伝えた内容を場面ごとに確かめる", () => {
  it.each([
    ["朝9時45分です。", true],
    ["午前９時４５分です。", true],
    ["９：４５", true],
    ["九時四十五分です。", true],
    ["くじよんじゅうごふんです。", true],
    ["9時45分に集合します。面接は10時です。", true],
    ["面接は10時で、待ち合わせは9時45分です。", true],
    ["19時45分ではなく、朝9時45分です。", true],
    ["十九時四十五分です。", false],
    ["19:45です。", false],
    ["19時45分です。", false],
    ["午後九時四十五分です。", false],
    ["9時450分です。", false],
    ["9時45分か10時です。", false],
    ["9時45分ではありません。", false],
    ["集合は10時で、面接は9時45分です。", false],
    ["9時45分ですか？", false],
  ])("待ち合わせ: %s → %s", (reply, ok) => {
    expect(judgeWorkplaceReply("jikan-kakunin", 0, reply)).toBe(ok);
    expect(judgeWorkplaceReply("jikan-kakunin", 1, reply)).toBeUndefined();
  });

  it.each([
    ["37.8度です。", true],
    ["３７．８度でした。", true],
    ["熱は37度8分です。", true],
    ["三十七度八分です。", true],
    ["さんじゅうななどはちぶです。", true],
    ["37,8", true],
    ["のどです。", false],
    ["90度です。", false],
    ["137.8度です。", false],
    ["37.85度です。", false],
    ["37.8度ではありません。", false],
    ["まだ測っていません。", false],
  ])("前に読んだ体温計の数字: %s → %s", (reply, ok) => {
    expect(judgeWorkplaceReply("byoin-shinsatsu", 2, reply)).toBe(ok);
    // いつからの 質問（step 1）は 別の 見かた（tests/life-replies.test.ts）。ほかの 会話の 同じ 番号は 決まった 言葉の 組に まかせる
    expect(judgeWorkplaceReply("yubin-genkan", 2, reply)).toBeUndefined();
  });

  it.each([
    [0, "すみません。ヘンディは席を外しております。", true],
    [0, "すみません。へんでぃはいま、せきをはずしております。", true],
    [0, "申し訳ございませんが、ヘンディは席を外しております。", true],
    [0, "ヘンディは今、席にいません。", true],
    [0, "すみません。ヘンディは今いません。", true],
    [0, "申し訳ありません。ただいま不在です。", true],
    [0, "すみません。ヘンディは席を外しておりません。", false],
    [0, "申し訳ありません。ヘンディは席にいます。", false],
    [1, "折り返しお電話いたしましょうか。", true],
    [1, "折り返しお電話を差し上げましょうか。", true],
    [1, "こちらから後で電話してもいいですか。", true],
    [1, "折り返しは必要ですか。", true],
    [1, "折り返しは不要です。電話はいりません。", false],
    [1, "折り返しお電話をお願いします。", false],
    [1, "折り返しお電話いたします。", false],
  ])("電話の %s 手目: %s → %s", (step, reply, ok) => {
    expect(judgeWorkplaceReply("toritsugi-seki", step, reply)).toBe(ok);
  });

  // 書いて 伝える 形は 1回で 両方（不在と 折り返し）。片方だけは 従来の 採点に まかせる（undefined）
  it.each([
    ["ヘンディは いません。", undefined],
    ["折り返しお電話いたしましょうか。", undefined],
    [
      "申し訳ございません。ヘンディはただいま席を外しております。折り返しお電話いたしましょうか。",
      true,
    ],
    ["ヘンディは いません。あとで 折り返し 電話しましょうか？", true],
  ])("電話を 書いて 伝える: %s → %s", (reply, ok) => {
    expect(judgeWorkplaceReply("toritsugi-seki", 0, reply, "", true)).toBe(ok);
  });

  it.each([
    ["メモは作りません。", false],
    ["仕事は引き継ぎません。", false],
    ["仕事は田中さんに引き継ぎます。", true],
    ["作業を田中さんにお願いします。", true],
    ["メモを残します。", true],
    ["チケットに作業を書きます。", true],
    ["メモは作りませんが、チケットに作業を書きます。", true],
  ])("休む日の仕事: %s → %s", (reply, ok) => {
    expect(judgeWorkplaceReply("yukyu-sodan", 2, reply)).toBe(ok);
    expect(judgeWorkplaceReply("yukyu-sodan", 1, reply)).toBeUndefined();
  });
});

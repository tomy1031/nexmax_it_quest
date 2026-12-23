import { describe, expect, it } from "vitest";
import data from "@content/talks.json";
import type { Talk } from "@/content/schema";
import { conflictsWithTask } from "@/lib/talk-feedback";
import { looksJapanese, repeatOk } from "@/lib/voice-check";
import { judgeWorkplaceReply } from "@/lib/workplace-replies";
import { checkSince, checkBirth, checkDegree, SHINSATSU_FORM } from "@/lib/byoin-form";
import { sickReportCheck } from "@/lib/report-check";
import { anpiMiss } from "@/lib/anpi";
import { yosanMiss } from "@/lib/kyuryo";
import { checkHandover } from "@/lib/yukyu";

const talks = data.talks as Talk[];
const NAME = "ソク ピセット";
const get = (id: string) => talks.find((t) => t.id === id)!;

/** 声の 会話（TalkPanel）と 同じ 順番で 合否を 出す: 場面の 見かた → 反対の 意味の 止め → 言葉の 組。 */
function voice(id: string, index: number, said: string): boolean {
  const step = get(id).steps[index]!;
  if (step.kind !== "answer" && step.kind !== "repeat") throw new Error("answer のみ");
  const exact = judgeWorkplaceReply(id, index, said, NAME);
  if (exact !== true && conflictsWithTask(id, index, said)) return false;
  if (step.kind === "answer" && !step.check) return exact ?? looksJapanese(said);
  return exact ?? repeatOk(said, step.check!, ("need" in step ? step.need : undefined) ?? 1);
}

/** 書いて 伝える（TalkWrite）と 同じ 順番。 */
function written(id: string, said: string): boolean {
  const w = get(id).write!;
  return (
    !conflictsWithTask(id, 0, said) &&
    (judgeWorkplaceReply(id, 0, said, NAME, true) ?? repeatOk(said, w.check, w.need))
  );
}

describe("ごみ: 電池の 出し方を 聞く（A205）", () => {
  const good = [
    "電池は どこに 出しますか。",
    "電池の 捨て方を 教えて ください。",
    "電池は どのかごですか。",
    "電池の 出し方を 教えて ください。",
    "電池の すて方を おしえて ください。",
    "でんちは どこですか。",
    "電池は どちらに 捨てますか。",
    "この 電池は どう しますか。",
    "電池を どこに 出せば いいですか。",
    "電池の 出し方は どう ですか。",
  ];
  const bad = ["おはよう ございます。", "電池です。", "どこですか。", "ありがとう ございます。"];
  it.each(good)("声: %s", (s) => expect(voice("gomi-denchi", 0, s)).toBe(true));
  it.each(good)("書く: %s", (s) => expect(written("gomi-denchi", s)).toBe(true));
  it.each(bad)("まちがい: %s", (s) => {
    expect(voice("gomi-denchi", 0, s)).toBe(false);
    expect(written("gomi-denchi", s)).toBe(false);
  });
});

describe("奈良・神戸: 月曜日に 週末の 話を する", () => {
  it.each([
    ["nara-shumatsu", "奈良へ 行きました。"],
    ["nara-shumatsu", "奈良で 鹿に せんべいを あげました。"],
    ["nara-shumatsu", "大仏を 見ました。"],
    ["kobe-shumatsu", "神戸へ 行きました。"],
    ["kobe-shumatsu", "南京町で 肉まんを 食べました。"],
    ["kobe-shumatsu", "北野の 丘から 海を 見ました。"],
  ])("どこへ 行ったか 伝わる: %s %s", (id, s) => {
    expect(voice(id, 0, s)).toBe(true);
  });
  it.each([
    ["nara-shumatsu", "あしたです"],
    ["nara-shumatsu", "はい"],
    ["kobe-shumatsu", "あしたです"],
    ["kobe-shumatsu", "ありがとう ございます。"],
  ])("答えに ならない: %s %s", (id, s) => {
    expect(voice(id, 0, s)).toBe(false);
  });
});

describe("京都: 願いごと（A211）と 週末の 話（A209・A210）", () => {
  it.each([
    "日本語が 上手に なりますように。",
    "仕事が できますように。",
    "家族が 元気で ありますように",
    "いい エンジニアに なれますように",
    "日本で がんばれますように。",
  ])("願いごと: %s", (s) => {
    expect(voice("kyoto-negai", 0, s)).toBe(true);
    expect(written("kyoto-negai", s)).toBe(true);
  });
  it.each(["日本語が 上手に なりたいです。", "こんにちは", "ありがとう ございます。"])(
    "願いごとに ならない: %s",
    (s) => {
      expect(voice("kyoto-negai", 0, s)).toBe(false);
      expect(written("kyoto-negai", s)).toBe(false);
    },
  );

  const where = [
    "京都へ 行きました。",
    "京都で 写真を 撮りました。",
    "京都で お参りを しました。",
    "伏見稲荷大社へ 行きました。",
    "きょうとです。",
    "鳥居を 見ました。",
    "友だちと 奈良へ 行きました。",
    "家で 勉強しました。",
    "大阪で 買い物を しました。",
    "神社に 行って、写真を 撮りました。",
    "京都の 伏見稲荷大社へ 行きました。鳥居が きれいでした。",
  ];
  it.each(where)("どこへ 行きましたか: %s", (s) => {
    expect(voice("kyoto-shumatsu", 0, s)).toBe(true);
    expect(written("kyoto-shumatsu", s)).toBe(true);
  });
  it.each([
    "どこも 行きませんでした。",
    "京都へは 行きません。",
    "何も しませんでした。",
    "あしたです。",
    "はい。",
  ])("答えに ならない: %s", (s) => {
    expect(voice("kyoto-shumatsu", 0, s)).toBe(false);
    expect(written("kyoto-shumatsu", s)).toBe(false);
  });
  it("どうでしたか は、日本語で 答えて いれば よい（反対の 感想も 自分の 言葉）", () => {
    expect(get("kyoto-shumatsu").steps[1]!.kind).toBe("answer");
    for (const s of [
      "人が 多かったです。",
      "すばらしかったです。",
      "美しかったです。",
      "疲れました。",
      "あまり きれいじゃ なかったです。",
    ])
      expect(voice("kyoto-shumatsu", 1, s), s).toBe(true);
    expect(voice("kyoto-shumatsu", 1, "…")).toBe(false);
  });
});

describe("薬局・診察: どう しましたか（A216・A222）", () => {
  const good = [
    "熱が あります。のどが 痛いです。",
    "熱が 出ました。",
    "風邪を ひきました。",
    "のどが 痛いです。",
    "あたまが いたいです。",
    "せきが 出ています。",
    "かぜを ひいて います。",
    "熱が あります。",
    "体が だるいです。",
    "熱は ありません。のどが 痛いです。",
    "ねつが でました。",
  ];
  const bad = [
    "のどは 痛くないです。",
    "熱は ありません。",
    "こんにちは。",
    "はい。",
    "薬を ください。",
    "風邪では ありません。",
  ];
  it.each(good)("薬局: %s", (s) => expect(voice("kusuri-ask", 0, s)).toBe(true));
  it.each(good)("診察: %s", (s) => expect(voice("byoin-shinsatsu", 0, s)).toBe(true));
  it.each(bad)("まちがい: %s", (s) => {
    expect(voice("kusuri-ask", 0, s)).toBe(false);
    expect(voice("byoin-shinsatsu", 0, s)).toBe(false);
  });
});

describe("診察: いつから・何度（A220・A221）", () => {
  it.each([
    "おとといからです。",
    "おとといの 朝からです。",
    "13日から です。",
    "二日前からです",
    "2日前です。",
    "一昨日 から です。",
    "おとといの あさ です。",
    "4月13日の 朝です。",
    "ふつかまえ から です。",
    "13日の 朝から 熱が あります。",
  ])("いつから 正しい: %s", (s) => {
    expect(voice("byoin-shinsatsu", 1, s)).toBe(true);
    expect(checkSince(s).ok).toBe(true);
  });
  it.each(["昨日の 夜からです。", "今日からです。", "来週からです。", "14日の 夜から です。"])(
    "いつから まちがい: %s",
    (s) => {
      expect(voice("byoin-shinsatsu", 1, s)).toBe(false);
      expect(checkSince(s).ok).toBe(false);
    },
  );
  it.each([
    "37.8度です。",
    "はい、37.8度です。",
    "37.8度くらいです。",
    "三十七点八度です。",
    "37点8度です",
    "37度8分です。",
    "さんじゅうななてんはちど です。",
    "37.8",
    "今朝は 37.8度でした。",
    "熱は 37.8度 ありました。",
    "37.80度",
  ])("体温 正しい: %s", (s) => {
    expect(voice("byoin-shinsatsu", 2, s)).toBe(true);
    expect(checkDegree(s).ok).toBe(true);
  });
  it.each(["38度です。", "36.8度です。", "37.5度です。", "37度です。", "37.8度では ありません。"])(
    "体温 まちがい: %s",
    (s) => expect(voice("byoin-shinsatsu", 2, s)).toBe(false),
  );
  it("初めて 来た: キーが 無い 人にも 書く 形が ある（A225）", () => {
    expect(get("byoin-uketsuke").write).toBeTruthy();
    expect(written("byoin-uketsuke", "はい、初めてです。")).toBe(true);
    expect(written("byoin-uketsuke", "いいえ。")).toBe(false);
  });
  it("問診票の 生年月日: 日・月・年の 順は 順番を 伝える（A227）", () => {
    expect(checkBirth("12/05/2004")).toEqual({ ok: false, fix: "mform.e.birthOrder" });
    expect(checkBirth("12日5月2004年")).toEqual({ ok: false, fix: "mform.e.birthOrder" });
    expect(checkBirth("2004/05/12").ok).toBe(true);
    expect(checkBirth("5月12日")).toEqual({ ok: false, fix: "mform.e.birth" });
  });
  it("キーが 無い 人の 診察は 熱の 数字だけ（A226）", () => {
    expect(SHINSATSU_FORM.fields.map((f) => f.id)).toEqual(["nando"]);
  });
});

describe("休む 連絡: 休みたいです も 休む ことを 伝えた（A215・A223）", () => {
  it.each([
    "すみません。熱が あるので、今日は 休みたいです。",
    "すみません。熱が あるので、会社を 休みたいです。",
    "すみません。熱が あるので、今日は 休みです。",
    "すみません。熱が あるので、今日は 休んでも いいですか。",
    "すみません。熱が あります。今日は 休みます。",
    "申し訳ありません。体調が 悪いので、本日は 休みたいです。",
    "すみません。風邪を ひいたので 休ませて ください。",
    "すみません。頭が 痛いので、今日は 休んでも いいでしょうか。",
    "すみません。熱が あるので、今日は お休みを いただきたいです。",
    "すみません。熱が 出たので 今日は 休みたいです",
  ])("通る: %s", (s) => expect(sickReportCheck(s)).toBe("ok"));
  it.each([
    ["すみません。熱が あるので、今日は 休みたくないです。", "absence"],
    ["すみません。熱が あるので、今日は 休みでは ありません。", "absence"],
    ["すみません。熱が あるので、休みません。", "absence"],
    ["熱が あります。", "absence"],
  ] as const)("止める: %s", (s, r) => expect(sickReportCheck(s)).toBe(r));
});

describe("不在票: インターホンと 玄関（A229・A231）", () => {
  const good = [
    "はい、今 行きます。",
    "行きます。",
    "はい、お待ちください。",
    "待って ください。",
    "はい、どうぞ。",
    "今 ドアを 開けます。",
    "すぐ 出ます。",
    "ドアへ 向かいます。",
    "はい、ちょっと 待って ください。",
    "いま いきます。",
  ];
  const bad = [
    "行きません。",
    "いません。",
    "待ちません。",
    "開けません。",
    "おはよう ございます。",
  ];
  it.each(good)("声: %s", (s) => expect(voice("yubin-intercom", 0, s)).toBe(true));
  it.each(good)("書く: %s", (s) => expect(written("yubin-intercom", s)).toBe(true));
  it.each(bad)("まちがい: %s", (s) => {
    expect(voice("yubin-intercom", 0, s)).toBe(false);
    expect(written("yubin-intercom", s)).toBe(false);
  });
  const sign = [
    "サインで いいですか。",
    "サインを 書きます。",
    "サインでも いいですか。",
    "さいんで お願いします。",
    "サインを お願いします。",
    "サインで 大丈夫ですか。",
  ];
  it.each(sign)("サイン 声: %s", (s) => expect(voice("yubin-genkan", 1, s)).toBe(true));
  it.each(sign)("サイン 書く: %s", (s) => expect(written("yubin-genkan", s)).toBe(true));
  it.each(["サインは しません。", "サインは 書きません。", "はんこは ありません。"])(
    "サインに ならない: %s",
    (s) => {
      expect(voice("yubin-genkan", 1, s)).toBe(false);
      expect(written("yubin-genkan", s)).toBe(false);
    },
  );
});

describe("給料明細: 今月の 予算の 文（A234）", () => {
  it.each([
    "食べ物に 30000円 使います。",
    "服に 10000円 使います。",
    "本を 3000円 買います。",
    "母に 50000円 あげます。",
    "やちんに 45000円 使います。",
    "家賃に 45000円 使います。",
    "国の 家族に 50000円 送ります。",
    "交通費に 9000円 使います。",
    "電話に 3000円 使います。",
    "貯金に 20000円 します。",
  ])("通る: %s", (s) => expect(yosanMiss(s)).toBeNull());
  it.each([
    ["30000円 使います。", "what"],
    ["今月は 30000円 使います。", "what"],
    ["食べ物に たくさん 使います。", "money"],
    ["食べ物に 30000円。", "end"],
  ] as const)("足りない: %s", (s, miss) => expect(yosanMiss(s)).toBe(miss));
});

describe("有給: 相談の 会話（A241・A247）", () => {
  const good = [
    "ヘンディさんに お願いします。",
    "ヘンディさんに わたします。",
    "テストを ヘンディさんに お願いします。",
    "ヘンディさんに 頼みます。",
    "前の 日に、ヘンディさんに 引きつぎを します。",
    "仕事を ヘンディさんに 引きつぎます。",
    "テストの チケットを ヘンディさんに 渡します。",
    "メモを 書いて、ヘンディさんに 共有します。",
    "前の 日に 引きつぎを します。",
    "ヘンディさんに 引き継ぎます。",
  ];
  const bad = [
    "引きつぎは しません。",
    "ヘンディさんには お願いしません。",
    "仕事は わたしません。",
    "はい。",
  ];
  it.each(good)("通る: %s", (s) => expect(voice("yukyu-sodan", 2, s)).toBe(true));
  it.each(bad)("止める: %s", (s) => expect(voice("yukyu-sodan", 2, s)).toBe(false));
  it("曜日を 聞く 直し方の 文は、曜日を 思い出させる（A242）", () => {
    const retry = get("yukyu-sodan").steps[1]!;
    expect(retry.kind === "answer" && retry.retry).toBe(
      "カレンダーを 思い出しましょう。何曜日に 休みますか。",
    );
    expect(voice("yukyu-sodan", 1, "木曜日と 金曜日の、2日です。")).toBe(true);
    expect(voice("yukyu-sodan", 1, "木曜日と 金曜日の、3日です。")).toBe(false);
  });
  it.each([
    "テストの チケットは ヘンディさんが 見ます。",
    "テストの 仕事は ヘンディさんが します。",
    "ヘンディさんに テストを お願いします。",
    "ヘンディさんが テストを 見ます。",
    "テストの チケットは ヘンディさんに 引きつぎます。",
  ])("申請の 引きつぎ 欄: %s", (s) => expect(checkHandover(s).ok).toBe(true));
  it.each([
    "テストの チケットは ヘンディさんが 見ません。",
    "テストの チケットは 田中さんが 見ます。",
    "引きつぎは しません。",
  ])("申請の 引きつぎ 欄の まちがい: %s", (s) => expect(checkHandover(s).ok).toBe(false));
});

describe("地震: 安否の 返事（A248）", () => {
  it.each([
    "無事です いま 公園に います",
    "無事です。いま 公園に います。",
    "わたしは 無事で、公園に います。",
    "大丈夫です いま ひかり公園に います",
    "けがは ありません。公園に います",
    "元気です。いま 避難場所に います。",
    "無事です、いま 公園に います",
    "ぶじです いま こうえんに います",
    "大丈夫です。今 公園にいます",
    "無事です\nいま 公園に います",
  ])("通る: %s", (s) => expect(anpiMiss(s)).toBeNull());
  it.each([
    ["無事では ありません。いま 公園に います。", "unsafe"],
    ["無事です。でも けがを しました。公園に います。", "unsafe"],
    ["無事ですか。公園に います。", "safe"],
    ["無事かどうか 分かりません。公園に います。", "safe"],
    ["いま 公園に います。", "safe"],
    ["無事です。", "place"],
  ] as const)("止める: %s", (s, miss) => expect(anpiMiss(s)).toBe(miss));
});

describe("給料の 使い道の 話（B18。docs/design/08_ランチと飲み会.md §5-8）", () => {
  it.each([
    [0, "国の 家族に 送りたいです。"],
    [0, "くつ"],
    [0, "スニーカーを買います"],
    [0, "貯金します。"],
    [0, "まだ 決めて いません。"],
    [0, "友だちと ご飯を 食べに 行きます。"],
    [0, "使いません。貯金します。"],
    [1, "家族に お礼を したいからです。"],
    [1, "今の くつが 古いので。"],
    [1, "来月 母の 誕生日です。"],
    [1, "将来の ため"],
  ])("通る %i: %s", (step, s) => expect(voice("kyuryo-tsukaimichi", step, s)).toBe(true));
  it.each([
    [0, "はい。"],
    [0, "はい、そうです。"],
    [0, "分かりません。"],
    [0, "何も 使いません。"],
    [0, "お疲れさまです。"],
    [0, "給料ですか。"],
    [0, "I will buy shoes"],
    [1, "はい。"],
    [1, "ありがとうございます。"],
    [1, "分かりません"],
  ])("止める %i: %s", (step, s) => expect(voice("kyuryo-tsukaimichi", step, s)).toBe(false));
});

describe("100円ショップ: 店員さんに 聞く・友だちに 値段を 話す", () => {
  it.each([
    ["hyakkin-ask", "スポンジは どこに ありますか。"],
    ["hyakkin-ask", "すみません、スポンジを さがして います。"],
    ["hyakkin-ask", "すぽんじは どこですか。"],
    ["hyakkin-hanko", "わたしの 名前の はんこは ありますか。"],
    ["hyakkin-hanko", "ハンコが ほしいです。"],
    ["hyakkin-hanko", "カタカナの 印鑑は ありませんか。"],
    ["hyakkin-tomo", "日本の ほうが 安いです。"],
    ["hyakkin-tomo", "カンボジアより 日本の ほうが 安いです。"],
    ["hyakkin-tomo", "カンボジアは 高いです。日本は 安いです。"],
    ["hyakkin-tomo", "にほんが やすいです。"],
  ])("%s: よい 答え「%s」", (id, said) => {
    expect(voice(id, 0, said)).toBe(true);
    expect(written(id, said)).toBe(true);
  });
  it.each([
    ["hyakkin-ask", "スポンジです。"],
    ["hyakkin-ask", "どこに ありますか。"],
    ["hyakkin-hanko", "わたしの 名前は ありますか。"],
    ["hyakkin-tomo", "カンボジアの ほうが 安いです。"],
    ["hyakkin-tomo", "日本より カンボジアの ほうが 安いです。"],
    ["hyakkin-tomo", "日本は 安く ないです。"],
    ["hyakkin-tomo", "日本です。"],
    ["hyakkin-tomo", "安いです。"],
  ])("%s: 足りない・反対の 答え「%s」", (id, said) => {
    expect(voice(id, 0, said)).toBe(false);
    expect(written(id, said)).toBe(false);
  });
});

describe("印鑑を 作る: 店の 人に 話す・郵便で はんこを 使う", () => {
  it.each([
    ["hanko-tsukuru", "わたしの 名前の 印鑑を 作りたいです。"],
    ["hanko-tsukuru", "すみません、はんこを お願いします。"],
    ["hanko-tsukuru", "ハンコを つくって ください。"],
    ["yubin-genkan-inkan", "はんこを 押します。"],
    ["yubin-genkan-inkan", "はい、印鑑で お願いします。"],
  ])("%s: よい 答え「%s」", (id, said) => {
    expect(voice(id, 0, said)).toBe(true);
    expect(written(id, said)).toBe(true);
  });
  it.each([
    ["hanko-tsukuru", "はんこ。"],
    ["hanko-tsukuru", "作りたいです。"],
    ["yubin-genkan-inkan", "サインします。"],
    ["yubin-genkan-inkan", "はい。"],
  ])("%s: 足りない 答え「%s」", (id, said) => {
    expect(voice(id, 0, said)).toBe(false);
    expect(written(id, said)).toBe(false);
  });
});

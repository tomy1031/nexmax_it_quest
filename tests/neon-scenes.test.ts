import { afterEach, describe, expect, it } from "vitest";
import cardJson from "@content/stages/card.json";
import hajimeteJson from "@content/stages/hajimete.json";
import kishaJson from "@content/stages/kisha.json";
import shiyoshoJson from "@content/stages/shiyosho.json";
import shokudoJson from "@content/stages/shokudo.json";
import skillsheetJson from "@content/stages/skillsheet.json";
import { stageFile } from "@/content/schema";
import {
  actTokei,
  kaimonoFor,
  miseVars,
  rejiVars,
  startTokei,
  tokeiVars,
  type TokeiAct,
} from "@/lib/neon";
import { EMPTY_SHEET, useSkillSheet } from "@/lib/skillsheet";
import { playStage } from "./helpers/play-stage";

const skillsheet = stageFile.parse(skillsheetJson);
const hajimete = stageFile.parse(hajimeteJson);
const shiyosho = stageFile.parse(shiyoshoJson);
const shokudo = stageFile.parse(shokudoJson);
const card = stageFile.parse(cardJson);
const kisha = stageFile.parse(kishaJson);

/** SHOW=1 の とき、進めた 台本を 出す（読んで 確かめる ため）。 */
const show = (name: string, lines: string[]) => {
  if (process.env.SHOW) console.log(`\n── ${name}\n${lines.join("\n")}`);
  return lines;
};
/** 順番に 出て くる こと。 */
const inOrder = (lines: string[], want: string[]) => {
  let at = -1;
  for (const w of want) {
    const i = lines.findIndex((l, k) => k > at && l.includes(w));
    expect(i, `「${w}」が（前の 文の あとに）無い`).toBeGreaterThan(at);
    at = i;
  }
};

afterEach(() => useSkillSheet.setState({ sheet: EMPTY_SHEET }));

describe("SES: 面接で、自分の スキルシートから 聞かれる", () => {
  const go = (say: Record<string, string | string[]>) =>
    playStage(skillsheet, { section: "s06-mensetsu", say });

  it("できますと 書いた 言語: 何を 作ったか → どこが 難しかったか", async () => {
    useSkillSheet.setState({ sheet: { ...EMPTY_SHEET, skills: { gengo: { php: 3 } } } });
    const lines = show(
      "できます",
      await go({
        tsukutta: "ゲームを 作りました。",
        muzukashi: "エラーを 直すのが 難しかったです。",
      }),
    );
    inOrder(lines, [
      "<talk:mensetsu-honban>",
      "kimura: PHPが、できますね。",
      "kimura: 何を 作りましたか。",
      "me> ゲームを 作りました。",
      "kimura: ゲームですか。",
      "kimura: どこが 難しかったですか。",
      "kimura: エラーは、みんな 困ります。",
      "<talk:mensetsu-komatta>",
      "<talk:mensetsu-kaisha>",
      "nexmax: 次は、ネオンモールへ 行きます。",
    ]);
  });

  it("勉強して いますと 書いた: 正直に 書いた ことを ほめて、今 作って いる 物を 聞く", async () => {
    useSkillSheet.setState({ sheet: { ...EMPTY_SHEET, skills: { gengo: { python: 1 } } } });
    const lines = show("勉強", await go({ tsukuru: "まだ 作って いません。" }));
    inOrder(lines, [
      "kimura: Pythonは、勉強して いますね。",
      "kimura: 正直に 書いて くれて、いいですね。",
      "kimura: 今、何を 作って いますか。",
      "kimura: これからですね。",
    ]);
    expect(lines.join()).not.toContain("何を 作りましたか");
  });

  it("スキルシートが 無い 人（途中から 始めた）も 進める", async () => {
    const lines = await go({ tsukuru: ["〇〇を 作って います。", "あ", "asdf"] });
    inOrder(lines, ["kimura: ITは、勉強して いますね。", "kimura: 今、何を 作って いますか。"]);
    // 3回 伝わらなくても、見本で 先へ 進む
    expect(lines.filter((l) => l.includes("もう 一度 いいですか"))).toHaveLength(3);
    expect(lines.join()).toContain("me> (今、ゲームを 作って います。)");
    expect(lines.join()).not.toContain("正直に");
  });
});

describe("SES: はじめての 日", () => {
  const gate = (say: Record<string, string | string[]>) =>
    playStage(hajimete, { section: "s03-gate", say });

  it("ゲート: 受付も 教えると、お礼を 言って 受付へ 行く", async () => {
    const lines = show("受付も", await gate({ gate: "すみません。受付は、あちらです。" }));
    inOrder(lines, [
      "people: 一緒に 入っても いいですか。",
      "me> すみません。受付は、あちらです。",
      "people: ありがとう ございます。聞いて みます。",
      "[fx:stranger-leave]",
      "okuda: 困って いる 人でも、入れません。",
    ]);
    expect(lines.join()).not.toMatch(/[○✕] .*(?:入れ|通り)/);
  });

  it("ゲート: 断るだけだと「……そうですか。」。奥田さんの ひとことの あと、受付を 教える", async () => {
    const lines = show(
      "断るだけ",
      await gate({ gate: "だめです。", uketsuke: ["すみません。", "受付は、あちらです。"] }),
    );
    inOrder(lines, [
      "people: ……そうですか。",
      "okuda: どこへ 行けば いいか、教えましょう。",
      "okuda: カードが ない 人は、受付へ 行きます。",
      "people: ありがとう ございます。聞いて みます。",
    ]);
  });

  it("ゲート: 入れようと すると ゲートが 閉まり、もう 一度 話せる", async () => {
    const lines = show(
      "入れる",
      await gate({ gate: ["いいですよ。", "受付で 聞いて ください。"] }),
    );
    inOrder(lines, [
      "[fx:gate-two]",
      "okuda: あ、ゲートは 1人ずつです。",
      "people: すみません。どう すれば いいですか。",
      "people: ありがとう ございます。",
    ]);
  });

  it("窓: 写真の 中を 見て、自分で「送れません。」", async () => {
    const lines = show("窓", await playStage(hajimete, { section: "s04-mado" }));
    inOrder(lines, [
      "me: 家族に 写真を 送りたいです。",
      "okuda: スマホの 画面を、よく 見て ください。",
      "<neon:shashin>",
      "okuda: この 写真を、送れますか。",
      "me: 送れません。",
      "kimura: 景色は、目で 見て ください。",
    ]);
  });

  it("ルール: 話して いい ことと 秘密を 分ける", async () => {
    const lines = show("ルール", await playStage(hajimete, { section: "s05-rule" }));
    inOrder(lines, ["ここで 見た ことは 秘密です。", "<neon:wakeru>", "安心して 話せますね。"]);
  });
});

describe("SES: 仕様書の とおりに 作る（自分の 案 → 木村さんに 聞く）", () => {
  it("400円の 案・理由あり: ちがう 案でも 大丈夫と 分かる", async () => {
    const vars: Record<string, string> = {};
    const lines = show(
      "400円 理由あり",
      await playStage(shiyosho, {
        section: "s05-kimenai",
        say: { riyuu: "レシートと 同じだからです。" },
        vars,
        pick: { "どちらが いいと 思いますか。": 0 },
      }),
    );
    inOrder(lines, [
      "okuda: 火曜日の、半額の 買い物です。",
      "okuda: どうして、そう 思いますか。",
      "me> レシートと 同じだからです。",
      "okuda: いい 案です。",
      "okuda: でも、決める 人は 木村さんです。",
      "nexmax: 店で ポイントが ちがうと、お客さんが 困ります。",
    ]);
    const next = show(
      "質問 400円 理由あり",
      await playStage(shiyosho, {
        section: "s06-shitsumon",
        vars: { an: "400", anname: "もとの 値段", riyuu: "ari" },
      }),
    );
    inOrder(next, [
      "<shitsumon:neon-waribiki>",
      "kimura: その 理由も、よく 分かります。",
      "kimura: はらった 金額で 数えます。",
      "okuda: ちがう 案でも、大丈夫です。",
      "<shiryo:ver:1.4,pick,find:3-2,read:3-2,see:7>",
      "me: わたしの 名前が あります！",
    ]);
  });

  it("理由が 無い: 木村さんが 理由を 1回 聞く（続きから でも 進む）", async () => {
    const lines = show(
      "質問 理由なし",
      await playStage(shiyosho, {
        section: "s06-shitsumon",
        say: { riyuu: "お客さんが はらった お金だからです。" },
      }),
    );
    inOrder(lines, [
      "kimura: どうして、そう 思いましたか。",
      "me> お客さんが はらった お金だからです。",
      "kimura: その 理由も、よく 分かります。",
      "kimura: はらった 金額で 数えます。",
      "kimura: 仕様書も 直しました。",
    ]);
    expect(lines.join()).not.toContain("ちがう 案でも");
  });
});

describe("SES: 木村さんに 見せる", () => {
  const go = (picked: string[], say: Record<string, string | string[]>) =>
    playStage(shiyosho, {
      section: "s07-miseru",
      say,
      panels: {
        "neon:erabu": () => miseVars(picked),
        ...Object.fromEntries(
          (["a", "b", "c", "han"] as const).map((slot) => [
            `neon:toosu:${slot}`,
            () => rejiVars(kaimonoFor(slot, miseVars(picked))),
          ]),
        ),
      },
    });

  it("半額を 見せない: 割引の 時を 聞かれて、その場で 見せる", async () => {
    const lines = show(
      "600・180・1000",
      await go(["a", "d", "e"], {
        miseru: ["600円です。", "600円で、6ポイントです。"],
        hanashi: ["すみません。つきません。", "200円から、1ポイントです。"],
      }),
    );
    inOrder(lines, [
      "card: 1週間 あとです。",
      "okuda: 木村さんは、どれを 見たら 安心しますか。",
      "<neon:erabu>",
      "kimura: ポイントは、いくつですか。",
      "me> 600円で、6ポイントです。",
      "kimura: はい。いつもの 2倍ですね。",
      "me: 180円で、0ポイントです。",
      "kimura: 0ポイントの 時も、大事ですね。",
      "me: 1,000円で、10ポイントです。",
      "kimura: 大きい 買い物も、大丈夫ですね。",
      "kimura: 割引の 時は、どうですか。",
      "me: 200円で、2ポイントです。",
      "kimura: はい。はらった 金額ですね。",
      "kimura: お客さんに、どう 話しますか。",
      "kimura: 『どうしてですか』と 聞かれますよ。",
      "kimura: はい。分かりやすいです。",
      "kimura: これで お願いします。",
      "me: 明日ですか！",
    ]);
  });

  it("半額を はじめから 見せる: 割引の 時は もう 聞かれない", async () => {
    const lines = show(
      "半額・450・200",
      await go(["han", "b", "c"], { hanashi: "あと 20円で、1ポイントです。" }),
    );
    inOrder(lines, [
      "kimura: 割引の 時も、見たかったです。",
      "me: 450円で、4ポイントです。",
      "kimura: 残りの 50円は、数えませんね。",
      "kimura: 200円から、ポイントが つきますね。",
      "kimura: いいですね。もう 1つ 買いたいです。",
      "kimura: これで お願いします。",
    ]);
    expect(lines.join()).not.toContain("割引の 時は、どうですか");
  });
});

describe("SES: 社員食堂", () => {
  it("レジ: 森さんの ポイントを 見て、自分の 昼ごはんの ポイントを 考える", async () => {
    const lines = show(
      "レジ",
      await playStage(shokudo, {
        section: "s02-erabu",
        panels: {
          "food-menu:shokudo": () => ({ food: "カレー", foodid: "curry", foodprice: "400" }),
          "neon:point": () => ({ foodpt: "2" }),
        },
      }),
    );
    inOrder(lines, [
      "okuda: 前の 人は、森さんです。",
      "[fx:mori-pay]",
      "me: あ、わたしの 計算です！",
      "<neon:point>",
      "[fx:card-pay]",
      "waiter: はい。2ポイントです。",
    ]);
  });

  it("となりの 人: 話して しまったら、もう 1回 聞かれて、断れる", async () => {
    const lines = show(
      "話した → 断る",
      await playStage(shokudo, {
        section: "s03-zatsudan",
        say: {
          tonari: ["新しい クーポンの 機能を 作って います。", "すみません。まだ 話せません。"],
        },
      }),
    );
    inOrder(lines, [
      "people: 次は、どんな 機能が 出ますか。",
      "[fx:overhear]",
      "okuda: その 話は、まだ 秘密です。",
      "people: 次の 機能は、まだ 秘密ですか。",
      "people: あ、そうですね。すみません。",
      "okuda: 食べ物の 話を しましょう。",
      "<talk:shokudo-tabemono>",
    ]);
  });

  it("自分から 話を 変える: 奥田さんは 何も 言わない", async () => {
    const lines = show(
      "話を 変える",
      await playStage(shokudo, {
        section: "s03-zatsudan",
        say: { tonari: "からあげは、好きですか。" },
      }),
    );
    inOrder(lines, ["people: わたしは 天ぷらうどんです。", "<talk:shokudo-tabemono>"]);
    expect(lines.join()).not.toContain("食べ物の 話を しましょう");
  });
});

describe("SES: カードが ない！", () => {
  const go = (acts: TokeiAct[], section = "s02-dou", say = {}) => {
    const end = acts.reduce(actTokei, startTokei());
    return playStage(card, { section, say, panels: { "neon:tokei": () => tokeiVars(end) } });
  };

  it("すぐ 奥田さんに 言う: 1分で 止まる", async () => {
    const lines = show("言う", await go(["iu"]));
    inOrder(lines, [
      "me: 奥田さん！",
      "okuda: はい。どう しましたか。",
      "<tsutaeru:card>",
      "kimura: すぐ カードを 止めます。",
      "<neon:tomatta>",
      "okuda: この 間、だれでも 使えました。",
      "okuda: すぐ 言って くれて、助かりました。",
    ]);
  });

  it("受付へ 行く: 奥田さんに 電話が 行く", async () => {
    const lines = show("受付", await go(["sagasu", "uketsuke"]));
    inOrder(lines, [
      "reception: 奥田さんに 電話しますね。",
      "okuda: 受付から 電話が 来ました。",
      "okuda: 受付に 言ったのは、いいですね。",
    ]);
  });

  it("2か所 さがす: 1時5分に 奥田さんが 来る（不正解とは 言わない）", async () => {
    const lines = show("さがす", await go(["sagasu", "sagasu"]));
    inOrder(lines, [
      "okuda: もう 1時5分です。",
      "<neon:tomatta>",
      "okuda: 次は、先に 言って くださいね。",
    ]);
    expect(lines.join()).not.toContain("不正解");
  });

  it("記録から、なくした 所を 言う", async () => {
    const lines = show(
      "記録",
      await go([], "s03-kiroku", {
        doko: ["30階の ドアです。", "12時20分から 12時55分の 間です。"],
      }),
    );
    inOrder(lines, [
      "kimura: どこで なくしたと 思いますか。",
      "✕ 不正解。いちばん 下の 時間を 見ましょう。",
      "○ 正解。12時20分の あとです。",
      "kimura: 一緒に 見に 行きましょう。",
    ]);
  });
});

describe("SES: 帰社日", () => {
  const go = (section: string, say = {}) => playStage(kisha, { section, say });

  it("田中さん: 秘密を 話したら ヘンディさんが 止めて、もう 1回 答えられる", async () => {
    const lines = show(
      "田中さん",
      await go("s01-modoru", {
        tanaka: [
          "ポイントの 計算の 機能を 作って います。200円で 1ポイントです。",
          "ごめん、話せません。でも、30階の 景色は すごいです。",
        ],
      }),
    );
    inOrder(lines, [
      "tanaka: 今、何を 作って いるの？",
      "hendy: それは、お客さまの 秘密です。",
      "tanaka: ごめん。話せる ことだけ、教えて。",
      "tanaka: そうか、秘密だね。でも、楽しそう！",
      "hendy: いい 答えです。",
    ]);
  });

  it("報告の 前に、数が 入った メールの 話を 聞く", async () => {
    const lines = show("報告", await go("s02-hokoku"));
    inOrder(lines, [
      "hendy: 次は、ネオンモールの 報告です。",
      "risa: 3週間で、12,000回 使われました。",
      "<wrap-report:kisha-day>",
    ]);
  });

  it("夕方: 松井社長に もう 一度 会って、1分で 話す", async () => {
    const lines = show("夕方", await go("s04-yugata"));
    inOrder(lines, [
      "matsui: 朝の 話を、聞かせて ください。",
      "matsui: 下まで、1分です。",
      "<neon:ichipun>",
      "me: 今度は、話せました！",
      "<certificate>",
    ]);
  });
});

import { describe, expect, it } from "vitest";
import neon from "@content/neon.json";
import { HANASU_KEYS, type HanasuBeat, type HanasuId } from "@/lib/hanasu-keys";
import { askedSkill, replyKey, skillVars, hasRiyuu, prefillOf } from "@/lib/hanasu";
import { EMPTY_SHEET } from "@/lib/skillsheet";

/** 返事の 名前だけ ある 台本（見かたを 確かめる ため）。 */
const beat = (id: HanasuId): HanasuBeat => ({
  t: "hanasu",
  id,
  model: "はい。",
  skip: HANASU_KEYS[id][0],
  replies: Object.fromEntries([...HANASU_KEYS[id], "other"].map((k) => [k, { then: [] }])),
});
const key = (id: HanasuId, text: string, vars: Record<string, string> = {}) =>
  replyKey(beat(id), text, vars);
const all = (id: HanasuId, want: string, texts: string[], vars = {}) => {
  for (const x of texts) expect([x, key(id, x, vars)]).toEqual([x, want]);
};

describe("自分の ことばで 答える（hanasu）", () => {
  it("型の「〇〇」が 残った 文・日本語に なって いない 文は、もう 一度 聞く", () => {
    for (const id of Object.keys(HANASU_KEYS) as HanasuId[]) {
      expect(key(id, "〇〇を 作りました。")).toBe("other");
      expect(key(id, "asdf")).toBe("other");
      expect(key(id, "。")).toBe("other");
    }
  });

  it("台本に 無い 返事の 名前に なったら other", () => {
    const b = { ...beat("gate"), replies: { other: { then: [] } } };
    expect(replyKey(b, "受付は あちらです。", {})).toBe("other");
  });
});

describe("面接: スキルシートから 聞く", () => {
  it("何を 作りましたか", () => {
    all("tsukutta", "game", [
      "ゲームを 作りました。",
      "げーむです",
      "かんたんな ゲームを つくりました",
    ]);
    all("tsukutta", "site", [
      "学校の サイトを 作りました。",
      "ホームページです。",
      "Webサイトを 作りました",
    ]);
    all("tsukutta", "app", ["買い物の アプリを 作りました。", "アプリです"]);
    all("tsukutta", "tsukuru", ["計算する プログラムを 作りました。", "データを まとめました。"]);
    all("tsukutta", "nai", [
      "まだ 作って いません。",
      "まだです。",
      "何も 作って いません",
      "まだ つくっていません",
    ]);
  });

  it("どこが 難しかったですか", () => {
    all("muzukashi", "error", [
      "エラーを 直すのが 難しかったです。",
      "バグが たくさん ありました。",
    ]);
    all("muzukashi", "kotoba", ["英語の 説明が 難しかったです。", "日本語です。"]);
    all("muzukashi", "nai", ["難しい 所は ありません。", "ありません。", "かんたんでした。"]);
    all("muzukashi", "aru", [
      "画面の デザインです。",
      "ぜんぶ むずかしかったです",
      "データベースです。",
    ]);
  });

  it("聞く スキル: できます（言語 → ツール → 自分で 足した 札）→ 勉強して います", () => {
    const sheet = (skills: object, custom: object[] = []) =>
      ({ ...EMPTY_SHEET, skills, custom }) as typeof EMPTY_SHEET;
    expect(askedSkill(sheet({ gengo: { python: 1, php: 3 }, tool: { git: 3 } }))).toEqual({
      name: "PHP",
      can: true,
      tool: false,
    });
    expect(askedSkill(sheet({ gengo: { python: 1 }, tool: { git: 3 } }))?.name).toBe("Git");
    expect(askedSkill(sheet({ gengo: { python: 1 } }, [{ name: "React", level: 3 }]))?.name).toBe(
      "React",
    );
    expect(askedSkill(sheet({ gengo: { python: 1 } }))).toEqual({
      name: "Python",
      can: false,
      tool: false,
    });
    // 「ことば」「仕事」の 札だけの 人・まだ 書いて いない 人
    expect(askedSkill(sheet({ kotoba: { km: 3 }, shigoto: { test: 3 } }))).toBeNull();
    expect(skillVars(sheet({}))).toEqual({ waza: "IT", wazacan: "", wazatool: "", wazasheet: "" });
  });
});

describe("はじめての 日: ゲート", () => {
  it("断るだけ・受付も 教える・入れて しまう", () => {
    all("gate", "kotowaru", [
      "すみません。1人ずつです。",
      "だめです。",
      "いいえ、入れません。",
      "一緒に 入る ことは できません。",
      "ごめんなさい、いっしょに はいれません",
      "いいえ",
    ]);
    all("gate", "annai", [
      "すみません。1人ずつです。受付は、あちらです。",
      "うけつけで きいて ください",
      "受付へ 行って ください。",
    ]);
    all("gate", "ok", [
      "いいですよ。",
      "はい、どうぞ。",
      "はい。",
      "一緒に 入りましょう。",
      "OKです。大丈夫です。",
    ]);
    all("uketsuke", "annai", ["受付は、あちらです。", "うけつけへ いって ください", "受付です"]);
    all("uketsuke", "other", ["すみません。", "1人ずつです。"]);
  });
});

describe("仕様書: 案の 理由", () => {
  it("理由が ある・無い", () => {
    all("riyuu", "ari", [
      "レシートと 同じですから。",
      "お客さんが はらった お金だから",
      "お客さんが 分かりやすいと 思います。",
      "レシートと おなじです。",
    ]);
    all("riyuu", "nashi", ["いいと おもいます。", "はらった 金額です。", "200円"]);
  });
});

describe("木村さんに 見せる", () => {
  it("レジの 数を 言えたか", () => {
    const v = { rejiyen: "600", rejipt: "6" };
    all(
      "miseru",
      "ok",
      ["600円で、6ポイントです。", "6ポイントです。", "６００円は ６ポイント"],
      v,
    );
    all("miseru", "kin", ["600円です。"], v);
    all("miseru", "chigau", ["600円で、3ポイントです。"], v);
    all("miseru", "other", ["見て ください。"], v);
    const z = { rejiyen: "180", rejipt: "0" };
    all(
      "miseru",
      "ok",
      ["180円で、0ポイントです。", "ポイントは つきません。", "180円は ゼロです"],
      z,
    );
    all("miseru", "kin", ["180円です。"], z);
    all("miseru", "ok", ["1,000円で、10ポイントです。"], { rejiyen: "1000", rejipt: "10" });
  });

  it("お客さんに、どう 話しますか", () => {
    all("hanashi", "kara", ["200円から、1ポイントです。", "200円で 1ポイント つきます。"]);
    all("hanashi", "ato", [
      "あと 20円で、1ポイントです。",
      "もう すこし 買うと、ポイントが つきます。",
    ]);
    all("hanashi", "ayamaru", ["すみません。", "ポイントは つきません。"]);
    all("hanashi", "kimari", ["決まりです。", "ルールですから。"]);
    all("hanashi", "other", ["ありがとう ございます。"]);
  });
});

describe("社員食堂: となりの 人", () => {
  it("断る・話を 変える・話して しまう", () => {
    all("tonari", "kotowaru", [
      "すみません。まだ 話せません。",
      "それは 秘密です。",
      "ごめんなさい、いえません",
      "新しい 機能は、まだ 言えません。",
      "分かりません。",
    ]);
    all("tonari", "wadai", [
      "からあげは、好きですか。",
      "すみません、話せません。カレーは 好きですか。",
      "ここの ごはん、おいしいですね。",
    ]);
    all("tonari", "moreta", [
      "割引の 機能が 出ます。",
      "次は 2倍の 日が 増えます。",
      "新しい 機能を 作って います。",
    ]);
  });
});

describe("カードが ない: どこで なくしたか", () => {
  it("食堂・時間・ほかの 所", () => {
    all("doko", "shokudo", ["食堂です。", "食堂の レジの あとです。", "しょくどうだと おもいます"]);
    all("doko", "jikan", ["12時20分から 55分の 間です。", "食堂で、12時20分の あとです。"]);
    all("doko", "hoka", ["1階の ゲートです。", "30階の ドアだと 思います。"]);
    all("doko", "other", ["わかりません。"]);
  });
});

describe("帰社日: 田中さん", () => {
  it("断る・話して いい こと・話して しまう", () => {
    all("tanaka", "ryouhou", ["お客さまの 仕事は、話せません。でも、30階の 景色は すごいです。"]);
    all("tanaka", "kotowaru", ["ごめん、話せない。", "お客さまの 秘密です。"]);
    all("tanaka", "daijoubu", ["30階から 町が 見えるよ。", "毎日 9時から 仕事です。"]);
    all("tanaka", "moreta", ["ポイントの 計算を 作って います。", "アプリを 作って います。"]);
    all("tanaka", "other", ["うん。そうだね。"]);
  });
});

describe("部屋を 借りる: どうして その 部屋ですか", () => {
  it("駅・お金・広さの 理由を 分けて、ほかの 理由も そのまま 受け取る", () => {
    all("heyariyuu", "eki", ["駅に 近いからです。", "会社へ 行きやすいですから", "べんりです。"]);
    all("heyariyuu", "yasui", [
      "家賃が 安いからです。",
      "やすいです",
      "駅から 遠いですが、安いからです。",
      "広く ないですが、安いです。",
    ]);
    all("heyariyuu", "hiroi", [
      "部屋が 広いからです。",
      "友達が 来るからです。",
      "台所で 料理を したいです。",
    ]);
    all("heyariyuu", "aru", ["1人ですから。", "形が 好きです。", "静かだと 思います。"]);
  });
});

it("声の 指示（英語）は、学生が 読む 文に 入れない", () => {
  expect(neon.persona.hanasu).toMatch(/say only/);
});

describe("前に 考えた 案を、質問の 欄に 入れて おく", () => {
  const T = "案：%anname%で 数えるのが いいです。%riyuutext%";
  it("案と 理由が ある 人", () => {
    expect(
      prefillOf(T, {
        anname: "はらった 金額",
        riyuu: "ari",
        riyuutext: "レシートと 同じですから。",
      }),
    ).toBe("案：はらった 金額で 数えるのが いいです。レシートと 同じですから。");
  });
  it("理由を 言って いない 人の 文は 入れない", () => {
    expect(prefillOf(T, { anname: "もとの 値段", riyuu: "nashi", riyuutext: "いいです。" })).toBe(
      "案：もとの 値段で 数えるのが いいです。",
    );
  });
  it("途中から 始めた 人（案が 無い）は 空の まま", () => {
    expect(prefillOf(T, {})).toBe("");
    expect(prefillOf(undefined, { anname: "x" })).toBe("");
  });
  it("理由の 見分け方", () => {
    expect(hasRiyuu("案：はらった 金額で 数えます。レシートと 同じだからです。")).toBe(true);
    expect(hasRiyuu("案：はらった 金額で 数えると 思います。")).toBe(false);
  });
});

describe("学生が 自然に 言う 答え（合わない 返事を しない）", () => {
  it("「分かりません」「はい」を ほめないで、もう 一度 聞く", () => {
    for (const id of ["tsukutta", "tsukuru", "muzukashi", "gate"] as const)
      all(id, "other", ["分かりません。", "わかりません"]);
    all("muzukashi", "other", ["はい。"]);
  });
  it("面接・ゲート・理由", () => {
    all("tsukutta", "nai", ["作った ことが ないです。"]);
    all("muzukashi", "nai", ["簡単です。"]);
    all("gate", "kotowaru", ["それは ちょっと…", "ルールですから。"]);
    all("uketsuke", "annai", ["あそこです。", "カウンターです。"]);
    all("riyuu", "ari", ["公平です。", "お店が 損しません。"]);
    all("hanashi", "ayamaru", ["ポイントは ありません。"]);
  });
  it("となりの 人・なくした 所・田中さん", () => {
    all("tonari", "kotowaru", ["まだ 決まって いません。", "楽しみに して ください。"]);
    all("tonari", "other", ["ポイントは 便利ですね。"]);
    // 秘密を 話したら、やわらかい 言葉や ほめる 言葉が あっても「断った」に しない
    all("tonari", "moreta", [
      "ポイントが 2倍に なります。",
      "ポイントが 2倍に なります。楽しみに して ください。",
      "新しい アプリを 作って います。楽しみに して いて ください。",
      "ポイントの 計算を 作って います。まだ 決まって いません。",
      "ポイントは いいですよ。2倍に なります。",
      "新しい ポイントが いいですね。来月 出ます。",
    ]);
    all("doko", "shokudo", ["ご飯を 食べた 所です。", "昼ごはんの 時です。"]);
    all("doko", "hoka", ["外で ご飯を 食べました。", "昼ご飯の あと、トイレです。"]);
    all("tanaka", "moreta", ["レジの システムです。", "お店の アプリです。"]);
    all("tanaka", "daijoubu", ["コードを 書いて います。"]);
  });
});

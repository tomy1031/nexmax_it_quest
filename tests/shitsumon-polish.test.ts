import { describe, expect, it } from "vitest";
import {
  freePassed,
  freeTexts,
  impoliteLines,
  judgeFollowRule,
  judgeShitsumonRule,
  SHITSUMON_TASKS,
  termBefore,
} from "@/lib/shitsumon";

/** 質問の 判定の 点検（A027〜A029・A034〜A035）: 正しい 答えを 落とさない。意味が 反対の 文は 止める。 */
const dev = SHITSUMON_TASKS.find((x) => x.id === "aoba-dev")!;
const port = SHITSUMON_TASKS.find((x) => x.id === "aoba-port")!;
const status = (task: typeof dev, id: string, text: string) =>
  judgeShitsumonRule(
    { [id]: text },
    task.ask.fields.filter((f) => f.id === id),
  ).items[id]!;

describe("① 声を かける: あいさつ・名前だけの 文は です・ます を 見ない", () => {
  for (const task of [dev, port]) {
    it(`${task.id}: 正しい 声かけは ○`, () => {
      for (const s of [
        "こんにちは。今 いいですか。",
        "ヘンディさん。今 お時間 よろしいですか。",
        "ヘンディさん、今 お時間 よろしいですか。",
        "こんにちは。ヘンディさん。今 よろしいですか。",
        "おはよう ございます。今 少し いいですか。",
        "今 いいですか。",
        "ヘンディさん、今 ちょっと いいでしょうか。",
        "すみません。今 お時間 ありますか。",
        "失礼します。今 質問しても いいですか。",
        "ヘンディ先輩、今 少し お話し できますか。",
      ])
        expect(status(task, "jikan", s).status, s).toBe("ok");
    });
    it(`${task.id}: です・ます でない 本文や、今の 話でない 文は ✕`, () => {
      expect(status(task, "jikan", "今 いいか。").status).toBe("missing");
      expect(status(task, "jikan", "ヘンディさん。今 時間 ある。").status).toBe("missing");
      expect(status(task, "jikan", "こんにちは。").status).toBe("missing");
      expect(status(task, "jikan", "明日 お時間 よろしいですか。").status).toBe("missing");
    });
  }
  it("どの 行が 悪いかを 返す", () => {
    expect(impoliteLines("こんにちは。\n今 いいですか。\n教えて。")).toEqual(["教えて"]);
    expect(impoliteLines("ヘンディさん\nエラー：\nError: x")).toEqual([]);
  });
});

describe("⑤ お願い: どうすれば・どうしたら も 合格", () => {
  for (const task of [dev, port]) {
    it(`${task.id}`, () => {
      for (const s of [
        "どう すれば いいですか。",
        "どうしたら いいですか。",
        "どうすれば いいか、教えて ください。",
        "直し方を 教えて いただけますか。",
        "お願いします。",
        "どうやって 直しますか。",
        "助けて ください。",
        "アドバイスを お願いします。",
        "見て もらえますか。",
        "確かめて ほしいです。",
      ])
        expect(status(task, "onegai", s).status, s).toBe("ok");
      expect(status(task, "onegai", "動きません。").status).toBe("missing");
      expect(status(task, "onegai", "どうすれば いい。").status).toBe("missing");
      expect(status(task, "onegai", "教えて。").impolite).toBe(true);
    });
  }
});

describe("お礼: 直しました・動きます も 合格。「解決しません」は 止める", () => {
  const f = (t: typeof dev) => [t.thanks];
  it("aoba-dev", () => {
    for (const s of [
      "Node.jsを 20に して、直しました。ありがとう ございました。",
      "nvm install 20 で 解決しました。ありがとう ございました。",
      "Node 20に したら、動きました。ありがとう ございました。",
      "Nodeを 20に しました。今は 動きます。ありがとう ございます。",
      "nvmで 20を 入れて、できました。ありがとう ございました。",
      "Nodeの バージョンを 20に して、解決しました。ありがとう ございました。",
      "20に 変えて、直りました。ありがとう ございます。",
      "ノードを nvmで 変えて、動いて います。ありがとう ございました。",
      "解決しました。nvmで Node.jsを 20に しました。ありがとう ございました。",
      "Node 20で 動きました。ありがとう ございました。",
    ])
      expect(judgeShitsumonRule({ orei: s }, f(dev)).passed, s).toBe(true);
    for (const s of [
      "Node.jsを 20に しましたが、まだ 動きません。ありがとう ございました。",
      "解決しません。nvm を 試しました。ありがとう ございました。",
      "nvm install 20 で 解決しました。",
      "解決しました。ありがとう ございました。",
    ])
      expect(judgeShitsumonRule({ orei: s }, f(dev)).passed, s).toBe(false);
  });
  it("aoba-port", () => {
    for (const s of [
      "先輩と 確かめて、前の APIを 止めました。解決しました。ありがとう ございました。",
      "前の APIを 止めたら、動きました。ありがとう ございました。",
      "先輩と 確認して 直しました。ありがとう ございました。",
      "3000番が 空いて、できました。ありがとう ございました。",
      "プログラムを 終わって、動きます。ありがとう ございました。",
    ])
      expect(judgeShitsumonRule({ orei: s }, f(port)).passed, s).toBe(true);
    expect(
      judgeShitsumonRule({ orei: "まだ 解決して いません。確認します。ありがとう。" }, f(port))
        .passed,
    ).toBe(false);
  });
});

describe("上級の 1つの 箱: あいさつ・名前・「エラー：」の 行で 全体を ✕に しない", () => {
  const ERR = "Error: listen EADDRINUSE: address already in use :::3000";
  const free = port.ask.free!;
  const passed = (text: string) =>
    freePassed(judgeShitsumonRule(freeTexts(text, port.ask.fields), port.ask.fields), free);
  it("分けて 書いた 質問は 送れる", () => {
    expect(
      passed(
        `こんにちは。\nヘンディさん\n今 お時間 よろしいですか。\nエラー：\n${ERR}\nどうすれば いいですか。`,
      ),
    ).toBe(true);
    expect(
      passed(`ヘンディさん、今 いいですか。\n次の エラーが 出ました。\n${ERR}\n教えて ください。`),
    ).toBe(true);
  });
  it("です・ます でない 行が あれば 止める", () => {
    expect(passed(`今 いいですか。\n${ERR}\n教えて。`)).toBe(false);
  });
  it("ターミナルの エラーは 上級も いちばん 新しい 1つだけ コピー", () => {
    const lastErrors = termBefore(port, "ask").filter((l) => l.kind === "error");
    expect(lastErrors.at(-1)?.text).toBe(ERR);
  });
});

describe("聞き返し「いつから ですか？」: 本当の 答えを 通す", () => {
  const follow = port.ask.free!.follows.find((f) => f.ask.startsWith("いつから"))!;
  it("答えの 元が 無くても 通る", () => {
    for (const s of [
      "分かりません。",
      "わかりません。",
      "はじめて 動かしました。",
      "初めてです。",
      "今です。",
      "今朝 から です。",
      "けさは 動きました。",
      "昨日は 動きました。",
      "10時から です。",
      "さっき からです。",
    ])
      expect(judgeFollowRule(s, follow).status, s).toBe("ok");
    expect(judgeFollowRule("動きません。", follow).status).toBe("missing");
    expect(judgeFollowRule("分からない。", follow).impolite).toBe(true);
  });
});

describe("ターミナルの 数の そろえ（A033）", () => {
  it("エラーの Node.js の 数が そろい、アプリの 名前と 数も 同じ", () => {
    const text = JSON.stringify(port);
    expect(text).toContain("Node.js v20.19.5");
    expect(text).not.toContain("v22.12.0");
    const apps = text.match(/mug-shop@[\d.]+/g)!;
    expect(new Set(apps)).toEqual(new Set(["mug-shop@0.2.0"]));
  });
  it("まちがいの 選択肢も、ポートと PIDを 調べる 本物の コマンド（番号の 取りちがえ）", () => {
    const wrong = [
      ...port.fix.options,
      ...port.setup.options,
      ...(port.setup.then?.options ?? []),
    ].filter((o) => !o.ok);
    expect(wrong).toHaveLength(6);
    for (const o of wrong) expect(o.cmd).toMatch(/^(?:ps -p|lsof -nP -i|npm run)/);
  });
});

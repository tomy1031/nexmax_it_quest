import { describe, expect, it } from "vitest";
import stageJson from "../content/stages/shitsumon-adv.json";
import { judgeShitsumon, judgeShitsumonFollow } from "@/lib/ai/shitsumon-decision";
import {
  freeFixOne,
  freePassed,
  freeTexts,
  judgeFollowRule,
  judgeShitsumonRule,
  lastError,
  pickFollow,
  SHITSUMON_TASKS,
  termBefore,
} from "@/lib/shitsumon";

/** チャットで 質問の 上級（docs/design/09_チケットと朝礼.md §12-8）。 */
const task = SHITSUMON_TASKS.find((x) => x.id === "aoba-port")!;
const fields = task.ask.fields;
const free = task.ask.free!;
const ERR = "Error: listen EADDRINUSE: address already in use :::3000";
const judge = (text: string) => judgeShitsumonRule(freeTexts(text, fields), fields);
const FULL = [
  "ヘンディさん、今 お時間 よろしいですか。",
  "注文の APIを 動かしたいです。",
  "lsof を 試しましたが、次の エラーが 出ました。",
  ERR,
  "原因を 教えて いただけますか。",
].join("\n");

const fetchChoice = (id: string, choice: string) =>
  (async () =>
    new Response(
      JSON.stringify({
        answers: { [id]: { type: "choice", choice, probabilities: {}, confidence: 1 } },
      }),
      { status: 200 },
    )) as unknown as typeof fetch;

describe("1つの 箱の 質問（aoba-port:ask）", () => {
  it("初級と ちがう エラー（ポートが 使われて いる）", () => {
    expect(lastError(termBefore(task, "ask"))).toBe(ERR);
    expect(task.ask.draft).toBeUndefined();
  });

  it("5つの 部分が 文の どこに あっても 見つかる", () => {
    const r = judge(FULL);
    expect(Object.values(r.items).map((i) => i.status)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(freePassed(r, free)).toBe(true);
  });

  it("前の 台本の「Aobaの 予約の API」と 書いた 質問も 合格の まま", () => {
    const old = judge(FULL.replace("注文の APIを", "Aobaの 予約の APIを"));
    expect(old.items.shitai!.status).toBe("ok");
    expect(freePassed(old, free)).toBe(true);
  });

  it("山田さんの「動きません。」は 送れない。直す ことは core の 上から 1つ", () => {
    const r = judge("動きません。");
    expect(freePassed(r, free)).toBe(false);
    expect(freeFixOne(r, fields, free)?.field.id).toBe("jikan");
  });

  it("エラーの 文を 貼らないと 送れない", () => {
    const r = judge(FULL.replace(ERR, "ポートの エラーです。"));
    expect(freePassed(r, free)).toBe(false);
    expect(freeFixOne(r, fields, free)?.field.id).toBe("error");
  });

  it("です・ます で ないと 送れない（貼った 英語の 行は 見ない）", () => {
    const r = judge(FULL.replace("いただけますか。", "ほしい。"));
    expect(freePassed(r, free)).toBe(false);
    expect(freeFixOne(r, fields, free)?.item.impolite).toBe(true);
  });

  it("試した ことが 無くても 送れる。先輩は「何を 試しましたか？」と 聞き返す", () => {
    const text = FULL.replace("lsof を 試しましたが、", "");
    const r = judge(text);
    expect(r.items.tameshita!.status).toBe("missing");
    expect(freePassed(r, free)).toBe(true);
    expect(pickFollow(r, text, free).ask).toBe("何を 試しましたか？");
  });

  it("したい ことが 無ければ「何を 動かしたいですか？」", () => {
    const text = FULL.replace("注文の APIを 動かしたいです。\n", "");
    const r = judge(text);
    expect(pickFollow(r, text, free).ask).toBe("何を 動かしたいですか？");
  });

  it("全部 あれば「いつから ですか？」。いつからが もう 書いて あれば「何か 変えましたか？」", () => {
    expect(pickFollow(judge(FULL), FULL, free).ask).toBe("いつから ですか？");
    const withTime = FULL.replace("lsof", "今朝から エラーが 出ます。lsof");
    expect(pickFollow(judge(withTime), withTime, free).ask).toBe("何か 変えましたか？");
  });
});

describe("聞き返しへの 答え", () => {
  const since = free.follows.find((f) => f.ask === "いつから ですか？")!;
  const tried = free.follows.find((f) => f.ask === "何を 試しましたか？")!;

  it("決まり: 要る ことばと です・ます", () => {
    expect(judgeFollowRule("はい。", since).status).toBe("missing");
    expect(judgeFollowRule("今朝から", since).impolite).toBe(true);
    expect(judgeFollowRule("今朝からです。昨日は 動きました。", since).status).toBe("ok");
    expect(judgeFollowRule("lsof を 試しました。", tried).status).toBe("ok");
    expect(judgeFollowRule("npm install を 試しました。", tried).status).toBe("missing");
  });

  it("キーが 無ければ 決まり。決まりで ✕なら AI に 聞かない。AI が missing なら ✕", async () => {
    const r1 = await judgeShitsumonFollow("", task.ask.context, since, FULL, "今朝からです。");
    expect(r1).toMatchObject({ status: "ok", source: "rule" });
    const r2 = await judgeShitsumonFollow(
      "k",
      task.ask.context,
      since,
      FULL,
      "はい。",
      fetchChoice("follow", "clear"),
    );
    expect(r2).toMatchObject({ status: "missing", source: "rule" });
    const r3 = await judgeShitsumonFollow(
      "k",
      task.ask.context,
      since,
      FULL,
      "今朝からです。",
      fetchChoice("follow", "missing"),
    );
    expect(r3).toMatchObject({ status: "missing", source: "ai" });
  });
});

describe("解決と ターミナル", () => {
  it("先輩と 確認して から ポートの 空きを 見る（2回 選ぶ）。お礼の 前の ターミナルに 正しい 流れが 残る", () => {
    expect(task.setup.then?.options.filter((o) => o.ok).map((o) => o.cmd)).toEqual([
      "lsof -nP -i :3000",
    ]);
    const cmds = termBefore(task, "thanks")
      .filter((l) => l.kind === "cmd")
      .map((l) => l.text);
    expect(cmds).toEqual([
      "git pull",
      "npm run api",
      "lsof -nP -i :3000",
      "npm run api",
      "ps -p 48213 -o user,command",
      "lsof -nP -i :3000",
      "npm run api",
    ]);
  });

  it("お礼は どう 直したか（先輩と 確認）が 要る", () => {
    const f = [task.thanks];
    expect(judgeShitsumonRule({ orei: "解決しました。ありがとう ございました。" }, f).passed).toBe(
      false,
    );
    expect(
      judgeShitsumonRule(
        { orei: "先輩と 確認して、前の APIを 止めたら 動きました。ありがとう ございました。" },
        f,
      ).passed,
    ).toBe(true);
  });

  it("台本の 質問の 画面は 5つの step を 順に 開く", () => {
    const modes = stageJson.sections
      .flatMap((s) => s.beats as { t: string; id?: string; mode?: string }[])
      .filter((b) => b.t === "panel" && "id" in b && b.id === "shitsumon")
      .map((b) => (b as { mode: string }).mode);
    expect(modes).toEqual([
      "aoba-port:run",
      "aoba-port:fix",
      "aoba-port:ask",
      "aoba-port:setup",
      "aoba-port:thanks",
    ]);
  });
});

it("上級の質問はエラーの行を除いて1回だけ送り、聞き返しで再送しない", async () => {
  let input = "";
  const mock: typeof fetch = async (_, init) => {
    input = JSON.parse(String(init?.body)).input;
    return Response.json({ answers: {} });
  };
  const text = FULL.replace(ERR, ERR + " PRIVATE-DIAGNOSTIC-MARKER");
  await judgeShitsumon("k", task.ask.context, fields, freeTexts(text, fields), mock);
  expect(input.split("ヘンディさん、今")).toHaveLength(2);
  expect(input).not.toContain("PRIVATE-DIAGNOSTIC-MARKER");
  const since = free.follows.find((f) => f.ask === "いつから ですか？")!;
  await judgeShitsumonFollow("k", task.ask.context, since, text, "今朝からです。", mock);
  expect(input).toContain("今朝からです。");
  expect(input).not.toContain("PRIVATE-DIAGNOSTIC-MARKER");
  expect(input).not.toContain("ヘンディさん、今");
});

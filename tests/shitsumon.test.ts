import { describe, expect, it } from "vitest";
import stageJson from "../content/stages/shitsumon.json";
import { judgeShitsumon } from "@/lib/ai/shitsumon-decision";
import {
  endsPolite,
  judgeShitsumonRule,
  lastError,
  parseShitsumonMode,
  SHITSUMON_TASKS,
  shitsumonFixOne,
  termBefore,
} from "@/lib/shitsumon";

/** チャットで 先輩に 質問する（docs/design/09_チケットと朝礼.md §12）。 */
const task = SHITSUMON_TASKS.find((x) => x.id === "aoba-dev")!;
const fields = task.ask.fields;
const ERROR2 =
  "You are using Node.js 16.20.2. Vite requires Node.js version 20.19+ or 22.12+. Please upgrade your Node.js version.";
const good: Record<string, string> = {
  jikan: "ヘンディさん、今 お時間 よろしいですか。",
  shitai: "注文の サイトの 開発サーバーを 起動したいです。",
  tameshita: "npm install を 試しました。",
  error: `次の エラーが 出ました。\n${ERROR2}`,
  onegai: "直し方を 教えて いただけますか。",
};

describe("質問の 判定（aoba-dev:ask）", () => {
  it("5つの 部分が 書けて いれば 合格", () => {
    const r = judgeShitsumonRule(good, fields);
    expect(Object.values(r.items).map((i) => i.status)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(r.passed).toBe(true);
  });

  it("前の 台本の「Aoba」で 書いた したい ことも 合格の まま", () => {
    const r = judgeShitsumonRule(
      { ...good, shitai: "Aobaの 開発サーバーを 起動したいです。" },
      fields,
    );
    expect(r.passed).toBe(true);
    expect(judgeShitsumonRule({ ...good, shitai: "Aobaを したいです。" }, fields).passed).toBe(
      true,
    );
  });

  it("山田さんの「動きません。」だけは 不合格。直す ことは 上の 欄から 1つ", () => {
    const r = judgeShitsumonRule({ shitai: "動きません。" }, fields);
    expect(r.passed).toBe(false);
    expect(shitsumonFixOne(r, fields)?.field.id).toBe("jikan");
    expect(r.items.shitai!.status).toBe("missing");
  });

  it("エラーの 文は そのまま 貼らないと ✕。「エラー」の ことばが 無いと △", () => {
    const mine = judgeShitsumonRule({ ...good, error: "Nodeが 古いと 出ました。" }, fields);
    expect(mine.items.error!.status).toBe("missing");
    expect(mine.items.error!.fix).toContain("貼り");
    const bare = judgeShitsumonRule({ ...good, error: ERROR2 }, fields);
    expect(bare.items.error!.status).toBe("partial");
    expect(bare.passed).toBe(true);
  });

  it("試した コマンドが 無いと ✕、です・ます で 終わらないと ✕", () => {
    expect(
      judgeShitsumonRule({ ...good, tameshita: "いろいろ 試しました。" }, fields).items.tameshita!
        .status,
    ).toBe("missing");
    const rude = judgeShitsumonRule({ ...good, onegai: "教えて。" }, fields);
    expect(rude.items.onegai).toMatchObject({ status: "missing", impolite: true });
  });

  it("です・ます の 見分け", () => {
    expect(endsPolite("今 お時間 よろしいですか。")).toBe(true);
    expect(endsPolite("npm install を 試しました")).toBe(true);
    expect(endsPolite("お願いします！")).toBe(true);
    expect(endsPolite("教えて")).toBe(false);
    // 理由の 文（質問の 欄だけ。「だから」は ていねいでは ない）
    expect(endsPolite("レシートと 同じですから。", true)).toBe(true);
    expect(endsPolite("レシートと 同じだから。", true)).toBe(false);
    expect(endsPolite("レシートと 同じですから。")).toBe(false);
    expect(endsPolite("Node 20で 動いた。ありがとう ございました。")).toBe(false);
  });

  it("キーが 無ければ 決まり。AI が clear でも、決まりで ✕の 欄は ✕の まま", async () => {
    expect((await judgeShitsumon("", task.ask.context, fields, good)).source).toBe("rule");
    const fake = (async () =>
      new Response(
        JSON.stringify({
          answers: Object.fromEntries(
            ["jikan", "shitai", "tameshita", "onegai"].map((id) => [
              id,
              { type: "choice", choice: "clear", probabilities: {}, confidence: 1 },
            ]),
          ),
        }),
        { status: 200 },
      )) as unknown as typeof fetch;
    const r = await judgeShitsumon("k", task.ask.context, fields, { ...good, error: "" }, fake);
    expect(r.source).toBe("ai");
    expect(r.items.error!.status).toBe("missing");
    expect(r.items.jikan!.status).toBe("ok");
    expect(r.passed).toBe(false);
  });
});

describe("お礼の 判定（aoba-dev:thanks）", () => {
  const f = [task.thanks];
  it("解決・何で 直ったか・ありがとう が そろえば 合格", () => {
    const r = judgeShitsumonRule(
      { orei: "nvm install 20 で 解決しました。ありがとう ございました。" },
      f,
    );
    expect(r.passed).toBe(true);
  });
  it("「ありがとう ございました。」だけは、何で 直ったかが 無いので 不合格", () => {
    const r = judgeShitsumonRule({ orei: "解決しました。ありがとう ございました。" }, f);
    expect(r.passed).toBe(false);
    expect(r.items.orei!.fix).toContain("直した");
  });
});

describe("ターミナルと 台本", () => {
  it("step ごとに、前の step の 正しい 流れだけが 出て いる", () => {
    expect(lastError(termBefore(task, "run"))).toBe("");
    expect(lastError(termBefore(task, "fix"))).toBe("sh: vite: command not found");
    expect(lastError(termBefore(task, "ask"))).toBe(ERROR2);
    const thanks = termBefore(task, "thanks");
    expect(thanks.at(-2)?.kind).toBe("ok");
    expect(thanks.some((l) => l.text.includes("npm run build"))).toBe(false);
  });

  it("台本の 質問の 画面は 5つの step を 順に 開く", () => {
    const modes = stageJson.sections.flatMap((s) =>
      s.beats.flatMap((b) =>
        b.t === "panel" && "id" in b && b.id === "shitsumon" && "mode" in b ? [b.mode] : [],
      ),
    );
    expect(modes).toEqual([
      "aoba-dev:run",
      "aoba-dev:fix",
      "aoba-dev:ask",
      "aoba-dev:setup",
      "aoba-dev:thanks",
    ]);
    for (const m of modes) expect(parseShitsumonMode(m!).task.id).toBe("aoba-dev");
  });
});

describe("先輩が今、相談できるかを尋ねる（通常・上級）", () => {
  for (const item of SHITSUMON_TASKS) {
    const fields = item.ask.fields.filter((field) => field.id === "jikan");
    const check = (jikan: string) => judgeShitsumonRule({ jikan }, fields).items.jikan!.status;
    it(item.id + ": 丁寧な言い換えを認め、別の予定を区別する", () => {
      for (const s of [
        "今ちょっといいですか？",
        "今少しお話しできますか。",
        "今、質問させていただけますか。",
        "今、少しお時間を頂けますか。",
        "ヘンディさん、今お時間をいただけますか。",
        "お時間 よろしいですか。",
        "今、少し よろしいでしょうか。",
        "いま ちょっと いいですか。",
        "今、大丈夫ですか。明日の 仕事の 相談です。",
      ])
        expect(check(s), s).toBe("ok");
      for (const s of [
        "明日のお時間は大丈夫ですか。",
        "今お金をいただけますか。",
        "今、お金を頂けますか。",
        "明日少しお話しできますか。",
        "来週、少し よろしいですか。",
        "時間が ありません。原因を 教えて いただけますか。",
        "今、大丈夫です。",
      ])
        expect(check(s), s).toBe("missing");
    });
  }
});

it("AIが判定しないエラー原文・未入力扱いの項目をリクエストに入れない", async () => {
  let payload = "";
  const data = { ...good, error: "エラー原文・非送信", tameshita: "練習用の未成立欄" };
  const res = await judgeShitsumon("k", task.ask.context, fields, data, async (_, init) => {
    payload = String(init?.body);
    return Response.json({ answers: {} });
  });
  expect(payload).toContain(good.onegai);
  expect(payload).not.toContain(data.error);
  expect(payload).not.toContain(data.tameshita);
  expect(res.source).toBe("rule");
});

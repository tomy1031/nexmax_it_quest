import { expect, test, type Page } from "@playwright/test";
import { quiz } from "./marine-common";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * SES「はじめての 日」（docs/design/13_はじめての日.md 場面1〜7）を 最初から 最後まで 通す。
 * ビルの 前（時計 8:45・ビジネスカジュアルの 奥田さん）→ 1階の 受付（奥田さんの 見本 → 声の 会話 → 入館証が 首に かかる）→
 * ゲート（奥田さんの 見本 → 自分で タッチ → 知らない 人を 入れない（1回目は わざと まちがえて 赤く 閉じる）→ 声で 断る）→
 * エレベーター（1回目は わざと 低層階 → 高層階）→ 16 から 30 へ →
 * 30階の オフィス（ドアに タッチ → 窓の 景色 → 1回目は わざと 撮って 写真を 消す → 木村さんと 声の あいさつ）→
 * 3つの ルール（秘密の 確認は 1回目 わざと まちがえる → 約束の 紙 → ロッカー → 奥田さんの ロックの 見本 →
 * 1回目は わざと 先に 棚を 押す → 自分の パソコンを ロック）→
 * 資料の 棚（V14）→ 奥田さんに 読む 所を 自分から 聞く → 資料の 画面（V15。1回目は わざと 古い 仕様書・ちがう 番号・ちがう 答え）→
 * 18:00（V16）→ 1回目は わざと 先に ロッカー → 自分で ロック → スマホを 出す → 木村さんと 声の あいさつ → エレベーターで 1階へ →
 * りささんへの 報告（1文）→ 修了証。
 * 1本目は 声の 会話（__fakeLive の にせの 相手）。2本目は キーが 無い 人の 道（書いて 伝える）。
 * 見せる 物 V1〜V16 と 資料の 画面の 写真を 残す。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  scene: string | null;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

const ANSWERS: Record<string, string[]> = {
  "nyukan-uketsuke": [
    "おはようございます。ネクストメイクのソクです。",
    "システムの木村さんと約束があります。",
  ],
  "gate-kotowaru": ["すみません。受付で聞いてください。"],
  // 部長の 原田さんに 先に（1回目は 会社の 名前が 無い）
  "harada-aisatsu": ["ソクです。", "はじめまして。ネクストメイクのソクです。"],
  "neon-aisatsu": ["ソクです。今日からよろしくお願いします。"],
  "shiryo-kiku": ["今日は、どこを読みますか。"],
  "neon-kaeri": ["8時45分に来ます。"],
};
const WRITE: Record<string, { miss: string; cue?: string; ok: string }> = {
  "nyukan-uketsuke": {
    // 自分の 名前が 無い →「自分の 名前も」
    miss: "ネクストメイクです。木村さんと 約束が あります。",
    cue: "も 入",
    ok: "ネクストメイクの ソクです。木村さんと 約束が あります。",
  },
  "gate-kotowaru": { miss: "だめです。", ok: "すみません。受付で 聞いて ください。" },
  "harada-aisatsu": { miss: "おはよう ございます。", ok: "ネクストメイクの ソクです。" },
  "neon-aisatsu": { miss: "ソクです。", ok: "ソクです。今日から よろしく お願いします。" },
  "shiryo-kiku": { miss: "資料が 多いです。", ok: "今日は、どこを 読みますか。" },
  "neon-kaeri": { miss: "9時に 来ます。", cue: "まる", ok: "8時45分に 来ます。" },
};
const RIGHT: Record<string, string> = {
  "どう しますか。": "『受付で 聞いて ください』と 言う",
  "窓の 景色を、スマホで 撮りますか。": "撮らない",
  "友だちが『何を 作って いますか』と 聞きました。どう 答えますか。":
    "『ごめんなさい。話せません』と 言う",
};
/** 1回目に わざと まちがえる 選択の 写真の 名前。 */
const CHOICE_SHOT: Record<string, string> = {
  "どう しますか。": "choice-gate",
  "窓の 景色を、スマホで 撮りますか。": "choice-photo",
  "友だちが『何を 作って いますか』と 聞きました。どう 答えますか。": "choice-himitsu",
};

async function setup(page: Page, voice: boolean) {
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.stages = { skillsheet: { cleared: true, clearedAt: "2026-05-20T12:00:00.000Z" } };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stage/hajimete?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [], reply: "はい" };
    });
}

/**
 * 資料の 画面（V15）。1回目は わざと まちがえる: 古い 仕様書 → 最新・2-3 → 3-2・2ポイント → 3ポイント → 6ポイント。
 */
async function runShiryo(page: Page, tag: string) {
  const panel = page.getByTestId("shiryo");
  await expect(panel).toHaveAttribute("data-step", "pick");
  await expect(page.getByTestId("shiryo-memo")).toContainText("3-2");
  await page.screenshot({ path: `${SHOTS}/${tag}-v15-shiryo-pick.png` });
  // 「最新」の 札は、日付で えらぶ 前には 出さない（ファイルの 行の 中に 無い）
  await expect(page.getByTestId("shiryo-file-v1-3").getByText("最新")).toHaveCount(0);
  await page.getByTestId("shiryo-file-v1-2").click();
  await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("shiryo-okuda")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/${tag}-v15-shiryo-old.png` });
  await page.getByTestId("shiryo-file-v1-3").click();
  await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "true");
  await expect(panel).toHaveAttribute("data-step", "find");
  // 目次は 長い（20行 ほど）
  expect(await page.getByTestId("shiryo-toc").locator("li").count()).toBeGreaterThanOrEqual(20);
  await page.screenshot({ path: `${SHOTS}/${tag}-v15-shiryo-toc.png` });
  await page.getByTestId("shiryo-toc-2-3").click();
  await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "false");
  await page.screenshot({ path: `${SHOTS}/${tag}-v15-shiryo-toc-wrong.png` });
  await page.getByTestId("shiryo-toc-3-2").click();
  await expect(panel).toHaveAttribute("data-step", "read");
  await expect(page.getByTestId("shiryo-body")).toContainText("3-2");
  await page.screenshot({ path: `${SHOTS}/${tag}-v15-shiryo-read.png` });
  for (let i = 0; i < 2; i += 1) {
    const q = page.getByTestId("shiryo-q");
    if (i === 0) {
      await q.locator('[data-testid^="shiryo-opt-"]:not([data-correct])').first().click();
      await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "false");
      // まちがえても 本文は 横に 出した まま
      await expect(page.getByTestId("shiryo-body")).toContainText("200");
    }
    await q.locator('[data-testid^="shiryo-opt-"][data-correct="1"]').click();
    await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "true");
    await page.getByTestId("shiryo-next").click();
  }
  await expect(panel).toHaveAttribute("data-step", "done");
  await page.screenshot({ path: `${SHOTS}/${tag}-v15-shiryo-done.png` });
  await page.getByTestId("shiryo-close").click();
  await page.waitForTimeout(300);
}

async function runStage(page: Page, voice: boolean) {
  const tag = voice ? "hajimete" : "hajimete-write";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, voice);

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const verdicts: string[] = [];
  const wrongChoice = new Set<string>();
  // GitHub の 機械が 遅い 日は 14分を こえる（最後の せりふの 前で 切れた。2026-12-25）
  const deadline = Date.now() + 26 * 60 * 1000;

  const shot = async (name: string, wait = 1500) => {
    if (seen.has(name)) return;
    seen.add(name);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png` });
  };

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      await shot(`preview-${p.sectionId}`, 300);
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    if (p.wordCheck) {
      await quest(page, "closeWords");
      await page.waitForTimeout(200);
      continue;
    }
    // 1文ずつ 聞いて 打つ 練習（全部の 文を 打つ）
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(500);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-zz-certificate.png` });
        expect(panels).toEqual([
          "marine:neon-hito",
          "talk:nyukan-uketsuke",
          "talk:gate-kotowaru",
          "talk:harada-aisatsu",
          "talk:neon-aisatsu",
          "talk:shiryo-kiku",
          "shiryo:pick,find:3-2,read:3-2",
          "talk:neon-kaeri",
          "wrap-report:hajimete-day",
          "certificate:",
        ]);
        expect(tips).toEqual(["hitori-zutsu", "himitsu", "saishin"]);
        expect(verdicts).toEqual([
          "ng:不正解。ゲートは 1人ずつ 通ります。",
          "ok:正解。知らない 人を 入れません。",
          "ng:不正解。看板を 見ましょう。30階は『高層階』です。",
          "ok:正解。30階は『高層階』です。",
          "ng:不正解。会社の 画面が 写りました。写真を 消しましょう。",
          "ok:正解。オフィスの 中では 撮りません。",
          "ng:不正解。木村さんは 担当です。上の 人は、だれでしたか。",
          "ok:正解。部長の 原田さんが 先です。",
          "ng:不正解。仕事の 中身は 秘密です。",
          "ok:正解。『話せません』と 言います。",
          "ng:不正解。画面が 開いた ままです。先に ロックしましょう。",
          "ok:正解。画面を ロックしました。",
          "ng:不正解。画面が 開いた ままです。先に ロックしましょう。",
          "ok:正解。自分で ロックできました。",
        ]);
        // 18:00 の あと: 今日 読む 所の メモが 残って いる
        const memos = await page.evaluate(
          () =>
            (
              window as unknown as { __quest: { play: () => { memos?: { id: string }[] } } }
            ).__quest.play().memos ?? [],
        );
        expect(memos.map((m) => m.id)).toContain("kyou-yomu");
        // 入館証は 持ち物に 残る（このあとの ステージで 使う）
        const game = await page.evaluate(() =>
          JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}"),
        );
        expect(game.state.inventory).toContain("nyukansho");
        expect(game.state.stages.hajimete.cleared).toBe(true);
        // 先生の 画面へ: 選んだ 答え・3D の 物を 押した 判定・書いた 文
        const sent = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
          item_id: string;
          answer: string;
          result: string;
        }[];
        expect(sent.filter((r) => r.item_id.startsWith("choice:")).map((r) => r.result)).toEqual([
          "ng",
          "ok",
          "ng",
          "ok",
          "ng",
          "ok",
        ]);
        expect(sent.filter((r) => r.item_id.startsWith("task:")).map((r) => r.result)).toEqual([
          "ng",
          "ok",
          "ng",
          "ok",
          "ng",
          "ok",
          "ng",
          "ok",
        ]);
        // 資料の 画面: 古い 仕様書 → 最新・ちがう 番号 → 3-2・ちがう 答え → 正しい 答え 2つ
        expect(
          sent
            .filter((r) => r.item_id.startsWith("shiryo:"))
            .map((r) => `${r.item_id}:${r.result}`),
        ).toEqual([
          "shiryo:pick:ng",
          "shiryo:pick:ok",
          "shiryo:find:3-2:ng",
          "shiryo:find:3-2:ok",
          "shiryo:read:yen600:ng",
          "shiryo:read:yen600:ok",
          "shiryo:read:tue600:ok",
        ]);
        if (!voice) {
          const w = sent.filter((r) => r.item_id.startsWith("talkwrite:"));
          expect(w.map((r) => `${r.item_id}:${r.result}`)).toEqual([
            "talkwrite:nyukan-uketsuke:text:ng",
            "talkwrite:nyukan-uketsuke:text:ok",
            "talkwrite:gate-kotowaru:text:ng",
            "talkwrite:gate-kotowaru:text:ok",
            "talkwrite:harada-aisatsu:text:ng",
            "talkwrite:harada-aisatsu:text:ok",
            "talkwrite:neon-aisatsu:text:ng",
            "talkwrite:neon-aisatsu:text:ok",
            "talkwrite:shiryo-kiku:text:ng",
            "talkwrite:shiryo-kiku:text:ok",
            "talkwrite:neon-kaeri:text:ng",
            "talkwrite:neon-kaeri:text:ok",
          ]);
        }
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id === "marine") {
        // りささんの 紙（だれに 先に あいさつするか。1回目は わざと 木村さん）
        await quiz(page, "neon-hito", "saki", 0, `${SHOTS}/${tag}-neon-hito.png`);
        continue;
      }
      if (p.panel.id === "shiryo") {
        await runShiryo(page, tag);
        continue;
      }
      if (p.panel.id === "wrap-report") {
        await expect(page.getByTestId("wrap-report")).toBeVisible();
        await page.getByTestId("wrap-choose-one").click();
        await page.getByTestId("wrap-one-input").fill("今日は 仕様書の 3-2を 読みました。");
        await page.getByTestId("wrap-send").click();
        await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
        await expect(page.getByTestId("wrap-reply")).toContainText("がんばって");
        await page.screenshot({ path: `${SHOTS}/${tag}-wrap-report.png` });
        await page.getByTestId("wrap-next").click();
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      const mode = p.panel.mode ?? "";
      if (!voice) {
        // キーが 無い 人: 書いて 伝える。1回目は 足りない 文 → 直す
        await expect(page.getByTestId("talk-write")).toBeVisible();
        await page.getByTestId("talk-write-input").fill(WRITE[mode]!.miss);
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-retry")).toContainText(WRITE[mode]!.cue ?? "");
        await page.screenshot({ path: `${SHOTS}/${tag}-talk-${mode}-retry.png` });
        await page.getByTestId("talk-write-input").fill(WRITE[mode]!.ok);
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-ok")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-talk-${mode}-ok.png` });
        await page.getByTestId("talk-write-next").click();
        await page.waitForTimeout(300);
        continue;
      }
      await page.evaluate((a) => {
        (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい" };
      }, ANSWERS[mode] ?? []);
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 40; i += 1) {
        await page.waitForTimeout(500);
        if (await page.getByTestId("talk-next").isVisible()) break;
        const mic = page.getByTestId("talk-mic");
        const ready =
          (await mic.isVisible()) && (await mic.isEnabled({ timeout: 1000 }).catch(() => false));
        if (ready) {
          await mic.click();
          await page.waitForTimeout(300);
          await mic.click();
          await page.waitForTimeout(900);
        }
      }
      await page.screenshot({ path: `${SHOTS}/${tag}-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await shot(`tip-${p.tip}`, 250);
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const prompt = p.choice.prompt;
      const right = p.choice.options.indexOf(RIGHT[prompt] ?? "");
      expect(right).toBeGreaterThanOrEqual(0);
      if (!wrongChoice.has(prompt)) {
        wrongChoice.add(prompt);
        await shot(CHOICE_SHOT[prompt] ?? "choice", 3000);
        await page.getByTestId(`choice-${right === 0 ? 1 : 0}`).click();
      } else {
        await page.getByTestId(`choice-${right}`).click();
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.verdict) {
      const v = `${p.verdict.ok ? "ok" : "ng"}:${p.verdict.text}`;
      if (verdicts.at(-1) !== v) verdicts.push(v);
      // V5: 2人で 通ろうと して 赤く 閉じた ゲート
      if (v.includes("1人ずつ")) await shot("v5-gate-red", 500);
      // V9: 撮った 写真（モニターの 図が 赤い 枠で 光る）
      if (v.includes("写りました")) await shot("v9-photo", 300);
      // V13: 自分で ロックした 画面
      if (v.includes("ロックしました")) await shot("v13-my-lock", 300);
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.line) {
      const text = p.line.text;
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (!seen.has(`sec-${p.sectionId}`)) await shot(`sec-${p.sectionId}`);
      for (const [mark, name] of [
        ["8時45分", "v1-clock"],
        ["15分 前", "v1-okuda"],
        ["名前を 言います", "v2-reception"],
        ["首に かけて", "v3-pass-out"],
        ["ビルに 入る ための", "v3-pass-on"],
        ["タッチします", "v4-gate"],
        ["カードを 忘れました", "v4-stranger"],
        ["エレベーターは 2つ", "v6-signs"],
        ["部屋の ドアも", "v7-door"],
        ["いい 景色", "v8-window"],
        ["2人 会います", "risa-kami"],
        ["行って らっしゃい", "risa-itte"],
        ["2人が 来ました", "futari"],
        ["あとは お願い", "harada-done"],
        ["木村です", "v8-kimura"],
        ["1つ目", "v10-rule-1"],
        ["名前を 書いて", "v11-nda"],
        ["2つ目", "v10-rule-2"],
        ["ロッカーに 入れました", "v12-locker"],
        ["3つ目", "v10-rule-3"],
        ["短い 時間でも", "v13-okuda-lock"],
        ["お客さまの オフィスです", "v8-office"],
        ["資料が たくさん あります", "v14-shelf"],
        ["ここまでです", "v16-clock"],
        ["お疲れさまでした", "v16-kimura"],
        ["家でも なくさないで", "v16-elevator-down"],
      ] as const)
        if (text.includes(mark))
          await shot(
            name,
            name === "v3-pass-on" || name === "v14-shelf"
              ? 2500
              : name === "v8-window" || name === "v16-elevator-down"
                ? 3500
                : 1500,
          );
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      await shot(`wait-${w.replace(":", "-")}`, 3000);
      if (w === "click:elevator-high" && !seen.has("low-first")) {
        // 1回目は わざと 低層階の エレベーターを 押す
        seen.add("low-first");
        await quest(page, "emit", "click:elevator-low");
      } else if (w === "click:harada" && !seen.has("kimura-first")) {
        // 1回目は わざと 木村さんに 先に あいさつする
        seen.add("kimura-first");
        await quest(page, "emit", "click:kimura");
      } else if (w === "click:my-pc" && !seen.has("shelf-first")) {
        // 1回目は わざと ロックしないで 棚を 押す
        seen.add("shelf-first");
        await quest(page, "emit", "click:shelf");
      } else if (w === "click:my-pc" && p.sectionId === "s07-kaeru" && !seen.has("locker-first")) {
        // 帰る とき（2回目）も、1回目は わざと ロックしないで ロッカーを 押す
        seen.add("locker-first");
        await shot("s07-wait-lock", 1500);
        await quest(page, "emit", "click:locker");
      } else {
        await quest(page, "emit", w);
        if (w === "click:elevator-high") await shot("v6-elevator-up", 1200);
        if (w === "click:door") await shot("v7-door-open", 1200);
        if (w === "click:nda") await shot("v11-sign", 700);
        if (w === "click:locker" && p.sectionId === "s05-rule") await shot("v12-phone-in", 1100);
        if (w === "click:locker" && p.sectionId === "s07-kaeru") await shot("v12-phone-out", 1100);
      }
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("SES はじめての 日（ロビー・30階・資料・帰り）を 声の 会話で 通す", async ({ page }) => {
  test.setTimeout(28 * 60 * 1000);
  await runStage(page, true);
});

test("SES はじめての 日（ロビー・30階・資料・帰り）を キーが 無い 人の 道（書いて 伝える）で 通す", async ({
  page,
}) => {
  test.setTimeout(28 * 60 * 1000);
  await runStage(page, false);
});

test("SES はじめての 日を 場面5から 始めても、部屋の 中で 続きが できる", async ({ page }) => {
  test.setTimeout(4 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.stages = { skillsheet: { cleared: true, clearedAt: "2026-05-20T12:00:00.000Z" } };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stage/hajimete?fast=1&from=s05-rule");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  const deadline = Date.now() + 150 * 1000;
  let p = await play(page);
  while (Date.now() < deadline) {
    p = await play(page);
    if (p.wordPreview) {
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    if (p.line && p.sectionId === "s05-rule") break;
    await page.waitForTimeout(200);
  }
  expect(p.scene).toBe("neon-office");
  expect(p.line?.text).toContain("ルールを 3つ");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/hajimete-from-s05.png` });
  // 入館証は 場面の requires で 持って いる
  const game = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}"),
  );
  expect(game.state.inventory).toContain("nyukansho");
  expect(errors).toEqual([]);
});

for (const [from, mark] of [
  ["s06-shiryo", "たくさん あります"],
  ["s07-kaeru", "ここまでです"],
] as const)
  test(`SES はじめての 日を ${from} から 始めても、30階の オフィスで 続きが できる`, async ({
    page,
  }) => {
    test.setTimeout(5 * 60 * 1000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.__fakeProgress = { rows: [] } as never;
    });
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
      );
      const raw = localStorage.getItem("nexmax-it-quest:game");
      const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
      g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
      g.state.stages = { skillsheet: { cleared: true, clearedAt: "2026-05-20T12:00:00.000Z" } };
      localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
    });
    await page.goto(`/stage/hajimete?fast=1&from=${from}`);
    await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
    const deadline = Date.now() + 150 * 1000;
    let p = await play(page);
    while (Date.now() < deadline) {
      p = await play(page);
      if (p.wordPreview) {
        await passWordPreview(page);
        await page.waitForTimeout(200);
        continue;
      }
      if (p.line?.text.includes(mark)) break;
      if (p.line) await quest(page, "advance");
      await page.waitForTimeout(200);
    }
    expect(p.scene).toBe("neon-office");
    expect(p.sectionId).toBe(from);
    expect(p.line?.text).toContain(mark);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/hajimete-from-${from}.png` });
    expect(errors).toEqual([]);
  });

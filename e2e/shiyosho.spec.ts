import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  STAGE_TEST_TIMEOUT,
  STAGE_TIME,
  passAi,
  passAiTell,
  passListening,
  STEP_TIMEOUT,
  passWordPreview,
  tapMic,
  passTimeCardIfShown,
} from "./helpers";
import { passHanasu, passNeon } from "./neon-common";

/**
 * SES「仕様書の とおりに 作る」（docs/design/19_案件の構成.md §9・§10）を 最初から 最後まで 通す。
 * 2日目の 朝（入館証で ドア）→ チケット #12（何・番号・いつまで → 見積もり。1回目は わざと 長い 時間）→
 * 資料の 画面（最新 → 3-2 → レシートを 数える。1回目は わざと ちがう 数）→ 組み立て（1回目は わざと 順番を まちがえて 赤）→
 * プルリクエスト（Request review → 奥田さんが Approve）→ 新しい 行の テスト（正しい ポイントが 無い）→
 * 仕様書に 書いて いない（1回目は わざと「書いて ある」）→ 奥田さんに 相談 → 自分の 案（400円）と 理由 →
 * 木村さんに 質問（1回目は 足りない 文。案は はじめから 入って いる）→ 仕様書 1.4（変えた 所に 自分の 名前）→ 組み立てを 直す → 報告 →
 * 1週間 あと、木村さんに 見せる（買い物を 3つ 選ぶ → レジに 通す → 話す）→ OK → 修了証。
 * 1本目は 声の 会話（__fakeLive）。2本目は キーが 無い 人の 道（書いて 伝える・質問は 決まった 判定）。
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

async function setup(page: Page, voice: boolean, from?: string) {
  // 部屋を 最初に 描く 間（CI の 遅い 描画）は、押す 操作が 20秒を こえて 待つ ことが ある
  page.setDefaultTimeout(STEP_TIMEOUT);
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
    g.state.stages = {
      skillsheet: { cleared: true, clearedAt: "2027-04-01T09:00:00.000Z" },
      hajimete: { cleared: true, clearedAt: "2027-04-01T09:00:00.000Z" },
    };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto(`/stage/shiyosho?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(
    () => Boolean((window as unknown as { __quest?: unknown }).__quest),
    undefined,
    { timeout: 60_000 },
  );
  if (voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [], reply: "はい" };
    });
}

async function runTickets(page: Page, tag: string) {
  await expect(page.getByTestId("tickets")).toBeVisible();
  await page.getByTestId("ticket-row-12").click();
  await expect(page.getByTestId("ticket-detail")).toContainText("3-2");
  await page.screenshot({ path: `${SHOTS}/${tag}-tickets-01.png` });
  await page.getByTestId("ticket-input").fill("はい");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-miss")).toBeVisible();
  await page
    .getByTestId("ticket-input")
    .fill("ポイントの 計算を、仕様書の 3-2の とおりに、17時までに 作ります。");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-estimate")).toBeVisible();
  // 8時間は 17時に 間に合わない → 不正解
  await page.getByTestId("ticket-hours-8").click();
  await page.getByTestId("ticket-estimate-input").fill("むずかしいので、8時間 かかります。");
  await page.getByTestId("ticket-estimate-send").click();
  await expect(page.getByTestId("ticket-estimate-miss")).toContainText("不正解");
  await page.screenshot({ path: `${SHOTS}/${tag}-tickets-02-long.png` });
  await page.getByTestId("ticket-hours-4").click();
  await page.getByTestId("ticket-estimate-input").fill("決まりが 3つ あるので、4時間 かかります。");
  await page.getByTestId("ticket-estimate-send").click();
  await expect(page.getByTestId("tickets")).toHaveAttribute("data-phase", "done");
  await page.screenshot({ path: `${SHOTS}/${tag}-tickets-03-done.png` });
  await page.getByTestId("ticket-done").click();
  await page.waitForTimeout(300);
}

async function answerReadQuestions(page: Page) {
  const panel = page.getByTestId("shiryo");
  for (let i = 0; i < 6; i += 1) {
    if ((await panel.getAttribute("data-step")) !== "read") break;
    const q = page.getByTestId("shiryo-q");
    await q.locator('[data-testid^="shiryo-opt-"][data-correct="1"]').click();
    await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "true");
    await page.getByTestId("shiryo-next").click();
    await page.waitForTimeout(150);
  }
}

async function runShiryo(page: Page, mode: string, tag: string) {
  const panel = page.getByTestId("shiryo");
  if (mode.startsWith("pick")) {
    // 1日目と 同じ: 最新は 1.3
    await page.getByTestId("shiryo-file-v1-3").click();
    await page.getByTestId("shiryo-toc-3-2").click();
    await expect(panel).toHaveAttribute("data-step", "count");
    const expected: Record<string, number> = { mon450: 2, tue450: 4, wed180: 0 };
    for (let i = 0; i < 3; i += 1) {
      const id = (await page.getByTestId("shiryo-count").getAttribute("data-receipt")) ?? "";
      if (i === 0) {
        // 1回目は わざと ちがう 数
        await page.getByTestId("shiryo-count-input").fill("3");
        await page.getByTestId("shiryo-count-check").click();
        await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "false");
        await page.screenshot({ path: `${SHOTS}/${tag}-shiryo-count-ng.png` });
      }
      await page.getByTestId("shiryo-count-input").fill(String(expected[id]));
      await page.getByTestId("shiryo-count-check").click();
      await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "true");
      await page.screenshot({ path: `${SHOTS}/${tag}-shiryo-count-${id}.png` });
      await page.getByTestId("shiryo-next").click();
      await page.waitForTimeout(150);
    }
  } else if (mode.startsWith("find")) {
    await page.getByTestId("shiryo-toc-3-2").click();
    await expect(panel).toHaveAttribute("data-step", "none");
    await page.getByTestId("shiryo-toc-3-1").click();
    await page.screenshot({ path: `${SHOTS}/${tag}-shiryo-none.png` });
    await page.getByTestId("shiryo-none-yes").click();
    await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "false");
    await page.getByTestId("shiryo-none-no").click();
    await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "true");
  } else {
    // 1.4 が 増えて いる。1回目は わざと 1.3
    await page.getByTestId("shiryo-file-v1-3").click();
    await expect(page.getByTestId("shiryo-verdict")).toHaveAttribute("data-ok", "false");
    await page.getByTestId("shiryo-file-v1-4").click();
    await page.getByTestId("shiryo-toc-3-2").click();
    await expect(page.getByTestId("shiryo-added")).toContainText("はらった");
    await expect(panel).toHaveAttribute("data-step", "read");
    await page.screenshot({ path: `${SHOTS}/${tag}-shiryo-v14.png` });
    await answerReadQuestions(page);
    // 変えた 所に、質問した 自分の 名前が 出る
    await expect(panel).toHaveAttribute("data-step", "see");
    await expect(page.getByTestId("shiryo-body")).toContainText("ソク");
    await page.screenshot({ path: `${SHOTS}/${tag}-shiryo-v14-namae.png` });
    await page.getByTestId("shiryo-next").click();
  }
  await expect(panel).toHaveAttribute("data-step", "done");
  await page.getByTestId("shiryo-close").click();
  await page.waitForTimeout(300);
}

async function place(page: Page, ids: string[]) {
  for (const id of ids) await page.getByTestId(`kumitate-block-${id}`).click();
}

async function runKumitate(page: Page, mode: string, tag: string) {
  const panel = page.getByTestId("kumitate");
  await expect(panel).toHaveAttribute("data-mode", mode);
  if (mode === "build") {
    await page.getByTestId("kumitate-spec-toggle").click();
    await expect(page.getByTestId("kumitate-spec")).toContainText("200");
    // 1回目は わざと 順番を まちがえる（2を かけてから 小数を すてる）
    await place(page, ["waru", "kakeru", "suteru"]);
    await page.getByTestId("kumitate-run").click();
    await expect(page.getByTestId("kumitate-verdict")).toHaveAttribute("data-ok", "false");
    await expect(page.getByTestId("kumitate-row-tue300")).toHaveAttribute("data-result", "ng");
    await page.screenshot({ path: `${SHOTS}/${tag}-kumitate-build-red.png` });
    await page.getByTestId("kumitate-up-2").click();
    await page.getByTestId("kumitate-run").click();
    await expect(page.getByTestId("kumitate-verdict")).toHaveAttribute("data-ok", "true");
    await page.screenshot({ path: `${SHOTS}/${tag}-kumitate-build-green.png` });
  } else if (mode === "kizuku") {
    await page.getByTestId("kumitate-run").click();
    await expect(page.getByTestId("kumitate-unknown")).toBeVisible();
    await expect(page.getByTestId("kumitate-row-hangaku")).toHaveAttribute(
      "data-result",
      "unknown",
    );
    await page.screenshot({ path: `${SHOTS}/${tag}-kumitate-kizuku.png` });
  } else {
    // 足した ブロックが 後ろに ある → 赤 → いちばん 上に 上げる → 緑
    await place(page, ["harau"]);
    await page.getByTestId("kumitate-run").click();
    await expect(page.getByTestId("kumitate-verdict")).toHaveAttribute("data-ok", "false");
    await page.screenshot({ path: `${SHOTS}/${tag}-kumitate-fix-red.png` });
    for (const k of [3, 2, 1]) await page.getByTestId(`kumitate-up-${k}`).click();
    await page.getByTestId("kumitate-run").click();
    await expect(page.getByTestId("kumitate-verdict")).toHaveAttribute("data-ok", "true");
    await expect(page.getByTestId("kumitate-row-hangaku")).toHaveAttribute("data-result", "ok");
    await page.screenshot({ path: `${SHOTS}/${tag}-kumitate-fix-green.png` });
  }
  await page.getByTestId("kumitate-next").click();
  await page.waitForTimeout(300);
}

async function runPull(page: Page, tag: string) {
  await expect(page.getByTestId("pullreq")).toBeVisible();
  await expect(page.getByTestId("pr-no")).toHaveText("#13");
  await page.getByTestId("pr-line-3").click();
  await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("pr-line-2").click();
  await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("pr-question")).toContainText("火曜日");
  await page.getByTestId("pr-line-6").click();
  await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("pr-input").fill("はい");
  await page.getByTestId("pr-send").click();
  await expect(page.getByTestId("pr-miss")).toBeVisible();
  await page
    .getByTestId("pr-input")
    .fill("仕様書の 3-2の とおりに 作りました。確認 お願いします。");
  await page.getByTestId("pr-send").click();
  await expect(page.getByTestId("pr-approve")).toHaveAttribute("data-mine", "1");
  await page.screenshot({ path: `${SHOTS}/${tag}-pullreq-request.png` });
  await page.getByTestId("pr-approve").click();
  await expect(page.getByTestId("pr-state")).toHaveAttribute("data-state", "merged");
  await page.screenshot({ path: `${SHOTS}/${tag}-pullreq-merged.png` });
  await page.getByTestId("pr-done").click();
  await page.waitForTimeout(300);
}

async function runShitsumon(page: Page, tag: string) {
  await expect(page.getByTestId("shitsumon")).toHaveAttribute("data-spec", "1");
  await expect(page.getByTestId("shitsumon-found")).toBeVisible();
  // 1回目は 足りない（番号が 無い）
  await page.getByTestId("shitsumon-input-bango").fill("質問です。");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-fix")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/${tag}-shitsumon-fix.png` });
  await page.getByTestId("shitsumon-input-bango").fill("仕様書の 3-2に ついて 質問です。");
  await page.getByTestId("shitsumon-input-toki").fill("割引の 時の 計算が 書いて いません。");
  await page
    .getByTestId("shitsumon-input-kikitai")
    .fill("400円と 200円の、どちらの 金額で 数えますか。");
  // 案の 欄には、前に 考えた 自分の 案と 理由が 入って いる
  await expect(page.getByTestId("shitsumon-input-an")).toHaveValue(/もとの 値段.*レシート/);
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-reply")).toContainText("ありがとう");
  await page.screenshot({ path: `${SHOTS}/${tag}-shitsumon-reply.png` });
  await page.getByTestId("shitsumon-next").click();
  await page.waitForTimeout(300);
}

async function runTalk(page: Page, voice: boolean, tag: string) {
  if (!voice) {
    await expect(page.getByTestId("talk-write")).toBeVisible();
    await page.getByTestId("talk-write-input").fill("分かりません。");
    await page.getByTestId("talk-write-check").click();
    await expect(page.getByTestId("talk-write-retry")).toBeVisible();
    await page
      .getByTestId("talk-write-input")
      .fill("仕様書に 書いて いません。割引の 時、どう しますか。");
    await page.getByTestId("talk-write-check").click();
    await expect(page.getByTestId("talk-write-ok")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/${tag}-talk-ok.png` });
    await page.getByTestId("talk-write-next").click();
    await page.waitForTimeout(300);
    return;
  }
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: ["仕様書に書いていません。割引の時、どうしますか。"],
      reply: "はい",
    };
  });
  await page.getByTestId("talk-start").click();
  for (let i = 0; i < 40; i += 1) {
    await page.waitForTimeout(500);
    if (await page.getByTestId("talk-next").isVisible()) break;
    const mic = page.getByTestId("talk-mic");
    const ready =
      (await mic.isVisible()) && (await mic.isEnabled({ timeout: 1000 }).catch(() => false));
    if (ready) {
      await tapMic(mic);
      await page.waitForTimeout(300);
      await tapMic(mic);
      await page.waitForTimeout(900);
    }
  }
  await page.screenshot({ path: `${SHOTS}/${tag}-talk-done.png` });
  await page.getByTestId("talk-next").click();
  await page.waitForTimeout(300);
}

async function runStage(page: Page, voice: boolean) {
  const tag = voice ? "shiyosho" : "shiyosho-write";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, voice);

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const verdicts: string[] = [];
  const said: Record<string, string[]> = {
    riyuu: ["レシートと 同じですから。"],
    miseru: ["600円です。", "600円で、6ポイントです。"],
    hanashi: ["決まりです。", "200円から、1ポイントです。"],
  };
  const deadline = Date.now() + STAGE_TIME;
  const shot = async (name: string, wait = 1500) => {
    if (seen.has(name)) return;
    seen.add(name);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png` });
  };

  while (Date.now() < deadline) {
    if (await passTimeCardIfShown(page)) continue;
    const p = await play(page);
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      continue;
    }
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
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(500);
      if (p.panel.id === "ai") {
        await passAi(page, p.panel.mode!, `${SHOTS}/shiyosho`);
        continue;
      }
      if (key.startsWith("tsutaeru:ai-")) {
        await passAiTell(page, p.panel.mode!, `${SHOTS}/shiyosho`);
        continue;
      }
      const mode = p.panel.mode ?? "";
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-zz-certificate.png` });
        expect(panels).toEqual([
          "tickets:neon-12",
          "shiryo:pick,find:3-2,count:3-2",
          "tsutaeru:ai-neon",
          "kumitate:build",
          "pullreq:neon-point",
          "kumitate:kizuku",
          "shiryo:find:3-2,none:waribiki",
          "talk:waribiki-sodan",
          "hanasu:riyuu",
          "shitsumon:neon-waribiki",
          "shiryo:ver:1.4,pick,find:3-2,read:3-2,see:7",
          "kumitate:fix",
          "wrap-report:shiyosho-day",
          "neon:erabu",
          "neon:toosu:a",
          "hanasu:miseru",
          "neon:toosu:b",
          "neon:toosu:c",
          "neon:toosu:han",
          "hanasu:hanashi",
          "certificate:",
        ]);
        expect(tips).toEqual(["shiyosho-naze", "kimenai"]);
        expect(verdicts).toEqual([]);
        const game = await page.evaluate(() =>
          JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}"),
        );
        expect(game.state.stages.shiyosho.cleared).toBe(true);
        const sent = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
          item_id: string;
          result: string;
        }[];
        const ids = sent.map((r) => `${r.item_id}:${r.result}`);
        expect(ids).toContain("kumitate:build:run:ng");
        expect(ids).toContain("kumitate:build:run:ok");
        expect(ids).toContain("kumitate:fix:run:ok");
        expect(ids.filter((x) => x.startsWith("shitsumon:neon-waribiki:ask-")).length).toBe(8);
        if (!voice)
          expect(ids.filter((x) => x.startsWith("talkwrite:waribiki-sodan"))).toEqual([
            "talkwrite:waribiki-sodan:text:ng",
            "talkwrite:waribiki-sodan:text:ok",
          ]);
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id === "hanasu") {
        await passHanasu(page, p.panel.mode ?? "", said, shot);
        continue;
      }
      if (p.panel.id === "neon") {
        await passNeon(page, p.panel.mode ?? "", shot);
        continue;
      }
      if (p.panel.id === "tickets") await runTickets(page, tag);
      else if (p.panel.id === "shiryo") await runShiryo(page, mode, tag);
      else if (p.panel.id === "kumitate") await runKumitate(page, mode, tag);
      else if (p.panel.id === "pullreq") await runPull(page, tag);
      else if (p.panel.id === "shitsumon") await runShitsumon(page, tag);
      else if (p.panel.id === "talk") await runTalk(page, voice, tag);
      else if (p.panel.id === "wrap-report") {
        await page.getByTestId("wrap-choose-one").click();
        await page
          .getByTestId("wrap-one-input")
          .fill("今日は 仕様書の 3-2で ポイントの 計算を 作りました。");
        await page.getByTestId("wrap-send").click();
        await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
        await page.screenshot({ path: `${SHOTS}/${tag}-wrap-report.png` });
        await page.getByTestId("wrap-next").click();
        await page.waitForTimeout(300);
      } else throw new Error(`知らない 画面: ${key}`);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await shot(`tip-${p.tip}`, 250);
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      // 2つの 数え方（どちらを 選んでも よい）。400円の 方を 選ぶ
      await shot("choice-an", 2000);
      await page.getByTestId("choice-0").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.verdict) {
      const v = `${p.verdict.ok ? "ok" : "ng"}:${p.verdict.text}`;
      if (verdicts.at(-1) !== v) verdicts.push(v);
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.line) {
      if (!seen.has(`sec-${p.sectionId}`)) await shot(`sec-${p.sectionId}`);
      // 2つの 店で ポイントが 合わない モニター（自分で 決めた 時）・直した あと
      if (p.line.text.includes("店")) await shot(`shops-${p.sectionId}`, 1200);
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      await shot(`wait-${p.waitingFor.replace(":", "-")}`, 1500);
      await quest(page, "emit", p.waitingFor);
      if (p.waitingFor === "click:door") await shot("door-open", 1500);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("SES 仕様書の とおりに 作る を 声の 会話で 通す", async ({ page }) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  await runStage(page, true);
});

test("SES 仕様書の とおりに 作る を キーが 無い 人の 道（書いて 伝える）で 通す", async ({
  page,
}) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  await runStage(page, false);
});

test("SES 仕様書の とおりに 作る を 場面4から 始めても、部屋の 中で 続きが できる", async ({
  page,
}) => {
  test.setTimeout(9 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, false, "s04-kizuku");
  // 部屋の 読みこみ・ことばの 画面・セリフまで 全部で、CI では 60秒を こえる ことが ある
  const deadline = Date.now() + 150 * 1000;
  let p = await play(page);
  while (Date.now() < deadline) {
    p = await play(page);
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      continue;
    }
    if (p.wordPreview) {
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    if (p.panel?.id === "kumitate") break;
    if (p.line) await quest(page, "advance");
    if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    await page.waitForTimeout(200);
  }
  expect(p.scene).toBe("neon-office");
  expect(p.sectionId).toBe("s04-kizuku");
  expect(p.panel?.mode).toBe("kizuku");
  await page.screenshot({ path: `${SHOTS}/shiyosho-from-s04.png` });
  expect(errors).toEqual([]);
});

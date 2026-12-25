import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  STAGE_TEST_TIMEOUT,
  STAGE_TIME,
  STEP_TIMEOUT,
  passAi,
  passAiTell,
  passListening,
  passWordPreview,
} from "./helpers";
import { atStep, quiz, rescue, show, sort, write } from "./marine-common";
import { komaruSort, komaruTyped } from "./komaru-common";

/**
 * 仕事「受託：要件定義」の 前半（docs/design/19_案件の構成.md §18）と 後半（§19）を 1本で 通す。Gemini の キーは 無い（決まりで 判定する）。
 * パン屋の 悩みを 聞く（書いて 確かめる。1回目は 足りない）→ ヘンディさん → メールを 読む → 言葉の 説明（1回目は 形が ちがう・2段目の ヒントで メールが 光る・意味が ちがう）→
 * NMチャット → ルールの 読む 確認 5問（1問目は まちがえる）→ 3D の 事務所で 計算（A は 1回目 まちがえる・B は 夜・C・D）→
 * 15分ごとの 表 → 確かめる 質問（1回目は 質問の 形で ない）→ 上級（E・F）→ 夜の 入口の スタッフ → Excel の 画面 →
 * 会社サイトを 調べる → 気づいた こと と 質問（1回目は 短い・質問の 形で ない）→
 * 金曜の 練習（ヘンディさんが 森本さんの 役 → だれに 聞くかで 分ける → 沢田部長に もう 1回。docs/design/24 §11）→
 * 後半: スライド → 森本さんに 質問（書いて 聞く。2枚は ヘンディさんが 聞く）→ 流れの 図 → 議事録 → 要求を 要件に →
 * 4つに 分ける（全部「必ず」は 不正解）→ 目的・予算 → メール → 合意の 印 → 報告 → 修了証。答えの 記録も 見る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: unknown;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  dream: unknown[] | null;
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

/** ふりがな（rt）を のぞいた 字。 */
const plain = (page: Page, testid: string) =>
  page
    .getByTestId(testid)
    .first()
    .evaluate((el) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.querySelectorAll("rt, rp").forEach((x) => x.remove());
      return (c.textContent ?? "").replace(/\s+/g, "");
    });
const expectText = (page: Page, testid: string, text: string) =>
  expect.poll(() => plain(page, testid), { timeout: 20_000 }).toContain(text.replace(/\s+/g, ""));

async function open(page: Page) {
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
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  page.setDefaultTimeout(STEP_TIMEOUT);
  await page.goto("/stage/youken?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 💡 を 押して、次の 段を 出す（押せる まで 待つ）。 */
async function hint(page: Page, level: number) {
  const ladder = page.getByTestId("hint-ladder");
  await expect(ladder).toHaveAttribute("data-level", String(level - 1));
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await page.getByTestId("hint-ladder-btn").click();
  await expect(ladder).toHaveAttribute("data-level", String(level));
}

const panel = (page: Page, mode: string) =>
  expect(page.getByTestId("youken")).toHaveAttribute("data-mode", mode);

async function mail(page: Page) {
  await panel(page, "mail");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-mail-1.png` });
  await page.getByTestId("youken-word-shift").click();
  await page.getByTestId("youken-kotoba-input").fill("シフトは 大事");
  await page.getByTestId("youken-check").click();
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "youken-verdict", "形で書きましょう");
  await hint(page, 1);
  await hint(page, 2);
  await expect(page.locator('[data-hint-target="youken-mail"][data-hint-on="1"]')).toHaveCount(1);
  await page.screenshot({ path: `${SHOTS}/youken-mail-2-ng-hint.png` });
  await page.getByTestId("youken-kotoba-input").fill("シフトは、会社の ことです。");
  await page.getByTestId("youken-check").click();
  await expectText(page, "youken-verdict", "意味が少しちがいます");
  await page
    .getByTestId("youken-kotoba-input")
    .fill("シフトは、働く 日と 時間の 予定の ことです。");
  await page.getByTestId("youken-check").click();
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("youken-word-shukei").click();
  await page
    .getByTestId("youken-kotoba-input")
    .fill("集計は、数字を 全部 足して まとめる ことです。");
  await page.getByTestId("youken-check").click();
  await expectText(page, "youken-lead", "説明できました");
  await page.screenshot({ path: `${SHOTS}/youken-mail-3-ok.png` });
  await page.getByTestId("youken-next").click();
}

async function rule(page: Page) {
  await panel(page, "rule");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-rule-1.png` });
  // 1問目は まちがえる（9時間）
  await page.getByTestId("youken-option-1").click();
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "youken-verdict", "不正解");
  for (let i = 0; i < 5; i++) {
    await page.getByTestId("youken-option-0").click();
    await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "true");
    await page.getByTestId("youken-next").click();
  }
  await expectText(page, "youken-lead", "5問できました");
  await page.getByTestId("youken-next").click();
}

async function fillPerson(page: Page, vals: Record<string, string>) {
  for (const [id, v] of Object.entries(vals)) await page.getByTestId(`youken-in-${id}`).fill(v);
  await page.getByTestId("youken-check").click();
}

async function keisan(page: Page) {
  await panel(page, "keisan");
  const k = page.getByTestId("youken-keisan");
  await expect(k).toHaveAttribute("data-stage", "a");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-keisan-1.png` });
  // A: 1回目は 休けいを 引かない（9時間）
  await fillPerson(page, { "work-h": "9", "work-m": "0", yen: "10800" });
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "youken-verdict", "休けいの1時間を引きましょう");
  await expect(page.getByTestId("youken-field-work")).toHaveAttribute("data-ok", "false");
  await fillPerson(page, { "work-h": "８", "work-m": "", yen: "9,600" });
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("youken-next").click();
  // B: 夜の 人（日を またぐ）
  await expect(k).toHaveAttribute("data-stage", "b");
  await page.screenshot({ path: `${SHOTS}/youken-keisan-2-night.png` });
  await fillPerson(page, {
    "futsu-h": "2",
    "futsu-m": "0",
    "shinya-h": "6",
    "shinya-m": "0",
    yen: "11400",
  });
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "c");
  await fillPerson(page, { "work-h": "7", "work-m": "55", yen: "9500" });
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "d");
  await fillPerson(page, { "work-h": "8", "work-m": "10", yen: "9850円" });
  await page.getByTestId("youken-next").click();
  // 15分ごとに まとめた 表
  await expect(k).toHaveAttribute("data-stage", "matome");
  await expectText(page, "youken-matome", "9,300円");
  await expectText(page, "youken-matome", "9,850円");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/youken-keisan-3-matome.png` });
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "ask");
  await page.getByTestId("youken-ask-input").fill("分を 数えます。");
  await page.getByTestId("youken-check").click();
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("youken-ask-input").fill("働いた 分は、1分ずつ 数えますか。");
  await page.getByTestId("youken-check").click();
  await expect(k).toHaveAttribute("data-stage", "end");
  // 上級（E・F）
  await page.getByTestId("youken-more").click();
  await expect(k).toHaveAttribute("data-stage", "e");
  await fillPerson(page, { "work-h": "9", "work-m": "0", yen: "11100" });
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "f");
  await page.screenshot({ path: `${SHOTS}/youken-keisan-4-week.png` });
  await fillPerson(page, { "work-h": "48", "work-m": "0", yen: "60000" });
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "end");
  await expect(page.getByTestId("youken-more")).toHaveCount(0);
  await page.getByTestId("youken-close").click();
}

async function research(page: Page) {
  await expect(page.getByTestId("research")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-research-1.png` });
  await page.getByTestId("research-block-what").click();
  await expect(page.getByTestId("research-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("research-block-staff").click();
  await expect(page.getByTestId("research")).toHaveAttribute("data-step", "1");
  await page.getByTestId("research-page-faq").click();
  await page.getByTestId("research-block-faq-shift").click();
  await expect(page.getByTestId("research")).toHaveAttribute("data-step", "2");
  await page.getByTestId("research-page-boshu").click();
  await page.getByTestId("research-block-night").click();
  await expect(page.getByTestId("research")).toHaveAttribute("data-step", "3");
  await page.getByTestId("research-none").click();
  await expect(page.getByTestId("research-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/youken-research-2-done.png` });
  await page.getByTestId("research-close").click();
}

async function memo(page: Page) {
  await panel(page, "memo");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-memo-1.png` });
  const kizuki = ["夜も 働く 人が います。", "Excelが 4つ あります。", "夜"];
  for (let i = 0; i < 3; i++) await page.getByTestId(`youken-memo-in-kizuki-${i}`).fill(kizuki[i]!);
  const asks: Record<string, string> = {
    nagare: "シフトは、だれが Excelに 入れますか。",
    komaru: "月末の 確認は、何日 かかりますか。",
    hoshii: "スタッフが スマホで 時間を 入れたいですか。",
    dare: "だれが システムを 使いますか。",
    yosan: "予算は いくらです。",
  };
  for (const [id, v] of Object.entries(asks))
    await page.getByTestId(`youken-memo-in-${id}`).fill(v);
  await page.getByTestId("youken-check").click();
  await expect(page.getByTestId("youken-memo-kizuki-2")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("youken-memo-yosan")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("youken-memo-nagare")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/youken-memo-2-ng.png` });
  await page.getByTestId("youken-memo-in-kizuki-2").fill("1日に 2つの 場所で 働く 人が います。");
  await page.getByTestId("youken-memo-in-yosan").fill("予算は いくらですか。");
  await page.getByTestId("youken-check").click();
  await expectText(page, "youken-lead", "書けました");
  await page.screenshot({ path: `${SHOTS}/youken-memo-3-ok.png` });
  await page.getByTestId("youken-next").click();
}

// ── 後半（§19） ──
const S = (n: string) => `${SHOTS}/youken-${n}.png`;

async function meeting(page: Page) {
  await expect(page.getByTestId("meeting-tips")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: S("meeting-1-tips") });
  await page.getByTestId("meeting-lesson-go").click();
  for (let i = 0; i < 3; i += 1) {
    const text = await plain(page, "meeting-quiz-text");
    const good = text.includes("だれが作りますか");
    await page.getByTestId(`meeting-quiz-${good ? "good" : "bad"}`).click();
    await expect(page.getByTestId("meeting-quiz-verdict")).toHaveAttribute("data-ok", "true");
    await page.getByTestId("meeting-quiz-next").click();
  }
  await expect(page.getByTestId("meeting-panel")).toContainText("森本");
  // 準備で 書いた「聞く こと」が 手もとに ある
  await expectText(page, "meeting-memo", "予算はいくらですか");
  // だれに 聞くかの 札（練習で 分けた とおり。予算だけ 沢田部長）
  await expect(page.getByTestId("meeting-memo-to-sawada")).toHaveCount(1);
  await expect(page.getByTestId("meeting-memo-to-morimoto")).toHaveCount(4);
  await page.getByTestId("meeting-typed-start").click();
  await page.screenshot({ path: S("meeting-2-start") });
  const asks = [
    "シフト表は、だれが 作りますか。",
    "14分は、どう 数えますか。",
    "いちばん 困って いる ことは 何ですか。",
    "予算は いくらですか。",
    "沢田部長、いつから 使いますか。",
    "時給は、だれが 見て いいですか。",
    "夜の 勤務は、どの 日に 入れますか。",
    "古い 数字は 移しますか。",
  ];
  for (const [i, q] of asks.entries()) {
    await page.getByTestId("meeting-question").fill(q);
    await page.getByTestId("meeting-send").click();
    // 名前を 呼んで 聞いた 回は、ほめる 一言が 1つ 多い
    await expect(page.getByTestId("meeting-feedback")).toHaveCount(i + (i >= 4 ? 2 : 1));
    await page.waitForTimeout(400);
    if (i === 1) await expectText(page, "meeting-log", "社内で確かめて");
    if (i === 3) await expectText(page, "meeting-log", "部長の沢田がお答えします");
    if (i === 4) await expectText(page, "meeting-log", "名前を呼んで聞けました");
    if (i === 4) await page.screenshot({ path: S("meeting-3-asked") });
  }
  await page.getByTestId("meeting-show-result").click();
  // 聞けなかった 2枚は、ヘンディさんが 聞いて くれる
  await expect(page.getByTestId("meeting-helped")).toHaveAttribute("data-missed", "hoshii,dare");
  await page.waitForTimeout(400);
  await page.screenshot({ path: S("meeting-4-result") });
  await page.getByTestId("meeting-next").click();
}

async function minutes(page: Page) {
  await expect(page.getByTestId("minutes")).toBeVisible();
  await expect(page.getByTestId("minutes")).not.toContainText("%client%");
  await page.waitForTimeout(400);
  await page.screenshot({ path: S("minutes-1") });
  await page
    .getByTestId("minutes-input-decided")
    .fill("予算は 3,000,000円までです。12月 1日から 使います。");
  await page.getByTestId("minutes-input-open").fill("分の 数え方は、まだ 決まって いません。");
  await page.getByTestId("minutes-input-next").fill("今日 議事録を 送ります。");
  await page.getByTestId("minutes-send").click();
  await expect(page.getByTestId("minutes-item-next")).toHaveAttribute("data-status", "partial");
  await page.screenshot({ path: S("minutes-2-ng") });
  await page
    .getByTestId("minutes-input-next")
    .fill("今日 議事録を 送ります。来週、森本さんの 返事を 待ちます。");
  await page.getByTestId("minutes-send").click();
  await expect(page.getByTestId("minutes-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("minutes-next").click();
}

async function marinePanel(page: Page, mode: string) {
  await expect(page.getByTestId("marine")).toHaveAttribute("data-mode", mode);
  await expect(page.getByTestId("marine")).not.toContainText("%client%");
  if (mode === "nagare") {
    // 聞いて 書いた 物が 資料に なる（書けなかった 所は 箱の まま。▶で もう 一度 聞ける）
    await expect(page.getByTestId("marine-kiki-line-0")).not.toHaveAttribute("data-revealed", "0");
    await page.getByTestId("marine-kiki-play-3").click();
    await sort(page, "nagare", "nagare", { shonin: "kanri" }, S("nagare").replace(".png", ""));
    await quiz(page, "nagare", "tema", 1, S("nagare-4-tema"));
    await show(page, "nagare", "card", S("nagare-5-card"));
  } else if (mode === "youken") {
    await show(page, "youken", "mihon", S("youken-1-mihon"));
    await quiz(page, "youken", "hitotsu", 0);
    await quiz(page, "youken", "yukyu");
    await rescue(page, "youken", "shukei", "集計を 速く したい", S("youken-2-model"));
    await atStep(page, "youken", "wakeru");
    // 全部「必ず」に 入れると、ヘンディさんが 予算の ことを 聞く
    const cards = await page
      .locator('[data-testid^="marine-card-"]')
      .evaluateAll((xs) => xs.map((x) => x.getAttribute("data-testid")!));
    for (const c of cards) {
      await page.getByTestId(c).click();
      await page.getByTestId("marine-col-must").click({ position: { x: 20, y: 16 } });
    }
    await page.getByTestId("marine-check").click();
    await expectText(page, "marine-verdict", "全部必ずだと、予算に入りますか。");
    await page.screenshot({ path: S("youken-3-all-must") });
    await sort(page, "youken", "wakeru", {}, S("youken-4-wakeru").replace(".png", ""));
  } else if (mode === "goui") {
    await write(
      page,
      "goui",
      "mokuteki",
      "写す 手間を なくして、シフトと 実績を 1つに する。",
      "会社を 大きく する",
      S("goui-1-ng"),
    );
    await sort(page, "goui", "mamoru", { hayai: "kyuyo" }, S("goui-1b-mamoru").replace(".png", ""));
    await quiz(page, "goui", "kimari", 0);
    await atStep(page, "goui", "ichimai");
    await expectText(page, "marine-mokuteki", "写す手間をなくして");
    await expectText(page, "marine-mamoru", "時給は、ほかのスタッフに見せない");
    await show(page, "goui", "ichimai", S("goui-2-ichimai"));
  } else {
    await atStep(page, "goui-in", "in");
    await expect(page.getByTestId("marine-goui")).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: S("goui-3-in") });
    await page.getByTestId("marine-next").click();
  }
}

async function yokenMail(page: Page) {
  await expect(page.getByTestId("mail")).not.toContainText("%client%");
  await page.getByTestId("mail-input-subject").fill("要件定義書の ご確認");
  await page.getByTestId("mail-input-atena").fill("森本さん");
  await page
    .getByTestId("mail-input-yotei")
    .fill("要件定義書を お送りします。合って いるか、確認を お願いします。");
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "false");
  await page.screenshot({ path: S("mail-yoken-1-ng") });
  await page.getByTestId("mail-input-atena").fill("森本様");
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "true");
  await expectText(page, "mail-reply", "これでよいです");
  await page.screenshot({ path: S("mail-yoken-2-reply") });
  await page.getByTestId("mail-next").click();
}

async function report(page: Page) {
  await page.getByTestId("wrap-choose-one").click();
  await page.getByTestId("wrap-one-input").fill("お客さまと 要件を 決めました。");
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: S("report") });
  await page.getByTestId("wrap-next").click();
}

test("受託：要件定義を 最初から 最後まで 通す（キー なし）", async ({ page }) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);

  const seen = new Set<string>();
  const panels: string[] = [];
  const waits: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  const deadline = Date.now() + STAGE_TIME;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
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
      switch (key) {
        case "certificate:": {
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.screenshot({ path: `${SHOTS}/youken-zz-certificate.png` });
          expect(panels).toEqual([
            "listening-lines:panya-nayami",
            "talk:panya-kakunin",
            "youken:mail",
            "nmchat:mg-project",
            "youken:rule",
            "youken:keisan",
            "research:mg",
            "youken:memo",
            "talk:mtg-renshu",
            "marine:dare",
            "talk:mtg-renshu-mou",
            "meeting:mg-kickoff",
            "listening-lines:mg-shigoto",
            "marine:nagare",
            "ai:youken-matome",
            "tsutaeru:ai-youken",
            "minutes:mg-kickoff",
            "marine:youken",
            "marine:goui",
            "mail:mg-yoken",
            "marine:goui-in",
            "wrap-report:youken-day",
            "certificate:",
          ]);
          expect(waits).toEqual([
            "click:tenshu",
            "click:hendy",
            "click:my-desk",
            "click:my-desk",
            "click:mg-timecard",
            "click:mg-staff",
            "click:mg-excel",
            "click:mg-desk",
            "click:my-seat",
            "click:board",
            "click:hendy",
            "click:page-screen",
            "click:my-desk",
            "click:hendy",
          ]);
          expect(tips).toEqual(["giji-tanaka"]);
          expect(wrongChoice.size).toBe(2);
          // 先生の 画面へ 送る 答えの 記録（10秒に 1回 まとめて 送る）
          await page.waitForTimeout(11000);
          if (p.panel.id === "ai") {
            await passAi(page, p.panel.mode!, `${SHOTS}/youken`);
            continue;
          }
          if (key.startsWith("tsutaeru:ai-")) {
            await passAiTell(page, p.panel.mode!, `${SHOTS}/youken`);
            continue;
          }
          const rows = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
            kind: string;
            item_id: string;
            answer: string;
            result: string;
          }[];
          const of = (id: string) => rows.filter((r) => r.item_id === id).map((r) => r.result);
          expect(of("youken:kotoba:shift")).toEqual(["ng", "part", "ok"]);
          expect(of("youken:kotoba:shukei")).toEqual(["ok"]);
          expect(of("youken:rule:work")).toEqual(["ng", "ok"]);
          expect(of("youken:keisan:a:work")).toEqual(["ng", "ok"]);
          expect(of("youken:keisan:b:shinya")).toEqual(["ok"]);
          expect(of("youken:keisan:f:yen")).toEqual(["ok"]);
          expect(of("youken:keisan:shitsumon")).toEqual(["ng", "ok"]);
          expect(of("research:mg:q-yosan")).toEqual(["ok"]);
          expect(of("youken:memo:kizuki-3")).toEqual(["ng", "ok"]);
          expect(of("youken:memo:yosan")).toEqual(["part", "ok"]);
          expect(
            rows.find((r) => r.item_id === "youken:keisan:shitsumon" && r.result === "ok")?.answer,
          ).toBe("働いた 分は、1分ずつ 数えますか。");
          expect(of("listen:panya-nayami:all")).toEqual(["ok"]);
          expect(of("listen:mg-shigoto:all")).toEqual(["part"]);
          expect(of("listen:mg-shigoto:question:1")).toEqual(["ng"]);
          expect(of("listen:mg-shigoto:action:0")).toEqual(["ng"]);
          expect(of("marine:nagare:nagare")).toEqual(["ng", "ok"]);
          expect(of("marine:dare:dare")).toEqual(["ng", "ok"]);
          expect(of("marine:youken:shukei")).toEqual(["ng", "ng", "ng"]);
          expect(of("marine:youken:wakeru")).toEqual(["ng", "ok"]);
          expect(of("marine:goui:mokuteki")).toEqual(["ng", "ok"]);
          expect(of("mail:mg-yoken:atena")).toEqual(["ng", "ok"]);
          // 要件定義書は 端末に 残る（見積もりの ステージが 読む）
          const juta = await page.evaluate(() =>
            JSON.parse(localStorage.getItem("nexmax-it-quest:marine") ?? "{}"),
          );
          expect(juta.state.got).toEqual(["youkyu", "yoken", "agreed"]);
          expect(juta.state.texts["goui:mokuteki"]).toContain("写す 手間を なくして");
          // 書いた 物は 端末に 残る（後半の ミーティングで 読む）
          const saved = await page.evaluate(() =>
            localStorage.getItem("nexmax-it-quest:youken-memo"),
          );
          expect(saved).toContain("1分ずつ");
          expect(saved).toContain("予算は いくらですか。");
          expect(errors).toEqual([]);
          return;
        }
        case "youken:mail":
          await mail(page);
          break;
        case "nmchat:mg-project":
          await expect(page.getByTestId("nmchat")).toBeVisible();
          await expect(page.getByTestId("nmchat")).toContainText("#mg-project を");
          await page.getByTestId("channel-mg-project").click();
          await expect(page.getByTestId("nmchat")).toContainText("ヘンディさん");
          await expect(page.getByTestId("nmchat")).not.toContainText("%client%");
          await page.screenshot({ path: `${SHOTS}/youken-nmchat.png` });
          await page.getByTestId("nmchat-close").click();
          break;
        case "youken:rule":
          await rule(page);
          break;
        case "youken:keisan":
          await keisan(page);
          break;
        case "research:mg":
          await research(page);
          break;
        case "youken:memo":
          await memo(page);
          break;
        case "talk:panya-kakunin":
          // 1回目は、何に 困って いるかも 知りたい ことも 無い
          await page.getByTestId("talk-write-input").fill("パンを たくさん 作ります。");
          await page.getByTestId("talk-write-check").click();
          await expect(page.getByTestId("talk-write-retry")).toBeVisible();
          await page
            .getByTestId("talk-write-input")
            .fill("何個 売れるか 分からなくて 困って いて、作る 数が 知りたいんですね。");
          await page.getByTestId("talk-write-check").click();
          await expect(page.getByTestId("talk-write-ok")).toBeVisible();
          await page.screenshot({ path: S("panya-kakunin") });
          await page.getByTestId("talk-write-next").click();
          break;
        case "talk:mtg-renshu":
        case "talk:mtg-renshu-mou":
          await komaruTyped(page, p.panel.mode!, (n) => page.screenshot({ path: S(n) }));
          break;
        case "marine:dare":
          // 自分が 書いた 質問の カード
          await expectText(page, "marine-card-nagare", "シフトは、だれがExcelに入れますか");
          await komaruSort(page, "dare", S("dare").replace(".png", ""));
          break;
        case "meeting:mg-kickoff":
          await meeting(page);
          break;
        case "minutes:mg-kickoff":
          await minutes(page);
          break;
        case "mail:mg-yoken":
          await yokenMail(page);
          break;
        case "wrap-report:youken-day":
          await report(page);
          break;
        case "listening-lines:mg-shigoto":
          await passListening(page, "mg-shigoto", {
            shots: S("kiku").replace(".png", ""),
            half: true,
            wrong: 1,
            wrongAction: 0,
          });
          break;
        case "listening-lines:panya-nayami":
          await passListening(page, "panya-nayami", {
            shots: S("panya").replace(".png", ""),
            wrong: 0,
          });
          break;
        case "marine:nagare":
        case "marine:youken":
        case "marine:goui":
        case "marine:goui-in":
          await marinePanel(page, p.panel.mode!);
          break;
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      tips.push(p.tip);
      await page.waitForTimeout(300);
      await page.screenshot({ path: S(`tip-${p.tip}`) });
      await page.getByTestId("tip-close").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      const wrong = !wrongChoice.has(key);
      wrongChoice.add(key);
      await page.getByTestId(`choice-${wrong ? 0 : p.choice.options.length - 1}`).click();
      await page.waitForTimeout(500);
      if (wrong) await expect(page.getByText("不正解").first()).toBeVisible();
      continue;
    }
    // 時間の 画面（金曜の 練習に 進む 所）
    if (p.dream) {
      await page.waitForTimeout(300);
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/youken-stage-${p.sectionId}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}-${p.sectionId}`)) {
        seen.add(`wait-${w}-${p.sectionId}`);
        waits.push(w);
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/youken-wait-${p.sectionId}-${w.replace(":", "-")}.png`,
        });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

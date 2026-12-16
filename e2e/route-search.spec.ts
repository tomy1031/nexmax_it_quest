import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 前の 日の 夜に 地図の 画面（Nexmax Map）で 行き方を 調べる（ステージ1の s00-yoru。docs/design/21_行き方を調べる.md）。
 * - 間に 合う 時間（8:00）を 選ぶ → 次の 日の 会場は そのまま（時計は 8:40。だれも ふり向かない）
 * - おそい 時間（8:30）を 選ぶ → 会場で みんなが ふり向く → ヘンディさん「次は 何時に 家を 出ますか。」→ 答えて 今の 流れ（ヘンディさんに あいさつ）へ
 * 3D の クリックは window.__quest.emit で 合図を 送る（stage1.spec.ts と 同じ）。画面の 部品は 本物を 押す。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { who: string; text: string } | null;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  tip: string | null;
  focus: string | null;
  timeCard: unknown;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const advance = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __quest: { advance: () => void } }).__quest.advance(),
  );

async function setup(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          stages: {},
          words: {},
          whys: [],
          inventory: [],
          icocaBalance: 0,
          memo: "",
          tipsSeen: [],
          reportText: "",
        },
        version: 7,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: {
          sound: false,
          furigana: true,
          quality: "low",
          qualityChosen: true,
          qualityAuto: true,
          textScale: 1,
          geminiKey: "",
          geminiOk: false,
        },
        version: 1,
      }),
    );
  });
}

/** ふりがな（rt）を のぞいた 見える 字（空白なし）。 */
const plain = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    c.querySelectorAll("rt, rp").forEach((x) => x.remove());
    return (c.textContent ?? "").replace(/\s/g, "");
  });

/** 予告・ことば チェック・豆知識を 閉じる（出て いなければ false）。 */
async function closeCards(page: Page, p: Play): Promise<boolean> {
  if (p.wordPreview) {
    await page.getByTestId("word-preview-go").click();
    return true;
  }
  if (p.wordCheck) {
    for (let i = 0; i < p.wordCheck.length; i++) {
      await page.locator('[data-testid^="word-check-option-"]').first().click();
      await page.getByTestId("word-check-next").click();
    }
    await page.getByTestId("word-check-done").click();
    return true;
  }
  if (p.tip) {
    await page.getByTestId("tip-close").click();
    return true;
  }
  return false;
}

/** 夜の 場面を 通す。地図では 1回 まちがえてから 正しい 駅を 押し、leave の 時間に 決める。 */
async function nightScene(page: Page, leave: "800" | "830") {
  await page.goto("/stage/stage1?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  const deadline = Date.now() + 4 * 60 * 1000;
  let shot = false;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.sectionId === "s01-wake") return;
    if (await closeCards(page, p)) continue;
    if (p.panel?.id === "nmchat") {
      await page.getByTestId("channel-onboarding").click();
      await expect(page.getByTestId("nmchat")).toBeVisible();
      expect(await plain(page, "nmchat")).toContain("15分前に来てくださいね");
      await page.screenshot({ path: `${SHOTS}/route-nmchat-night.png` });
      await page.getByTestId("nmchat-close").click();
      continue;
    }
    if (p.panel?.id === "route-search") {
      await expect(page.getByTestId("route-panel")).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/route-1-start.png` });
      // ① どの 駅で 乗りますか？（まちがえる → 不正解 → 天王寺）
      await page.getByTestId("route-pin-hommachi").click();
      await expect(page.getByTestId("route-verdict")).toHaveAttribute("data-ok", "0");
      expect(await plain(page, "route-verdict")).toContain("不正解");
      await page.screenshot({ path: `${SHOTS}/route-2-wrong.png` });
      await page.getByTestId("route-pin-tennoji").click();
      await expect(page.getByTestId("route-verdict")).toHaveAttribute("data-ok", "1");
      // ② どこで 乗りかえますか？
      await expect(page.getByTestId("route-verdict")).toHaveCount(0, { timeout: 4000 });
      await page.getByTestId("route-pin-hommachi").click();
      await expect(page.getByTestId("route-verdict")).toHaveAttribute("data-ok", "1");
      // ③ 何時に 家を 出ますか？（時間を 押すと、電車と 着く 時間が 出る）
      await expect(page.getByTestId("route-decide")).toBeVisible({ timeout: 4000 });
      await expect(page.getByTestId("route-decide")).toBeDisabled();
      await page.getByTestId("route-leave-830").click();
      await expect(page.getByTestId("route-arrive")).toHaveText("9:08");
      await page.getByTestId("route-leave-800").click();
      await expect(page.getByTestId("route-arrive")).toHaveText("8:40");
      await expect(page.getByTestId("route-card")).toContainText("8:13");
      await page.screenshot({ path: `${SHOTS}/route-3-time.png` });
      await page.getByTestId(`route-leave-${leave}`).click();
      await page.getByTestId("route-decide").click();
      await expect(page.getByTestId("route-summary")).toBeVisible();
      // その 場では 正解・不正解を 出さない（次の 日の 会場で 分かる）
      expect(await plain(page, "route-summary")).not.toContain("不正解");
      await page.screenshot({ path: `${SHOTS}/route-4-plan-${leave}.png` });
      await page.getByTestId("route-close").click();
      continue;
    }
    // 日付と 時間の 札（はじめの「3月31日 夜 9時」）
    if (p.timeCard) {
      await advance(page);
      continue;
    }
    if (p.focus === "door-note" && p.line && !shot) {
      shot = true;
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${SHOTS}/route-5-door-note.png` });
    }
    if (p.line) {
      await advance(page);
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      await page.evaluate(
        (w) => (window as unknown as { __quest: { emit: (x: string) => void } }).__quest.emit(w),
        p.waitingFor,
      );
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ: 夜の 場面");
}

/** 入社式の 会場（s15-hall）から 始めて、ヘンディさんに あいさつする 目当て（click:hendy）まで 進める。 */
async function toHall(
  page: Page,
  onLine: (p: Play) => Promise<void>,
  onChoice: (p: Play) => Promise<void>,
) {
  await page.goto("/stage/stage1?fast=1&from=s15-hall");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  const deadline = Date.now() + 3 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.waitingFor === "click:hendy") return;
    if (await closeCards(page, p)) continue;
    if (p.choice) {
      await onChoice(p);
      continue;
    }
    if (p.line) {
      await onLine(p);
      await advance(page);
      await page.waitForTimeout(60);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ: 会場");
}

test("間に 合う 時間を 選ぶと、会場は そのまま（時計は 8:40）", async ({ page }) => {
  test.setTimeout(8 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  await nightScene(page, "800");
  // 決めた 時間は 保存され、メモに 行き方が 入る
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.leaveAt,
  );
  expect(saved).toBe("8:00");
  await expect(page.getByTestId("memo-route")).toBeVisible();
  const memo = await page.evaluate(() =>
    (
      window as unknown as { __quest: { play: () => { memos: { id: string; text: string }[] } } }
    ).__quest
      .play()
      .memos.find((m) => m.id === "route"),
  );
  expect(memo?.text).toContain("8:00に 家を 出る。天王寺で 8:13の 電車に 乗る。");

  const lines: string[] = [];
  let choices = 0;
  await toHall(
    page,
    async (p) => {
      lines.push(p.line!.text);
      if (p.line!.text.startsWith("時計は")) {
        expect(await plain(page, "dialogue")).toContain("8:40");
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/route-6-hall-ontime.png` });
      }
    },
    async () => {
      choices += 1;
    },
  );
  expect(lines).toContain("時計は %arrive%。間に 合った！");
  expect(lines).not.toContain("次は 何時に 家を 出ますか。");
  expect(choices).toBe(0);
  expect(errors).toEqual([]);
});

test("おそい 時間を 選ぶと、会場で みんなが ふり向き「次は 何時に 家を 出ますか。」と 聞かれる", async ({
  page,
}) => {
  test.setTimeout(8 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  await nightScene(page, "830");
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.leaveAt,
  );
  expect(saved).toBe("8:30");

  const lines: string[] = [];
  let tries = 0;
  await toHall(
    page,
    async (p) => {
      lines.push(p.line!.text);
      if (p.line!.who === "people") {
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/route-7-hall-stare.png` });
      }
      if (p.line!.text.startsWith("時計は")) {
        expect(await plain(page, "dialogue")).toContain("9:08");
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/route-8-hall-clock-late.png` });
      }
    },
    async (p) => {
      // 1回目は おそい 時間（8時30分）→ 着く 時間を 言われて、もう一度。2回目は 8時
      tries += 1;
      expect(p.choice!.options).toEqual([
        "7時50分に 出ます。",
        "8時に 出ます。",
        "8時30分に 出ます。",
      ]);
      if (tries === 1) await page.screenshot({ path: `${SHOTS}/route-9-hall-ask.png` });
      await page.getByTestId(`choice-${tries === 1 ? 2 : 1}`).click();
    },
  );
  expect(lines).toContain("……！");
  expect(lines).toContain("次は 何時に 家を 出ますか。");
  expect(lines).toContain("8時30分だと、9時8分に 着きます。");
  expect(lines).toContain("8時ですね。いいですね。");
  expect(lines).toContain("15分前に 来ると、安心ですね。");
  // 叱らない（「不正解」の 札・叱る 言葉を 出さない）
  expect(lines.join("")).not.toMatch(/不正解|だめ|遅刻です/);
  expect(tries).toBe(2);
  expect(errors).toEqual([]);
});

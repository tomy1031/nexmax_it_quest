import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { passWordPreview } from "./helpers";
import { play, setupStage3 } from "./stage3-common";
import { playTaki, waitTaki } from "./taki-common";

/**
 * ウォーターフォールの 時間（stage3 の 朝礼の すぐ あと。docs/design/24_レクチャーの時間.md）。
 * 1. 4人で 最後まで（途中で 閉じて 続きから）→ 番号 → 会社に もどって 滝の 地図
 * 2. 1人で 最後まで（選んだ 理由を 書く。あらい 選び方でも 終わる）
 * 3. 友だちの 番号を 入れて 進む（まちがえた とき・1人で 遊ぶ 道）
 * 写真は TAKI_SHOTS に フォルダーを 入れた ときだけ とる（はじめから 順番に）。
 */
const DIR = process.env.TAKI_SHOTS;
/** 写真の 大きさ（例 390x844）。 */
const [W, H] = (process.env.TAKI_VIEW ?? "1280x720").split("x").map(Number);
test.use({ viewport: { width: W!, height: H! } });
if (DIR) mkdirSync(DIR, { recursive: true });

function camera(page: Page, name: string) {
  let n = 0;
  return async (what: string) => {
    if (!DIR) return;
    n += 1;
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${DIR}/${name}-${String(n).padStart(3, "0")}-${what}.png` });
  };
}

async function openAt(page: Page, from: string) {
  await page.goto(`/stage/stage3?fast=1&from=${from}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}
const emit = (page: Page, name: string) =>
  page.evaluate(
    (n) => (window as unknown as { __quest: { emit: (n: string) => void } }).__quest.emit(n),
    name,
  );

/** 予告と セリフを 進めて、その 合図（か 画面）を 待つ 所まで 行く。 */
async function until(page: Page, event: string, shot: (what: string) => Promise<void>) {
  await expect
    .poll(
      async () => {
        const p = await play(page);
        if (p.waitingFor === event) return true;
        if (p.wordPreview) await passWordPreview(page);
        else if (p.wordCheck)
          // 場面の おわりの ことば チェック（中身は e2e/stage3-common.ts の 道で 見る）
          await page.evaluate(() =>
            (window as unknown as { __quest: { closeWords: () => void } }).__quest.closeWords(),
          );
        else if (p.line) {
          await shot("say");
          await page.evaluate(() =>
            (window as unknown as { __quest: { advance: () => void } }).__quest.advance(),
          );
        }
        return false;
      },
      { timeout: 120_000, intervals: [250] },
    )
    .toBe(true);
}

/** ゲーム機の スイッチを 押して、ゲームの 画面が 開く まで。 */
async function turnOn(page: Page) {
  await emit(page, "click:taki-game");
  await expect
    .poll(async () => {
      const p = await play(page);
      if (p.line)
        await page.evaluate(() =>
          (window as unknown as { __quest: { advance: () => void } }).__quest.advance(),
        );
      return p.panel?.id ?? null;
    })
    .toBe("taki");
}

test("4人で 最後まで: 番の 人が 選ぶ・途中で 閉じて 続きから・番号・滝の 地図", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const shot = camera(page, "4nin");
  await setupStage3(page);
  await openAt(page, "s01-taki");
  await until(page, "click:taki-game", shot);
  await shot("machine");
  await turnOn(page);
  await waitTaki(page);
  await shot("title");
  await page.getByTestId("taki-start").click();
  await page.getByTestId("team-multi").click();
  for (const i of [0, 1, 2]) await page.getByTestId(`team-pick-e2e-${i}`).click();
  await shot("team");
  await page.getByTestId("team-done").click();

  // 3つ目の 場面で 閉じる（番の 人は 3人目）
  const first = await playTaki(page, { stopAt: "s3", shot });
  expect(first.scenes).toEqual(["s1", "s2", "s3"]);
  await expect(page.getByTestId("taki-turn")).toContainText("ダラ");
  await openAt(page, "s01-taki");
  await until(page, "click:taki-game", async () => undefined);
  await turnOn(page);
  await expect(page.locator('.tk-play[data-scene="s3"]')).toBeVisible({ timeout: 60_000 });

  const rest = await playTaki(page, {
    shot,
    picks: { s4: "s4-urikire", s5: "s5-50", s7: "s7-tsugi", s8: "s8-zenbu" },
  });
  expect(rest.scenes).toEqual(["s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10"]);
  await expect(page.getByTestId("taki-number")).toHaveText(/^\d{4}$/);
  await shot("end");
  await page.getByTestId("taki-done").scrollIntoViewIfNeeded();
  await shot("end-bottom");
  await page.getByTestId("taki-done").click();

  // 会社に もどると、かべに 滝の 地図が ある
  await until(page, "click:taki-map", shot);
  await shot("office");
  await emit(page, "click:taki-map");
  await expect(page.getByTestId("taki-map")).toHaveAttribute("data-at", "kimeru");
  await expect(page.getByTestId("taki-map-team")).toContainText("ソク");
  await shot("map");
  await page.getByTestId("taki-map-close").click();
  await until(page, "click:my-desk", shot);
  await shot("office-after");
  // 台本が 待って いない ときに 押しても、地図だけ 開いて 台本は 進まない
  await emit(page, "click:taki-map");
  await expect(page.getByTestId("taki-map")).toBeVisible();
  await page.getByTestId("taki-map-close").click();
  expect((await play(page)).waitingFor).toBe("click:my-desk");
  expect(errors).toEqual([]);
});

test("1人で 最後まで: 選んだ 理由を 書く。あらい 選び方でも 終わる", async ({ page }) => {
  const shot = camera(page, "1ri");
  await setupStage3(page);
  await openAt(page, "s01-taki");
  await until(page, "click:taki-game", async () => undefined);
  await turnOn(page);
  await waitTaki(page);
  await page.getByTestId("taki-start").click();
  await page.getByTestId("team-solo").click();
  await page
    .getByTestId("team-done")
    .click()
    .catch(() => undefined);
  const { scenes, texts } = await playTaki(page, {
    shot,
    picks: {
      s1: "s1-sugu",
      s2: "s2-hai",
      s3: "s3-zenbu",
      s4: "s4-ato",
      s5: "s5-30",
      s6: "s6-sugu",
      s7: "s7-hai",
      s8: "s8-mama",
      s9: "s9-sugu",
      s10: "s10-naosu",
    },
  });
  expect(scenes).toHaveLength(10);
  expect(texts.length).toBeGreaterThan(50);
  // 1人の ときは 番号も「先に 言う」札も 出ない。どこで 出た 困った ことかは まとめに 出る
  await expect(page.getByTestId("taki-number")).toHaveCount(0);
  expect(await page.getByTestId("taki-recap").locator("em").count()).toBeGreaterThanOrEqual(6);
  await shot("end");
  await page.getByTestId("taki-done").click();
  await expect
    .poll(async () => (await play(page)).sectionId, { timeout: 60_000 })
    .toBe("s01-chizu");
});

test("友だちの 番号を 入れて 進む。まちがえたら、次に する ことが 出る", async ({ page }) => {
  const shot = camera(page, "bango");
  await setupStage3(page);
  await openAt(page, "s01-taki");
  await until(page, "click:taki-game", async () => undefined);
  await turnOn(page);
  await waitTaki(page);
  await page.getByTestId("taki-code").click();
  await shot("code");
  await page.getByTestId("taki-code-input").fill("12");
  await page.getByTestId("taki-code-send").click();
  await expect(page.getByTestId("taki-code-bad")).toBeVisible();
  await expect(page.getByTestId("taki-code-alone")).toBeVisible();
  await shot("code-bad");
  const { testCode, localDay } = await import("../src/lib/test-code");
  // 全角でも 使える
  const code = testCode("taki", localDay(new Date())).replace(/\d/g, (d) =>
    String.fromCharCode(d.charCodeAt(0) + 0xfee0),
  );
  await page.getByTestId("taki-code-input").fill(code);
  await page.getByTestId("taki-code-send").click();
  await expect
    .poll(async () => (await play(page)).sectionId, { timeout: 60_000 })
    .toBe("s01-chizu");
});

test("図書館から: 30の 場面の ゲームの 上の ボタンで、短い ゲームも 遊べる", async ({ page }) => {
  const shot = camera(page, "toshokan");
  await setupStage3(page);
  await page.goto("/library/game/waterfall-quest");
  await expect(page.getByTestId("library-quest-short")).toBeVisible({ timeout: 60_000 });
  await shot("setup");
  await page.getByTestId("library-quest-short").click();
  await waitTaki(page);
  // 図書館では 番号を 入れる 所は 要らない
  await expect(page.getByTestId("taki-code")).toHaveCount(0);
  await shot("title");
  await page.getByTestId("taki-start").click();
  await page.getByTestId("team-solo").click();
  await page.getByTestId("team-done").click();
  await playTaki(page, { stopAt: "s3" });
  await shot("play");
  // 意味の カードは、図書館でも 開く
  await page.locator('[data-testid="taki"] .gloss-chip').first().click({ timeout: 10_000 });
  await expect(page.getByTestId("word-card")).toBeVisible();
  await shot("word");
});

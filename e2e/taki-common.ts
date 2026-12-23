import { expect, type Page } from "@playwright/test";
import { localDay, testCode } from "../src/lib/test-code";

/** ウォーターフォールの 時間（ゲームの 世界。docs/design/24_レクチャーの時間.md）を 進める 共通の 部品。 */

/** ゲームの 画面が 出る まで 待つ（部屋が ドット絵に 変わる 間も ふくむ）。 */
export async function waitTaki(page: Page): Promise<void> {
  await expect(page.getByTestId("taki-start")).toBeVisible({ timeout: 60_000 });
}

/** 友だちの 番号を 入れて 先へ 進む。 */
export async function enterTakiCode(page: Page): Promise<void> {
  await waitTaki(page);
  await page.getByTestId("taki-code").click();
  await page.getByTestId("taki-code-input").fill(testCode("taki", localDay(new Date())));
  await page.getByTestId("taki-code-send").click();
}

export interface TakiRun {
  /** 場面の id → 選ぶ 答えの id（無い 場面は いちばん 上）。 */
  picks?: Record<string, string>;
  /** この 場面で 答えを 選ぶ 前に 止まる。 */
  stopAt?: string;
  /** 画面が 変わる たびに 呼ぶ（写真）。 */
  shot?: (name: string) => Promise<void>;
}

/** 終わりの 画面（か stopAt）まで 進める。出た 場面と、読んだ 文を 返す。 */
export async function playTaki(page: Page, run: TakiRun = {}) {
  const scenes: string[] = [];
  const texts: string[] = [];
  const shot = run.shot ?? (async () => undefined);
  for (let i = 0; i < 600; i += 1) {
    const end = page.getByTestId("taki-end");
    const board = page.locator(".tk-play[data-scene]");
    await expect(end.or(board).first()).toBeVisible();
    if (await end.isVisible()) return { scenes, texts };
    const scene = (await board.getAttribute("data-scene"))!;
    const step = (await board.getAttribute("data-step"))!;
    if (scenes.at(-1) !== scene) {
      scenes.push(scene);
      await shot(`${scene}-0-start`);
    }
    if (step === "talk" || step === "result") {
      const next = board.locator('[data-quest="next"]');
      const text = (await next.getAttribute("data-text")) ?? "";
      if (step === "result" && texts.at(-1) !== text)
        await shot(`${scene}-3-result-${texts.length}`);
      texts.push(text);
      // 1回目で 文を 全部 出し、2回目で 次へ
      await next.click();
      if ((await next.count()) > 0 && (await next.getAttribute("data-text")) === text)
        await next.click().catch(() => undefined);
    } else if (step === "map") {
      await shot(`${scene}-1-map`);
      await page.getByTestId("taki-map-next").click();
    } else if (step === "choose") {
      await shot(`${scene}-1-choose`);
      if (run.stopAt === scene) return { scenes, texts };
      const said = page.locator('[data-testid^="taki-said-"]');
      const n = await said.count();
      if (n > 0) await expect(page.locator('[data-quest="option"]').first()).toBeDisabled();
      for (let k = 0; k < n; k += 1)
        await said
          .first()
          .page()
          .locator('[data-testid^="taki-said-"][aria-pressed="false"]')
          .first()
          .click();
      if (n > 0) await shot(`${scene}-2-open`);
      const id = run.picks?.[scene];
      await (
        id ? page.getByTestId(`taki-option-${id}`) : page.locator('[data-quest="option"]').first()
      ).click();
    } else if (step === "reason") {
      await shot(`${scene}-2-reason`);
      await page.getByTestId("taki-reason-input").fill("お客さまの ことを 知りたいからです。");
      await page.getByTestId("taki-reason-send").click();
    } else {
      await shot(`${scene}-4-next`);
      await page.getByTestId("taki-next-scene").click();
    }
  }
  throw new Error("ゲームが 終わらない");
}

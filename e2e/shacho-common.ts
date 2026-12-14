import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * 社長の 話（1文ずつ 3段階で 聞く。docs/design/16_社長の話.md）を 画面で 進める 手順。
 * stage1.spec.ts（入社式を 通す）と shacho.spec.ts（社長の 話だけ）で 使う。
 * 声は にせ（window.__fakeLive。1文を みじかい 時間で「再生した」ことに する）。
 */

const SHACHO = JSON.parse(readFileSync("content/listenings/shacho-speech.json", "utf8")) as {
  script: { text: string }[];
  lines: { works: { action?: unknown }[] };
};
export const SHACHO_TEXTS = SHACHO.script.map((l) => l.text);
export const SHACHO_ACTION_LINES = SHACHO.lines.works.flatMap((w, i) => (w.action ? [i] : []));

/** 書いた 文を 言葉に 分ける（src/lib/listening/lines.ts の splitHeard と 同じ）。 */
const words = (text: string) =>
  text
    .split(/[\s\u3000、。，．,.!?！？「」]+/u)
    .map((s) => s.trim())
    .filter(Boolean);

export interface ShachoOptions {
  /** 写真の 置き場所と 名前の 頭。 */
  shots: string;
  /** この 文は 50％を こえる ところまで だけ 書く（100％に しない）。 */
  partial?: number[];
  /** この 文の 絵は わざと まちがえる。 */
  wrongPicture?: number[];
  /** この 文の 行動は わざと まちがえる。 */
  wrongAction?: number[];
  /** 何文目まで 進めるか（ここで やめる。無ければ 全部 して 閉じる）。 */
  stopAt?: number;
}

const percentOf = async (page: Page) =>
  Number(await page.getByTestId("lines-percent").getAttribute("data-value"));

/** 1文を 書いて 入れる。 */
async function send(page: Page, text: string) {
  await page.getByTestId("lines-input").fill(text);
  await page.getByTestId("lines-submit").click();
  await page.waitForTimeout(120);
}

export async function playShachoLines(page: Page, o: ShachoOptions): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __fakeLive?: unknown };
    w.__fakeLive ??= { answers: [] };
  });
  await expect(page.getByTestId("lines-intro")).toBeVisible();
  await page.screenshot({ path: `${o.shots}-01-intro.png` });
  await page.getByTestId("lines-start").click();
  const last = Math.min(o.stopAt ?? SHACHO_TEXTS.length - 1, SHACHO_TEXTS.length - 1);
  for (let i = 0; i <= last; i += 1) {
    const text = SHACHO_TEXTS[i]!;
    await expect(page.getByTestId("lines-stage-hear")).toBeVisible();
    await expect(page.getByTestId(`lines-dot-${i}`)).toHaveAttribute("aria-current", "step");
    if (i === 0) {
      // はじめは 50％に とどかないので、絵へは 進めない。はずれも 1回
      await expect(page.getByTestId("lines-to-picture")).toBeDisabled();
      await send(page, "りんご");
      await expect(page.getByTestId("lines-result").locator("[data-kind]").first()).toHaveAttribute(
        "data-kind",
        "miss",
      );
      await page.screenshot({ path: `${o.shots}-02-hear.png` });
    }
    if (o.partial?.includes(i)) {
      // 言葉を 1つずつ 入れて、50％を こえた ところで やめる
      for (const w of words(text)) {
        if (await page.getByTestId("lines-to-picture").isEnabled()) break;
        await send(page, w);
      }
      await expect(page.getByTestId("lines-to-picture")).toBeEnabled();
      const pct = await percentOf(page);
      expect(pct).toBeGreaterThan(50);
      expect(pct).toBeLessThan(100);
      await page.screenshot({ path: `${o.shots}-03-open-${i}.png` });
    } else {
      await send(page, text);
      await expect(page.getByTestId("lines-percent")).toHaveAttribute("data-value", "100");
    }
    if (i === 1) {
      // 「信頼 ゼロから」の 文で 空の コップが 出る
      await expect(page.getByTestId("trust-cup")).toBeVisible();
      await page.screenshot({ path: `${o.shots}-04-cup.png` });
    }
    await page.getByTestId("lines-to-picture").click();
    await expect(page.getByTestId("lines-stage-picture")).toBeVisible();
    const pics = page.locator("[data-testid^=lines-picture-]");
    await expect(pics).toHaveCount(3);
    if (i === 4 || i === 5) {
      // 本物の 絵が まだ 無い 間は 仮の 絵（3D の 写真・時計）が 出る
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${o.shots}-05-picture-${i}.png` });
    }
    if (o.wrongPicture?.includes(i)) {
      await page.locator("[data-testid^=lines-picture-]:not([data-correct])").first().click();
      await expect(page.getByTestId("work-ng")).toBeVisible();
      // 不正解の ときは 正しい 絵と 文を 見せる
      await expect(page.getByTestId("lines-answer-text")).toBeVisible();
      await page.screenshot({ path: `${o.shots}-05-picture-ng-${i}.png` });
    } else {
      await page.locator("[data-testid^=lines-picture-][data-correct]").click();
      await expect(page.getByTestId("work-ok")).toBeVisible();
      if (i === 0) await page.screenshot({ path: `${o.shots}-05-picture-ok.png` });
    }
    await page.getByTestId("lines-next").click();
    if (SHACHO_ACTION_LINES.includes(i)) {
      await expect(page.getByTestId("lines-stage-action")).toBeVisible();
      if (o.wrongAction?.includes(i)) {
        await page
          .locator("button[data-testid^=lines-action-]:not([data-correct])")
          .first()
          .click();
        await expect(page.getByTestId("work-ng")).toBeVisible();
        await page.screenshot({ path: `${o.shots}-06-action-ng-${i}.png` });
      } else {
        await page.locator("button[data-testid^=lines-action-][data-correct]").click();
        await expect(page.getByTestId("work-ok")).toBeVisible();
        await page.screenshot({ path: `${o.shots}-06-action-ok-${i}.png` });
      }
      await page.getByTestId("lines-next").click();
    }
    await expect(page.getByTestId("lines-done")).toBeVisible();
    if (i === 2) await page.screenshot({ path: `${o.shots}-07-done.png` });
    if (i === last && o.stopAt !== undefined) return;
    await page.getByTestId("lines-next-line").click();
  }
  await expect(page.getByTestId("lines-finish")).toBeVisible();
  await page.screenshot({ path: `${o.shots}-08-finish.png` });
  await page.getByTestId("lines-finish-close").click();
  await expect(page.getByTestId("lines-finish")).toHaveCount(0);
}

import { expect, test, type Page } from "@playwright/test";
import { micReady } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「ランチ（上級）」（docs/design/08_ランチと飲み会.md §2「初級と上級」）を 最初から 最後まで 通す。
 * 字だけの メニューから 選ぶ（月見うどん）→ 見本なしで 注文 → 売り切れ → メニューで 売り切れの 料理は 押せない
 * → ほかの 料理（親子丼）に たのみ直す → 料理が 来る → 食べながら 話す → 会計 → 食べ物ずかん。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: unknown;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  vars: Record<string, string>;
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
  "lunch-enter": ["2人です"],
  "lunch-call": ["すみません"],
  "lunch-adv-order": ["月見うどんをお願いします"],
  "lunch-adv-change": ["では、親子丼にします"],
  "lunch-adv-eat": ["いただきます", "アモックが好きです", "ヘンディさんは何が好きですか"],
  "lunch-thanks": ["ごちそうさまでした"],
};

test("ランチの 上級を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(6 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.foods = [];
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });

  // 上級は、はじめから 選べる（初級を 終えて いなくても よい）
  await page.goto("/stages?unlock=1");
  await page.getByTestId("stage-tab-life").click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/lunchadv-00-stages.png` });
  await expect(page.getByTestId("lunch-adv-start")).toBeEnabled();

  await page.goto("/stage/lunch-adv?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const deadline = Date.now() + 5 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/lunchadv-preview-${p.sectionId}.png` });
      }
      await page.getByTestId("word-preview-go").click();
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
      switch (p.panel.id) {
        case "talk": {
          const mode = p.panel.mode ?? "";
          await page.evaluate((a) => {
            (window as unknown as { __fakeLive: unknown }).__fakeLive = {
              answers: a,
              reply: "かしこまりました",
            };
          }, ANSWERS[mode] ?? []);
          await page.getByTestId("talk-start").click();
          for (let i = 0; i < 30; i += 1) {
            await page.waitForTimeout(500);
            if (await page.getByTestId("talk-next").isVisible()) break;
            const mic = page.getByTestId("talk-mic");
            if (await micReady(mic)) {
              await mic.click();
              await page.waitForTimeout(300);
              await mic.click();
              await page.waitForTimeout(900);
            }
          }
          await page.screenshot({ path: `${SHOTS}/lunchadv-talk-${mode}-done.png` });
          await page.getByTestId("talk-next").click();
          break;
        }
        case "food-menu": {
          await expect(page.getByTestId("food-text-menu")).toBeVisible();
          if (p.panel.mode === "advanced") {
            await page.screenshot({ path: `${SHOTS}/lunchadv-menu-01.png` });
            // 字だけの メニュー: 絵と 説明は、たのむまで 出ない
            await page.getByTestId("food-item-tsukimi-udon").click();
            await expect(page.getByTestId("food-mystery")).toBeVisible();
            await expect(page.getByTestId("food-easy")).toHaveCount(0);
            await page.getByTestId("food-choose").click();
            expect((await play(page)).vars.soldout).toBe("tsukimi-udon");
          } else {
            // 売り切れの 料理は 押せない
            const out = page.getByTestId("food-item-tsukimi-udon");
            await expect(out).toHaveAttribute("data-soldout", "true");
            await expect(out).toBeDisabled();
            await page.screenshot({ path: `${SHOTS}/lunchadv-menu-02-soldout.png` });
            await page.getByTestId("food-item-oyakodon").click();
            await page.getByTestId("food-choose").click();
            expect((await play(page)).vars.foodid).toBe("oyakodon");
          }
          break;
        }
        case "food-serve": {
          await expect(page.getByTestId("food-ordered")).toContainText("親子");
          await expect(page.getByTestId("food-easy")).toBeVisible();
          await page.screenshot({ path: `${SHOTS}/lunchadv-serve.png` });
          await page.getByTestId("food-serve-next").click();
          break;
        }
        case "food-book": {
          await expect(page.getByTestId("food-book-count")).toHaveText("1 / 19");
          await expect(page.getByTestId("food-book-oyakodon")).toHaveAttribute("data-got", "true");
          await page.screenshot({ path: `${SHOTS}/lunchadv-zz-book.png` });
          await page.getByTestId("food-book-done").click();
          await page.waitForURL("**/stages");
          await page.getByTestId("stage-tab-life").click();
          await expect(page.getByTestId("lunch-adv-start")).toContainText("✓");
          expect(panels).toEqual([
            "talk:lunch-enter",
            "food-menu:advanced",
            "talk:lunch-call",
            "talk:lunch-adv-order",
            "food-menu:advanced-again",
            "talk:lunch-adv-change",
            "food-serve:",
            "talk:lunch-adv-eat",
            "talk:lunch-thanks",
            "food-book:",
          ]);
          expect(errors).toEqual([]);
          return;
        }
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/lunchadv-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      // 料理の 名前（%food%）と ヘンディさんの ひとこと（%senpai%）が、画面では 文に なって いる
      if (/%(food|senpai)%/.test(text))
        await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/lunchadv-stage-${p.sectionId}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (w === "emote:raise") {
        // 店員を 呼ぶ 前に、座った まま 手を あげる
        await page.getByTestId("emote-raise").click();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${SHOTS}/lunchadv-emote-raise.png` });
        await page.waitForTimeout(900);
        continue;
      }
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/lunchadv-wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

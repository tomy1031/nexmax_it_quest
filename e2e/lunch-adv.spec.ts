import { expect, test, type Page } from "@playwright/test";
import {
  STAGE_TEST_TIMEOUT,
  STAGE_TIME,
  enterPlanetArea,
  FOOD_TOTAL,
  micReady,
  passWordPreview,
  tapMic,
} from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「ランチ（上級）」（docs/design/08_ランチと飲み会.md §2「初級と上級」）を 最初から 最後まで 通す。
 * 字だけの メニューから 選ぶ（月見うどん）→ 見本なしで 注文 → 売り切れ → メニューで 売り切れの 料理は 押せない
 * → ほかの 料理に たのみ直す → 料理が 来る → 食べながら 話す → 会計 → 食べ物ずかん。
 *
 * たのみ直した 料理が「思って いなかった 料理」（にしんそば・うに丼 など。§2-1）の ときは、ふたを 開けると おどろきの
 * ひとこと と「食べて みる」「ほかの 料理を たのむ」が 出る。1本目は「ほかの 料理を たのむ」（にしんそば → 親子丼）、
 * 2本目は「食べて みる」（うに丼。ずかんに おどろき度と「カンボジアでは？」が 出る）を 通す。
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
  "lunch-adv-eat": ["いただきます", "アモックが好きです", "ヘンディさんは何が好きですか"],
  "lunch-thanks": ["ごちそうさまでした"],
};
/** たのみ直す 声（その とき 選んだ 料理で 変わる）。 */
const CHANGE: Record<string, string> = {
  oyakodon: "では、親子丼にします",
  "nishin-soba": "では、にしんそばにします",
  "uni-don": "では、うに丼にします",
};

interface Route {
  /** 売り切れの あとに 選ぶ 料理。 */
  second: string;
  /** 思って いなかった 料理が 来た ときに 押す ボタン。 */
  surprise: "food-other" | "food-try";
  /** 最後に 食べ物ずかんに 入って いる 料理。 */
  ate: string;
  shot: string;
  panels: string[];
}

test("ランチの 上級を 最初から 最後まで 通す（にしんそばが 来て、ほかの 料理を たのむ）", async ({
  page,
}) => {
  await runLunchAdv(page, {
    second: "nishin-soba",
    surprise: "food-other",
    ate: "oyakodon",
    shot: "lunchadv",
    panels: [
      "talk:lunch-enter",
      "food-menu:advanced",
      "talk:lunch-call",
      "talk:lunch-adv-order",
      "food-menu:advanced-again",
      "talk:lunch-adv-change",
      "food-serve:",
      "food-menu:advanced-again",
      "talk:lunch-adv-change",
      "food-serve:",
      "talk:lunch-adv-eat",
      "talk:lunch-thanks",
      "food-book:",
    ],
  });
});

test("ランチの 上級で、思って いなかった 料理（うに丼）を 食べて みる", async ({ page }) => {
  await runLunchAdv(page, {
    second: "uni-don",
    surprise: "food-try",
    ate: "uni-don",
    shot: "lunchadv-uni",
    panels: [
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
    ],
  });
});

async function runLunchAdv(page: Page, route: Route) {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  const S = `${SHOTS}/${route.shot}`;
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
  await enterPlanetArea(page, "join");
  await page.getByTestId("stage-tab-life").click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${S}-00-stages.png` });
  await expect(page.getByTestId("lunch-adv-start")).toBeEnabled();

  await page.goto("/stage/lunch-adv?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  let surprised = false;
  let lastKey: string | null = null;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  const deadline = Date.now() + STAGE_TIME;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (!p.panel) lastKey = null;
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${S}-preview-${p.sectionId}.png` });
      }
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
      // 同じ 画面が もう 一度 開いたら（たのみ直すと、メニュー → 声 → 料理 が もう 一度 来る）、それも 数える
      if (lastKey !== key) panels.push(key);
      lastKey = key;
      await page.waitForTimeout(500);
      switch (p.panel.id) {
        case "talk": {
          const mode = p.panel.mode ?? "";
          const answers =
            mode === "lunch-adv-change"
              ? [CHANGE[(await play(page)).vars.foodid ?? ""] ?? ""]
              : (ANSWERS[mode] ?? []);
          await page.evaluate((a) => {
            (window as unknown as { __fakeLive: unknown }).__fakeLive = {
              answers: a,
              reply: "かしこまりました",
            };
          }, answers);
          await page.getByTestId("talk-start").click();
          for (let i = 0; i < 30; i += 1) {
            await page.waitForTimeout(500);
            if (await page.getByTestId("talk-next").isVisible()) break;
            const mic = page.getByTestId("talk-mic");
            if (await micReady(mic)) {
              await tapMic(mic);
              await page.waitForTimeout(300);
              await tapMic(mic);
              await page.waitForTimeout(900);
            }
          }
          await page.screenshot({ path: `${S}-talk-${mode}-done.png` });
          await page.getByTestId("talk-next").click();
          break;
        }
        case "food-menu": {
          await expect(page.getByTestId("food-text-menu")).toBeVisible();
          if (p.panel.mode === "advanced") {
            await page.screenshot({ path: `${S}-menu-01.png` });
            // 字だけの メニュー: 絵と 説明は、たのむまで 出ない
            await page.getByTestId("food-item-tsukimi-udon").click();
            await expect(page.getByTestId("food-mystery")).toBeVisible();
            await expect(page.getByTestId("food-easy")).toHaveCount(0);
            if (route.surprise === "food-try") await askWaiter(page, S);
            await page.getByTestId("food-choose").click();
            expect((await play(page)).vars.soldout).toBe("tsukimi-udon");
          } else if (!surprised) {
            // 売り切れの 料理は 押せない
            const out = page.getByTestId("food-item-tsukimi-udon");
            await expect(out).toHaveAttribute("data-soldout", "true");
            await expect(out).toBeDisabled();
            await page.screenshot({ path: `${S}-menu-02-soldout.png` });
            await page.getByTestId(`food-item-${route.second}`).click();
            // 字だけの メニューでは、名前と ねだんしか 手がかりが ない
            await expect(page.getByTestId("food-mystery")).toBeVisible();
            await page.getByTestId("food-choose").click();
            expect((await play(page)).vars.foodid).toBe(route.second);
          } else {
            // 「ほかの 料理を たのむ」の あと: 返した 料理は「さっきの 料理」で 押せない。売り切れも そのまま
            const back = page.getByTestId(`food-item-${route.second}`);
            await expect(back).toHaveAttribute("data-passed", "true");
            await expect(back).toBeDisabled();
            await expect(page.getByTestId("food-item-tsukimi-udon")).toBeDisabled();
            await page.screenshot({ path: `${S}-menu-03-passed.png` });
            await page.getByTestId("food-item-oyakodon").click();
            await page.getByTestId("food-choose").click();
            expect((await play(page)).vars.foodid).toBe("oyakodon");
          }
          break;
        }
        case "food-serve": {
          const id = (await play(page)).vars.foodid ?? "";
          if (id === route.second && !surprised) {
            // 思って いなかった 料理: ふたの 下 → 開けると おどろきの ひとこと と 2つの ボタン
            surprised = true;
            await expect(page.getByTestId("food-serve")).toHaveAttribute("data-food", route.second);
            await page.screenshot({ path: `${S}-serve-01-covered.png` });
            await page.getByTestId("food-open").click();
            await expect(page.getByTestId("food-surprise")).toBeVisible();
            await expect(page.getByTestId("food-surprise-line")).not.toBeEmpty();
            await expect(page.getByTestId("food-try")).toBeVisible();
            await expect(page.getByTestId("food-other")).toBeVisible();
            // まだ ずかんには 入って いない（食べて みたら 入る）
            const before = await page.evaluate(
              () =>
                (
                  JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}") as {
                    state?: { foods?: string[] };
                  }
                ).state?.foods ?? [],
            );
            expect(before).not.toContain(route.second);
            await page.waitForTimeout(400);
            await page.screenshot({ path: `${S}-serve-02-surprise.png` });
            await page.getByTestId(route.surprise).click();
            if (route.surprise === "food-try") {
              await expect(page.getByTestId("food-in-book")).toBeVisible();
              await expect(page.getByTestId("food-odoroki")).toBeVisible();
              await expect(page.getByTestId("food-cambodia")).toContainText("カンボジア");
              await page.waitForTimeout(300);
              await page.screenshot({ path: `${S}-serve-03-eat.png` });
              await page.getByTestId("food-serve-next").click();
            }
          } else {
            await expect(page.getByTestId("food-ordered")).toContainText("親子");
            await expect(page.getByTestId("food-easy")).toBeVisible();
            await page.screenshot({ path: `${S}-serve.png` });
            await page.getByTestId("food-serve-next").click();
          }
          break;
        }
        case "food-book": {
          await expect(page.getByTestId("food-book-count")).toHaveText(`1 / ${FOOD_TOTAL}`);
          await expect(page.getByTestId(`food-book-${route.ate}`)).toHaveAttribute(
            "data-got",
            "true",
          );
          // 返した 料理は ずかんに 入らない
          if (route.ate !== route.second)
            await expect(page.getByTestId(`food-book-${route.second}`)).toHaveAttribute(
              "data-got",
              "false",
            );
          // おどろき度は、まだの 料理にも 出る（うに丼は ★3）
          await expect(page.getByTestId("food-book-odoroki-uni-don")).toBeVisible();
          await page.screenshot({ path: `${S}-zz-book.png` });
          await page.getByTestId("food-book-done").click();
          await page.waitForURL("**/stages");
          await enterPlanetArea(page, "join");
          await page.getByTestId("stage-tab-life").click();
          await expect(page.getByTestId("lunch-adv-start")).toContainText("✓");
          expect(panels).toEqual(route.panels);
          expect(surprised).toBe(true);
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
      await page.screenshot({ path: `${S}-tip-${p.tip}.png` });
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
        await page.screenshot({ path: `${S}-stage-${p.sectionId}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (w.startsWith("food:")) {
        // 料理の 画面が 閉じた すぐ あとに、画面から 合図が 来る。テストからは 送らない（来なければ 落とす）
        await page.waitForTimeout(1500);
        if ((await play(page)).waitingFor === w) throw new Error(`合図が 来ない: ${w}`);
        continue;
      }
      if (w === "emote:raise") {
        // 店員を 呼ぶ 前に、座った まま 手を あげる
        await page.getByTestId("emote-raise").click();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${S}-emote-raise.png` });
        await page.waitForTimeout(900);
        continue;
      }
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${S}-wait-${w.replace(":", "-")}.png` });
      }
      if (w === "click:menu") {
        // テーブルの 上の メニューを 実際に クリックして 開く ことを 確かめる
        const pt = await page.evaluate(() =>
          (
            window as unknown as {
              __quest: {
                project: (x: number, y: number, z: number) => { x: number; y: number } | null;
              };
            }
          ).__quest.project(0.1, 0.9, -0.6),
        );
        expect(pt).not.toBeNull();
        await page.mouse.click(pt!.x, pt!.y);
        await page.waitForTimeout(500);
        expect((await play(page)).waitingFor).not.toBe("click:menu");
        continue;
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

/** 分からない 料理を 店員さんに「これは 何ですか。」と 聞く → 説明の 文が 出る。 */
async function askWaiter(page: Page, shot: string) {
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: ["これは何ですか"],
      reply: "はい",
    };
  });
  await page.screenshot({ path: `${shot}-ask-01.png` });
  await page.getByTestId("food-ask").click();
  await page.getByTestId("talk-start").click();
  for (let i = 0; i < 30; i += 1) {
    await page.waitForTimeout(500);
    if (await page.getByTestId("talk-next").isVisible()) break;
    const mic = page.getByTestId("talk-mic");
    if (await micReady(mic)) {
      await tapMic(mic);
      await page.waitForTimeout(300);
      await tapMic(mic);
      await page.waitForTimeout(900);
    }
  }
  await page.screenshot({ path: `${shot}-ask-02-talk.png` });
  await page.getByTestId("talk-next").click();
  await expect(page.getByTestId("food-told")).toBeVisible();
  await expect(page.getByTestId("food-ask")).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shot}-ask-03-told.png` });
}

test("2回目の 上級: 売り切れない ときは そのまま 料理が 来る。聞いた 料理では おどろかない", async ({
  page,
}) => {
  test.setTimeout(5 * 60 * 1000);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.stages = { "lunch-adv": { section: null, done: [], cleared: true } };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stage/lunch-adv?fast=1&from=s02-order");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  const panels: string[] = [];
  const end = Date.now() + 4 * 60_000;
  while (Date.now() < end) {
    const p = await play(page);
    if (p.wordPreview || p.wordCheck) await quest(page, "closeWords");
    else if (p.panel) {
      panels.push(`${p.panel.id}:${p.panel.mode ?? ""}`);
      if (p.panel.id === "food-menu") {
        await page.getByTestId("food-item-uni-don").click();
        await askWaiter(page, `${SHOTS}/lunchadv-2nd`);
        await page.evaluate(() => {
          Math.random = () => 0.9;
        });
        await page.getByTestId("food-choose").click();
        expect((await play(page)).vars.soldout).toBe("");
      } else if (p.panel.id === "food-serve") {
        await page.getByTestId("food-open").click();
        await expect(page.getByTestId("food-easy")).toBeVisible();
        await expect(page.getByTestId("food-surprise")).toHaveCount(0);
        break;
      } else await quest(page, "closePanel");
    } else if (p.tip) await page.getByTestId("tip-close").click();
    else if (p.line || p.verdict) {
      expect(p.line?.text ?? "").not.toContain("売り切れ");
      await quest(page, "advance");
    } else if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    await page.waitForTimeout(200);
  }
  expect(panels).toEqual([
    "food-menu:advanced",
    "talk:lunch-call",
    "talk:lunch-adv-order",
    "food-serve:",
  ]);
});

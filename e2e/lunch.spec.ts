import { expect, test, type Page } from "@playwright/test";
import { FOOD_TOTAL, micReady, tapMic } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「先輩と ランチ」（docs/design/08_ランチと飲み会.md §2）を 最初から 最後まで 通す。
 * ステージ選択の「日本の 生活」→ 店に 入る → 絵つきの メニューで「？」の 料理（納豆定食）を たのむ
 * → 声で 注文する（1回目は わざと 料理の 名前を 言わない）→ 料理が 来る（ふたを 開ける）→ 食べながら 話す
 * → 会計 → 食べ物ずかんに 入って いる。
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
  wordCard: string | null;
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
  "lunch-enter": ["こんにちは", "2人です"],
  "lunch-call": ["すみません"],
  // 1回目は 料理の 名前が ちがう（もう一度に なる）
  "lunch-order": ["からあげをください", "納豆定食をください"],
  // 3つめの 質問は ?q=2 で「日本で どこに 行きたいですか」に 決める（ふだんは 3つから でたらめ）
  "lunch-eat": [
    "いただきます",
    "はい、おいしいです",
    "京都に行きたいです",
    "ヘンディさんの料理はおいしいですか",
  ],
  "lunch-thanks": ["ごちそうさまでした"],
};

test("先輩と ランチを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(11 * 60 * 1000);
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

  // ステージ1を クリアする 前は 開かない。開発の ?unlock=1 で 開く
  await page.goto("/stages");
  await page.getByTestId("area-tab-join").click();
  await page.getByTestId("stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toHaveAttribute("data-locked", "true");
  await expect(page.getByTestId("lunch-start")).toBeDisabled();
  await page.goto("/stages?unlock=1");
  await page.getByTestId("area-tab-join").click();
  await page.getByTestId("stage-tab-life").click();
  await expect(page.getByTestId("lunch-start")).toBeEnabled();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/lunch-00-stages.png` });

  await page.goto("/stage/lunch?fast=1&q=2");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 10 * 60 * 1000; // 遅い 機械（CI）で 4分ちかく。持ち時間は その 2倍
  let orderRetry = false;
  let askedWhere = false;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/lunch-preview-${p.sectionId}.png` });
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
          // 「やり直し」の 表示は、重い ときは 遅れて 出る。待つ ループの 中で 毎回 確かめる
          const checkRetry = async () => {
            if (mode !== "lunch-order" || orderRetry) return;
            if (!(await page.getByTestId("talk-retry").isVisible())) return;
            orderRetry = true;
            // もう一度の 文にも、料理の 名前が 入って いる（%food% の ままに しない）
            await expect(page.getByTestId("talk-retry")).not.toContainText("%");
            // 見本の 文（「納豆を ください。」）は すぐには 出さない（src/lib/talk-feedback.ts）。大事な 所を 言う
            await expect(page.getByTestId("talk-retry")).toContainText("ください");
            await page.screenshot({ path: `${SHOTS}/lunch-talk-order-retry.png` });
          };
          let firstMic = true;
          for (let i = 0; i < 40; i += 1) {
            await page.waitForTimeout(500);
            // 先輩の 質問は ?q=2 で 決めた もの（「どこに 行きたいですか」）。重い ときに 見のがさないよう 毎回 見る
            if (
              mode === "lunch-eat" &&
              !askedWhere &&
              (await page.getByTestId("talk-partner").textContent())?.includes("どこに")
            ) {
              askedWhere = true;
              await page.screenshot({ path: `${SHOTS}/lunch-talk-eat-question.png` });
            }
            await checkRetry();
            if (await page.getByTestId("talk-next").isVisible()) break;
            const mic = page.getByTestId("talk-mic");
            if (await micReady(mic)) {
              if (mode === "lunch-order" && firstMic) {
                // 見本の 文に、えらんだ 料理の 名前が 入って いる（ふりがなが 間に 入るので、はじめの 漢字で 見る）
                await expect(page.getByTestId("talk-line")).toContainText("納豆");
                await page.screenshot({ path: `${SHOTS}/lunch-talk-order.png` });
              }
              firstMic = false;
              await tapMic(mic);
              await page.waitForTimeout(300);
              await tapMic(mic);
              await page.waitForTimeout(900);
              await checkRetry();
            }
          }
          if (mode === "lunch-order") expect(orderRetry).toBe(true);
          await page.screenshot({ path: `${SHOTS}/lunch-talk-${mode}-done.png` });
          await page.getByTestId("talk-next").click();
          break;
        }
        case "food-menu": {
          await expect(page.getByTestId("food-menu")).toBeVisible();
          await page.screenshot({ path: `${SHOTS}/lunch-menu-01.png` });
          // ふつうの 料理は 説明が 出る
          await page.getByTestId("food-item-karaage").click();
          await expect(page.getByTestId("food-easy")).toBeVisible();
          await page.screenshot({ path: `${SHOTS}/lunch-menu-02-card.png` });
          await page.getByTestId("food-card-back").click();
          // 「？」の 料理は、名前だけ（説明は かくす）
          await expect(
            page.getByTestId("food-item-natto").getByTestId("food-hidden"),
          ).toBeVisible();
          await page.getByTestId("food-item-natto").click();
          await expect(page.getByTestId("food-mystery")).toBeVisible();
          await expect(page.getByTestId("food-easy")).toHaveCount(0);
          await page.screenshot({ path: `${SHOTS}/lunch-menu-03-mystery.png` });
          await page.getByTestId("food-choose").click();
          expect((await play(page)).vars.foodid).toBe("natto");
          break;
        }
        case "food-serve": {
          await expect(page.getByTestId("food-ordered")).toContainText("納豆");
          await expect(page.getByTestId("food-easy")).toHaveCount(0);
          await page.screenshot({ path: `${SHOTS}/lunch-serve-01-covered.png` });
          // 「？」の カードを 押すと めくれる（12 §1-4）。めくり おわると 絵と 説明に 進む
          await page.getByTestId("food-flip").click();
          await page.screenshot({ path: `${SHOTS}/lunch-serve-01b-flip.png` });
          await expect(page.getByTestId("food-serve")).toHaveAttribute("data-flipped", "true");
          await expect(page.getByTestId("food-easy")).toBeVisible();
          await expect(page.getByTestId("food-in-book")).toBeVisible();
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/lunch-serve-02-open.png` });
          await page.getByTestId("food-serve-next").click();
          break;
        }
        case "food-book": {
          await expect(page.getByTestId("food-book-count")).toHaveText(`1 / ${FOOD_TOTAL}`);
          await expect(page.getByTestId("food-book-natto")).toHaveAttribute("data-got", "true");
          await page.screenshot({ path: `${SHOTS}/lunch-zz-book.png` });
          await page.getByTestId("food-book-done").click();
          await page.waitForURL("**/stages");
          await page.getByTestId("area-tab-join").click();
          await page.getByTestId("stage-tab-life").click();
          await expect(page.getByTestId("stage-card-life")).toContainText("クリア");
          expect(panels).toEqual([
            "talk:lunch-enter",
            "food-menu:",
            "talk:lunch-call",
            "talk:lunch-order",
            "food-serve:",
            "talk:lunch-eat",
            "talk:lunch-thanks",
            "food-book:",
          ]);
          expect(askedWhere).toBe(true);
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
      await page.screenshot({ path: `${SHOTS}/lunch-tip-${p.tip}.png` });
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
        await page.screenshot({ path: `${SHOTS}/lunch-stage-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/lunch-emote-raise.png` });
        await page.waitForTimeout(900);
        continue;
      }
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/lunch-wait-${w.replace(":", "-")}.png` });
        if (w === "click:waiter") {
          // 入口の 近くの 黒板（本日の おすすめ・春だけ）。桜もちの 字を 押すと ことばの カード（12 §1-4）
          await quest(page, "emit", "click:word-sakuramochi");
          await expect.poll(async () => (await play(page)).wordCard).toBe("sakuramochi");
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/lunch-board-word.png` });
          await page.keyboard.press("Escape");
          await expect.poll(async () => (await play(page)).wordCard).toBeNull();
        }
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
});

import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 共通の 部品「先輩に 伝える（tsutaeru）」と「NMチャットで みんなに 知らせる（nmchat の post:<id>）」
 * （docs/design/19_案件の構成.md §3）を、部品だけで 動かす。ステージは 作らないので、security の ステージを 開いて
 * 最初の セリフで 止まって いる 間に、台本の 1こまと 同じ 形（openPanel）で 2つの 画面を 開く。
 * 1. キーが 無い 道: 声で 言うを 選ぶ → 自動で 書くに → 足りない（不合格）→ 書き足して 伝わる → チャットで 知らせる
 *    （足りない → 送れる）→ 自分の 文・返事・リアクション。答えの 記録（伝え方・書いた 文）が 残る。
 * 2. 声の 道（にせの Gemini Live）: 型を 見て 言う で 3回 言えない → 見本を いっしょに 読んで 通る。
 * 3. 声が つながらない 道: 声で 言う → つなぎが 失敗 → 自動で 書くに。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  line: { text: string } | null;
  wordPreview: string[] | null;
};
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const openPanel = (page: Page, id: string, mode: string) =>
  page.evaluate(
    ([i, m]) =>
      (
        window as unknown as { __quest: { openPanel: (i: string, m: string) => void } }
      ).__quest.openPanel(i!, m!),
    [id, mode] as const,
  );

async function start(page: Page) {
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
  await page.goto("/stage/security?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // 台本が 動き出す（場面の ことばの 予告を 閉じて、最初の セリフで 止まる）まで 待つ。その 上に 部品の 画面を 開く
  await expect
    .poll(
      async () => {
        const p = await play(page);
        if (p.wordPreview) await passWordPreview(page);
        return Boolean(p.line || p.waitingFor);
      },
      { timeout: 120_000 },
    )
    .toBe(true);
  // 答えの 記録を にせの DB に ためる
  await page.evaluate(() => {
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      rows: [],
      openUntil: {},
    };
  });
}

/** ふりがな（rt）を 取った 字（漢字の 文を くらべる）。 */
const plain = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    c.querySelectorAll("rt").forEach((r) => r.remove());
    return (c.textContent ?? "").replace(/\s+/g, "");
  });
const expectText = (page: Page, testId: string, text: string) =>
  expect.poll(() => plain(page, testId), { timeout: 20_000 }).toContain(text.replace(/\s+/g, ""));

type Ans = { item_id: string; kind: string; answer: string; result: string };
const answers = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __fakeProgress: { answers?: Ans[] } }).__fakeProgress.answers ?? [],
  );

test("キーが 無い: 書いて 伝える → NMチャットで 知らせる", async ({ page }) => {
  await start(page);

  // ── 先輩に 伝える ──
  await openPanel(page, "tsutaeru", "ayashii-mail");
  const panel = page.getByTestId("tsutaeru");
  await expect(page.getByTestId("tsutaeru-pick")).toBeVisible();
  for (const w of ["voice", "kata", "write"])
    await expect(page.getByTestId(`tsutaeru-way-${w}`)).toBeVisible();
  await expectText(page, "tsutaeru-situation", "メール");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/renraku-1-pick.png` });

  // 声で 言う を 選ぶ → キーが 無いので 自動で 書くに
  await page.getByTestId("tsutaeru-way-voice").click();
  await expect(panel).toHaveAttribute("data-way", "write");
  await expect(page.getByTestId("tsutaeru-auto-write")).toBeVisible();

  // 1回目: して いない ことが 無い → 不合格・直す こと 1つ
  await page.getByTestId("tsutaeru-input-yobikake").fill("ヘンディさん、今 いいですか。");
  await page.getByTestId("tsutaeru-input-nani").fill("あやしい メールを 見つけました。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "tsutaeru-verdict", "足りません");
  await expectText(page, "tsutaeru-fix", "押して いません");
  await expect(page.getByTestId("tsutaeru-item-shita")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("tsutaeru-item-nani")).toHaveAttribute("data-status", "partial");
  await expect(page.getByTestId("tsutaeru-source")).toHaveAttribute("data-source", "rule");
  await page.screenshot({ path: `${SHOTS}/renraku-2-write-ng.png` });

  // 2回目: 書き足す → 伝わる → ヘンディさんの 返事
  await page.getByTestId("tsutaeru-input-shita").fill("リンクは おして いません。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "true");
  await expect(panel).toHaveAttribute("data-passed", "true");
  await expectText(page, "tsutaeru-reply", "知らせて");
  await page.screenshot({ path: `${SHOTS}/renraku-3-write-ok.png` });
  await page.getByTestId("tsutaeru-next").click();
  await expect.poll(async () => (await play(page)).panel).toBeNull();

  // ── NMチャットで みんなに 知らせる ──
  await openPanel(page, "nmchat", "post:ayashii-mail");
  await expect(page.getByTestId("nmchat")).toBeVisible();
  await expect(page.getByTestId("renraku-post")).toBeVisible();
  await expect(page.getByTestId("nmchat-close")).toHaveCount(0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/renraku-4-post.png` });

  // 1回目: して ほしい ことが 無い → 送れない
  await page.getByTestId("renraku-post-input-dare").fill("みなさん、");
  await page.getByTestId("renraku-post-input-nani").fill("怪しい メールが 来て います。");
  await page.getByTestId("renraku-post-input-onegai").fill("気を つけて ください。");
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "renraku-post-verdict", "まだ 送れません");
  await expectText(page, "renraku-post-fix", "ないで ください");
  await expect(page.getByTestId("renraku-post-mine")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/renraku-5-post-ng.png` });

  // 2回目: 送れる → 自分の 文・メンバーの 返事・リアクション →「とじる」
  await page.getByTestId("renraku-post-input-onegai").fill("リンクを 押さないで ください。");
  await page.getByTestId("renraku-post-send").click();
  await expectText(page, "renraku-post-mine", "押さないで");
  await expect(page.getByTestId("renraku-post")).toHaveCount(0);
  await expect(page.getByTestId("renraku-post-reply")).toHaveCount(3);
  await expectText(page, "renraku-reactions", "👍");
  await expect(page.getByTestId("renraku-post-done")).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/renraku-6-post-ok.png` });
  await page.getByTestId("nmchat-close").click();
  await expect.poll(async () => (await play(page)).panel).toBeNull();

  // 答えの 記録: 選んだ 伝え方・書いた 文（不合格と 合格）・チャットの 文
  await expect
    .poll(async () => (await answers(page)).map((a) => `${a.item_id}=${a.result}`), {
      timeout: 20_000,
    })
    .toEqual([
      "free:tsutaeru:ayashii-mail:way=ok",
      "tsutaeru:ayashii-mail:write=ng",
      "tsutaeru:ayashii-mail:write=ok",
      "nmchat-post:ayashii-mail=ng",
      "nmchat-post:ayashii-mail=ok",
    ]);
  const all = await answers(page);
  expect(all[0]!.answer).toBe("声で 言う");
  expect(all[2]!.answer).toContain("おして いません");
});

test("声（にせの 相手）: 型を 見て 言う で 3回 言えない → 見本を いっしょに 読む", async ({
  page,
}) => {
  await start(page);
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: [
        "ヘンディさん、怪しい メールが 来ました。",
        "",
        "ヘンディさん、メールです。",
        "ヘンディさん、今 いいですか。怪しい メールを 見つけました。リンクは 押して いません。",
      ],
    };
  });
  await openPanel(page, "tsutaeru", "ayashii-mail");
  await page.getByTestId("tsutaeru-way-kata").click();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-way", "kata");
  await expectText(page, "tsutaeru-kata", "見つけました");
  const mic = page.getByTestId("tsutaeru-mic");
  const say = async () => {
    await expect(mic).toBeEnabled();
    await expect(mic).toHaveAttribute("data-phase", "listen");
    await mic.click();
    await expect(mic).toHaveAttribute("data-phase", "talking");
    await mic.click();
  };

  // 1回目: して いない ことが 無い
  await say();
  await expectText(page, "tsutaeru-heard", "怪しい");
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "tsutaeru-fix", "押して いません");
  await page.screenshot({ path: `${SHOTS}/renraku-7-kata-ng.png` });
  // 2回目: 聞こえない
  await say();
  await expect(page.getByTestId("tsutaeru-unclear")).toBeVisible();
  // 3回目: 言えない → 見本を いっしょに 読む。
  await say();
  await expect(page.getByTestId("tsutaeru-together")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("tsutaeru-kata")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/renraku-8-together.png` });
  // 見本を 読む → 通る → ヘンディさんの 返事
  await say();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-passed", "true");
  await expect(page.getByTestId("tsutaeru-reply")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/renraku-9-voice-ok.png` });
  await page.getByTestId("tsutaeru-next").click();
  await expect.poll(async () => (await play(page)).panel).toBeNull();
  await expect
    .poll(async () => (await answers(page)).map((a) => `${a.item_id}=${a.result}`), {
      timeout: 20_000,
    })
    .toEqual([
      "free:tsutaeru:ayashii-mail:way=ok",
      "tsutaeru:ayashii-mail:kata=ng",
      "tsutaeru:ayashii-mail:kata=ng",
      "tsutaeru:ayashii-mail:kata=part",
    ]);
});

test("声（にせの 相手）: 聞きとりが 遅れて 届いても「聞こえない」に しない", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: [
        "ヘンディさん、今 いいですか。怪しい メールを 見つけました。リンクは 押して いません。",
      ],
      slow: { heardLateMs: 1000 },
    };
  });
  await openPanel(page, "tsutaeru", "ayashii-mail");
  await page.getByTestId("tsutaeru-way-kata").click();
  const mic = page.getByTestId("tsutaeru-mic");
  await expect(mic).toBeEnabled();
  await mic.click();
  await expect(mic).toHaveAttribute("data-phase", "talking");
  await mic.click();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-passed", "true", {
    timeout: 15_000,
  });
  await expect(page.getByTestId("tsutaeru-unclear")).toHaveCount(0);
});

test("声が つながらない: 声で 言う → 自動で 書くに", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [], fail: "network" };
  });
  await openPanel(page, "tsutaeru", "ayashii-mail");
  await page.getByTestId("tsutaeru-way-voice").click();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-way", "write");
  await expect(page.getByTestId("tsutaeru-auto-write")).toBeVisible();
  await expect(page.getByTestId("tsutaeru-input-yobikake")).toBeVisible();
});

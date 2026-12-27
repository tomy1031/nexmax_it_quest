import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * N5 目線の 見直し（2026-12-15）の 直し。
 * - 路線図の クイズ: 画面の 向きに よらず 線と 駅が 一致し、凡例と 駅名が 重ならない。
 * - スマホの 幅: セリフと 判定の 文が 1字ずつ 縦に ならばない。ボタンが 画面の 外に 出ない。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  line: unknown;
  verdict: unknown;
  choice: { options: string[] } | null;
  panel: { id: string } | null;
  tip: string | null;
  timeCard: unknown;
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

async function open(page: Page, url: string) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low" },
        version: 1,
      }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = {
      name: "ソク ピセット",
      nickname: "ソク",
      hasPhoto: false,
    };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto(url);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** stop が true を 返すまで 台本を 進める。 */
async function advanceUntil(page: Page, stop: (p: Play) => boolean) {
  const deadline = Date.now() + 6 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (stop(p)) return p;
    if (p.wordPreview) await passWordPreview(page);
    else if (p.wordCheck) await quest(page, "closeWords");
    else if (p.tip) await page.getByTestId("tip-close").click();
    else if (p.panel?.id === "nmchat") {
      await page.getByTestId("channel-onboarding").click();
      await page.getByTestId("nmchat-close").click();
    } else if (p.timeCard || p.verdict || p.line) await quest(page, "advance");
    else if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    await page.waitForTimeout(120);
  }
  throw new Error("時間切れ");
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 1280, height: 720 },
  { width: 320, height: 680 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`任意の 路線図: 画像だけを見て元の検索へ戻る（${size.width}x${size.height}）`, async ({
    page,
  }) => {
    test.setTimeout(110_000);
    await page.setViewportSize(size);
    await open(page, "/stage/stage1?fast=1&from=s00-yoru");
    await advanceUntil(page, (p) => p.panel?.id === "route-search");
    await page.getByTestId("nav-reference").click();
    const panel = page.getByTestId("nav-reference-panel");
    const close = page.getByTestId("nav-reference-close");
    const overview = panel.getByTestId("osaka-rail-overview");
    const image = overview.getByRole("img", { name: /地下鉄/ });
    // 押せる ことば（gloss-word）は 数えない
    await expect(
      panel.getByRole("button").and(page.locator(":not([data-testid=gloss-word])")),
    ).toHaveCount(3);
    await expect(panel.locator("p, ul, ol")).toHaveCount(0);
    await expect(panel.getByRole("link")).toHaveCount(2);
    await expect(panel.getByRole("link", { name: "PDL1.0" })).toBeVisible();
    await expect(close).toBeInViewport();
    await expect(close).toBeFocused();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(2758);
    const map = (await overview.boundingBox())!;
    const button = (await close.boundingBox())!;
    expect(button.y + button.height).toBeLessThanOrEqual(map.y);
    if (size.width <= 672 || size.height <= 544) {
      const toolbar = (await page.locator("[data-stage-toolbar]").boundingBox())!;
      expect(button.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
    }
    const fit = (await image.boundingBox())!;
    expect(fit.width).toBeLessThanOrEqual(map.width + 1);
    expect(fit.height).toBeLessThanOrEqual(map.height + 1);
    await page.screenshot({ path: `${SHOTS}/review-routemap-${size.width}x${size.height}.png` });
    const zoomIn = page.getByTestId("osaka-zoom-in");
    const zoomOut = page.getByTestId("osaka-zoom-out");
    const horizontalOverflow = () =>
      overview.evaluate((element) => element.scrollWidth - element.clientWidth);
    for (
      let i = 0;
      i < 5 && (await horizontalOverflow()) <= 0 && (await zoomIn.isEnabled());
      i += 1
    ) {
      await zoomIn.click();
    }
    await expect.poll(horizontalOverflow).toBeGreaterThan(0);
    expect(
      await overview.evaluate((element) => {
        element.scrollLeft = 80;
        return element.scrollLeft;
      }),
    ).toBeGreaterThan(0);
    for (let i = 0; i < 6 && (await zoomOut.isEnabled()); i += 1) await zoomOut.click();
    await expect(zoomOut).toBeDisabled();
    await close.press("Enter");
    await expect(page.getByTestId("nav-destination")).toBeVisible();
    await expect(page.getByTestId("nav-reference")).toBeFocused();
  });
}

test("スマホの 幅（390x844）: セリフと 判定の 文が 縦に ならばず、ボタンが 画面の 中に ある", async ({
  page,
}) => {
  test.setTimeout(8 * 60 * 1000);
  await page.setViewportSize({ width: 390, height: 844 });
  // 顔の 絵つきの セリフ（ネクマックス）
  await open(page, "/stage/security?fast=1");
  const p = await advanceUntil(page, (x) => Boolean(x.line));
  expect(p.line).toBeTruthy();
  await expect(page.getByTestId("dialogue")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/review-phone-dialogue.png` });
  const d = await page.evaluate(() => {
    const dlg = document.querySelector("[data-testid=dialogue]")!;
    const text = dlg.querySelector("span.text-ink")!.getBoundingClientRect();
    const btns = ["dialogue-speak", "dialogue-next"].map((id) =>
      document.querySelector(`[data-testid=${id}]`)!.getBoundingClientRect(),
    );
    return {
      textW: text.width,
      right: Math.max(...btns.map((b) => b.right)),
      left: Math.min(...btns.map((b) => b.left)),
      vw: window.innerWidth,
    };
  });
  expect(d.textW).toBeGreaterThan(180);
  expect(d.right).toBeLessThanOrEqual(d.vw);
  expect(d.left).toBeGreaterThanOrEqual(0);

  // 判定（コンビニの 選ぶ 問題で 選択肢 0 = 不正解）
  await open(page, "/stage/konbini?fast=1");
  await advanceUntil(page, (x) => Boolean(x.choice) && !x.verdict && !x.line);
  await page.getByTestId("choice-0").click();
  await expect(page.getByTestId("verdict")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/review-phone-verdict.png` });
  const v = await page.evaluate(() => {
    const el = document.querySelector("[data-testid=verdict]")!;
    const text = el.querySelector("span.text-2xl")!.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    return { textW: text.width, right: b.right, vw: window.innerWidth };
  });
  expect(v.textW).toBeGreaterThan(180);
  expect(v.right).toBeLessThanOrEqual(v.vw);
});

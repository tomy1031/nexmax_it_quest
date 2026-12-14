import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * ライブラリの ゲームコーナー: 空気読み〜IT業界編〜（docs/design/11_ネクストメイクライブラリ.md §ゲーム: 空気読み）。
 * iframe で ゲームが 開き、最初の 場面で 赤い 人を 押して あいさつでき、もどる ボタンで ライブラリに もどる。
 */
const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

test("空気読み: ゲームが 開いて 最初の 場面を 遊べ、ライブラリへ もどれる", async ({ page }) => {
  await page.goto("/library/game/kuuki-yomi");
  // /library は 3D の 図書館なので、ゲーム機の わくが 開くまで 少し かかる
  await expect(page.getByTestId("kuuki-yomi")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("kuuki-frame")).toBeAttached();
  await expect(page.getByTestId("kuuki-loading")).toBeHidden({ timeout: 30_000 });
  // キーボードが すぐ ゲームに 届く（読みおえたら iframe に フォーカス）
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe("IFRAME");
  await page.screenshot({ path: `${SHOTS}/library-kuuki-title.png` });

  const game = page.frameLocator('[data-testid="kuuki-frame"]');
  // タイトル → はじめての 人への 説明 → 章の 一覧
  await game.locator("#t-start").click();
  const guideOk = game.locator(".guide-sheet [data-a=ok]");
  if (await guideOk.isVisible({ timeout: 3000 }).catch(() => false)) await guideOk.click();
  await page.screenshot({ path: `${SHOTS}/library-kuuki-map.png` });

  // 1-1「朝の オフィス」: 場面の 説明を 押して 始め、歩いて いる うちに 赤い 人を 押して あいさつ
  await game.locator('.st-chip[data-id="1-1"]').click();
  // 「タップして スタート」を 押す。まん中を 押すと、説明の 文の ことば（点線）に 当たって 辞書が 開き、場面が 始まらない
  await game.locator("#scr-play .intro-go").click();
  const me = game.getByRole("button", { name: "You (tap to greet)" });
  // うしろで 3D の 図書館が 動いて いて、遅い 機械では 5秒では 出ない ことが ある
  await expect(me).toBeVisible({ timeout: 30_000 });
  // 歩いて 動いて いるので、止まるのを 待たずに 押す（すわる 前に 押すと「よくできた」）
  // 遅い 機械では 動いて いる 人の 上を 押しそこねる ことが あるので、判定が 出るまで 3回まで 押す
  for (let i = 0; i < 3; i += 1) {
    await me.click({ force: true }).catch(() => undefined);
    if (
      await game
        .locator(".verdict")
        .isVisible({ timeout: 5_000 })
        .catch(() => false)
    )
      break;
  }
  // ゲームの 時計は 1こま 64ms までしか 進まない。CI の 遅い 機械で こまが 落ちると、ゲームの 中の
  // 時間も 遅れて 判定が 出るまで 10秒を こえる ことが ある（2026-12-11 の CI で 2回）。
  // 判定は 押してから ゲームの 時間で 2.9秒 あと（46コマ 以上）。うしろの 3D の 図書館も 描くので、長めに 待つ
  await expect(game.locator(".verdict")).toBeVisible({ timeout: 60_000 });
  await expect(game.locator(".verdict")).toHaveClass(/great/);
  await page.screenshot({ path: `${SHOTS}/library-kuuki-verdict.png` });

  // ゲームの 中の 記録（ゲーム自身の かぎ）に 1-1 が 残る
  const best = await page.evaluate(() => localStorage.getItem("kuukiyomi-it.v2") ?? "");
  expect(best).toContain("1-1");

  await page.getByTestId("kuuki-back").click();
  await expect(page).toHaveURL(/\/library$/);
});

test("空気読み: 50の 場面を ぜんぶ 遊ぶと 合図が 届き、記録が 残る", async ({ page }) => {
  await page.goto("/library/game/kuuki-yomi");
  await expect(page.getByTestId("kuuki-frame")).toBeAttached({ timeout: 60_000 });
  await expect(page.getByTestId("kuuki-loading")).toBeHidden({ timeout: 30_000 });
  await expect(page.getByTestId("kuuki-done")).toBeHidden();

  // ゲームの 記録の 入口（nexmax-bridge.js が 包む KY.store.recordBest）で 全部の 場面を 記録する
  const frame = await (await page.getByTestId("kuuki-frame").elementHandle())!.contentFrame();
  expect(frame?.url()).toContain("tools/kuuki-yomi/index.html");
  await frame!.waitForFunction(
    () => (window as unknown as { KY?: { stages: unknown[] } }).KY?.stages.length,
  );
  const total = await frame!.evaluate(() => {
    const KY = (
      window as unknown as {
        KY: { stages: { id: string }[]; store: { recordBest: (id: string, g: string) => void } };
      }
    ).KY;
    for (const s of KY.stages) KY.store.recordBest(s.id, "ok");
    return KY.stages.length;
  });
  expect(total).toBe(50);

  await expect(page.getByTestId("kuuki-done")).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:library-kuuki"));
  expect(saved).toContain("doneAt");
  await page.screenshot({ path: `${SHOTS}/library-kuuki-done.png` });
});

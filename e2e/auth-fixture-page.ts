import { test as base, type BrowserContext, type Page } from "@playwright/test";
import { fixtureStorageState } from "../scripts/playwright_auth_fixture.mjs";

/**
 * 2人目の 端末の 画面を 開く。検証用の2台はアカウントのクッキーとブラウザの保存を共有しない。
 * テストが 終わったら、ここで 開いた 画面を 必ず 閉じる。閉じないと 3D が 裏で 動き続け、
 * 同じ 組の あとの テストが 全部 遅く なる（2026-12-23 の CI で shukudai3 が 落ちた 原因）。
 */
export const test = base.extend<{ openSecondPage: (page: Page) => Promise<Page> }>({
  // eslint-disable-next-line no-empty-pattern
  openSecondPage: async ({}, provide) => {
    const opened: BrowserContext[] = [];
    await provide(async (page) => {
      const origin = new URL(page.url());
      const context = await page
        .context()
        .browser()!
        .newContext({
          baseURL: origin.origin,
          storageState: fixtureStorageState(Number(origin.port)),
          viewport: page.viewportSize(),
        });
      opened.push(context);
      return context.newPage();
    });
    await Promise.all(opened.map((context) => context.close()));
  },
});

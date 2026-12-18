import type { Page } from "@playwright/test";
import { fixtureStorageState } from "../scripts/playwright_auth_fixture.mjs";

/** 検証用の2台はアカウントのクッキーとブラウザの保存を共有しない。 */
export async function newAuthFixturePage(page: Page): Promise<Page> {
  const origin = new URL(page.url());
  const context = await page
    .context()
    .browser()!
    .newContext({
      baseURL: origin.origin,
      storageState: fixtureStorageState(Number(origin.port)),
      viewport: page.viewportSize(),
    });
  return context.newPage();
}

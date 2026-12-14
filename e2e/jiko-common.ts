import { expect, type Page } from "@playwright/test";

/**
 * 自己紹介の 準備の 画面（docs/design/17_自己紹介.md §2）を テンプレートで うめる 手順。
 * jiko.spec.ts と stage1.spec.ts（入社式を 通す）で 使う。
 * 名前は はじめから 入って いる（ニックネーム）。勉強は 例の 札、食べ物・好きな もの・行きたい 所・したい ことは 絵の カード、
 * とくに 好きな ものは 書く。shots を 渡すと 写真を 撮る。
 */
export async function fillJikoPrep(
  page: Page,
  o: { shots?: string; name?: string; food?: string; place?: string } = {},
): Promise<void> {
  const shot = async (name: string) => {
    if (o.shots) {
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${o.shots}-${name}.png` });
    }
  };
  await expect(page.getByTestId("jiko-prep")).toBeVisible();
  await shot("01-mode");
  await page.getByTestId("jiko-mode-template").click();
  // 1. 名前
  await expect(page.getByTestId("jiko-q-name")).toBeVisible();
  if (o.name) await page.getByTestId("jiko-a-input").fill(o.name);
  await expect(page.getByTestId("jiko-a-input")).not.toHaveValue("");
  await shot("02-name");
  await page.getByTestId("jiko-prep-next").click();
  // 2. 勉強して いる こと（例の 札を 押す）
  await expect(page.getByTestId("jiko-q-major")).toBeVisible();
  await page.getByTestId("jiko-a-chip").first().click();
  await page.getByTestId("jiko-prep-next").click();
  // 3. 食べ物（何も 入れずに 次へ → 注意。絵の カードで 選ぶ）
  await expect(page.getByTestId("jiko-q-food")).toBeVisible();
  await page.getByTestId("jiko-prep-next").click();
  await expect(page.getByTestId("jiko-warn")).toBeVisible();
  await page.getByTestId(`jiko-a-card-${o.food ?? "sushi"}`).click();
  await expect(page.getByTestId("jiko-warn")).toHaveCount(0);
  await shot("03-food");
  await page.getByTestId("jiko-prep-next").click();
  // 4. 好きな もの（カード）＋ とくに 好きな もの（書く。カードだけでは 進めない）
  await expect(page.getByTestId("jiko-q-like")).toBeVisible();
  await page.getByTestId("jiko-a-card-anime").click();
  await page.getByTestId("jiko-prep-next").click();
  await expect(page.getByTestId("jiko-warn")).toBeVisible();
  await page.getByTestId("jiko-b-input").fill("ドラえもん");
  await shot("04-like");
  await page.getByTestId("jiko-prep-next").click();
  // 5. 行きたい 所と したい こと（どちらも カード）
  await expect(page.getByTestId("jiko-q-place")).toBeVisible();
  await page.getByTestId(`jiko-a-card-${o.place ?? "kyoto"}`).click();
  await page.getByTestId("jiko-b-card-hanami").click();
  await shot("05-place");
  await page.getByTestId("jiko-prep-next").click();
  // できた 文
  await expect(page.getByTestId("jiko-intro")).toBeVisible();
  await expect(page.getByTestId("jiko-intro-line")).toHaveCount(7);
  await shot("06-intro");
  await page.getByTestId("jiko-prep-done").click();
}

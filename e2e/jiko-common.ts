import { expect, type Page } from "@playwright/test";

/**
 * 自己紹介の 準備の 画面（docs/design/17_自己紹介.md §2）を テンプレートで うめる 手順。
 * jiko.spec.ts と stage1.spec.ts（入社式を 通す）で 使う。
 * はじめは「自分で 書く」なので「テンプレートを 使う」に 切りかえる。例の 札と 絵の カードは「ヒントを 見る」を 押すと 出る。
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
  // はじめは 自分で 書く・ヒントは 出て いない
  await expect(page.getByTestId("jiko-prep")).toHaveAttribute("data-mode", "free");
  await expect(page.getByTestId("jiko-free-input")).toBeVisible();
  await expect(page.getByTestId("jiko-hint")).toHaveCount(0);
  await shot("01-mode");
  await page.getByTestId("jiko-mode-template").click();
  await expect(page.getByTestId("jiko-prep")).toHaveAttribute("data-mode", "template");
  const hint = async () => {
    await expect(page.locator("[data-testid$=-card-],[data-testid=jiko-a-chip]")).toHaveCount(0);
    await page.getByTestId("jiko-hint-btn").click();
  };
  // 1. 名前
  await expect(page.getByTestId("jiko-q-name")).toBeVisible();
  if (o.name) await page.getByTestId("jiko-a-input").fill(o.name);
  await expect(page.getByTestId("jiko-a-input")).not.toHaveValue("");
  await shot("02-name");
  await page.getByTestId("jiko-prep-next").click();
  // 2. 勉強して いる こと（例の 札を 押す）
  await expect(page.getByTestId("jiko-q-major")).toBeVisible();
  await hint();
  await page.getByTestId("jiko-a-chip").first().click();
  await page.getByTestId("jiko-prep-next").click();
  // 3. 食べ物（何も 入れずに 次へ → 注意。絵の カードで 選ぶ）
  await expect(page.getByTestId("jiko-q-food")).toBeVisible();
  await page.getByTestId("jiko-prep-next").click();
  await expect(page.getByTestId("jiko-warn")).toBeVisible();
  await hint();
  await page.getByTestId(`jiko-a-card-${o.food ?? "sushi"}`).click();
  await expect(page.getByTestId("jiko-warn")).toHaveCount(0);
  await shot("03-food");
  await page.getByTestId("jiko-prep-next").click();
  // 4. 好きな もの（カード）＋ とくに 好きな もの（書く。カードだけでは 進めない）
  await expect(page.getByTestId("jiko-q-like")).toBeVisible();
  await hint();
  await page.getByTestId("jiko-a-card-anime").click();
  await page.getByTestId("jiko-prep-next").click();
  await expect(page.getByTestId("jiko-warn")).toBeVisible();
  await page.getByTestId("jiko-b-input").fill("ドラえもん");
  await shot("04-like");
  await page.getByTestId("jiko-prep-next").click();
  // 5. 行きたい 所と したい こと（どちらも カード）
  await expect(page.getByTestId("jiko-q-place")).toBeVisible();
  await hint();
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

/**
 * 準備の 画面を「自分で 書く」（はじめの 形）で うめる。食べ物は ヒントを 開いて 絵の カードで 言葉を 入れる。
 * ヒントは 押す まで 出ない こと・文の 形と 例が 出る ことも 確かめる。
 */
export async function fillJikoPrepFree(page: Page, o: { shots?: string } = {}): Promise<void> {
  const shot = async (name: string) => {
    if (o.shots) {
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${o.shots}-${name}.png` });
    }
  };
  const box = page.getByTestId("jiko-free-input");
  const next = () => page.getByTestId("jiko-prep-next").click();
  await expect(page.getByTestId("jiko-prep")).toHaveAttribute("data-mode", "free");
  await expect(page.getByTestId("jiko-q-name")).toBeVisible();
  await expect(page.getByTestId("jiko-hint")).toHaveCount(0);
  await box.fill("ダラと もうします");
  await next();
  await expect(page.getByTestId("jiko-q-major")).toBeVisible();
  await box.fill("ITを 勉強して います");
  await next();
  // 食べ物: ヒントを 開く → 文の 形・例・絵の カード → 押すと 言葉が 入る
  await expect(page.getByTestId("jiko-q-food")).toBeVisible();
  await expect(page.getByTestId("jiko-hint")).toHaveCount(0);
  await expect(page.locator("[data-testid^=jiko-a-card-]")).toHaveCount(0);
  await page.getByTestId("jiko-hint-btn").click();
  await expect(page.getByTestId("jiko-hint")).toBeVisible();
  // ふりがなは 漢字ごとに 付く（食た べ 物もの）ので、字の 間を あけて 見る
  await expect(page.getByTestId("jiko-hint-form")).toContainText(/食.*べ.*物/);
  await box.fill("日本の 食べ物では、");
  await page.getByTestId("jiko-a-card-takoyaki").click();
  await expect(box).toHaveValue("日本の 食べ物では、たこ焼き");
  await box.fill("日本の 食べ物では、たこ焼きが 好きです");
  await shot("free-food-hint");
  // ヒントを しまう
  await page.getByTestId("jiko-hint-btn").click();
  await expect(page.getByTestId("jiko-hint")).toHaveCount(0);
  await next();
  await expect(page.getByTestId("jiko-q-like")).toBeVisible();
  // 日本語で ない 文は 進めない
  await box.fill("anime");
  await next();
  await expect(page.getByTestId("jiko-warn")).toBeVisible();
  await box.fill("アニメが 好きです");
  await next();
  await expect(page.getByTestId("jiko-q-place")).toBeVisible();
  await box.fill("大阪に 行きたいです");
  await next();
  await expect(page.getByTestId("jiko-intro")).toBeVisible();
  await expect(page.getByTestId("jiko-intro-line")).toHaveCount(7);
  await page.getByTestId("jiko-prep-done").click();
}

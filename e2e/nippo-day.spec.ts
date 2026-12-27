import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 授業の おわりの 日報（docs/design/05_先生の画面.md §14）。ステージの 途中で 開いて 書いて、続きに もどる。
 * 次に 開いた とき（再読み込み）に、ステージ選択の「前の 日報の つづき」から 同じ 場面に もどる。
 * 判定は はっきり 出す（空・＿＿ が 残る・日本語で ない → 「まだ 出せません。」）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = { sectionId: string; stageId: string; line: { text: string } | null };
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());

type Fake = {
  rows: unknown[];
  answers?: { item_id: string; answer: string; section_id: string }[];
};

test("ステージの 途中で 日報を 開いて 書く → 続きに もどる → 次に 開くと 続きから", async ({
  page,
}) => {
  test.setTimeout(6 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // ログインして いる 学生の 代わり（答えの 記録が にせの DB に 入る）
  await page.addInitScript(() => {
    const w = window as unknown as { __fakeProgress?: Fake };
    w.__fakeProgress ??= { rows: [] };
  });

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
    localStorage.removeItem("nexmax-it-quest:nippo");
  });
  // 日報を まだ 書いて いない ときは「前の 日報の つづき」は 出ない
  await page.goto("/stages");
  await expect(page.getByTestId("next-stage-shortcut")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("nippo-resume")).toHaveCount(0);

  await page.goto("/stage/stage1?fast=1&from=s04-crossing");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  await expect
    .poll(async () => (await play(page)).sectionId, { timeout: 60_000 })
    .toBe("s04-crossing");
  await page.waitForTimeout(1500);

  // HUD の「日報」は、場面の 途中でも 押せる（ことばの 予告が 出て いても 上に 出る）
  await page.getByTestId("hud-nippo").click();
  const note = page.getByTestId("nippo-day");
  await expect(note).toBeVisible();
  await expect(note).toHaveAttribute("data-state", "write");
  await expect(page.getByTestId("nippo-day-here")).toContainText("ボタン");
  // 文の 形を 先に 見せる
  await expect(page.getByTestId("nippo-form-did-0")).toContainText("しました");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/nippo-day-1-open.png` });

  // 1回目: 何も 書かずに 出す → 不合格を はっきり
  await page.getByTestId("nippo-day-send").click();
  await expect(page.getByTestId("nippo-day-ng")).toContainText("まだ");
  await expect(page.getByTestId("nippo-row-did")).toHaveAttribute("data-status", "empty");
  await page.screenshot({ path: `${SHOTS}/nippo-day-2-empty.png` });

  // 2回目: 文の 形を 入れた だけ（＿＿ が 残る）→ まだ 出せない
  await page.getByTestId("nippo-form-did-1").click();
  await expect(page.getByTestId("nippo-input-did")).toHaveValue("今日は ＿＿ まで しました。");
  await page.getByTestId("nippo-day-send").click();
  await expect(page.getByTestId("nippo-row-did")).toHaveAttribute("data-status", "blank");
  await expect(page.getByTestId("nippo-day-ng")).toContainText("自分");

  // ヒントの 札（今日の 場面）で ＿＿ に 言葉が 入る
  await page.getByTestId("nippo-hint-did").click();
  await expect(page.getByTestId("nippo-chips-did")).toBeVisible();
  await page
    .getByTestId("nippo-chips-did")
    .getByRole("button", { name: /ボタンの/ })
    .click();
  await expect(page.getByTestId("nippo-input-did")).toHaveValue(
    "今日は 押しボタンの 信号 まで しました。",
  );
  // 「次に すること」を 英語だけで 書く → 日本語で 書く ように 言われる
  await page.getByTestId("nippo-input-next").fill("test");
  await page.getByTestId("nippo-day-send").click();
  await expect(page.getByTestId("nippo-row-next")).toHaveAttribute("data-status", "notJa");
  await expect(page.getByTestId("nippo-day-ng")).toContainText("日本語");
  await page.screenshot({ path: `${SHOTS}/nippo-day-3-notja.png` });
  // 「次に すること」は 形を 使って 自分で 書く。「わかったこと」は 書かなくても 出せる
  await page.getByTestId("nippo-form-next-0").click();
  await page.getByTestId("nippo-input-next").fill("次は 定期券を 買います。");
  await page.getByTestId("nippo-day-send").click();
  await expect(note).toHaveAttribute("data-state", "sent");
  await expect(page.getByTestId("nippo-day-count")).toContainText("2つ");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/nippo-day-4-sent.png` });

  // 端末に 残る・答えの 記録に 送る（先生の 画面の 書く 答え）
  const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:nippo"));
  expect(saved).toContain("今日は 押しボタンの 信号 まで しました。");
  expect(saved).toContain("s04-crossing");
  await expect
    .poll(async () =>
      page.evaluate(() =>
        ((window as unknown as { __fakeProgress: Fake }).__fakeProgress.answers ?? [])
          .filter((r) => r.item_id.startsWith("free:nippo-day:"))
          .map((r) => `${r.item_id}=${r.answer}@${r.section_id}`),
      ),
    )
    .toEqual([
      "free:nippo-day:did=今日は 押しボタンの 信号 まで しました。@s04-crossing",
      "free:nippo-day:next=次は 定期券を 買います。@s04-crossing",
    ]);

  // つづける → 日報が 閉じて、同じ 場面の 続き（台本は 止まって いない）
  await page.getByTestId("nippo-day-continue").click();
  await expect(note).toHaveCount(0);
  expect((await play(page)).sectionId).toBe("s04-crossing");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/nippo-day-5-continue.png` });

  // もう一度 開くと、今日の 日報を 書き直せる（前の 文が 入って いる）
  await page.getByTestId("hud-nippo").click();
  await expect(page.getByTestId("nippo-input-did")).toHaveValue(
    "今日は 押しボタンの 信号 まで しました。",
  );
  await page.getByTestId("nippo-input-learned").fill("押しボタンの 信号が わかりました。");
  await page.getByTestId("nippo-day-send").click();
  await expect(page.getByTestId("nippo-day-count")).toContainText("ぜんぶ");
  // 今日は ここまで → ステージ選択へ
  await page.getByTestId("nippo-day-stop").click();
  await expect(page).toHaveURL(/\/stages/);

  // 次の 授業（再読み込み）: 「前の 日報の つづき」から 同じ 場面に もどる
  await page.reload();
  const resume = page.getByTestId("nippo-resume");
  await expect(resume).toBeVisible({ timeout: 30_000 });
  await expect(resume).toHaveAttribute("data-section", "s04-crossing");
  await expect(resume).toContainText("ボタン");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/nippo-day-6-resume.png` });
  await resume.click();
  await expect(page).toHaveURL(/\/stage\/stage1\?from=s04-crossing/);
  await page.goto("/stage/stage1?fast=1&from=s04-crossing");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  await expect
    .poll(async () => (await play(page)).sectionId, { timeout: 60_000 })
    .toBe("s04-crossing");
  expect(errors).toEqual([]);
});

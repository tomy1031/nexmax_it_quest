import { expect, test, type Page } from "@playwright/test";
import { passListening, passManga, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「レビューの コメント」（docs/design/09_チケットと朝礼.md §10）を 最初から 最後まで 通す。
 * 自分の プルリクエストに ヘンディさんの コメントが 2つ → どの 行の 話か 押す → コードを 直す（CI が もう一度 走る）
 * → 山田さんの よく ない 返事を 見る → 2つの 返事を 自分で 書く → Approve → Merge → 修了証。
 * 行・直し方・返事は 1回目に わざと まちがえる。選ぶ 問題も 1回目に まちがえる。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  stageId: string;
  sectionId: string;
  line: { text: string } | null;
  verdict: unknown;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, ...args: string[]) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (...x: string[]) => void> }).__quest[f!]?.(
        ...(a as string[]),
      ),
    [fn, args] as const,
  );
const targets = (page: Page) =>
  page.evaluate(() =>
    Object.keys(
      (window as unknown as { __quest: { layout: () => { targets: object } } }).__quest.layout()
        .targets,
    ),
  );

async function doPanel(page: Page, mode: string) {
  const panel = page.getByTestId("mypull");
  await expect(panel).toBeVisible();
  const step = mode.split(":")[1];
  await expect(panel).toHaveAttribute("data-step", step!);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/review-${step}-1.png` });

  if (step === "read") {
    // 1つ目（数字の 話）: まちがえて 5行目 → 不正解 → 7行目
    await page.getByTestId("mypr-line-5").click();
    await expect(page.getByTestId("mypr-verdict")).toHaveAttribute("data-ok", "false");
    await expect(page.getByTestId("mypr-verdict")).toContainText("不正解");
    await page.screenshot({ path: `${SHOTS}/review-read-2-miss.png` });
    await page.getByTestId("mypr-line-7").click();
    await expect(page.getByTestId("mypr-verdict")).toHaveAttribute("data-ok", "true");
    await expect(page.getByTestId("mypr-thread-const")).toBeVisible();
    // 2つ目（空白の 話）: 2行目
    await expect(page.getByTestId("mypr-verdict")).toHaveCount(0);
    await page.getByTestId("mypr-line-2").click();
    await expect(page.getByTestId("mypr-verdict")).toHaveAttribute("data-ok", "true");
    await expect(page.getByTestId("mypr-thread-why")).toBeVisible();
  }
  if (step === "fix") {
    await expect(page.getByTestId("mypr-mergebox")).toContainText("Changes requested");
    await expect(page.getByTestId("mypr-mergebox")).toContainText("Merging is blocked");
    // 直すのは 自分で 打つ（選ぶ ボタンは 無い）。1回目は 定数を 作っただけ、2回目は 使う 所も 直す
    const code = page.getByTestId("mypr-code-input");
    const original = await code.inputValue();
    expect(original).toContain("message.length > 500");
    await code.fill(`const MAX_LENGTH = 500;\n${original}`);
    await page.getByTestId("mypr-code-push").click();
    await expect(page.getByTestId("mypr-fix-miss")).toContainText("不正解");
    await expect(page.getByTestId("mypr-fix-miss")).toHaveAttribute("data-miss", "unused");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/review-fix-2-miss.png` });
    await code.fill(
      `const MAX_LENGTH = 500\n${original.replace("message.length > 500", "message.length>MAX_LENGTH")}`,
    );
    await page.getByTestId("mypr-code-push").click();
    await expect(page.getByTestId("mypr-diff")).toHaveAttribute("data-fixed", "true");
    await expect(page.getByTestId("mypr-mergebox")).toHaveAttribute("data-ci", "pending");
    await page.screenshot({ path: `${SHOTS}/review-fix-3-ci.png` });
    await expect(page.getByTestId("mypr-mergebox")).toHaveAttribute("data-ci", "success");
    await expect(page.getByTestId("mypr-check-build")).toContainText("Successful");
    await expect(page.getByTestId("mypr-thread-const")).toContainText("Outdated");
    // 変わった 所には、自分で 打った コードが 出る
    await expect(page.getByTestId("mypr-diff")).toContainText("message.length>MAX_LENGTH");
  }
  if (step === "reply") {
    await expect(page.getByTestId("mypr-bad")).toContainText("OK");
    // 1つ目: 「OK」だけ → 不合格（直した ことが 無い）
    await page.getByTestId("mypr-reply-input-const").fill("OK");
    await page.getByTestId("mypr-reply-send-const").click();
    await expect(page.getByTestId("mypr-reply-miss")).toContainText("不合格");
    await page.getByTestId("mypr-reply-input-const").fill("修正しました。ご確認 お願いします。");
    await page.getByTestId("mypr-reply-send-const").click();
    await expect(page.getByTestId("mypr-reply-ok-const")).toBeVisible();
    // 2つ目: 理由の 形が 無い → 不合格
    await page.getByTestId("mypr-reply-input-why").fill("空白を 消しました。");
    await page.getByTestId("mypr-reply-send-why").click();
    await expect(page.getByTestId("mypr-reply-miss")).toHaveAttribute("data-first", "reason");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/review-reply-2-miss.png` });
    await page
      .getByTestId("mypr-reply-input-why")
      .fill("スペース だけでも 送信 できて しまう からです。");
    await page.getByTestId("mypr-reply-send-why").click();
    await expect(page.getByTestId("mypr-reply-ok-why")).toBeVisible();
    await expect(page.getByTestId("mypr-thread-why")).toContainText("からです");
  }
  if (step === "merge") {
    // 前の 場面で 書いた 返事が 行の 下に 残って いる
    await expect(page.getByTestId("mypr-thread-const")).toContainText("ご確認");
    await expect(page.getByTestId("mypr-mergebox")).toContainText("Changes approved");
    await expect(page.getByTestId("mypr-mergebox")).toContainText("All checks have passed");
    await page.getByTestId("mypr-merge").click();
    await page.getByTestId("mypr-confirm").click();
    await expect(page.getByTestId("mypr-state")).toHaveAttribute("data-state", "merged");
  }
  await expect(page.getByTestId("mypr-done")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/review-${step}-9-done.png` });
  await page.getByTestId("mypr-done").click();
  await expect(panel).toHaveCount(0);
}

async function profile(page: Page) {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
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
}

test("レビューの コメントを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(20 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await profile(page);

  await page.goto("/stage/review?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const sections: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 19 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      continue;
    }
    if (p.sectionId && sections.at(-1) !== p.sectionId) sections.push(p.sectionId);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/review-preview-${p.sectionId}.png` });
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
      if (panels.at(-1) !== key) panels.push(key);
      if (p.panel.id === "manga") {
        await passManga(page, p.panel.mode!);
        continue;
      }
      await page.waitForTimeout(400);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await expect(page.getByTestId("certificate")).toContainText("reason");
        await page.screenshot({ path: `${SHOTS}/review-zz-certificate.png` });
        expect(panels).toEqual([
          "mypull:contact-fix:read",
          "mypull:contact-fix:fix",
          "mypull:contact-fix:reply",
          "mypull:contact-fix:merge",
          "manga:conflict",
          "certificate:",
        ]);
        expect(tips).toEqual(["shiteki", "review-reply"]);
        expect(choices).toBe(1);
        expect([...new Set(sections)]).toEqual(["r01-read", "r02-fix", "r03-reply", "r04-merge"]);
        expect(errors).toEqual([]);
        await page.getByTestId("cert-close").click();
        await expect(page).toHaveURL(/\/stages$/);
        return;
      }
      if (p.panel.id !== "mypull") throw new Error(`知らない 画面: ${key}`);
      await doPanel(page, p.panel.mode ?? "");
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/review-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/review-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1800);
        await page.screenshot({ path: `${SHOTS}/review-stage-${p.sectionId}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      const key = `wait-${p.sectionId}-${w}`;
      if (!seen.has(key)) {
        seen.add(key);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/review-wait-${w.replace(":", "-")}.png` });
        const tg = await targets(page);
        expect(tg).toEqual(expect.arrayContaining(["my-desk", "why-go-kakunin"]));
        // 机の 付せんの なぜ？（台本は 進まない）
        await quest(page, "emit", "click:why-go-kakunin");
        await expect(page.getByTestId("why")).toContainText("ご確認");
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/review-why-go-kakunin.png` });
        await page.getByTestId("why-close").click();
        await expect(page.getByTestId("why")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

test("コードを 自分で 直す: 全角・ヒント・3回 だめなら 見本", async ({ page }) => {
  test.setTimeout(8 * 60 * 1000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await profile(page);
  await page.goto("/stage/review?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  await quest(page, "openPanel", "mypull", "contact-fix:fix");
  const code = page.getByTestId("mypr-code-input");
  await expect(code).toBeVisible();
  await page.getByTestId("mypr-code-tip").click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/review-code-1-start.png` });
  const original = await code.inputValue();
  const miss = page.getByTestId("mypr-fix-miss");
  for (const [text, kind] of [
    [`const MAX_MESSAGE ＝ 500;\n${original}`, "zenkaku"],
    [original.replace("500", "MAX_MESSAGE"), "undefined"],
    [original, "same"],
  ] as const) {
    await code.fill(text);
    await page.getByTestId("mypr-code-push").click();
    await expect(miss).toHaveAttribute("data-miss", kind);
  }
  await expect(page.getByTestId("mypr-code-stuck")).toContainText("const MAX_MESSAGE = 500;");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/review-code-2-stuck.png` });
  await page.getByTestId("mypr-code-skip").click();
  await expect(page.getByTestId("mypr-diff")).toHaveAttribute("data-fixed", "true");
  await expect(page.getByTestId("mypr-mergebox")).toHaveAttribute("data-ci", "success");
  await page.screenshot({ path: `${SHOTS}/review-code-3-done.png` });
});

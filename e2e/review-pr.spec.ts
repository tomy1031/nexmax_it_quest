import { expect, test, type Page } from "@playwright/test";
import { passManga, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「AIと 作って、レビューを もらう」（docs/design/09_チケットと朝礼.md §10）を 最初から 最後まで 通す。
 * AIに 設計書を わたす → できた コードを 設計書と くらべて 直す（プルリクエスト。人数は 2か所）→
 * ヘンディさんの「AIは、どうして 10人に しましたか。」に 答える → AIが 読んだ 古い チケット #30 の 10人を 8人に 直す →
 * ヘンディさんの コメントが 2つ → どの 行の 話か 押す → コードを 直して 定数に する（CI が もう一度 走る）→
 * 山田さんの よく ない 返事を 見て、2つの 返事を 自分で 書く → Approve → Merge → 修了証。
 * 直す 値・行・直し方・返事は 1回目に わざと まちがえる。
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

/** ふりがな（rt）を のぞいた 字。 */
const plain = (page: Page, testid: string) =>
  page
    .getByTestId(testid)
    .first()
    .evaluate((el) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.querySelectorAll("rt, rp").forEach((x) => x.remove());
      return (c.textContent ?? "").replace(/\s+/g, "");
    });
const expectText = (page: Page, testid: string, text: string) =>
  expect.poll(() => plain(page, testid), { timeout: 20_000 }).toContain(text.replace(/\s+/g, ""));

/** AIに 設計書を わたす → AIが ページを 作る → AIが 読んだ 物が 見える。 */
async function aiWatasu(page: Page) {
  await expect(page.getByTestId("sekkeisho")).toHaveAttribute("data-mode", "ai");
  await expect(page.getByTestId("sekkeisho-next")).toHaveCount(0);
  await page.getByTestId("sekkeisho-watasu").click();
  await expect(page.getByTestId("sekkeisho-ai")).toHaveAttribute("data-step", "done");
  await expect(page.getByTestId("sekkeisho-yonda")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/review-ai.png` });
  await page.getByTestId("sekkeisho-next").click();
}

/** AIが 作った コードを 設計書と くらべて 直し、レビューを お願いする。 */
async function naosu(page: Page) {
  await expect(page.getByTestId("sekkei")).toHaveAttribute("data-mode", "naosu");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/review-naosu-1.png` });
  const verdict = page.getByTestId("sekkei-commit-verdict");
  const done = (id: string, v: string) =>
    expect(page.getByTestId(`sekkei-kind-${id}`)).toHaveAttribute("data-done", v);
  // 1回目: 何も 直さないで Commit
  await page.getByTestId("sekkei-commit").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expectText(page, "sekkei-commit-verdict", "required");
  // 文字数（name）と 人数（people の 5行目だけ）を 直す
  await page.getByTestId("sekkei-line-btn-2").click();
  await expect(page.getByTestId("sekkei-line-2")).toHaveAttribute("data-editing", "true");
  await page.getByTestId("sekkei-val-2-maxLength").fill("20");
  await page.getByTestId("sekkei-line-btn-5").click();
  await page.getByTestId("sekkei-val-5-max").fill("8");
  await page.screenshot({ path: `${SHOTS}/review-naosu-2-edit.png` });
  await page.getByTestId("sekkei-commit").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await done("mojisu", "true");
  await done("ninzu", "false");
  await done("hissu", "false");
  // メモの required を false に → のこりは 9行目の 人数だけ
  await page.getByTestId("sekkei-line-btn-7").click();
  await page.getByTestId("sekkei-val-7-required").click();
  await expect(page.getByTestId("sekkei-val-7-required")).toHaveAttribute("data-value", "false");
  await page.getByTestId("sekkei-commit").click();
  await done("hissu", "true");
  await done("ninzu", "false");
  await expectText(page, "sekkei-commit-verdict", "5行目と9行目の2か所");
  await page.screenshot({ path: `${SHOTS}/review-naosu-3-ng.png` });
  await page.getByTestId("sekkei-line-btn-9").click();
  await page.getByTestId("sekkei-val-9-max").fill("8");
  await page.getByTestId("sekkei-commit").click();
  await expect(page.getByTestId("sekkei")).toHaveAttribute("data-phase", "review");
  await done("ninzu", "true");
  // レビューの お願い: 1回目は 足りない
  await page.getByTestId("sekkei-review-input").fill("お願いします。");
  await page.getByTestId("sekkei-review-send").click();
  await expect(page.getByTestId("sekkei-review-verdict")).toHaveAttribute("data-ok", "false");
  await page
    .getByTestId("sekkei-review-input")
    .fill("設計書の とおりに 4か所を 直しました。レビューを お願いします。");
  await page.getByTestId("sekkei-review-send").click();
  await expect(page.getByTestId("sekkei")).toHaveAttribute("data-phase", "done");
  await expect(page.getByTestId("sekkei-review-done")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/review-naosu-4-done.png` });
  await page.getByTestId("sekkei-next").click();
}

/** AIは、どうして 10人に しましたか（1回目は 分からない → 読んだ 物を 見る → 答える）。 */
async function aiKiku(page: Page) {
  await expect(page.getByTestId("sekkeisho")).toHaveAttribute("data-mode", "ai-kiku");
  const say = async (text: string) => {
    await page.getByTestId("sekkeisho-say-input").fill(text);
    await page.getByTestId("sekkeisho-say-send").click();
  };
  await say("分かりません。");
  await expectText(page, "sekkeisho-thread", "読んだ物を、押してみましょう");
  await page.getByTestId("sekkeisho-yonda-ticket").click();
  await expectText(page, "sekkeisho-yonda", "人数は1〜10人です。");
  await say("直す 前の チケットを 読んだからです。");
  await expectText(page, "sekkeisho-thread", "古い物も読みました");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/review-ai-kiku.png` });
  await page.getByTestId("sekkeisho-next").click();
}

/** AIが 読んだ 古い チケットを、設計書と 同じ 数に 直す。 */
async function tickets(page: Page) {
  await expect(page.getByTestId("tickets")).toBeVisible();
  await page.getByTestId("ticket-row-30").click();
  await expect(page.getByTestId("ticket-detail")).toHaveAttribute("data-no", "30");
  await expectText(page, "ticket-detail", "人数は1〜10人です。");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/review-ticket-1.png` });
  // 直す 行: 1回目は ちがう 行、2回目で 人数の 行
  await page.getByTestId("ticket-edit-row-0").click();
  await expect(page.getByTestId("ticket-edit-verdict")).toHaveAttribute("data-ok", "false");
  await page.locator('[data-hint-target="ticket-comment-people"]').click();
  await page.getByTestId("ticket-edit-input").fill("9");
  await page.getByTestId("ticket-edit-ok").click();
  await expect(page.getByTestId("ticket-edit-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("ticket-edit-input").fill("8");
  await page.getByTestId("ticket-edit-ok").click();
  await expect(page.getByTestId("ticket-edit-verdict")).toHaveAttribute("data-ok", "true");
  await expectText(page, "ticket-edit-verdict", "設計書と同じです");
  // コメント: 1回目は 足りない
  await page.getByTestId("ticket-input").fill("直しました。");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-miss")).toBeVisible();
  await page.getByTestId("ticket-input").fill("人数を 8人に 直しました。電話の とおりです。");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/review-ticket-2-done.png` });
  await page.getByTestId("ticket-done").click();
}

async function doPanel(page: Page, mode: string) {
  const panel = page.getByTestId("mypull");
  await expect(panel).toBeVisible();
  const step = mode.split(":")[1];
  await expect(panel).toHaveAttribute("data-step", step!);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/review-${step}-1.png` });

  if (step === "read") {
    // 1つ目（数字の 話）: まちがえて 6行目 → 不正解 → 5行目
    await page.getByTestId("mypr-line-6").click();
    await expect(page.getByTestId("mypr-verdict")).toHaveAttribute("data-ok", "false");
    await expect(page.getByTestId("mypr-verdict")).toContainText("不正解");
    await page.screenshot({ path: `${SHOTS}/review-read-2-miss.png` });
    await page.getByTestId("mypr-line-5").click();
    await expect(page.getByTestId("mypr-verdict")).toHaveAttribute("data-ok", "true");
    await expect(page.getByTestId("mypr-thread-const")).toBeVisible();
    // 2つ目（メモの 話）: 7行目
    await expect(page.getByTestId("mypr-verdict")).toHaveCount(0);
    await page.getByTestId("mypr-line-7").click();
    await expect(page.getByTestId("mypr-verdict")).toHaveAttribute("data-ok", "true");
    await expect(page.getByTestId("mypr-thread-why")).toBeVisible();
  }
  if (step === "fix") {
    await expect(page.getByTestId("mypr-mergebox")).toContainText("Changes requested");
    await expect(page.getByTestId("mypr-mergebox")).toContainText("Merging is blocked");
    // 直すのは 自分で 打つ（選ぶ ボタンは 無い）。1回目は 定数を 作っただけ、2回目は 8が 1つ 残る、3回目は 2つとも
    const code = page.getByTestId("mypr-code-input");
    const original = await code.inputValue();
    expect(original).toContain("max: 8");
    expect(original).toContain("to: 8");
    const miss = page.getByTestId("mypr-fix-miss");
    for (const [text, kind] of [
      [`const MAX_PEOPLE = 8;\n${original}`, "unused"],
      [`const MAX_PEOPLE = 8;\n${original.replace("max: 8", "max: MAX_PEOPLE")}`, "rest"],
    ] as const) {
      await code.fill(text);
      await page.getByTestId("mypr-code-push").click();
      await expect(miss).toContainText("不正解");
      await expect(miss).toHaveAttribute("data-miss", kind);
    }
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/review-fix-2-miss.png` });
    await code.fill(
      `const MAX_PEOPLE = 8\n${original.replace("max: 8", "max:MAX_PEOPLE").replace("to: 8", "to: MAX_PEOPLE")}`,
    );
    await page.getByTestId("mypr-code-push").click();
    await expect(page.getByTestId("mypr-diff")).toHaveAttribute("data-fixed", "true");
    await expect(page.getByTestId("mypr-mergebox")).toHaveAttribute("data-ci", "pending");
    await page.screenshot({ path: `${SHOTS}/review-fix-3-ci.png` });
    await expect(page.getByTestId("mypr-mergebox")).toHaveAttribute("data-ci", "success");
    await expect(page.getByTestId("mypr-check-build")).toContainText("Successful");
    await expect(page.getByTestId("mypr-thread-const")).toContainText("Outdated");
    // 変わった 所には、自分で 打った コードが 出る
    await expect(page.getByTestId("mypr-diff")).toContainText("max:MAX_PEOPLE");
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
    await page.getByTestId("mypr-reply-input-why").fill("メモは 任意に しました。");
    await page.getByTestId("mypr-reply-send-why").click();
    await expect(page.getByTestId("mypr-reply-miss")).toHaveAttribute("data-first", "reason");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/review-reply-2-miss.png` });
    await page
      .getByTestId("mypr-reply-input-why")
      .fill("長いと、お客さまが 途中で やめるからです。");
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

  // にせの DB（答えの 記録が ここに 入る）
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
  await profile(page);

  await page.goto("/stage/review?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const sections: string[] = [];
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 19 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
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
          "sekkeisho:ai",
          "sekkei:naosu",
          "sekkeisho:ai-kiku",
          "tickets:aoba-30",
          "mypull:yoyaku-form:read",
          "mypull:yoyaku-form:fix",
          "mypull:yoyaku-form:reply",
          "mypull:yoyaku-form:merge",
          "manga:conflict",
          "certificate:",
        ]);
        expect(tips).toEqual(["shiteki"]);
        expect([...new Set(sections)]).toEqual([
          "r01-ai",
          "r02-naosu",
          "r03-read",
          "r04-fix",
          "r05-reply",
          "r06-merge",
        ]);
        // 先生の 画面へ 送る 答えの 記録（10秒に 1回 まとめて 送る）
        await page.waitForTimeout(11000);
        {
          const rows = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
            item_id: string;
            answer: string;
            result: string;
          }[];
          const of = (id: string) => rows.filter((r) => r.item_id === id).map((r) => r.result);
          expect(of("sekkei:code")).toEqual(["ng", "ng", "ng", "ok"]);
          expect(
            rows.find((r) => r.item_id === "sekkei:code" && r.result === "ok")?.answer,
          ).toContain("people: required=true, min=1, max=8");
          expect(of("sekkei:review")).toEqual(["ng", "ok"]);
          expect(rows.filter((r) => r.item_id === "free:sekkeisho:ai-kiku:hoka")).toHaveLength(1);
          expect(rows.filter((r) => r.item_id === "free:sekkeisho:ai-kiku:ok")).toHaveLength(1);
          expect(of("ticket:aoba-30:edit-line")).toEqual(["ng", "ok"]);
          expect(of("ticket:aoba-30:edit")).toEqual(["ng", "ok"]);
          expect(of("ticket:aoba-30:comment")).toEqual(["ng", "ok"]);
        }
        expect(errors).toEqual([]);
        await page.getByTestId("cert-close").click();
        await expect(page).toHaveURL(/\/stages$/);
        return;
      }
      if (key === "sekkeisho:ai") await aiWatasu(page);
      else if (key === "sekkei:naosu") await naosu(page);
      else if (key === "sekkeisho:ai-kiku") await aiKiku(page);
      else if (key === "tickets:aoba-30") await tickets(page);
      else if (p.panel.id === "mypull") await doPanel(page, p.panel.mode ?? "");
      else throw new Error(`知らない 画面: ${key}`);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/review-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) throw new Error(`選ぶ 問題は 無い はず: ${p.choice.prompt}`);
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
  await quest(page, "openPanel", "mypull", "yoyaku-form:fix");
  const code = page.getByTestId("mypr-code-input");
  await expect(code).toBeVisible();
  await page.getByTestId("mypr-code-tip").click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/review-code-1-start.png` });
  const original = await code.inputValue();
  const miss = page.getByTestId("mypr-fix-miss");
  for (const [text, kind] of [
    [`const MAX_PEOPLE ＝ 8;\n${original}`, "zenkaku"],
    [original.replace("max: 8", "max: MAX_PEOPLE"), "undefined"],
    [original, "same"],
  ] as const) {
    await code.fill(text);
    await page.getByTestId("mypr-code-push").click();
    await expect(miss).toHaveAttribute("data-miss", kind);
  }
  await expect(page.getByTestId("mypr-code-stuck")).toContainText("const MAX_PEOPLE = 8;");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/review-code-2-stuck.png` });
  await page.getByTestId("mypr-code-skip").click();
  await expect(page.getByTestId("mypr-diff")).toHaveAttribute("data-fixed", "true");
  await expect(page.getByTestId("mypr-mergebox")).toHaveAttribute("data-ci", "success");
  await page.screenshot({ path: `${SHOTS}/review-code-3-done.png` });
});

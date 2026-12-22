import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { passWordPreview } from "./helpers";

/**
 * 仕事「受託：要件定義」の 前半（docs/design/19_案件の構成.md §18）を 通す。Gemini の キーは 無い（決まりで 判定する）。
 * ヘンディさん → メールを 読む → 言葉の 説明（1回目は 形が ちがう・2段目の ヒントで メールが 光る・意味が ちがう）→
 * NMチャット → ルールの 読む 確認 5問（1問目は まちがえる）→ 3D の 事務所で 計算（A は 1回目 まちがえる・B は 夜・C・D）→
 * 15分ごとの 表 → 確かめる 質問（1回目は 質問の 形で ない）→ 上級（E・F）→ 夜の 入口の スタッフ → Excel の 画面 →
 * 会社サイトを 調べる → 気づいた こと と 質問（1回目は 短い・質問の 形で ない）→ 修了証。答えの 記録も 見る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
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
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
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

async function open(page: Page) {
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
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
  });
  await page.goto("/stage/youken?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 💡 を 押して、次の 段を 出す（押せる まで 待つ）。 */
async function hint(page: Page, level: number) {
  const ladder = page.getByTestId("hint-ladder");
  await expect(ladder).toHaveAttribute("data-level", String(level - 1));
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await page.getByTestId("hint-ladder-btn").click();
  await expect(ladder).toHaveAttribute("data-level", String(level));
}

const panel = (page: Page, mode: string) =>
  expect(page.getByTestId("youken")).toHaveAttribute("data-mode", mode);

async function mail(page: Page) {
  await panel(page, "mail");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-mail-1.png` });
  await page.getByTestId("youken-word-shift").click();
  await page.getByTestId("youken-kotoba-input").fill("シフトは 大事");
  await page.getByTestId("youken-check").click();
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "youken-verdict", "形で書きましょう");
  await hint(page, 1);
  await hint(page, 2);
  await expect(page.locator('[data-hint-target="youken-mail"][data-hint-on="1"]')).toHaveCount(1);
  await page.screenshot({ path: `${SHOTS}/youken-mail-2-ng-hint.png` });
  await page.getByTestId("youken-kotoba-input").fill("シフトは、会社の ことです。");
  await page.getByTestId("youken-check").click();
  await expectText(page, "youken-verdict", "意味が少しちがいます");
  await page
    .getByTestId("youken-kotoba-input")
    .fill("シフトは、働く 日と 時間の 予定の ことです。");
  await page.getByTestId("youken-check").click();
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("youken-word-shukei").click();
  await page
    .getByTestId("youken-kotoba-input")
    .fill("集計は、数字を 全部 足して まとめる ことです。");
  await page.getByTestId("youken-check").click();
  await expectText(page, "youken-lead", "説明できました");
  await page.screenshot({ path: `${SHOTS}/youken-mail-3-ok.png` });
  await page.getByTestId("youken-next").click();
}

async function rule(page: Page) {
  await panel(page, "rule");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-rule-1.png` });
  // 1問目は まちがえる（9時間）
  await page.getByTestId("youken-option-1").click();
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "youken-verdict", "不正解");
  for (let i = 0; i < 5; i++) {
    await page.getByTestId("youken-option-0").click();
    await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "true");
    await page.getByTestId("youken-next").click();
  }
  await expectText(page, "youken-lead", "5問できました");
  await page.getByTestId("youken-next").click();
}

async function fillPerson(page: Page, vals: Record<string, string>) {
  for (const [id, v] of Object.entries(vals)) await page.getByTestId(`youken-in-${id}`).fill(v);
  await page.getByTestId("youken-check").click();
}

async function keisan(page: Page) {
  await panel(page, "keisan");
  const k = page.getByTestId("youken-keisan");
  await expect(k).toHaveAttribute("data-stage", "a");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-keisan-1.png` });
  // A: 1回目は 休けいを 引かない（9時間）
  await fillPerson(page, { "work-h": "9", "work-m": "0", yen: "10800" });
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "youken-verdict", "休けいの1時間を引きましょう");
  await expect(page.getByTestId("youken-field-work")).toHaveAttribute("data-ok", "false");
  await fillPerson(page, { "work-h": "８", "work-m": "", yen: "9,600" });
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("youken-next").click();
  // B: 夜の 人（日を またぐ）
  await expect(k).toHaveAttribute("data-stage", "b");
  await page.screenshot({ path: `${SHOTS}/youken-keisan-2-night.png` });
  await fillPerson(page, {
    "futsu-h": "2",
    "futsu-m": "0",
    "shinya-h": "6",
    "shinya-m": "0",
    yen: "11400",
  });
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "c");
  await fillPerson(page, { "work-h": "7", "work-m": "55", yen: "9500" });
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "d");
  await fillPerson(page, { "work-h": "8", "work-m": "10", yen: "9850円" });
  await page.getByTestId("youken-next").click();
  // 15分ごとに まとめた 表
  await expect(k).toHaveAttribute("data-stage", "matome");
  await expectText(page, "youken-matome", "9,300円");
  await expectText(page, "youken-matome", "9,850円");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/youken-keisan-3-matome.png` });
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "ask");
  await page.getByTestId("youken-ask-input").fill("分を 数えます。");
  await page.getByTestId("youken-check").click();
  await expect(page.getByTestId("youken-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("youken-ask-input").fill("働いた 分は、1分ずつ 数えますか。");
  await page.getByTestId("youken-check").click();
  await expect(k).toHaveAttribute("data-stage", "end");
  // 上級（E・F）
  await page.getByTestId("youken-more").click();
  await expect(k).toHaveAttribute("data-stage", "e");
  await fillPerson(page, { "work-h": "9", "work-m": "0", yen: "11100" });
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "f");
  await page.screenshot({ path: `${SHOTS}/youken-keisan-4-week.png` });
  await fillPerson(page, { "work-h": "48", "work-m": "0", yen: "60000" });
  await page.getByTestId("youken-next").click();
  await expect(k).toHaveAttribute("data-stage", "end");
  await expect(page.getByTestId("youken-more")).toHaveCount(0);
  await page.getByTestId("youken-close").click();
}

async function research(page: Page) {
  await expect(page.getByTestId("research")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-research-1.png` });
  await page.getByTestId("research-block-what").click();
  await expect(page.getByTestId("research-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("research-block-staff").click();
  await expect(page.getByTestId("research")).toHaveAttribute("data-step", "1");
  await page.getByTestId("research-page-faq").click();
  await page.getByTestId("research-block-faq-shift").click();
  await expect(page.getByTestId("research")).toHaveAttribute("data-step", "2");
  await page.getByTestId("research-page-boshu").click();
  await page.getByTestId("research-block-night").click();
  await expect(page.getByTestId("research")).toHaveAttribute("data-step", "3");
  await page.getByTestId("research-none").click();
  await expect(page.getByTestId("research-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/youken-research-2-done.png` });
  await page.getByTestId("research-close").click();
}

async function memo(page: Page) {
  await panel(page, "memo");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/youken-memo-1.png` });
  const kizuki = ["夜も 働く 人が います。", "Excelが 4つ あります。", "夜"];
  for (let i = 0; i < 3; i++) await page.getByTestId(`youken-memo-in-kizuki-${i}`).fill(kizuki[i]!);
  const asks: Record<string, string> = {
    nagare: "シフトは、だれが Excelに 入れますか。",
    komaru: "月末の 確認は、何日 かかりますか。",
    hoshii: "スタッフが スマホで 時間を 入れたいですか。",
    dare: "だれが システムを 使いますか。",
    yosan: "予算は いくらです。",
  };
  for (const [id, v] of Object.entries(asks))
    await page.getByTestId(`youken-memo-in-${id}`).fill(v);
  await page.getByTestId("youken-check").click();
  await expect(page.getByTestId("youken-memo-kizuki-2")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("youken-memo-yosan")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("youken-memo-nagare")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/youken-memo-2-ng.png` });
  await page.getByTestId("youken-memo-in-kizuki-2").fill("1日に 2つの 場所で 働く 人が います。");
  await page.getByTestId("youken-memo-in-yosan").fill("予算は いくらですか。");
  await page.getByTestId("youken-check").click();
  await expectText(page, "youken-lead", "書けました");
  await page.screenshot({ path: `${SHOTS}/youken-memo-3-ok.png` });
  await page.getByTestId("youken-next").click();
}

test("受託：要件定義の 前半を 最初から 最後まで 通す（キー なし）", async ({ page }) => {
  test.setTimeout(12 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);

  const seen = new Set<string>();
  const panels: string[] = [];
  const waits: string[] = [];
  const deadline = Date.now() + 11 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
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
      switch (key) {
        case "certificate:": {
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.screenshot({ path: `${SHOTS}/youken-zz-certificate.png` });
          expect(panels).toEqual([
            "youken:mail",
            "nmchat:mg-project",
            "youken:rule",
            "youken:keisan",
            "research:mg",
            "youken:memo",
            "certificate:",
          ]);
          expect(waits).toEqual([
            "click:hendy",
            "click:my-desk",
            "click:my-desk",
            "click:mg-timecard",
            "click:mg-staff",
            "click:mg-excel",
            "click:mg-desk",
          ]);
          // 先生の 画面へ 送る 答えの 記録（10秒に 1回 まとめて 送る）
          await page.waitForTimeout(11000);
          const rows = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
            kind: string;
            item_id: string;
            answer: string;
            result: string;
          }[];
          const of = (id: string) => rows.filter((r) => r.item_id === id).map((r) => r.result);
          expect(of("youken:kotoba:shift")).toEqual(["ng", "part", "ok"]);
          expect(of("youken:kotoba:shukei")).toEqual(["ok"]);
          expect(of("youken:rule:work")).toEqual(["ng", "ok"]);
          expect(of("youken:keisan:a:work")).toEqual(["ng", "ok"]);
          expect(of("youken:keisan:b:shinya")).toEqual(["ok"]);
          expect(of("youken:keisan:f:yen")).toEqual(["ok"]);
          expect(of("youken:keisan:shitsumon")).toEqual(["ng", "ok"]);
          expect(of("research:mg:q-yosan")).toEqual(["ok"]);
          expect(of("youken:memo:kizuki-3")).toEqual(["ng", "ok"]);
          expect(of("youken:memo:yosan")).toEqual(["part", "ok"]);
          expect(
            rows.find((r) => r.item_id === "youken:keisan:shitsumon" && r.result === "ok")?.answer,
          ).toBe("働いた 分は、1分ずつ 数えますか。");
          // 書いた 物は 端末に 残る（後半の ミーティングで 読む）
          const saved = await page.evaluate(() =>
            localStorage.getItem("nexmax-it-quest:youken-memo"),
          );
          expect(saved).toContain("1分ずつ");
          expect(saved).toContain("予算は いくらですか。");
          expect(errors).toEqual([]);
          return;
        }
        case "youken:mail":
          await mail(page);
          break;
        case "nmchat:mg-project":
          await expect(page.getByTestId("nmchat")).toBeVisible();
          await expect(page.getByTestId("nmchat")).toContainText("#mg-project を");
          await page.getByTestId("channel-mg-project").click();
          await expect(page.getByTestId("nmchat")).toContainText("ヘンディさん");
          await expect(page.getByTestId("nmchat")).not.toContainText("%client%");
          await page.screenshot({ path: `${SHOTS}/youken-nmchat.png` });
          await page.getByTestId("nmchat-close").click();
          break;
        case "youken:rule":
          await rule(page);
          break;
        case "youken:keisan":
          await keisan(page);
          break;
        case "research:mg":
          await research(page);
          break;
        case "youken:memo":
          await memo(page);
          break;
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) throw new Error(`豆知識は 無い はず: ${p.tip}`);
    if (p.choice) throw new Error(`台本の 選ぶ 所は 無い はず: ${p.choice.prompt}`);
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/youken-stage-${p.sectionId}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}-${p.sectionId}`)) {
        seen.add(`wait-${w}-${p.sectionId}`);
        waits.push(w);
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/youken-wait-${p.sectionId}-${w.replace(":", "-")}.png`,
        });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

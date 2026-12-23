import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「設計書を 読む」（docs/design/19_案件の構成.md §16）を 通す。Gemini の キーは 無い（決まりで 判定する）。
 * ヘンディさんの 朝礼 → 自分の 席で チケット（1回目は 3つの ことが 足りない）→ かべの 画面 → 設計書の 表を 読む
 * （必須の 数・名前の 文字数・メモ。1回目は それぞれ まちがえる）→ チケットと 表を くらべる（1回目は ちがう 文を 押す・
 * 3段の ヒントで 2つの 人数が 光る）→ 選ぶ（1回目は 10人で 作る）→ チャットで 質問（1回目は 自分で 決めた 文）→
 * ヘンディさんの 返事で チケットが 8人に なる → 田中さんの 豆知識 → プルリクエストで 3か所を 直す（1回目は 何も
 * 直さない・2回目は 必須の 印が 残る）→ レビューを お願いする（1回目は 足りない）→ 修了証。答えの 記録も 見る。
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
  await page.goto("/stage/sekkei?fast=1");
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

async function tickets(page: Page) {
  await expect(page.getByTestId("tickets")).toBeVisible();
  await page.getByTestId("ticket-row-30").click();
  await expect(page.getByTestId("ticket-detail")).toHaveAttribute("data-no", "30");
  await expectText(page, "ticket-detail", "人数は1〜10人です。");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/sekkei-ticket-1.png` });
  // 1回目: 何を だけ
  await page.getByTestId("ticket-input").fill("予約の フォームを 作ります。");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-miss")).toBeVisible();
  await page
    .getByTestId("ticket-input")
    .fill("予約の フォームを 作ります。設計書 2.1を 見ます。7月 9日までに 作ります。");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/sekkei-ticket-2-done.png` });
  await page.getByTestId("ticket-done").click();
}

async function yomu(page: Page) {
  await expect(page.getByTestId("sekkei")).toHaveAttribute("data-mode", "yomu");
  await expect(page.getByTestId("sekkei-zu")).toBeVisible();
  await expect(page.getByTestId("sekkei-row-memo")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/sekkei-yomu-1.png` });
  const verdict = page.getByTestId("sekkei-q-verdict");
  // 1. 必須の 数: 1回目は 5（メモも 数えた）
  await expect(page.getByTestId("sekkei-q-hissu-count")).toBeVisible();
  await page.getByTestId("sekkei-q-input").fill("5");
  await page.getByTestId("sekkei-q-check").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expectText(page, "sekkei-q-verdict", "不正解");
  // 2段目の ヒントで 必須／任意の 列が 光る
  await hint(page, 1);
  await hint(page, 2);
  await expect(page.locator('[data-hint-target="sekkei-col-need"][data-hint-on="1"]')).toHaveCount(
    6,
  );
  await page.screenshot({ path: `${SHOTS}/sekkei-yomu-2-ng-hint.png` });
  await page.getByTestId("sekkei-q-input").fill("4");
  await page.getByTestId("sekkei-q-check").click();
  await expect(verdict).toHaveAttribute("data-ok", "true");
  await page.getByTestId("sekkei-next").click();
  // 2. 名前の 文字数（全角で 書く）
  await expect(page.getByTestId("sekkei-q-name-max")).toBeVisible();
  await page.getByTestId("sekkei-q-input").fill("２０");
  await page.getByTestId("sekkei-q-check").click();
  await expect(verdict).toHaveAttribute("data-ok", "true");
  await page.getByTestId("sekkei-next").click();
  // 3. メモは 必須か: 1回目は 必須を 押す
  await expect(page.getByTestId("sekkei-q-memo")).toBeVisible();
  await page.getByTestId("sekkei-q-pick-hissu").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await page.getByTestId("sekkei-q-pick-nini").click();
  await expect(verdict).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/sekkei-yomu-3-ok.png` });
  await page.getByTestId("sekkei-next").click();
  await expectText(page, "sekkei-lead", "できました");
  await page.getByTestId("sekkei-next").click();
}

async function awanai(page: Page) {
  await expect(page.getByTestId("sekkei")).toHaveAttribute("data-mode", "awanai");
  await expect(page.getByTestId("sekkei-ticket-line-people")).toHaveAttribute("data-lit", "0");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/sekkei-awanai-1.png` });
  // 1回目: 合って いる 文を 押す
  await page.getByTestId("sekkei-ticket-line-doc").click();
  await expect(page.getByTestId("sekkei-awanai-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "sekkei-awanai-verdict", "ちがう数字はありません");
  // 3段の ヒント（3段目で 2つの 人数が 光る）
  await hint(page, 1);
  await hint(page, 2);
  await expect(page.getByTestId("sekkei-ticket")).toHaveAttribute("data-hint-on", "1");
  await expect(page.getByTestId("sekkei-ticket-line-people")).toHaveAttribute("data-lit", "0");
  await hint(page, 3);
  await expect(page.getByTestId("sekkei-ticket-line-people")).toHaveAttribute("data-lit", "1");
  await expect(page.getByTestId("sekkei-row-people")).toHaveAttribute("data-lit", "1");
  await page.screenshot({ path: `${SHOTS}/sekkei-awanai-2-hint3.png` });
  await page.getByTestId("sekkei-row-people").click();
  await expect(page.getByTestId("sekkei-awanai-verdict")).toHaveAttribute("data-ok", "true");
  await expectText(page, "sekkei-awanai-verdict", "8人");
  await page.screenshot({ path: `${SHOTS}/sekkei-awanai-3-ok.png` });
  await page.getByTestId("sekkei-next").click();
}

async function shitsumon(page: Page) {
  await expect(page.getByTestId("sekkei")).toHaveAttribute("data-mode", "shitsumon");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/sekkei-shitsumon-1.png` });
  await page.getByTestId("sekkei-input-bango").fill("チケット 30と 設計書 2.1の ことです。");
  await page.getByTestId("sekkei-input-chigai").fill("チケットは 10人、設計書は 8人です。");
  // 1回目: 自分で 決めた 文
  await page.getByTestId("sekkei-input-kikitai").fill("8人で 作ります。");
  await page.getByTestId("sekkei-send").click();
  await expect(page.getByTestId("sekkei-ask-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("sekkei-item-kikitai")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("sekkei-item-chigai")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("sekkei-ask-fix")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/sekkei-shitsumon-2-ng.png` });
  await page.getByTestId("sekkei-input-kikitai").fill("どちらが 正しいですか。");
  await page.getByTestId("sekkei-send").click();
  await expect(page.getByTestId("sekkei-ask-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("sekkei-reply")).toBeVisible();
  await expectText(page, "sekkei-reply", "設計書が正しいです");
  await expect(page.getByTestId("sekkei-ticket-fixed")).toBeVisible();
  await expectText(page, "sekkei-ticket-fixed", "1〜8人");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/sekkei-shitsumon-3-reply.png` });
  await page.getByTestId("sekkei-next").click();
}

async function naosu(page: Page) {
  await expect(page.getByTestId("sekkei")).toHaveAttribute("data-mode", "naosu");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/sekkei-naosu-1.png` });
  // 1回目: 何も 直さないで Commit
  await page.getByTestId("sekkei-commit").click();
  await expect(page.getByTestId("sekkei-commit-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "sekkei-commit-verdict", "required");
  // 文字数（name）と 人数（people）を 直す
  await page.getByTestId("sekkei-line-btn-2").click();
  await expect(page.getByTestId("sekkei-line-2")).toHaveAttribute("data-editing", "true");
  await page.getByTestId("sekkei-val-2-maxLength").fill("20");
  await page.getByTestId("sekkei-line-btn-4").click();
  await page.getByTestId("sekkei-val-4-max").fill("8");
  await page.screenshot({ path: `${SHOTS}/sekkei-naosu-2-edit.png` });
  await page.getByTestId("sekkei-commit").click();
  await expect(page.getByTestId("sekkei-commit-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("sekkei-kind-mojisu")).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("sekkei-kind-ninzu")).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("sekkei-kind-hissu")).toHaveAttribute("data-done", "false");
  await page.screenshot({ path: `${SHOTS}/sekkei-naosu-3-ng.png` });
  // メモの required を false に
  await page.getByTestId("sekkei-line-btn-6").click();
  await page.getByTestId("sekkei-val-6-required").click();
  await expect(page.getByTestId("sekkei-val-6-required")).toHaveAttribute("data-value", "false");
  await page.getByTestId("sekkei-commit").click();
  await expect(page.getByTestId("sekkei")).toHaveAttribute("data-phase", "review");
  await expect(page.getByTestId("sekkei-kind-hissu")).toHaveAttribute("data-done", "true");
  // レビューの お願い: 1回目は 足りない
  await page.getByTestId("sekkei-review-input").fill("お願いします。");
  await page.getByTestId("sekkei-review-send").click();
  await expect(page.getByTestId("sekkei-review-verdict")).toHaveAttribute("data-ok", "false");
  await page
    .getByTestId("sekkei-review-input")
    .fill("設計書の とおりに 3か所を 直しました。レビューを お願いします。");
  await page.getByTestId("sekkei-review-send").click();
  await expect(page.getByTestId("sekkei")).toHaveAttribute("data-phase", "done");
  await expect(page.getByTestId("sekkei-review-done")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/sekkei-naosu-4-done.png` });
  await page.getByTestId("sekkei-next").click();
}

test("設計書を 読む ステージを 最初から 最後まで 通す（キー なし）", async ({ page }) => {
  test.setTimeout(18 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const wrongChoice = new Set<string>();
  const deadline = Date.now() + 17 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      continue;
    }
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
      await page.waitForTimeout(500);
      switch (key) {
        case "certificate:": {
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/sekkei-zz-certificate.png` });
          expect(panels).toEqual([
            "tickets:aoba-30",
            "sekkei:yomu",
            "sekkei:awanai",
            "sekkei:shitsumon",
            "sekkei:naosu",
            "certificate:",
          ]);
          expect(tips).toEqual(["sekkei-tanaka"]);
          expect(waits).toEqual([
            "click:hendy",
            "click:my-desk",
            "click:doc-screen",
            "click:my-desk",
            "click:hendy",
            "click:my-desk",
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
          expect(of("ticket:aoba-30:comment")).toEqual(["ng", "ok"]);
          expect(of("sekkei:yomu:hissu-count")).toEqual(["ng", "ok"]);
          expect(of("sekkei:yomu:name-max")).toEqual(["ok"]);
          expect(of("sekkei:yomu:memo")).toEqual(["ng", "ok"]);
          expect(of("sekkei:awanai")).toEqual(["ng", "ok"]);
          expect(of("shitsumon:sekkei-ninzu:ask-kikitai")).toEqual(["ng", "ok"]);
          expect(of("shitsumon:sekkei-ninzu:ask-chigai")).toEqual(["ok", "ok"]);
          expect(
            rows.find(
              (r) => r.item_id === "shitsumon:sekkei-ninzu:ask-kikitai" && r.result === "ok",
            )?.answer,
          ).toBe("どちらが 正しいですか。");
          expect(of("sekkei:code")).toEqual(["ng", "ng", "ok"]);
          expect(
            rows.find((r) => r.item_id === "sekkei:code" && r.result === "ok")?.answer,
          ).toContain("people: required=true, min=1, max=8");
          expect(of("sekkei:review")).toEqual(["ng", "ok"]);
          expect(errors).toEqual([]);
          return;
        }
        case "tickets:aoba-30":
          await tickets(page);
          break;
        case "sekkei:yomu":
          await yomu(page);
          break;
        case "sekkei:awanai":
          await awanai(page);
          break;
        case "sekkei:shitsumon":
          await shitsumon(page);
          break;
        case "sekkei:naosu":
          await naosu(page);
          break;
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/sekkei-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/sekkei-choice.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        await expect(page.getByText("不正解").first()).toBeVisible();
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/sekkei-stage-${p.sectionId}.png` });
      }
      // かべの 画面（設計書の 表）を 写真に 残す
      for (const [mark, name] of [
        ["これが", "fx-screen"],
        ["表が", "fx-screen-after"],
      ] as const) {
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/sekkei-${name}.png` });
        }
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
          path: `${SHOTS}/sekkei-wait-${p.sectionId}-${w.replace(":", "-")}.png`,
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

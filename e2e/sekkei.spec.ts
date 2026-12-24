import { fixtureUser } from "../scripts/playwright_auth_fixture.mjs";
import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「設計書を 書く」（docs/design/19_案件の構成.md §16）を 通す。Gemini の キーは 無い（決まりで 判定する）。
 * ヘンディさんの 朝礼 → 自分の 席で 設計書の 表を 書く（打ち合わせの カードは 保存から。時間は 聞いて いないので、
 * 小川店長に チャットで 聞く。必須・任意、前の 人数 10人、ちがう 数は それぞれ 1回 まちがえる・3段の ヒント）→
 * チケット #30 の 10人を 8人に 直して コメント（1回目は ちがう 行・ちがう 数・足りない 文）→
 * 見積もりを 自分で 出す（1回目は 大きさ・日数・値段を まちがえる）→ 山本社長に 送る（1回目は 足りない）→
 * 「作り始める」は ヘンディさんが 止める → はっきり 聞いて OK → 修了証。答えの 記録も 見る。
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
  await page.evaluate((me) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
    // 打ち合わせ（7月 8日）で 聞けた こと。時間は 聞いて いない
    localStorage.setItem(
      "nexmax-it-quest:yoyaku",
      JSON.stringify({
        state: {
          owner: me,
          asked: ["naze", "ninzu", "itsumade", "dare"],
          given: [],
          kangae: "nini",
          kata: "nini",
        },
        version: 1,
      }),
    );
  }, fixtureUser.id);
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

/** 設計書の 表を 書く。 */
async function hyo(page: Page) {
  await expect(page.getByTestId("sekkeisho")).toHaveAttribute("data-mode", "hyo");
  // 聞いた ことだけ カードに なる（時間は 聞いて いない）
  for (const id of ["naze", "date", "dare"])
    await expect(page.getByTestId(`sekkeisho-card-${id}`)).toBeVisible();
  await expect(page.getByTestId("sekkeisho-card-time")).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/sekkei-hyo-1.png` });
  await page.getByTestId("sekkeisho-card-naze").click();
  await expectText(page, "sekkeisho-top", "電話が多くて");
  await page.getByTestId("sekkeisho-card-dare").click();
  await expectText(page, "sekkeisho-more", "店の人だけ");

  const decide = () => page.getByTestId("sekkeisho-decide").click();
  const verdict = page.getByTestId("sekkeisho-verdict");
  const row = (id: string) => page.getByTestId(`sekkeisho-row-${id}`);
  const need = (id: string, n = "hissu") => page.getByTestId(`sekkeisho-need-${id}-${n}`).click();
  // 1. 必須か 任意か、選んで いない
  await decide();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expect(row("name")).toHaveAttribute("data-bad", "true");
  // 3段の ヒント（2段目で 表が 光る）
  await hint(page, 1);
  await hint(page, 2);
  await expect(page.locator('[data-hint-target="sekkeisho-hyo"]')).toHaveAttribute(
    "data-hint-on",
    "1",
  );
  await hint(page, 3);
  await page.screenshot({ path: `${SHOTS}/sekkei-hyo-2-ng-hint.png` });
  // 2. 名前を 任意に した
  await need("name", "nini");
  await decide();
  await expectText(page, "sekkeisho-verdict", "不正解");
  await need("name");
  await page.getByTestId("sekkeisho-riyu-name").fill("だれの 予約か 分かる");
  // 3. 日の カードを 置いて いない
  await need("date");
  await decide();
  await expect(row("date")).toHaveAttribute("data-bad", "true");
  await page.getByTestId("sekkeisho-card-date").click();
  await expectText(page, "sekkeisho-row-date", "明日から");
  // 4. 時間の カードが 無い → ヘンディさんの 一言 → 小川店長に チャットで 聞く
  await need("time");
  await decide();
  await expect(page.getByTestId("sekkeisho-fix")).toHaveAttribute("data-row", "time");
  await expectText(page, "sekkeisho-fix", "何時に来ますか");
  await page.getByTestId("sekkeisho-chat-open").click();
  await page.getByTestId("sekkeisho-ask-input").fill("時間は 何時から 何時までですか。");
  await page.getByTestId("sekkeisho-ask-send").click();
  await expectText(page, "sekkeisho-chat", "10時から18時まで");
  await page.screenshot({ path: `${SHOTS}/sekkei-hyo-3-chat.png` });
  await page.getByTestId("sekkeisho-card-time").click();
  await expectText(page, "sekkeisho-row-time", "10時〜18時");
  // 5. 人数: 1回目は 前の 10人、2回目は ちがう 数
  await need("people");
  await page.getByTestId("sekkeisho-people").fill("10");
  await decide();
  await expect(page.getByTestId("sekkeisho-fix")).toHaveAttribute("data-row", "people");
  await expectText(page, "sekkeisho-fix", "昨日の電話のメモ");
  await page.getByTestId("sekkeisho-people").fill("9");
  await decide();
  await expectText(page, "sekkeisho-verdict", "不正解");
  await page.getByTestId("sekkeisho-people").fill("8");
  await need("phone");
  await decide();
  await expect(verdict).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/sekkei-hyo-4-ok.png` });
  await page.getByTestId("sekkeisho-next").click();
}

async function tickets(page: Page) {
  await expect(page.getByTestId("tickets")).toBeVisible();
  await page.getByTestId("ticket-row-30").click();
  await expect(page.getByTestId("ticket-detail")).toHaveAttribute("data-no", "30");
  await expectText(page, "ticket-detail", "人数は1〜10人です。");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/sekkei-ticket-1.png` });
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
  await page.screenshot({ path: `${SHOTS}/sekkei-ticket-2-done.png` });
  await page.getByTestId("ticket-done").click();
}

async function mitsumori(page: Page) {
  await expect(page.getByTestId("sekkeisho")).toHaveAttribute("data-mode", "mitsumori");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/sekkei-mitsumori-1.png` });
  // 大きさ: 1回目は 予約の ページを「小さい」
  await page.getByTestId("sekkeisho-size-yoyaku-small").click();
  await expect(page.getByTestId("sekkeisho-size-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("sekkeisho-size-yoyaku-big").click();
  await page.getByTestId("sekkeisho-size-kakunin-small").click();
  const check = async (days: string, yen: string) => {
    await page.getByTestId("sekkeisho-days").fill(days);
    await page.getByTestId("sekkeisho-yen").fill(yen);
    await page.getByTestId("sekkeisho-decide").click();
  };
  await check("3", "150000");
  await expectText(page, "sekkeisho-verdict", "2枚の日数を足しましょう");
  await check("4", "150000");
  await expectText(page, "sekkeisho-verdict", "1日の値段をかけましょう");
  await check("4", "200,000");
  await expect(page.getByTestId("sekkeisho-verdict")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/sekkei-mitsumori-2-ok.png` });
  await page.getByTestId("sekkeisho-next").click();
}

async function kakunin(page: Page) {
  await expect(page.getByTestId("sekkeisho")).toHaveAttribute("data-mode", "kakunin");
  const say = async (text: string) => {
    await page.getByTestId("sekkeisho-say-input").fill(text);
    await page.getByTestId("sekkeisho-say-send").click();
  };
  const verdict = page.getByTestId("sekkeisho-verdict");
  // 送る 文: 何を 送るか・見て ほしい ことが 要る
  await say("こんにちは。");
  await expectText(page, "sekkeisho-verdict", "何を送るか");
  await say("設計書を 送ります。");
  // 「見て ほしい こと」が 足りない（ご確認・お願いします）
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expectText(page, "sekkeisho-verdict", "見てほしいこと");
  await say("設計書と 見積もりを 送ります。ご確認 お願いします。");
  await expectText(page, "sekkeisho-thread", "きれいな表ですね");
  await expectText(page, "sekkeisho-thread", "見積もり4日・200,000円");
  await page.screenshot({ path: `${SHOTS}/sekkei-kakunin-1.png` });
  // ここまでは まだ OKでは ない。「作り始める」は ヘンディさんが 止める
  await page.getByTestId("sekkeisho-hajimeru").click();
  await expectText(page, "sekkeisho-thread", "社長は、何と言いましたか");
  await say("どうですか。");
  await expectText(page, "sekkeisho-thread", "いいと思います");
  await expectText(page, "sekkeisho-thread", "はっきり聞きましょう");
  await say("この 形で、作っても いいですか。");
  await expectText(page, "sekkeisho-thread", "これでお願いします。");
  await expect(page.getByTestId("sekkeisho-next")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/sekkei-kakunin-2-ok.png` });
  await page.getByTestId("sekkeisho-next").click();
}

test("設計書を 書く ステージを 最初から 最後まで 通す（キー なし）", async ({ page }) => {
  test.setTimeout(18 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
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
            "sekkeisho:hyo",
            "tickets:aoba-30",
            "sekkeisho:mitsumori",
            "sekkeisho:kakunin",
            "certificate:",
          ]);
          expect(tips).toEqual([]);
          expect(waits).toEqual([
            "click:hendy",
            "click:my-desk",
            "click:my-desk",
            "click:my-desk",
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
          expect(of("sekkeisho:hyo")).toEqual(["ng", "ng", "ng", "ng", "ng", "ng", "ok"]);
          expect(rows.filter((r) => r.item_id === "free:sekkeisho:riyu:name")).toHaveLength(1);
          expect(rows.filter((r) => r.item_id === "free:sekkeisho:chat:jikan")).toHaveLength(1);
          expect(of("ticket:aoba-30:edit-line")).toEqual(["ng", "ok"]);
          expect(of("ticket:aoba-30:edit")).toEqual(["ng", "ok"]);
          expect(of("ticket:aoba-30:comment")).toEqual(["ng", "ok"]);
          expect(of("sekkeisho:size:yoyaku")).toEqual(["ng", "ok"]);
          expect(of("sekkeisho:size:kakunin")).toEqual(["ok"]);
          expect(of("sekkeisho:mitsumori")).toEqual(["ng", "ng", "ok"]);
          expect(of("sekkeisho:okuru")).toEqual(["ng", "ng", "ok"]);
          expect(rows.filter((r) => r.item_id === "free:sekkeisho:kakunin:hajimeru")).toHaveLength(
            1,
          );
          expect(rows.filter((r) => r.item_id === "free:sekkeisho:kakunin:bonyari")).toHaveLength(
            1,
          );
          expect(rows.find((r) => r.item_id === "free:sekkeisho:kakunin:ok")?.answer).toBe(
            "この 形で、作っても いいですか。",
          );
          expect(errors).toEqual([]);
          return;
        }
        case "sekkeisho:hyo":
          await hyo(page);
          break;
        case "tickets:aoba-30":
          await tickets(page);
          break;
        case "sekkeisho:mitsumori":
          await mitsumori(page);
          break;
        case "sekkeisho:kakunin":
          await kakunin(page);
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
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/sekkei-stage-${p.sectionId}.png` });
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

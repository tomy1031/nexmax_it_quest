import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { passAi, passAiTell, passListening, passManga, passWordPreview } from "./helpers";

/**
 * 仕事「テスト：自分で 確かめる」（docs/design/19_案件の構成.md §17）を 通す。Gemini の キーは 無い（決まりで 判定する）。
 * ヘンディさん → テスト項目を 書く（1回目は 正しい 人数・2回目は 期待が ちがう・2段目の ヒントで 設計書の 人数が 光る）→
 * 打ち合わせで 聞いて いないので、何で 予約するかを 書いて 答える（6番は スマホの 幅）→
 * フォームで 上から 順に ためす（1回目の 合格／不合格を まちがえる・4番は 名前を もどさずに 押す → もとに もどす・
 * 6番は 1回目 PCの 幅で 押す）→
 * 5番（電話に 字）が 不合格 → イシュー（1回目は 重要度が 低い）→ 確認ページ（表の 7番。ちがう 番号は 開かない・1023 で
 * ほかの 人の 予約が 見える・1回目は「ほかの 番号も ためす」）→ 閉じて 6番に 不合格 → 山田さんの 豆知識 →
 * ヘンディさんに 報告（声 → キーが 無いので 書く）→ NMチャットで 連絡 → 止めた ページ（見られません）→
 * 結果の 1文（1回目は 合格の 数が ちがう）→ 修了証。答えの 記録も 見る。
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
  await page.goto("/stage/test?fast=1");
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
  expect(page.getByTestId("test-panel")).toHaveAttribute("data-mode", mode);

async function koumoku(page: Page) {
  await panel(page, "koumoku");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/test-koumoku-1.png` });
  // 1回目: 4番は 正しい 人数（エラーに ならない）、5番は 期待が ちがう
  await page.getByTestId("test-input-4").fill("5");
  await page.getByTestId("test-expect-4").fill("エラーが 出る");
  await page.getByTestId("test-input-5").fill("あいう");
  await page.getByTestId("test-expect-5").fill("予約 できる");
  await page.getByTestId("test-check").click();
  await expect(page.getByTestId("test-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "test-verdict", "正しい人数です");
  await expect(page.getByTestId("test-row-4")).toHaveAttribute("data-ok", "false");
  // 表は 6番まで。6番は スマホの 幅
  await expectText(page, "test-row-device-6", "スマホ");
  // 2段目の ヒント: 設計書の 人数の 行が 光る（境目）
  await hint(page, 1);
  await hint(page, 2);
  await expect(page.locator('[data-hint-target="test-doc-people"][data-hint-on="1"]')).toHaveCount(
    1,
  );
  await page.screenshot({ path: `${SHOTS}/test-koumoku-2-ng-hint.png` });
  await page.getByTestId("test-input-4").fill("９");
  await page.getByTestId("test-check").click();
  await expect(page.getByTestId("test-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "test-verdict", "5番");
  await expect(page.getByTestId("test-row-4")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("test-expect-5").fill("エラーが 出る");
  await page.getByTestId("test-check").click();
  await expectText(page, "test-lead", "できました");
  await page.screenshot({ path: `${SHOTS}/test-koumoku-3-ok.png` });
  await page.getByTestId("test-next").click();
}

/** 何で 予約するか（打ち合わせで 聞いて いない 学生）。キーが 無いので 書く。 */
async function nanide(page: Page) {
  await expect(page.getByTestId("talk-write")).toBeVisible();
  await page.getByTestId("talk-write-input").fill("わかりません。");
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-retry")).toBeVisible();
  await page.getByTestId("talk-write-input").fill("スマホで 予約します。");
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/test-nanide.png` });
  await page.getByTestId("talk-write-next").click();
}

async function submitAndMark(page: Page, outcome: "ok" | "error", pass: boolean) {
  await page.getByTestId("test-form-submit").click();
  await expect(page.getByTestId("test-form-result")).toHaveAttribute("data-outcome", outcome);
  await page.getByTestId(`test-mark-${pass ? "pass" : "fail"}`).click();
}

async function yaru(page: Page) {
  await panel(page, "yaru");
  // 4番は 前の 場面で 書いた「９」
  await expectText(page, "test-row-4", "人数に「９」");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/test-yaru-1.png` });
  // 1番: 1回目は 合格／不合格を まちがえる
  await submitAndMark(page, "ok", false);
  await expect(page.getByTestId("test-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "test-verdict", "不正解");
  await page.getByTestId("test-mark-pass").click();
  await expect(page.getByTestId("test-row-1")).toHaveAttribute("data-marked", "true");
  // 2番: 人数 8
  await page.getByTestId("test-form-people").fill("8");
  await submitAndMark(page, "ok", true);
  // 合格／不合格を 付けると、フォームは はじめの 値に もどる
  await expect(page.getByTestId("test-form-people")).toHaveValue("3");
  // 3番: 名前を 空に
  await page.getByTestId("test-form-name").fill("");
  await submitAndMark(page, "error", true);
  // 4番: 1回目は 電話も 変えて 押す → 表の とおりで ない
  await page.getByTestId("test-form-people").fill("９");
  await page.getByTestId("test-form-phone").fill("あいう");
  await page.getByTestId("test-form-submit").click();
  await expectText(page, "test-verdict", "表の4番のとおりに");
  await expect(page.getByTestId("test-row-4")).toHaveAttribute("data-current", "true");
  await page.getByTestId("test-form-reset").click();
  await page.getByTestId("test-form-people").fill("９");
  await submitAndMark(page, "error", true);
  // 5番: 電話に 字 → 予約 できて しまう（不合格）
  await page.getByTestId("test-form-phone").fill("あいう");
  await page.getByTestId("test-form-submit").click();
  await expect(page.getByTestId("test-form-result")).toHaveAttribute("data-outcome", "ok");
  await page.screenshot({ path: `${SHOTS}/test-yaru-2-bug.png` });
  await page.getByTestId("test-mark-fail").click();
  await expect(page.getByTestId("test-row-5")).toHaveAttribute("data-marked", "false");
  // 6番: 1回目は PCの 幅の まま 押す → スマホの 幅で ためす
  await expect(page.getByTestId("test-row-6")).toHaveAttribute("data-current", "true");
  await page.getByTestId("test-form-submit").click();
  await expectText(page, "test-verdict", "6番は、スマホの幅で");
  await expect(page.getByTestId("test-form-result")).toHaveCount(0);
  await page.getByTestId("test-device-sp").click();
  await expect(page.getByTestId("test-form")).toHaveAttribute("data-width", "sp");
  await page.screenshot({ path: `${SHOTS}/test-yaru-2b-sp.png` });
  await submitAndMark(page, "ok", true);
  await expectText(page, "test-lead", "5番が不合格");
  await page.screenshot({ path: `${SHOTS}/test-yaru-3-done.png` });
  await page.getByTestId("test-next").click();
}

async function issue(page: Page) {
  await panel(page, "test-issue");
  await page.getByTestId("incident-input-title").fill("電話に 字を 入れても、予約 できる");
  await page.getByTestId("incident-input-where").fill("Aobaの 予約の フォーム");
  await page
    .getByTestId("incident-input-action")
    .fill("電話に「あいう」を 入れて、「予約する」を 押しました");
  await page.getByTestId("incident-input-actual").fill("予約が できました");
  await page.getByTestId("incident-input-expected").fill("エラーが 出る はずです");
  await page.getByTestId("incident-priority-low").click();
  await page
    .getByTestId("incident-input-why")
    .fill("店が お客さまに 電話 できないので、重要度は 低いです。");
  await page.getByTestId("incident-submit").click();
  await expect(page.getByTestId("incident-verdict")).toHaveAttribute("data-fix", "priority");
  await page.screenshot({ path: `${SHOTS}/test-issue-1-ng.png` });
  await page.getByTestId("incident-priority-middle").click();
  await page
    .getByTestId("incident-input-why")
    .fill("店が お客さまに 電話 できないので、重要度は 中です。");
  await page.getByTestId("incident-submit").click();
  await expect(page.getByTestId("incident-made")).toHaveAttribute("data-no", "34");
  await page.screenshot({ path: `${SHOTS}/test-issue-2-made.png` });
  await page.getByTestId("incident-next").click();
}

async function kakunin(page: Page) {
  await panel(page, "kakunin");
  await expect(page.getByTestId("test-kakunin-page")).toHaveAttribute("data-page", "mine");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/test-kakunin-1-before.png` });
  // 表に 無い 番号は 開かない（攻め方を 教えない）
  await page.getByTestId("test-kakunin-no").fill("1030");
  await page.getByTestId("test-kakunin-open").click();
  await expectText(page, "test-verdict", "1023を入れましょう");
  await expect(page.getByTestId("test-kakunin-page")).toHaveAttribute("data-page", "mine");
  await page.getByTestId("test-kakunin-no").fill("1023");
  await page.getByTestId("test-kakunin-open").click();
  await expect(page.getByTestId("test-kakunin-page")).toHaveAttribute("data-page", "other");
  await expectText(page, "test-kakunin-page", "テスト花子");
  await expectText(page, "test-kakunin-page", "000-9876-5432");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/test-kakunin-2-mieru.png` });
  // 行動の 判断: 1回目は「ほかの 番号も ためす」
  await page.getByTestId("test-choice-0").click();
  await expect(page.getByTestId("test-choice-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "test-choice-verdict", "不正解");
  await expect(page.getByTestId("test-kakunin-page")).toHaveAttribute("data-page", "other");
  await page.getByTestId("test-choice-2").click();
  await expect(page.getByTestId("test-choice-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("test-kakunin-page")).toHaveAttribute("data-page", "closed");
  // 7番の 結果: 1回目は 合格を 押す
  await page.getByTestId("test-mark-pass").click();
  await expect(page.getByTestId("test-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("test-mark-fail").click();
  await expectText(page, "test-row-7", "不合格");
  await page.screenshot({ path: `${SHOTS}/test-kakunin-3-closed.png` });
  await page.getByTestId("test-next").click();
}

async function tsutaeru(page: Page) {
  await expect(page.getByTestId("tsutaeru-pick")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/test-tsutaeru-1.png` });
  await page.getByTestId("tsutaeru-way-voice").click();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-way", "write");
  await expect(page.getByTestId("tsutaeru-auto-write")).toBeVisible();
  await page.getByTestId("tsutaeru-input-yobikake").fill("ヘンディさん、今 いいですか。");
  await page
    .getByTestId("tsutaeru-input-nani")
    .fill("確認ページで、ほかの 人の 予約が 見えました。");
  await page.getByTestId("tsutaeru-input-shita").fill("見ました。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("tsutaeru-input-shita").fill("すぐ 閉じました。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/test-tsutaeru-2-ok.png` });
  await page.getByTestId("tsutaeru-next").click();
}

async function post(page: Page) {
  await expect(page.getByTestId("renraku-post")).toBeVisible();
  await page.getByTestId("renraku-post-input-dare").fill("みなさん、");
  await page
    .getByTestId("renraku-post-input-nani")
    .fill("確認ページで、ほかの 人の 予約が 見えます。");
  await page.getByTestId("renraku-post-input-onegai").fill("確認ページを 開かないで ください。");
  await page.getByTestId("renraku-post-send").click();
  await expect(page.getByTestId("renraku-post-done")).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/test-post.png` });
  await page.getByTestId("nmchat-close").click();
}

async function tometa(page: Page) {
  await panel(page, "tometa");
  await page.getByTestId("test-kakunin-no").fill("1023");
  await page.getByTestId("test-kakunin-open").click();
  await expect(page.getByTestId("test-kakunin-page")).toHaveAttribute("data-page", "stopped");
  await expectText(page, "test-kakunin-page", "見られません");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/test-kakunin-4-after.png` });
  await page.getByTestId("test-next").click();
}

async function kekka(page: Page) {
  await panel(page, "kekka");
  await page.getByTestId("test-kekka-input").fill("7こ テストしました。6こ 合格、1こ 不合格です。");
  await page.getByTestId("test-check").click();
  await expect(page.getByTestId("test-verdict")).toHaveAttribute("data-ok", "false");
  await expectText(page, "test-verdict", "合格の行を数えましょう");
  await page.screenshot({ path: `${SHOTS}/test-kekka-1-ng.png` });
  await page.getByTestId("test-kekka-input").fill("7こ テストしました。5こ 合格、2こ 不合格です。");
  await page.getByTestId("test-check").click();
  await expect(page.getByTestId("test-verdict")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/test-kekka-2-ok.png` });
  await page.getByTestId("test-next").click();
}

test("テストの ステージを 最初から 最後まで 通す（キー なし）", async ({ page }) => {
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
      if (p.panel.id === "manga") {
        await passManga(page, p.panel.mode!);
        continue;
      }
      await page.waitForTimeout(500);
      if (p.panel.id === "ai") {
        await passAi(page, p.panel.mode!, `${SHOTS}/test`);
        continue;
      }
      if (key.startsWith("tsutaeru:ai-")) {
        await passAiTell(page, p.panel.mode!, `${SHOTS}/test`);
        continue;
      }
      switch (key) {
        case "certificate:": {
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/test-zz-certificate.png` });
          expect(panels).toEqual([
            "incident:aoba-reserve:koumoku",
            "ai:test-koumoku",
            "tsutaeru:ai-test",
            "talk:test-nanide",
            "incident:aoba-reserve:yaru",
            "incident:aoba-reserve:test-issue",
            "incident:aoba-reserve:kakunin",
            "tsutaeru:yoyaku-mieru",
            "nmchat:post:yoyaku-mieru",
            "incident:aoba-reserve:tometa",
            "incident:aoba-reserve:kekka",
            "manga:test",
            "certificate:",
          ]);
          expect(tips).toEqual(["test-yamada"]);
          // 場面ごとに 1回だけ 数える（s03 の 2回目の ヘンディさんは 数えない）
          expect(waits).toEqual([
            "click:hendy",
            "click:my-desk",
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
          expect(of("test:koumoku:4")).toEqual(["ng", "ok", "ok"]);
          expect(of("test:koumoku:5")).toEqual(["ng", "ng", "ok"]);
          expect(
            rows.find((r) => r.item_id === "test:koumoku:4" && r.result === "ok")?.answer,
          ).toBe("９ → エラーが 出る");
          expect(of("test:yaru:1")).toEqual(["ng", "ok"]);
          expect(of("test:yaru:5")).toEqual(["ok"]);
          expect(of("test:issue:priority")).toEqual(["ng", "ok"]);
          expect(of("test:mieru")).toEqual(["ng", "ok"]);
          expect(of("test:yaru:6")).toEqual(["ok"]);
          expect(of("test:yaru:7")).toEqual(["ng", "ok"]);
          expect(of("talkwrite:test-nanide:text")).toEqual(["ng", "ok"]);
          expect(of("tsutaeru:yoyaku-mieru:write")).toEqual(["ng", "ok"]);
          expect(of("nmchat-post:yoyaku-mieru")).toEqual(["ok"]);
          expect(of("test:kekka")).toEqual(["ng", "ok"]);
          expect(errors).toEqual([]);
          return;
        }
        case "incident:aoba-reserve:koumoku":
          await koumoku(page);
          break;
        case "talk:test-nanide":
          await nanide(page);
          break;
        case "incident:aoba-reserve:yaru":
          await yaru(page);
          break;
        case "incident:aoba-reserve:test-issue":
          await issue(page);
          break;
        case "incident:aoba-reserve:kakunin":
          await kakunin(page);
          break;
        case "tsutaeru:yoyaku-mieru":
          await tsutaeru(page);
          break;
        case "nmchat:post:yoyaku-mieru":
          await post(page);
          break;
        case "incident:aoba-reserve:tometa":
          await tometa(page);
          break;
        case "incident:aoba-reserve:kekka":
          await kekka(page);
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
      await page.screenshot({ path: `${SHOTS}/test-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) throw new Error(`台本の 選ぶ 所は 無い はず: ${p.choice.prompt}`);
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/test-stage-${p.sectionId}.png` });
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
          path: `${SHOTS}/test-wait-${p.sectionId}-${w.replace(":", "-")}.png`,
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

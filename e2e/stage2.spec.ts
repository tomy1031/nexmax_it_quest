import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
// ことばの データ（テストは リポジトリの 一番上で 動く）
const wordsJson = JSON.parse(readFileSync("content/words.json", "utf8")) as unknown;

/**
 * ステージ2「はじめての 仕事：バグを 報告しよう！」（テスター業務）を 最初から 修了証まで 通す。
 * - 顔写真を 保存した 状態で、自分の セリフ枠に 顔写真が 表示されない こと（tomy さん 2026-12-04）
 * - 第1章: ヘンディさんに あいさつ → 豆知識（テスター）→ NMChat #tester-project
 * - 第2章:
 *   1回目（food）: テスト画面の iframe 表示 → バグ報告書 記入 → 最初の 1回だけ タイミングの 豆知識
 *     → ヘンディさん 電話中（クリックで 注意）→ 「待つ」暗転 → 話し中 → 「待つ」暗転 → OK
 *     → Gemini Decision 1 声かけ 失敗→やり直し→合格 → 「大丈夫です。どうしましたか？」＋報告テンプレート＋Live API 接続
 *     → バグ報告 採点 失敗→やり直し→合格
 *   2回目（login）: タイミング豆知識は 出ない → ヘンディさん いそがしい → 声かけ合格 → 「5分待ってください」
 *     → 「5分待つ」暗転 → 必ず 話しかけOK → 声かけ合格 → バグ報告 合格
 *   3回目（notice）: いきなり 話しかけOK → 声かけ合格 → バグ報告 合格 → テスターの 仕事を おわる → 修了証
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { who: string; text: string } | null;
  verdict: { ok: boolean } | null;
  tip: string | null;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  chapterBanner: number | null;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: unknown) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: unknown) => void> }).__quest[
        f as string
      ]?.(a),
    [fn, arg] as const,
  );

const PASS_GRADE = {
  score: 100,
  passed: true,
  matchesBug: true,
  understandable: true,
  items: [
    { id: "where", points: 25, status: "ok" },
    { id: "action", points: 25, status: "ok" },
    { id: "actual", points: 25, status: "ok" },
    { id: "expected", points: 25, status: "ok" },
  ],
  source: "decision",
};

const FAIL_GRADE = {
  score: 38,
  passed: false,
  matchesBug: false,
  understandable: true,
  items: [
    { id: "where", points: 25, status: "ok" },
    { id: "action", points: 13, status: "partial" },
    { id: "actual", points: 0, status: "missing" },
    { id: "expected", points: 0, status: "missing" },
  ],
  source: "decision",
};

// ── 場面の ことばの 予告と ことば チェック（docs/design/04_ことばと読む補助.md §5） ──

const EASY_TO_ID = new Map(
  (wordsJson as { words: { id: string; easy: string }[] }).words.map((w) => [
    w.easy.replace(/\s/g, ""),
    w.id,
  ]),
);
const WORD_OF = new Map(
  (wordsJson as { words: { id: string; word: string }[] }).words.map((w) => [w.id, w.word]),
);

/** ふりがな（rt）を のぞいた 見える 字（空白なし）。 */
const plainText = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    c.querySelectorAll("rt, rp").forEach((x) => x.remove());
    return (c.textContent ?? "").replace(/\s/g, "");
  });

type WordsLog = {
  previews: number;
  checks: number;
  wrongDone: boolean;
  shotCheck: boolean;
  shotPreview: Set<string>;
  okIds: string[];
};
const newWordsLog = (): WordsLog => ({
  previews: 0,
  checks: 0,
  wrongDone: false,
  shotCheck: false,
  shotPreview: new Set(),
  okIds: [],
});

/** 予告・ことば チェックが 出て いれば 進める（出て いなければ false）。 */
async function handleWords(
  page: Page,
  p: { sectionId: string; wordPreview: string[] | null; wordCheck: string[] | null },
  log: WordsLog,
): Promise<boolean> {
  if (p.wordPreview) {
    await expect(page.getByTestId("word-preview")).toBeVisible();
    for (const id of p.wordPreview)
      await expect(page.getByTestId(`word-preview-card-${id}`)).toBeVisible();
    if (!log.shotPreview.has(p.sectionId)) {
      log.shotPreview.add(p.sectionId);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SHOTS}/words-preview-${p.sectionId}.png` });
    }
    log.previews += 1;
    await page.getByTestId("word-preview-go").click();
    await expect(page.getByTestId("word-preview")).toHaveCount(0);
    return true;
  }
  if (!p.wordCheck) return false;
  log.checks += 1;
  for (let i = 0; i < p.wordCheck.length; i++) {
    await expect(page.getByTestId("word-check-count")).toHaveText(
      `${i + 1} / ${p.wordCheck.length}`,
    );
    const answer = EASY_TO_ID.get(await plainText(page, "word-check-easy"));
    expect(answer).toBeTruthy();
    const options = await page
      .locator('[data-testid^="word-check-option-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")!.slice(18)));
    expect(options).toHaveLength(3);
    expect(options).toContain(answer);
    const wrong = !log.wrongDone;
    log.wrongDone = true;
    const pick = wrong ? options.find((o) => o !== answer)! : answer!;
    await page.getByTestId(`word-check-option-${pick}`).click();
    const verdict = page.getByTestId("word-check-verdict");
    await expect(verdict).toHaveAttribute("data-ok", String(!wrong));
    if (wrong) {
      await expect(verdict).toContainText("不正解");
      expect(await plainText(page, "word-check-verdict")).toContain(WORD_OF.get(answer!)!);
      await expect(page.getByTestId(`word-check-option-${answer}`)).toHaveAttribute(
        "data-state",
        "answer",
      );
      await expect(page.getByTestId(`word-check-option-${pick}`)).toHaveAttribute(
        "data-state",
        "wrong",
      );
    } else {
      log.okIds.push(answer!);
    }
    if (!log.shotCheck) {
      log.shotCheck = true;
      await page.screenshot({ path: `${SHOTS}/words-check-${p.sectionId}.png` });
    }
    await page.getByTestId("word-check-next").click();
  }
  await expect(page.getByTestId("word-check-result")).toBeVisible();
  await page.getByTestId("word-check-done").click();
  await expect(page.getByTestId("word-check-result")).toHaveCount(0);
  return true;
}

/** 予告と チェックが 出て、正解した ことばに ★が 保存された こと。 */
async function expectWordsDone(page: Page, log: WordsLog): Promise<void> {
  expect(log.previews).toBeGreaterThan(0);
  expect(log.checks).toBeGreaterThan(0);
  expect(log.okIds.length).toBeGreaterThan(0);
  const stars = await page.evaluate(() => {
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const words = (raw ? JSON.parse(raw).state.words : {}) as Record<string, { ok?: boolean }>;
    return Object.keys(words).filter((id) => words[id]?.ok === true);
  });
  expect(stars).toContain(log.okIds[0]);
}

test("ステージ2（テスター業務）を 最初から 修了証まで 通し、セリフに 顔写真が 出ないことを 確かめる", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  // 設定＋顔写真を IndexedDB に 入れる（セリフ枠に 顔写真が 出ないことを 検証するため）
  await page.evaluate(async () => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "normal" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: true };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));

    // 1x1 PNG Blob を IndexedDB("nexmax-it-quest", "photos", "face-photo") に 保存
    const bytes = Uint8Array.from(
      atob(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      ),
      (c) => c.charCodeAt(0),
    );
    const blob = new Blob([bytes], { type: "image/png" });
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open("nexmax-it-quest", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("photos")) req.result.createObjectStore("photos");
      };
      req.onsuccess = () => {
        const tx = req.result.transaction("photos", "readwrite");
        tx.objectStore("photos").put(blob, "face-photo");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });

  // ステージ選択: ステージ2は 最初 ロック、?unlock=1 で 開く
  await page.goto("/stages");
  await page.getByTestId("stage-tab-2").click();
  await expect(page.getByTestId("stage-card-2")).toHaveAttribute("data-locked", "true");
  await expect(page.getByTestId("stage2-start")).toBeDisabled();

  await page.goto("/stages?unlock=1");
  await page.getByTestId("stage-tab-2").click();
  await expect(page.getByTestId("stage2-start")).toBeEnabled();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/s2-tester-stage-select.png` });

  // ステージ2 開始
  await page.goto("/stage/stage2?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  // にせの Gemini Live と Gemini Decision 1 を セット
  await page.evaluate(
    ({ passGrade, failGrade }) => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = {
        answers: [
          "おはようございます！",
          // 次の 朝の お礼（morning-thanks）
          "昨日はありがとうございました",
          "フード注文画面で押しました",
          "フード注文画面でカートに入れてプラスを押しました。すると合計の金額が変わりませんでした。本当は合計も変わるはずです。",
          "ログイン画面でパスワードを表示を押しました。するとログインしてしまいました。本当はパスワードが表示されるはずです。",
          "お知らせ画面でお知らせを見るを閉じたあともう一度押しました。すると開きませんでした。本当はもう一度開くはずです。",
        ],
        reply: "わかりました。確認しますね。",
      };
      (window as unknown as { __fakeDecision: unknown }).__fakeDecision = {
        approach: [
          "not_asking", // 1回目: まちがえて やり直し
          "ok", // 1回目: 合格
          "ok", // 2回目（busy）: 合格 → 「5分待ってください」
          "ok", // 2回目（5分待ったあと free）: 合格
          "ok", // 3回目（いきなり free）: 合格
        ],
        bugReport: [
          failGrade, // 1回目: 不合格 → やり直し
          passGrade, // 1回目: 合格
          passGrade, // 2回目: 合格
          passGrade, // 3回目: 合格
        ],
      };
    },
    { passGrade: PASS_GRADE, failGrade: FAIL_GRADE },
  );

  let checkedNoFacePhoto = false;
  const words = newWordsLog();
  let ranTester = false;
  const deadline = Date.now() + 10 * 60 * 1000; // 遅い 機械（CI）で 4分半 かかり、5分では 足りなく なりかけて いた

  while (Date.now() < deadline) {
    const p = await play(page);
    if (await handleWords(page, p, words)) continue;

    if (p.line) {
      // 自分の セリフ枠に 顔写真（<img>）が 表示されない ことを 確認！
      if (p.line.who === "me" && !checkedNoFacePhoto) {
        await expect(page.getByTestId("dialogue")).toBeVisible();
        await expect(page.getByTestId("dialogue").locator("img")).toHaveCount(0);
        checkedNoFacePhoto = true;
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }

    if (p.tip) {
      await expect(page.getByTestId("tip-close")).toBeVisible();
      await page.getByTestId("tip-close").click();
      await page.waitForTimeout(80);
      continue;
    }

    if (p.panel) {
      if (p.panel.id === "talk") {
        await page.getByTestId("talk-start").click();
        const mic = page.getByTestId("talk-mic");
        await expect(mic).toBeEnabled({ timeout: 10000 });
        await mic.click();
        await page.waitForTimeout(120);
        await mic.click();
        await expect(page.getByTestId("talk-next")).toBeVisible({ timeout: 10000 });
        await page.getByTestId("talk-next").click();
        continue;
      }
      if (p.panel.id === "nmchat") {
        await page.getByTestId("channel-tester-project").click();
        await page.getByTestId("nmchat-close").click();
        continue;
      }
      if (p.panel.id === "tester" && !ranTester) {
        ranTester = true;
        // ── 1回目: フード注文画面（電話中 → 待つ → 話し中 → 待つ → OK） ──
        await page.getByTestId("tester-open-pc").click();
        await expect(page.getByTestId("bug-desk-panel")).toBeVisible();
        await expect(page.getByTestId("bug-iframe")).toBeVisible();
        // 初めは サイトだけを 全画面で 出す。「報告書を 書く」で 右に 報告書が 出る
        await expect(page.getByTestId("bug-report-form")).toBeHidden();
        await page.screenshot({ path: `${SHOTS}/s2-tester-desk-full.png` });
        await page.getByTestId("bug-write-toggle").click();
        await page.getByTestId("bug-fill-screen").click();
        await page.getByTestId("bug-input-action").fill("商品をカートに入れて＋を押しました");
        await page.getByTestId("bug-input-actual").fill("合計の金額が変わりませんでした");
        await page.getByTestId("bug-input-expected").fill("合計の金額も変わるはずです");
        await page.screenshot({ path: `${SHOTS}/s2-tester-desk.png` });
        await page.getByTestId("bug-go-report").click();

        // 最初の 1回だけ タイミング豆知識が 出る
        await expect(page.getByTestId("tester-timing-tip")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-tester-timing-tip.png` });
        await page.getByTestId("tester-timing-tip-ok").click();

        // ヘンディさん 電話中 → クリックすると 注意 → 「待つ」→ 話し中 → 「待つ」→ OK
        await expect(page.getByTestId("tester-timing-bar")).toHaveAttribute(
          "data-hendy-state",
          "phone",
        );
        await quest(page, "emit", "click:hendy");
        await expect(page.getByTestId("tester-timing-warn")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-tester-hendy-phone.png` });
        await page.getByTestId("tester-wait-btn").click();
        await expect(page.getByTestId("tester-timing-bar")).toHaveAttribute(
          "data-hendy-state",
          "talking",
          { timeout: 5000 },
        );
        await page.screenshot({ path: `${SHOTS}/s2-tester-hendy-talking.png` });
        await page.getByTestId("tester-wait-btn").click();
        await expect(page.getByTestId("tester-timing-bar")).toHaveAttribute(
          "data-hendy-state",
          "free",
          { timeout: 5000 },
        );

        // 話しかける（Gemini Decision 1: 1回目失敗 → 2回目合格）
        await page.getByTestId("tester-talk-btn").click();
        await expect(page.getByTestId("tester-approach")).toBeVisible();
        await page.getByTestId("tester-approach-mic").click();
        await page.waitForTimeout(80);
        await page.getByTestId("tester-approach-mic").click();
        await expect(page.getByTestId("tester-approach-fail")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-tester-approach-fail.png` });

        await page.getByTestId("tester-approach-mic").click();
        await page.waitForTimeout(80);
        await page.getByTestId("tester-approach-mic").click();

        // 報告テンプレート＋Live API 接続
        await expect(page.getByTestId("tester-live-report")).toBeVisible();
        await expect(page.getByTestId("tester-hendy-reply")).toContainText("大丈夫");
        const liveMic = page.getByTestId("tester-live-mic");
        await expect(liveMic).toBeEnabled({ timeout: 10000 });
        await page.screenshot({ path: `${SHOTS}/s2-tester-live-template.png` });

        // バグ報告 1回目 失敗 → 2回目 合格
        await liveMic.click();
        await page.waitForTimeout(80);
        await liveMic.click();
        await expect(page.getByTestId("tester-grade")).toHaveAttribute("data-passed", "false", {
          timeout: 10000,
        });

        await liveMic.click();
        await page.waitForTimeout(80);
        await liveMic.click();
        await expect(page.getByTestId("tester-grade")).toHaveAttribute("data-passed", "true", {
          timeout: 10000,
        });
        await page.screenshot({ path: `${SHOTS}/s2-tester-grade-pass.png` });
        await page.getByTestId("tester-next-bug").click();

        // ── 2回目: ログイン画面（忙しい → 「5分待ってください」→ 待つと必ず OK） ──
        await page.getByTestId("tester-open-pc").click();
        await page.getByTestId("bug-write-toggle").click();
        await page.getByTestId("bug-fill-screen").click();
        await page.getByTestId("bug-input-action").fill("パスワードを表示を押しました");
        await page.getByTestId("bug-input-actual").fill("ログインしてしまいました");
        await page.getByTestId("bug-input-expected").fill("パスワードが表示されるはずです");
        await page.getByTestId("bug-go-report").click();

        // 2回目は タイミング豆知識は 出ず、直接 busy の タイミングバーへ
        await expect(page.getByTestId("tester-timing-tip")).toHaveCount(0);
        await expect(page.getByTestId("tester-timing-bar")).toHaveAttribute(
          "data-hendy-state",
          "busy",
        );
        await page.getByTestId("tester-talk-btn").click();
        await page.getByTestId("tester-approach-mic").click();
        await page.waitForTimeout(80);
        await page.getByTestId("tester-approach-mic").click();
        await expect(page.getByTestId("tester-busy-reply")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-tester-busy-reply.png` });
        await page.getByTestId("tester-busy-wait").click();
        await expect(page.getByTestId("tester-approach")).toBeVisible({ timeout: 5000 });
        await page.getByTestId("tester-approach-mic").click();
        await page.waitForTimeout(80);
        await page.getByTestId("tester-approach-mic").click();
        await expect(page.getByTestId("tester-live-mic")).toBeEnabled({ timeout: 10000 });
        await page.getByTestId("tester-live-mic").click();
        await page.waitForTimeout(80);
        await page.getByTestId("tester-live-mic").click();
        await expect(page.getByTestId("tester-grade")).toHaveAttribute("data-passed", "true", {
          timeout: 10000,
        });
        await page.getByTestId("tester-next-bug").click();

        // ── 3回目: お知らせ画面（いきなり話しかけて OK！） ──
        await page.getByTestId("tester-open-pc").click();
        await page.getByTestId("bug-write-toggle").click();
        await page.getByTestId("bug-fill-screen").click();
        await page.getByTestId("bug-input-action").fill("お知らせを閉じたあともう一度押しました");
        await page.getByTestId("bug-input-actual").fill("お知らせが開きませんでした");
        await page.getByTestId("bug-input-expected").fill("もう一度開くはずです");
        await page.getByTestId("bug-go-report").click();

        await expect(page.getByTestId("tester-timing-bar")).toHaveAttribute(
          "data-hendy-state",
          "free",
        );
        await page.getByTestId("tester-talk-btn").click();
        await page.getByTestId("tester-approach-mic").click();
        await page.waitForTimeout(80);
        await page.getByTestId("tester-approach-mic").click();
        await expect(page.getByTestId("tester-live-mic")).toBeEnabled({ timeout: 10000 });
        await page.getByTestId("tester-live-mic").click();
        await page.waitForTimeout(80);
        await page.getByTestId("tester-live-mic").click();
        await expect(page.getByTestId("tester-grade")).toHaveAttribute("data-passed", "true", {
          timeout: 10000,
        });
        await page.getByTestId("tester-pass-finish").click();
        continue;
      }
      if (p.panel.id === "wrap-report") {
        // 章の おわりの 報告: 1文で 報告する
        await expect(page.getByTestId("wrap-report")).toBeVisible();
        await page.getByTestId("wrap-choose-one").click();
        await page.getByTestId("wrap-one-input").fill("バグを 報告しました。");
        await page.getByTestId("wrap-send").click();
        await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
        await page.screenshot({ path: `${SHOTS}/s2-wrap-report-pass.png` });
        await page.getByTestId("wrap-next").click();
        continue;
      }
      if (p.panel.id === "pullreq") {
        // プルリクエスト: 変わった 所を 読む（答えの 行を 押す）→ レビューの コメント → Approve → Merged
        const pr = page.getByTestId("pullreq");
        await expect(pr).toBeVisible();
        await expect(page.getByTestId("pr-state")).toHaveAttribute("data-state", "open");
        await expect(page.getByTestId("pr-question")).toBeVisible();
        await page.getByTestId("pr-line-3").click();
        await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "false");
        await page.screenshot({ path: `${SHOTS}/s2-pullreq-01.png` });
        await page.getByTestId("pr-line-4").click();
        await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "true");
        await expect(pr).toHaveAttribute("data-step", "1");
        await page.getByTestId("pr-line-9").click();
        await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "true");
        await expect(pr).toHaveAttribute("data-phase", "comment");
        await page.getByTestId("pr-input").fill("はい");
        await page.getByTestId("pr-send").click();
        await expect(page.getByTestId("pr-miss")).toBeVisible();
        await page.getByTestId("pr-input").fill("確認しました。問題ありません。");
        await page.getByTestId("pr-send").click();
        await page.getByTestId("pr-approve").click();
        await expect(page.getByTestId("pr-state")).toHaveAttribute("data-state", "merged");
        await expect(page.getByTestId("pr-state")).toContainText("Merged");
        await page.screenshot({ path: `${SHOTS}/s2-pullreq-02-merged.png` });
        await page.getByTestId("pr-done").click();
        continue;
      }
      if (p.panel.id === "tickets") {
        // チケット（イシュー）: ほかの 人の イシューも 読める → 自分の イシューで コメント → 閉じる
        await expect(page.getByTestId("tickets")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-tickets-01-list.png` });
        await page.getByTestId("ticket-row-11").click();
        await expect(page.getByTestId("ticket-input")).toHaveCount(0);
        await page.getByTestId("ticket-back").click();
        await page.getByTestId("ticket-row-12").click();
        await page.getByTestId("ticket-input").fill("はい");
        await page.getByTestId("ticket-send").click();
        await expect(page.getByTestId("ticket-miss")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-tickets-02-miss.png` });
        await page.getByTestId("ticket-input").fill("確認しました。直っています。");
        await page.getByTestId("ticket-send").click();
        await page.getByTestId("ticket-close").click();
        await expect(page.getByTestId("ticket-state")).toHaveAttribute("data-state", "closed");
        await page.screenshot({ path: `${SHOTS}/s2-tickets-03-closed.png` });
        await page.getByTestId("ticket-done").click();
        continue;
      }
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-tester-certificate.png` });
        expect(checkedNoFacePhoto).toBe(true);
        await expectWordsDone(page, words);
        expect(errors).toEqual([]);
        return;
      }
    }

    if (p.waitingFor) {
      await quest(page, "emit", p.waitingFor);
      await page.waitForTimeout(150);
      continue;
    }

    await page.waitForTimeout(120);
  }
  throw new Error("ステージ2（テスター業務）テストが 時間切れに なりました");
});

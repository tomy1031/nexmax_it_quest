import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { enterPlanetArea, micReady, passWordPreview, tapMic } from "./helpers";
// ことばの データ（テストは リポジトリの 一番上で 動く）
const wordsJson = JSON.parse(readFileSync("content/words.json", "utf8")) as unknown;

/**
 * ステージ2「はじめての 仕事：バグを さがそう！」（1日目の 午後の バグ探しの なぞ解き。docs/design/12_1日目の流れ.md §1-5）を
 * 最初から 修了証まで 通す。
 * - 顔写真を 保存した 状態で、自分の セリフ枠に 顔写真が 表示されない こと（tomy さん 2026-12-04）
 * - 第1章: ヘンディさんの 席へ → 豆知識（テスター）→ NMChat #tester-project（朝の あいさつ・次の 朝の お礼は 無い）
 * - 第2章:
 *   なぞの カードは 今日の 2まい だけ（おまけは しまって ある）。3段の ヒント（1 ことば → 2 テスト画面の 中の カートが 光る → 3 考え方）
 *   1回目（food）: テスト画面の iframe 表示 → バグ報告書 記入 → 最初の 1回だけ タイミングの 豆知識
 *     → ヘンディさん 電話中（クリックで 注意）→ 「待つ」暗転 → 話し中 → 「待つ」暗転 → OK
 *     → Gemini Decision 1 声かけ 失敗→やり直し→合格 → 「大丈夫です。どうしましたか？」＋報告テンプレート＋Live API 接続
 *     → バグ報告 採点 失敗→やり直し→合格
 *   2回目（login）: タイミング豆知識は 出ない → ヘンディさん いそがしい → 声かけ合格 → 「5分待ってください」
 *     → 「5分待つ」暗転 → 必ず 話しかけOK → 声かけ合格 → バグ報告 合格
 *   2つ 解くと「今日の なぞ クリア！」・解決の スタンプ・おまけの カードが 開く（「もっと さがす」）→ パソコンの 上から おわる
 *   報告書の 4つの 欄は、そのまま イシュー（#12・#13）に なる（B1）
 *   プルリクエスト（#14）: 読む 確認 → 行を 選んで 質問（ていねいで ない → 不合格 → 合格・ヘンディさんの 返事。B3）→ Approve
 *   イシュー: 自分が 作った イシューが 一覧に 出る → #12 に コメントして 閉じる → 修了証（日報は 出ない。2日目以降）
 *   1回目の 報告の 合格の あと「🔥 見本なしで 話す」（上級。09 §7-7）: ヘンディさんが 答えに 合わせて もう1つ 聞く（2往復）。
 *   2回目は 押さない（押さなければ 今までと 同じ）
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  hintLevel: number;
  line: { who: string; text: string } | null;
  verdict: { ok: boolean } | null;
  tip: string | null;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  choice: { prompt: string; options: string[] } | null;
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
    await passWordPreview(page);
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
  test.setTimeout(32 * 60 * 1000);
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
  await enterPlanetArea(page, "join");
  await page.getByTestId("stage-tab-2").click();
  await expect(page.getByTestId("stage-card-2")).toHaveAttribute("data-locked", "true");
  await expect(page.getByTestId("stage2-start")).toBeDisabled();

  await page.goto("/stages?unlock=1");
  await enterPlanetArea(page, "join");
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
          "フード注文画面で押しました",
          "フード注文画面でカートに入れてプラスを押しました。すると合計の金額が変わりませんでした。本当は合計も変わるはずです。",
          // 1回目の 合格の あとの 見本なしの 会話（2往復）
          "はい、いつも起きます。3回やりました。",
          "いいえ、この画面だけです。",
          "ログイン画面でパスワードを表示を押しました。するとログインしてしまいました。本当はパスワードが表示されるはずです。",
        ],
        reply: "わかりました。確認しますね。",
      };
      (window as unknown as { __fakeDecision: unknown }).__fakeDecision = {
        approach: [
          "not_asking", // 1回目: まちがえて やり直し
          "ok", // 1回目: 合格
          "ok", // 2回目（busy）: 合格 → 「5分待ってください」
          "ok", // 2回目（5分待ったあと free）: 合格
        ],
        bugReport: [
          failGrade, // 1回目: 不合格 → やり直し
          passGrade, // 1回目: 合格
          passGrade, // 2回目: 合格
        ],
      };
    },
    { passGrade: PASS_GRADE, failGrade: FAIL_GRADE },
  );

  let checkedNoFacePhoto = false;
  const words = newWordsLog();
  let ranTester = false;
  let sawNippo = false;
  // 重い 機械（ほかの テストと 同時に 動く とき）では 5分を こえる ので、長めに とる
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 31 * 60 * 1000;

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
        // 3D の 目当て（自分の 席へ）にも 3段の ヒントが 出る（?fast=1 では 0.7秒で 3段。案内の 帯の 上）
        await expect(page.getByTestId("hint-bubble")).toHaveAttribute("data-level", "3", {
          timeout: 8000,
        });
        await expect(page.getByTestId("hint-word-seki")).toBeVisible();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/s2-tester-ladder-desk.png` });
        // ── 1回目: フード注文画面（電話中 → 待つ → 話し中 → 待つ → OK） ──
        await page.getByTestId("tester-open-pc").click();
        await expect(page.getByTestId("bug-desk-panel")).toBeVisible();
        await expect(page.getByTestId("bug-iframe")).toBeVisible();
        // 初めは サイトだけを 全画面で 出す。「報告書を 書く」で 右に 報告書が 出る
        await expect(page.getByTestId("bug-report-form")).toBeHidden();
        // なぞの カードは 今日の 2まい だけ（おまけは しまって ある）
        await expect(page.getByTestId("bug-tab-food")).toHaveAttribute("data-active", "1");
        await expect(page.getByTestId("bug-tab-login")).toBeVisible();
        await expect(page.getByTestId("bug-tab-notice")).toHaveCount(0);
        await expect(page.getByTestId("bug-more-locked")).toBeVisible();
        await expect(page.getByTestId("tester-progress")).toHaveAttribute("data-done", "0");
        await expect(page.getByTestId("bug-rules")).toBeVisible();
        await expect(page.getByTestId("bug-nazo")).toContainText("かくれて");
        await page.screenshot({ path: `${SHOTS}/s2-tester-desk-full.png` });
        await bugHintLadder(page);
        await page.getByTestId("bug-write-toggle").click();
        // 「した こと → 見た 結果 → 正しい 結果」と、はじめの 1問の 例（ほかの 画面）
        await expect(page.getByTestId("bug-report-flow")).toHaveAttribute("data-example", "1");
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/s2-tester-report-example.png` });
        await page.getByTestId("bug-fill-screen").click();
        await page.getByTestId("bug-input-action").fill("商品をカートに入れて＋を押しました");
        await page.getByTestId("bug-input-actual").fill("合計の金額が変わりませんでした");
        await page.getByTestId("bug-input-expected").fill("合計の金額も変わるはずです");
        // 4つの 欄が、そのまま イシューの 本文に なる（B1。docs/design/09_チケットと朝礼.md §2-3）
        const preview = page.getByTestId("issue-preview");
        await expect(preview).toHaveAttribute("data-no", "12");
        await expect(preview).toContainText("New issue");
        expect(await plainText(page, "issue-preview")).toContain("合計の金額が変わりませんでした");
        await page.screenshot({ path: `${SHOTS}/s2-tester-desk.png` });
        await page.getByTestId("bug-go-report").click();

        // 最初の 1回だけ タイミング豆知識が 出る
        await expect(page.getByTestId("tester-timing-tip")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-tester-timing-tip.png` });
        await page.getByTestId("tester-timing-tip-ok").click();
        await expect(page.getByTestId("tester-issue-made")).toHaveAttribute("data-no", "12");

        // ヘンディさん 電話中 → クリックすると 注意 → 「待つ」→ 話し中 → 「待つ」→ OK
        await expect(page.getByTestId("tester-timing-bar")).toHaveAttribute(
          "data-hendy-state",
          "phone",
        );
        // ヘンディさんへの 目当ての 3段の ヒント: 2段目で ヘンディさんの 様子の 札が 光る
        await expect(page.getByTestId("hint-bubble")).toHaveAttribute("data-level", "3", {
          timeout: 8000,
        });
        await expect(page.locator('[data-hint-target="tester-state"]')).toHaveAttribute(
          "data-hint-on",
          "1",
        );
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/s2-tester-ladder-hendy.png` });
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

        // 見本なしで 話す（上級。09 §7-7）: 先輩が 答えに 合わせて もう1つ 聞く
        await expect(page.getByTestId("tester-deep-start")).toBeVisible();
        await page.getByTestId("tester-deep-start").click();
        await expect(page.getByTestId("talk-panel")).toBeVisible();
        await expect(page.getByTestId("tester-report-panel")).toHaveCount(0);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/s2-deep-01-start.png` });
        await page.getByTestId("talk-start").click();
        await expect(page.getByTestId("talk-deep")).toBeVisible({ timeout: 10000 });
        // 見本の 文は 出ない（話す ことの 名前だけ）
        await expect(page.getByTestId("talk-line")).toHaveCount(0);
        await expect(page.getByTestId("talk-deep-points")).toBeVisible();
        const deepAsks = await talkUntilDone(page, "s2-deep-bug");
        // いつも 起きる・3回 → ほかの 画面でも？（何回？は もう 言ったので 聞かない）
        expect(deepAsks).toEqual([
          "報告、ありがとうございます。それはいつも起きますか。",
          "ほかの画面でも起きますか。",
        ]);
        await expect(page.getByTestId("talk-done")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-deep-02-done.png` });
        await page.getByTestId("talk-next").click();
        // 合格の 画面に もどる（「見本なしで 話せました！」・もう 押せない）
        await expect(page.getByTestId("tester-deep-done")).toBeVisible();
        await expect(page.getByTestId("tester-deep-start")).toHaveCount(0);
        await page.screenshot({ path: `${SHOTS}/s2-deep-03-back.png` });
        await page.getByTestId("tester-next-bug").click();

        // ── 2回目: ログイン画面（忙しい → 「5分待ってください」→ 待つと必ず OK） ──
        await page.getByTestId("tester-open-pc").click();
        await page.getByTestId("bug-write-toggle").click();
        await page.getByTestId("bug-fill-screen").click();
        await page.getByTestId("bug-input-action").fill("パスワードを表示を押しました");
        await page.getByTestId("bug-input-actual").fill("ログインしてしまいました");
        await page.getByTestId("bug-input-expected").fill("パスワードが表示されるはずです");
        await expect(page.getByTestId("issue-preview")).toHaveAttribute("data-no", "13");
        await page.getByTestId("bug-go-report").click();
        await expect(page.getByTestId("tester-issue-made")).toHaveAttribute("data-no", "13");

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
        // 2回目は「見本なしで 話す」を 押さない（今までと 同じ 流れ）
        await expect(page.getByTestId("tester-deep-start")).toBeVisible();
        // 今日の なぞ 2つ を 解いた: おわる ボタンと「もっと さがす（おまけ）」が 出る
        await expect(page.getByTestId("tester-pass-finish")).toBeVisible();
        await page.getByTestId("tester-next-bug").click();

        // ── もっと さがす: おまけの カードが 開き、解いた 2まいに「解決！」の スタンプ ──
        await page.getByTestId("tester-open-pc").click();
        await expect(page.getByTestId("tester-today-done")).toBeVisible();
        await expect(page.getByTestId("tester-progress")).toHaveAttribute("data-done", "2");
        await expect(page.getByTestId("bug-stamp-food")).toBeVisible();
        await expect(page.getByTestId("bug-stamp-login")).toBeVisible();
        await expect(page.getByTestId("bug-more-locked")).toHaveCount(0);
        await expect(page.getByTestId("bug-tab-notice")).toHaveAttribute("data-active", "1");
        await expect(page.getByTestId("bug-tab-booking")).toBeVisible();
        await expect(page.getByTestId("hint-ladder")).toBeVisible();
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/s2-tester-desk-bonus.png` });
        // 解いた なぞを 開くと、ヒントは 出ず「解決！」
        await page.getByTestId("bug-tab-food").click();
        await expect(page.getByTestId("bug-nazo-solved")).toBeVisible();
        await expect(page.getByTestId("hint-ladder")).toHaveCount(0);
        // おまけは 先へ 進む 条件では ない。パソコンの 上から おわる
        await page.getByTestId("tester-finish-stage").click();
        continue;
      }
      if (p.panel.id === "wrap-report") {
        // 日報は 2日目以降（docs/design/12_1日目の流れ.md §1-10）。ステージ2では 出ない
        sawNippo = true;
        // 夕方の 日報（B4。docs/design/06_報告と復習.md）: 朝礼の 報告と 同じ 画面。選ぶ 画面は 出ず、3つの 欄から。
        // 明日 する ことを 書かずに 送る → 不合格（✕）→ 書き足して 合格（キーが 無いので きまり）
        expect(p.panel.mode).toBe("stage2-nippo");
        await expect(page.getByTestId("wrap-report")).toBeVisible();
        await expect(page.getByTestId("wrap-choose-one")).toHaveCount(0);
        await expect(page.getByTestId("wrap-three-input-next")).toBeVisible();
        await page
          .getByTestId("wrap-three-input-result")
          .fill("今日は テストで バグを 見つけました。");
        await page
          .getByTestId("wrap-three-input-reason")
          .fill("バグの 報告の 書き方が 分かりました。");
        await page.getByTestId("wrap-send").click();
        await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "false");
        await expect(page.getByTestId("wrap-item-next")).toHaveAttribute("data-status", "missing");
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/s2-nippo-1-fail.png` });
        await page
          .getByTestId("wrap-three-input-next")
          .fill("明日は お客さまと ミーティングを します。");
        await page.getByTestId("wrap-send").click();
        await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
        await expect(page.getByTestId("wrap-reply")).toContainText("よろしく");
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/s2-nippo-2-pass.png` });
        await page.getByTestId("wrap-next").click();
        continue;
      }
      if (p.panel.id === "fix-check") {
        // 直した 画面を 自分で さわる: ＋を 押す 前は「まだ」→ ちがう 数字は 不正解 → 画面の 合計を 書いて 正解
        const site = page.frameLocator('[data-testid="fix-iframe"]');
        await site.locator('[data-name="Chicken Curry"]').click();
        await page.getByTestId("fix-input").fill("$5.50");
        await page.getByTestId("fix-send").click();
        await expect(page.getByTestId("fix-check")).toHaveAttribute("data-state", "not-yet");
        await site.getByRole("button", { name: "＋" }).click();
        await expect(site.locator("#total")).toHaveText("$11.00");
        await page.getByTestId("fix-send").click();
        await expect(page.getByTestId("fix-check")).toHaveAttribute("data-state", "miss");
        await expect(page.getByTestId("fix-verdict")).toContainText("不正解");
        await expect(page.getByTestId("fix-model")).toHaveCount(0);
        await page.screenshot({ path: `${SHOTS}/s2-fix-check-1-miss.png` });
        // 3回 ちがうと 見本と「つぎへ」が 出る。正しく 書けば、そのまま 正解に なる
        await page.getByTestId("fix-send").click();
        await expect(page.getByTestId("fix-model")).toBeVisible();
        await expect(page.getByTestId("fix-next")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/s2-fix-check-2-model.png` });
        await page.getByTestId("fix-input").fill("合計は $11.00です。");
        await page.getByTestId("fix-send").click();
        await expect(page.getByTestId("fix-check")).toHaveAttribute("data-state", "ok");
        await page.screenshot({ path: `${SHOTS}/s2-fix-check-3-ok.png` });
        await page.getByTestId("fix-next").click();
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
        // 学生が 作った イシュー（#12 フード注文・#13）の あとの 番号。直すのは #12
        await expect(page.getByTestId("pr-no")).toHaveText("#14");
        await expect(page.getByTestId("pr-issue")).toContainText("#12");
        // 行を 選んで、ヘンディさんに 質問を 書く（B3）
        await expect(pr).toHaveAttribute("data-phase", "review");
        await expect(page.getByTestId("pr-review-how")).toBeVisible();
        await page.getByTestId("pr-line-1").click();
        await expect(page.getByTestId("pr-review-pick-miss")).toBeVisible();
        await expect(page.getByTestId("pr-review-box")).toHaveCount(0);
        await page.getByTestId("pr-line-4").click();
        await expect(page.getByTestId("pr-review-box")).toBeVisible();
        await page.getByTestId("pr-review-input").fill("なぜ 変えた？");
        await page.getByTestId("pr-review-send").click();
        const rvMiss = page.getByTestId("pr-review-miss");
        await expect(rvMiss).toHaveAttribute("data-polite", "false");
        await expect(rvMiss).toHaveAttribute("data-question", "true");
        await page.screenshot({ path: `${SHOTS}/s2-pullreq-review-1-miss.png` });
        await page.getByTestId("pr-review-input").fill("ここは なぜ 変えましたか。");
        await page.getByTestId("pr-review-send").click();
        await expect(page.getByTestId("pr-review-reply")).toContainText("renderAll()");
        await expect(page.getByTestId("pr-review-ok")).toBeVisible();
        await expect(pr).toHaveAttribute("data-phase", "comment");
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/s2-pullreq-review-2-reply.png` });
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
        // 学生が 作った イシュー（#12・#13）が 一覧に 出る。#12（フード注文）が 直した バグ
        for (const no of [12, 13])
          await expect(page.getByTestId(`ticket-row-${no}`)).toHaveAttribute("data-own", "true");
        // ふりがな（rt）を のぞいた 字で 確かめる
        expect(await plainText(page, "ticket-row-12")).toContain("合計の金額が変わりませんでした");
        await page.getByTestId("ticket-row-13").click();
        await expect(page.getByTestId("ticket-body")).toContainText("ログインしてしまいました");
        await expect(page.getByTestId("ticket-not-goal")).toBeVisible();
        await expect(page.getByTestId("ticket-input")).toHaveCount(0);
        await page.screenshot({ path: `${SHOTS}/s2-tickets-01b-own.png` });
        await page.getByTestId("ticket-back").click();
        await page.getByTestId("ticket-row-11").click();
        await expect(page.getByTestId("ticket-input")).toHaveCount(0);
        await page.getByTestId("ticket-back").click();
        await page.getByTestId("ticket-row-12").click();
        expect(await plainText(page, "ticket-body")).toContain("合計の金額も変わるはずです");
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
        expect(sawNippo).toBe(false);
        await expectWordsDone(page, words);
        expect(errors).toEqual([]);
        return;
      }
    }

    if (p.choice) {
      // コード（プルリクエスト）は おまけ。ここでは 見る 方を えらぶ（見ない 方も ある）
      expect(p.choice.options).toHaveLength(2);
      await page.screenshot({ path: `${SHOTS}/s2-fix-choice.png` });
      await page.getByTestId("choice-1").click();
      await page.waitForTimeout(200);
      continue;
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

/**
 * バグ探しの 3段の ヒント（docs/design/12_1日目の流れ.md §1-5・§3）: 1 ことば → 2 テスト画面（iframe）の 中の
 * カートが 光る → 3 考え方の 1文（答えの 文は 出さない）。先生の 画面の 💡（hintLevel）は 3。
 */
async function bugHintLadder(page: Page) {
  const ladder = page.getByTestId("hint-ladder");
  const btn = page.getByTestId("hint-ladder-btn");
  await expect(ladder).toHaveAttribute("data-level", "0");
  await btn.click();
  await expect(ladder).toHaveAttribute("data-level", "1");
  await expect(page.getByTestId("hint-word-cart")).toBeVisible();
  await expect(page.getByTestId("hint-word-gokei")).toBeVisible();
  await expect(page.getByTestId("bug-iframe")).toHaveAttribute("data-look", "0");
  await page.screenshot({ path: `${SHOTS}/s2-bug-hint-1-words.png` });
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(ladder).toHaveAttribute("data-level", "2");
  await expect(page.getByTestId("bug-iframe")).toHaveAttribute("data-look", "1");
  const site = page.frameLocator('[data-testid="bug-iframe"]');
  await expect(site.locator(".cart")).toHaveAttribute("data-hint-on", "1");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/s2-bug-hint-2-look.png` });
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(ladder).toHaveAttribute("data-level", "3");
  await expect(page.getByTestId("hint-step-3")).toContainText("合計");
  // 答えの 数（$11.00）は 出さない
  await expect(page.getByTestId("hint-step-3")).not.toContainText("11.00");
  await expect(btn).toBeDisabled();
  expect((await play(page)).hintLevel).toBe(3);
  await page.screenshot({ path: `${SHOTS}/s2-bug-hint-3-near.png` });
  // やり直すと（iframe を 読み直しても）光は 付いた まま
  await page.getByTestId("bug-reset-btn").click();
  await expect(site.locator(".cart")).toHaveAttribute("data-hint-on", "1");
}

/**
 * 声の 会話を、会話が おわる（「つぎへ」が 出る）まで 進める。言うたびに 写真を とる。
 * 言う 前に 出て いた 相手の 質問（ふりがなを 除いた 字）を 返す（数が 往復の 数）。e2e/stage3-a.spec.ts と 同じ。
 */
async function talkUntilDone(page: Page, shot: string): Promise<string[]> {
  const mic = page.getByTestId("talk-mic");
  const asks: string[] = [];
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(400);
    if (await page.getByTestId("talk-next").isVisible()) return asks;
    if (await micReady(mic)) {
      await page.waitForTimeout(300);
      // 遅い CI では おわりの あいさつの 間に マイクが 一瞬 出る ことが あるので、もう一度 たしかめる
      if (await page.getByTestId("talk-next").isVisible()) return asks;
      if (!(await micReady(mic))) continue;
      asks.push(
        await page.getByTestId("talk-partner").evaluate((el) => {
          const c = el.cloneNode(true) as HTMLElement;
          c.querySelectorAll("rt").forEach((r) => r.remove());
          return (c.lastElementChild?.textContent ?? "").replace(/\s/g, "");
        }),
      );
      await page.screenshot({ path: `${SHOTS}/${shot}-${asks.length}-ask.png` });
      await tapMic(mic);
      await page.waitForTimeout(300);
      await tapMic(mic);
      await page.waitForTimeout(900);
    }
  }
  return asks;
}

/** 声の 会話を 台本の 外から 開く（開発の 道具 window.__quest.openPanel）。 */
async function openTalkPanel(page: Page, mode: string) {
  await page.evaluate(
    (m) =>
      (
        window as unknown as { __quest: { openPanel: (id: string, mode?: string) => void } }
      ).__quest.openPanel("talk", m),
    mode,
  );
}

async function openStage2(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "normal" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stage/stage2?fast=1");
  await page.waitForFunction(
    () => Boolean((window as unknown as { __quest?: unknown }).__quest),
    undefined,
    { timeout: 120000 },
  );
}

test("見本なしの バグの 会話: キーが 無い ときは 出ず、つながらない ときは 見本の ある 形に もどる", async ({
  page,
}) => {
  test.setTimeout(4 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openStage2(page);

  // キーも 作り物の 相手も 無い: 見本なしの 会話（optional）は 出ずに 先へ 進む
  await openTalkPanel(page, "stage2-bug-deep");
  await expect.poll(async () => (await play(page)).panel, { timeout: 5000 }).toBeNull();
  await expect(page.getByTestId("talk-panel")).toHaveCount(0);
  // ほかの 声の 会話（optional で ない もの）は 今までどおり 出て、「見本なしで 話す」は 出ない
  // （morning-thanks は 取り次ぎの ステージへ 移り、キーが 無い ときは 書く 形に なった）
  await openTalkPanel(page, "hendy");
  await expect(page.getByTestId("talk-start")).toBeVisible();
  await expect(page.getByTestId("talk-deep-start")).toHaveCount(0);
  await quest(page, "closePanel");
  await page.waitForTimeout(300);

  // 1回だけ つながらない 作り物の 相手 → 見本の ある 形（質問 2つ・ヒントあり）に もどる
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: ["はい、いつも起きます。", "いいえ、この画面だけです。"],
      fail: "network",
    };
  });
  await openTalkPanel(page, "stage2-bug-deep");
  await expect(page.getByTestId("talk-start")).toBeVisible();
  await page.getByTestId("talk-start").click();
  await expect(page.getByTestId("talk-fallback")).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId("talk-deep-start")).toHaveCount(0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/s2-deep-04-fallback.png` });
  await page.getByTestId("talk-start").click();
  await expect(page.getByTestId("talk-deep")).toHaveCount(0);
  await expect(page.getByTestId("talk-hint")).toBeVisible({ timeout: 10000 });
  const asks = await talkUntilDone(page, "s2-deep-fallback");
  expect(asks).toEqual([
    "報告、ありがとうございます。それはいつも起きますか。",
    "ほかの画面でも起きますか。",
  ]);
  await page.screenshot({ path: `${SHOTS}/s2-deep-05-fallback-done.png` });
  expect(errors).toEqual([]);
});

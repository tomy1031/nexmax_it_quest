import { expect, type Page } from "@playwright/test";
import { enterPlanetArea, micReady, passListening, passWordPreview, tapMic } from "./helpers";
import { enterTakiCode } from "./taki-common";
import { mkdirSync, readFileSync } from "node:fs";
// ことばの データ（テストは リポジトリの 一番上で 動く）
const wordsJson = JSON.parse(readFileSync("content/words.json", "utf8")) as unknown;

/**
 * ステージ3「配属：お客さまと ミーティング！」を 通す テストの 共通の 部品（docs/design/03_ステージ2.md §8）。
 * 1本で 通すと 遅い 機械で 13分を こえたので、場面で 2本に 分けた（同時に 走らせられる）:
 * - e2e/stage3-a.spec.ts: ステージ選択（かぎ）→ 配属・朝礼・NMChat・イシュー・下調べ（s01）→ チーム・山本社長に あいさつ・おじぎ・席（s02）
 * - e2e/stage3-b.spec.ts: s03 から（チームは a と 同じ 2人を 保存して おく）→ リスニング → コツの 5問 → 質問 → お礼 → 報告 → 修了証
 * - 声の 会話は にせの 相手（src/lib/ai/live-fake.ts。window.__fakeLive）。3D の クリックは window.__quest.emit で 合図を 送る
 *   （山本社長と ホワイトボードの カードは 本当に 3D を クリックする）。
 */

export const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: { ok: boolean } | null;
  tip: string | null;
  choice: unknown;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  chapterBanner: number | null;
  memos: { id: string; text: string }[];
  vars?: Record<string, string>;
};

export const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: unknown) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: unknown) => void> }).__quest[
        f as string
      ]?.(a),
    [fn, arg] as const,
  );
const fakeLive = (page: Page, answers: string[]) =>
  page.evaluate((a) => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a };
  }, answers);

/** 質問の 時間で 言う こと（2人で 交代。① 自分 ② ソピア ③ 自分 …）。 */
const QUESTIONS: { say: string; card?: string; expect: string; shot?: string; board?: boolean }[] =
  [
    { say: "給料はいくらですか", card: "pay", expect: "new", shot: "q1-new" },
    { say: "新しい店はどこですか", expect: "known", shot: "q2-known" },
    { say: "いつ", expect: "unclear", shot: "q3-unclear" },
    { say: "ページの予算はいくらですか", card: "budget", board: true, expect: "new" },
    { say: "なぜプノンペンに店を出しますか", expect: "bonus", shot: "q5-bonus" },
    { say: "写真はありますか", expect: "undecided" },
    { say: "このページの目的は何ですか", card: "purpose", expect: "new" },
    { say: "茶道の先生はどんな仕事をしますか", expect: "new" },
    { say: "応募の条件は何ですか", expect: "new" },
    { say: "いつから働きますか", expect: "new" },
    { say: "ページはいつまでに作りますか", expect: "new", shot: "q11-last" },
  ];

/** ホワイトボードの カードの まん中（3D の 座標。src/stages/stage2/Whiteboard.tsx の 並びと 同じ）。 */
function boardCardWorld(index: number): [number, number, number] {
  const BW = 3.2;
  const BH = 1.7;
  const w = BW * 400;
  const h = BH * 400;
  const gap = w * 0.012;
  const cw = (w * 0.6 - gap * 3) / 4;
  const ch = (h * 0.77 - gap) / 2;
  const px = w * 0.385 + (index % 4) * (cw + gap) + cw / 2;
  const py = h * 0.19 + Math.floor(index / 4) * (ch + gap) + ch * 0.6;
  return [-0.8 - BW / 2 + px / 400, 1.6 + BH / 2 - py / 400, -3.47 + 0.01];
}
const CARD_ORDER = ["purpose", "job1", "job2", "cond", "start", "pay", "budget", "deadline"];

async function runMeeting(page: Page) {
  // コツ
  await expect(page.getByTestId("meeting-tips")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/s2-meeting-tips.png` });
  await page.getByTestId("meeting-lesson-go").click();
  // これは いい 質問ですか（1問目は わざと まちがえる: 山田さんの「新しい 店は どこですか。」に 👍）
  for (let i = 0; i < 5; i += 1) {
    await expect(page.getByTestId("meeting-quiz")).toBeVisible();
    const text = (await page.getByTestId("meeting-quiz-text").innerText()).replace(/\s/g, "");
    const good = /いつまで|給料/.test(text);
    const pick = i === 0 ? "good" : good ? "good" : "bad";
    await page.getByTestId(`meeting-quiz-${pick}`).click();
    await page.waitForTimeout(250);
    if (i === 0) {
      await expect(page.getByTestId("meeting-quiz-verdict")).toHaveAttribute("data-ok", "false");
      await page.screenshot({ path: `${SHOTS}/s2-meeting-quiz-wrong.png` });
    } else {
      await expect(page.getByTestId("meeting-quiz-verdict")).toHaveAttribute("data-ok", "true");
      if (i === 2) await page.screenshot({ path: `${SHOTS}/s2-meeting-quiz-right.png` });
    }
    await page.getByTestId("meeting-quiz-next").click();
  }

  // 質問
  await fakeLive(
    page,
    QUESTIONS.map((q) => q.say),
  );
  await expect(page.getByTestId("meeting-panel")).toBeVisible();
  // チーム（2人）で 交代する（相手の 名前が 出る）
  await expect(page.getByTestId("meeting-panel")).toContainText(PARTNER.name);
  await page.screenshot({ path: `${SHOTS}/s2-meeting-start.png` });
  await page.getByTestId("meeting-start").click();
  const mic = page.getByTestId("meeting-mic");
  await expect(mic).toBeEnabled({ timeout: 10000 });
  await page.waitForTimeout(600);

  for (const [i, q] of QUESTIONS.entries()) {
    if (q.card) {
      if (q.board) {
        // ホワイトボード（3D）の カードを 押して えらぶ
        const at = await page.evaluate(
          (p) =>
            (
              window as unknown as {
                __quest: { project: (x: number, y: number, z: number) => { x: number; y: number } };
              }
            ).__quest.project(p[0], p[1], p[2]),
          boardCardWorld(CARD_ORDER.indexOf(q.card)),
        );
        await page.mouse.click(at.x, at.y);
        await page.waitForTimeout(500);
        const topic = await page.getByTestId("meeting-topic").innerText();
        if (!topic.includes("予算")) await page.getByTestId(`meeting-card-${q.card}`).click();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${SHOTS}/s2-meeting-board-pick.png` });
      } else {
        await page.getByTestId(`meeting-card-${q.card}`).click();
      }
      if (i === 0) {
        for (let h = 1; h <= 3; h += 1) {
          await page.getByTestId("meeting-hint").click();
          await page.waitForTimeout(200);
          await page.screenshot({ path: `${SHOTS}/s2-meeting-hint-${h}.png` });
        }
      }
    }
    const before = await page.getByTestId("meeting-feedback").count();
    await expect(mic).toBeEnabled({ timeout: 10000 });
    await mic.click();
    await page.waitForTimeout(250);
    await mic.click();
    await expect
      .poll(() => page.getByTestId("meeting-feedback").count(), { timeout: 15000 })
      .toBeGreaterThan(before);
    await expect(page.getByTestId("meeting-last")).toHaveAttribute("data-result", q.expect);
    await page.waitForTimeout(900);
    if (q.shot) await page.screenshot({ path: `${SHOTS}/s2-meeting-${q.shot}.png` });
  }

  await page.getByTestId("meeting-show-result").click();
  await expect(page.getByTestId("meeting-result")).toBeVisible();
  await expect(page.getByTestId("meeting-stars")).toHaveAttribute("data-stars", "2");
  await expect(page.getByTestId("meeting-missed")).toHaveAttribute("data-missed", "job2");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/s2-meeting-result.png` });
  await page.getByTestId("meeting-next").click();
}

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

export type WordsLog = {
  previews: number;
  checks: number;
  wrongDone: boolean;
  shotCheck: boolean;
  shotPreview: Set<string>;
  okIds: string[];
};
export const newWordsLog = (): WordsLog => ({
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
export async function expectWordsDone(page: Page, log: WordsLog): Promise<void> {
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

/** a と b で そろえる チームの 相手（にせの クラスメイトの 1人目。a で 選ぶ 人）。 */
export const PARTNER = { id: "e2e-0", name: "ソピア" };

/** にせの クラスメイト・設定・名前を 入れる（ページを 開く 前に 呼ぶ）。 */
export async function setupStage3(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const names = ["ソピア", "ダラ", "チャンナ"];
    (window as unknown as { __fakeClassmates: unknown }).__fakeClassmates = names.map((n, i) => ({
      id: `e2e-${i}`,
      name: n,
      gender: i % 2 === 0 ? "female" : "male",
      avatar: null,
    }));
  });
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
}

export type Stage3Log = {
  words: WordsLog;
  /** 出た 画面（"id:mode"。続けて 同じ ものは 1つ） */
  panels: string[];
  /** 入った 場面 */
  sections: string[];
  /** 山本社長への あいさつで「やり直し」が 出た */
  greetWrong: boolean;
  /** 朝礼の 報告を 声で 言う ときに「もう一度」が 出た（docs/design/09_チケットと朝礼.md §3-2） */
  standupRetry: boolean;
};

/**
 * 台本を 進める。stopAt の 場面に 入ったら（その 前の 場面の ことば チェックが おわった あと）止まって 返す。
 * stopAt が なければ 修了証を 閉じて ステージ選択に もどるまで 進める。
 */
export async function runStage3(
  page: Page,
  opts: { stopAt?: string; minutes: number },
): Promise<Stage3Log> {
  const seen = new Set<string>();
  const words = newWordsLog();
  const log: Stage3Log = {
    words,
    panels: [],
    sections: [],
    greetWrong: false,
    standupRetry: false,
  };
  let lastSection = "";
  const deadline = Date.now() + opts.minutes * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (opts.stopAt && p.sectionId === opts.stopAt) return log;
    if (await handleWords(page, p, words)) continue;
    if (p.sectionId && p.sectionId !== lastSection && !p.chapterBanner) {
      await page
        .waitForFunction(
          () => {
            const s = (
              window as unknown as { __quest?: { play: () => Record<string, unknown> } }
            ).__quest?.play();
            return Boolean(
              s && (s.line || s.objective || s.panel || s.focus || s.wordPreview || s.wordCheck),
            );
          },
          undefined,
          { timeout: 20000 },
        )
        .catch(() => undefined);
      // 場面の 始めの ことばの 予告を 先に 閉じる（場面の 写真は 予告の あとで とる）
      if ((await play(page)).wordPreview) continue;
      lastSection = p.sectionId;
      log.sections.push(p.sectionId);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${SHOTS}/s2-stage-${p.sectionId}.png` });
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (log.panels.at(-1) !== key) log.panels.push(key);
      await page.waitForTimeout(500);
      if (!seen.has(`panel-${p.panel.id}-${p.panel.mode}`)) {
        seen.add(`panel-${p.panel.id}-${p.panel.mode}`);
        await page.screenshot({
          path: `${SHOTS}/s2-panel-${p.panel.id}-${p.panel.mode ?? ""}.png`,
        });
      }
      switch (p.panel.id) {
        case "taki":
          // ゲームの 世界（10の 場面の 中身は e2e/taki.spec.ts。ここは 番号で 先へ 進む）と 滝の 地図
          if (p.panel.mode === "map") await page.getByTestId("taki-map-close").click();
          else await enterTakiCode(page);
          break;
        case "nmchat":
          await page.getByTestId("channel-aoba-project").click();
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/s2-panel-nmchat-aoba.png` });
          await page.getByTestId("nmchat-close").click();
          break;
        case "tickets": {
          if (p.panel.mode === "aoba-late") {
            // おくれそうな ときに 早く 伝える（docs/design/09_チケットと朝礼.md §2-1）。
            // 「〜までに」を 書かずに 送る → 足りない → 書き足して 合格
            await expect(page.getByTestId("tickets")).toBeVisible();
            await page.getByTestId("ticket-row-21").click();
            // 見積もりで 選んだ 2時間が、イシューの 中に 残って いる
            await expect(page.getByTestId("ticket-detail")).toContainText("2時間");
            await page.getByTestId("ticket-input").fill("すみません、おくれそうです。");
            await page.getByTestId("ticket-send").click();
            await expect(page.getByTestId("ticket-miss")).toBeVisible();
            await page.screenshot({ path: `${SHOTS}/stage3-tickets-04-late-miss.png` });
            await page
              .getByTestId("ticket-input")
              .fill("すみません、パソコンのアップデートでおくれそうです。12時までにできます。");
            await page.getByTestId("ticket-send").click();
            await expect(page.getByTestId("tickets")).toHaveAttribute("data-phase", "done");
            await page.screenshot({ path: `${SHOTS}/stage3-tickets-05-late-ok.png` });
            await page.getByTestId("ticket-done").click();
            break;
          }
          const take = p.panel.mode === "aoba-take";
          await expect(page.getByTestId("tickets")).toBeVisible();
          await page.getByTestId("ticket-row-21").click();
          await page
            .getByTestId("ticket-input")
            .fill(take ? "わたしがします。" : "下調べが終わりました。新しい店はプノンペンです。");
          await page.getByTestId("ticket-send").click();
          if (take) {
            // 見積もり（§2-1）: 6時間は 14時の ミーティングに 間に合わない → 不正解 → 2時間と 理由を 書いて 合格
            await expect(page.getByTestId("ticket-estimate")).toBeVisible();
            await page.getByTestId("ticket-hours-6").click();
            await page
              .getByTestId("ticket-estimate-input")
              .fill("ページが 多いので、時間が かかります。");
            await page.getByTestId("ticket-estimate-send").click();
            await expect(page.getByTestId("ticket-estimate-miss")).toHaveAttribute(
              "data-miss",
              "long",
            );
            await expect(page.getByTestId("ticket-estimate-miss")).toContainText("不正解");
            await page.screenshot({ path: `${SHOTS}/stage3-tickets-01b-estimate-long.png` });
            // 時間だけで 理由が 無い → 足りない
            await page.getByTestId("ticket-hours-2").click();
            await page.getByTestId("ticket-estimate-input").fill("2時間です。");
            await page.getByTestId("ticket-estimate-send").click();
            await expect(page.getByTestId("ticket-estimate-miss")).toHaveAttribute(
              "data-miss",
              "reason",
            );
            await page
              .getByTestId("ticket-estimate-input")
              .fill("ページが 3つ あるので、2時間 かかります。");
            await page.getByTestId("ticket-estimate-send").click();
            await expect(page.getByTestId("tickets")).toHaveAttribute("data-phase", "done");
            expect((await play(page)).vars?.hours).toBe("2");
          }
          if (!take) await page.getByTestId("ticket-close").click();
          await page.screenshot({
            path: `${SHOTS}/stage3-tickets-${take ? "01-take" : "02-done"}.png`,
          });
          await page.getByTestId("ticket-done").click();
          break;
        }
        case "research": {
          // 下調べ: サイトの 中で 答えを 見つけて 押す。まちがえると「不正解」と 出る
          await expect(page.getByTestId("research-ask")).toBeVisible();
          await page.getByTestId("research-block-menu").click();
          await expect(
            page.locator('[data-testid="research-verdict"][data-ok="true"]'),
          ).toHaveCount(0, { timeout: 8000 });
          await expect(page.getByTestId("research-verdict")).toHaveAttribute("data-ok", "false");
          await page.screenshot({ path: `${SHOTS}/stage3-research-01-ng.png` });
          await page.getByTestId("research-block-what").click();
          await expect(
            page.locator('[data-testid="research-verdict"][data-ok="true"]'),
          ).toHaveCount(0, { timeout: 8000 });
          await expect(page.getByTestId("research-memo-q-what")).toBeVisible();
          await page.getByTestId("research-page-shops").click();
          await page.getByTestId("research-block-shops").click();
          await expect(
            page.locator('[data-testid="research-verdict"][data-ok="true"]'),
          ).toHaveCount(0, { timeout: 8000 });
          await expect(page.getByTestId("research-memo-q-shops")).toBeVisible();
          await page.getByTestId("research-page-news").click();
          await page.getByTestId("research-block-new").click();
          await expect(
            page.locator('[data-testid="research-verdict"][data-ok="true"]'),
          ).toHaveCount(0, { timeout: 8000 });
          await expect(page.getByTestId("research-memo-q-new")).toBeVisible();
          // 抹茶の 話（docs/design/24 §12-6）
          await page.getByTestId("research-page-matcha").click();
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/stage3-research-03-matcha.png` });
          for (const id of ["kona", "sado"]) {
            await page.getByTestId(`research-block-${id}`).click();
            await expect(
              page.locator('[data-testid="research-verdict"][data-ok="true"]'),
            ).toHaveCount(0, { timeout: 8000 });
          }
          await expect(page.getByTestId("research-memo-q-sado")).toBeVisible();
          // 給料は サイトに 書いて いない → ミーティングで 聞く
          await page.getByTestId("research-none").click();
          await expect(page.getByTestId("research-done")).toBeVisible();
          await page.screenshot({ path: `${SHOTS}/stage3-research-02-done.png` });
          await page.getByTestId("research-close").click();
          break;
        }
        case "team":
          await page.getByTestId("team-multi").click();
          await page.getByTestId("team-pick-e2e-0").click();
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/s2-panel-team-picked.png` });
          await page.getByTestId("team-done").click();
          break;
        case "listening-lines":
          // 朝礼の 先輩 2人の 報告（docs/design/24 §12-5）
          await passListening(page, p.panel.mode!);
          break;
        case "listening": {
          // ヘンディさんと 山本社長の 話（content/listenings/aoba-kickoff.json）。声は にせ
          await page.evaluate(() => {
            const w = window as unknown as { __fakeLive?: unknown };
            w.__fakeLive ??= { answers: [] };
          });
          await expect(page.getByTestId("listen-intro")).toBeVisible();
          await page.getByTestId("listen-start").click();
          await page.waitForTimeout(700);
          await page.screenshot({ path: `${SHOTS}/s2-listen-01.png` });
          const input = page.getByTestId("listen-input");
          for (const w of [
            "プノンペン",
            "採用ページ",
            "ぼしゅう",
            "二人",
            "茶道",
            "てんちょう",
            "カンボジア",
            "応募",
            "新しい",
            "店",
            "働く",
            "人",
            "ページ",
          ]) {
            await input.fill(w);
            await page.getByTestId("listen-submit").click();
            await page.waitForTimeout(120);
            if (await page.getByTestId("listen-review").isEnabled()) break;
          }
          await page.screenshot({ path: `${SHOTS}/s2-listen-02-goal.png` });
          await expect(page.getByTestId("listen-review")).toBeEnabled();
          await page.getByTestId("listen-review").click();
          while (await page.getByTestId("listen-review-forward").isEnabled()) {
            await page.getByTestId("listen-review-forward").click();
            await page.waitForTimeout(60);
          }
          await page.getByTestId("listen-to-works").click();
          // ワーク: わかった ことを ホワイトボードの 所に 置く（わざと 1回 まちがえる）
          await expect(page.getByTestId("listen-work-sort")).toBeVisible();
          await page.getByTestId("sort-card-who").click();
          await page.getByTestId("sort-slot-where").click();
          await expect(page.getByTestId("work-ng")).toBeVisible();
          await page.screenshot({ path: `${SHOTS}/s2-listen-03-sort-ng.png` });
          for (const id of ["where", "who", "kind", "goal"]) {
            await page.getByTestId(`sort-card-${id}`).click();
            await page.getByTestId(`sort-slot-${id}`).click();
            await page.waitForTimeout(80);
          }
          await page.screenshot({ path: `${SHOTS}/s2-listen-04-sort-done.png` });
          await page.getByTestId("work-next").click();
          await expect(page.getByTestId("listening-panel")).toHaveCount(0);
          break;
        }
        case "meeting":
          await runMeeting(page);
          break;
        case "talk": {
          const answers =
            p.panel.mode === "morning"
              ? ["おはようございます"]
              : p.panel.mode === "chorei"
                ? ["今日も1日、よろしくお願いします"]
                : p.panel.mode === "chorei-standup"
                  ? // 朝礼の 報告を 声で（§3-2）。1回目は 昨日の 文の 所で 今日の 文を 言って しまう → もう一度
                    [
                      "今日はAobaのサイトを調べます",
                      "昨日はネオンモールのアプリを作りました",
                      "今日はAobaのサイトを調べます",
                      "困っていることはありません",
                    ]
                  : p.panel.mode === "yamamoto-greet"
                    ? [
                        "こんにちは",
                        "はじめまして。ネクストメイクのソクピセットと申します。よろしくお願いいたします。",
                      ]
                    : ["本日はありがとうございました。会社で整理して、また、ご連絡します。"];
          await fakeLive(page, answers);
          await page.getByTestId("talk-start").click();
          if (p.panel.mode === "chorei-standup") {
            // 見本は 自分が 書いた 文（報告の 画面で 書いた 1文目）
            await expect(page.getByTestId("talk-line")).toHaveAttribute("data-own", "true", {
              timeout: 10000,
            });
            expect(await plainText(page, "talk-line")).toBe(
              "昨日はネオンモールのアプリを作りました。",
            );
          }
          for (let i = 0; i < 40; i += 1) {
            await page.waitForTimeout(500);
            // 重い ときに 見のがさないよう、毎回 確かめる
            if (
              p.panel.mode === "chorei-standup" &&
              !log.standupRetry &&
              (await page.getByTestId("talk-retry").isVisible())
            ) {
              log.standupRetry = true;
              await expect(page.getByTestId("talk-line")).toHaveAttribute("data-own", "true");
              await page.screenshot({ path: `${SHOTS}/s2-talk-standup-retry.png` });
            }
            // 重い ときに 見のがさないよう、毎回「やり直し」の 表示を 確かめる（1回目の「こんにちは」だけでは 足りない）
            if (
              p.panel.mode === "yamamoto-greet" &&
              !log.greetWrong &&
              (await page.getByTestId("talk-retry").isVisible())
            ) {
              log.greetWrong = true;
              await page.screenshot({ path: `${SHOTS}/s2-talk-greet-retry.png` });
            }
            if (await page.getByTestId("talk-next").isVisible()) break;
            const mic = page.getByTestId("talk-mic");
            if (await micReady(mic)) {
              await tapMic(mic);
              await page.waitForTimeout(300);
              await tapMic(mic);
              await page.waitForTimeout(900);
              if (
                p.panel.mode === "yamamoto-greet" &&
                !log.greetWrong &&
                (await page.getByTestId("talk-retry").isVisible())
              ) {
                log.greetWrong = true;
                await page.screenshot({ path: `${SHOTS}/s2-talk-greet-retry.png` });
              }
            }
          }
          if (p.panel.mode === "yamamoto-greet") expect(log.greetWrong).toBe(true);
          if (p.panel.mode === "chorei-standup") expect(log.standupRetry).toBe(true);
          await page.screenshot({ path: `${SHOTS}/s2-talk-${p.panel.mode}-done.png` });
          await page.getByTestId("talk-next").click();
          break;
        }
        case "wrap-report": {
          if (p.panel.mode === "chorei-standup") {
            // 朝礼の 報告（docs/design/09_チケットと朝礼.md §3）: 選ぶ 画面は 出ず、3つの 欄から 始まる。
            // 困って いる ことを 書かずに 送る → 不合格（✕）→ 書き足して 合格（キーが 無いので きまり）
            await expect(page.getByTestId("wrap-report")).toBeVisible();
            await expect(page.getByTestId("wrap-choose-one")).toHaveCount(0);
            await expect(page.getByTestId("wrap-reselect")).toHaveCount(0);
            // ふりがなが 間に 入るので、漢字の ない 所で 確かめる
            await expect(page.getByTestId("wrap-report")).toContainText("いる ことは ありますか");
            await expect(page.getByTestId("wrap-three-input-next")).toBeVisible();
            await page.waitForTimeout(400);
            await page.screenshot({ path: `${SHOTS}/s2-chorei-report-1-write.png` });
            await page
              .getByTestId("wrap-three-input-result")
              .fill("昨日は ネオンモールの アプリを 作りました。");
            await page
              .getByTestId("wrap-three-input-reason")
              .fill("今日は Aobaの サイトを 調べます。");
            await page.getByTestId("wrap-send").click();
            await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "false");
            await expect(page.getByTestId("wrap-verdict")).toContainText("不合格");
            await expect(page.getByTestId("wrap-item-next")).toHaveAttribute(
              "data-status",
              "missing",
            );
            await expect(page.getByTestId("wrap-item-result")).toHaveAttribute("data-status", "ok");
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${SHOTS}/s2-chorei-report-2-fail.png` });
            await page.getByTestId("wrap-three-input-next").fill("困って いる ことは ありません。");
            await page.getByTestId("wrap-send").click();
            await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
            await expect(page.getByTestId("wrap-reply")).toContainText("下調");
            await expect(page.getByTestId("wrap-try-three")).toHaveCount(0);
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${SHOTS}/s2-chorei-report-3-pass.png` });
            await page.getByTestId("wrap-next").click();
            break;
          }
          // 章の おわりの 報告: 1文で 報告する（メモも 同じ 画面に 出る）
          await expect(page.getByTestId("wrap-report")).toBeVisible();
          await expect(page.getByTestId("wrap-report")).toContainText("給料");
          await page.getByTestId("wrap-choose-one").click();
          await page.getByTestId("wrap-one-input").fill("山本社長と ミーティングを しました。");
          await page.getByTestId("wrap-send").click();
          await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
          await page.screenshot({ path: `${SHOTS}/s2-wrap-report-pass.png` });
          await page.getByTestId("wrap-next").click();
          break;
        }
        case "mail": {
          // 山本社長への お礼の メール（docs/design/09_チケットと朝礼.md §6）。キーが 無いので 決まりで 見る。
          // 1回目: 宛名が「さん」・くだけた 言葉・結びが 無い → 不合格（欄ごとの ○✕と、直す こと 1つ）→ 直して 合格 → 返事が 届く
          const fillMail = async (v: Record<string, string>) => {
            for (const [id, text] of Object.entries(v))
              await page.getByTestId(`mail-input-${id}`).fill(text);
          };
          await expect(page.getByTestId("mail")).toBeVisible();
          // 左に 山田さんの 下書き（件名 なし・くだけた 言葉）
          await expect(page.getByTestId("mail-draft")).toContainText("っす");
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/stage3-mail-1-write.png` });
          await fillMail({
            subject: "ミーティングのお礼",
            atena: "山本さん",
            nanori: "ネクストメイクのソクです。",
            orei: "今日はありがとうございました。",
            yotei: "ページのこと、了解です。",
            musubi: "",
          });
          await page.getByTestId("mail-send").click();
          await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "false");
          await expect(page.getByTestId("mail-verdict")).toContainText("不合格");
          await expect(page.getByTestId("mail-item-atena")).toHaveAttribute(
            "data-status",
            "missing",
          );
          await expect(page.getByTestId("mail-item-musubi")).toHaveAttribute(
            "data-status",
            "missing",
          );
          await expect(page.getByTestId("mail-item-subject")).toHaveAttribute("data-status", "ok");
          // 直す ことは 1つだけ（いちばん 上の ✕の 欄 = 宛名）。答えの 文は 出さない
          await expect(page.getByTestId("mail-fix")).toContainText("様");
          await expect(page.getByTestId("mail-source")).toHaveAttribute("data-source", "rule");
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/stage3-mail-2-fail.png` });
          await fillMail({
            atena: "Aoba株式会社 山本様",
            nanori: "ネクストメイクの ソク ピセットです。",
            orei: "本日は お時間を いただき、ありがとう ございました。",
            yotei: "聞いた ことを 整理して、来週 ページの 案を 送ります。",
            musubi: "よろしく お願いいたします。",
          });
          await page.getByTestId("mail-send").click();
          await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "true");
          await expect(page.getByTestId("mail-reply")).toBeVisible({ timeout: 10000 });
          // 返事の 件名は「Re: 自分の 件名」、宛名は 自分の 名前＋様
          await expect(page.getByTestId("mail-reply")).toContainText("Re:");
          await expect(page.getByTestId("mail-reply")).toContainText("ソク ピセット");
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/stage3-mail-3-reply.png` });
          await page.getByTestId("mail-next").click();
          break;
        }
        case "certificate": {
          const memo = p.memos.find((x) => x.id === "aoba-heard");
          expect(memo?.text).toContain("給料");
          await page.waitForTimeout(800);
          await expect(page.getByTestId("certificate")).toContainText("contract development");
          await page.screenshot({ path: `${SHOTS}/s2-zz-certificate.png` });
          await page.getByTestId("cert-close").click();
          await page.waitForURL("**/stages");
          // ステージ選択は 大阪の 星から 始まる。ステージ3の ある エリア（受託 Aoba）に 入る
          await enterPlanetArea(page, "aoba");
          // クリアすると 次の ステージが 選ばれるので、ステージ3を 選び直して 見る
          // 遅い 機械では、星から エリアの 画面に 切りかわるまで 5秒を こえる ことが ある
          await expect(page.getByTestId("stage-tab-3")).toBeVisible({ timeout: 30000 });
          await expect(page.getByTestId("stage-tab-3")).toHaveAttribute("data-cleared", "true");
          await page.getByTestId("stage-tab-3").click();
          await expect(page.getByTestId("stage-card-3")).toContainText("クリア");
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/s2-zz-stages-cleared.png` });
          return log;
        }
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/s2-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.verdict || p.line) {
      const key = `line-${p.sectionId}-${p.line?.text ?? ""}`;
      if (!seen.has(key) && /山本|ホワイトボード|はじめまして/.test(p.line?.text ?? "")) {
        seen.add(key);
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/s2-line-${seen.size}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (w === "emote:bow") {
        await page.screenshot({ path: `${SHOTS}/s2-emote-bow-${p.sectionId}.png` });
        await page.getByTestId("emote-bow").click();
        await page.waitForTimeout(1600);
        continue;
      }
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/s2-wait-${w.replace(":", "-")}.png` });
      }
      if (w === "click:yamamoto") {
        // 山本社長は アップの 間に クリックする。合図を 送らずに 本当に 3D を クリックする
        // （歩けない 間に クリックしても 会話が 始まらなかった。tomy さん 2026-11-26）
        await page.waitForTimeout(2500);
        const at = await page.evaluate(() =>
          (
            window as unknown as {
              __quest: { project: (x: number, y: number, z: number) => { x: number; y: number } };
            }
          ).__quest.project(-1.9, 0.9, 2.4),
        );
        await page.mouse.click(at.x, at.y);
        await expect
          .poll(async () => (await play(page)).waitingFor, { timeout: 5000 })
          .not.toBe("click:yamamoto");
        continue;
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error(`時間切れ: 最後の場面 ${lastSection}`);
}

import { searchCommute } from "./navigation-helpers";
import { expect, test, type Page } from "@playwright/test";
import { enterPlanetArea, micReady, passListening, passWordPreview, tapMic } from "./helpers";
import { fillJikoPrep } from "./jiko-common";
import { mkdirSync, readFileSync } from "node:fs";
// ことばの データ（テストは リポジトリの 一番上で 動く）
const wordsJson = JSON.parse(readFileSync("content/words.json", "utf8")) as unknown;

/**
 * ステージ1を最初から最後まで通す。
 * - タイトル → 設定（名前・ニックネーム）→ スタート → ダイブ → ステージ選択 → ステージ1
 * - 台本の待ち（クリック・到着）は、3D の画素をクリックする代わりに window.__quest.emit で合図を送る
 *   （ソフトウェアの描画は遅く、場所がずれやすいため。Fable 5.2 のレビュー）。画面の部品（NMChat・路線図・メモ・連絡）は本物をクリックする。
 * - まちがえる道（谷町線の改札・反対の電車・電話に出る）も1回ずつ通る。
 * - GitHub の 遅い 機械で 41.6分 かかり、46分の 制限に 近づいた（2026-12-31）ので、阿波座駅（s13-awaza）の 前で 2つに 分けた。
 *   前半は 阿波座駅に 着く 所まで、後半は 阿波座駅から 修了証まで。確かめる 中身は 分ける 前と 同じ。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

/** 3段の ヒントが 出るのを 確かめて 写真を 撮る 目当て（台本の 待つ 合図）。 */
const LADDER_SHOTS = new Set([
  "click:alarm",
  "click:pass-machine",
  "click:gate-M",
  "click:stairs-C",
  "click:train-2",
  "emote:bow",
  "floor:7",
  "click:seat-front",
]);

type Play = {
  sectionId: string;
  scene: string | null;
  line: { text: string } | null;
  verdict: { ok: boolean } | null;
  dream: unknown[] | null;
  tip: string | null;
  choice: { options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  wordCard: string | null;
  why: string | null;
  chapterBanner: number | null;
  ended: boolean;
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

/**
 * 駅の 看板の 字を 押すと ことばの カード（ことばノートに 入る）、ホームの エスカレーターの 印を 押すと
 * 「日本の なぜ？」の カードが 出る こと。どちらも 台本は 待たない（押しても 待って いる 物は 変わらない）。
 * 押したら true（呼んだ 側は 次の まわりへ）。
 */
async function pressStationSpots(page: Page, seen: Set<string>, waiting: string): Promise<boolean> {
  const targets = await page.evaluate(() =>
    Object.keys(
      (window as unknown as { __quest: { layout: () => { targets: object } } }).__quest.layout()
        .targets,
    ),
  );
  if (!seen.has("spot-kippu") && targets.includes("word-kippu")) {
    seen.add("spot-kippu");
    expect(targets).toEqual(expect.arrayContaining(["word-deguchi", "word-kaisatsu"]));
    await quest(page, "emit", "click:word-kippu");
    await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "kippu");
    await page.screenshot({ path: `${SHOTS}/words-spot-kippu.png` });
    await page.getByTestId("word-card-know").click();
    await expect(page.getByTestId("word-card")).toHaveCount(0);
    expect((await play(page)).waitingFor).toBe(waiting);
    const saved = await page.evaluate(
      () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.words,
    );
    expect(saved.kippu).toBeTruthy();
    return true;
  }
  if (!seen.has("spot-escalator") && targets.includes("why-escalator")) {
    seen.add("spot-escalator");
    expect(targets).toEqual(
      expect.arrayContaining(["why-tenji-block", "why-josei-senyo", "word-bansen"]),
    );
    await quest(page, "emit", "click:why-escalator");
    await expect(page.getByTestId("why")).toContainText("エスカレーター");
    await expect(page.getByTestId("why-count")).toContainText(/\/ \d+/);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/why-escalator.png` });
    await page.getByTestId("why-close").click();
    await expect(page.getByTestId("why")).toHaveCount(0);
    expect((await play(page)).waitingFor).toBe(waiting);
    return true;
  }
  return false;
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

/** 会場の 席の メンバー（DB の 代わりに にせの メンバー。src/lib/classmates.ts）。 */
async function fakeClassmates(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const names = [
      "ソピア",
      "ダラ",
      "チャンナ",
      "ソカ",
      "ビチカ",
      "ラタナ",
      "スレイ",
      "ボパ",
      "コサル",
      "リナ",
    ];
    (window as unknown as { __fakeClassmates: unknown }).__fakeClassmates = names.map((n, i) => ({
      id: `e2e-${i}`,
      name: n,
      gender: i % 3 === 1 ? "female" : "male",
      avatar: null,
    }));
  });
}

async function openStage1(page: Page, from?: string): Promise<void> {
  await page.goto(`/stage/stage1?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 前半の 終わりに 端末に 残って いる 物（前半が 確かめ、後半は これで 始める）。 */
const CARRY = { outfit: "suit", leaveAt: "8:00" };

/** 2つに 分ける 所（阿波座駅）。 */
const HALF = "s13-awaza";

/** 修了証を 閉じて ステージ選択に「クリア」が 出る 所まで 進む。stopAt を わたすと、その 場面に 入った 所で 止める。 */
async function walkStage1(
  page: Page,
  words: WordsLog,
  stopAt?: string,
): Promise<{ sections: string[]; seen: Set<string> }> {
  const seen = new Set<string>();
  const sections: string[] = [];
  const wrongDone = new Set<string>();
  let lastSection = "";
  // 遅い 機械（CPU 4つ）でも 最後まで 通るように（2026-11-26 に 7分、2026-12-08 に 13分では 足りなかった。CI の 遅い 機械で 15分）
  // 2026-12-11 に 入社式の あと（服の きまり）を 足して、さらに のばした
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 46 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (stopAt && p.sectionId === stopAt) return { sections, seen };
    if (await handleWords(page, p, words)) continue;
    if (p.sectionId && p.sectionId !== lastSection && !p.chapterBanner) {
      // 場面の 3D の読みこみが終わり、台本が動き出してから写真をとる（読みこみ中の写真にしない）
      await page
        .waitForFunction(
          () => {
            const q = (window as unknown as { __quest?: { play: () => Record<string, unknown> } })
              .__quest;
            const s = q?.play();
            return Boolean(
              s &&
              (s.line ||
                s.objective ||
                s.panel ||
                s.choice ||
                s.focus ||
                s.wordPreview ||
                s.wordCheck),
            );
          },
          undefined,
          { timeout: 20000 },
        )
        .catch(() => undefined);
      // 場面の 始めの ことばの 予告を 先に 閉じる（場面の 写真は 予告の あとで とる）
      if ((await play(page)).wordPreview) continue;
      lastSection = p.sectionId;
      await page.waitForTimeout(800);
      if (!seen.has(p.sectionId)) {
        seen.add(p.sectionId);
        sections.push(p.sectionId);
        await page.screenshot({ path: `${SHOTS}/stage-${p.sectionId}.png` });
      }
      continue;
    }
    if (p.panel) {
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/panel-${p.panel.id}.png` });
      switch (p.panel.id) {
        case "nmchat":
          await page.getByTestId("channel-onboarding").click();
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/panel-nmchat-onboarding.png` });
          await page.getByTestId("nmchat-close").click();
          break;
        case "avatar":
          // 服は 自由（案内は「服： 自由です。」）。ここでは スーツを 選ぶ
          await expect(page.getByTestId("avatar-today-note")).toBeVisible();
          await page.getByTestId("avatar-cat-outfit").click();
          await page.getByTestId("avatar-outfit-casual").click();
          await expect(page.getByTestId("avatar-warn")).toHaveCount(0);
          await page.getByTestId("avatar-cat-outfit").click();
          await page.getByTestId("avatar-outfit-suit").click();
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/panel-avatar-suit.png` });
          await page.getByTestId("avatar-done").click();
          break;
        case "dress-code": {
          const put = async (card: string, day: string) => {
            await page.getByTestId(`dress-card-${card}`).click();
            await page.getByTestId(`dress-day-${day}`).click();
          };
          await put("oc", "day-normal");
          await put("jacket", "day-come");
          await put("suit", "day-visit");
          await page.getByTestId("dress-check").click();
          await page.getByTestId("dress-done").click();
          break;
        }
        case "route-search":
          await searchCommute(page);
          await expect(page.getByTestId("nav-details")).toContainText("本町");
          await page.screenshot({ path: `${SHOTS}/panel-route-search.png` });
          await page.getByTestId("nav-close").click();
          break;
        case "report":
          await page
            .getByTestId("report-input")
            .fill("おはようございます。阿波座駅に 着きました。");
          await page.getByTestId("report-send").click();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/panel-report-sent.png` });
          await page.getByTestId("report-close").click();
          break;
        case "listening-lines": {
          // 社長の 話（全体を 聞いて うめる。docs/design/16_社長の話.md）。くわしい 確かめは shacho.spec.ts
          expect(p.panel.mode).toBe("shacho-speech");
          await passListening(page, "shacho-speech", {
            shots: `${SHOTS}/shacho-1`,
            half: true,
            wrong: 0,
          });
          await expect(page.getByTestId("listening-panel")).toHaveCount(0);
          await expect(page.getByTestId("memo-shacho")).toBeVisible();
          break;
        }
        case "talk": {
          // 声の 会話（Gemini Live）。テストでは にせの 相手（src/lib/ai/live-fake.ts）に つなぐ。
          // 1回目は わざと まちがえる（受付: 大事な ことばが 足りない / ヘンディさん: あいさつが ちがう）
          const answers =
            p.panel.mode === "shacho-check"
              ? ["わかりません", "時間を守ることです"]
              : p.panel.mode === "reception"
                ? [
                    "よろしくお願いします",
                    "わたくし、本日入社するソクピセットと申します。よろしくお願いいたします。",
                  ]
                : ["こんにちは", "おはようございます"];
          await page.evaluate((a) => {
            (window as unknown as { __fakeLive: unknown }).__fakeLive = {
              answers: a,
              reply: "いいですね",
            };
          }, answers);
          await page.getByTestId("talk-start").click();
          for (let i = 0; i < 40; i += 1) {
            await page.waitForTimeout(500);
            if (await page.getByTestId("talk-next").isVisible()) break;
            const mic = page.getByTestId("talk-mic");
            if (await micReady(mic)) {
              await tapMic(mic);
              await page.waitForTimeout(300);
              await tapMic(mic);
              await page.waitForTimeout(900);
              const shot = `talk-${p.panel.mode}-${i}`;
              if (!seen.has(shot) && i < 6) {
                seen.add(shot);
                await page.screenshot({ path: `${SHOTS}/${shot}.png` });
              }
            }
          }
          await page.screenshot({ path: `${SHOTS}/talk-${p.panel.mode}-done.png` });
          await page.getByTestId("talk-next").click();
          break;
        }
        case "jiko-prep":
          // 自己紹介の 準備（テンプレートで うめる。docs/design/17_自己紹介.md）
          await fillJikoPrep(page);
          break;
        case "jiko-listen":
          // 自己紹介タイムを 聞く 画面。先生が 進めなくても「先に 進む」で 進める
          await page.getByTestId("jiko-listen-skip").click();
          break;
        case "certificate":
          await page.waitForTimeout(800);
          await page.screenshot({ path: `${SHOTS}/zz-certificate.png` });
          await page.getByTestId("cert-close").click();
          await page.waitForURL("**/stages");
          // ステージ選択は 大阪の 星から 始まる。入社の 日の エリアに 入る
          await enterPlanetArea(page, "join");
          // クリアすると 次の ステージ（ランチ）が 選ばれるので、入社初日を 選び直して 見る
          // 遅い 機械では、星から エリアの 画面に 切りかわるまで 5秒を こえる ことが ある
          await expect(page.getByTestId("stage-tab-1")).toBeVisible({ timeout: 30000 });
          await expect(page.getByTestId("stage-tab-1")).toHaveAttribute("data-cleared", "true");
          await page.getByTestId("stage-tab-1").click();
          await expect(page.getByTestId("stage-card-1")).toContainText("クリア");
          await page.screenshot({ path: `${SHOTS}/zz-stages-cleared.png` });
          return { sections, seen };
      }
      await page.waitForTimeout(300);
      continue;
    }
    // 押した ことばの カードと「日本の なぜ？」の カードを 閉じる
    if (p.wordCard) {
      await page.getByTestId("word-card-know").click();
      continue;
    }
    if (p.why) {
      await page.getByTestId("why-close").click();
      continue;
    }
    if (p.tip) {
      await page.waitForTimeout(250);
      if (!seen.has(`tip-${p.tip}`)) {
        seen.add(`tip-${p.tip}`);
        await page.screenshot({ path: `${SHOTS}/tip-${p.tip}.png` });
      }
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      await page.screenshot({ path: `${SHOTS}/choice-${p.sectionId}.png` });
      // 電車の 中の 電話: 出て みる（どれを 選んでも 進む。まわりの 人が 見る）
      const answerPhone = p.sectionId === "s09-train";
      await page.getByTestId(`choice-${answerPhone ? 0 : 1}`).click();
      if (answerPhone) {
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/stare.png` });
      }
      continue;
    }
    if (p.verdict || p.line || p.dream) {
      if (p.verdict && !seen.has(`verdict-${p.sectionId}-${p.verdict.ok}`)) {
        seen.add(`verdict-${p.sectionId}-${p.verdict.ok}`);
        await page.screenshot({
          path: `${SHOTS}/verdict-${p.sectionId}-${p.verdict.ok ? "ok" : "ng"}.png`,
        });
      }
      if (p.dream) await page.screenshot({ path: `${SHOTS}/dream.png` });
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      // まちがえる道も1回ずつ通る
      const wrong: Record<string, string> = {
        "click:gate-M": "click:gate-T",
        "click:train-2": "click:train-1",
        "click:stairs-C": "click:stairs-Y",
        "floor:7": "floor:wrong",
        "click:seat-front": "click:seat-back",
      };
      // 3段の ヒント。判断する 目当てでは 3段目だけ 手で 開く。
      // 2段目の「見る 所」は 3D なら こはく色の 矢印、画面の ボタンなら 光る 枠
      const ladderKey = `ladder:${p.sectionId}:${w}`;
      if (LADDER_SHOTS.has(w) && !seen.has(ladderKey)) {
        seen.add(ladderKey);
        const bubble = page.getByTestId("hint-bubble");
        if (
          // 改札・階段・ホームは 本体 #84 から 案内する 形に なり、3段目も 自動で 出る
          ["floor:7", "click:seat-front"].includes(w)
        ) {
          const near = bubble.getByTestId("objective-near-toggle");
          await expect(near).toBeVisible({ timeout: 8000 });
          await expect(bubble.getByTestId("hint-step-3")).toHaveCount(0);
          await near.click();
        }
        await expect(bubble).toHaveAttribute("data-level", "3", { timeout: 8000 });
        await expect(bubble.getByTestId("hint-step-1")).toBeVisible();
        await expect(bubble.getByTestId("hint-step-2")).toBeVisible();
        await expect(bubble.getByTestId("hint-step-3")).toBeVisible();
        if (w === "emote:bow")
          await expect(page.locator('[data-hint-target="emote-bow"]')).toHaveAttribute(
            "data-hint-on",
            "1",
          );
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/ladder-${p.sectionId}.png` });
      }
      if (w === "emote:bow") {
        await page.screenshot({ path: `${SHOTS}/emote-bow.png` });
        await page.getByTestId("emote-bow").click();
        await page.waitForTimeout(1600);
        continue;
      }
      // 駅の 看板の 字（ことばの 印）と「日本の なぜ？」の 印を 1つずつ 押す。台本は 進まない
      if (await pressStationSpots(page, seen, w)) continue;
      const key = `${p.sectionId}:${w}`;
      if (wrong[w] && !wrongDone.has(key)) {
        wrongDone.add(key);
        await quest(page, "emit", wrong[w]);
      } else {
        if (w === "ticket:purchased") {
          await page.waitForTimeout(800);
          await page.screenshot({ path: `${SHOTS}/ticket-machine.png` });
        }
        await quest(page, "emit", w);
      }
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error(`時間切れ: 最後の場面 ${lastSection}`);
}

test("ステージ1 前半: タイトルから 阿波座駅に 着くまで", async ({ page }) => {
  test.setTimeout(47 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  // ログイン済み（playwright.config.ts）で 名前が まだ ない ときは、スタートの 代わりに 名前を 入れる 案内が 出る
  await expect(page.getByTestId("title-profile")).toBeVisible();
  await expect(page.getByTestId("title-start")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/01-title-locked.png` });

  await page.getByTestId("title-settings").click();
  await page.getByTestId("settings-name").fill("ソク ピセット");
  await page.getByTestId("settings-nickname").fill("ソク");
  // 学校と 期生（academy と 共有の ユーザーの 表に 書く。ここでは ログインしないので 端末だけ）
  await page.getByTestId("settings-school-AUPP").click();
  await page.getByTestId("settings-cohort-2").click();
  await expect(page.getByTestId("settings-school-AUPP")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("settings-cohort-2")).toHaveAttribute("aria-pressed", "true");
  await fakeClassmates(page);
  await expect(page.getByTestId("settings-status")).toContainText("スタート");
  await page.screenshot({ path: `${SHOTS}/02-settings.png` });

  await page.goto("/");
  await expect(page.getByTestId("title-start")).toBeEnabled();
  await page.evaluate(() => {
    const raw = localStorage.getItem("nexmax-it-quest:settings");
    const s = raw ? JSON.parse(raw) : { state: {}, version: 1 };
    s.state.sound = false;
    localStorage.setItem("nexmax-it-quest:settings", JSON.stringify(s));
  });
  await page.screenshot({ path: `${SHOTS}/03-title-ready.png` });
  await page.getByTestId("title-start").click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/04-dive.png` });
  await page.waitForURL("**/stages", { timeout: 15000 });
  await page.screenshot({ path: `${SHOTS}/05-stages.png` });

  await openStage1(page);
  const words = newWordsLog();
  const { sections, seen } = await walkStage1(page, words, HALF);
  expect(sections).toEqual([
    "s00-yoru",
    "s01-wake",
    "s03-dress",
    "s04-crossing",
    "s06-ticket",
    "s07-gate",
    "s08-platform",
    "s09-train",
    "s10-hommachi",
  ]);
  for (const mark of ["spot-kippu", "spot-escalator"]) expect(seen.has(mark), mark).toBe(true);
  await expectWordsDone(page, words);
  // 後半は、ここまでに 端末に 残った 物（えらんだ 服と 家を 出る 時間）から 始める
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state,
  );
  expect(saved.avatar.outfit).toBe(CARRY.outfit);
  expect(saved.leaveAt).toBe(CARRY.leaveAt);
  expect(errors).toEqual([]);
});

test("ステージ1 後半: 阿波座駅から 修了証まで（声の 会話は にせの 相手）", async ({ page }) => {
  test.setTimeout(47 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await fakeClassmates(page);
  await page.goto("/");
  await page.evaluate((carry) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.avatar = { ...g.state.avatar, outfit: carry.outfit, outfitBy: "self" };
    g.state.leaveAt = carry.leaveAt;
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  }, CARRY);
  await openStage1(page, HALF);
  const words = newWordsLog();
  const { sections } = await walkStage1(page, words);
  expect(sections).toEqual([
    "s13-awaza",
    "s14-reception",
    "s15-hall",
    "s15-shacho",
    "s15-jiko",
    "s17-fukuso",
  ]);
  await expectWordsDone(page, words);
  expect(errors).toEqual([]);
});

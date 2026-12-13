import { expect, test, type Page } from "@playwright/test";
import { micReady } from "./helpers";
import { PARTNER, play, setupStage3, SHOTS } from "./stage3-common";

/**
 * ミーティングの 上級（stage3-adv。docs/design/03_ステージ2.md §9-5）を 最初から 最後まで 通す。
 * ステージ3の カードの 下の「上級に 挑戦する」→ 準備（チーム 2人・席）→ 上級の コツと 読む 確認（1回 まちがえる）→
 * 質問（1回目の 答え → 深掘りで 開く → 深掘りを 外して 次の 人 → 半分の カードを あとで 開く …）→ 結果 →
 * お礼 → おじぎ → 議事録（1回 不合格 → 合格）→ 修了証 → ステージ選択で ✓。
 * 声は にせの 相手（window.__fakeLive）。山本社長の 答えは 端末が 決めた 文で、声は その 文を 言う。
 */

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

/** ふりがな（rt）を のぞいた 見える 字（空白なし）。 */
const plain = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    c.querySelectorAll("rt, rp").forEach((x) => x.remove());
    return (c.textContent ?? "").replace(/\s/g, "");
  });

/** 質問の 時間で 言う こと（2人で 交代。深掘りは 同じ 人が 続ける）。 */
const QUESTIONS: {
  say: string;
  card?: string;
  step: string;
  result?: string;
  turn: string;
  reply?: string;
  shot?: string;
}[] = [
  {
    say: "給料はいくらですか",
    card: "pay",
    step: "first",
    turn: "ソク",
    reply: "経験で変わります。",
    shot: "1-first",
  },
  {
    say: "具体的にいくらですか",
    step: "opened",
    turn: "ソク",
    reply: "30万円から",
    shot: "2-opened",
  },
  { say: "ページの予算はいくらですか", card: "budget", step: "first", turn: PARTNER.name },
  {
    say: "わかりました",
    step: "followMiss",
    turn: PARTNER.name,
    reply: "もう一度",
    shot: "3-miss",
  },
  { say: "ありがとうございます", step: "handoff", turn: PARTNER.name, shot: "4-handoff" },
  {
    say: "予算は具体的にいくらですか",
    card: "budget",
    step: "opened",
    turn: "ソク",
    reply: "50万円",
    shot: "5-half-opened",
  },
  { say: "ページはいつまでに作りますか", card: "deadline", step: "first", turn: PARTNER.name },
  { say: "なぜ6月の終わりですか", step: "opened", turn: PARTNER.name, reply: "7月から募集" },
  { say: "写真はありますか", step: "", result: "undecided", turn: "ソク" },
  { say: "茶道の先生はどんな仕事をしますか", card: "job1", step: "first", turn: PARTNER.name },
  { say: "たとえば何をしますか", step: "opened", turn: PARTNER.name },
  { say: "応募の条件は何ですか", card: "cond", step: "first", turn: "ソク" },
  { say: "どうしてですか", step: "opened", turn: "ソク" },
  { say: "いつから働きますか", card: "start", step: "first", turn: PARTNER.name },
  { say: "はい", step: "followMiss", turn: PARTNER.name },
  { say: "わかりました", step: "handoff", turn: PARTNER.name, shot: "6-last" },
];

async function runMeeting(page: Page) {
  // 上級の コツ（文の 型・お手本は 出ない）
  await expect(page.getByTestId("meeting-tips")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/s3adv-meeting-tips.png` });
  await page.getByTestId("meeting-lesson-go").click();
  // この 返事は いいですか（3問。1問目は わざと まちがえる: 山田さんの「早く 作ります。」に 👍）
  for (let i = 0; i < 3; i += 1) {
    await expect(page.getByTestId("meeting-quiz")).toBeVisible();
    await expect(page.getByTestId("meeting-quiz-before")).toBeVisible();
    const text = await plain(page, "meeting-quiz-text");
    const good = /具体的|なぜ/.test(text);
    await page.getByTestId(`meeting-quiz-${i === 0 || good ? "good" : "bad"}`).click();
    await expect(page.getByTestId("meeting-quiz-verdict")).toHaveAttribute(
      "data-ok",
      String(i !== 0),
    );
    if (i === 0) {
      await expect(page.getByTestId("meeting-quiz-verdict")).toContainText("不正解");
      await page.screenshot({ path: `${SHOTS}/s3adv-meeting-quiz-wrong.png` });
    }
    await page.getByTestId("meeting-quiz-next").click();
  }

  // 質問
  await fakeLive(
    page,
    QUESTIONS.map((q) => q.say),
  );
  const panel = page.getByTestId("meeting-panel");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(PARTNER.name);
  // 上級は ヒント・文の 型・お手本を 出さない
  await expect(page.getByTestId("meeting-hint")).toHaveCount(0);
  await expect(page.getByTestId("meeting-meter")).toContainText("8");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/s3adv-meeting-start.png` });
  await page.getByTestId("meeting-start").click();
  const mic = page.getByTestId("meeting-mic");
  await expect(mic).toHaveAttribute("data-mic", "listen", { timeout: 10000 });

  for (const q of QUESTIONS) {
    await expect(page.getByTestId("meeting-turn")).toContainText(q.turn);
    if (q.card) await page.getByTestId(`meeting-card-${q.card}`).click();
    const before = await page.getByTestId("meeting-feedback").count();
    await expect(mic).toHaveAttribute("data-mic", "listen", { timeout: 10000 });
    await mic.click();
    await page.waitForTimeout(250);
    await mic.click();
    await expect
      .poll(() => page.getByTestId("meeting-feedback").count(), { timeout: 15000 })
      .toBeGreaterThan(before);
    const last = page.getByTestId("meeting-last");
    await expect(last).toHaveAttribute("data-step", q.step);
    if (q.result) await expect(last).toHaveAttribute("data-result", q.result);
    // 山本社長が 決まった 文を 言い おわると マイクが もどる
    if (QUESTIONS.at(-1) !== q)
      await expect(mic).toHaveAttribute("data-mic", "listen", { timeout: 10000 });
    if (q.reply) {
      const log = await plain(page, "meeting-log");
      expect(log).toContain(q.reply);
    }
    if (q.step === "first") {
      // 半分の 印と、次に する ことの 1文
      await expect(page.getByTestId(`meeting-card-${q.card}`)).not.toHaveAttribute("data-half", "");
      await expect(page.getByTestId("meeting-advice")).toHaveAttribute("data-step", "first");
      await expect(page.getByTestId("meeting-follow")).toBeVisible();
    }
    if (q.shot) {
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${SHOTS}/s3adv-meeting-q${q.shot}.png` });
    }
  }
  // 深掘りは 回数を 使わない（8回で 5まい 開いて、1まいは 半分）
  await expect(page.getByTestId("meeting-card-start")).toHaveAttribute("data-half", "confirm");
  await expect(page.getByTestId("meeting-meter")).toContainText("0");

  await page.getByTestId("meeting-show-result").click();
  await expect(page.getByTestId("meeting-result")).toBeVisible();
  await expect(page.getByTestId("meeting-stars")).toHaveAttribute("data-stars", "1");
  await expect(page.getByTestId("meeting-half")).toHaveAttribute("data-half", "start");
  await expect(page.getByTestId("meeting-missed")).toHaveCount(0);
  await expect(page.getByTestId("meeting-next-meeting")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/s3adv-meeting-result.png` });
  await page.getByTestId("meeting-next").click();
}

async function runMinutes(page: Page) {
  await expect(page.getByTestId("minutes")).toBeVisible();
  // 横に メモ（開いた カード・半分の カード・相談中の こと）
  await expect(page.getByTestId("minutes-note-opened")).toHaveCount(5);
  await expect(page.getByTestId("minutes-note-half")).toHaveCount(1);
  await expect(page.getByTestId("minutes-note-undecided")).toHaveCount(1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/s3adv-minutes-1-write.png` });
  // 1回目: 決まった ことが 1つだけ・次に する ことが ぼんやり → 不合格
  await page.getByTestId("minutes-input-decided").fill("予算は 50万円です。");
  await page.getByTestId("minutes-input-open").fill("写真は まだ 相談中です。");
  await page.getByTestId("minutes-input-next").fill("がんばります。");
  await page.getByTestId("minutes-send").click();
  const verdict = page.getByTestId("minutes-verdict");
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expect(verdict).toContainText("不合格");
  await expect(verdict).toHaveAttribute("data-source", "rule");
  await expect(page.getByTestId("minutes-item-decided")).toHaveAttribute("data-status", "partial");
  await expect(page.getByTestId("minutes-item-open")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("minutes-item-next")).toHaveAttribute("data-status", "partial");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/s3adv-minutes-2-fail.png` });
  // 2回目: 書き足して 合格
  await page
    .getByTestId("minutes-input-decided")
    .fill("予算は 50万円です。ページは 6月の 終わりまでに 作ります。");
  await page.getByTestId("minutes-input-next").fill("来週、山本社長の メールを 待ちます。");
  await page.getByTestId("minutes-send").click();
  await expect(verdict).toHaveAttribute("data-ok", "true");
  await expect(verdict).toContainText("合格");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/s3adv-minutes-3-pass.png` });
  await page.getByTestId("minutes-next").click();
}

test("ミーティングの 上級: 入口から 修了証まで（チームは 2人）", async ({ page }) => {
  test.setTimeout(18 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setupStage3(page);

  // 入口: ステージ3の カードの 下の「上級に 挑戦する」（初級を 終えて いなくても 押せる）
  await page.goto("/stages?unlock=1");
  await page.getByTestId("area-tab-week1end").click();
  await page.getByTestId("stage-tab-3").click();
  const start = page.getByTestId("stage3-adv-start");
  await expect(start).toBeEnabled();
  await start.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/s3adv-select.png` });
  await start.click();
  await page.waitForURL("**/stage/stage3-adv");

  await page.goto("/stage/stage3-adv?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const sections: string[] = [];
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 17 * 60 * 1000;
  let done = false;
  while (!done && Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      await page.getByTestId("word-preview-go").click();
      await page.waitForTimeout(200);
      continue;
    }
    if (p.wordCheck) {
      await quest(page, "closeWords");
      await page.waitForTimeout(200);
      continue;
    }
    if (p.sectionId && sections.at(-1) !== p.sectionId) {
      sections.push(p.sectionId);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/s3adv-stage-${p.sectionId}.png` });
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(400);
      switch (p.panel.id) {
        case "team":
          await page.getByTestId("team-multi").click();
          await page.getByTestId(`team-pick-${PARTNER.id}`).click();
          await page.getByTestId("team-done").click();
          break;
        case "meeting":
          await runMeeting(page);
          break;
        case "talk": {
          await fakeLive(page, [
            "本日はありがとうございました。会社で整理して、また、ご連絡します。",
          ]);
          await page.getByTestId("talk-start").click();
          for (let i = 0; i < 40; i += 1) {
            await page.waitForTimeout(500);
            if (await page.getByTestId("talk-next").isVisible()) break;
            const m = page.getByTestId("talk-mic");
            if (await micReady(m)) {
              await m.click();
              await page.waitForTimeout(300);
              await m.click();
              await page.waitForTimeout(900);
            }
          }
          await page.getByTestId("talk-next").click();
          break;
        }
        case "minutes":
          await runMinutes(page);
          break;
        case "certificate": {
          const memo = p.memos.find((x) => x.id === "aoba-minutes");
          expect(memo?.text).toContain("50万");
          expect(memo?.text).toContain("写真");
          await expect(page.getByTestId("certificate")).toContainText("meeting minutes");
          await page.waitForTimeout(800);
          await page.screenshot({ path: `${SHOTS}/s3adv-zz-certificate.png` });
          await page.getByTestId("cert-close").click();
          await page.waitForURL("**/stages");
          done = true;
          break;
        }
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (!seen.has(`tip-${p.tip}`)) {
        seen.add(`tip-${p.tip}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/s3adv-tip-${p.tip}.png` });
      }
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.verdict || p.line) {
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (w === "emote:bow") {
        await page.getByTestId("emote-bow").click();
        await page.waitForTimeout(1600);
        continue;
      }
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${SHOTS}/s3adv-wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  expect(done).toBe(true);
  expect(sections).toEqual(["s01-junbi", "s02-question", "s03-gijiroku"]);
  expect(panels).toEqual([
    "team:",
    "meeting:aoba-kickoff-adv",
    "talk:yamamoto-close",
    "minutes:aoba-kickoff-adv",
    "certificate:",
  ]);

  // ステージを 選ぶ 画面の「上級に 挑戦する」に ✓
  await page.getByTestId("area-tab-week1end").click();
  await page.getByTestId("stage-tab-3").click();
  await expect(page.getByTestId("stage3-adv-start")).toContainText("✓");
  expect(errors).toEqual([]);
});

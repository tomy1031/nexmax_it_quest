import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { passHanasu } from "./neon-common";
import { komaruResearch } from "./komaru-common";
import { mkdirSync } from "node:fs";

/**
 * SES「スキルシートと 面接」（docs/design/12_スキルシートと面接.md）を 最初から 最後まで 通す。
 * チケットに 返事を 書く（1回目は 足りない）→「どうして」と 聞く → 仕事の 地図の 話を 聞いて 打つ → 会議室A で りささんに あいさつ（声）→ SES の 図を 読む →
 * 奥田さんの スキルシートの 見本を 読む → 自分の スキルシートを 書く（得意な こと・自己PR は 1回目に わざと 足りない 文）→
 * 面接の 練習（声。横に 自分の スキルシート）→ 遅刻を しない（モニターの 時計・声で 時間の 確認）→
 * 梅田の 本社（広場の 時計・看板の 階）→ 30階の 面接（いすの 前で 待つ・声・時間・質問）→
 * 章の おわりの 報告 → 修了証。選ぶ 問題は、1回目に わざと まちがえる。
 * 声の 会話は、テストでは __fakeLive で にせの 相手を 置く。キーが 無い 人の 道（書いて 伝える）は 2本目。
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
  todos: { id: string; done: boolean }[];
  memos: { id: string }[];
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

const NO_SHEET = [
  "mensetsu-jikan",
  "mensetsu-renshu-kaisha",
  "mensetsu-renshu-mou",
  "mensetsu-kaisha",
  "mensetsu-komatta",
];

/** 声の 会話の 答え（__fakeLive が 聞きとった ことに する 文。順番に 使う）。 */
const ANSWERS: Record<string, string[]> = {
  // 1回目は「どうして」が 無い
  "ses-doushite": ["分かりました。", "どうしてほかの会社へ行きますか。"],
  "ses-dore": ["受託開発です。", "SESです。"],
  "ses-risa-greet": ["はじめまして。ソクです。よろしくお願いします。"],
  "mensetsu-renshu": [
    // 1回目は 名前を 言わない →「名前も 言いましょう」
    "こんにちは。学生です。よろしくお願いします。",
    "ソクと申します。カンボジアから来ました。よろしくお願いします。",
  ],
  "mensetsu-renshu-keiken": ["ホームページを作りました。"],
  "mensetsu-renshu-komatta": ["先輩に言います。"],
  "mensetsu-renshu-shitsumon": ["仕事は何時からですか。"],
  // 練習で 困る → サイトを 見て、もう 1回（1回目は 会社の 名前だけ → 足りない）
  "mensetsu-renshu-kaisha": ["いいえ、知りません。"],
  "mensetsu-renshu-mou": ["ネオンモールです。", "大きいモールの会社です。"],
  "mensetsu-kaisha": ["はい。アプリでポイントがたまります。"],
  "jikan-kakunin": ["9時45分に会います。", "すぐ、りささんに電話します。"],
  "mensetsu-honban": ["ソクと申します。よろしくお願いします。"],
  "mensetsu-komatta": ["まず調べます。それから奥田さんに聞きます。"],
  "mensetsu-jikan": ["はい、行けます。", "すぐ、電話で連絡します。"],
  "mensetsu-shitsumon": ["チームは何人ですか。"],
};

/** 正解の 選択肢（1回目は ほかの 選択肢を 選んで「不正解」を 見る）。 */
const RIGHT: Record<string, string> = {
  "奥田さんは、Javaが できますか。": "勉強して います",
  "明日、何時に ビルの 前へ 行きますか。": "9時45分",
  "看板を 見て ください。面接は 何階ですか。": "30階",
  "いすの 前に 来ました。どう しますか。": "立って 待つ",
  "ネオンモールで、何を 作りますか。": "アプリの 新しい 機能",
};

test("SES スキルシートと 面接の ステージを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(35 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // にせの DB（答えの 記録が ここに 入る）
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    localStorage.removeItem("nexmax-it-quest:skillsheet");
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    // ステージ2を 終えた 人（経験の カード「テストを して、バグを 報告しました。」が 出る）
    g.state.stages = { stage2: { cleared: true, clearedAt: "2026-04-02T09:00:00.000Z" } };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });

  await page.goto("/stage/skillsheet?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [], reply: "はい" };
  });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  const said: Record<string, string[]> = {
    tsukutta: ["学校の アプリを 作りました。"],
    muzukashi: ["エラーを 直すのが 難しかったです。"],
  };
  // 遅い 機械（CI）で 17分を こえた（2026-12-13。オフィスの 日本の 3D 素材で のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 34 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/skillsheet-preview-${p.sectionId}.png` });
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
      await page.waitForTimeout(500);

      if (p.panel.id === "listening-lines") {
        // かべの 仕事の 地図の 前で、ヘンディさんの 話を 聞いて 打つ
        await passListening(page, p.panel.mode!);
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/skillsheet-zz-certificate.png` });
        expect(panels).toEqual([
          "tickets:ses-hanashi",
          "talk:ses-doushite",
          "listening-lines:ses-shigoto",
          "talk:ses-dore",
          "talk:ses-risa-greet",
          "skillsheet:example",
          "skillsheet:write",
          "talk:mensetsu-renshu",
          "talk:mensetsu-renshu-keiken",
          "talk:mensetsu-renshu-komatta",
          "talk:mensetsu-renshu-shitsumon",
          "talk:mensetsu-renshu-kaisha",
          "research:neon",
          "talk:mensetsu-renshu-mou",
          "talk:jikan-kakunin",
          "talk:mensetsu-honban",
          // 自分の スキルシートから 聞かれる
          "hanasu:tsukutta",
          "hanasu:muzukashi",
          "talk:mensetsu-komatta",
          "talk:mensetsu-kaisha",
          "talk:mensetsu-jikan",
          "talk:mensetsu-shitsumon",
          "wrap-report:skillsheet-day",
          "certificate:",
        ]);
        expect(tips).toEqual(["skillsheet-honest", "jikan-mamoru"]);
        expect(choices).toBe(5);
        expect(p.todos.map((x) => [x.id, x.done])).toEqual([
          ["skillsheet", true],
          ["suit", true],
        ]);
        expect
          .soft(p.memos.map((m) => m.id))
          .toEqual(["kiku-ses-shigoto", "skillsheet", "mensetsu"]);
        // 書いた スキルシートは 端末に 残る（DB には 送らない）
        const saved = await page.evaluate(() =>
          JSON.parse(localStorage.getItem("nexmax-it-quest:skillsheet") ?? "{}"),
        );
        expect(saved.state.sheet.done).toBe(true);
        expect(saved.version).toBe(2);
        expect(saved.state.sheet.skills).toEqual({
          gengo: { java: 3, python: 1 },
          tool: { git: 1 },
          kotoba: { ja: 1, en: 3 },
        });
        expect(saved.state.sheet.custom).toEqual([{ name: "React", level: 3 }]);
        expect(saved.state.sheet.keiken).toEqual(["test-bug"]);
        // 先生の 画面へ 送る 答えの 記録: 書いた スキルシートが 入る（場面が かわった ときに 送りおえて いる）
        const sent = (await page.evaluate(() =>
          (window.__fakeProgress?.answers ?? []).filter((r) => r.item_id.includes("sheet:")),
        )) as { item_id: string; answer: string; result: string }[];
        const of = (id: string) => sent.filter((r) => r.item_id === id);
        expect(of("free:sheet:skill")).toHaveLength(1);
        expect(of("free:sheet:skill")[0]!.answer).toContain("React ★★★");
        expect(of("free:sheet:keiken")[0]!.answer).toContain("バグを 報告する");
        expect(of("sheet:tokui").map((r) => r.result)).toEqual(["ng", "ok"]);
        expect(of("sheet:pr").at(-1)).toMatchObject({ result: "ok" });
        expect(of("sheet:pr").at(-1)!.answer).toContain("日本語を がんばります。");
        expect(errors).toEqual([]);
        return;
      }

      // チケット: 新しい 仕事の 話。1回目は「分かりました」だけ → 足りない → 書き足す
      if (p.panel.id === "tickets") {
        await expect(page.getByTestId("tickets")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/skillsheet-tickets-1-list.png` });
        await page.getByTestId("ticket-row-51").click();
        await expect(page.getByTestId("ticket-detail")).toContainText("りささん");
        await page.getByTestId("ticket-input").fill("分かりました。");
        await page.getByTestId("ticket-send").click();
        await expect(page.getByTestId("ticket-miss")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/skillsheet-tickets-2-miss.png` });
        await page.getByTestId("ticket-input").fill("分かりました。すぐ行きます。");
        await page.getByTestId("ticket-send").click();
        await expect(page.getByTestId("tickets")).toHaveAttribute("data-phase", "done");
        await page.screenshot({ path: `${SHOTS}/skillsheet-tickets-3-ok.png` });
        await page.getByTestId("ticket-done").click();
        await page.waitForTimeout(300);
        continue;
      }

      // 奥田さんの スキルシート（見本）。「つぎへ」で 欄が 1つずつ 光る
      if (key === "skillsheet:example") {
        await expect(page.getByTestId("skillsheet")).toHaveAttribute("data-mode", "example");
        await page.screenshot({ path: `${SHOTS}/skillsheet-example-0.png` });
        const fields = ["skill", "keiken", "tokui", "pr"];
        for (let i = 0; i < 4; i += 1) {
          await page.getByTestId("sheet-example-next").click();
          await expect(page.getByTestId("sheet-example")).toHaveAttribute("data-step", String(i));
          // 今の 欄だけが 光る（ほかは うすい）
          await expect(page.locator('[data-light="on"]')).toHaveAttribute("data-field", fields[i]!);
          // soft: 落ちても 先へ 進み、あとの 画面の 写真が 残る ように する（失敗は 失敗として 出る）
          await expect.soft(page.locator('[data-light="on"]')).toBeInViewport();
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/skillsheet-example-${i + 1}.png` });
          // スキルは 種類ごとに 1行（言語・ツール・ことば）
          if (i === 0)
            await expect(page.locator('[data-field="skill"] [data-skill-row]')).toHaveCount(3);
          if (i === 3) break;
        }
        // 4つ目の 説明（自己PR）。ふりがなが 入るので、かなの 所で 見る
        await expect(page.getByTestId("sheet-explain")).toContainText("いい");
        await page.getByTestId("sheet-example-done").click();
        await page.waitForTimeout(300);
        continue;
      }

      // 自分の スキルシートを 書く（1画面に 1つの 欄）
      if (key === "skillsheet:write") {
        await expect(page.getByTestId("skillsheet")).toHaveAttribute("data-mode", "write");
        // スキル: 何も 選ばないと「つぎへ」が 出ない。Java を 2回 押すと ★★★、Python を 1回で ★
        await expect(page.getByTestId("sheet-next")).toHaveCount(0);
        const java = page.getByTestId("sheet-skill-gengo-java");
        await java.click();
        await java.click();
        await expect(java).toHaveAttribute("data-level", "3");
        const python = page.getByTestId("sheet-skill-gengo-python");
        await python.click();
        await expect(python).toHaveAttribute("data-level", "1");
        await expect(page.getByTestId("sheet-tab-gengo")).toHaveAttribute("data-count", "2");
        await expect(page.getByTestId("sheet-next")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-1-gengo.png` });
        // ツール: タブを 切りかえると、その 種類の 札だけが 出る
        await page.getByTestId("sheet-tab-tool").click();
        await expect(java).toHaveCount(0);
        await page.getByTestId("sheet-skill-tool-git").click();
        await expect(page.getByTestId("sheet-tab-tool")).toHaveAttribute("data-count", "1");
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-1-tool.png` });
        // ことば: 日本語を ★、英語を ★★★
        await page.getByTestId("sheet-tab-kotoba").click();
        await page.getByTestId("sheet-skill-kotoba-ja").click();
        await page.getByTestId("sheet-skill-kotoba-en").click();
        await page.getByTestId("sheet-skill-kotoba-en").click();
        await expect(page.getByTestId("sheet-tab-kotoba")).toHaveAttribute("data-count", "2");
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-1-kotoba.png` });
        // 仕事: 札を 見るだけ（選ばない 種類は 紙に 出ない）
        await page.getByTestId("sheet-tab-shigoto").click();
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-1-shigoto.png` });
        // 自分で 足す: 名前が 空の ときは 足せない。足すと ★、もう 1回 押すと ★★★
        await page.getByTestId("sheet-tab-custom").click();
        await expect(page.getByTestId("sheet-custom-add")).toBeDisabled();
        await page.getByTestId("sheet-custom-input").fill("React");
        await page.getByTestId("sheet-custom-add").click();
        const added = page.getByTestId("sheet-custom-0");
        await expect(added).toContainText("React");
        await expect(added).toHaveAttribute("data-level", "1");
        await added.click();
        await expect(added).toHaveAttribute("data-level", "3");
        await expect(page.getByTestId("sheet-tab-custom")).toHaveAttribute("data-count", "1");
        // 紙は 選んだ 種類だけ（言語・ツール・ことば・自分で 足した 札）
        const rows = page.locator('[data-testid="sheet-paper"] [data-skill-row]');
        await expect(rows).toHaveCount(4);
        await expect(rows.nth(3)).toContainText("React");
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-1-custom.png` });
        await page.getByTestId("sheet-next").click();

        // 経験: ステージ2を 終えた 人の カードが 出る
        await expect(page.getByTestId("sheet-card-test-bug")).toBeVisible();
        await expect(page.getByTestId("sheet-card-school-app")).toBeVisible();
        await expect(page.getByTestId("sheet-card-code-fix")).toHaveCount(0);
        await page.getByTestId("sheet-card-test-bug").click();
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-2-keiken.png` });
        await page.getByTestId("sheet-next").click();

        // 得意な こと: 1回目は 型の ことばが 無い 文 → 不正解
        await page.getByTestId("sheet-tokui").fill("テストです。");
        await page.getByTestId("sheet-check").click();
        await expect(page.getByTestId("sheet-verdict")).toHaveAttribute("data-ok", "0");
        await expect(page.getByTestId("sheet-verdict")).toContainText("不正解");
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-3-tokui-miss.png` });
        await page.getByTestId("sheet-tokui").fill("テストが 得意です。");
        await page.getByTestId("sheet-check").click();
        await expect(page.getByTestId("sheet-verdict")).toHaveAttribute("data-ok", "1");
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-3-tokui-ok.png` });
        await page.getByTestId("sheet-next").click();

        // 自己PR: 3文で。1回目は 1つ 足りない → まだ 足りません
        await page.getByTestId("sheet-pr-three").click();
        await page.getByTestId("sheet-pr-0").fill("私は テストが 得意です。");
        await page.getByTestId("sheet-pr-1").fill("分からない ことは 先輩に 聞きます。");
        await page.getByTestId("sheet-check").click();
        await expect(page.getByTestId("sheet-verdict")).toHaveAttribute("data-ok", "0");
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-4-pr-miss.png` });
        await page.getByTestId("sheet-pr-2").fill("日本語を がんばります。");
        await page.getByTestId("sheet-check").click();
        await expect(page.getByTestId("sheet-verdict")).toHaveAttribute("data-ok", "1");
        await page.getByTestId("sheet-next").click();

        // できた 紙 → りささんに 出す
        await expect(page.getByTestId("sheet-final")).toContainText("がんばります");
        // 大きい 紙の 顔（3D）が 描かれるまで 待ってから 写す
        await page.waitForTimeout(5000);
        await page.screenshot({ path: `${SHOTS}/skillsheet-write-5-final.png` });
        await page.getByTestId("sheet-submit").click();
        await page.waitForTimeout(300);
        continue;
      }

      if (p.panel.id === "wrap-report") {
        await expect(page.getByTestId("wrap-report")).toBeVisible();
        await page.getByTestId("wrap-choose-one").click();
        await page.getByTestId("wrap-one-input").fill("面接で 自己紹介と 経験を 話しました。");
        await page.getByTestId("wrap-send").click();
        await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
        await expect(page.getByTestId("wrap-reply")).toContainText("がんばって");
        await page.screenshot({ path: `${SHOTS}/skillsheet-wrap-report.png` });
        await page.getByTestId("wrap-next").click();
        await page.waitForTimeout(300);
        continue;
      }

      if (key === "research:neon") {
        await komaruResearch(page, (n) =>
          page.screenshot({ path: `${SHOTS}/skillsheet-${n}.png` }),
        );
        await page.waitForTimeout(300);
        continue;
      }

      if (p.panel.id === "hanasu") {
        await passHanasu(page, p.panel.mode ?? "", said, async (n, wait = 500) => {
          await page.waitForTimeout(wait);
          await page.screenshot({ path: `${SHOTS}/skillsheet-${n}.png` });
        });
        continue;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      const mode = p.panel.mode ?? "";
      await page.evaluate((a) => {
        (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい" };
      }, ANSWERS[mode] ?? []);
      // 面接の 練習と 面接は、会話の 横に 自分の スキルシートが 出る（時間の 確認と、会社の ことの 質問には 出さない）
      if (mode.startsWith("mensetsu") && !NO_SHEET.includes(mode)) {
        const sheet = page.getByTestId("talk-sheet");
        await expect(sheet).toContainText("がんばります");
        // 1280×720 で 枠が 画面の 中に 収まる（スキルが 多くて 入りきらない ときは、枠の 中で スクロールする）
        const fit = await sheet.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return {
            inside: r.top >= 0 && r.bottom <= window.innerHeight,
            noSideScroll: el.scrollWidth <= el.clientWidth + 1,
          };
        });
        expect.soft(fit).toEqual({ inside: true, noSideScroll: true });
      } else await expect(page.getByTestId("talk-sheet")).toHaveCount(0);
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 40; i += 1) {
        await page.waitForTimeout(500);
        if (await page.getByTestId("talk-next").isVisible()) break;
        const mic = page.getByTestId("talk-mic");
        const ready =
          (await mic.isVisible()) && (await mic.isEnabled({ timeout: 1000 }).catch(() => false));
        if (ready) {
          // 「今まで どんな 仕事を…」の ヒントは、自分の スキルシートの 経験の 1つ目の 文
          if (mode === "mensetsu-renshu-keiken" && !seen.has("hint-keiken")) {
            const hint = page.getByTestId("talk-hint");
            if (await hint.isVisible()) {
              await hint.click();
              if (await page.getByText("バグを").first().isVisible()) {
                seen.add("hint-keiken");
                await page.screenshot({ path: `${SHOTS}/skillsheet-talk-hint-keiken.png` });
              }
              await hint.click();
            }
          }
          await mic.click();
          await page.waitForTimeout(300);
          await mic.click();
          await page.waitForTimeout(900);
        }
      }
      await page.screenshot({ path: `${SHOTS}/skillsheet-talk-${mode}-done.png` });
      // 木村さんが、学生の 質問（チームは 何人ですか）に 答える
      if (mode === "mensetsu-shitsumon")
        await expect(page.getByTestId("talk-partner")).toContainText("5");
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/skillsheet-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const prompt = p.choice.prompt;
      const right = p.choice.options.indexOf(RIGHT[prompt] ?? "");
      expect(right).toBeGreaterThanOrEqual(0);
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(prompt)) {
        wrongChoice.add(prompt);
        choices += 1;
        // カメラが 止まって から 撮る（CI は 1秒に 数コマなので 長めに 待つ）
        await page.waitForTimeout(5000);
        await page.screenshot({ path: `${SHOTS}/skillsheet-choice-${choices}.png` });
        // 1回目は わざと まちがえる
        await page.getByTestId(`choice-${right === 0 ? 1 : 0}`).click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await page.screenshot({ path: `${SHOTS}/skillsheet-choice-${choices}-wrong.png` });
      } else {
        await page.getByTestId(`choice-${right}`).click();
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
        await page.screenshot({ path: `${SHOTS}/skillsheet-stage-${p.sectionId}.png` });
      }
      // 見せる 物（V1〜V12）を 写真に 残す
      for (const [mark, name] of [
        ["3つ 全部 します", "chizu"],
        ["札を はりました", "chizu-fuda"],
        ["先輩と 行きます", "v1-two"],
        ["あの 大きい モール", "v2-neon"],
        ["紹介の 紙です", "v4-paper"],
        ["読みやすい", "v4-stamp"],
        ["役を します", "v5-plate"],
        ["面接は 10時から", "v13-time1"],
        ["1分でも 遅れたら", "v13-late"],
        ["電車が 遅れる 日", "v13-call"],
        ["9時40分です", "v14-clock"],
        ["4つの ことを", "v6-cards"],
        ["とても 高い ビル", "v7-tower"],
        ["小さく 見えます", "v9-window"],
        ["スキルシートを 読みました", "v10-sheets"],
        ["アプリです", "v11-app"],
        ["おめでとう", "v12-cheer"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/skillsheet-fx-${name}.png` });
        }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        // カメラが 回りおわって から 撮る
        await page.waitForTimeout(5000);
        await page.screenshot({ path: `${SHOTS}/skillsheet-wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

/** キーが 無い 人が 書く 文（miss = 足りない 文・ok = 伝わる 文）。 */
const WRITE: Record<string, { miss: string; cue: string; ok: string }> = {
  "mensetsu-renshu": {
    miss: "学生です。よろしく お願いします。",
    cue: "も 入",
    ok: "ソクと 申します。よろしく お願いします。",
  },
  "mensetsu-renshu-keiken": {
    miss: "お願いします。",
    cue: "きましょう",
    ok: "大学で 勉強しました。",
  },
  "mensetsu-renshu-komatta": { miss: "がんばります。", cue: "だれに", ok: "先輩に 言います。" },
  "mensetsu-renshu-shitsumon": { miss: "ですか。", cue: "ついて", ok: "チームは 何人ですか。" },
  // はじめは 判定しない（何を 書いても 進む）
  "mensetsu-renshu-kaisha": { miss: "", cue: "", ok: "いいえ、知りません。" },
  "mensetsu-renshu-mou": { miss: "知りません。", cue: "サイト", ok: "店が たくさん あります。" },
  "jikan-kakunin": { miss: "がんばります。", cue: "どうやって", ok: "りささんに 電話します。" },
  "mensetsu-honban": {
    miss: "学生です。よろしく お願いします。",
    cue: "も 入",
    ok: "ソクと 申します。よろしく お願いします。",
  },
  "mensetsu-kaisha": { miss: "はい、知って います。", cue: "サイト", ok: "モールの 会社です。" },
  "mensetsu-jikan": { miss: "連絡しません。", cue: "どうやって", ok: "すぐ、電話で 連絡します。" },
  "mensetsu-shitsumon": { miss: "ですか。", cue: "ついて", ok: "どんな 仕事を しますか。" },
};

test("SES スキルシートと 面接: キーが 無い 人も、練習から 本番まで 全部の 会話を 書いて 進める", async ({
  page,
}) => {
  test.setTimeout(12 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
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
    // 自分の スキルシート（面接の 経験の 見本は、ここの 経験の 1つ目の 文に なる）
    localStorage.setItem(
      "nexmax-it-quest:skillsheet",
      JSON.stringify({
        state: {
          sheet: {
            skills: { gengo: { javascript: 3 } },
            custom: [],
            keiken: ["school-app"],
            tokui: "",
            prMode: "one",
            pr: [],
            done: true,
          },
        },
        version: 2,
      }),
    );
  });
  await page.goto("/stage/skillsheet?fast=1&from=s04-renshu");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  const talks: string[] = [];
  const said: Record<string, string[]> = {
    tsukutta: ["ホームページを 作りました。"],
    muzukashi: ["日本語が 難しかったです。"],
  };
  const deadline = Date.now() + 11 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) await passWordPreview(page);
    else if (p.wordCheck) await quest(page, "closeWords");
    else if (p.panel?.id === "wrap-report") break;
    else if (p.panel) {
      if (p.panel.id === "research") {
        expect(talks.at(-1)).toBe("mensetsu-renshu-kaisha");
        await komaruResearch(page, () => Promise.resolve());
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id === "hanasu") {
        await passHanasu(page, p.panel.mode ?? "", said, () => Promise.resolve());
        continue;
      }
      expect(p.panel.id).toBe("talk");
      const mode = p.panel.mode ?? "";
      // 書く 形が 無い 会話（困った ときは）は、キーが 無い 人には 出ないで 進む
      if (!WRITE[mode]) {
        await page.waitForTimeout(100);
        continue;
      }
      const w = WRITE[mode]!;
      talks.push(mode);
      await expect(page.getByTestId("talk-write")).toBeVisible();
      if (w.miss) {
        await page.getByTestId("talk-write-input").fill(w.miss);
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-retry")).toContainText(w.cue);
      }
      // 経験の 見本は、自分の スキルシートの 文（声の 会話と 同じ）
      if (mode === "mensetsu-renshu-keiken") {
        await page.getByTestId("talk-write-hint").click();
        await expect(page.getByTestId("talk-write").getByText("アプリ").first()).toBeVisible();
      }
      await page.getByTestId("talk-write-input").fill(w.ok);
      await page.getByTestId("talk-write-check").click();
      await expect(page.getByTestId("talk-write-ok")).toBeVisible();
      if (mode === "mensetsu-shitsumon")
        await expect(page.getByTestId("talk-write-reply")).toContainText("アプリ");
      await page.screenshot({ path: `${SHOTS}/skillsheet-write-talk-${mode}.png` });
      await page.getByTestId("talk-write-next").click();
      await page.waitForTimeout(300);
    } else if (p.tip) await page.getByTestId("tip-close").click();
    else if (p.choice) {
      const right = p.choice.options.indexOf(RIGHT[p.choice.prompt] ?? "");
      await page.getByTestId(`choice-${right}`).click();
    } else if (p.verdict || p.line) await quest(page, "advance");
    else if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    await page.waitForTimeout(150);
  }
  expect(talks).toEqual(Object.keys(WRITE));
  expect(errors).toEqual([]);
});

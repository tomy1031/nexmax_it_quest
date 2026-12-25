import { expect, test, type Page } from "@playwright/test";
import { micReady, passListening, passManga, passWordPreview, tapMic } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「本番で エラー（障害対応）」（docs/design/09_チケットと朝礼.md §8）を 最初から 最後まで 通す。
 * NMChat で 連絡を 受ける → ヘンディさんに 報告 → 本番で 再現（スマホの 幅だけ 押せない）→
 * 昨日 変えた 物を 消して 原因を 見つける → イシューを 書く（重要度と 理由）→ PR を 読む →
 * 本番で 直った ことを 確かめる → テストの 表に 1行 足す → おわびの メール（これからの ことも）→
 * お店からの ビデオ →「作る 理由」を 書く（打ち合わせで 聞いて いない 学生）→ 山本社長の 次の 仕事 → 修了証。
 * 選ぶ 問題・書く 問題は、どれも 1回目に わざと まちがえる。
 */

const SHOTS = "e2e-screens";
/** テストの 表に 足す 1行（おわびの メールの「これからの こと」の 下書きに なる）。 */
const TEAM_RULE = "何かを 足したら、スマホでも 見る。";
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

async function repro(page: Page) {
  const panel = page.getByTestId("incident");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/shogai-repro-1-pc.png` });
  // PC の 幅: 押せる（予約の 画面が 開く）
  await page.getByTestId("prod-reserve").click();
  await expect(page.getByTestId("prod-form")).toBeVisible();
  await expect(page.getByTestId("incident-step-0")).toHaveAttribute("data-result", "ok");
  await page.getByTestId("prod-form-close").click();
  // 答えは まだ 出ない（両方 ためす 前）
  await expect(page.getByTestId("incident-option-0")).toHaveCount(0);
  // スマホの 幅: クーポンの 帯が 上に あって、押しても 何も 起きない
  await page.getByTestId("incident-device-sp").click();
  await expect(page.getByTestId("incident-viewport")).toHaveAttribute("data-device", "sp");
  await page.getByTestId("prod-reserve").click({ force: true });
  await expect(page.getByTestId("prod-form")).toHaveCount(0);
  await expect(page.getByTestId("incident-step-1")).toHaveAttribute("data-result", "ng");
  await page.screenshot({ path: `${SHOTS}/shogai-repro-2-sp.png` });
  await page.getByTestId("incident-option-0").click();
  await expect(page.getByTestId("incident-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("incident-verdict")).toContainText("不正解");
  await page.screenshot({ path: `${SHOTS}/shogai-repro-3-miss.png` });
  await page.getByTestId("incident-option-2").click();
  await expect(page.getByTestId("incident-verdict")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/shogai-repro-4-ok.png` });
  await page.getByTestId("incident-next").click();
}

/** 昨日 変えた 3つを 消したり 出したり して、スマホの 幅で 原因を 見つける。 */
async function genin(page: Page) {
  await expect(page.getByTestId("genin")).toBeVisible();
  await expect(page.getByTestId("genin-viewport")).toHaveAttribute("data-device", "sp");
  const result = page.getByTestId("genin-result");
  const reserve = () => page.getByTestId("prod-reserve").click({ force: true });
  const toggle = (id: string) => page.getByTestId(`genin-toggle-${id}`).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/shogai-genin-1.png` });
  // 何も 消さないと、押せない
  await reserve();
  await expect(result).toHaveAttribute("data-ok", "false");
  await expect(result).toContainText("せません");
  // 公開を 消すと、ボタンが 無い
  await toggle("kokai");
  await expect(page.getByTestId("prod-reserve")).toHaveCount(0);
  await expect(page.getByTestId("genin-modosu")).toBeVisible();
  await toggle("kokai");
  // 2つ 消すと 押せるが、どちらが 原因か 分からない
  await toggle("shashin");
  await toggle("coupon");
  await reserve();
  await expect(result).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("genin-mada")).toBeVisible();
  await expect(page.getByTestId("genin-next")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/shogai-genin-2-mada.png` });
  // 写真を もどして、帯だけ 消す
  await toggle("shashin");
  await reserve();
  await expect(page.getByTestId("genin")).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("genin-doushite")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shogai-genin-3-done.png` });
  await page.getByTestId("genin-next").click();
}

/** チームの テストの 表に 1行 足す（1回目は 足りない）。 */
async function tasu(page: Page) {
  await expect(page.getByTestId("tasu")).toBeVisible();
  await page.getByTestId("tasu-input").fill("がんばります。");
  await page.getByTestId("tasu-send").click();
  await expect(page.getByTestId("tasu-fix")).toBeVisible();
  await expect(page.getByTestId("tasu-added")).toHaveCount(0);
  await page.getByTestId("tasu-input").fill(TEAM_RULE);
  await page.getByTestId("tasu-send").click();
  await expect(page.getByTestId("tasu-added")).toBeVisible();
  await expect(page.getByTestId("tasu-ok-0")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shogai-tasu.png` });
  await page.getByTestId("tasu-next").click();
}

const saved = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("nexmax-it-quest:yoyaku") ?? "{}").state as {
        rule: string;
        naze: string;
      },
  );

/** 小川店長の ビデオ → 山本社長の 次の 仕事。 */
async function video(page: Page, mode: string) {
  await expect(page.getByTestId("video")).toHaveAttribute("data-mode", mode);
  if (mode === "aoba-mise") {
    await expect(page.getByTestId("video-e")).toHaveAttribute("data-end", "true", {
      timeout: 60_000,
    });
    // 打ち合わせで「どうして」を 聞いて いない 学生の 言葉
    await expect(page.getByTestId("video-lines")).toContainText("まりました");
    await page.screenshot({ path: `${SHOTS}/shogai-video-mise.png` });
  } else if (mode === "naze") {
    await page.getByTestId("video-say-input").fill("電話が 多くて、手が 止まるから。");
    await page.getByTestId("video-say-send").click();
    await expect(page.getByTestId("video-riyu")).toContainText("から");
    expect((await saved(page)).naze).toBe("電話が 多くて、手が 止まるから。");
    await page.screenshot({ path: `${SHOTS}/shogai-video-naze.png` });
  } else {
    await expect(page.getByTestId("video-talk")).toHaveAttribute("data-end", "true", {
      timeout: 60_000,
    });
    await expect(page.getByTestId("video-next")).toHaveCount(0);
    await page.getByTestId("video-say-input").fill("英語の ページが いいです。");
    await page.getByTestId("video-say-send").click();
    await expect(page.getByTestId("video-talk")).toContainText("プノンペン");
    await page.screenshot({ path: `${SHOTS}/shogai-video-tsugi.png` });
  }
  await page.getByTestId("video-next").click();
}

async function issue(page: Page) {
  await expect(page.getByTestId("incident")).toBeVisible();
  const fill = async (v: Record<string, string>) => {
    for (const [id, text] of Object.entries(v))
      await page.getByTestId(`incident-input-${id}`).fill(text);
  };
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shogai-issue-1-empty.png` });
  await expect(page.getByTestId("incident-submit")).toBeDisabled();
  // 1回目: 題に「スマホ」が 無い・重要度が「低い」
  await fill({
    title: "予約の ボタンが 押せない",
    where: "Aobaの 予約の ページ",
    action: "スマホの 幅で、「席を 予約する」を 押しました。",
    actual: "何も 起きません。",
    expected: "予約の 画面が 開く はずです。",
    why: "お客さまが 予約 できないので、重要度が 高いです。",
  });
  await page.getByTestId("incident-priority-low").click();
  await page.getByTestId("incident-submit").click();
  await expect(page.getByTestId("incident-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("incident-verdict")).toContainText("不合格");
  await expect(page.getByTestId("incident-verdict")).toHaveAttribute("data-fix", "title");
  await expect(page.getByTestId("incident-item-title")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("incident-item-where")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/shogai-issue-2-fail.png` });
  await fill({ title: "スマホで 予約の ボタンが 押せない" });
  await page.getByTestId("incident-submit").click();
  // 題は 直った。次は 重要度
  await expect(page.getByTestId("incident-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("incident-verdict")).toHaveAttribute("data-fix", "priority");
  await page.getByTestId("incident-priority-high").click();
  await page.getByTestId("incident-submit").click();
  await expect(page.getByTestId("incident-made")).toHaveAttribute("data-no", "39");
  await expect(page.getByTestId("ticket-priority")).toContainText("priority: high");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shogai-issue-3-made.png` });
  await page.getByTestId("incident-next").click();
}

async function verify(page: Page) {
  await expect(page.getByTestId("incident")).toBeVisible();
  await page.getByTestId("incident-device-sp").click();
  await page.getByTestId("prod-reserve").click();
  await expect(page.getByTestId("prod-form")).toBeVisible();
  await page.getByTestId("prod-form-close").click();
  await expect(page.getByTestId("incident-step-0")).toHaveAttribute("data-result", "ok");
  await page.getByTestId("incident-device-pc").click();
  await page.getByTestId("prod-reserve").click();
  await page.getByTestId("prod-form-close").click();
  await expect(page.getByTestId("incident-step-1")).toHaveAttribute("data-result", "ok");
  await expect(page.getByTestId("incident-verdict")).toHaveAttribute("data-ok", "true");
  await page.screenshot({ path: `${SHOTS}/shogai-verify-done.png` });
  await page.getByTestId("incident-next").click();
}

async function pullreq(page: Page) {
  await expect(page.getByTestId("pullreq")).toBeVisible();
  await expect(page.getByTestId("pr-no")).toHaveText("#40");
  await expect(page.getByTestId("pr-issue")).toContainText("#39");
  await page.getByTestId("pr-line-8").click();
  await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "false");
  await page.screenshot({ path: `${SHOTS}/shogai-pr-1-miss.png` });
  await page.getByTestId("pr-line-9").click();
  await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "true");
  // 正解は 少し 見せてから 次の 質問へ 進む
  await expect(page.getByTestId("pr-question")).toContainText("ときだけ");
  await page.getByTestId("pr-line-6").click();
  await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("pr-line-1").click();
  await expect(page.getByTestId("pr-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("pr-input").fill("はい");
  await page.getByTestId("pr-send").click();
  await expect(page.getByTestId("pr-miss")).toBeVisible();
  await page.getByTestId("pr-input").fill("確認しました。問題ありません。");
  await page.getByTestId("pr-send").click();
  await page.getByTestId("pr-approve").click();
  await expect(page.getByTestId("pr-state")).toHaveAttribute("data-state", "merged");
  await page.screenshot({ path: `${SHOTS}/shogai-pr-2-merged.png` });
  await page.getByTestId("pr-done").click();
}

async function tickets(page: Page) {
  await expect(page.getByTestId("tickets")).toBeVisible();
  await expect(page.getByTestId("ticket-row-39")).toHaveAttribute("data-own", "true");
  await page.screenshot({ path: `${SHOTS}/shogai-tickets-1-list.png` });
  await page.getByTestId("ticket-row-39").click();
  await expect(page.getByTestId("ticket-priority")).toContainText("high");
  await page.getByTestId("ticket-input").fill("はい");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-miss")).toBeVisible();
  await page.getByTestId("ticket-input").fill("本番で 確認しました。直って います。");
  await page.getByTestId("ticket-send").click();
  await page.getByTestId("ticket-close").click();
  await expect(page.getByTestId("ticket-state")).toHaveAttribute("data-state", "closed");
  await page.screenshot({ path: `${SHOTS}/shogai-tickets-2-closed.png` });
  await page.getByTestId("ticket-done").click();
}

async function mail(page: Page) {
  const fill = async (v: Record<string, string>) => {
    for (const [id, text] of Object.entries(v))
      await page.getByTestId(`mail-input-${id}`).fill(text);
  };
  await expect(page.getByTestId("mail")).toBeVisible();
  await expect(page.getByTestId("mail-draft")).toContainText("tanaka@");
  await expect(page.getByTestId("mail-input-orei")).toHaveCount(0);
  // 表に 足した 1行が、これからの ことの 下書きに 入る
  await expect(page.getByTestId("mail-input-korekara")).toHaveValue(`これからは、${TEAM_RULE}`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/shogai-mail-1-write.png` });
  // 1回目: 田中さんの 下書きと 同じ 書き方（「バグでした。」は おわびに ならない）
  await fill({
    subject: "予約の ボタンの エラーに ついて",
    atena: "Aoba株式会社 山本様",
    nanori: "ネクストメイクの ソク ピセットです。",
    owabi: "バグでした。",
    hokoku: "予約の ボタンを 直しました。",
    musubi: "よろしく お願いいたします。",
  });
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("mail-verdict")).toContainText("不合格");
  await expect(page.getByTestId("mail-item-owabi")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("mail-item-hokoku")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("mail-item-korekara")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("mail-source")).toHaveAttribute("data-source", "rule");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shogai-mail-2-fail.png` });
  // 表の 1行は「見る。」。お客さまへの メールなので、「見ます。」に 直す
  await fill({
    owabi: "ご迷惑を おかけして、申し訳 ございません。",
    korekara: "これからは、何かを 足したら、スマホでも 見ます。",
  });
  await page.getByTestId("mail-send").click();
  await expect(page.getByTestId("mail-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("mail-reply")).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId("mail-reply")).toContainText("Re:");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/shogai-mail-3-reply.png` });
  await page.getByTestId("mail-next").click();
}

test("本番で エラーを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(18 * 60 * 1000);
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
  });

  await page.goto("/stage/shogai?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // 声の 報告（すきに 使える 会話）は、キーが ある 人だけに 出る。テストは 作り物の 声で 通す
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [] };
  });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // オフィスを 日本の 3D 素材に 置きかえて、CI の 遅い 機械で 時間が のびた（2026-12-13。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 17 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/shogai-preview-${p.sectionId}.png` });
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
    // 1文ずつ 聞いて 打つ 練習（全部の 文を 打つ）
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      await page.waitForTimeout(300);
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
      switch (p.panel.id) {
        case "certificate":
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/shogai-zz-certificate.png` });
          expect(panels).toEqual([
            "nmchat:aoba-support",
            "wrap-report:shogai-renraku",
            "talk:shogai-renraku",
            "incident:aoba-reserve:repro",
            "incident:aoba-reserve:genin",
            "incident:aoba-reserve:issue",
            "manga:tsugi",
            "pullreq:shogai-fix",
            "incident:aoba-reserve:verify",
            "tickets:shogai",
            "incident:aoba-reserve:hyo-tasu",
            "mail:shogai-owabi",
            "video:aoba-mise",
            "video:naze",
            "video:aoba-tsugi",
            "certificate:",
          ]);
          expect(tips).toEqual(["shogai", "saigen", "juyodo", "owabi-mail"]);
          expect(choices).toBe(1);
          expect(errors).toEqual([]);
          return;
        case "nmchat":
          await page.getByTestId("channel-aoba-support").click();
          await expect(page.getByTestId("nmchat")).toContainText("山本");
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/shogai-nmchat.png` });
          await page.getByTestId("nmchat-close").click();
          break;
        case "wrap-report":
          await expect(page.getByTestId("wrap-report")).toBeVisible();
          await page.getByTestId("wrap-choose-one").click();
          await page.getByTestId("wrap-one-input").fill("エラーが あります。");
          await page.getByTestId("wrap-send").click();
          await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "false");
          await expect(page.getByTestId("wrap-verdict")).toContainText("まだ");
          await page.screenshot({ path: `${SHOTS}/shogai-report-1-fail.png` });
          await page
            .getByTestId("wrap-one-input")
            .fill("山本社長から、予約の ボタンが 押せないと 連絡が ありました。");
          await page.getByTestId("wrap-send").click();
          await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
          await page.screenshot({ path: `${SHOTS}/shogai-report-2-pass.png` });
          await page.getByTestId("wrap-next").click();
          break;
        case "talk": {
          // 声で 報告する（作り物の 声の 認識。1回目は 足りない 文 → 2回目で 合格）
          await page.evaluate(() => {
            (window as unknown as { __fakeLive: unknown }).__fakeLive = {
              answers: ["エラーです", "山本社長から予約のボタンが押せないと連絡がありました"],
              reply: "わかりました",
            };
          });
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
            }
          }
          await page.screenshot({ path: `${SHOTS}/shogai-talk-done.png` });
          await page.getByTestId("talk-next").click();
          break;
        }
        case "incident": {
          const mode = p.panel.mode ?? "";
          if (mode.endsWith(":repro")) await repro(page);
          else if (mode.endsWith(":genin")) await genin(page);
          else if (mode.endsWith(":hyo-tasu")) await tasu(page);
          else if (mode.endsWith(":issue")) await issue(page);
          else await verify(page);
          break;
        }
        case "video":
          await video(page, p.panel.mode!);
          break;
        case "pullreq":
          await pullreq(page);
          break;
        case "tickets":
          await tickets(page);
          break;
        case "mail":
          await mail(page);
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
      await page.screenshot({ path: `${SHOTS}/shogai-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/shogai-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await page.screenshot({ path: `${SHOTS}/shogai-choice-${choices}-wrong.png` });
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
        await page.screenshot({ path: `${SHOTS}/shogai-stage-${p.sectionId}.png` });
      }
      // かべの CI の 画面が 赤い（本番の エラー）所を 写真に 残す
      if (text.includes("赤い") && !seen.has("alert")) {
        seen.add("alert");
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/shogai-fx-alert.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/shogai-wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

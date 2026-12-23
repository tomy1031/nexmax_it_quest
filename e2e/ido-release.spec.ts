import { expect, test, type Page } from "@playwright/test";
import { playLines } from "./kiku-common";
import { mkdirSync, readFileSync } from "node:fs";
import { passWordPreview } from "./helpers";

/**
 * 自社開発：リリースの あと（docs/design/19_案件の構成.md §27）。
 * 1本目: キーが 無い 人の 道で 最初から 最後まで。
 *   数字の 画面（立て札・国・何歳）→ 直す 所を 選ぶ（反対の 理由で 止まる → 直す → ほかの 直し方も ためす）
 *   → 大阪城の 立て札の シール → ヘンディさんに 伝える（書く）→ チームに 知らせる → シールが 取れる
 *   → ふりかえり → 好きな 働き方の 3文 → 修了証。
 * 2本目: 書く 所で 3回 うまく いかない 人も、見本と「つぎへ 進む」で 最後まで 進める。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  dream: unknown[] | null;
};
type StageJson = {
  sections: { beats: { t: string; prompt?: string; options?: { correct?: boolean }[] }[] }[];
};
const stage = JSON.parse(
  readFileSync(new URL("../content/stages/ido-release.json", import.meta.url), "utf8"),
) as StageJson;
const correctOf = (prompt: string) =>
  stage.sections
    .flatMap((s) => s.beats)
    .find((b) => b.t === "choice" && b.prompt === prompt)!
    .options!.findIndex((o) => o.correct);

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

/** 「物語と 売り方」で 書いた 企画シート。 */
const PLAN = {
  placeId: "osaka-castle",
  teamName: "",
  spots: [
    {
      id: "tenshu",
      name: "天守閣",
      story: ["1931年、市民が 天守閣を 作りました。"],
      qr: { x: -1.6, z: -16 },
    },
    { id: "sakura", name: "公園の 桜", story: ["春、たくさんの 人が 桜を 見ます。"], qr: null },
    { id: "ishigaki", name: "石垣と 堀", story: [], qr: { x: -6, z: 2 } },
  ],
  reason: "人が 多いからです。",
  freeSpotId: "sakura",
  price: 500,
  shops: ["takoyaki", "kimono"],
  reward: "全部 回った 人に、桜の お菓子を あげます。",
};

async function seed(page: Page, extra: Record<string, unknown> = {}) {
  await page.goto("/");
  await page.evaluate((items) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, JSON.stringify(v));
  }, extra);
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOTS}/ido-release-${name}.png` });

async function kazu(page: Page) {
  const done = page.getByTestId("release-kazu-done");
  await expect(done).toBeDisabled();
  await shot(page, "1-kazu");
  for (const v of ["fuda", "kuni", "toshi"]) {
    await page.getByTestId(`release-view-${v}`).click();
    await expect(page.getByTestId(`release-detail-${v}`)).toBeVisible();
    await page.waitForTimeout(200);
    await shot(page, `1-kazu-${v}`);
  }
  await done.click();
}

async function naosu(page: Page, stuck: boolean) {
  const panel = page.getByTestId("release-naosu");
  await expect(panel).toHaveAttribute("data-mode", "pick");
  await shot(page, "2-pick");
  const why = async (text: string) => {
    await page.getByTestId("release-why-input").fill(text);
    await page.getByTestId("release-why-check").click();
  };
  await page.getByTestId("release-fix-eigo").click();
  if (stuck) {
    for (let i = 0; i < 3; i += 1) await why("いいです。");
    await page.getByTestId("release-why-skip").click();
  } else {
    await why("日本人が 読まなかったからです。");
    await expect(page.getByTestId("release-why-miss")).toContainText("はんたい");
    for (let i = 0; i < 3; i += 1) await page.getByTestId("release-why-hint").click();
    await shot(page, "2-why");
    await why("ほかの 国の 人は、日本語が 分からないからです。");
  }
  await expect(panel).toHaveAttribute("data-mode", "after");
  await expect(page.getByTestId("release-effect")).toHaveAttribute("data-effect", "big");
  await page.waitForTimeout(300);
  await shot(page, "2-after");
  if (!stuck) {
    await page.getByTestId("release-again").click();
    await page.getByTestId("release-fix-gakusei").click();
    await why("学生には 高いからです。");
    await expect(panel).toHaveAttribute("data-mode", "after");
    await page.getByTestId("release-again").click();
    await page.getByTestId("release-fix-fuda").click();
    await why("人が 少ないからです。");
    await expect(page.getByTestId("release-again")).toHaveCount(0);
    await shot(page, "2-after-fuda");
  }
  await page.getByTestId("release-decide").click();
}

const TELL = {
  yobikake: "ヘンディさん、今 いいですか。",
  nani: "立て札の QRに、知らない シールが あります。",
  shita: "まだ 読んで いません。",
};
async function tsutaeru(page: Page, stuck: boolean) {
  const way = page.getByTestId("tsutaeru-way-write");
  await shot(page, "4-tsutaeru-pick");
  // 型を 見て 声で 言う 道は 出ない（声か 書くか）
  await expect(page.getByTestId("tsutaeru-way-kata")).toHaveCount(0);
  await way.click();
  const send = page.getByTestId("tsutaeru-send");
  if (stuck) {
    for (let i = 0; i < 3; i += 1) {
      await page.getByTestId("tsutaeru-input-nani").fill(`シール${i}`);
      await send.click();
      await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
    }
    await expect(page.getByTestId("tsutaeru-stuck")).toBeVisible();
    await shot(page, "4b-tsutaeru-stuck");
    // 「ヒントが あります」が 出て いる ときに 押しても、1回で 効く（消えて 画面が ずれる 前に 押しおわる）
    await expect(page.getByTestId("hint-ladder-nudge")).toBeVisible({ timeout: 40_000 });
    await page.getByTestId("tsutaeru-skip").click();
  } else {
    for (const [k, v] of Object.entries(TELL))
      await page.getByTestId(`tsutaeru-input-${k}`).fill(k === "shita" ? "読みました。" : v);
    await send.click();
    await expect(page.getByTestId("tsutaeru-fix")).toBeVisible();
    await page.getByTestId("tsutaeru-input-shita").fill(TELL.shita);
    await send.click();
  }
  await expect(page.getByTestId("tsutaeru-reply")).toBeVisible();
  await shot(page, "4-tsutaeru-ok");
  await page.getByTestId("tsutaeru-next").click();
}

async function post(page: Page, stuck: boolean) {
  const send = page.getByTestId("renraku-post-send");
  const put = (k: string, v: string) => page.getByTestId(`renraku-post-input-${k}`).fill(v);
  await put("dare", "みなさん、");
  await put("nani", "立て札の QRに、知らない シールが あります。");
  await put("onegai", "QRを 読んで ください。");
  if (stuck) {
    for (let i = 0; i < 3; i += 1) {
      await put("onegai", `QRを 読んで ください${"。".repeat(i + 1)}`);
      await send.click();
      await expect(page.getByTestId("renraku-post-verdict")).toHaveAttribute("data-ok", "false");
    }
    await shot(page, "5b-post-stuck");
    await page.getByTestId("renraku-post-skip").click();
  } else {
    await send.click();
    await expect(page.getByTestId("renraku-post-fix")).toBeVisible();
    await put("onegai", "QRを 読まないで ください。");
    await shot(page, "5-post");
    await send.click();
  }
  await expect(page.getByTestId("nmchat-close")).toBeVisible({ timeout: 15000 });
  await shot(page, "5-post-ok");
  await page.getByTestId("nmchat-close").click();
}

const CARDS = [
  "ses-kaisha",
  "ses-kisha",
  "jutaku-kiku",
  "jutaku-mitsumori",
  "jisha-nedan",
  "jisha-suji",
];
async function furikaeri(page: Page, stuck: boolean) {
  await shot(page, "6-furikaeri");
  for (const [i, c] of CARDS.entries())
    await page.getByTestId(`furikaeri-put-${c}-${i % 2 ? "motto" : "mata"}`).click();
  await page.waitForTimeout(400);
  await shot(page, "6-furikaeri-sorted");
  await page.getByTestId("furikaeri-next").click();
  await page.getByTestId("furikaeri-pick-jisha-suji").click();
  const put = async (x: string) => {
    await page.getByTestId("furikaeri-input").fill(x);
    await page.getByTestId("furikaeri-check").click();
  };
  if (stuck) {
    for (let i = 0; i < 3; i += 1) await put(`いいです${"。".repeat(i + 1)}`);
    await shot(page, "6b-furikaeri-stuck");
    await page.getByTestId("furikaeri-skip").click();
    return;
  }
  await put("数字を 見て 直す ことは、おもしろいから また したいです。");
  await page.waitForTimeout(200);
  await shot(page, "6-furikaeri-ok");
  await page.getByTestId("furikaeri-done").click();
}

async function hataraki(page: Page, stuck: boolean) {
  const put = async (a: string, b: string, c: string) => {
    await page.getByTestId("wrap-three-input-result").fill(a);
    await page.getByTestId("wrap-three-input-reason").fill(b);
    await page.getByTestId("wrap-three-input-next").fill(c);
    await page.getByTestId("wrap-send").click();
  };
  await shot(page, "7-hataraki");
  if (stuck) {
    for (let i = 0; i < 3; i += 1)
      await put(`ラーメンが 好きです${"。".repeat(i + 1)}`, "はい。", "はい。");
    await shot(page, "7b-hataraki-stuck");
    await page.getByTestId("wrap-skip").click();
    return;
  }
  await put("自社開発が 好きでは ありません。", "楽しいからです。", "アプリを 作りたいです。");
  await expect(page.getByTestId("wrap-item-result")).toHaveAttribute("data-status", "missing");
  await shot(page, "7-hataraki-miss");
  await put(
    "自社開発が 好きです。",
    "自分で 決める ことが できるからです。",
    "これから、日本で アプリを 作りたいです。",
  );
  await expect(page.getByTestId("wrap-reply")).toBeVisible();
  await shot(page, "7-hataraki-ok");
  await page.getByTestId("wrap-next").click();
}

async function runStage(page: Page, stuck: boolean) {
  const seen = new Set<string>();
  const panels: string[] = [];
  const waits: string[] = [];
  const wrong = new Set<string>();
  let tips = 0;
  const deadline = Date.now() + 9 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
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
      if (panels.at(-1) !== key) {
        panels.push(key);
        await page.waitForTimeout(500);
        if (key === "ido-release:kazu") await kazu(page);
        else if (key === "ido-release:naosu") await naosu(page, stuck);
        else if (key === "tsutaeru:qr-seal") await tsutaeru(page, stuck);
        else if (key === "nmchat:post:qr-seal") await post(page, stuck);
        else if (key === "listening-lines:shacho-owari")
          await playLines(page, "shacho-owari", (n) =>
            stuck ? Promise.resolve() : shot(page, `kiku-${n}`),
          );
        else if (key === "furikaeri:owari") await furikaeri(page, stuck);
        else if (key === "wrap-report:hatarakikata") await hataraki(page, stuck);
      }
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.waitForTimeout(500);
        await shot(page, "9-certificate");
        return { panels, waits, tips };
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      tips += 1;
      await page.waitForTimeout(300);
      await shot(page, "6-tip");
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      if (!wrong.has(key)) {
        wrong.add(key);
        await shot(page, "0-choice");
        await page.getByTestId(`choice-${correctOf(key) === 0 ? 1 : 0}`).click();
        await page.waitForTimeout(400);
        expect((await play(page)).verdict?.ok).toBe(false);
      } else {
        await page.getByTestId(`choice-${correctOf(key)}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.dream) {
      await page.waitForTimeout(400);
      if (!seen.has("dream2")) await shot(page, seen.has("dream1") ? "0-dream2" : "0-dream1");
      seen.add(seen.has("dream1") ? "dream2" : "dream1");
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      for (const [mark, name] of [
        ["あなたの IDOの 数字", "0-screen"],
        ["自分で 決めましたね", "2-screen-after"],
        ["立って いますね", "3-castle"],
        ["戻りました", "5-seal-off"],
        ["おわりの 話", "6-room"],
        ["たくさんの 仕事", "8-clap"],
        ["いっしょに 作り", "8-clap2"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await shot(page, name);
        }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(w)) {
        seen.add(w);
        waits.push(w);
        await page.waitForTimeout(1200);
        await shot(page, `wait-${w.replace(":", "-")}`);
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    if (panels.includes("wrap-report:hatarakikata") && !seen.has("owari")) {
      seen.add("owari");
      await page.waitForTimeout(900);
      await shot(page, "8-owari");
    }
    await page.waitForTimeout(100);
  }
  throw new Error("時間切れ");
}

for (const stuck of [false, true])
  test(
    stuck
      ? "3回 うまく いかない 人も、見本と「つぎへ 進む」で 最後まで 進める"
      : "リリースの あとを 最初から 最後まで 通す（キーが 無い 人の 道）",
    async ({ page }) => {
      test.setTimeout(10 * 60 * 1000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await seed(
        page,
        stuck ? {} : { "nexmax-it-quest:ido-plan": { state: { plan: PLAN }, version: 1 } },
      );
      await page.goto("/stage/ido-release?fast=1");
      await page.waitForFunction(() =>
        Boolean((window as unknown as { __quest?: unknown }).__quest),
      );
      const r = await runStage(page, stuck);
      expect(r.panels).toEqual([
        "ido-release:kazu",
        "ido-release:naosu",
        "tsutaeru:qr-seal",
        "nmchat:post:qr-seal",
        "listening-lines:shacho-owari",
        "furikaeri:owari",
        "wrap-report:hatarakikata",
        "certificate:",
      ]);
      expect(r.waits).toEqual(["click:release-screen", "click:ido-sign", "click:hendy"]);
      expect(r.tips).toBe(1);
      const game = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
      expect(JSON.parse(game).state.stages["ido-release"].cleared).toBe(true);
      expect(errors).toEqual([]);
    },
  );

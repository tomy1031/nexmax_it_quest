import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { startOfflineServer } from "../scripts/offline_fixture_server.mjs";
import { fixtureMemos } from "../scripts/playwright_fixture_api.mjs";
import { fixtureAuthPath, fixtureSession } from "../scripts/playwright_auth_fixture.mjs";

/**
 * ネットの 無い 所で 遊んで メモを 取る（docs/design/35_オフラインの確認.md）。
 * 本番と 同じ できあがった アプリを 出し、準備の あと サーバーを 本当に 止めて 確かめる。
 */
const PORT = Number(process.env.E2E_PORT ?? 5174) + 300;
const BASE = "/nexmax_it_quest/";
const HOME = `http://localhost:${PORT}${BASE}`;
let dir = "";
let server: Awaited<ReturnType<typeof startOfflineServer>> | null = null;

test.use({
  storageState: { cookies: [], origins: [] },
  launchOptions: {
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});

test.beforeAll(() => {
  test.setTimeout(5 * 60_000);
  dir = mkdtempSync(join(tmpdir(), "offline-app-"));
  execFileSync("npx", ["vite", "build", "--outDir", dir, "--emptyOutDir", "--logLevel", "error"], {
    env: {
      ...process.env,
      VITE_BASE: BASE,
      VITE_SUPABASE_URL: `http://localhost:${PORT}${BASE.slice(0, -1)}${fixtureAuthPath}`,
      VITE_SUPABASE_ANON_KEY: "playwright-fixture",
    },
    stdio: "inherit",
  });
});
test.afterAll(() => rmSync(dir, { recursive: true, force: true }));
test.beforeEach(async () => {
  server = await startOfflineServer({ dir, port: PORT, base: BASE });
});
test.afterEach(async () => {
  fixtureMemos.rows = null;
  await server?.stop();
  server = null;
});

const login = async (page: Page, teacher: boolean) => {
  if (teacher)
    await page.context().addCookies([{ name: "fixture-instructor", value: "1", url: HOME }]);
  await page.goto(HOME);
  await page.evaluate((session) => {
    localStorage.setItem("sb-localhost-auth-token", JSON.stringify(session));
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false } },
        version: 7,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { quality: "low", qualityChosen: true, sound: true }, version: 1 }),
    );
  }, fixtureSession);
};
/** 機内の Wi-Fi の まね: つながるけれど、何も 返って こない。 */
const silentNet = async () => {
  const lines = new Set<Socket>();
  const net = createServer((c) => {
    lines.add(c);
    c.on("error", () => undefined);
    c.on("close", () => lines.delete(c));
  });
  await new Promise<void>((ok) => net.listen(PORT, "localhost", ok));
  return () =>
    new Promise<void>((ok) => {
      net.close(() => ok());
      for (const c of lines) c.destroy();
    });
};
const workers = (page: Page) =>
  page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
/** メモの 道具の メニューから 1つ 押す。 */
const menu = async (page: Page, id: string) => {
  await page.getByTestId("tmemo-menu").click();
  await page.getByTestId(id).click();
};

/** にせの Gemini Live。answer が null の 間は つながらない（回数の 決まりが きびしい ふつうの Gemini は 使わない）。 */
async function fakeGemini(context: BrowserContext) {
  const got = {
    /** 文字に する Live の 代わりに、会話の Live を 使う。 */
    noWriter: false,
    closed: false,
    /** 字を 書く Live の 答え（とちゅう|さいご）。 */
    answers: [] as string[],
    /** 一覧に する Live が 聞く 話（とちゅう|さいご）と、呼ぶ 関数。1つの つなぎで 上から 使う。 */
    talks: [] as { say: string; points: { summary: string; detail: string }[] }[],
    /**
     * 一覧に する Live が あと いくつ 進んで よいか（話の とちゅうで 1つ、話の おわりで 1つ）。
     * 画面には いちばん 新しい 1件だけが 出る。確かめおわる 前に つぎを 話さない ように 止めて おく。
     */
    steps: Infinity,
    /** つなぎを いま 切る。 */
    cut: () => undefined as void,
    /** つないだ モデルと、わたした 声の 長さ（秒）。 */
    used: [] as {
      model: string;
      seconds: number;
      terms: string[];
      list: boolean;
      pictures: number;
    }[],
    other: 0,
  };
  await context.route("https://generativelanguage.googleapis.com/**", (r) => {
    if (r.request().url().includes("auth_tokens"))
      return r.fulfill({ json: { name: "auth_tokens/x" } });
    got.other += 1;
    return r.fulfill({ status: 429, json: {} });
  });
  await context.routeWebSocket(/generativelanguage/, (ws) => {
    const say = (serverContent: object) => ws.send(JSON.stringify({ serverContent }));
    let me: (typeof got.used)[number] | null = null;
    let words = ["", ""];
    /** 一覧に する Live: つぎの 話を 始める 所（わたされた 声の 秒）。 */
    let nextAt = 0.3;
    let half = false;
    const tell = (last: boolean) => {
      if (!me) return;
      while (got.talks[0] && (last ? half : me.seconds >= nextAt + (half ? 0.8 : 0))) {
        const talk = got.talks[0];
        const [a, b] = talk.say.split("|");
        if (got.steps <= 0) return;
        got.steps -= 1;
        if (!half) {
          half = true;
          say({ interimInputTranscription: { text: a } });
          if (!last) return;
        }
        half = false;
        nextAt = me.seconds + 2.5;
        got.talks.shift();
        say({ inputTranscription: { text: `${a}${b}` } });
        if (talk.points.length)
          ws.send(
            JSON.stringify({
              toolCall: {
                functionCalls: talk.points.map((args, i) => ({
                  id: `f${i}`,
                  name: "record_fix_item",
                  args,
                })),
              },
            }),
          );
        say({ turnComplete: true });
      }
    };
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw)) as {
        setup?: {
          model: string;
          inputAudioTranscription?: { customVocabulary?: string[] };
          tools?: unknown[];
          systemInstruction?: { parts?: { text?: string }[] };
        };
        realtimeInput?: {
          audio?: { data: string };
          video?: { data: string };
          activityEnd?: unknown;
          audioStreamEnd?: boolean;
        };
      };
      if (m.setup) {
        const writer = m.setup.model.includes("transcribe");
        if (got.closed || (writer && got.noWriter)) {
          void ws.close({ code: 1008 });
          return;
        }
        const list = Boolean(m.setup.tools?.length);
        const system = JSON.stringify(m.setup.systemInstruction ?? "");
        const terms = list
          ? (system.split("Words on the screen now")[1]?.split(",") ?? [])
          : (m.setup.inputAudioTranscription?.customVocabulary ?? []);
        got.used.push((me = { model: m.setup.model, seconds: 0, terms, list, pictures: 0 }));
        words = list ? ["", ""] : (got.answers.shift() ?? "|").split("|");
        got.cut = () => void ws.close({ code: 1011 });
        ws.send(JSON.stringify({ setupComplete: {} }));
      }
      if (!me) return;
      const audio = m.realtimeInput?.audio;
      if (audio) {
        const before = me.seconds;
        me.seconds += Buffer.from(audio.data, "base64").length / 32_000;
        if (me.list) tell(false);
        else if (before < 0.3 && me.seconds >= 0.3)
          say({ interimInputTranscription: { text: words[0] } });
      }
      if (m.realtimeInput?.video) me.pictures += 1;
      if (m.realtimeInput?.audioStreamEnd) tell(true);
      if (m.realtimeInput?.activityEnd) {
        if (words.join("")) say({ inputTranscription: { text: words.join("") } });
        say({ turnComplete: true });
      }
    });
  });
  return got;
}

test("準備した 管理者の 端末は、ネットが 無くても 開けて、遊びながら メモが 残る", async ({
  page,
  context,
}) => {
  test.setTimeout(8 * 60_000);
  await login(page, true);
  await page.goto(`${HOME}admin/offline`);
  await page.getByTestId("offline-start").click();
  await expect(page.getByTestId("offline-ready")).toBeVisible({ timeout: 180_000 });
  expect(await workers(page)).toBe(1);
  // デバッグモードは はじめ オフ。オフの 間は、管理者にも ボタンを 出さない
  await expect(page.getByTestId("tmemo")).toHaveCount(0);

  // 飛行機の 中: サーバーは 無い。ログインの 1時間の 印も 切れて いる
  await page.evaluate(() => {
    const key = "sb-localhost-auth-token";
    const s = JSON.parse(localStorage.getItem(key)!) as Record<string, unknown>;
    localStorage.setItem(
      key,
      JSON.stringify({ ...s, expires_at: Math.floor(Date.now() / 1000) - 60 }),
    );
  });
  await page.close();
  await server!.stop();
  server = null;

  let p = await context.newPage();
  await p.goto(HOME);
  await expect(p.getByTestId("title-start")).toBeEnabled({ timeout: 30_000 });
  // ネットが 無くても、オン・オフを かえられる
  await p.goto(`${HOME}admin/offline`);
  await p.getByTestId("offline-memo-switch").click();
  await expect(p.getByTestId("tmemo")).toBeVisible();
  await p.goto(`${HOME}stage/denwa`);
  await expect(p.getByTestId("tmemo")).toBeVisible({ timeout: 60_000 });
  await expect(p.getByTestId("world")).toBeVisible({ timeout: 60_000 });

  // 声は「何バイト目から」でも 出る
  const range = await p.evaluate(async (home) => {
    const list = (await (await fetch(`${home}audio/manifest.json`)).json()) as string[];
    const r = await fetch(`${home}audio/${list[0]}.mp3`, { headers: { Range: "bytes=10-19" } });
    return [r.status, (await r.arrayBuffer()).byteLength];
  }, HOME);
  expect(range).toEqual([206, 10]);

  // 声の メモ（2回 押すだけ）
  await p.getByTestId("tmemo-main").click();
  await expect(p.getByTestId("tmemo-clock")).toBeVisible({ timeout: 30_000 });
  await p.waitForTimeout(2500);
  await p.getByTestId("tmemo-main").click();
  await expect(p.getByTestId("tmemo-saved")).toBeVisible({ timeout: 40_000 });
  // 文字の メモ
  await menu(p, "tmemo-type");
  await p.getByTestId("tmemo-text").fill("ボタンを 大きく したい");
  await p.getByTestId("tmemo-text-save").click();
  await expect(p.getByTestId("tmemo-saved")).toBeVisible();

  // 「とばして 進む」で、書く 画面まで 行く（台本の この 場面だけを 開く）
  const skipTo = (id: string) =>
    expect(async () => {
      if (await p.getByTestId(id).isVisible()) return;
      await p.getByTestId("tmemo-menu").click({ timeout: 5000 });
      const skip = p.getByTestId("tmemo-skip");
      if (await skip.isVisible()) await skip.click();
      else await p.getByTestId("tmemo-sheet-close").click();
      await expect(p.getByTestId(id)).toBeVisible({ timeout: 300 });
    }).toPass({ timeout: 90_000 });

  // 自分の ことばで 答える 画面: 答えの 見本が 見える。合格に して 進める
  await p.goto(`${HOME}stage/card?from=s03-kiroku`);
  await expect(p.getByTestId("world")).toBeVisible({ timeout: 60_000 });
  await skipTo("hanasu");
  await menu(p, "tmemo-ai");
  await expect(p.getByTestId("tmemo-models")).toContainText("レジ");
  await p.getByTestId("tmemo-inside-close").click();
  await menu(p, "tmemo-skip");
  await expect(p.getByTestId("hanasu")).toHaveCount(0);

  // AIが 返事を 書く 画面: ネットが 無くても 待たされずに 返事が 出て、送る はずだった 文も 読める
  await p.goto(`${HOME}stage/shitsumon-adv?from=s02-shitsumon`);
  await expect(p.getByTestId("world")).toBeVisible({ timeout: 60_000 });
  await skipTo("shitsumon-input-free");
  await p.getByTestId("shitsumon-input-free").fill("動きません。");
  await p.getByTestId("shitsumon-send").click();
  await expect(p.getByTestId("shitsumon-back")).toBeVisible({ timeout: 20_000 });
  await menu(p, "tmemo-ai");
  await expect(p.getByTestId("tmemo-log")).toContainText("動きません。");
  await p.getByTestId("tmemo-inside-close").click();

  // 録音の とちゅうで アプリが 止まっても、そこまでは 残る
  await p.getByTestId("tmemo-main").click();
  await expect(p.getByTestId("tmemo-clock")).toBeVisible({ timeout: 30_000 });
  await p.waitForTimeout(5000);
  await p.close();

  p = await context.newPage();
  await p.goto(`${HOME}admin/offline`);
  const cards = p.getByTestId("memo-card");
  await expect(cards).toHaveCount(3, { timeout: 30_000 });
  // 絵は、見えて いる カードだけ 読む
  for (let i = 0; i < 3; i += 1) {
    await cards.nth(i).scrollIntoViewIfNeeded();
    await expect(cards.nth(i)).not.toHaveAttribute("data-shots", "0");
  }
  await expect(cards.nth(1).getByTestId("memo-note")).toHaveValue("ボタンを 大きく したい");
  await cards.nth(0).getByTestId("memo-hear").click();
  await expect
    .poll(() =>
      cards
        .nth(0)
        .getByTestId("memo-audio")
        .evaluate((a: HTMLAudioElement) => a.readyState),
    )
    .toBeGreaterThan(0);

  // オフに しても、メモは 消えない
  await p.getByTestId("offline-memo-switch").click();
  await expect(p.getByTestId("tmemo")).toHaveCount(0);
  await expect(cards).toHaveCount(3);

  // ネットが 無ければ、文字に しないで そのまま まとめる。保存するまで、消す ボタンは 出ない
  const save = async () => {
    await p.getByTestId("offline-export").click();
    await expect(p.getByTestId("offline-export-save")).toBeVisible({ timeout: 60_000 });
    const saving = p.waitForEvent("download");
    await p.getByTestId("offline-export-save").click();
    return readFileSync(await (await saving).path()).toString("utf8");
  };
  await expect(p.getByTestId("offline-clear")).toHaveCount(0);
  const first = await save();
  for (const name of ["review.md", "memos.json", "shots/001-1.", "shots/003-1."])
    expect(first).toContain(name);
  expect(first).toContain("まだ 文字に して いません");
  expect(first).toContain("ボタンを 大きく したい");
  await expect(p.getByTestId("offline-clear")).toBeVisible();

  // 着いた あと: ネットが もどれば、いつもの 管理者の 確かめ方に もどる。メモも 残って いる
  server = await startOfflineServer({ dir, port: PORT, base: BASE });
  await p.evaluate(() => {
    const key = "nexmax-it-quest:settings";
    const s = JSON.parse(localStorage.getItem(key)!) as { state: Record<string, unknown> };
    s.state.geminiKey = "test-key";
    localStorage.setItem(key, JSON.stringify(s));
  });
  // はじめは Gemini に つながらない
  const gemini = await fakeGemini(context);
  gemini.closed = true;
  await p.goto(`${HOME}admin/offline`);
  await expect(p.getByTestId("offline-start").or(p.getByTestId("offline-remove"))).toBeVisible({
    timeout: 90_000,
  });
  await expect(cards).toHaveCount(3);
  // つながらなくても、まとめる ことは できる。もう一度 押すと、残りだけ やり直す
  await save();
  await expect(p.getByTestId("offline-message")).toBeVisible();
  gemini.closed = false;
  // 1件に なった 話は 一覧の 1件に、ならなかった 話は 話した とおりの 文で 残る
  gemini.talks.push(
    { say: "字が|小さいです。", points: [{ summary: "字が小さい", detail: "大きくしてほしい" }] },
    { say: "ここは|分かりにくいです。", points: [] },
  );
  const second = await save();
  await expect(p.getByTestId("offline-message")).toHaveCount(0);
  expect(gemini.used).toHaveLength(2);
  for (const x of gemini.used) {
    expect(x.list).toBe(true);
    expect(x.pictures).toBeGreaterThan(0);
    expect(x.seconds).toBeGreaterThan(0.5);
    expect(x.terms.length).toBeGreaterThan(0);
  }
  expect(gemini.other).toBe(0);
  expect(second).toContain("字が小さいです。");
  expect(second).toContain("大きくしてほしい");
  expect(second).toMatch(/http:\/\/localhost:\d+\/nexmax_it_quest\/stage\//);
  await expect(cards).toHaveCount(3);
  expect(second).toContain("ここは分かりにくいです。");
  // 聞き直して、文字を 直せる
  const heard = cards.filter({ hasText: "1." }).last().getByTestId("memo-heard");
  await heard.fill("字が 小さいです。右の ボタンです。");
  await heard.blur();
  const third = await save();
  expect(third).toContain("右の ボタンです。");
  // もう 文字に した 声は 送らない
  expect(gemini.used).toHaveLength(2);
});

test("機内の Wi-Fi の ように 返事が 来ない 所でも、2回目からは 待たずに 開く。字の メモと 場面の 一覧が 使える", async ({
  page,
}) => {
  test.setTimeout(6 * 60_000);
  await login(page, true);
  await page.goto(`${HOME}admin/offline`);
  await page.getByTestId("offline-start").click();
  await expect(page.getByTestId("offline-ready")).toBeVisible({ timeout: 180_000 });
  // 出発の 前の 確かめ: たりない 所だけ 教える
  const result = page.getByTestId("preflight-result");
  const bad = async () => ((await result.getAttribute("data-bad")) ?? "").split(",");
  await page.getByTestId("preflight-start").click();
  await expect(result).toBeVisible({ timeout: 30_000 });
  expect(await bad()).toContain("memo");
  await page.getByTestId("offline-memo-switch").click();
  await page.getByTestId("preflight-start").click();
  await expect(result).toBeVisible({ timeout: 30_000 });
  for (const id of ["files", "fresh", "pass", "memo", "mic", "picture"])
    expect(await bad()).not.toContain(id);
  await page.screenshot({ path: "e2e-screens/offline-preflight.png" });

  await server!.stop();
  server = null;
  const silent = await silentNet();
  try {
    const opened = async () => {
      const from = Date.now();
      await page.goto(HOME);
      await expect(page.getByTestId("title-start")).toBeEnabled({ timeout: 40_000 });
      return Date.now() - from;
    };
    await opened();
    expect(await opened()).toBeLessThan(4500);

    // 大きい ボタンを 字の メモに する。絵に 印を 付けて、ことばを 押すだけで 残る
    await menu(page, "tmemo-write");
    await page.getByTestId("tmemo-sheet-close").click();
    await page.getByTestId("tmemo-main").click();
    const mark = page.getByTestId("tmemo-mark");
    await expect(mark).toBeVisible({ timeout: 40_000 });
    await mark.click({ position: { x: 40, y: 40 } });
    await expect(mark).toHaveAttribute("data-lines", "1");
    await page.getByTestId("tmemo-q1").click();
    await page.screenshot({ path: "e2e-screens/offline-memo-write.png" });
    await page.getByTestId("tmemo-text-save").click();
    await expect(page.getByTestId("tmemo-saved")).toBeVisible();

    // 端末の 音声入力: キーを 押さずに 字だけが 入る。とちゅうの 文は 入れかわる
    await page.getByTestId("tmemo-main").click();
    const area = page.getByTestId("tmemo-text");
    await expect(area).toBeFocused({ timeout: 40_000 });
    const ime = await page.context().newCDPSession(page);
    for (const text of ["このぶぶん", "この 部分の 説明が", "この 部分の 説明が 長い です"])
      await ime.send("Input.imeSetComposition", {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      });
    await ime.send("Input.insertText", { text: "この 部分の 説明が 長い です" });
    await expect(area).toHaveValue("この 部分の 説明が 長い です");
    // 話した 文に ある ことばは、ことばの ボタンと まざらない
    await expect(page.getByTestId("tmemo-q4")).toHaveAttribute("aria-pressed", "false");
    await page.getByTestId("tmemo-q1").click();
    await page.getByTestId("tmemo-q4").click();
    await page.getByTestId("tmemo-q4").click();
    await expect(area).toHaveValue("この 部分の 説明が 長い です");
    await page.screenshot({ path: "e2e-screens/offline-memo-dictate.png" });
    // 外を 押して とじても 残る
    await page.getByTestId("tmemo-typing").click({ position: { x: 3, y: 3 } });
    await expect(page.getByTestId("tmemo-typing")).toBeHidden();
    const notes = () =>
      page.evaluate(() =>
        Object.values(
          JSON.parse(localStorage.getItem("nexmax-it-quest:test-memo-copy") ?? "{}") as Record<
            string,
            { note: string }
          >,
        ).map((m) => m.note),
      );
    expect(await notes()).toContain("字が 小さい この 部分の 説明が 長い です");
    // 書いて いる とちゅうで アプリが 止まっても、そこまでは 残る
    await page.getByTestId("tmemo-main").click();
    await expect(area).toBeFocused({ timeout: 40_000 });
    await ime.send("Input.insertText", { text: "とちゅうの 文" });
    await expect.poll(notes).toContain("とちゅうの 文");
    await page.reload();

    // 場面の 一覧から 開く。さいごまで 進めた 場面には しるしが 付く
    await menu(page, "tmemo-to-scenes");
    await page.getByTestId("tmemo-stage-denwa").click();
    await page.locator("[data-testid^=tmemo-open-denwa-]").first().click();
    await expect(page.getByTestId("world")).toBeVisible({ timeout: 60_000 });
    const first = new URL(page.url()).searchParams.get("from")!;
    await expect(async () => {
      if (await page.getByTestId("tmemo-fast").isVisible())
        await page.getByTestId("tmemo-fast").click({ timeout: 2000 });
      const seen = await page.evaluate(
        () => localStorage.getItem("nexmax-it-quest:test-seen") ?? "",
      );
      expect(seen).toContain(`denwa/${first}`);
    }).toPass({ timeout: 120_000, intervals: [200] });
    await menu(page, "tmemo-to-scenes");
    await expect(page.getByTestId(`tmemo-seen-denwa-${first}`)).toBeChecked();
    await page.screenshot({ path: "e2e-screens/offline-scenes.png" });

    // 端末の 空きが 少なくて ブラウザが 消した ときも、メモの 文は もどり、消えた ことが 分かる
    await page.evaluate(async () => {
      await caches.delete("nexmax-offline-v1");
      const db = await new Promise<IDBDatabase>((ok, ng) => {
        const r = indexedDB.open("nexmax-it-quest-test", 1);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => ng(r.error);
      });
      const tx = db.transaction(["memos", "files", "state"], "readwrite");
      for (const s of ["memos", "files", "state"]) tx.objectStore(s).clear();
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    });
  } finally {
    await silent();
  }
  server = await startOfflineServer({ dir, port: PORT, base: BASE });
  await page.goto(`${HOME}admin/offline`);
  await expect(page.getByTestId("offline-lost")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("memo-lost")).toHaveCount(3, { timeout: 30_000 });
  await expect(page.getByTestId("memo-note").last()).toHaveValue("字が 小さい");
});

test("準備を 続けながら ほかの 画面へ 進めて、ネットが 切れても 読み直しても 続きから 入る", async ({
  page,
}) => {
  test.setTimeout(8 * 60_000);
  await login(page, true);
  await page.goto(`${HOME}admin/offline`);
  const chip = page.getByTestId("prepare-chip");
  const pct = async () => Number((await chip.innerText()).replace("%", ""));
  server!.slow.ms = 25;
  await page.getByTestId("offline-start").click();
  await expect(page.getByTestId("offline-working")).toHaveAttribute("data-step", "working");
  // 準備の 画面では、小さい 丸は 出さない
  await expect(chip).toHaveCount(0);

  // アプリの 中で ステージの 画面へ（読み直さない）: 続いて いる
  await page.getByTestId("offline-play").click();
  await expect(chip).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: "e2e-screens/offline-chip-stages.png" });
  const first = await pct();
  await expect.poll(pct, { timeout: 60_000 }).toBeGreaterThan(first);

  // 押すと 進み具合が 開く
  await chip.click();
  await expect(page.getByTestId("prepare-sheet").getByTestId("offline-working")).toBeVisible();
  await page.screenshot({ path: "e2e-screens/offline-chip-open.png" });
  await page.getByTestId("prepare-sheet-close").click();

  // ネットが 切れた → 待つ → もどったら、押さなくても 続きから
  await server!.stop();
  server = null;
  await expect(chip).toHaveAttribute("data-step", "waiting", { timeout: 60_000 });
  const stopped = await pct();
  server = await startOfflineServer({ dir, port: PORT, base: BASE });
  server.slow.ms = 25;
  await expect(chip).toHaveAttribute("data-step", "working", { timeout: 60_000 });
  await expect.poll(pct, { timeout: 60_000 }).toBeGreaterThanOrEqual(stopped);

  // 読み直して 場面を 開いても、続きから 始まる。遊んで いる 間に 終わる
  await page.goto(`${HOME}stage/denwa`);
  await expect(page.getByTestId("world")).toBeVisible({ timeout: 60_000 });
  await expect(chip).toBeVisible({ timeout: 30_000 });
  await expect.poll(pct, { timeout: 30_000 }).toBeGreaterThanOrEqual(stopped);
  await page.screenshot({ path: "e2e-screens/offline-chip-stage.png" });
  server.slow.ms = 0;
  await expect(page.getByTestId("prepare-note")).toHaveAttribute("data-note", "ready", {
    timeout: 240_000,
  });
  await page.screenshot({ path: "e2e-screens/offline-chip-ready.png" });
  await expect(chip).toHaveCount(0);
  // 「準備できました」は 1回だけ
  await expect(page.getByTestId("prepare-note")).toHaveCount(0, { timeout: 20_000 });

  // そのまま ネットの 無い 所で 開ける
  await server.stop();
  server = null;
  await page.goto(HOME);
  await expect(page.getByTestId("title-start")).toBeEnabled({ timeout: 30_000 });
  await page.goto(`${HOME}admin/offline`);
  await expect(page.getByTestId("offline-ready")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("prepare-note")).toHaveCount(0);
});

test("端末の 記録が 読めなく なっても・消えても、入れた 分は 取り直さない", async ({ page }) => {
  test.setTimeout(6 * 60_000);
  // iPad の まね: 別の アプリから もどると、開いて いた IndexedDB が 使えなく なる ことが ある
  await page.addInitScript(() => {
    const w = window as unknown as { __cutDb: () => void };
    const old = new WeakSet<IDBDatabase>();
    const seen = new Set<IDBDatabase>();
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      if (old.has(this)) throw new DOMException("Connection lost", "UnknownError");
      seen.add(this);
      return real.apply(this, args);
    };
    w.__cutDb = () => seen.forEach((x) => old.add(x));
  });
  await login(page, true);
  await page.goto(`${HOME}admin/offline`);
  const bar = page.getByTestId("offline-working");
  const pct = async () => Number(/(\d+)%/.exec(await bar.innerText())?.[1] ?? 0);
  const times = () => {
    const n = new Map<string, number>();
    for (const x of server!.asked.filter((x) => x.includes("/audio/") && x.endsWith(".mp3")))
      n.set(x, (n.get(x) ?? 0) + 1);
    return [...n.values()].filter((x) => x > 1).length;
  };
  const cut = async () => {
    const asked = server!.asked;
    await server!.stop();
    await expect(bar).toHaveAttribute("data-step", "waiting", { timeout: 60_000 });
    server = await startOfflineServer({ dir, port: PORT, base: BASE });
    server.asked.push(...asked);
    server.slow.ms = 15;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(bar).toHaveAttribute("data-step", "working", { timeout: 30_000 });
  };
  server!.slow.ms = 15;
  await page.getByTestId("offline-start").click();
  await expect.poll(pct, { timeout: 90_000 }).toBeGreaterThan(20);
  await page.evaluate(() => (window as unknown as { __cutDb: () => void }).__cutDb());
  const before = await pct();
  await cut();
  await expect.poll(pct, { timeout: 30_000 }).toBeGreaterThanOrEqual(before);
  await expect.poll(pct, { timeout: 60_000 }).toBeGreaterThan(before + 5);
  // とちゅうで 切れた 物（同時に 8つ）だけは、もう一度 取る
  expect(times()).toBeLessThan(20);

  // 大きい 物は 分けて 取り、入った 分は 2回 取らない
  const range = server!.ranges.filter((x) => x.includes("opening.mp4"));
  expect(new Set(range).size).toBe(range.length);

  // 進み具合の 記録だけが 消えて、読み直した とき
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, ng) => {
      const r = indexedDB.open("nexmax-it-quest-test", 1);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ng(r.error);
    });
    const tx = db.transaction("state", "readwrite");
    tx.objectStore("state").clear();
    await new Promise((ok) => (tx.oncomplete = ok));
    db.close();
    // 2027-01-02 より 前の 版で 入れた 物には、中身の しるしが 書いて いない
    const cache = await caches.open("nexmax-offline-v1");
    for (const r of (await cache.keys()).slice(0, 1500)) {
      const old = (await cache.match(r))!;
      const type = old.headers.get("content-type")!;
      await cache.put(
        r,
        new Response(await old.arrayBuffer(), { headers: { "Content-Type": type } }),
      );
    }
    localStorage.removeItem("nexmax-it-quest:offline-got");
  });
  await page.reload();
  await expect.poll(pct, { timeout: 60_000 }).toBeGreaterThanOrEqual(before);
  server!.slow.ms = 0;
  await expect(page.getByTestId("offline-ready")).toBeVisible({ timeout: 180_000 });
  expect(times()).toBeLessThan(40);

  // 全部 入れた あと: 記録が 古い・消えた ときも、何も 取り直さない（押さなくても「準備できました」）
  const old = async (how: "idb" | "both" | "half") => {
    await page.evaluate(async (how) => {
      const db = await new Promise<IDBDatabase>((ok, ng) => {
        const r = indexedDB.open("nexmax-it-quest-test", 1);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => ng(r.error);
      });
      const tx = db.transaction("state", "readwrite");
      const s = tx.objectStore("state");
      if (how === "half") {
        const get = s.get("prepare");
        get.onsuccess = () => {
          const v = get.result as { have: Record<string, string> };
          const have = Object.fromEntries(Object.entries(v.have).slice(0, 9000));
          s.put({ version: null, doneAt: null, have }, "prepare");
        };
      } else s.clear();
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
      if (how !== "idb") await caches.delete("nexmax-offline-progress");
    }, how);
    const audio = () => server!.asked.filter((x) => x.includes("/audio/")).length;
    const was = audio();
    await page.reload();
    await expect(page.getByTestId("offline-ready")).toBeVisible({ timeout: 60_000 });
    expect(audio() - was).toBeLessThan(5);
  };
  await old("half");
  await old("idb");
  await old("both");

  // 新しい 版: ちがう 1つだけ 取る
  await page.evaluate(async () => {
    const cache = await caches.open("nexmax-offline-progress");
    const r = (await cache.keys())[0]!;
    const v = (await (await cache.match(r))!.json()) as {
      version: string;
      at: number;
      have: Record<string, string>;
    };
    v.version = "old";
    v.at = Date.now() + 1000;
    v.have["credits.txt"] = "old";
    await cache.put(r, new Response(JSON.stringify(v)));
  });
  await page.reload();
  await expect(page.getByTestId("offline-stale")).toBeVisible({ timeout: 30_000 });
  server!.asked.length = 0;
  await page.getByTestId("offline-start").click();
  await expect(page.getByTestId("offline-stale")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByTestId("offline-ready")).toBeVisible();
  expect(server!.asked.filter((x) => x.includes("/audio/"))).toEqual([]);

  // プライベートの タブ（Safari）では、入れる 前に 知らせる
  await page.addInitScript(() => {
    navigator.storage.getDirectory = () =>
      Promise.reject(new Error("The operation failed for an unknown transient reason."));
  });
  await page.reload();
  await expect(page.getByTestId("offline-private")).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: "e2e-screens/offline-private.png" });
});

test("「止める」を 押したら、読み直しても 自分では 始めない", async ({ page }) => {
  test.setTimeout(3 * 60_000);
  await login(page, true);
  await page.goto(`${HOME}admin/offline`);
  server!.slow.ms = 40;
  await page.getByTestId("offline-start").click();
  await page.getByTestId("offline-play").click();
  await page.getByTestId("prepare-chip").click({ timeout: 30_000 });
  await page.getByTestId("prepare-stop").click();
  await expect(page.getByTestId("prepare-chip")).toHaveCount(0);
  server!.slow.ms = 0;
  await page.goto(`${HOME}admin/offline`);
  await expect(page.getByTestId("offline-start")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("offline-working")).toHaveCount(0);
});

test("学生の 端末には、準備も メモの ボタンも 出ない。ネットが 無ければ いつもの とおり 開かない", async ({
  page,
}) => {
  test.setTimeout(3 * 60_000);
  await login(page, false);
  // 管理者だった 端末を 学生が 使っても、出ない
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:test-memo",
      JSON.stringify({ state: { on: true, x: 0.9, y: 0.4 }, version: 0 }),
    );
    localStorage.setItem(
      "nexmax-it-quest:offline-pass",
      JSON.stringify({
        id: "00000000-0000-4000-8000-000000000001",
        until: Date.now() + 86_400_000,
      }),
    );
  });
  // とちゅうで 止まった 準備の 印が 残って いても、学生の ときは 始めない
  await page.evaluate(() => localStorage.setItem("nexmax-it-quest:offline-go", "1"));
  await page.goto(HOME);
  await expect(page.getByTestId("title-start")).toBeEnabled({ timeout: 30_000 });
  await page.goto(`${HOME}admin/offline`);
  await expect(page.getByTestId("admin-denied")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("offline-prepare")).toHaveCount(0);
  await expect(page.getByTestId("tmemo")).toHaveCount(0);
  expect(await workers(page)).toBe(0);
  // 学生と 分かった ときに、管理者の 印は 消える
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("nexmax-it-quest:offline-pass")))
    .toBeNull();
  // 道具の プログラムも 読みこまない
  expect(server!.asked.filter((x) => /TestMemoTool|PrepareChip/.test(x))).toEqual([]);

  await server!.stop();
  server = null;
  await expect(page.goto(HOME)).rejects.toThrow();
});

test("つけっぱなしで 話すと 1件ずつ 一覧に 入り、ネットが 無ければ つながった ときに 入る。終わった メモは かくれる", async ({
  page,
  context,
}) => {
  test.setTimeout(6 * 60_000);
  interface Row {
    id: string;
    rev: number;
    state: string;
    reply: string;
    shots: string[] | null;
    memo: { heard: string; note: string; title?: string; want?: string; where: { url?: string } };
  }
  const rows = new Map<string, Row>();
  fixtureMemos.rows = rows;
  const gemini = await fakeGemini(context);
  const small = { summary: "ボタンが小さい", detail: "このボタンを大きくしてほしい" };
  const long = { summary: "説明が長い", detail: "電話の説明を短くしてほしい" };
  const color = { summary: "色が暗い", detail: "背景を明るくしてほしい" };
  gemini.answers.push("この ボタンは|小さいです。");
  gemini.talks.push(
    { say: "この ボタンは|小さいです。", points: [small] },
    { say: "いい|天気ですね。", points: [] },
    { say: "説明が 長いし、|色も 暗いです。", points: [long, color] },
  );

  await login(page, true);
  await page.evaluate(() => {
    const key = "nexmax-it-quest:settings";
    const s = JSON.parse(localStorage.getItem(key)!) as { state: Record<string, unknown> };
    s.state.geminiKey = "test-key";
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.goto(`${HOME}admin/offline`);
  await page.getByTestId("offline-memo-switch").click();
  await page.goto(`${HOME}stage/denwa`);
  await expect(page.getByTestId("world")).toBeVisible({ timeout: 60_000 });
  const main = page.getByTestId("tmemo-main");
  const list = () => [...rows.values()];

  const titles = () => list().map((r) => r.memo.title);

  // 1. ネットが ある: 1回 押して つけっぱなしで 話すと、1件ずつ 一覧に 入って 送られる
  gemini.steps = 1;
  await main.click();
  await expect(page.getByTestId("tmemo-live")).toContainText("このボタンは", { timeout: 30_000 });
  await page.screenshot({ path: "e2e-screens/offline-memo-live.png" });
  gemini.steps = 1;
  await expect(page.getByTestId("tmemo-words")).toHaveText(small.summary, { timeout: 20_000 });
  await page.screenshot({ path: "e2e-screens/offline-memo-words.png" });
  gemini.steps = Infinity;
  await expect
    .poll(titles, { timeout: 60_000 })
    .toEqual([small.summary, long.summary, color.summary]);
  await expect(page.getByTestId("tmemo-count")).toContainText("3");
  await page.screenshot({ path: "e2e-screens/offline-memo-on.png" });
  // 止めて いないのに 送られて いる。話した 言葉・絵・そのまま 開ける 住所も ある
  await expect(page.getByTestId("tmemo")).toHaveAttribute("data-step", "recording");
  await expect
    .poll(() => list().map((r) => r.memo.heard), { timeout: 30_000 })
    .toEqual([
      "このボタンは小さいです。",
      "説明が長いし、色も暗いです。",
      "説明が長いし、色も暗いです。",
    ]);
  const [one] = list();
  expect(one!.memo.want).toBe(small.detail);
  expect(one!.memo.where.url).toMatch(
    /^http:\/\/localhost:\d+\/nexmax_it_quest\/stage\/denwa\?from=\w+/,
  );
  await expect.poll(() => list()[0]?.shots?.length, { timeout: 30_000 }).toBe(1);
  expect(gemini.used[0]).toMatchObject({ list: true });
  expect(gemini.used[0]!.pictures).toBeGreaterThan(0);

  // つけた ままでも、ほかの ボタンと 場面の 開き直しが できる。つなぎが 切れても、自分で つなぎ直す
  await page.getByTestId("tmemo-menu").click();
  await page.getByTestId("tmemo-again").click();
  await expect(page.getByTestId("world")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("tmemo")).toHaveAttribute("data-step", "recording", {
    timeout: 30_000,
  });
  await expect.poll(() => gemini.used.length, { timeout: 30_000 }).toBe(2);
  await expect.poll(() => gemini.used[1]!.seconds, { timeout: 30_000 }).toBeGreaterThan(1);
  gemini.cut();
  await expect.poll(() => gemini.used.length, { timeout: 30_000 }).toBe(3);
  await expect.poll(() => gemini.used[2]!.seconds, { timeout: 30_000 }).toBeGreaterThan(1);
  await main.click();
  await expect(page.getByTestId("tmemo")).toHaveAttribute("data-step", "idle");
  // 切れた 分は 録音から 聞き直す。何も 話して いない 録音は、一覧にも 端末にも 残らない
  const tapes = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((ok) => {
        const r = indexedDB.open("nexmax-it-quest-test", 1);
        r.onsuccess = () => ok(r.result);
      });
      const q = db.transaction("memos").objectStore("memos").getAll();
      await new Promise((ok) => (q.onsuccess = ok));
      db.close();
      const all = q.result as { split?: boolean; auto?: boolean; open: boolean; shots: [] }[];
      return all
        .filter((m) => m.auto || m.split)
        .map((m) => [Boolean(m.split), m.open, m.shots.length]);
    });
  await expect.poll(tapes, { timeout: 60_000 }).toEqual([[true, false, 0]]);

  // 2. ネットが 無い: 同じ 押し方で 残る。つながったら、何も 押さなくても 一覧に 入って 送られる
  const before = rows.size;
  await context.setOffline(true);
  await main.click();
  await expect(page.getByTestId("tmemo-clock")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(2500);
  await main.click();
  await expect(page.getByTestId("tmemo-wait")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(4000);
  expect(rows.size).toBe(before);
  const plane = { summary: "文字がうすい", detail: "機内では文字がうすくて読めない" };
  gemini.talks.push({ say: "機内で|話した文です。", points: [plane] });
  await context.setOffline(false);
  await expect.poll(titles, { timeout: 90_000 }).toContain(plane.summary);
  await expect
    .poll(() => list().find((r) => r.memo.title === plane.summary)?.memo.heard, { timeout: 30_000 })
    .toBe("機内で話した文です。");
  expect(titles().filter(Boolean)).toHaveLength(4);

  // 3. 窓の 中でも 話して 書ける。すぐ 直せる
  await page.getByTestId("tmemo-menu").click();
  await page.getByTestId("tmemo-type").click();
  const area = page.getByTestId("tmemo-text");
  await area.fill("ここ。");
  // 文字に する Live に つながらない ときは、会話と 同じ Live で できる
  gemini.noWriter = true;
  await page.getByTestId("tmemo-talk").click();
  await expect(area).toHaveValue("ここ。 このボタンは", { timeout: 30_000 });
  await page.screenshot({ path: "e2e-screens/offline-memo-talk.png" });
  await page.getByTestId("tmemo-talk").click();
  await expect(area).toHaveValue("ここ。 このボタンは小さいです。", { timeout: 20_000 });
  await page.getByTestId("tmemo-text-save").click();
  await page.getByTestId("tmemo-fix").click();
  await area.fill("ここの 字が 小さいです。");
  await page.getByTestId("tmemo-text-save").click();
  await expect
    .poll(() => list().map((r) => r.memo.note), { timeout: 30_000 })
    .toContain("ここの 字が 小さいです。");

  expect(gemini.used.at(-1)!.model).not.toContain("transcribe");
  expect(gemini.other).toBe(0);

  // 一覧は いまの 画面の 上に 出る（場面は そのまま。直す・絵を 見る・しまう が できる）
  const url = page.url();
  await page.getByTestId("tmemo-menu").click();
  await page.getByTestId("tmemo-list").click();
  const pane = page.getByTestId("tmemo-listing");
  await expect(pane.getByTestId("memo-card")).toHaveCount(5);
  await pane.getByTestId("memo-card").last().scrollIntoViewIfNeeded();
  await pane.getByTestId("memo-card").last().getByTestId("memo-shot").first().click();
  await expect(page.getByTestId("memo-big")).toBeVisible();
  await page.getByTestId("memo-big").click();
  await expect(page.getByTestId("memo-big")).toHaveCount(0);
  // いちばん 下まで 送っても「とじる」は 見えて いる
  await expect(page.getByTestId("tmemo-listing-close")).toBeInViewport();
  await expect(pane.getByTestId("offline-export")).toHaveCount(0);
  await pane.getByTestId("memo-card").first().scrollIntoViewIfNeeded();
  await expect(pane.getByTestId("memo-card").first()).toHaveAttribute("data-shots", "1", {
    timeout: 20_000,
  });
  await page.screenshot({ path: "e2e-screens/offline-memo-pane.png" });
  await page.getByTestId("tmemo-listing-close").click();
  await expect(pane).toHaveCount(0);
  expect(page.url()).toBe(url);
  await expect(page.getByTestId("world")).toBeVisible();
  expect(context.pages()).toHaveLength(1);

  // 4. 直した 人が「終わった」に すると、一覧から かくれる
  const first = list()[0]!;
  rows.set(first.id, {
    ...first,
    state: "done",
    reply: "大きくしました",
    shots: null,
    rev: Date.now(),
  });
  await page.goto(`${HOME}admin/offline`);
  const cards = page.getByTestId("memo-card");
  await expect(cards).toHaveCount(4, { timeout: 30_000 });
  await expect(page.getByTestId("memo-sync")).toHaveAttribute("data-step", "ok", {
    timeout: 30_000,
  });
  await page.getByTestId("offline-memos").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "e2e-screens/offline-memo-list.png" });
  await page.getByTestId("memo-tab-done").click();
  await expect(page.getByTestId("memo-reply")).toContainText("大きくしました");

  // 5. やらない メモは 1回で 消える。すぐ もどせる
  await page.getByTestId("memo-tab-todo").click();
  await cards.first().getByTestId("memo-drop").click();
  await expect(cards).toHaveCount(3);
  await page.getByTestId("memo-moved-back").click();
  await expect(cards).toHaveCount(4);
  // 分けた あとの 録音の もとも、DB では「やらない」に なって いる
  const goneCount = () => list().filter((r) => r.state === "gone").length;
  const wasGone = goneCount();
  await cards.first().getByTestId("memo-drop").click();
  await expect.poll(goneCount, { timeout: 30_000 }).toBe(wasGone + 1);
  expect(list().filter((r) => r.state === "gone" && r.shots)).toEqual([]);

  // 6. ほかの 端末（何も 入って いない）でも、同じ 一覧と 絵が 見える
  await page.evaluate(async () => {
    localStorage.removeItem("nexmax-it-quest:test-memo-copy");
    const db = await new Promise<IDBDatabase>((ok, ng) => {
      const r = indexedDB.open("nexmax-it-quest-test", 1);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ng(r.error);
    });
    const tx = db.transaction(["memos", "files"], "readwrite");
    for (const s of ["memos", "files"]) tx.objectStore(s).clear();
    await new Promise((ok) => (tx.oncomplete = ok));
    db.close();
  });
  await page.reload();
  await expect(cards).toHaveCount(3, { timeout: 30_000 });
  await cards.first().scrollIntoViewIfNeeded();
  await expect(cards.first()).toHaveAttribute("data-shots", "1", { timeout: 20_000 });
});

test("画面共有の レビューは、設定の キーを 使い、見つけた 物は メモと 同じ 一覧に 入る。ほかの タブの 住所も 残る", async ({
  page,
  context,
}) => {
  test.setTimeout(3 * 60_000);
  await login(page, true);
  await page.evaluate(() => {
    const key = "nexmax-it-quest:settings";
    const s = JSON.parse(localStorage.getItem(key)!) as { state: Record<string, unknown> };
    s.state.geminiKey = "test-key";
    localStorage.setItem(key, JSON.stringify(s));
    localStorage.setItem(
      "nexmax_live_review_items_v1",
      JSON.stringify([
        {
          id: "1790000000000-abcde",
          time: "10:00:00",
          screen: "前の画面",
          summary: "前に見つけた物",
          detail: "",
          priority: "高",
          screenshot: null,
        },
      ]),
    );
  });
  await page.goto(`${HOME}admin/offline`);
  await page.getByTestId("offline-memo-switch").click();
  const game = await context.newPage();
  await game.goto(`${HOME}stage/denwa`);
  await expect(game.getByTestId("world")).toBeVisible({ timeout: 60_000 });

  // 3D で いそがしい タブは 返事が おそい。一覧には すぐ 出て、住所は あとから 入る
  await game.evaluate(() => {
    window.setTimeout(() => {
      const from = Date.now();
      while (Date.now() - from < 10_000);
    }, 0);
  });
  await page.goto(`${HOME}admin/live-review`);
  const frame = page.frameLocator('[data-testid="admin-live-review-frame"]');
  await expect(frame.locator("#startStopBtn")).toBeVisible({ timeout: 30_000 });
  // キーの 欄と、道具の 中の 一覧は 出さない
  await expect(frame.locator("#apiKeyInput")).toBeHidden();
  await expect(frame.locator("#issuesList")).toBeHidden();
  const cards = page.getByTestId("memo-card");
  await expect(cards).toHaveCount(1);
  await frame.locator("#manualMemoBtn").click();
  await expect(cards).toHaveCount(2);
  await expect(cards.first().getByTestId("memo-url")).toHaveText(/\/stage\/denwa\?from=\w+/, {
    timeout: 60_000,
  });
  await expect(cards.last().getByTestId("memo-title")).toHaveValue("前に見つけた物");
  await page.screenshot({ path: "e2e-screens/live-review.png" });
  // もう一度 開いても、前の 物は 2つに ならない
  await page.reload();
  await expect(frame.locator("#startStopBtn")).toBeVisible({ timeout: 30_000 });
  await expect(cards).toHaveCount(2);
});

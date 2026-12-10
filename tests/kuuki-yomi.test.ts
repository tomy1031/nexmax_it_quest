import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  isKuukiDoneMessage,
  KUUKI_DONE_TYPE,
  KUUKI_LINK_ID,
  KUUKI_STORAGE_KEY,
  kuukiDone,
  markKuukiDone,
} from "@/lib/library-kuuki";
import { GATE_ASK_TYPE, GATE_OPEN_TYPE } from "@/lib/library-gate";

/**
 * ライブラリの 空気読みゲーム（public/tools/kuuki-yomi/。academy から そのまま 写した もの）を 機械で 見る。
 * academy の tests/kuuki_yomi_tool.test.ts と 同じ 考え方。写し直した ゲームで 名前が 変わると、
 * 「ぜんぶ 遊んだ」の 合図だけが 黙って 届かなく なるので、ここで 止める。
 */

const DIR = join("public", "tools", "kuuki-yomi");
const read = (...path: string[]) => readFileSync(join(DIR, ...path), "utf8");
const jsFiles = readdirSync(join(DIR, "js"), { recursive: true })
  .map(String)
  .filter((name) => name.endsWith(".js"))
  .map((name) => join("js", name));

describe("写した ゲームの 形", () => {
  const html = read("index.html");

  it("index.html が 読みこむ ファイルは 相対の 道で、ぜんぶ ある（GitHub Pages の 頭の 下でも 開ける）", () => {
    const local = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
      .map((m) => m[1]!)
      .filter((url) => !url.startsWith("https://"));
    expect(local.length).toBeGreaterThan(40);
    for (const url of local) {
      expect(url.startsWith("/"), url).toBe(false);
      expect(existsSync(join(DIR, url)), url).toBe(true);
    }
  });

  it("CSS・JS も / で 始まる 道を 読まない", () => {
    for (const file of [...jsFiles, "css/app.css", "css/tokens.css", "css/print.css"]) {
      const text = read(file);
      expect(text, file).not.toMatch(/url\(\s*["']?\/(?!\/)/);
      expect(text, file).not.toMatch(/fetch\(\s*["']\//);
    }
  });

  it("合図の 1行は main.js の あと（ゲームが 組み上がって から 包む）", () => {
    const main = html.indexOf('<script src="js/main.js"></script>');
    const bridge = html.indexOf('<script src="nexmax-bridge.js"></script>');
    expect(main).toBeGreaterThan(0);
    expect(bridge).toBeGreaterThan(main);
  });

  it("足した ものは 見張りの 1行だけ（<meta charset> の 次。ほかの 読みこみより 先）", () => {
    const tag = '<script src="nexmax-gate.js"></script>';
    expect(html.split(tag)).toHaveLength(2);
    const firstScript = html.indexOf("<script");
    expect(firstScript).toBe(html.indexOf(tag));
    expect(html.indexOf(tag)).toBeGreaterThan(html.indexOf('<meta charset="utf-8">'));
    expect(html.indexOf(tag)).toBeLessThan(html.indexOf("<link"));
    // 1行を 抜くと academy の index.html と 同じ（指紋は 写した ときに SOURCE.json へ 残した もの）
    const stripped = html
      .split("\n")
      .filter((line) => line.trim() !== tag)
      .join("\n");
    const source = JSON.parse(read("SOURCE.json")) as { academy: { indexSha256: string } };
    expect(createHash("sha256").update(stripped).digest("hex")).toBe(source.academy.indexSha256);
  });

  it("どの 版を 写したかが SOURCE.json に ある（ゲームの 版と academy の 版）", () => {
    const source = JSON.parse(read("SOURCE.json")) as {
      commit: string;
      academy: { commit: string };
    };
    expect(source.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(source.academy.commit).toMatch(/^[0-9a-f]{40}$/);
  });

  it("「タイ」という 国名が 無い（タイトル・タイミング は 通す。ルール7）", () => {
    const country = /(?<![ァ-ヶー])タイ(?![ァ-ヶー])|Thailand|Thai\b/;
    for (const file of ["index.html", ...jsFiles])
      expect(country.test(read(file)), file).toBe(false);
  });

  it("絵の ファイルを 置かない（写真を 入れない。埋めた 絵は sync_kuuki_yomi.mjs が 見る）", () => {
    const all = readdirSync(DIR, { recursive: true }).map(String);
    expect(all.filter((f) => /\.(png|jpe?g|webp|gif|avif)$/i.test(f))).toEqual([]);
  });
});

describe("合図が 頼る ゲームの 名前", () => {
  it("1つの 場面の 記録は KY.store.recordBest を その場で 呼ぶ（包めば 数えられる）", () => {
    expect(read("js", "ui", "play.js")).toContain("KY.store.recordBest(");
    expect(read("js", "core", "storage.js")).toMatch(/KY\.store = \{[^}]*recordBest/);
  });

  it("UI.progress が 遊んだ 数と 全部の 数を 返す", () => {
    const common = read("js", "ui", "common.js");
    expect(common).toMatch(/UI\.progress = function/);
    expect(common).toMatch(/return \{[^}]*\bids\b[^}]*\bplayed\b/);
  });

  it("合図は この 画面が 待つ 形（種類と id）で、同じ 置き場あてに 送る", () => {
    const bridge = read("nexmax-bridge.js");
    expect(bridge).toContain(`var LINK_ID = "${KUUKI_LINK_ID}"`);
    expect(bridge).toContain(`type: "${KUUKI_DONE_TYPE}"`);
    expect(bridge).toContain("root.location.origin");
  });

  it("e2e が 使う 名前（最初の 場面の 赤い 人・はじめの ボタン）が ある", () => {
    expect(read("js", "stages", "ch1.js")).toContain("label: 'You (tap to greet)'");
    expect(read("js", "ui", "title.js")).toContain('id="t-start"');
  });
});

describe("合図を 動かして みる（nexmax-bridge.js）", () => {
  const BRIDGE = read("nexmax-bridge.js");
  const ORIGIN = "https://quest.example";

  function run({ played, total }: { played: number; total: number }) {
    const ids = Array.from({ length: total }, (_, i) => `id${i}`);
    const best: Record<string, string> = {};
    for (const id of ids.slice(0, played)) best[id] = "ok";
    const posted: { data: unknown; origin: string }[] = [];
    const KY = {
      store: {
        recordBest(id: string, grade: string) {
          best[id] = grade;
        },
      },
      ui: { progress: () => ({ ids, played: ids.filter((id) => best[id]).length }) },
    };
    const win: Record<string, unknown> = { KY, location: { origin: ORIGIN } };
    win.parent = { postMessage: (data: unknown, origin: string) => posted.push({ data, origin }) };
    new Function("window", BRIDGE)(win);
    return { KY, ids, posted };
  }

  it("最後の 1つを 遊んだ ときに 1回だけ 送り、この 画面が「ぜんぶ 遊んだ」と 読む", () => {
    const { KY, ids, posted } = run({ played: 49, total: 50 });
    expect(posted).toHaveLength(0);
    KY.store.recordBest(ids[49]!, "great");
    KY.store.recordBest(ids[0]!, "great");
    expect(posted).toHaveLength(1);
    const source = {} as MessageEventSource;
    const [{ data, origin }] = posted as [{ data: unknown; origin: string }];
    expect(origin).toBe(ORIGIN);
    expect(isKuukiDoneMessage({ origin, data, source }, { origin: ORIGIN, source })).toBe(true);
  });
});

describe("見張りを 動かして みる（nexmax-gate.js）", () => {
  const GATE = read("nexmax-gate.js");
  const ORIGIN = "https://quest.example";
  const GAME = `${ORIGIN}/nexmax_it_quest/tools/kuuki-yomi/index.html`;

  /** 見張りを にせの 窓で 動かす。mode: top（URL を 直に 開いた）・frame（アプリの iframe）・foreign（よその iframe）。 */
  function run(mode: "top" | "frame" | "foreign") {
    const replaced: string[] = [];
    const appReplaced: string[] = [];
    const asked: unknown[] = [];
    const timers: (() => void)[] = [];
    let listener: ((e: { source: unknown; origin: string; data: unknown }) => void) | null = null;
    const loc = (href: string, sink = replaced) => ({
      href,
      origin: new URL(href).origin,
      replace: (url: string) => sink.push(url),
    });
    const docEl = { style: {} as Record<string, string>, innerHTML: "game" };
    const win: Record<string, unknown> = {
      location: loc(GAME),
      document: { documentElement: docEl },
      addEventListener: (_: string, fn: typeof listener) => (listener = fn),
      setTimeout: (fn: () => void) => timers.push(fn),
      stop: () => undefined,
    };
    const app = {
      location:
        mode === "foreign"
          ? {
              get origin(): string {
                throw new Error("cross-origin");
              },
            }
          : loc(`${ORIGIN}/nexmax_it_quest/library`, appReplaced),
      postMessage: (data: unknown) => asked.push(data),
    };
    win.top = mode === "top" ? win : app;
    win.parent = mode === "top" ? win : app;
    new Function("window", GATE)(win);
    const tick = (n: number) => {
      for (let i = 0; i < n && timers.length; i += 1) timers.shift()!();
    };
    const open = () => listener?.({ source: app, origin: ORIGIN, data: { type: GATE_OPEN_TYPE } });
    return { replaced, appReplaced, asked, tick, open, docEl };
  }

  it("URL を 直に 開くと、すぐ ライブラリへ 置きかえる（置き場の 頭の 下でも）", () => {
    const { replaced } = run("top");
    expect(replaced).toEqual([`${ORIGIN}/nexmax_it_quest/library`]);
  });

  it("アプリの iframe で「どうぞ」が 来れば そのまま 遊べる", () => {
    const { replaced, appReplaced, asked, tick, open } = run("frame");
    expect(asked[0]).toEqual({ type: GATE_ASK_TYPE });
    open();
    tick(10);
    expect([...replaced, ...appReplaced]).toEqual([]);
  });

  it("「どうぞ」が 1.5秒 来なければ、アプリの 窓ごと ライブラリへ", () => {
    const { replaced, appReplaced, asked, tick } = run("frame");
    tick(10);
    expect(asked.length).toBeGreaterThan(1);
    // 置きかえたのは いちばん 上の 窓（アプリ）。ゲームの iframe の 中に アプリを 開かない
    expect(appReplaced).toEqual([`${ORIGIN}/nexmax_it_quest/library`]);
    expect(replaced).toEqual([]);
  });

  it("よその 置き場の iframe では 中身を 消す", () => {
    const { replaced, docEl } = run("foreign");
    expect(replaced).toEqual([]);
    expect(docEl.innerHTML).toBe("");
  });
});

describe("ライブラリの 記録（src/lib/library-kuuki.ts）", () => {
  const source = {} as MessageEventSource;
  const good = { type: KUUKI_DONE_TYPE, id: KUUKI_LINK_ID };
  const me = { origin: "https://quest.example", source };

  beforeEach(() => {
    const store = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    } as Storage;
  });
  afterEach(() => {
    // @ts-expect-error テストで 置いた ものを 消す
    delete globalThis.localStorage;
  });

  it("ほかの 置き場・ほかの 窓・ほかの 合図は 受けない", () => {
    expect(isKuukiDoneMessage({ ...me, data: good }, me)).toBe(true);
    expect(isKuukiDoneMessage({ ...me, origin: "https://evil.example", data: good }, me)).toBe(
      false,
    );
    expect(isKuukiDoneMessage({ ...me, source: {} as MessageEventSource, data: good }, me)).toBe(
      false,
    );
    expect(isKuukiDoneMessage({ ...me, data: { ...good, id: "other" } }, me)).toBe(false);
    expect(isKuukiDoneMessage({ ...me, data: "nexmax:link-done" }, me)).toBe(false);
  });

  it("残すと kuukiDone() が true に なり、最初の 日時の まま", () => {
    expect(kuukiDone()).toBe(false);
    markKuukiDone(new Date("2026-12-10T00:00:00Z"));
    markKuukiDone(new Date("2027-01-01T00:00:00Z"));
    expect(kuukiDone()).toBe(true);
    expect(JSON.parse(localStorage.getItem(KUUKI_STORAGE_KEY)!)).toEqual({
      doneAt: "2026-12-10T00:00:00.000Z",
    });
  });
});

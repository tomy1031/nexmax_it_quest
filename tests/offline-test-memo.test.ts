import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { checkPass, PASS_DAYS } from "@/lib/offline/pass";
import { missingFiles } from "@/lib/offline/prepare";
import { safeLoginDestination } from "@/lib/login-return";
import { memoMarkdown } from "@/lib/test-memo/export";
import { findById, pickTexts } from "@/lib/test-memo/inside";
import type { Memo } from "@/lib/test-memo/memo";
import { rangeHas } from "@/lib/test-memo/picture";
import { nextSection, skipTarget } from "@/lib/test-memo/skip";
import { readTranscript } from "@/lib/test-memo/transcribe";
import { crc32, makeZip } from "@/lib/test-memo/zip";
import { canAskAi, logAi, testMode, useAiLog } from "@/lib/test-mode";
import { waits } from "@/stages/play-store";

const DAY = 86_400_000;

describe("ネットの 無い 所で 開いて よい 印", () => {
  const now = 1_800_000_000_000;
  it("同じ 人の ログインが 残って いて、14日 以内なら 使える", () => {
    const p = { id: "a", until: now + PASS_DAYS * DAY };
    expect(checkPass(p, "a", now)).toEqual(p);
    expect(checkPass(p, "a", now + 13 * DAY)).toEqual(p);
  });
  it("切れた 物・ちがう 人・ログインして いない 人・書きかえた 長い 物は 使えない", () => {
    const p = { id: "a", until: now + PASS_DAYS * DAY };
    expect(checkPass(p, "a", now + 15 * DAY)).toBeNull();
    expect(checkPass(p, "b", now)).toBeNull();
    expect(checkPass(p, null, now)).toBeNull();
    expect(checkPass({ id: "a", until: now + 400 * DAY }, "a", now)).toBeNull();
    for (const bad of [null, {}, { id: "", until: now + 1 }, { id: "a" }, "a"])
      expect(checkPass(bad, "a", now)).toBeNull();
  });
});

it("準備は、まだ 無い 物と 変わった 物だけを 取る", () => {
  const list = {
    version: "v",
    files: [
      ["a", 1, "1"],
      ["b", 2, "2"],
      ["c", 3, "3"],
    ] as [string, number, string][],
  };
  expect(missingFiles(list, { a: "1", b: "old" }).map((f) => f[0])).toEqual(["b", "c"]);
});

it("ログインの あと、オフラインの 準備の 画面へ もどれる", () => {
  expect(safeLoginDestination("/admin/offline")).toEqual({
    path: "/admin/offline",
    kind: "teacher",
  });
});

describe("zip", () => {
  it("crc32 が 合う", () => {
    expect(crc32(new TextEncoder().encode("123456789")) >>> 0).toBe(0xcbf43926);
  });
  it("入れた 名前と 中身が そのまま 読める", async () => {
    const blob = await makeZip([
      { name: "review.md", data: "# メモ" },
      { name: "voice/001.webm", data: new Blob([new Uint8Array([1, 2, 3])]) },
    ]);
    const raw = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(raw.buffer);
    const end = raw.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    let at = view.getUint32(end + 16, true);
    const got: Record<string, Uint8Array> = {};
    for (let i = 0; i < 2; i += 1) {
      expect(view.getUint32(at, true)).toBe(0x02014b50);
      const size = view.getUint32(at + 24, true);
      const nameLen = view.getUint16(at + 28, true);
      const local = view.getUint32(at + 42, true);
      const name = new TextDecoder().decode(raw.subarray(at + 46, at + 46 + nameLen));
      const from = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      got[name] = raw.slice(from, from + size);
      expect(view.getUint32(at + 16, true)).toBe(crc32(got[name]!) >>> 0);
      at += 46 + nameLen;
    }
    expect(new TextDecoder().decode(got["review.md"])).toBe("# メモ");
    expect([...got["voice/001.webm"]!]).toEqual([1, 2, 3]);
  });
});

const memo = (v: Partial<Memo> = {}): Memo => ({
  id: "m",
  no: 3,
  at: Date.UTC(2027, 0, 4),
  where: {
    path: "/stage/mail",
    stageId: "mail",
    stage: "メール",
    sectionId: "s",
    section: "前に 見る",
    line: "こんにちは。",
  },
  screen: "画面の 文",
  ms: 1000,
  audioType: "audio/webm",
  shots: [],
  note: "",
  heard: "",
  points: [],
  priority: "mid",
  open: false,
  device: { ua: "", width: 1180, height: 820, dpr: 2, touch: true },
  app: "v1",
  settings: { quality: "low", textScale: 1, furigana: true },
  savedAt: null,
  ...v,
});

describe("まとめた 文", () => {
  it("文字に して いない 声の メモでも、場所・絵・声の ファイルが 分かる", () => {
    const md = memoMarkdown(memo(), { shots: ["shots/003-1.jpg"], voice: "voice/003.webm" });
    expect(md).toContain("/stage/mail?from=s");
    expect(md).toContain("こんにちは。");
    expect(md).toContain("![3-1](shots/003-1.jpg)");
    expect(md).toContain("voice/003.webm");
    expect(md).toContain("画面の 文");
  });
  it("直す 所が 2つ あれば、見出しを 2つに 分ける", () => {
    const p = { screen: "メール", detail: "大きく したい。", priority: "high" as const };
    const md = memoMarkdown(
      memo({
        points: [
          { ...p, summary: "字が 小さい" },
          { ...p, summary: "ボタンが 遠い" },
        ],
      }),
      { shots: [], voice: null },
    );
    expect(md.match(/^## 3-[12]\. /gm)).toHaveLength(2);
    expect(md).toContain("字が 小さい");
  });
});

it("文字に した 答えは、形が ちがえば 使わない・わからない 優先度は 中に する", () => {
  expect(readTranscript("x")).toBeNull();
  expect(readTranscript('{"heard":1,"points":[]}')).toBeNull();
  expect(
    readTranscript(
      '{"heard":" はい ","points":[{"screen":"a","summary":"b","detail":"c","priority":"?"},{"summary":""}]}',
    ),
  ).toEqual({
    heard: "はい",
    points: [{ screen: "a", summary: "b", detail: "c", priority: "mid" }],
  });
});

it("使った 字の 形だけを 絵に 入れる", () => {
  const chars = new Set(["あ".codePointAt(0)!, "A".codePointAt(0)!]);
  expect(rangeHas("U+3040-309F", chars)).toBe(true);
  expect(rangeHas("U+4E00-4E7F, U+41", chars)).toBe(true);
  expect(rangeHas("U+4E00-4E7F", chars)).toBe(false);
  expect(rangeHas("", chars)).toBe(true);
});

describe("合格に して 進む", () => {
  const s = {
    panel: null,
    choice: null,
    waitingFor: null,
    wordPreview: null,
    wordCheck: null,
    tip: null,
  };
  afterEach(() => void (waits.next = null));
  it("いま 待って いる 物を 選ぶ", () => {
    expect(skipTarget(s)).toBeNull();
    expect(skipTarget({ ...s, waitingFor: "go" })).toBe("wait");
    expect(skipTarget({ ...s, panel: { id: "ticket" }, waitingFor: "go" })).toBe("panel");
    expect(skipTarget({ ...s, choice: { prompt: "", options: [] } })).toBe("choice");
    waits.next = () => undefined;
    expect(skipTarget(s)).toBe("next");
  });
  it("次の 場面を 出す（さいごの 場面では 出さない）", () => {
    const stage = JSON.parse(readFileSync("content/stages/mail.json", "utf8")) as {
      sections: { id: string }[];
    };
    const ids = stage.sections.map((x) => x.id);
    expect(nextSection("mail", ids[0]!)?.id).toBe(ids[1]);
    expect(nextSection("mail", ids.at(-1)!)).toBeNull();
    expect(nextSection("no", "x")).toBeNull();
  });
});

describe("AIの 中身", () => {
  afterEach(() => {
    testMode.debug = false;
    testMode.offline = false;
    useAiLog.setState({ list: [] });
  });
  it("いつもは 何も 残さない。管理者の メモの 道具が 出て いる ときだけ 残す", () => {
    const entry = { kind: "judge" as const, system: "s", input: "i" };
    logAi(entry)("r");
    expect(useAiLog.getState().list).toHaveLength(0);
    testMode.debug = true;
    logAi(entry)("r");
    expect(useAiLog.getState().list[0]).toMatchObject({ system: "s", input: "i" });
  });
  it("キーが 無ければ 聞かない。見る ときは 送る はずの 文を 作る", () => {
    expect(canAskAi("")).toBe(false);
    expect(canAskAi("k")).toBe(true);
  });
  it("id で 教材を さがし、決まりと 見本だけを 抜き出す", () => {
    const root = {
      list: [
        { id: "a", persona: "お客さまの 役", task: { model: ["はい。"] } },
        { id: "b", persona: "x" },
      ],
    };
    const found = findById(root, new Set(["a"]));
    expect(found).toHaveLength(1);
    expect(pickTexts(found, new Set(["persona"]))).toEqual(["お客さまの 役"]);
    expect(pickTexts(found, new Set(["model"]))).toEqual(["はい。"]);
  });
});

it("学生の 端末には、オフラインの 係も アプリの しるしも 入らない", () => {
  // 係（Service Worker）を 入れるのは、準備の ボタンだけ
  vi.resetModules();
  expect(readFileSync("src/main.tsx", "utf8")).not.toContain("serviceWorker");
  expect(readFileSync("index.html", "utf8")).not.toContain("manifest");
  const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as {
    icons: { src: string }[];
  };
  for (const i of m.icons) expect(existsSync(`public/${i.src}`)).toBe(true);
});

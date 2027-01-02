import { joinHeard, termsOf } from "@/lib/ai/live-hear";
import { planSync, rowOf } from "@/lib/test-memo/sync";
import { dictationHint } from "@/lib/test-memo/dictation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { finishedSection, useSeen } from "@/app/test-memo/seen";
import { checkPass, markOffline, PASS_DAYS, SEEN_MS, wasOffline } from "@/lib/offline/pass";
import { missingFiles } from "@/lib/offline/prepare";
import { safeLoginDestination } from "@/lib/login-return";
import { inStageOrder, memoMarkdown, memosText, splitBySize } from "@/lib/test-memo/export";
import { findById, pickTexts } from "@/lib/test-memo/inside";
import {
  spotAt,
  unheard,
  visible,
  withCopies,
  type Memo,
  type MemoState,
  type Spot,
} from "@/lib/test-memo/memo";
import { rangeHas } from "@/lib/test-memo/picture";
import { nextSection, skipTarget } from "@/lib/test-memo/skip";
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
  priority: "mid",
  open: false,
  device: { ua: "", width: 1180, height: 820, dpr: 2, touch: true },
  app: "v1",
  settings: { quality: "low", textScale: 1, furigana: true },
  savedAt: null,
  ...v,
});

describe("まとめた 文", () => {
  it("文字に して いない 声の メモでも、場所と 絵が 分かる", () => {
    const md = memoMarkdown(memo(), ["shots/003-1.jpg"]);
    expect(md).toContain("/stage/mail?from=s");
    expect(md).toContain("こんにちは。");
    expect(md).toContain("![3-1](shots/003-1.jpg)");
    expect(md).toContain("まだ 文字に して いません");
    expect(md).toContain("画面の 文");
  });
  it("話した 文と 書いた 文を、そのまま 別に 出す", () => {
    const md = memoMarkdown(memo({ heard: "字が 小さい。\nもう少し 大きく。", note: "右下" }), []);
    expect(md).toContain("字が 小さい。 もう少し 大きく。");
    expect(md).toContain("右下");
    expect(md).not.toContain("まだ 文字に して いません");
  });
  it("AIの まとめ・話した とおりの 言葉・開ける 住所を、分けて 出す", () => {
    const url = "https://example.com/stage/mail?from=s";
    const md = memoMarkdown(
      memo({
        title: "字が 小さい",
        want: "大きく する",
        heard: "字 小さいね",
        where: { path: "/", url },
      }),
      [],
    );
    for (const x of ["字が 小さい", "大きく する", "字 小さいね", url]) expect(md).toContain(x);
    expect(memosText([memo({ heard: "あ" }), memo({ id: "n", heard: "い" })])).not.toContain(
      "<details>",
    );
  });
  it("取った 順では なく、ステージと 場面の 順に ならべる", () => {
    const at = (no: number, stageId?: string, sectionId?: string) =>
      memo({ no, at: no, where: { path: "/", stageId, sectionId } });
    const mail = JSON.parse(readFileSync("content/stages/mail.json", "utf8")) as {
      sections: { id: string }[];
    };
    const [s1, s2] = mail.sections.map((x) => x.id);
    const list = [at(1), at(2, "mail", s2), at(3, "mail", s1), at(4, "stage1"), at(5, "mail", s1)];
    expect(inStageOrder(list).map((m) => m.no)).toEqual([4, 3, 5, 2, 1]);
  });
  it("貼れる 大きさを こえたら 分ける。1つも 落とさない", () => {
    expect(splitBySize([5, 5, 5, 20, 1], (x) => x, 10)).toEqual([[5, 5], [5], [20], [1]]);
    expect(splitBySize([], (x: number) => x, 10)).toEqual([]);
  });
});

it("聞き取りを 助ける 言葉は、画面の カタカナ・漢字・英数字から 1回ずつ 取る", () => {
  expect(termsOf("高橋さん、チケットを 見て。 チケット / Gemini は 朝礼の あと")).toEqual([
    "高橋",
    "チケット",
    "Gemini",
    "朝礼",
  ]);
  expect(termsOf("")).toEqual([]);
});

it("使った 字の 形だけを 絵に 入れる", () => {
  const chars = new Set(["あ".codePointAt(0)!, "A".codePointAt(0)!]);
  expect(rangeHas("U+3040-309F", chars)).toBe(true);
  expect(rangeHas("U+4E00-4E7F, U+41", chars)).toBe(true);
  expect(rangeHas("U+4E00-4E7F", chars)).toBe(false);
  expect(rangeHas("", chars)).toBe(true);
});

describe("メモを DB と 合わせる", () => {
  const memo = (id: string, rev: number, state: MemoState = "todo") =>
    ({ id, at: 1, rev, state }) as unknown as Memo;
  it("新しい 方を 正と して、送る 物と もらう 物を 決める", () => {
    const { push, pull } = planSync(
      [
        memo("new", 5),
        memo("same", 5),
        memo("edited", 9),
        memo("old", 3),
        memo("dropped", 9, "gone"),
      ],
      [
        { id: "same", rev: 5, state: "todo" },
        { id: "edited", rev: 7, state: "todo" },
        { id: "old", rev: 8, state: "done" },
        { id: "other", rev: 2, state: "todo" },
        { id: "otherGone", rev: 2, state: "gone" },
      ],
    );
    expect(push.map((m) => m.id)).toEqual(["new", "edited"]);
    expect(pull).toEqual(["old", "other"]);
  });
  it("送る 物に 声は 入らない。終わった メモの 絵は 置かない", async () => {
    const shot = new Blob([new Uint8Array([1, 2, 3])]);
    const base = { ...memo("a", 5), screen: "x".repeat(9000), ms: 900, sent: 1, savedAt: 2 };
    const row = await rowOf(base, [shot]);
    expect(Object.keys(row).sort()).toEqual(["id", "memo", "reply", "rev", "shots", "state"]);
    expect(row.shots).toEqual(["AQID"]);
    expect(row.memo.screen).toHaveLength(8000);
    expect(row.memo).not.toHaveProperty("sent");
    expect((await rowOf({ ...base, state: "done" }, [shot])).shots).toBeNull();
  });
  it("1件ずつに 分けた 録音の もとは 送らない。先に 送って いれば「やらない」に する", async () => {
    const tape = { ...memo("t", 5), split: true, screen: "", spots: [], said: "a", heardTo: 3 };
    expect(planSync([tape], []).push).toEqual([]);
    const sent = planSync([tape], [{ id: "t", rev: 9, state: "todo" }]);
    expect(sent.push).toEqual([tape]);
    expect(planSync([tape], [{ id: "t", rev: 9, state: "gone" }]).push).toEqual([]);
    const row = await rowOf(tape, [new Blob(["x"])]);
    expect(row).toMatchObject({ state: "gone", shots: null });
    for (const k of ["spots", "said", "heardTo", "tape"]) expect(row.memo).not.toHaveProperty(k);
  });
  it("細切れで 届いた 日本語を つなぐ", () => {
    expect(joinHeard(" この ボタン は 小さい です。 OK button ")).toBe(
      "このボタンは小さいです。 OK button",
    );
  });
});

describe("つけっぱなしの 録音", () => {
  it("まだ 聞いて いない 所が ある 物だけ、あとで 聞く", () => {
    expect(unheard(memo())).toBe(true);
    expect(unheard(memo({ heard: "あ" }))).toBe(false);
    expect(unheard(memo({ ms: 9000, heardTo: 3000, heard: "あ", split: true }))).toBe(true);
    expect(unheard(memo({ ms: 9000, heardTo: 8800, split: true }))).toBe(false);
    // とちゅうで 止まった 録音は 長さが 分からない
    expect(unheard(memo({ ms: 0, heardTo: 3000, split: true }))).toBe(true);
    expect(unheard(memo({ tape: "t" }))).toBe(false);
    expect(unheard(memo({ state: "gone" }))).toBe(false);
  });
  it("録音の もとは 一覧に 出さない", () => {
    expect(visible([memo({ id: "t", split: true }), memo({ id: "p", tape: "t" })])).toHaveLength(1);
  });
  it("話し始めた ときに 見て いた 画面を 選ぶ", () => {
    const spots = [0, 10_000, 20_000].map((ms, shot) => ({ ms, shot }) as Spot);
    expect(spotAt(spots, 0)?.shot).toBe(0);
    expect(spotAt(spots, 9000)?.shot).toBe(1);
    expect(spotAt(spots, 15_000)?.shot).toBe(1);
    expect(spotAt([], 5)).toBeUndefined();
  });
});

describe("端末の 音声入力の 始め方", () => {
  const mac =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15";
  it("iPad は Mac と 名乗るので、指で さわれるかで 分ける", () => {
    expect(dictationHint({ userAgent: mac, maxTouchPoints: 5 })).toBe("tmemo.dictateTouch");
    expect(dictationHint({ userAgent: mac, maxTouchPoints: 0 })).toBe("tmemo.dictateMac");
    expect(dictationHint({ userAgent: "iPhone", maxTouchPoints: 5 })).toBe("tmemo.dictateTouch");
    expect(dictationHint({ userAgent: "Windows NT 10.0", maxTouchPoints: 10 })).toBeNull();
  });
});

describe("合格に して 進む", () => {
  const s = {
    panel: null,
    choice: null,
    waitingFor: null,
    wordPreview: null,
    wordCheck: null,
    tip: null,
    ended: false,
  };
  afterEach(() => void (waits.next = null));
  it("いま 待って いる 物を 選ぶ", () => {
    expect(skipTarget(s)).toBeNull();
    expect(skipTarget({ ...s, waitingFor: "go" })).toBe("wait");
    expect(skipTarget({ ...s, panel: { id: "ticket" }, waitingFor: "go" })).toBe("panel");
    expect(skipTarget({ ...s, choice: { prompt: "", options: [] } })).toBe("choice");
    // 終わった あとの 画面は とばさない（とばすと、何も 押せない 場面に 残る）
    expect(skipTarget({ ...s, ended: true, panel: { id: "certificate" } })).toBeNull();
    expect(skipTarget({ ...s, ended: true, panel: { id: "food-book" } })).toBeNull();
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

describe("機内の Wi-Fi（つながった ふりを する 所）", () => {
  const box = new Map<string, string>();
  beforeEach(() =>
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => box.get(k) ?? null,
      setItem: (k: string, v: string) => void box.set(k, v),
      removeItem: (k: string) => void box.delete(k),
    }),
  );
  afterEach(() => vi.unstubAllGlobals());
  it("つながらなかった ことを 30分 覚える。つながったら 忘れる", () => {
    const now = 1_800_000_000_000;
    expect(wasOffline(now)).toBe(false);
    markOffline(now);
    expect(wasOffline(now + 1)).toBe(true);
    expect(wasOffline(now + SEEN_MS)).toBe(false);
    // 時計を もどした ときは 使わない
    expect(wasOffline(now - 1)).toBe(false);
    markOffline(null);
    expect(wasOffline(now + 1)).toBe(false);
  });
});

it("声と 絵が 端末から 消えても、メモの 場所と 文は もどる", () => {
  const memo = (id: string) =>
    ({
      id,
      at: 1,
      note: `n${id}`,
      audioType: "audio/mp4",
      open: true,
      shots: [],
    }) as unknown as Memo;
  const list = withCopies([memo("a")], { a: memo("a"), b: memo("b") });
  expect(list.map((m) => m.id)).toEqual(["a", "b"]);
  expect(list[0]!.lost).toBeUndefined();
  expect(list[1]).toMatchObject({ note: "nb", audioType: "", open: false, lost: true });
});

describe("確かめた 場面の しるし", () => {
  const ids = ["s1", "s2", "s3"];
  const at = (sectionId: string, ended = false, stageId = "x") => ({ stageId, sectionId, ended });
  it("先の 場面へ 進んだ・台本が 終わった ときだけ、終わった 場面を 返す", () => {
    expect(finishedSection(at("s1"), at("s2"), ids)).toEqual({ stageId: "x", sectionId: "s1" });
    expect(finishedSection(at("s3"), at("s3", true), ids)?.sectionId).toBe("s3");
    // もどった・別の ステージを 開いた・まだ 始まって いない
    expect(finishedSection(at("s2"), at("s1"), ids)).toBeNull();
    expect(finishedSection(at("s1"), at("s2", false, "y"), ids)).toBeNull();
    expect(finishedSection(at("", false, ""), at("s1"), ids)).toBeNull();
    expect(finishedSection(at(""), at("s1"), ids)).toBeNull();
  });
  it("付ける・取る", () => {
    useSeen.getState().mark("x", "s1", true);
    expect(useSeen.getState().seen["x/s1"]).toBeGreaterThan(0);
    useSeen.getState().mark("x", "s1", false);
    expect(useSeen.getState().seen).toEqual({});
  });
});

import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { voiceClipId } from "../src/lib/voice-clip-id";
import { SAMPLE_RATE } from "../src/lib/listening/wav";
import { checkPcm, heardMatches, type Ask } from "../scripts/voice/judge";
import { ledgerPath, readLedgers, soundPath, writeLedger } from "../scripts/voice/ledger";
import { collectLines, listTargets, parseTarget, type VoiceLine } from "../scripts/voice/lines";
import { makeVoices, textForTry } from "../scripts/voice/make";

const line = (id: string, text: string, kana: string): VoiceLine => ({
  id,
  where: "x",
  who: "hendy",
  voice: "Puck",
  text,
  spoken: text,
  kana,
});

/** 秒数ぶんの 音（大きさの ある 波）。 */
function tone(seconds: number): Uint8Array {
  const a = new Int16Array(Math.round(SAMPLE_RATE * seconds));
  for (let i = 0; i < a.length; i += 1) a[i] = Math.round(8000 * Math.sin(i / 10));
  return new Uint8Array(a.buffer);
}

/** 作り物の 聞く役。heard に 書いた かなが 聞こえた ことに する。 */
function fakeAsk(heard: () => string[], bad: Record<number, string> = {}): Ask {
  return async (_prompt, parts, schema) => {
    const n = parts.filter((p) => "inlineData" in p).length;
    const nos = Array.from({ length: n }, (_, i) => i + 1);
    const ears = { results: nos.map((no) => ({ no, heard: heard()[no - 1] ?? "" })) };
    if (schema.safeParse(ears).success) return ears;
    return {
      results: nos.map((no) => ({
        no,
        exact: !bad[no],
        reading: true,
        natural: true,
        clean: true,
        problem: bad[no] ?? "",
      })),
    };
  };
}

describe("声を 作る 文を 集める", () => {
  it("どの 教材からも 集められて、id は アプリが 探す id と 同じ", () => {
    const targets = listTargets();
    expect(targets).toContain("stage:ame");
    for (const t of targets) {
      for (const l of collectLines(t).lines) {
        expect(l.id).toBe(voiceClipId(l.voice, l.spoken));
        expect(l.text).not.toMatch(/%[a-zA-Z]+%/);
      }
    }
  });

  it("自分の セリフは 男性と 女性の 両方の 声で 作る", () => {
    const me = collectLines("stage:ame").lines.filter((l) => l.who === "me");
    expect(new Set(me.map((l) => l.voice))).toEqual(new Set(["Orus", "Leda"]));
  });

  it("対象の 書き方が ちがう・教材が 無い ときは 止まる", () => {
    expect(() => parseTarget("ame")).toThrow();
    expect(() => parseTarget("stage:../../package")).toThrow();
    expect(() => parseTarget("stage:nai")).toThrow(/教材が ありません/);
  });
});

describe("聞いた 読みを くらべる", () => {
  it("かなづかいと のばす 音の ちがいは 同じと 見る", () => {
    expect(heardMatches("きょうは、がっこうへいきます。", "きょうわがっこーえいきます")).toBe(true);
    expect(heardMatches("ありがとうございます", "アリガトーゴザイマス")).toBe(true);
  });
  it("読みまちがい・余分な ことばは ちがうと 見る", () => {
    expect(heardMatches("あわざえきにつきました", "あなみざえきにつきました")).toBe(false);
    expect(heardMatches("おげんきですか", "はいげんきです")).toBe(false);
    expect(heardMatches("はい", "はいわかりました")).toBe(false);
  });
  it("数字や 英字が 残る 読みは くらべない（先生の 役が 決める）", () => {
    expect(heardMatches("3ばんせん", "さんばんせん")).toBeNull();
    expect(heardMatches(null, "なにか")).toBeNull();
  });
});

describe("機械の 見かた", () => {
  it("長さと 無音を 見る", () => {
    expect(checkPcm(tone(2), 10)).toEqual([]);
    expect(checkPcm(tone(0.2), 10)[0]).toMatch(/短すぎる/);
    expect(checkPcm(tone(20), 10)[0]).toMatch(/長すぎる/);
    expect(checkPcm(new Uint8Array(SAMPLE_RATE * 4), 10)).toContain("ほとんど 無音");
  });
});

describe("作る役と 聞く役を まわす", () => {
  const a = line("a", "会社です。", "かいしゃです");
  const b = line("b", "駅です。", "えきです");

  it("だめだった 文だけ、読ませ方を 変えて 作り直す", async () => {
    const said: string[] = [];
    let round = 0;
    const r = await makeVoices([a, b], {
      speak: async (_v, t) => (said.push(t), tone(1.5)),
      ask: fakeAsk(() => (round++ < 1 ? ["かいしゃです", "うまやです"] : ["えきです"])),
    });
    expect(r.passed.map((p) => [p.line.id, p.tries])).toEqual([
      ["a", 1],
      ["b", 2],
    ]);
    expect(said).toEqual(["会社です。", "駅です。", "「駅です。」"]);
    expect(textForTry(b, 3)).toBe("えきです");
  });

  it("先生の 役が だめと 言ったら 3回で あきらめ、理由を 残す", async () => {
    const r = await makeVoices([a], {
      speak: async () => tone(1.5),
      ask: fakeAsk(() => ["かいしゃです"], { 1: "余分な ことばが ある" }),
    });
    expect(r.passed).toEqual([]);
    expect(r.failed[0]!.reasons.join()).toMatch(/原稿と ちがう: 余分な ことばが ある/);
  });

  it("聞く役が 使えない ときは、確かめて いない 音を 合格に しない", async () => {
    const r = await makeVoices([a, b], {
      speak: async () => tone(1.5),
      ask: async () => {
        throw new Error("503");
      },
    });
    expect(r.passed).toEqual([]);
    expect(r.left.map((l) => l.id)).toEqual(["a", "b"]);
    expect(r.stopped).toBeTruthy();
  });

  it("回数の 上限・キーの まちがいは すぐ 止まる", async () => {
    for (const msg of ["429 RESOURCE_EXHAUSTED", "API key not valid"]) {
      let n = 0;
      const r = await makeVoices([a, b], {
        speak: async () => {
          n += 1;
          throw new Error(msg);
        },
        ask: fakeAsk(() => []),
      });
      expect(n).toBe(1);
      expect(r.left).toHaveLength(2);
    }
  });
});

describe("作り置きの 声の 表", () => {
  it("今 入って いる 表の 音は 全部 ある。名前と 中身も 合う", () => {
    for (const l of readLedgers()) {
      expect(l.clips).toEqual(l.entries.map((e) => e.id));
      for (const e of l.entries) {
        expect(e.id).toBe(voiceClipId(e.voice, e.spoken));
        expect(existsSync(soundPath(e.id)), `${l.target} ${e.text}`).toBe(true);
      }
    }
  });

  it("ほかの 教材が 使う 音は 残し、どこからも 使われない 音だけ 消す", () => {
    const root = mkdtempSync(join(tmpdir(), "voice-"));
    mkdirSync(join(root, "public/audio/voices"), { recursive: true });
    for (const id of ["x", "y", "z"]) writeFileSync(soundPath(id, root), "");
    const entry = (id: string) => ({ ...line(id, id, id), seconds: 1, model: "", judge: "" });
    const e = (id: string) => ({ ...entry(id), heard: "", checkedAt: "" });
    writeLedger("stage:one", ["x", "y"], [e("x"), e("y")], root);
    writeLedger("stage:two", ["x"], [e("x")], root);
    expect(existsSync(soundPath("z", root))).toBe(false);
    writeLedger("stage:one", ["y"], [e("x"), e("y")], root);
    expect(existsSync(soundPath("x", root))).toBe(true);
    writeLedger("stage:two", [], [], root);
    expect(existsSync(soundPath("x", root))).toBe(false);
    expect(JSON.parse(readFileSync(ledgerPath("stage:one", root), "utf8")).clips).toEqual(["y"]);
  });
});

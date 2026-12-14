import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  checkPcm,
  geminiAsk,
  heardMatches,
  judgeSound,
  makeUntilPass,
  readQuota,
  toKatakana,
  type Ask,
} from "../scripts/audio_judge";

const line = { text: "千日前線は、お乗りかえです。", kana: "せんにちまえせんは、おのりかえです。" };
const GOOD = { exact: true, reading: true, natural: true, clean: true, problem: "" };

/** 2秒の 音（中身は 何でも よい）。 */
const pcm = (seconds: number, level = 8000) =>
  new Uint8Array(new Int16Array(Math.round(seconds * 24_000)).fill(level).buffer);

/** 聞く 役の 作り物。原稿を 見せたか どうかも 覚えて おく。 */
function fakeAsk(heard: string[], teacher: object = GOOD) {
  const seen: string[] = [];
  let n = 0;
  const ask: Ask = async (_prompt, parts) => {
    const text = parts.map((p) => ("text" in p ? p.text : "")).join("");
    seen.push(text);
    return text ? teacher : { heard: heard[Math.min(n++, heard.length - 1)] };
  };
  return { ask, seen };
}

describe("音声の チェック（audio_judge）", () => {
  it("書き取る 役には 原稿を 見せない", async () => {
    const { ask, seen } = fakeAsk(["せんにちまえせんわおのりかえです"]);
    const v = await judgeSound(line, { data: pcm(2), mime: "audio/mp3" }, ask);
    expect(v.ok).toBe(true);
    expect(seen[0]).toBe("");
    expect(seen[1]).toContain(line.text);
  });

  it("読みが ちがって 聞こえたら 不合格", async () => {
    const { ask } = fakeAsk(["せんにちぜんせんわおのりかえです"]);
    const v = await judgeSound(line, { data: pcm(2), mime: "audio/mp3" }, ask);
    expect(v.ok).toBe(false);
    expect(v.reasons[0]).toContain("読みが ちがって");
  });

  it("読みが 合って いても、発音や 雑音が だめなら 不合格", async () => {
    const { ask } = fakeAsk([line.kana], { ...GOOD, clean: false, problem: "雑音" });
    const v = await judgeSound(line, { data: pcm(2), mime: "audio/mp3" }, ask);
    expect(v).toMatchObject({ ok: false, reasons: ["音が きれいで ない: 雑音"] });
  });

  it("2回目からは ひらがなで 読ませ、3回 だめなら 不合格の まま 返す", async () => {
    const kana: string[] = [];
    const make = async (how: string) => {
      kana.push(how);
      return { pcm: pcm(3), mp3: new Uint8Array([1]) };
    };
    const fixed = await makeUntilPass(line, make, fakeAsk(["ちがう", line.kana]).ask);
    expect(fixed).toMatchObject({ attempts: 2, verdict: { ok: true } });
    expect(kana).toEqual(["text", "hiragana"]);
    kana.length = 0;
    const ng = await makeUntilPass(line, make, fakeAsk(["ちがう"]).ask);
    expect(ng).toMatchObject({ attempts: 3, verdict: { ok: false } });
    expect(kana).toEqual(["text", "hiragana", "katakana"]);
    expect(toKatakana("せんにちまえせんは、")).toBe("センニチマエセンハ、");
  });

  it("判定が 取れない ときは 合格に せず 投げる", async () => {
    const ask: Ask = async () => ({});
    await expect(judgeSound(line, { data: pcm(2), mime: "audio/mp3" }, ask)).rejects.toThrow();
  });

  it("無音・短すぎ・長すぎは 聞かせる 前に 分かる", () => {
    expect(checkPcm(pcm(3), 16)).toEqual([]);
    expect(checkPcm(pcm(3, 0), 16)).toEqual(["ほとんど 無音"]);
    expect(checkPcm(pcm(0.2), 16)[0]).toContain("短すぎる");
    expect(checkPcm(pcm(30), 16)[0]).toContain("長すぎる");
  });

  it("数字が 残る 読みは くらべず、先生の 役に まかせる", () => {
    expect(heardMatches("10じです", "じゅうじです")).toBeNull();
    expect(heardMatches("きょうは", "きょーわ")).toBe(true);
  });

  it("上限が 1日の ものか、1分の ものかを 見分ける", () => {
    const body = (id: string, v: string) =>
      `{"error":{"message":"check per day limits","details":[{"violations":[{"quotaId":"${id}","quotaValue":"${v}"}]},{"retryDelay":"7.5s"}]}}`;
    expect(readQuota(body("RequestsPerDayPerProject", "10"))).toEqual({
      daily: true,
      retryMs: 7500,
      detail: "RequestsPerDayPerProject=10",
    });
    expect(readQuota(body("RequestsPerMinutePerProject", "3")).daily).toBe(false);
  });

  it("1分の 上限は 待って 続け、1日の 上限の モデルは 次から 使わない", async () => {
    const called: string[] = [];
    const waits: number[] = [];
    let minuteLeft = 2;
    const ask = geminiAsk(
      "test-key",
      async ({ model }) => {
        called.push(model);
        if (model === "gemini-4-hydrogen") throw new Error('429 {"quotaId":"RequestsPerDay"}');
        if (minuteLeft-- > 0) throw new Error('429 {"quotaId":"RequestsPerMinute"}');
        return { text: JSON.stringify({ heard: "はい" }) };
      },
      async (ms) => void waits.push(ms),
    );
    const schema = z.object({ heard: z.string() });
    expect(await ask("", [], schema)).toEqual({ heard: "はい" });
    expect(await ask("", [], schema)).toEqual({ heard: "はい" });
    expect(called).toEqual([
      "gemini-4-hydrogen",
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash-lite",
    ]);
    expect(waits).toHaveLength(2);
  });
});

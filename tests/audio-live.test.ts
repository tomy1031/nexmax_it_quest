import { describe, expect, it } from "vitest";
import {
  createLiveReader,
  LIVE_MODELS,
  liveFailureOf,
  LiveUnavailableError,
  type LiveRequest,
} from "../scripts/audio_live";

const PCM = Buffer.from([1, 2]);

/** 失敗を 順に 返し、なくなったら 音を 返す 作り物。 */
function setup(failures: string[]) {
  const asked: LiveRequest[] = [];
  const waits: number[] = [];
  const reader = createLiveReader(
    "test-key",
    async (req) => {
      asked.push(req);
      const why = failures.shift();
      if (why) throw new Error(why);
      return PCM;
    },
    async (ms) => void waits.push(ms),
  );
  return { reader, asked, waits };
}

describe("Gemini Live で 読ませる（audio_live）", () => {
  it("声と 読み方を 渡し、先頭の モデルで 読む", async () => {
    const { reader, asked } = setup([]);
    expect(await reader.read("Puck", "元気に", "はい。")).toBe(PCM);
    expect(asked).toEqual([
      { apiKey: "test-key", model: LIVE_MODELS[0], voice: "Puck", style: "元気に", text: "はい。" },
    ]);
  });

  it("1分の 上限は 待って、同じ モデルで くり返す", async () => {
    const { reader, asked, waits } = setup(["429 RESOURCE_EXHAUSTED"]);
    await reader.read("Puck", "", "はい。");
    expect(asked.map((a) => a.model)).toEqual([LIVE_MODELS[0], LIVE_MODELS[0]]);
    expect(waits[0]).toBeGreaterThanOrEqual(4000);
  });

  it("1日の 上限と、使えない キーは すぐ 止める", async () => {
    const daily = setup(['429 {"quotaId":"RequestsPerDay"}']);
    await expect(daily.reader.read("Puck", "", "はい。")).rejects.toThrow(LiveUnavailableError);
    const auth = setup(["API key not valid"]);
    await expect(auth.reader.read("Puck", "", "はい。")).rejects.toThrow(LiveUnavailableError);
    expect([daily.asked.length, auth.asked.length]).toEqual([1, 1]);
  });

  it("モデルが 無い ときだけ 次の モデルに かえ、次の 文も それで 読む", async () => {
    const { reader, asked } = setup(["models/x is not found"]);
    await reader.read("Puck", "", "はい。");
    await reader.read("Puck", "", "いいえ。");
    expect(asked.map((a) => a.model)).toEqual([LIVE_MODELS[0], LIVE_MODELS[1], LIVE_MODELS[1]]);
  });

  it("途中で 切れつづける ときは、その 文だけ あきらめる", async () => {
    const { reader } = setup(Array(6).fill("読み おわる 前に 切れた（1006 ）"));
    const err = await reader.read("Puck", "", "はい。").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(LiveUnavailableError);
    expect(liveFailureOf("読み おわる 前に 切れた（1006 ）")).toBe("other");
  });
});

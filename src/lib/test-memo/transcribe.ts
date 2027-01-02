import { hearRecorded, termsOf } from "@/lib/ai/live-hear";
import type { Memo } from "@/lib/test-memo/memo";

/**
 * 録音した メモの 声を、Gemini Live（使う 人の キー）で「話した とおりの 文字」に する。
 * 言いかえ・要約・直し方の 提案は させない（本人の 言葉と AIの 読み取りが まざると、あとで ズレの 元に なる）。
 * 整理は、読む 人が する（docs/design/35_オフラインの確認.md §5）。
 */
export class TranscribeError extends Error {
  constructor(readonly reason: "noKey" | "key" | "network" | "audio") {
    super(reason);
  }
}

const RATE = 16_000;

/** どの 端末の 録音でも、Live が 読める 形（16kHz・16bit）に する。 */
export async function toPcm(voice: Blob): Promise<Int16Array> {
  try {
    // 読む ときに、この 速さに そろえて くれる
    const ctx = new OfflineAudioContext(1, 1, RATE);
    const sound = (await ctx.decodeAudioData(await voice.arrayBuffer())).getChannelData(0);
    return Int16Array.from(sound, (x) => Math.max(-1, Math.min(1, x)) * 0x7fff);
  } catch {
    throw new TranscribeError("audio");
  }
}

export async function transcribe(
  apiKey: string,
  memo: Memo,
  voice: Blob,
  alive: () => boolean = () => true,
): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new TranscribeError("noKey");
  const pcm = await toPcm(voice);
  const got = await hearRecorded(pcm, key, termsOf(memo.screen), alive);
  if ("bad" in got) throw new TranscribeError(got.bad);
  return got.text;
}

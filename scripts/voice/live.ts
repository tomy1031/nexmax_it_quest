/**
 * Gemini Live で 1文を 読ませる（元は nexmax-academy の scripts/lib/live_tts.ts）。
 * 1文 = 1つの つなぎ。読み おわったら 必ず 閉じる（閉じないと 同時に 開ける 数を 使い切る）。
 */
import { GoogleGenAI, Modality, type Session } from "@google/genai";
import { NARRATOR_INSTRUCTION } from "../../src/lib/listening/reading.ts";
import { concatBytes } from "../../src/lib/listening/wav.ts";

/**
 * 声を 作る モデル。アプリ（src/lib/ai/live.ts）の 先頭と 同じ 並び。
 * 同じ 声でも モデルが 変わると 声の 質が 変わるので、1つの 実行では 最初に 作れた モデルを 使いつづける。
 */
export const VOICE_MODELS = ["gemini-4-live", "gemini-3.8-live"] as const;

const LINE_TIMEOUT_MS = 60_000;

/** 使いすぎ（回数の 上限）の 失敗か。 */
export function isQuota(e: unknown): boolean {
  return /RESOURCE_EXHAUSTED|\b429\b|quota/i.test(String(e));
}

/** キーが まちがって いる・使えない 失敗か（何回 ためしても 同じなので すぐ 止める）。 */
export function isAuth(e: unknown): boolean {
  return /API_KEY_INVALID|API key|PERMISSION_DENIED|UNAUTHENTICATED|\b40[13]\b/i.test(String(e));
}

export async function speakOnce(
  apiKey: string,
  model: string,
  voice: string,
  text: string,
): Promise<Uint8Array> {
  const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
  const chunks: Uint8Array[] = [];
  let session: Session | null = null;
  let settled = false;
  return new Promise<Uint8Array>((resolve, reject) => {
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        session?.close();
      } catch {
        // もう 閉じて いる
      }
      fn();
    };
    const fail = (why: string) => finish(() => reject(new Error(`${model}: ${why}`)));
    const timer = setTimeout(() => fail("時間が かかりすぎた"), LINE_TIMEOUT_MS);
    ai.live
      .connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: NARRATOR_INSTRUCTION,
          speechConfig: {
            languageCode: "ja-JP",
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
          },
        },
        callbacks: {
          onmessage: (m) => {
            for (const p of m.serverContent?.modelTurn?.parts ?? [])
              if (p.inlineData?.data) chunks.push(Buffer.from(p.inlineData.data, "base64"));
            if (m.serverContent?.turnComplete) {
              if (chunks.length) finish(() => resolve(concatBytes(chunks)));
              else fail("音が 空だった");
            }
          },
          onerror: (e) => fail(String(e.message ?? e)),
          // 途中で 切れた 音は 使わない（文の おわりが 欠ける ので 作り直す）
          onclose: (e) => fail(`読み おわる 前に 切れた（${e.code} ${e.reason}）`),
        },
      })
      .then((s) => {
        session = s;
        if (settled) s.close();
        else
          s.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: true });
      })
      .catch((e: unknown) => fail(String(e)));
  });
}

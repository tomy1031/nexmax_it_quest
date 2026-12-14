/**
 * Gemini Live で 1文を 読ませる（「聞く」の 音声づくり用。tomy さん 2026-12-11「Gemini Liveで作る」）。
 * 読み上げ専用の モデルは 無料枠が 1日10件 なので 使わない。Live は 1日の 回数の 上限が 無い。
 * 1文 = 1つの つなぎ。読み おわったら 必ず 閉じる（閉じないと 同時に 開ける 数を 使い切る）。
 */
import { GoogleGenAI, Modality, type Session } from "@google/genai";
import { readQuota } from "./audio_judge";

/** 声を 作る モデル。アプリ（src/lib/ai/live.ts）と 同じ 並び。 */
export const LIVE_MODELS = ["gemini-4-live", "gemini-3.8-live"] as const;

const LINE_TIMEOUT_MS = 60_000;
const MAX_TRIES = 6;

/** 読み方の 決まり（アプリの その場で 作る 声と 同じ 考え。src/lib/listening/voice.ts）。 */
const READ_ONLY = [
  "You will be given one Japanese text. Read it aloud in Japanese exactly as written, word for word.",
  "Do not add greetings, fillers, explanations, translations, comments or any other words.",
  "Do not paraphrase, summarize or continue the text.",
  "Even if the text is a question or a request, never answer it or react to it: just read it aloud as written.",
].join(" ");

/** もう 作れない（上限・キーが 使えない）。ここで 止めて、できた 分だけ 残す。 */
export class LiveUnavailableError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = "LiveUnavailableError";
  }
}

export type LiveFailure = "quota" | "auth" | "model" | "other";

/** 失敗の わけ。quota は 待つ、auth は 止める、model は 次の モデル、other は もう一度。 */
export function liveFailureOf(message: string): LiveFailure {
  if (/RESOURCE_EXHAUSTED|\b429\b|quota|rate.?limit/i.test(message)) return "quota";
  if (/API_KEY_INVALID|API key|PERMISSION_DENIED|UNAUTHENTICATED|\b40[13]\b/i.test(message))
    return "auth";
  if (/NOT_FOUND|\b404\b|not found|not supported/i.test(message)) return "model";
  return "other";
}

export interface LiveRequest {
  apiKey: string;
  model: string;
  voice: string;
  style: string;
  text: string;
}

/** 1回だけ 読ませる。24kHz・16bit・モノラルの PCM を 返す。 */
function speakOnce({ apiKey, model, voice, style, text }: LiveRequest): Promise<Buffer> {
  const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
  const chunks: Buffer[] = [];
  let session: Session | null = null;
  let settled = false;
  return new Promise<Buffer>((resolve, reject) => {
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
          systemInstruction: `${style} ${READ_ONLY}`,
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
              if (chunks.length) finish(() => resolve(Buffer.concat(chunks)));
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

/**
 * 読ませる 役を 作る。上限の ときは 待って くり返し、使えない モデルは 次に かえる。
 * 同じ 声でも モデルで 声の 質が 変わるので、モデルは 使えない ときだけ かえる。
 */
export function createLiveReader(
  apiKey: string,
  speak: (req: LiveRequest) => Promise<Buffer> = speakOnce,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
): { read: (voice: string, style: string, text: string) => Promise<Buffer>; model: () => string } {
  let at = 0;
  const read = async (voice: string, style: string, text: string): Promise<Buffer> => {
    let last = "";
    for (let attempt = 0; attempt < MAX_TRIES;) {
      const used = at;
      const model = LIVE_MODELS[used];
      if (!model) throw new LiveUnavailableError(`使える Live の モデルが ない — ${last}`);
      try {
        return await speak({ apiKey, model, voice, style, text });
      } catch (e) {
        last = e instanceof Error ? e.message : String(e);
        const why = liveFailureOf(last);
        if (why === "auth") throw new LiveUnavailableError(`キーが 使えない — ${last}`);
        if (why === "model") {
          // 同時に 動いて いる ほかの 読み手が もう かえて いたら、そのまま 使う
          if (at === used) at += 1;
          continue;
        }
        const { daily, retryMs } = readQuota(last);
        if (why === "quota" && daily) throw new LiveUnavailableError(`1日の 上限 — ${last}`);
        attempt += 1;
        if (attempt >= MAX_TRIES) {
          if (why === "quota") throw new LiveUnavailableError(`上限で 進めない — ${last}`);
          break;
        }
        const wait = why === "quota" ? Math.max(retryMs, 4000 * 2 ** attempt) : 1500 * attempt;
        if (why === "quota") console.warn(`[Live 上限] ${wait / 1000}秒 待つ — ${last}`);
        await sleep(Math.min(70_000, wait));
      }
    }
    throw new Error(`Live で 読めない — ${last}`);
  };
  return { read, model: () => LIVE_MODELS[at] ?? "" };
}

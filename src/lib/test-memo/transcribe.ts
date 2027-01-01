import { t } from "@/lib/t";
import { REPLY_MODELS } from "@/lib/ai/reply-writer";
import { encodeWavBase64 } from "@/lib/ai/audio-recorder";
import { whereShort, type Memo } from "@/lib/test-memo/memo";

/**
 * メモの 声を、Gemini（使う 人の キー）で「話した とおりの 文字」に する。管理者が「まとめる」を 押した ときだけ 送る。
 * 言いかえ・要約・直し方の 提案は させない（本人の 言葉と AIの 読み取りが まざると、あとで ズレの 元に なる）。
 * 整理は、ファイルを 受け取った 人が する（docs/design/35_オフラインの確認.md §5）。
 */
export class TranscribeError extends Error {
  constructor(readonly reason: "noKey" | "key" | "busy" | "network" | "audio") {
    super(reason);
  }
}

const system = () =>
  [
    "You are a verbatim transcriber of Japanese voice memos.",
    "The speaker is the owner of a Japanese-learning 3D web app, talking about the screen in front of them.",
    "Write exactly what is said, in the order it is said. Drop only meaningless fillers.",
    "Never rephrase, summarize, answer, correct, or add proposals. Never add anything that was not said.",
    "The JSON shows the words on the screen. Use it only to spell names and terms correctly, never as content.",
    `Where you cannot make out a part, write ${t("tmemo.unclear")} in its place. Do not guess.`,
    "If nobody speaks, return an empty heard.",
  ].join("\n");

const SCHEMA = {
  type: "object",
  properties: { heard: { type: "string" } },
  required: ["heard"],
};

/** 答えの 形を 確かめる。形が ちがえば null。 */
export function readTranscript(text: string): string | null {
  try {
    const v = JSON.parse(text) as { heard?: unknown };
    return typeof v.heard === "string" ? v.heard.trim() : null;
  } catch {
    return null;
  }
}

/** どの 端末の 録音でも、Gemini が 読める WAV に する。 */
async function toWav(voice: Blob): Promise<string> {
  const ctx = new AudioContext();
  try {
    const buf = await ctx.decodeAudioData(await voice.arrayBuffer());
    return encodeWavBase64([buf.getChannelData(0)], buf.sampleRate);
  } catch {
    throw new TranscribeError("audio");
  } finally {
    void ctx.close();
  }
}

export async function transcribe(
  apiKey: string,
  memo: Memo,
  voice: Blob,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new TranscribeError("noKey");
  const wav = await toWav(voice);
  const w = memo.where;
  const place = JSON.stringify({
    position: whereShort(w),
    line: w.line,
    task: w.objective,
    choice: w.choice,
    words_on_screen: memo.screen.slice(0, 1500),
  });
  let last: TranscribeError = new TranscribeError("network");
  for (const model of REPLY_MODELS) {
    let res: Response;
    try {
      res = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          signal: AbortSignal.timeout(90_000),
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system() }] },
            contents: [
              {
                role: "user",
                parts: [{ text: place }, { inlineData: { mimeType: "audio/wav", data: wav } }],
              },
            ],
            generationConfig: {
              temperature: 0,
              responseMimeType: "application/json",
              responseJsonSchema: SCHEMA,
            },
          }),
        },
      );
    } catch {
      throw new TranscribeError("network");
    }
    if (res.status === 401 || res.status === 403) throw new TranscribeError("key");
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (body.includes("API_KEY_INVALID")) throw new TranscribeError("key");
      last = new TranscribeError(res.status === 429 || res.status >= 500 ? "busy" : "network");
      continue;
    }
    const data = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    } | null;
    const got = readTranscript(
      (data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join(""),
    );
    if (got !== null) return got;
    last = new TranscribeError("busy");
  }
  throw last;
}

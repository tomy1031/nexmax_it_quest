import { REPLY_MODELS } from "@/lib/ai/reply-writer";
import { encodeWavBase64 } from "@/lib/ai/audio-recorder";
import { whereShort, type FixPoint, type Memo, type Priority } from "@/lib/test-memo/memo";

/**
 * メモの 声を、Gemini（使う 人の キー）で 文字に する。管理者が「文字に する」を 押した ときだけ 送る。
 * 返すのは、聞いた ままの 文と、「直す 所」の 一覧（画面の レビューと 同じ 形: 画面・要約・くわしく・優先度）。
 */
export class TranscribeError extends Error {
  constructor(readonly reason: "noKey" | "key" | "busy" | "network" | "audio") {
    super(reason);
  }
}

const SYSTEM = [
  "You turn a Japanese voice memo by an app owner into review notes for the developer.",
  "The owner is playing a Japanese-learning 3D web app and speaks about the screen they are looking at.",
  "heard: write down exactly what was said in Japanese, without fillers. Never add anything that was not said.",
  "points: one item per thing to fix or consider. All text in natural Japanese.",
  "screen: the screen name (use the given position unless the owner names another).",
  "summary: 20 to 40 characters. detail: what happens and how they want it, using only what was said.",
  "priority: high if they say it blocks play or is urgent, low if they say it is minor, otherwise mid.",
  "If there is no speech, return an empty heard and no points.",
].join("\n");

const SCHEMA = {
  type: "object",
  properties: {
    heard: { type: "string" },
    points: {
      type: "array",
      items: {
        type: "object",
        properties: {
          screen: { type: "string" },
          summary: { type: "string" },
          detail: { type: "string" },
          priority: { type: "string", enum: ["high", "mid", "low"] },
        },
        required: ["screen", "summary", "detail", "priority"],
      },
    },
  },
  required: ["heard", "points"],
};

const LEVEL: readonly string[] = ["high", "mid", "low"] satisfies Priority[];

export function readTranscript(text: string): { heard: string; points: FixPoint[] } | null {
  try {
    const v = JSON.parse(text) as { heard?: unknown; points?: unknown };
    if (typeof v.heard !== "string" || !Array.isArray(v.points)) return null;
    const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");
    return {
      heard: v.heard.trim(),
      points: (v.points as Record<string, unknown>[])
        .map((p) => ({
          screen: str(p.screen),
          summary: str(p.summary),
          detail: str(p.detail),
          priority: LEVEL.includes(str(p.priority)) ? (str(p.priority) as Priority) : "mid",
        }))
        .filter((p) => p.summary),
    };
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
): Promise<{ heard: string; points: FixPoint[] }> {
  const key = apiKey.trim();
  if (!key) throw new TranscribeError("noKey");
  const wav = await toWav(voice);
  const w = memo.where;
  const place = JSON.stringify({
    position: whereShort(w),
    line: w.line,
    task: w.objective,
    typed_note: memo.note || undefined,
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
            systemInstruction: { parts: [{ text: SYSTEM }] },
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
    if (got) return got;
    last = new TranscribeError("busy");
  }
  throw last;
}

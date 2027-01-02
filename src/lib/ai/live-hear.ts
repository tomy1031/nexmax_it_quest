import type { LiveServerMessage, Session } from "@google/genai";
import { bytesToBase64, LIVE_MODELS, mintAuth, startMicCapture } from "@/lib/ai/live";
import { isDevTools } from "@/lib/env";
import { testMode } from "@/lib/test-mode";

/**
 * 話した ことを、話しながら 文字に する（管理者の メモ。docs/design/35_オフラインの確認.md §4）。
 * モデル・接続キー・マイクの 取り方は、声の 会話（live.ts）と 同じ 物を 使う。ちがうのは 次の 2つ:
 * - マイクは 録音と いっしょに 使う（iPad は、マイクを 2回 開くと 先の 録音が 止まる）。
 * - つながる 前に 話した 分も ためて おき、つながったら 送る（頭の ことばが 切れない）。相手の 声は 鳴らさない。
 * つながらない・とちゅうで 切れた ときは null を 返す。録音が 残って いるので、あとで 文字に できる。
 */
export interface Hearing {
  /** 話し おわった。文字が そろうのを 少し 待って 返す。 */
  finish(): Promise<string | null>;
  cancel(): void;
}

const CONNECT_MS = 8000;
/** 話し おわってから、さいごの 文字を 待つ 長さ。 */
const LAST_MS = 5000;
const QUIET_MS = 900;

const SYSTEM = [
  "You are a silent note taker. The user dictates short notes in Japanese about a web app.",
  "Never answer, comment, or ask. After each note, reply only with the word hai.",
].join("\n");

const JA = "[\\u3000-\\u30ff\\u3400-\\u9fff\\uff00-\\uffef]";
const GAP = new RegExp(`(?<=${JA})\\s+(?=${JA})`, "g");
/** 細切れで 届いた 日本語の、字の 間の すきまを 取る。 */
export const joinHeard = (s: string) => s.replace(GAP, "").trim();

/** ネットと キーが あり、話しながら 文字に できそうか。 */
export function canHear(apiKey: string): boolean {
  if (isDevTools && typeof window !== "undefined" && window.__fakeLive) return true;
  return apiKey.trim().length > 0 && !testMode.offline && navigator.onLine;
}

export function hearLive(
  stream: MediaStream,
  apiKey: string,
  onText: (text: string) => void,
): Hearing {
  let heard = "";
  let failed = false;
  let over = false;
  let session: Session | null = null;
  let capture: { stop: () => void } | null = null;
  let lastAt = 0;
  let turned = false;
  const waiting: Int16Array[] = [];

  const close = () => {
    over = true;
    capture?.stop();
    capture = null;
    try {
      session?.close();
    } catch {
      // もう 閉じて いる
    }
    session = null;
  };
  const send = (pcm: Int16Array) =>
    session?.sendRealtimeInput({
      audio: {
        data: bytesToBase64(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)),
        mimeType: "audio/pcm;rate=16000",
      },
    });
  const onMessage = (m: LiveServerMessage) => {
    const c = m.serverContent;
    if (c?.inputTranscription?.text) {
      heard += c.inputTranscription.text;
      lastAt = Date.now();
      if (!over) onText(joinHeard(heard));
    }
    if (c?.turnComplete) turned = true;
  };

  const connect = async (): Promise<Session | null> => {
    const { GoogleGenAI, Modality } = await import("@google/genai");
    for (const model of LIVE_MODELS) {
      if (over) return null;
      const auth = await mintAuth(apiKey);
      if (!auth.ok) return null;
      let late = false;
      let open = false;
      const connecting = new GoogleGenAI({ apiKey: auth.auth, apiVersion: "v1beta" }).live.connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: SYSTEM,
          inputAudioTranscription: { languageCodes: ["ja-JP"] } as object,
          realtimeInputConfig: { automaticActivityDetection: { disabled: true } },
        },
        callbacks: {
          onmessage: (m) => {
            if (!late) onMessage(m);
          },
          onclose: () => {
            if (open && !over) failed = true;
          },
          onerror: () => undefined,
        },
      });
      void connecting.then(
        (s) => {
          if (late || over) s.close();
        },
        () => undefined,
      );
      try {
        const s = await Promise.race([
          connecting,
          new Promise<never>((_, ng) => window.setTimeout(() => ng(new Error("late")), CONNECT_MS)),
        ]);
        open = true;
        return s;
      } catch {
        late = true;
      }
    }
    return null;
  };

  const fake = isDevTools ? window.__fakeLive : undefined;
  const ready = (async () => {
    if (fake) {
      if (fake.fail) failed = true;
      else heard = fake.answers.shift() ?? "";
      if (heard) onText(heard);
      turned = true;
      return;
    }
    capture = await startMicCapture(stream, (pcm) => {
      if (session) send(pcm);
      else waiting.push(pcm);
    });
    if (over) {
      capture.stop();
      return;
    }
    const s = await connect();
    if (!s || over) {
      failed = true;
      return;
    }
    s.sendRealtimeInput({ activityStart: {} });
    session = s;
    for (const pcm of waiting.splice(0)) send(pcm);
  })().catch(() => {
    failed = true;
  });

  return {
    async finish() {
      capture?.stop();
      capture = null;
      // 短い メモでは、話し おわる ころに やっと つながる
      await Promise.race([ready, new Promise((ok) => window.setTimeout(ok, LAST_MS))]);
      if (!fake && !session) {
        close();
        return null;
      }
      try {
        session?.sendRealtimeInput({ activityEnd: {} });
      } catch {
        failed = true;
      }
      const until = Date.now() + LAST_MS;
      while (!failed && Date.now() < until) {
        // 返事が おわっても、文字が 少し おくれて 届く ことが ある
        if (turned && Date.now() - lastAt > QUIET_MS) break;
        await new Promise((ok) => window.setTimeout(ok, 100));
      }
      const text = joinHeard(heard);
      close();
      return failed || !text ? null : text;
    },
    cancel: close,
  };
}

import type { LiveServerMessage, Session } from "@google/genai";
import { bytesToBase64, LIVE_MODELS, mintAuth, startMicCapture } from "@/lib/ai/live";
import { isDevTools } from "@/lib/env";
import { testMode } from "@/lib/test-mode";

/**
 * 声を 文字に する（管理者の メモ。docs/design/35_オフラインの確認.md §5）。話しながらでも、録音した 物でも、
 * Gemini Live だけを 使う（ふつうの Gemini は 1日の 回数が 少ない。tomy さん 2027-01-02）。
 * 先頭は 文字に する ための Live（無料の 分でも 回数の 決まりが 無い）。つながらなければ、声の 会話と 同じ Live。
 * 接続キー・マイクの 取り方は、声の 会話（live.ts）と 同じ 物を 使う。ちがうのは 次の 2つ:
 * - マイクは 録音と いっしょに 使う（iPad は、マイクを 2回 開くと 先の 録音が 止まる）。
 * - つながる 前に 話した 分も ためて おき、つながったら 送る（頭の ことばが 切れない）。相手の 声は 鳴らさない。
 * つながらない・とちゅうで 切れた ときは null を 返す。録音が 残って いるので、あとで 文字に できる。
 */
export interface Hearing {
  /** 話し おわった。文字が そろうのを 少し 待って 返す。 */
  finish(): Promise<string | null>;
  cancel(): void;
}

const WRITER = "gemini-transcribe-live-1";
const HEAR_MODELS = [WRITER, ...LIVE_MODELS];
const CONNECT_MS = 8000;
/** 話し おわってから、さいごの 文字を 待つ 長さ。 */
const LAST_MS = 5000;
const QUIET_MS = 900;
const RATE = 16_000;
/** 録音を 送る 1回分（0.1秒）。 */
const CHUNK = RATE / 10;
/** 1回の つなぎで 送る 長さ（文字に する Live は 10分まで）。 */
const PIECE = RATE * 60 * 8;
/** 画面の 言葉を わたす 数。 */
const TERMS_MAX = 200;

const SYSTEM = [
  "You are a silent note taker. The user dictates short notes in Japanese about a web app.",
  "Never answer, comment, or ask. After each note, reply only with the word hai.",
].join("\n");

const JA = "[\\u3000-\\u30ff\\u3400-\\u9fff\\uff00-\\uffef]";
const GAP = new RegExp(`(?<=${JA})\\s+(?=${JA})`, "g");
/** 細切れで 届いた 日本語の、字の 間の すきまを 取る。 */
export const joinHeard = (s: string) => s.replace(GAP, "").trim();

/** 画面に 出て いる 名前・用語（カタカナ・漢字の 続き・英数字）。聞き取りを 助ける ために わたす。 */
export function termsOf(screen: string): string[] {
  const found = screen.match(
    /[\u30a1-\u30fa\u30fc]{3,20}|[\u4e00-\u9fff]{2,12}|[A-Za-z][\w-]{2,24}/g,
  );
  return [...new Set(found ?? [])].slice(0, TERMS_MAX);
}

/** ネットと キーが あり、話しながら 文字に できそうか。 */
export function canHear(apiKey: string): boolean {
  if (isDevTools && typeof window !== "undefined" && window.__fakeLive) return true;
  return apiKey.trim().length > 0 && !testMode.offline && navigator.onLine;
}

/** なぜ 文字に できなかったか。 */
type Why = "key" | "network";
interface Ear {
  /** 声を わたす（つながる 前の 分は ためて おく）。 */
  push(pcm: Int16Array): void;
  /** つながったか（つながらなければ false）。 */
  ready: Promise<boolean>;
  /** 声は ここまで。文字が そろうのを 待つ。だめなら null、だれも 話して いなければ ""。 */
  end(): Promise<string | null>;
  broken(): boolean;
  why(): Why;
  close(): void;
}

function openEar(apiKey: string, terms: readonly string[], onText: (text: string) => void): Ear {
  let heard = "";
  /** まだ 決まって いない 文字（つぎつぎ 書きかわる）。 */
  let maybe = "";
  let failed = false;
  let over = false;
  let ended = false;
  let done = false;
  let why: Why = "network";
  let session: Session | null = null;
  let writer = false;
  let lastAt = 0;
  const waiting: Int16Array[] = [];

  const close = () => {
    over = true;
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
        mimeType: `audio/pcm;rate=${RATE}`,
      },
    });
  const onMessage = (m: LiveServerMessage) => {
    const c = m.serverContent;
    const sure = c?.inputTranscription?.text;
    const now = c?.interimInputTranscription?.text;
    if (sure) {
      heard += sure;
      maybe = "";
      // 文字に する Live は、話し おわった あとに 決まった 文字を 1回 返す
      if (ended && writer) done = true;
    } else if (now) maybe = now;
    if (sure || now) {
      lastAt = Date.now();
      if (!over) onText(joinHeard(heard + maybe));
    }
    if (c?.turnComplete && ended) done = true;
  };

  const connect = async (): Promise<Session | null> => {
    const { GoogleGenAI, Modality } = await import("@google/genai");
    for (const model of HEAR_MODELS) {
      if (over) return null;
      const auth = await mintAuth(apiKey);
      if (!auth.ok) {
        why = auth.reason === "key" ? "key" : "network";
        return null;
      }
      writer = model === WRITER;
      let late = false;
      let open = false;
      let refuse: () => void = () => undefined;
      const refused = new Promise<never>((_, ng) => {
        refuse = () => ng(new Error("closed"));
        window.setTimeout(refuse, CONNECT_MS);
      });
      const connecting = new GoogleGenAI({ apiKey: auth.auth, apiVersion: "v1beta" }).live.connect({
        model,
        config: {
          responseModalities: [writer ? Modality.TEXT : Modality.AUDIO],
          ...(writer ? {} : { systemInstruction: SYSTEM }),
          inputAudioTranscription: {
            languageCodes: ["ja-JP"],
            ...(writer && terms.length ? { customVocabulary: [...terms] } : {}),
          },
          realtimeInputConfig: { automaticActivityDetection: { disabled: true } },
        },
        callbacks: {
          onmessage: (m) => {
            if (!late) onMessage(m);
          },
          onclose: () => {
            // この モデルが 使えない ときは、すぐ 閉じられる。つぎを ためす
            if (!open) refuse();
            else if (!over && !late) failed = true;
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
        const s = await Promise.race([connecting, refused]);
        open = true;
        return s;
      } catch {
        late = true;
      }
    }
    return null;
  };

  const ready = connect()
    .then((s) => {
      if (!s || over) {
        s?.close();
        failed = true;
        return false;
      }
      s.sendRealtimeInput({ activityStart: {} });
      session = s;
      for (const pcm of waiting.splice(0)) send(pcm);
      return true;
    })
    .catch(() => {
      failed = true;
      return false;
    });

  return {
    push: (pcm) => {
      if (session) send(pcm);
      else if (!failed) waiting.push(pcm);
    },
    ready,
    async end() {
      if (!session) {
        close();
        return null;
      }
      ended = true;
      try {
        session.sendRealtimeInput({ activityEnd: {} });
      } catch {
        failed = true;
      }
      const until = Date.now() + LAST_MS;
      // 返事が おわっても、文字が 少し おくれて 届く ことが ある
      while (!failed && Date.now() < until && !(done && Date.now() - lastAt > QUIET_MS))
        await new Promise((ok) => window.setTimeout(ok, 100));
      const text = joinHeard(heard);
      close();
      // 決まらない まま 切れた 文字は 使わない（録音から もう一度 文字に できる）
      return failed || maybe ? null : text;
    },
    broken: () => failed,
    why: () => why,
    close,
  };
}

/** マイクの 声を、話しながら 文字に する。 */
export function hearLive(
  stream: MediaStream,
  apiKey: string,
  onText: (text: string) => void,
  terms: readonly string[] = [],
): Hearing {
  const fake = isDevTools ? window.__fakeLive : undefined;
  if (fake) {
    const text = fake.fail ? "" : (fake.answers.shift() ?? "");
    if (text) onText(text);
    return { finish: () => Promise.resolve(text || null), cancel: () => undefined };
  }
  const ear = openEar(apiKey, terms, onText);
  let over = false;
  let capture: { stop: () => void } | null = null;
  const stop = () => {
    over = true;
    capture?.stop();
    capture = null;
  };
  void startMicCapture(stream, ear.push).then(
    (c) => {
      if (over) c.stop();
      else capture = c;
    },
    () => ear.close(),
  );
  return {
    async finish() {
      stop();
      // 短い メモでは、話し おわる ころに やっと つながる
      await Promise.race([ear.ready, new Promise((ok) => window.setTimeout(ok, LAST_MS))]);
      return (await ear.end()) || null;
    },
    cancel: () => {
      stop();
      ear.close();
    },
  };
}

/**
 * 録音した 声（16kHz）を、話す 速さで 送って 文字に する。速く 送ると 文字が ぬける ことが あるため。
 * だれも 話して いなければ ""。だめなら わけを 返す。
 */
export async function hearRecorded(
  pcm: Int16Array,
  apiKey: string,
  terms: readonly string[],
  alive: () => boolean,
): Promise<{ text: string } | { bad: Why }> {
  let text = "";
  for (let from = 0; from < pcm.length; from += PIECE) {
    const piece = pcm.subarray(from, from + PIECE);
    const ear = openEar(apiKey, terms, () => undefined);
    if (!(await ear.ready)) return { bad: ear.why() };
    const since = Date.now();
    for (let at = 0; at < piece.length; at += CHUNK) {
      if (ear.broken() || !alive()) {
        ear.close();
        return { bad: "network" };
      }
      ear.push(piece.slice(at, at + CHUNK));
      const ahead = ((at + CHUNK) / RATE) * 1000 - (Date.now() - since);
      if (ahead > 0) await new Promise((ok) => window.setTimeout(ok, ahead));
    }
    const got = await ear.end();
    if (got === null) return { bad: "network" };
    text += got;
  }
  return { text };
}

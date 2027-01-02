import type { LiveServerMessage, Session } from "@google/genai";
import { bytesToBase64, LIVE_MODELS, mintAuth } from "@/lib/ai/live";
import { joinHeard } from "@/lib/ai/live-hear";
import { isDevTools } from "@/lib/env";

/**
 * 声を 聞きつづけて、直して ほしい ことを 1件ずつ 一覧に する（管理者の メモ。docs/design/35_オフラインの確認.md §5）。
 * 「画面共有レビュー」（tools/live-review）と 同じ 関数（record_fix_item）を、Gemini Live に 呼んで もらう。
 * 話の 区切りは Live が 決める（つけっぱなしで よい）。返事の 声は 鳴らさない。
 */
export type Level = "high" | "mid" | "low";
export interface Point {
  /** この 聞き取りの 中の 番号（1から）。 */
  key: number;
  /** 話し始めた 所（ミリ秒）。 */
  ms: number;
  title: string;
  want: string;
  level: Level;
}
export interface ListerEvents {
  /** いま 話して いる 文字。 */
  onText?: (text: string) => void;
  /** 話し始めた（その ときの 画面を 撮る）。 */
  onSpeech?: (ms: number) => void;
  onPoint: (p: Point) => void;
  onFix: (key: number, p: Partial<Pick<Point, "title" | "want" | "level">>) => void;
  onCancel: (key: number) => void;
  /** 1つの 話が おわった。keys は その 話から できた 物（無ければ 直す 話では なかった）。to は ここまで 聞いた 所。 */
  onSaid: (text: string, keys: readonly number[], to: number) => void;
}
export interface Lister {
  push(pcm: Int16Array): void;
  /** 画面の 絵を 見せる。「ここ」「これ」が 何かを 分かる ように。 */
  see(picture: Blob): void;
  ready: Promise<boolean>;
  /** 声は ここまで。さいごまで 聞けたら true。 */
  finish(): Promise<boolean>;
  /** つなぎが 切れて、もう 聞いて いない。 */
  dead(): boolean;
  /** 話の とちゅうか。 */
  talking(): boolean;
  why(): "key" | "network";
  close(): void;
}

const RATE = 16_000;
const CONNECT_MS = 8000;
const FIRST_WAIT_MS = 2500;
const LAST_WAIT_MS = 9000;
/** 文字が 届くのは、話し始めて から 少し あと。 */
const LATE_MS = 1000;
/** 区切りの 知らせが 来ない ときに、話が おわったと みなす 長さ。 */
const QUIET_MS = 7000;
/** 区切りの あとに 届いた「一覧に 入れる」を、前の 話の 物と みなす 長さ。 */
const BELATED_MS = 20_000;

const SYSTEM = [
  "You silently take notes for the owner of a Japanese-learning 3D web app. They are test-playing it and say aloud, in Japanese, what should be changed.",
  "For each separate point about the app (something to fix, hard to understand, wrong, missing, or good to keep), call record_fix_item once. Two points in one breath are two calls.",
  "summary and detail are Japanese. Write only what the speaker said. Never add your own proposals, causes, or guesses.",
  "If the speaker adds to or corrects the last point, call update_last_fix_item. If they take it back, call cancel_last_fix_item.",
  "You also receive pictures of the current screen. Use them only to make words like 'here' and 'this' concrete and to spell names correctly.",
  "The microphone also picks up the app's own characters and narration, the speaker practising Japanese lines, and talk with other people. Never record those.",
  "If nothing is to be recorded, do nothing. Never speak, answer, or ask. After a function call, say nothing.",
].join("\n");

const level = {
  type: "STRING",
  enum: ["high", "mid", "low"],
  description:
    "high only if the speaker says it is urgent or blocks play; low if they say later or minor; otherwise mid",
};
const FUNCTIONS = [
  {
    name: "record_fix_item",
    description: "Add one point about the app to the list.",
    parameters: {
      type: "OBJECT",
      properties: {
        summary: { type: "STRING", description: "Short Japanese headline, 10 to 40 characters" },
        detail: {
          type: "STRING",
          description:
            "Japanese: what is wrong and what the speaker wants, keeping their own words",
        },
        priority: level,
      },
      required: ["summary", "detail"],
    },
  },
  {
    name: "update_last_fix_item",
    description: "Replace the last point with the corrected version.",
    parameters: {
      type: "OBJECT",
      properties: {
        summary: { type: "STRING", description: "New Japanese headline" },
        detail: { type: "STRING", description: "New Japanese detail, complete" },
        priority: level,
      },
    },
  },
  {
    name: "cancel_last_fix_item",
    description: "Remove the last point because the speaker took it back.",
    parameters: { type: "OBJECT", properties: {} },
  },
];

interface Seen {
  data: string;
  mimeType: string;
}
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const isLevel = (v: unknown): v is Level => v === "high" || v === "mid" || v === "low";

export const TERMS_HEAD = "Words on the screen now (for spelling only): ";

/** terms は 画面に 出て いる 言葉（聞き取りを 助ける）。 */
export function openLister(
  apiKey: string,
  on: ListerEvents,
  terms: readonly string[] = [],
): Lister {
  const fake = isDevTools && typeof window !== "undefined" ? window.__fakeLive : undefined;
  if (fake) {
    const text = fake.fail ? "" : (fake.answers.shift() ?? "");
    if (text) on.onText?.(text);
    return {
      push: () => undefined,
      see: () => undefined,
      ready: Promise.resolve(Boolean(text)),
      finish: () => {
        if (text) on.onSaid(text, [], 0);
        return Promise.resolve(Boolean(text));
      },
      dead: () => false,
      talking: () => false,
      why: () => "network",
      close: () => undefined,
    };
  }
  let session: Session | null = null;
  let over = false;
  let failed = false;
  let why: "key" | "network" = "network";
  let pushed = 0;
  let count = 0;
  let last = 0;
  // いまの 話
  let sure = "";
  let maybe = "";
  let since = -1;
  let keys: number[] = [];
  let lastTextAt = 0;
  const waiting: Int16Array[] = [];
  let picture: Seen | null = null;
  /** 1つ 前の 話（おくれて 届いた 関数の ため）。 */
  let before = { since: 0, text: "", at: 0 };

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
  const show = (p: Seen) => session?.sendRealtimeInput({ video: p });

  const spoke = () => {
    lastTextAt = Date.now();
    if (since >= 0) return;
    since = Math.max(0, pushed - LATE_MS);
    on.onSpeech?.(since);
  };
  const endTurn = () => {
    const text = joinHeard(sure + maybe);
    if (text || keys.length) on.onSaid(text, keys, pushed);
    before = { since: Math.max(0, since), text, at: Date.now() };
    sure = "";
    maybe = "";
    since = -1;
    keys = [];
  };
  const call = (name: string | undefined, args: Record<string, unknown>): object => {
    const title = str(args.summary);
    const want = str(args.detail);
    if (name === "record_fix_item") {
      if (!title && !want) return { result: "empty" };
      last = count += 1;
      const late = since < 0 && Date.now() - before.at < BELATED_MS;
      if (!late) keys.push(last);
      on.onPoint({
        key: last,
        ms: late ? before.since : since >= 0 ? since : Math.max(0, pushed - LATE_MS),
        title: title || want.slice(0, 40),
        want,
        level: isLevel(args.priority) ? args.priority : "mid",
      });
      if (late) on.onSaid(before.text, [last], pushed);
      return { result: "ok", item: last };
    }
    if (!last) return { result: "no_existing_item" };
    if (name === "update_last_fix_item") {
      keys.push(last);
      on.onFix(last, {
        ...(title ? { title } : {}),
        ...(want ? { want } : {}),
        ...(isLevel(args.priority) ? { level: args.priority } : {}),
      });
      return { result: "ok", item: last };
    }
    if (name === "cancel_last_fix_item") {
      on.onCancel(last);
      last = 0;
      return { result: "ok" };
    }
    return { result: "unknown_function" };
  };
  const onMessage = (m: LiveServerMessage) => {
    const c = m.serverContent;
    const now = c?.interimInputTranscription?.text;
    if (c?.inputTranscription?.text) {
      spoke();
      sure += c.inputTranscription.text;
      maybe = "";
    } else if (now) {
      spoke();
      maybe = now;
    }
    if (since >= 0 && (now || c?.inputTranscription?.text)) on.onText?.(joinHeard(sure + maybe));
    const calls = m.toolCall?.functionCalls;
    if (calls?.length) {
      const functionResponses = calls.map((x) => ({
        ...(x.id ? { id: x.id } : {}),
        name: x.name ?? "",
        response: call(x.name, x.args ?? {}) as Record<string, unknown>,
      }));
      try {
        session?.sendToolResponse({ functionResponses });
      } catch {
        // 返せなくても、一覧には もう 入って いる
      }
    }
    if (c?.turnComplete) endTurn();
  };

  const connect = async (): Promise<Session | null> => {
    const { GoogleGenAI, Modality } = await import("@google/genai");
    for (const model of LIVE_MODELS) {
      if (over) return null;
      const auth = await mintAuth(apiKey);
      if (!auth.ok) {
        why = auth.reason === "key" ? "key" : "network";
        return null;
      }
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
          responseModalities: [Modality.AUDIO],
          systemInstruction: terms.length ? `${SYSTEM}\n${TERMS_HEAD}${terms.join(", ")}` : SYSTEM,
          inputAudioTranscription: { languageCodes: ["ja-JP"] },
          tools: [{ functionDeclarations: FUNCTIONS as never[] }],
          realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: 900 } },
          // 絵も 送るので、これが 無いと 2分で 切れる
          contextWindowCompression: { slidingWindow: {} },
        },
        callbacks: {
          onmessage: (m) => {
            if (!late && !over) onMessage(m);
          },
          onclose: () => {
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
      session = s;
      if (picture) show(picture);
      for (const pcm of waiting.splice(0)) send(pcm);
      return true;
    })
    .catch(() => {
      failed = true;
      return false;
    });

  return {
    push(pcm) {
      pushed += (pcm.length / RATE) * 1000;
      if (since >= 0 && Date.now() - lastTextAt > QUIET_MS) endTurn();
      try {
        if (session && !failed) send(pcm);
        else if (!failed) waiting.push(pcm);
      } catch {
        failed = true;
      }
    },
    see(blob) {
      void blob
        .arrayBuffer()
        .then((b) => {
          picture = { data: bytesToBase64(new Uint8Array(b)), mimeType: blob.type || "image/jpeg" };
          if (session && !failed) show(picture);
        })
        .catch(() => undefined);
    },
    ready,
    async finish() {
      if (!(await ready) || failed) {
        close();
        return false;
      }
      try {
        session?.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        failed = true;
      }
      const from = Date.now();
      for (;;) {
        await new Promise((ok) => window.setTimeout(ok, 100));
        const gone = Date.now() - from;
        // 話の とちゅうなら 区切りまで。だれも 話して いなければ、少しだけ 待つ
        if (failed || gone > LAST_WAIT_MS || (since < 0 && !keys.length && gone > FIRST_WAIT_MS))
          break;
        if (since >= 0 && Date.now() - lastTextAt > LAST_WAIT_MS / 2) break;
      }
      const ok = !failed;
      if (ok) endTurn();
      close();
      return ok;
    },
    dead: () => failed,
    talking: () => since >= 0,
    why: () => why,
    close,
  };
}

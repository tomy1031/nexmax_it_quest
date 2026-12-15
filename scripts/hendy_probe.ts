/**
 * ヘンディさん（自己紹介タイムの Gemini Live）が、学生の 短い 答えに 自然に 反応するかを、本物の キーで 試す。
 * docs/design/17_自己紹介.md「まだ 試して いない こと」の 確かめ用。アプリには 入らない。
 *
 * 1. 学生の 答えの 声を Gemini Live で 作る（読み上げ専用の モデルは 無料枠が 少ないので 使わない。scripts/audio_live.ts）。
 * 2. アプリと 同じ 設定・同じ 指示文（src/lib/jiko/hendy.ts）で ヘンディさんに つなぎ、アプリと 同じ 順で
 *    「質問を 言って」→ 学生の 声（押して 話す 形）→ 反応、を 5問 くり返す。
 * 3. 届いた もの（聞きとった 文字・save_answer・反応の 文字・ターンの 区切り）を 時刻つきで 残す。
 *
 * 動かし方: GEMINI_API_KEY=... npx tsx --tsconfig tsconfig.node.json scripts/hendy_probe.ts [--only A,B] [--out hendy-probe]
 * GitHub Actions の「Hendy Probe」で 動かす（キーは リポジトリの シークレット）。
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { GoogleGenAI, Modality, type Session } from "@google/genai";
import jiko from "../content/jiko.json";
import { hendySystem, SAVE_ANSWER_FN } from "../src/lib/jiko/hendy";
import { speakText } from "../src/lib/speak-text";
import { createLiveReader } from "./audio_live";

const MODELS = ["gemini-4-live", "gemini-3.8-live", "gemini-3.1-flash-live-preview"];
const STUDENT_STYLE =
  "You are a university student from Cambodia who has studied Japanese for a few months. Speak slowly, a little shyly, with a light non-native accent.";

type Answer = string | null; // null は 何も 言わない（無音）

interface Scenario {
  id: string;
  title: string;
  voice: string;
  fixed: boolean;
  answers: Answer[];
}

const SHORT_DESU: Answer[] = ["タンです。", "ITです。", "すしです。", "アニメです。", "東京です。"];
const ONE_WORD: Answer[] = [
  "ソック。",
  "プログラミング。",
  "ラーメン。",
  "まんが。ワンピース。",
  "大阪。",
];
const TROUBLE: Answer[] = [
  "えーと……",
  "コンピューター サイエンス。",
  "わかりません。",
  null,
  "日本で 富士山に 行きたいです。写真を とりたいです。",
];

const SCENARIOS: Scenario[] = [
  {
    id: "A",
    title: "短い「〜です。」・自由な反応",
    voice: "Kore",
    fixed: false,
    answers: SHORT_DESU,
  },
  {
    id: "A2",
    title: "A と 同じ（くり返して ぶれを 見る）",
    voice: "Kore",
    fixed: false,
    answers: SHORT_DESU,
  },
  { id: "B", title: "1語だけ・自由な反応", voice: "Fenrir", fixed: false, answers: ONE_WORD },
  {
    id: "B2",
    title: "B と 同じ（くり返して ぶれを 見る）",
    voice: "Fenrir",
    fixed: false,
    answers: ONE_WORD,
  },
  {
    id: "C",
    title: "困る 答え（えーと・英語・わかりません・無音・長い文）・自由な反応",
    voice: "Kore",
    fixed: false,
    answers: TROUBLE,
  },
  {
    id: "AF",
    title: "短い「〜です。」・決まった反応",
    voice: "Kore",
    fixed: true,
    answers: SHORT_DESU,
  },
  { id: "BF", title: "1語だけ・決まった反応", voice: "Fenrir", fixed: true, answers: ONE_WORD },
  { id: "CF", title: "困る 答え・決まった反応", voice: "Kore", fixed: true, answers: TROUBLE },
];

interface Ev {
  t: number;
  kind: "heard" | "said" | "tool" | "turn" | "interrupted" | "closed" | "send";
  text?: string;
  args?: Record<string, unknown>;
}

interface TurnLog {
  q: number;
  ask: string;
  answer: Answer;
  askSaid: string;
  heard: string;
  saved: Record<string, unknown>[];
  reply: string;
  /** 反応の あと 5秒の 間に、さらに 届いた もの（ターンが 2つに 分かれて いないか）。 */
  late: Ev[];
  /** 学生の 声を 送り おわってから、最初の ターンの 区切りまで（ミリ秒）。 */
  replyMs: number | null;
  /** 直す 前の アプリ（最初の 区切りで 記録して 次へ 進んだ）が 記録した 反応。 */
  appReply: string;
  events: Ev[];
}

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = opt("only")?.split(",");
const outDir = opt("out") ?? "hendy-probe";
const apiKey = process.env.GEMINI_API_KEY ?? "";
if (!apiKey) {
  console.error("GEMINI_API_KEY が ありません");
  process.exit(1);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 24kHz → 16kHz（16bit モノラル）。直線で つなぐ だけの 簡単な 変換。 */
function to16k(pcm24: Buffer): Buffer {
  const src = new Int16Array(pcm24.buffer, pcm24.byteOffset, Math.floor(pcm24.byteLength / 2));
  const n = Math.floor((src.length * 2) / 3);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 3) / 2;
    const a = Math.floor(x);
    const f = x - a;
    out[i] = Math.round((src[a] ?? 0) * (1 - f) + (src[a + 1] ?? src[a] ?? 0) * f);
  }
  return Buffer.from(out.buffer);
}

/** 弱い 雑音（教室の 無音の 代わり）。 */
function quiet16k(ms: number): Buffer {
  const out = new Int16Array(Math.floor((16_000 * ms) / 1000));
  for (let i = 0; i < out.length; i++) out[i] = Math.round((Math.random() - 0.5) * 60);
  return Buffer.from(out.buffer);
}

const reader = createLiveReader(apiKey);
const voiceCache = new Map<string, Buffer>();
async function studentVoice(voice: string, text: string): Promise<Buffer> {
  const key = `${voice}:${text}`;
  const hit = voiceCache.get(key);
  if (hit) return hit;
  const pcm = to16k(await reader.read(voice, STUDENT_STYLE, speakText(text)));
  voiceCache.set(key, pcm);
  return pcm;
}

interface Conn {
  session: Session;
  model: string;
  events: Ev[];
  waitTurn(timeoutMs: number): Promise<boolean>;
}

async function connect(system: string): Promise<Conn> {
  const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
  let last = "";
  for (const model of MODELS) {
    const events: Ev[] = [];
    const t0 = Date.now();
    let turnWaiter: (() => void) | null = null;
    try {
      const session = await ai.live.connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: system,
          inputAudioTranscription: { languageCodes: ["ja-JP"] } as object,
          outputAudioTranscription: {},
          realtimeInputConfig: { automaticActivityDetection: { disabled: true } },
          tools: [{ functionDeclarations: [SAVE_ANSWER_FN] as never[] }],
          speechConfig: {
            languageCode: "ja-JP",
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Puck" } },
          },
        },
        callbacks: {
          onmessage: (m) => {
            const t = Date.now() - t0;
            const calls = m.toolCall?.functionCalls ?? [];
            if (calls.length) {
              for (const c of calls)
                events.push({
                  t,
                  kind: "tool",
                  text: c.name ?? "",
                  args: (c.args ?? {}) as Record<string, unknown>,
                });
              // アプリと 同じく「受けとった」を すぐ 返す
              conn.session.sendToolResponse({
                functionResponses: calls.map((c) => ({
                  ...(c.id ? { id: c.id } : {}),
                  name: c.name ?? "",
                  response: { result: "ok" },
                })),
              });
            }
            const sc = m.serverContent;
            if (!sc) return;
            if (sc.inputTranscription?.text)
              events.push({ t, kind: "heard", text: sc.inputTranscription.text });
            if (sc.outputTranscription?.text)
              events.push({ t, kind: "said", text: sc.outputTranscription.text });
            if (sc.interrupted) events.push({ t, kind: "interrupted" });
            if (sc.turnComplete) {
              events.push({ t, kind: "turn" });
              turnWaiter?.();
            }
          },
          onerror: (e) => {
            last = String(e.message ?? e);
          },
          onclose: (e) => {
            events.push({ t: Date.now() - t0, kind: "closed", text: `${e.code} ${e.reason}` });
            turnWaiter?.();
          },
        },
      });
      const conn: Conn = {
        session,
        model,
        events,
        waitTurn: (timeoutMs) =>
          new Promise<boolean>((resolve) => {
            const timer = setTimeout(() => {
              turnWaiter = null;
              resolve(false);
            }, timeoutMs);
            turnWaiter = () => {
              clearTimeout(timer);
              turnWaiter = null;
              resolve(true);
            };
          }),
      };
      (events as Ev[] & { t0?: number }).t0 = t0;
      return conn;
    } catch (e) {
      last = String(e);
      console.warn(`[${model}] つながらない: ${last}`);
    }
  }
  throw new Error(`どの モデルにも つながらない — ${last}`);
}

const joined = (evs: Ev[], kind: Ev["kind"]) =>
  evs
    .filter((e) => e.kind === kind)
    .map((e) => e.text ?? "")
    .join("")
    .trim();

async function runScenario(sc: Scenario) {
  const voices = await Promise.all(sc.answers.map((a) => (a ? studentVoice(sc.voice, a) : null)));
  const conn = await connect(hendySystem(sc.fixed));
  const t0 = (conn.events as Ev[] & { t0?: number }).t0 ?? Date.now();
  const turns: TurnLog[] = [];
  for (let i = 0; i < jiko.questions.length; i++) {
    const q = jiko.questions[i]!;
    // 1. 質問を 言って もらう（アプリと 同じ 文）
    let from = conn.events.length;
    conn.session.sendClientContent({
      turns: [
        {
          role: "user",
          parts: [
            {
              text: `Now ask question ${i + 1} exactly like this, in Japanese, then stop and wait: 「${speakText(q.ask)}」`,
            },
          ],
        },
      ],
      turnComplete: true,
    });
    await conn.waitTurn(30_000);
    await sleep(800);
    const askSaid = joined(conn.events.slice(from), "said");

    // 2. 学生が 答える（押して 話す）
    from = conn.events.length;
    conn.session.sendRealtimeInput({ activityStart: {} });
    const pcm = Buffer.concat([quiet16k(300), voices[i] ?? quiet16k(2500), quiet16k(400)]);
    const CHUNK = 3200; // 100ms
    for (let p = 0; p < pcm.length; p += CHUNK) {
      conn.session.sendRealtimeInput({
        audio: {
          data: pcm.subarray(p, p + CHUNK).toString("base64"),
          mimeType: "audio/pcm;rate=16000",
        },
      });
      await sleep(25);
    }
    conn.session.sendRealtimeInput({ activityEnd: {} });
    const sentAt = Date.now() - t0;
    conn.events.push({ t: sentAt, kind: "send" });
    const gotTurn = await conn.waitTurn(30_000);
    const firstTurnIdx = conn.events.length;
    const replyMs = gotTurn ? (conn.events[firstTurnIdx - 1]?.t ?? sentAt) - sentAt : null;
    const appReply = joined(conn.events.slice(from, firstTurnIdx), "said");
    // 3. ターンが 分かれて いないか、5秒 待って 見る
    await sleep(5000);
    const mine = conn.events.slice(from);
    const late = conn.events.slice(firstTurnIdx);
    turns.push({
      q: i + 1,
      ask: q.ask,
      answer: sc.answers[i] ?? null,
      askSaid,
      heard: joined(mine, "heard"),
      saved: mine.filter((e) => e.kind === "tool").map((e) => e.args ?? {}),
      reply: joined(mine, "said"),
      late,
      replyMs,
      appReply,
      events: mine,
    });
    console.log(
      `[${sc.id} Q${i + 1}] 答え「${sc.answers[i] ?? "（無音）"}」 聞こえた「${turns.at(-1)!.heard}」 反応「${turns.at(-1)!.reply}」 save=${JSON.stringify(turns.at(-1)!.saved)}`,
    );
    await sleep(1200);
  }
  try {
    conn.session.close();
  } catch {
    // もう 閉じて いる
  }
  return { ...sc, model: conn.model, turns };
}

const results = [];
for (const sc of SCENARIOS.filter((s) => !only || only.includes(s.id))) {
  try {
    results.push(await runScenario(sc));
  } catch (e) {
    console.error(`[${sc.id}] 失敗: ${String(e)}`);
    results.push({ ...sc, error: String(e) });
  }
  await sleep(2000);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/report.json`, JSON.stringify(results, null, 2));

const md: string[] = ["# ヘンディさんの 反応の 試し", ""];
for (const r of results) {
  md.push(`## ${r.id}: ${r.title}${"model" in r ? `（${r.model}）` : ""}`, "");
  if ("error" in r) {
    md.push(`失敗: ${r.error}`, "");
    continue;
  }
  md.push(
    "| 問 | 学生の答え | 聞きとり | save_answer | 反応（全部） | 最初の区切りまでの反応（直す前のアプリが残した物） | 遅れて届いた物 | 返事まで |",
    "|---|---|---|---|---|---|---|---|",
  );
  for (const t of r.turns) {
    const saved =
      t.saved.map((s) => `${String(s.question)}:${String(s.answer)}`).join(" / ") || "**呼ばれず**";
    const late = t.late
      .filter((e) => e.kind !== "turn")
      .map((e) => `${e.kind}:${e.text ?? JSON.stringify(e.args)}`)
      .join(" ");
    md.push(
      `| ${t.q} | ${t.answer ?? "（無音）"} | ${t.heard || "—"} | ${saved} | ${t.reply || "—"} | ${t.appReply || "—"} | ${late || "—"} | ${t.replyMs ?? "—"}ms |`,
    );
  }
  md.push("", "質問の 言い方: " + r.turns.map((t) => `Q${t.q}「${t.askSaid}」`).join(" "), "");
}
writeFileSync(`${outDir}/report.md`, md.join("\n"));
console.log(md.join("\n"));

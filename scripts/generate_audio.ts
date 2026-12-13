/**
 * アプリ全体の「聞く」ボタン用 事前音声ファイル（public/audio/<voice>/<hash>.mp3）を
 * Gemini TTS（gemini-2.5-flash-preview-tts）で一括生成し、音声認識（ASR）で読みの正しさを
 * 自動検証・リトライするスクリプト。
 *
 * 使い方:
 *   npm run audio:generate -- --dry-run
 *   GEMINI_API_KEY=... npm run audio:generate -- --limit 200 --concurrency 3 --verify
 *   GEMINI_API_KEY=... npm run audio:generate -- --verify-only --limit 50
 *   npm run audio:generate -- --prune
 *
 * 安全上の決まり:
 * - API キーは環境変数 GEMINI_API_KEY からのみ読み、ファイルには一切書き出さない。
 * - 生成済みの mp3 はスキップするため、途中で止まってもそのまま続きから再開できる。
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import kuromoji from "kuromoji";
import { audioEntryKey } from "../src/lib/audio-hash";
import { speakText } from "../src/lib/speak-text";
import { AVATAR_VOICE_PROFILES, voiceProfileFor } from "../src/lib/speaker-voices";
import {
  buildFuriganaIndex,
  kanaOf,
  mergeFuriganaEntries,
  type FuriganaEntry,
  type FuriganaIndex,
} from "../src/lib/text/furigana";

const ROOT = join(import.meta.dirname, "..");
const AUDIO_DIR = join(ROOT, "public/audio");
const MANIFEST_PATH = join(AUDIO_DIR, "manifest.json");
const REPORT_PATH = join(ROOT, "audio-verify-report.json");
const TTS_MODEL = process.env.GEMINI_TTS_MODEL ?? "gemini-2.5-flash-preview-tts";
const ASR_MODEL = process.env.GEMINI_ASR_MODEL ?? "gemini-2.5-flash";

interface AudioTask {
  key: string;
  voice: string;
  who: string;
  rawText: string;
  spoken: string;
  expectedKana: string;
  styleHint: string;
  priority: number;
}

interface VerifyItem {
  key: string;
  voice: string;
  who: string;
  rawText: string;
  expectedKana: string;
  asrText: string;
  asrKana: string;
  dist: number;
  maxAllowed: number;
  ok: boolean;
  attempts: number;
  usedKanaFallback: boolean;
}

/** 声のキャラクターごとの演出メモ（大学生の元気さ・りさ先生の可愛らしさなど）。 */
function styleHintFor(who: string | undefined, voice: string): string {
  if (who === "teacher" || who === "risa") {
    return "Speak in a slightly high-pitched, cute, warm, friendly young female Japanese teacher voice at a clear, slightly slow pace for JLPT N4 learners.";
  }
  if (who === "me" && voice === AVATAR_VOICE_PROFILES.m.geminiVoice) {
    return "Speak in a bright, youthful, energetic Japanese male college student voice at a clear, slightly slow pace for JLPT N4 learners.";
  }
  if (who === "me" && voice === AVATAR_VOICE_PROFILES.f.geminiVoice) {
    return "Speak in a bright, youthful, energetic Japanese female college student voice at a clear, slightly slow pace for JLPT N4 learners.";
  }
  if (who === "nexmax") {
    return "Speak in a cheerful, friendly, bright mascot guide voice in clear, slightly slow Japanese for JLPT N4 learners.";
  }
  return "Speak in natural, clear, slightly slow Japanese pronunciation suitable for JLPT N4 learners.";
}

function readJson<T>(relPath: string): T {
  return JSON.parse(readFileSync(join(ROOT, relPath), "utf8")) as T;
}

function kataToHira(s: string): string {
  return s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

function normKana(s: string): string {
  return kataToHira(s)
    .toLowerCase()
    .replace(/[\s\u3000「」『』（）()、。.,!?！？・…ー―〜~：:／/-]/g, "")
    .replace(/づ/g, "ず")
    .replace(/ぢ/g, "じ")
    .replace(/を/g, "お")
    .replace(/0/g, "ぜろ")
    .replace(/1/g, "いち")
    .replace(/2/g, "に")
    .replace(/3/g, "さん")
    .replace(/4/g, "よん")
    .replace(/5/g, "ご")
    .replace(/6/g, "ろく")
    .replace(/7/g, "なな")
    .replace(/8/g, "はち")
    .replace(/9/g, "きゅう");
}

function editDistance(a: string, b: string): number {
  const A = [...a];
  const B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= B.length; j += 1) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = cur;
  }
  return prev[B.length]!;
}

/** 優先度つきで全コンテンツから読み上げ対象 (voice, spoken) を重複排除して集める。 */
function collectAllTasks(): AudioTask[] {
  const map = new Map<string, AudioTask>();
  const baseEntries = readJson<{ entries: FuriganaEntry[] }>("content/furigana.json").entries;
  const baseIndex = buildFuriganaIndex(baseEntries);

  const add = (
    text: unknown,
    who: string | undefined,
    priority: number,
    index: FuriganaIndex = baseIndex,
    forceGender?: "m" | "f",
  ) => {
    if (typeof text !== "string" || !text.trim()) return;
    if (/\{[a-zA-Z0-9_]+\}|%[a-zA-Z0-9_]+%/.test(text)) return;
    const spoken = speakText(text);
    if (!spoken) return;

    if (who === "me" && !forceGender) {
      add(text, "me", priority, index, "m");
      add(text, "me", priority, index, "f");
      return;
    }

    const profile = voiceProfileFor(who, forceGender ?? "m");
    const voice = profile.geminiVoice;
    const key = audioEntryKey(voice, spoken);
    const expectedRaw = kanaOf(text, index) ?? text;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        voice,
        who: who ?? "nexmax",
        rawText: text,
        spoken,
        expectedKana: expectedRaw,
        styleHint: styleHintFor(who, voice),
        priority,
      });
    } else if (priority < existing.priority) {
      existing.priority = priority;
    }
  };

  // Priority 1: アバター声の試し聞き・ストーリー・ステージ選択あいさつ
  const uiText = readJson<{ text: Record<string, string> }>("content/ui.json").text;
  if (uiText["settings.voiceSample"]) {
    add(uiText["settings.voiceSample"], "me", 1, baseIndex, "m");
    add(uiText["settings.voiceSample"], "me", 1, baseIndex, "f");
  }
  if (uiText["select.welcome"]) add(uiText["select.welcome"], "nexmax", 1);
  for (const [k, v] of Object.entries(uiText)) {
    if (/^story\.\d+$/.test(k)) add(v, "nexmax", 1);
  }

  // Priority 2〜3: 全ステージ（stage1/2/3/3-adv を最優先、続けてその他ステージ）
  type Beat = {
    t: string;
    who?: string;
    text?: string;
    prompt?: string;
    hints?: string[];
    options?: { text: string; then?: Beat[] }[];
    else?: Record<string, Beat[]>;
  };
  const walkBeats = (beats: Beat[] | undefined, prio: number) => {
    for (const b of beats ?? []) {
      if (b.t === "say" && b.text) add(b.text, b.who ?? "nexmax", prio);
      if (b.t === "verdict" && b.text) add(b.text, "nexmax", prio);
      if (b.t === "objective") {
        for (const h of b.hints ?? []) add(h, "nexmax", prio);
      }
      if (b.t === "choice") {
        if (b.prompt) add(b.prompt, "nexmax", prio);
        for (const o of b.options ?? []) walkBeats(o.then, prio);
      }
      if (b.t === "wait" && b.else) {
        for (const arr of Object.values(b.else)) walkBeats(arr, prio);
      }
      // 服で 分かれる 台本（suit・other・funny・服の 名前。src/lib/outfit.ts）
      if (b.t === "by-outfit") {
        for (const [k, arr] of Object.entries(b))
          if (k !== "t" && Array.isArray(arr)) walkBeats(arr as Beat[], prio);
      }
    }
  };
  const coreStages = new Set(["stage1.json", "stage2.json", "stage3.json", "stage3-adv.json"]);
  const stageDir = join(ROOT, "content/stages");
  for (const file of readdirSync(stageDir)
    .filter((f) => f.endsWith(".json"))
    .sort()) {
    const prio = coreStages.has(file) ? 2 : 3;
    const stage = readJson<{ sections?: { beats?: Beat[] }[] }>(`content/stages/${file}`);
    for (const sec of stage.sections ?? []) walkBeats(sec.beats, prio);
  }

  // Priority 4: ライブラリの まんが（MangaStage.tsx と同じく nameReadings を先に置き換える）
  const mangaDir = join(ROOT, "content/library/manga");
  if (existsSync(mangaDir)) {
    for (const file of readdirSync(mangaDir)
      .filter((f) => f.endsWith(".json"))
      .sort()) {
      const m = readJson<{
        characters?: { name: string }[];
        furigana?: FuriganaEntry[];
        pages?: {
          panels?: {
            lines?: { speaker?: string; text: string }[];
          }[];
        }[];
      }>(`content/library/manga/${file}`);
      const own = new Map((m.furigana ?? []).map(([w, r]) => [w, r] as const));
      const nameReadings = (m.characters ?? []).flatMap((c) => {
        const r = own.get(c.name);
        return r ? [[c.name, r] as const] : [];
      });
      const merged = buildFuriganaIndex(mergeFuriganaEntries(baseEntries, m.furigana ?? []));
      for (const p of m.pages ?? []) {
        for (const pan of p.panels ?? []) {
          for (const line of pan.lines ?? []) {
            let lineText = line.text;
            for (const [w, r] of nameReadings) lineText = lineText.replaceAll(w, r);
            add(lineText, line.speaker ?? "narration", 4, merged);
          }
        }
      }
    }
  }

  // Priority 5: NMChat・会話練習・電話・豆知識・日本のなぜ？・食べ物ずかん
  const nmchatFile = readJson<{
    channels?: { messages?: { from?: string; lines?: string[] }[] }[];
  }>("content/nmchat.json");
  for (const ch of nmchatFile.channels ?? []) {
    for (const m of ch.messages ?? []) {
      if (m.lines?.length) add(m.lines.join(" "), m.from ?? "hendy", 5);
    }
  }
  const talksFile = readJson<{
    talks: {
      partner?: string;
      steps?: { ask?: string; say?: string }[];
      closing?: string;
      deep?: { open?: string; closing?: string; follows?: { ask?: string }[] };
    }[];
  }>("content/talks.json");
  for (const tk of talksFile.talks) {
    const npcWho = tk.partner ?? "hendy";
    for (const st of tk.steps ?? []) {
      if (st.ask) add(st.ask, npcWho, 5);
      if (st.say) add(st.say, "me", 5);
    }
    if (tk.closing) add(tk.closing, npcWho, 5);
    if (tk.deep?.open) add(tk.deep.open, npcWho, 5);
    if (tk.deep?.closing) add(tk.deep.closing, npcWho, 5);
    for (const fl of tk.deep?.follows ?? []) if (fl.ask) add(fl.ask, npcWho, 5);
  }
  const dengonFile = readJson<{
    calls?: { turns?: { lines?: string[] }[] }[];
  }>("content/dengon.json");
  for (const c of dengonFile.calls ?? []) {
    for (const turn of c.turns ?? []) {
      if (turn.lines?.length) add(turn.lines.join(" "), "nexmax", 5);
    }
  }
  const tipsFile = readJson<{ tips: { text: string; more?: string }[] }>("content/tips.json");
  for (const t of tipsFile.tips) {
    add(t.text, "nexmax", 5);
    if (t.more) add(`${t.text} ${t.more}`, "nexmax", 5);
  }
  const whysFile = readJson<{ whys: { text: string; more?: string }[] }>("content/whys.json");
  for (const w of whysFile.whys) {
    add(w.text, "nexmax", 5);
    if (w.more) add(`${w.text} ${w.more}`, "nexmax", 5);
  }
  const foodsFile = readJson<{ foods: { name: string }[] }>("content/foods.json");
  for (const f of foodsFile.foods) add(f.name, "nexmax", 5);

  // Priority 6: ことばノート・文法ノート
  const wordsFile = readJson<{
    words: { word: string; used?: { text: string }; example?: string }[];
  }>("content/words.json");
  for (const w of wordsFile.words) {
    add(w.word, "nexmax", 6);
    const kana = kanaOf(w.word, baseIndex);
    if (kana && kana !== w.word) add(kana, "nexmax", 6);
    if (w.used?.text) add(w.used.text, "nexmax", 6);
    if (w.example) add(w.example, "nexmax", 6);
  }
  const grammarFile = readJson<{
    items: { used?: { text: string }; example?: string }[];
  }>("content/grammar.json");
  for (const g of grammarFile.items) {
    if (g.used?.text) add(g.used.text, "nexmax", 6);
    if (g.example) add(g.example, "nexmax", 6);
  }

  return [...map.values()].sort((a, b) => a.priority - b.priority || a.key.localeCompare(b.key));
}

class QuotaExhaustedError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = "QuotaExhaustedError";
  }
}

function parse429(body: string): { isDaily: boolean; retryMs: number; summary: string } {
  const quotaIds: string[] = [];
  let retryMs = 0;
  let message: string;
  try {
    const parsed = JSON.parse(body) as {
      error?: {
        message?: string;
        details?: {
          retryDelay?: string;
          violations?: { quotaId?: string; quotaMetric?: string }[];
        }[];
      };
    };
    message = parsed.error?.message ?? "";
    for (const d of parsed.error?.details ?? []) {
      if (d.retryDelay) {
        const m = d.retryDelay.match(/(\d+(?:\.\d+)?)s/);
        if (m) retryMs = Math.max(retryMs, Math.ceil(Number(m[1]) * 1000));
      }
      for (const v of d.violations ?? []) {
        if (v.quotaId) quotaIds.push(v.quotaId);
      }
    }
  } catch {
    message = body.slice(0, 200);
  }
  const joined = `${quotaIds.join(",")} ${message}`;
  const isDaily = /PerDay|per.?day|daily|\bRPD\b/i.test(joined);
  const summary =
    quotaIds.length > 0 ? `${quotaIds.join(", ")} (retry=${retryMs}ms)` : message.slice(0, 180);
  return { isDaily, retryMs, summary };
}

/** Gemini 2.5 Flash TTS REST API で 1文を 24kHz 16-bit mono PCM として合成する。 */
async function synthesizePcm(
  apiKey: string,
  task: AudioTask,
  textOverride?: string,
): Promise<Buffer> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`;
  const target = textOverride ?? task.spoken;
  const prompt = `${task.styleHint} Read ONLY the following Japanese text aloud verbatim, with no greetings, comments, or answers:\n${target}`;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: task.voice } } },
        },
      }),
    });

    if (res.status === 429) {
      const body = await res.text();
      const info = parse429(body);
      if (info.isDaily) throw new QuotaExhaustedError(`日次上限: ${info.summary}`);
      const waitMs = Math.min(
        70_000,
        Math.max(info.retryMs ? info.retryMs + 1500 : 0, 3000 * 2 ** Math.min(attempt, 4)) +
          Math.floor(Math.random() * 900),
      );
      console.warn(`[TTS 429 RPM] ${(waitMs / 1000).toFixed(1)}s 待機 (${info.summary})`);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    if (res.status >= 500) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`TTS HTTP ${res.status}: ${body.slice(0, 250)}`);
    }
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[];
    };
    const b64 = json.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!b64) {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1000));
        continue;
      }
      throw new Error(`Empty audio data for ${task.key}`);
    }
    return Buffer.from(b64, "base64");
  }
  throw new QuotaExhaustedError(`TTS rate-limited after retries (${task.key})`);
}

/** 24kHz s16le mono PCM → 48kbps MP3 へ変換して保存し、MP3 バイト列を返す。 */
function encodeMp3(pcm: Buffer, outPath: string): Buffer {
  mkdirSync(join(outPath, ".."), { recursive: true });
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "s16le",
      "-ar",
      "24000",
      "-ac",
      "1",
      "-i",
      "pipe:0",
      "-codec:a",
      "libmp3lame",
      "-b:a",
      "48k",
      "-af",
      "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.08:start_threshold=-45dB,areverse",
      outPath,
    ],
    { input: pcm, stdio: ["pipe", "ignore", "ignore"] },
  );
  const mp3 = readFileSync(outPath);
  if (mp3.length < 900) {
    throw new Error(`Encoded MP3 too small (${mp3.length} bytes)`);
  }
  return mp3;
}

/** Gemini ASR（gemini-2.5-flash）で MP3 をひらがなで文字起こしして、実際に読まれた音を返す。 */
async function transcribeMp3(apiKey: string, mp3: Buffer): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${ASR_MODEL}:generateContent`;
  const b64 = mp3.toString("base64");

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: "Listen carefully to the Japanese speech in this audio clip and transcribe ONLY the exact spoken pronunciation in pure HIRAGANA (ひらがな only; write all kanji, katakana, numbers, and English letters strictly as pronounced in hiragana, e.g. せんにちまえせん, にじゅうよんぷん, あいてぃー). Do not add spaces, punctuation, quotes, notes, or explanations.",
              },
              { inlineData: { mimeType: "audio/mp3", data: b64 } },
            ],
          },
        ],
        generationConfig: { temperature: 0 },
      }),
    });
    if (res.status === 429) {
      const body = await res.text();
      const info = parse429(body);
      if (info.isDaily) throw new QuotaExhaustedError(`ASR日次上限: ${info.summary}`);
      const waitMs = Math.min(
        65_000,
        Math.max(info.retryMs ? info.retryMs + 1500 : 0, 2000 * 2 ** attempt),
      );
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    if (res.status >= 500) {
      await new Promise((r) => setTimeout(r, 1800 * (attempt + 1)));
      continue;
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`ASR HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    return (json.candidates?.[0]?.content?.parts?.[0]?.text ?? "").trim();
  }
  throw new Error("ASR retries exhausted");
}

let cachedTokenizer: kuromoji.Tokenizer<kuromoji.IpadicFeatures> | null = null;
async function getTokenizer(): Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures>> {
  if (cachedTokenizer) return cachedTokenizer;
  const tok = await new Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures>>((res, rej) =>
    kuromoji
      .builder({ dicPath: join(ROOT, "node_modules/kuromoji/dict") })
      .build((e, t) => (e ? rej(e) : res(t))),
  );
  cachedTokenizer = tok;
  return tok;
}

function toReadingKana(tok: kuromoji.Tokenizer<kuromoji.IpadicFeatures>, s: string): string {
  const spoken = speakText(s);
  const tokens = tok.tokenize(spoken);
  const raw = tokens.map((t) => t.reading || t.surface_form).join("");
  return normKana(raw);
}

/** 音声認識で MP3 の読みを検証する。 */
async function verifyMp3(
  apiKey: string,
  tok: kuromoji.Tokenizer<kuromoji.IpadicFeatures>,
  task: AudioTask,
  mp3: Buffer,
  attempts: number,
  usedKanaFallback: boolean,
): Promise<VerifyItem> {
  const asrText = await transcribeMp3(apiKey, mp3);
  const expKana = normKana(speakText(task.expectedKana));
  const asrKana = toReadingKana(tok, asrText);
  const dist = editDistance(expKana, asrKana);
  const maxAllowed = expKana.length <= 4 ? 1 : Math.max(2, Math.floor(expKana.length * 0.18));
  return {
    key: task.key,
    voice: task.voice,
    who: task.who,
    rawText: task.rawText,
    expectedKana: expKana,
    asrText,
    asrKana,
    dist,
    maxAllowed,
    ok: dist <= maxAllowed && asrKana.length > 0,
    attempts,
    usedKanaFallback,
  };
}

function scanExistingKeys(): string[] {
  if (!existsSync(AUDIO_DIR)) return [];
  const keys: string[] = [];
  for (const voiceDir of readdirSync(AUDIO_DIR, { withFileTypes: true })) {
    if (!voiceDir.isDirectory()) continue;
    for (const f of readdirSync(join(AUDIO_DIR, voiceDir.name))) {
      if (f.endsWith(".mp3")) keys.push(`${voiceDir.name}/${f.slice(0, -4)}`);
    }
  }
  return keys.sort();
}

function writeManifest(): number {
  mkdirSync(AUDIO_DIR, { recursive: true });
  const keys = scanExistingKeys();
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(keys)}\n`);
  return keys.length;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const prune = args.includes("--prune");
  const doVerify = args.includes("--verify");
  const verifyOnly = args.includes("--verify-only");
  const allowPartial = args.includes("--allow-partial");
  const limitIdx = args.indexOf("--limit");
  const rawLimit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : 0;
  const limit = rawLimit > 0 ? rawLimit : Infinity;
  const concIdx = args.indexOf("--concurrency");
  const concurrency = Math.max(1, concIdx >= 0 ? Number(args[concIdx + 1]) : 2);
  const maxMinIdx = args.indexOf("--max-minutes");
  const maxMinutes = maxMinIdx >= 0 ? Number(args[maxMinIdx + 1]) : 48;
  const maxMs = maxMinutes > 0 ? maxMinutes * 60_000 : Infinity;

  const tasks = collectAllTasks();
  const byVoice = new Map<string, number>();
  for (const t of tasks) byVoice.set(t.voice, (byVoice.get(t.voice) ?? 0) + 1);

  const validKeys = new Set(tasks.map((t) => t.key));
  const existing = new Set(scanExistingKeys());
  const pending = tasks.filter((t) => !existing.has(t.key));

  console.log(
    `対象音声: 全 ${tasks.length} 件 / 生成済み ${existing.size} 件 / 未生成 ${pending.length} 件`,
  );
  for (const [v, n] of [...byVoice.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  - ${v}: ${n} 件`);
  }

  if (prune) {
    let removed = 0;
    for (const k of existing) {
      if (!validKeys.has(k)) {
        unlinkSync(join(AUDIO_DIR, `${k}.mp3`));
        removed += 1;
      }
    }
    const total = writeManifest();
    console.log(`不要ファイル ${removed} 件を削除しました（manifest: ${total} 件）。`);
  }

  if (dryRun) return;

  const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey) {
    console.error("環境変数 GEMINI_API_KEY が設定されていません。");
    process.exit(1);
  }

  const tok = doVerify || verifyOnly ? await getTokenizer() : null;
  const queue = (verifyOnly ? tasks.filter((t) => existing.has(t.key)) : pending).slice(0, limit);
  if (queue.length === 0) {
    const total = writeManifest();
    console.log(`対象キューは空です（manifest: ${total} 件）。`);
    return;
  }

  let cursor = 0;
  let done = 0;
  let failed = 0;
  let quotaStopped = false;
  const report: VerifyItem[] = [];
  const started = Date.now();

  const worker = async () => {
    while (cursor < queue.length && !quotaStopped) {
      if (Date.now() - started >= maxMs) {
        quotaStopped = true;
        console.warn(`実行時間の上限（${maxMinutes}分）に達したため途中保存して終了します。`);
        break;
      }
      const idx = cursor++;
      const task = queue[idx]!;
      const outPath = join(AUDIO_DIR, `${task.key}.mp3`);
      try {
        if (verifyOnly) {
          const mp3 = readFileSync(outPath);
          const v = await verifyMp3(apiKey, tok!, task, mp3, 1, false);
          report.push(v);
          done += 1;
          if (!v.ok) {
            console.warn(
              `[ASR不一致] ${task.key} exp="${v.expectedKana}" asr="${v.asrText}" (${v.asrKana}) dist=${v.dist}`,
            );
          }
          continue;
        }

        // 生成（--verify 時は音声認識で自動検証し、ズレがあればひらがな指定で最大2回自動リトライ）
        let lastVerify: VerifyItem | null = null;
        for (let tryNum = 1; tryNum <= (doVerify ? 3 : 1); tryNum += 1) {
          const useKana = tryNum >= 2;
          const override = useKana ? speakText(task.expectedKana) : undefined;
          const pcm = await synthesizePcm(apiKey, task, override);
          const mp3 = encodeMp3(pcm, outPath);
          if (!doVerify) break;
          lastVerify = await verifyMp3(apiKey, tok!, task, mp3, tryNum, useKana);
          if (lastVerify.ok) break;
          console.warn(
            `[ASRリトライ ${tryNum}/3] ${task.key} exp="${lastVerify.expectedKana}" asr="${lastVerify.asrText}" dist=${lastVerify.dist}`,
          );
        }
        if (lastVerify) report.push(lastVerify);
        done += 1;
        if (done % 20 === 0 || done === queue.length) {
          const total = writeManifest();
          const sec = ((Date.now() - started) / 1000).toFixed(1);
          const okCount = report.filter((r) => r.ok).length;
          const asrStat = doVerify ? ` / ASR合格 ${okCount}/${report.length}` : "";
          console.log(
            `[${done}/${queue.length}] ${sec}s 経過 / 失敗 ${failed} 件${asrStat} / manifest ${total} 件`,
          );
        }
      } catch (err) {
        if (err instanceof QuotaExhaustedError) {
          quotaStopped = true;
          console.warn(`クォータ上限に達したため安全に中断します: ${err.message}`);
          break;
        }
        failed += 1;
        console.error(
          `失敗 [${task.key}] (${task.spoken.slice(0, 24)}): ${(err as Error).message}`,
        );
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const total = writeManifest();

  if (report.length > 0) {
    const flagged = report.filter((r) => !r.ok);
    writeFileSync(
      REPORT_PATH,
      `${JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          checked: report.length,
          passed: report.length - flagged.length,
          flaggedCount: flagged.length,
          retriedAndFixed: report.filter((r) => r.ok && r.attempts > 1).length,
          flagged,
        },
        null,
        2,
      )}\n`,
    );
    console.log(
      `音声認識チェック: 合格 ${report.length - flagged.length}/${report.length} 件（自動リトライ修正 ${report.filter((r) => r.ok && r.attempts > 1).length} 件 / 要確認 ${flagged.length} 件）`,
    );
  }

  console.log(
    `完了: 新規 ${done} 件 / 失敗 ${failed} 件 / 合計 manifest ${total} 件${quotaStopped ? "（上限到達のため途中保存）" : ""}`,
  );
  if (failed > 0 && !allowPartial) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

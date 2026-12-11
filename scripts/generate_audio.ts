/**
 * アプリ全体の「聞く」ボタン用 事前音声ファイル（public/audio/<voice>/<hash>.mp3）を
 * Gemini TTS（gemini-2.5-flash-preview-tts）で一括生成するスクリプト。
 *
 * 使い方:
 *   npm run audio:generate -- --dry-run            # 件数と声の内訳だけ確認（API 不使用）
 *   GEMINI_API_KEY=... npm run audio:generate      # 未生成の音声だけ生成して manifest.json を更新
 *   GEMINI_API_KEY=... npm run audio:generate -- --limit 50 --concurrency 4
 *   npm run audio:generate -- --prune              # 使われていない古い mp3 を削除
 *
 * 安全上の決まり:
 * - API キーは環境変数 GEMINI_API_KEY からのみ読み、ファイルには一切書き出さない。
 * - 既に生成済みの mp3 はスキップするので、途中で止まってもそのまま続きから再開できる。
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
import { audioEntryKey } from "../src/lib/audio-hash";
import { setRuntimeSpeakReadings, speakText } from "../src/lib/speak-text";
import { AVATAR_VOICE_PROFILES, voiceProfileFor } from "../src/lib/speaker-voices";
import { buildFuriganaIndex, kanaOf, type FuriganaEntry } from "../src/lib/text/furigana";

const ROOT = join(import.meta.dirname, "..");
const AUDIO_DIR = join(ROOT, "public/audio");
const MANIFEST_PATH = join(AUDIO_DIR, "manifest.json");
const TTS_MODEL = process.env.GEMINI_TTS_MODEL ?? "gemini-2.5-flash-preview-tts";

interface AudioTask {
  key: string;
  voice: string;
  spoken: string;
  styleHint: string;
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

/** 全コンテンツから読み上げ対象 (voice, spoken) を重複排除して集める。 */
function collectAllTasks(): AudioTask[] {
  const map = new Map<string, AudioTask>();

  const add = (text: unknown, who?: string, forceGender?: "m" | "f") => {
    if (typeof text !== "string" || !text.trim()) return;
    // 実行時の変数置換（{name} や %n% 等）を含む文は動的なので事前生成から外す
    if (/\{[a-zA-Z0-9_]+\}|%[a-zA-Z0-9_]+%/.test(text)) return;
    const spoken = speakText(text);
    if (!spoken) return;

    if (who === "me" && !forceGender) {
      // アバター（me）のセリフは男性・女性の両方の声で事前生成する
      add(text, "me", "m");
      add(text, "me", "f");
      return;
    }

    const profile = voiceProfileFor(who, forceGender ?? "m");
    const voice = profile.geminiVoice;
    const key = audioEntryKey(voice, spoken);
    if (!map.has(key)) {
      map.set(key, { key, voice, spoken, styleHint: styleHintFor(who, voice) });
    }
  };

  // 1. 全ステージ（台本のセリフ・ヒント・選択肢・正誤判定を再帰的に収集）
  type Beat = {
    t: string;
    who?: string;
    text?: string;
    prompt?: string;
    hints?: string[];
    options?: { text: string; then?: Beat[] }[];
    else?: Record<string, Beat[]>;
  };
  const walkBeats = (beats: Beat[] | undefined) => {
    for (const b of beats ?? []) {
      if (b.t === "say" && b.text) add(b.text, b.who ?? "nexmax");
      if (b.t === "verdict" && b.text) add(b.text, "nexmax");
      if (b.t === "objective") {
        for (const h of b.hints ?? []) add(h, "nexmax");
      }
      if (b.t === "choice") {
        if (b.prompt) add(b.prompt, "nexmax");
        for (const o of b.options ?? []) walkBeats(o.then);
      }
      if (b.t === "wait" && b.else) {
        for (const arr of Object.values(b.else)) walkBeats(arr);
      }
    }
  };
  const stageDir = join(ROOT, "content/stages");
  for (const file of readdirSync(stageDir)
    .filter((f) => f.endsWith(".json"))
    .sort()) {
    const stage = readJson<{ sections?: { beats?: Beat[] }[] }>(`content/stages/${file}`);
    for (const sec of stage.sections ?? []) walkBeats(sec.beats);
  }

  // 2. ことばノート（見出し語・WordQuiz用かな・使われた文・例文）
  const furiganaData = readJson<{ entries: FuriganaEntry[] }>("content/furigana.json");
  const furiganaIndex = buildFuriganaIndex(furiganaData.entries);
  const wordsFile = readJson<{
    words: { word: string; used?: { text: string }; example?: string }[];
  }>("content/words.json");
  for (const w of wordsFile.words) {
    add(w.word, "nexmax");
    const kana = kanaOf(w.word, furiganaIndex);
    if (kana && kana !== w.word) add(kana, "nexmax");
    if (w.used?.text) add(w.used.text, "nexmax");
    if (w.example) add(w.example, "nexmax");
  }

  // 3. 文法ノート（使われた文・例文）
  const grammarFile = readJson<{
    items: { used?: { text: string }; example?: string }[];
  }>("content/grammar.json");
  for (const g of grammarFile.items) {
    if (g.used?.text) add(g.used.text, "nexmax");
    if (g.example) add(g.example, "nexmax");
  }

  // 4. 豆知識・日本のなぜ？（TipCard.tsx の speakBody と完全一致させる）・食べ物ずかん
  const tipsFile = readJson<{ tips: { text: string; more?: string }[] }>("content/tips.json");
  for (const t of tipsFile.tips) {
    add(t.text, "nexmax");
    if (t.more) add(`${t.text} ${t.more}`, "nexmax");
  }
  const whysFile = readJson<{ whys: { text: string; more?: string }[] }>("content/whys.json");
  for (const w of whysFile.whys) {
    add(w.text, "nexmax");
    if (w.more) add(`${w.text} ${w.more}`, "nexmax");
  }
  const foodsFile = readJson<{ foods: { name: string }[] }>("content/foods.json");
  for (const f of foodsFile.foods) add(f.name, "nexmax");

  // 5. NMChat（NMChat.tsx の lines.join(" ") と完全一致）・会話練習（talks.json）
  const nmchatFile = readJson<{
    channels?: { messages?: { from?: string; lines?: string[] }[] }[];
  }>("content/nmchat.json");
  for (const ch of nmchatFile.channels ?? []) {
    for (const m of ch.messages ?? []) {
      if (m.lines?.length) add(m.lines.join(" "), m.from ?? "hendy");
    }
  }
  const talksFile = readJson<{
    talks: {
      who?: string;
      steps?: { ask?: string; say?: string }[];
      close?: string;
      deep?: { open?: string; closing?: string; follows?: { ask?: string }[] };
    }[];
  }>("content/talks.json");
  for (const tk of talksFile.talks) {
    const npcWho = tk.who ?? "hendy";
    for (const st of tk.steps ?? []) {
      if (st.ask) add(st.ask, npcWho);
      if (st.say) add(st.say, "me");
    }
    if (tk.close) add(tk.close, npcWho);
    if (tk.deep?.open) add(tk.deep.open, npcWho);
    if (tk.deep?.closing) add(tk.deep.closing, npcWho);
    for (const fl of tk.deep?.follows ?? []) if (fl.ask) add(fl.ask, npcWho);
  }

  // 6. UI 固定文（ストーリー・アバター声の試し聞き・ステージ選択あいさつ）
  const ui = readJson<Record<string, unknown>>("content/ui.json");
  const walkUi = (obj: unknown, path: string) => {
    if (typeof obj === "string") {
      if (path.startsWith("story.p")) add(obj, "nexmax");
      if (path === "avatar.voiceSample") {
        add(obj, "me", "m");
        add(obj, "me", "f");
      }
      if (path === "select.welcome" || path === "select.welcomeBack") add(obj, "risa");
      return;
    }
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      for (const [k, v] of Object.entries(obj)) walkUi(v, path ? `${path}.${k}` : k);
    }
  };
  walkUi(ui, "");

  // 7. ライブラリの まんが（各登場人物の声＋まんが固有の読み）
  const mangaDir = join(ROOT, "content/library/manga");
  if (existsSync(mangaDir)) {
    for (const file of readdirSync(mangaDir)
      .filter((f) => f.endsWith(".json"))
      .sort()) {
      const m = readJson<{
        furigana?: [string, string][];
        pages?: {
          panels?: {
            caption?: string;
            lines?: { speaker?: string; text: string }[];
          }[];
        }[];
      }>(`content/library/manga/${file}`);
      setRuntimeSpeakReadings(m.furigana ?? []);
      for (const p of m.pages ?? []) {
        for (const pan of p.panels ?? []) {
          if (pan.caption) add(pan.caption, "narration");
          for (const line of pan.lines ?? []) {
            add(line.text, line.speaker ?? "narration");
          }
        }
      }
    }
    setRuntimeSpeakReadings([]);
  }

  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** Gemini 2.5 Flash TTS REST API で 1文を 24kHz 16-bit mono PCM として合成する。 */
async function synthesizePcm(apiKey: string, task: AudioTask): Promise<Buffer> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`;
  const prompt = `${task.styleHint} Read ONLY the following Japanese text aloud verbatim, with no greetings, comments, or answers:\n${task.spoken}`;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: task.voice },
            },
          },
        },
      }),
    });

    if (res.status === 429 || res.status >= 500) {
      const waitMs = Math.min(30_000, 1500 * 2 ** attempt + Math.floor(Math.random() * 500));
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`HTTP ${res.status}: ${body.slice(0, 300)}`);
    }
    const json = (await res.json()) as {
      candidates?: {
        content?: {
          parts?: { inlineData?: { data?: string; mimeType?: string } }[];
        };
      }[];
    };
    const b64 = json.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!b64) {
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      throw new Error(`Empty audio data for ${task.key}`);
    }
    return Buffer.from(b64, "base64");
  }
  throw new Error(`Retries exhausted for ${task.key}`);
}

/** 24kHz s16le mono PCM → 48kbps MP3 へ変換して保存する。 */
function encodeMp3(pcm: Buffer, outPath: string): void {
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
  const limitIdx = args.indexOf("--limit");
  const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : Infinity;
  const concIdx = args.indexOf("--concurrency");
  const concurrency = Math.max(1, concIdx >= 0 ? Number(args[concIdx + 1]) : 4);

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

  const queue = pending.slice(0, limit);
  if (queue.length === 0) {
    const total = writeManifest();
    console.log(`未生成の音声はありません（manifest: ${total} 件）。`);
    return;
  }

  let cursor = 0;
  let done = 0;
  let failed = 0;
  const started = Date.now();

  const worker = async () => {
    while (cursor < queue.length) {
      const idx = cursor++;
      const task = queue[idx]!;
      const outPath = join(AUDIO_DIR, `${task.key}.mp3`);
      try {
        const pcm = await synthesizePcm(apiKey, task);
        encodeMp3(pcm, outPath);
        done += 1;
        if (done % 25 === 0 || done === queue.length) {
          const total = writeManifest();
          const sec = ((Date.now() - started) / 1000).toFixed(1);
          console.log(
            `[${done}/${queue.length}] ${sec}s 経過 / 失敗 ${failed} 件 / manifest ${total} 件`,
          );
        }
      } catch (err) {
        failed += 1;
        console.error(
          `失敗 [${task.key}] (${task.spoken.slice(0, 24)}): ${(err as Error).message}`,
        );
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const total = writeManifest();
  console.log(`完了: 新規 ${done} 件 / 失敗 ${failed} 件 / 合計 manifest ${total} 件`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

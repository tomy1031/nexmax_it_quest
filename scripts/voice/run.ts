/**
 * セリフの 音声づくり（docs/design/14_音声づくり.md）。
 *
 *   npm run voice -- list                              選べる 対象と、作り置きの 数
 *   npm run voice -- plan  --target stage:ame          作る 文の 一覧（Gemini を 使わない）
 *   npm run voice -- make  --target stage:ame [--only id,id] [--limit 10] [--minutes 90]
 *   npm run voice -- check --target stage:ame [--only id,id]   作り置きを 聞き直すだけ
 *
 * make と check は 環境変数 GEMINI_API_KEY が 要る（ふだんは GitHub Actions の 中で 動かす）。
 * 結果は voice-report/（report.json・report.md・不合格の 音）に 出る。
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pcmToWavBytes, SAMPLE_RATE } from "../../src/lib/listening/wav.ts";
import { geminiAsk, judgeBatch } from "./judge.ts";
import { readLedgers, saveMp3, soundPath, writeLedger, type LedgerEntry } from "./ledger.ts";
import { collectLines, listTargets, type VoiceLine } from "./lines.ts";
import { isQuota, speakOnce, VOICE_MODELS } from "./live.ts";
import { BATCH, makeVoices } from "./make.ts";
import { reportMarkdown, type Report } from "./report.ts";

const OUT = "voice-report";
/** つづけて つなぐと 断られる（無料枠の Live は 1分あたりの つなぎの 数が 少ない）ので 間を あける。 */
const GAP_MS = 6_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 混雑や 1分あたりの 上限は 待って もう 一度。待っても だめなら そのまま 投げる。 */
async function retry<T>(job: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i += 1) {
    try {
      return await job();
    } catch (e) {
      if (i >= 2 || !(isQuota(e) || /\b50[03]\b|UNAVAILABLE|overloaded/i.test(String(e)))) throw e;
      await sleep(isQuota(e) ? 65_000 : 15_000);
    }
  }
}

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error("GEMINI_API_KEY が ありません（GitHub の Secrets に 入れて ください）");
  return key;
}

function writeReport(report: Report): void {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(OUT, "report.md"), reportMarkdown(report));
  console.log(reportMarkdown(report));
}

async function make(
  target: string,
  only: Set<string> | null,
  limit: number | undefined,
  minutes: number,
): Promise<void> {
  const { lines, skipped } = collectLines(target);
  const have = new Map<string, LedgerEntry>();
  for (const l of readLedgers())
    for (const e of l.entries) if (existsSync(soundPath(e.id))) have.set(e.id, e);
  // only で 名指しした 文は、もう あっても 作り直す
  let todo: VoiceLine[] = lines.filter((l) => (only ? only.has(l.id) : !have.has(l.id)));
  if (only && todo.length !== only.size) {
    const known = new Set(todo.map((l) => l.id));
    throw new Error(
      `この 教材に 無い id です: ${[...only].filter((x) => !known.has(x)).join(", ")}`,
    );
  }
  if (limit !== undefined) todo = todo.slice(0, limit);

  let model = "";
  let result: Awaited<ReturnType<typeof makeVoices>> = { passed: [], failed: [], left: [] };
  if (todo.length > 0) {
    const key = apiKey();
    const judge = geminiAsk(key, retry);
    const speak = async (voice: string, text: string) => {
      await sleep(GAP_MS);
      if (model) return retry(() => speakOnce(key, model, voice, text));
      let last: unknown;
      for (const m of VOICE_MODELS) {
        try {
          const pcm = await retry(() => speakOnce(key, m, voice, text));
          model = m;
          return pcm;
        } catch (e) {
          last = e;
        }
      }
      throw last;
    };
    result = await makeVoices(
      todo,
      { speak, ask: judge.ask, judgeName: judge.model, log: (s) => console.log(s) },
      { deadline: Date.now() + minutes * 60_000 },
    );
  }

  const checkedAt = new Date().toISOString();
  for (const { line, pcm, verdict } of result.passed) {
    saveMp3(line.id, pcmToWavBytes(pcm));
    const { id, where, who, voice, text, spoken } = line;
    const seconds = Math.round((pcm.byteLength / 2 / SAMPLE_RATE) * 10) / 10;
    // prettier-ignore
    have.set(id, { id, where, who, voice, text, spoken, seconds, model, judge: verdict.judge, heard: verdict.heard, checkedAt });
  }
  // prettier-ignore
  writeLedger(target, lines.map((l) => l.id), [...have.values()]);

  for (const f of result.failed) {
    if (!f.pcm) continue;
    mkdirSync(join(OUT, "ng"), { recursive: true });
    writeFileSync(join(OUT, "ng", `${f.line.id}.wav`), pcmToWavBytes(f.pcm));
  }
  writeReport({
    target,
    mode: "make",
    total: lines.length,
    ready: lines.filter((l) => have.has(l.id)).length,
    passed: result.passed.map((p) => ({
      ...brief(p.line),
      heard: p.verdict.heard,
      tries: p.tries,
    })),
    failed: result.failed.map((f) => ({ ...brief(f.line), reasons: f.reasons, heard: f.heard })),
    left: result.left.map(brief),
    skipped,
    stopped: result.stopped,
  });
  // 1つも 合格しないまま 止まった ときは、失敗と して 終わる（キーの まちがい などに 気づける ように）
  if (result.stopped && result.passed.length === 0) process.exitCode = 1;
}

async function check(target: string, only: Set<string> | null): Promise<void> {
  const { lines, skipped } = collectLines(target);
  const items = lines.filter((l) => existsSync(soundPath(l.id)) && (!only || only.has(l.id)));
  const judge = geminiAsk(apiKey(), retry);
  // prettier-ignore
  const report: Report = { target, mode: "check", total: lines.length, ready: items.length, passed: [], failed: [], left: [], skipped };
  for (let at = 0; at < items.length; at += BATCH) {
    const batch = items.slice(at, at + BATCH);
    try {
      const verdicts = await judgeBatch(
        batch.map((line) => ({
          line,
          sound: { data: readFileSync(soundPath(line.id)), mime: "audio/mp3" },
        })),
        judge.ask,
        judge.model,
      );
      batch.forEach((line, i) => {
        const v = verdicts[i]!;
        if (v.ok) report.passed.push({ ...brief(line), heard: v.heard, tries: 0 });
        else report.failed.push({ ...brief(line), reasons: v.reasons, heard: v.heard });
      });
    } catch (e) {
      report.stopped = String(e).slice(0, 300);
      report.left = items.slice(at).map(brief);
      break;
    }
  }
  writeReport(report);
  if (report.stopped) process.exitCode = 1;
}

const brief = ({ id, where, who, voice, text, kana }: VoiceLine) => ({
  id,
  where,
  who,
  voice,
  text,
  kana,
});

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    target: { type: "string" },
    only: { type: "string" },
    limit: { type: "string" },
    minutes: { type: "string" },
  },
});
const num = (name: string, v: string | undefined) => {
  if (!v?.trim()) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`--${name} は 1以上の 数です: ${v}`);
  return n;
};
const only = values.only?.trim() ? new Set(values.only.split(/[\s,]+/).filter(Boolean)) : null;

try {
  const mode = positionals[0];
  if (mode === "list") {
    for (const t of listTargets()) {
      const { lines, skipped } = collectLines(t);
      const ready = lines.filter((l) => existsSync(soundPath(l.id))).length;
      console.log(
        `${t}\t${ready}/${lines.length}文${skipped.length ? `（作らない ${skipped.length}文）` : ""}`,
      );
    }
  } else if (mode === "plan" && values.target) {
    const { lines, skipped } = collectLines(values.target);
    for (const l of lines)
      console.log(
        `${existsSync(soundPath(l.id)) ? "あり" : "なし"}\t${l.id}\t${l.voice}\t${l.who}\t${l.text}`,
      );
    for (const s of skipped) console.log(`作らない\t${s.who}\t${s.text}\t${s.why}`);
  } else if ((mode === "make" || mode === "check") && values.target) {
    rmSync(OUT, { recursive: true, force: true });
    if (mode === "make")
      await make(
        values.target,
        only,
        num("limit", values.limit),
        num("minutes", values.minutes) ?? 90,
      );
    else await check(values.target, only);
  } else {
    throw new Error("使い方: npm run voice -- list | plan | make | check --target stage:ame");
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
}

/** 作り置きの 声の 表（content/voices/<教材>.json）と 音の ファイル（public/audio/voices/）。 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface LedgerEntry {
  id: string;
  where: string;
  who: string;
  voice: string;
  text: string;
  spoken: string;
  seconds: number;
  model: string;
  /** 聞いて 確かめた モデルと、聞こえた かな。 */
  judge: string;
  heard: string;
  checkedAt: string;
}

export interface Ledger {
  $comment: string;
  target: string;
  clips: string[];
  entries: LedgerEntry[];
}

const LEDGERS = "content/voices";
const SOUNDS = "public/audio/voices";
const COMMENT =
  "GitHub Actions「セリフの音声づくり」が 書く。手で 直さない（docs/design/14_音声づくり.md）。アプリは clips だけを 読む。";

export const ledgerPath = (target: string, root = ".") =>
  join(root, LEDGERS, `${target.replace(":", "-")}.json`);
export const soundPath = (id: string, root = ".") => join(root, SOUNDS, `${id}.mp3`);

export function readLedgers(root = "."): Ledger[] {
  const dir = join(root, LEDGERS);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Ledger);
}

/** 今の 教材に ある 文だけを 並べて 表を 書き、どの 表からも 使われない 音を 消す。 */
export function writeLedger(
  target: string,
  order: readonly string[],
  entries: readonly LedgerEntry[],
  root = ".",
): void {
  const by = new Map(entries.map((e) => [e.id, e]));
  const kept = order.flatMap((id) => by.get(id) ?? []);
  mkdirSync(join(root, LEDGERS), { recursive: true });
  const ledger: Ledger = {
    $comment: COMMENT,
    target,
    clips: kept.map((e) => e.id),
    entries: kept,
  };
  writeFileSync(ledgerPath(target, root), `${JSON.stringify(ledger, null, 2)}\n`);
  const used = new Set(readLedgers(root).flatMap((l) => l.clips));
  const dir = join(root, SOUNDS);
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir))
    if (f.endsWith(".mp3") && !used.has(f.slice(0, -4))) rmSync(join(dir, f));
}

/** WAV を 小さい mp3 に して 置く（ffmpeg）。 */
export function saveMp3(id: string, wav: Uint8Array, root = "."): void {
  mkdirSync(join(root, SOUNDS), { recursive: true });
  const r = spawnSync(
    "ffmpeg",
    // prettier-ignore
    ["-y", "-loglevel", "error", "-f", "wav", "-i", "pipe:0", "-ac", "1", "-b:a", "48k", soundPath(id, root)],
    { input: wav },
  );
  if (r.error || r.status !== 0)
    throw new Error(`mp3 に できません: ${r.error?.message ?? r.stderr.toString()}`);
}

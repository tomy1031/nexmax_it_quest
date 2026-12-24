import type { ListeningFile, ListeningLines } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { KANA_WORDS_IN_KANJI } from "@/lib/text/kana-tables";
import type { FuriganaIndex } from "@/lib/text/furigana";
import {
  buildSoundsIndex,
  createListening,
  isFullyRevealed,
  preOpenListening,
  replayListening,
  revealRate,
  submitListening,
  type LogEntry,
  type ListeningState,
} from "@/lib/listening/checks";

/**
 * 1文ずつ 3段階で 聞く（docs/design/16_社長の話.md）。画面に よらない 計算だけ（tests/listening-lines.test.ts）。
 *
 * ① 音を 取る: 文を 聞いて、聞こえた 言葉を 書く。今ある 虫食いリスニングと 同じ 判定（checks.ts）を **1文ごと** に 使い、
 *    開いた 割合（revealRate）を ％で 出す。
 * ② 絵で 意味を 選ぶ: ①が unlockRate（50）％を **こえた** とき、または 先生の パスワードで 開く。
 * ③ 行動で 答える: 意味の ある 文だけ（教材の works[i].action）。
 */

/** その 文だけの 聞きとりの 状態（キーワードは その 文に 出る ものだけ）。 */
export function startLine(
  file: ListeningFile,
  index: number,
  inputs: readonly string[] = [],
  furigana: FuriganaIndex = FURIGANA,
): ListeningState {
  const text = file.script[index]?.text ?? "";
  const fresh = createListening(
    text,
    file.keywords.filter((k) => text.includes(k)),
    file.check,
    furigana,
    buildSoundsIndex([...file.sounds, ...KANA_WORDS_IN_KANJI]),
  );
  const opened = preOpenListening(fresh, file.preOpen);
  return inputs.length ? replayListening(opened, inputs) : opened;
}

/**
 * 書いた 文を 言葉に 分ける。空白・読点・句点で 区切った ものを 1つずつ 入れる
 * （文を まるごと 書いても、言葉ごとに 書いても 当たる。1か所 まちがえても、ほかの 所は 開く）。
 * 「4,000円」の けたの 点では 切らない（「4000円」と 書いても 同じ）。
 */
export function splitHeard(raw: string): string[] {
  return raw
    .replace(/(\d)[,，](?=\d{3})/gu, "$1")
    .split(/[\s\u3000、。，．,.!?！？「」]+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 書いた 文を 入れる。入れた 言葉ごとの 結果（新しい 順）も 返す。 */
export function submitHeard(
  state: ListeningState,
  raw: string,
): { state: ListeningState; entries: LogEntry[]; accepted: string[] } {
  let next = state;
  const entries: LogEntry[] = [];
  const accepted: string[] = [];
  for (const piece of splitHeard(raw)) {
    const after = submitListening(next, piece);
    const entry = after.log[0];
    if (after !== next && entry) {
      entries.unshift(entry);
      if (HIT_KINDS.has(entry.kind)) accepted.push(piece);
    }
    next = after;
  }
  return { state: next, entries, accepted };
}

/** 当たり（開く）の 種類。 */
export const HIT_KINDS: ReadonlySet<string> = new Set([
  "keyword",
  "hiragana",
  "contains",
  "partial",
]);

/** いまの ％（四捨五入。1字でも 残って いれば 100 と 言わない）。 */
export const linePercent = (state: ListeningState): number => revealRate(state);
export const lineFull = (state: ListeningState): boolean => isFullyRevealed(state);

/** 絵の 問題を 出して よいか（％が unlockRate を こえた、または パスワードで 開けた）。 */
export function canOpenPicture(percent: number, unlockRate: number, unlocked: boolean): boolean {
  return unlocked || percent > unlockRate;
}

/** 書いた 文の 判定（先生の 画面）: 100％ = 正解・unlockRate を こえた = おしい・それより 下 = 不正解。 */
export function hearResult(percent: number, unlockRate: number): "ok" | "part" | "ng" {
  if (percent >= 100) return "ok";
  return percent > unlockRate ? "part" : "ng";
}

/** その 文の 段（どこまで 終わったか）。 */
export interface LineProgress {
  /** 絵の 問題の 1回目の 答え（ok／ng）。まだなら 無し。 */
  picture?: "ok" | "ng";
  /** 行動の 1回目の 答え。 */
  action?: "ok" | "ng";
  /** パスワードで 開けた。 */
  unlocked?: boolean;
  /** いちばん 高かった ％。 */
  best?: number;
}

/** その 文が「終わった」（絵と、あれば 行動に 答えた）か。次の 文に 進んで よい。 */
export function lineDone(
  lines: ListeningLines,
  index: number,
  p: LineProgress | undefined,
): boolean {
  const work = lines.works[index];
  if (!work || !p?.picture) return false;
  return !work.action || p.action !== undefined;
}

/** つぎに 遊ぶ 文（まだ 終わって いない いちばん 前の 文。全部 終わったら 文の 数）。 */
export function nextLine(lines: ListeningLines, progress: Record<number, LineProgress>): number {
  for (let i = 0; i < lines.works.length; i += 1) if (!lineDone(lines, i, progress[i])) return i;
  return lines.works.length;
}

/** 1文ずつの 位置（その 文の 中の 位置）を、台本 全体の 位置に 直す（3D の 大きな 画面が 読む）。 */
export function toGlobal(
  revealedByLine: readonly ReadonlySet<number>[],
  starts: readonly number[],
): Set<number> {
  const out = new Set<number>();
  revealedByLine.forEach((set, i) => {
    const s = starts[i] ?? 0;
    for (const k of set) out.add(s + k);
  });
  return out;
}

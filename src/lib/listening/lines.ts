import type { ListeningFile, ListeningLines } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { KANA_WORDS_IN_KANJI } from "@/lib/text/kana-tables";
import type { FuriganaIndex } from "@/lib/text/furigana";
import {
  buildSoundsIndex,
  createListening,
  isFullyRevealed,
  preOpenListening,
  rateOf,
  replayListening,
  revealRate,
  shownCount,
  submitListening,
  type HitKind,
  type ListeningState,
} from "@/lib/listening/checks";

/**
 * 全体を 聞いて うめる（docs/design/16_社長の話.md §12）。画面に よらない 計算だけ（tests/listening-lines.test.ts）。
 *
 * ① 話を 最初から 最後まで 聞いて、聞こえた 言葉を 書く。入れる 所は 1つで、どの 文の 言葉でも 当たる。
 *    判定は 虫食いリスニング（checks.ts）を 文ごとに 使い、％は 全部の 文を 合わせた 割合。
 * ② 話の 中身の 問題: ％が unlockRate（50）を **こえた** とき、または 先生の パスワードで 開く。
 * ③ 行動で 答える。
 * ①が 50％を こえた あとは、文ごとに 聞いて 100％を めざせる。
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

/** 書いた 言葉 1つの 結果（画面の 札）。 */
export interface HeardPiece {
  text: string;
  kind: HitKind;
}

/** 当たらなかった ときに 出す 種類の 順（手がかりに なる ものを 先に）。 */
const NEAR: readonly HitKind[] = ["repeat", "partway", "close", "romaji", "tooShort", "miss"];

/**
 * 書いた 文を、話の 全部の 文に 入れる。言葉ごとに、出て くる 文を 全部 開く。
 * accepted は 文ごとの 当たった 言葉（保存する）。当たらない 文の 状態は 変えない。
 */
export function submitWhole(
  states: readonly ListeningState[],
  raw: string,
): { states: ListeningState[]; pieces: HeardPiece[]; accepted: Record<number, string[]> } {
  const next = [...states];
  const pieces: HeardPiece[] = [];
  const accepted: Record<number, string[]> = {};
  for (const text of splitHeard(raw)) {
    const near = new Set<HitKind>();
    let hit: HitKind | null = null;
    next.forEach((s, i) => {
      const after = submitListening(s, text);
      const kind = after === s ? undefined : after.log[0]?.kind;
      if (!kind) return;
      if (!HIT_KINDS.has(kind)) {
        near.add(kind);
        return;
      }
      if (hit !== "keyword") hit = kind;
      next[i] = after;
      (accepted[i] ??= []).push(text);
    });
    pieces.push({ text, kind: hit ?? NEAR.find((k) => near.has(k)) ?? "miss" });
  }
  return { states: next, pieces, accepted };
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

/** 話の 中身の 問題を 出して よいか（％が unlockRate を こえた、または パスワードで 開けた）。 */
export function canOpenQuestions(percent: number, unlockRate: number, unlocked: boolean): boolean {
  return unlocked || percent > unlockRate;
}

/** 書いた 文の 判定（先生の 画面）: 100％ = 正解・unlockRate を こえた = おしい・それより 下 = 不正解。 */
export function hearResult(percent: number, unlockRate: number): "ok" | "part" | "ng" {
  if (percent >= 100) return "ok";
  return percent > unlockRate ? "part" : "ng";
}

/** 話 全体の ％（全部の 文の 開いた 字 ÷ 全部の 字）。 */
export function wholePercent(states: readonly ListeningState[]): number {
  let shown = 0;
  let total = 0;
  for (const s of states) {
    shown += shownCount(s);
    total += s.hideableCount;
  }
  return rateOf(shown, total);
}

/** 文ごとの 記録（いちばん 高かった ％）。 */
export interface LineProgress {
  best?: number;
}

type Answer = "ok" | "ng";

/** 話 1本の 記録（どこまで 終わったか）。答えは 1回目だけ 残す。 */
export interface WholeProgress {
  /** 全体の いちばん 高かった ％。 */
  best?: number;
  /** パスワードで 開けた。 */
  unlocked?: boolean;
  questions?: Record<number, Answer>;
  actions?: Record<number, Answer>;
}

export type ListenStep =
  { phase: "question"; at: number } | { phase: "action"; at: number } | { phase: "finish" };

/** つぎの 問題（中身 → 行動 → まとめ）。 */
export function nextStep(lines: ListeningLines, p: WholeProgress): ListenStep {
  const q = lines.questions.findIndex((_, i) => !p.questions?.[i]);
  if (q >= 0) return { phase: "question", at: q };
  const a = lines.actions.findIndex((_, i) => !p.actions?.[i]);
  if (a >= 0) return { phase: "action", at: a };
  return { phase: "finish" };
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

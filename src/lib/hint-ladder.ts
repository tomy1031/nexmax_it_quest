import type { HintLadder } from "@/content/schema";

/**
 * 3段の ヒント（docs/design/12_1日目の流れ.md §3）の 決まりだけを 置く所（画面にも 3D にも さわらない。単体テストで 確かめる）。
 * 1 言葉（ことばカード）→ 2 見る所（光らせる＋短い 1文）→ 3 答えに 近い 1文。
 * 画面の 部品は src/ui/hud/HintLadder.tsx、3D の 目当ての 自動の 段は src/stages/runner.ts。
 */

/** 段の いちばん 上。 */
export const LADDER_STEPS = 3;
/** 段を 1つ 開いてから、次の 段を 押せる までの 時間（連打で 3段目まで 飛ばない）。 */
export const STEP_GAP_MS = 10_000;
/** 止まって いると 💡 が ゆれて「ヒントが あります」と 知らせる までの 時間（自動では 開かない）。 */
export const IDLE_NUDGE_MS = 25_000;
/** テスト（?fast=1）の ときの 時間の 倍率（runner の 待ち時間と 同じ 考え）。 */
export const FAST_SCALE = 0.01;

export interface LadderTiming {
  gapMs: number;
  idleMs: number;
}

export function ladderTiming(fast: boolean): LadderTiming {
  const k = fast ? FAST_SCALE : 1;
  return { gapMs: STEP_GAP_MS * k, idleMs: IDLE_NUDGE_MS * k };
}

/** パネルの 中の 💡 の 状態。level は 出た 段の 数（0〜3）。 */
export interface LadderState {
  level: number;
  /** 最後に 段を 開いた 時（ms）。まだ 開いて いなければ null。 */
  openedAt: number | null;
  /** 最後に 学生が 何か した 時（ms）。止まって いるかを 見る。 */
  activeAt: number;
}

export function initialLadder(now: number): LadderState {
  return { level: 0, openedAt: null, activeAt: now };
}

/** 次の 段を 押せる までの 残りの ms（押せるなら 0。3段 全部 出たら Infinity）。 */
export function waitLeft(s: LadderState, now: number, t: LadderTiming): number {
  if (s.level >= LADDER_STEPS) return Infinity;
  if (s.openedAt === null) return 0;
  return Math.max(0, s.openedAt + t.gapMs - now);
}

/** 💡 を 押した。押せる ときだけ 1段 上がる（押せない ときは そのまま）。 */
export function pressLadder(s: LadderState, now: number, t: LadderTiming): LadderState {
  if (waitLeft(s, now, t) > 0) return s;
  return { level: s.level + 1, openedAt: now, activeAt: now };
}

/** 学生が 何か した（入力・クリック）。止まって いる 時間を 0 に もどす。 */
export function touchLadder(s: LadderState, now: number): LadderState {
  return { ...s, activeAt: now };
}

/** 💡 を ゆらして 知らせるか（止まって いて、まだ 出して いない 段が あって、いま 押せる）。 */
export function shouldNudge(s: LadderState, now: number, t: LadderTiming): boolean {
  return now - s.activeAt >= t.idleMs && waitLeft(s, now, t) === 0;
}

/** 段2 以上で 光らせる 所（data-hint-target か Interactable の id）。 */
export function ladderTarget(ladder: HintLadder | undefined, level: number): string | null {
  return ladder && level >= 2 ? ladder.look.target : null;
}

/**
 * 3D の 目当て（objective）の ヒントが 自動で 1段ずつ 出る 時間（秒。2026-12-07 の 決まりの まま）。
 * 台本の 目当ては src/stages/runner.ts、台本の 外で 目当てを 出す 所（TesterController）は useObjectiveHintClock が 使う。
 */
export const OBJECTIVE_HINT_AFTER = [25, 45, 70];

/** 判断する場面では、言葉と見る所だけ自動。操作案内や安全の支援は今までと同じ。 */
export function objectiveAutomaticHintCount(
  ladder: HintLadder | undefined,
  hintsLength: number,
): number {
  return ladder ? (ladder.nearOnRequest ? 2 : LADDER_STEPS) : hintsLength;
}

/** 目当てを 出してから sec 秒 たった ときの 段（0〜count）。 */
export function objectiveHintLevel(sec: number, count: number, fast: boolean): number {
  const k = fast ? FAST_SCALE : 1;
  return Math.min(OBJECTIVE_HINT_AFTER.filter((s) => sec >= s * k).length, count);
}

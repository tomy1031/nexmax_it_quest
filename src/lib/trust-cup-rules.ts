import { STAGE_ORDER } from "@/app/stage-order";
import type { AreaTheme } from "@/three/town-layout";

/**
 * 信頼の コップ（docs/design/16_社長の話.md §5）。画面に よらない 計算だけ（tests/trust-cup.test.ts）。
 *
 * - 社長の 話の「信頼 ゼロから スタートします」の 文で、空の コップが 画面の はしに 出る（started）。
 * - 良い 行動（台本の 正解の 判定・社長の 話の 絵と 行動の 正解）と、1文を 100％ 聞けた ときに 水が 入る。
 *   同じ ことで 2回は 入らない（key で 見る）。100％は 少し 多く 入る。
 * - 出す のは 1週目の ステージの 間だけ（stage-order.ts の エリア join＝入社の 日。授業の 第1週）。
 * - 「信頼の 残高」という 言葉は 使わない（tomy さん 2026-12-14）。
 */

export const TRUST_MAX = 100;

/** 水の 量（1回ぶん）。 */
export const TRUST_GAIN = {
  /** 台本の 正解の 判定（良い 行動。ほかの 1週目の ステージ）。 */
  good: 1,
  /** 絵の 問題の 正解。 */
  picture: 1,
  /** 行動の 問題の 正解。 */
  action: 2,
  /** 1文を 100％ 聞けた（少し 多く）。 */
  full: 3,
} as const;

export interface TrustState {
  level: number;
  started: boolean;
  /** もう 水を 入れた こと（同じ ことで 2回 入れない）。 */
  keys: readonly string[];
}

export const initialTrust: TrustState = { level: 0, started: false, keys: [] };

/** 覚えて おく key の 数（ふくらまない ように 古い ほうから 捨てる）。 */
const KEYS_MAX = 600;

/** 水を 入れる。入った 量（0 なら 入らなかった）と 次の 状態を 返す。始まる 前は 入らない。 */
export function applyTrust(
  s: TrustState,
  key: string,
  amount: number,
): { state: TrustState; added: number } {
  if (!s.started || amount <= 0 || s.keys.includes(key)) return { state: s, added: 0 };
  const level = Math.min(TRUST_MAX, s.level + amount);
  const keys = [...s.keys, key].slice(-KEYS_MAX);
  return { state: { ...s, level, keys }, added: level - s.level };
}

/** コップを 出す（空から）。もう 出て いる ときは そのまま。 */
export function startTrust(s: TrustState): TrustState {
  return s.started ? s : { ...s, started: true, level: 0 };
}

/** 第1週の エリア（入社の 日。授業の 資料「コップは 第1週の あいだ ずっと 画面に 出して おく」）。 */
export const WEEK1_AREAS: ReadonlySet<AreaTheme> = new Set<AreaTheme>(["join"]);

/** 1週目の ステージの id（保存の id と 上級の id）。 */
export const WEEK1_STAGES: ReadonlySet<string> = new Set(
  STAGE_ORDER.filter((n) => WEEK1_AREAS.has(n.area) && !n.warmup).flatMap((n) =>
    n.adv ? [n.save, n.adv] : [n.save],
  ),
);

/** その ステージで コップを 出すか。 */
export function showTrustIn(stageId: string | null | undefined): boolean {
  return Boolean(stageId && WEEK1_STAGES.has(stageId));
}

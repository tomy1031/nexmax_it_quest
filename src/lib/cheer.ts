import { create } from "zustand";
import { isStageHidden } from "@/app/stage-order";
import { useAppSettings } from "@/lib/app-settings";
import { useGame, type WordNote } from "@/lib/store";
import { whyCount } from "@/lib/whys";

/**
 * 「分かった！」の 瞬間を 残す 小さい 演出（docs/design/04_ことばと読む補助.md §11。07 の G6）。
 * - ことばに ★が 付いた: ★が ことばノートの 方へ 飛ぶ ＋「★ +1」
 * - 日本の なぜ？を はじめて 見つけた: むらさきの 紙ふぶき ＋ ネクマックスの 小さい 絵
 * - 区切り（★ 10・25・50・100、なぜ？ 5・10・ぜんぶ）: ネクマックスの 小さい カード（1回だけ。保存して 2回 出さない）
 *
 * 画面の 部品（ことば チェック・テスト・なぜ？の カード）は 変えず、保存の 中身が 変わったのを 見て 出す。
 */

/** ★の 区切り。 */
export const STAR_MARKS = [10, 25, 50, 100] as const;
/** 日本の なぜ？の 区切り（ぜんぶは 別に 足す）。 */
export const WHY_MARKS = [5, 10] as const;

/** 前の 数 → 今の 数で こえた 区切りの うち、いちばん 大きい もの（こえて いなければ null）。 */
export function crossedMark(prev: number, next: number, marks: readonly number[]): number | null {
  let hit: number | null = null;
  for (const m of marks) if (prev < m && next >= m) hit = m;
  return hit;
}

/** ★の 付いた ことばの 数。 */
export function starCount(words: Record<string, WordNote>): number {
  return Object.values(words).filter((w) => w.ok).length;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** この 7日で はじめて ★が 付いた ことば（新しい 順）。前の 保存の ★（okAt が 無い）は 入れない。 */
export function learnedThisWeek(
  words: Record<string, WordNote>,
  now: Date = new Date(),
): { id: string; okAt: string }[] {
  const t = now.getTime();
  return Object.entries(words)
    .filter(([, w]) => w.ok && w.okAt)
    .map(([id, w]) => ({ id, okAt: w.okAt! }))
    .filter((x) => {
      const d = t - new Date(x.okAt).getTime();
      return d >= 0 && d < WEEK_MS;
    })
    .sort((a, b) => b.okAt.localeCompare(a.okAt));
}

export type CheerEvent =
  | { key: number; kind: "star" }
  | { key: number; kind: "why" }
  | { key: number; kind: "milestone"; what: "star" | "why"; n: number; all: boolean };

/** いま 出して いる 演出（保存しない）。 */
export const useCheers = create<{ events: CheerEvent[] }>(() => ({ events: [] }));

let seq = 0;
type NewCheer =
  | { kind: "star" }
  | { kind: "why" }
  | { kind: "milestone"; what: "star" | "why"; n: number; all: boolean };
function push(e: NewCheer) {
  seq += 1;
  const ev = { ...e, key: seq } as CheerEvent;
  useCheers.setState((s) => ({ events: [...s.events, ev] }));
}

/** 演出が おわった（画面から 消す）。 */
export function dropCheer(key: number) {
  useCheers.setState((s) => ({ events: s.events.filter((e) => e.key !== key) }));
}

/** 区切りの カードを まだ 出して いなければ 出す（保存して 2回 出さない）。 */
function milestone(what: "star" | "why", n: number, all: boolean) {
  const id = `${what}:${all ? "all" : n}`;
  const g = useGame.getState();
  if (g.cheered?.includes(id)) return;
  g.markCheered(id);
  push({ kind: "milestone", what, n, all });
}

/**
 * 保存の 中身の 変わり方を 見て、演出を 出す。返り値で 見るのを やめる。
 * 読みこみ（localStorage から 戻す）の 変化では 出さない（見はじめる 前に 読みこみは 終わって いる）。
 */
export function watchCheers(): () => void {
  return useGame.subscribe((next, prev) => {
    if (next.words !== prev.words) {
      const fresh = Object.keys(next.words).filter(
        (id) => next.words[id]?.ok && !prev.words[id]?.ok,
      );
      if (fresh.length > 0) {
        for (let i = 0; i < Math.min(fresh.length, 3); i += 1) push({ kind: "star" });
        const m = crossedMark(starCount(prev.words), starCount(next.words), STAR_MARKS);
        if (m) milestone("star", m, false);
      }
    }
    if (next.whys !== prev.whys && next.whys.length > prev.whys.length) {
      push({ kind: "why" });
      const hidden = (stage: string) => isStageHidden(useAppSettings.getState().openUntil, stage);
      const before = whyCount(prev.whys, hidden);
      const now = whyCount(next.whys, hidden);
      if (before.found < now.all && now.found >= now.all) milestone("why", now.all, true);
      else {
        const m = crossedMark(before.found, now.found, WHY_MARKS);
        if (m) milestone("why", m, false);
      }
    }
  });
}

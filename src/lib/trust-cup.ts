import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { hashText } from "@/lib/answers-rules";
import {
  applyTrust,
  initialTrust,
  showTrustIn,
  startTrust,
  TRUST_GAIN,
  type TrustState,
} from "@/lib/trust-cup-rules";

/**
 * 信頼の コップの 水（端末に 保存。docs/design/16_社長の話.md §5）。計算は trust-cup-rules.ts。
 * last は いま 入った 量（画面の しずくと「+1」を 出す。保存は しない）。
 */
type TrustStore = TrustState & { last: { added: number; at: number } | null };

export const useTrustCup = create<TrustStore>()(
  persist((): TrustStore => ({ ...initialTrust, last: null }), {
    name: "nexmax-it-quest:trust",
    version: 1,
    storage: createJSONStorage(() => localStorage),
    partialize: (s) => ({ level: s.level, started: s.started, keys: s.keys }),
  }),
);

/** コップを 出す（社長の 話の「信頼 ゼロから」の 文）。 */
export function beginTrust(): void {
  useTrustCup.setState((s) => startTrust(s));
}

/** 水を 入れる（同じ key では 1回だけ）。入った 量を 返す。 */
export function addTrust(key: string, amount: number): number {
  const s = useTrustCup.getState();
  const { state, added } = applyTrust(s, key, amount);
  if (added > 0) useTrustCup.setState({ ...state, last: { added, at: Date.now() } });
  return added;
}

/** 台本の 正解の 判定（良い 行動）。1週目の ステージの 間だけ 入る。 */
export function trustFromVerdict(
  stageId: string | null,
  sectionId: string | null,
  text: string,
): void {
  if (!showTrustIn(stageId)) return;
  addTrust(`v:${stageId}:${sectionId ?? ""}:${hashText(text)}`, TRUST_GAIN.good);
}

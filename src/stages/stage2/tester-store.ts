import { create } from "zustand";

/**
 * テスター業務（ステージ2）の 3D オフィスと 画面の 共有状態。
 * - hendyState: ヘンディさんの いまの 状態（電話中・だれかと 話し中・いそがしい・話しかけOK）
 * - fadeText: 「待つ」を 押した ときの 暗転オーバーレイの 文
 */
export type HendyState = "idle" | "phone" | "talking" | "busy" | "free";

export interface BugReportDraft {
  where: string;
  action: string;
  actual: string;
  expected: string;
}

export const EMPTY_DRAFT: BugReportDraft = {
  where: "",
  action: "",
  actual: "",
  expected: "",
};

/** 報告の 回数（0始まり）ごとの ヘンディさんの はじめの 状態。 */
export function initialHendyState(completedCount: number): HendyState {
  if (completedCount === 0) return "phone";
  if (completedCount === 1) return "busy";
  if (completedCount === 2) return "free";
  const cycle: HendyState[] = ["talking", "busy", "free", "phone", "free"];
  return cycle[(completedCount - 3) % cycle.length]!;
}

/**
 * 「待つ」を 押した あとの 次の 状態。
 * - 電話中 → 1回目は 話し中（2つの 待ちパターンを 体験）、それ以降は 話しかけOK
 * - 話し中 → 話しかけOK
 * - いそがしい（「5分待ってください」の あと）→ 必ず 話しかけOK（tomy さん 2026-12-04）
 */
export function nextHendyStateAfterWait(current: HendyState, completedCount: number): HendyState {
  if (current === "phone") return completedCount === 0 ? "talking" : "free";
  if (current === "talking") return "free";
  if (current === "busy") return "free";
  return "free";
}

export interface TesterState {
  active: boolean;
  hendyState: HendyState;
  fadeText: string | null;
}

export const initialTester: TesterState = {
  active: false,
  hendyState: "idle",
  fadeText: null,
};

export const useTester = create<TesterState>(() => initialTester);

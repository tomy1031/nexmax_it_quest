import { create } from "zustand";

/**
 * 勤怠と 退勤（ステージ id "kintai"。docs/design/12_1日目の流れ.md §5-4）の 3D の 様子。画面に よらない 形（tests/kintai.test.ts）。
 * 台本の fx を 1つずつ 当てて 変わる。復習で とちゅうの 場面から 始めた ときは KINTAI_DONE_AT の fx を 先に 当てる。
 */
export interface KintaiScene {
  /** 机の 上の 書類を 引き出しに しまった。 */
  papers: boolean;
  /** パソコンの 画面を ロックした。 */
  lock: boolean;
  /** 出勤と 休けいを 入れた（パソコンの 画面の 今日の 行に 出る）。 */
  input: boolean;
  /** 退勤を 押した（機械に 退勤の 時刻・窓の 外が 夕方）。 */
  out: boolean;
}

export function initialKintai(): KintaiScene {
  return { papers: false, lock: false, input: false, out: false };
}

/** 台本の fx 1つを 当てる。知らない fx は そのまま。 */
export function applyKintaiFx(s: KintaiScene, id: string): KintaiScene {
  switch (id) {
    case "kintai-input":
      return { ...s, input: true };
    case "kintai-papers":
      return { ...s, papers: true };
    case "kintai-lock":
      return { ...s, lock: true };
    case "kintai-out":
      return { ...s, out: true };
    default:
      return s;
  }
}

/** 場面の はじめに もう 終わって いる 演出（とちゅうから 始めた とき）。 */
export const KINTAI_DONE_AT: Record<string, readonly string[]> = {
  "s01-teiji": [],
  "s02-gamen": [],
  "s03-katazuke": ["kintai-input"],
  "s04-taikin": ["kintai-input", "kintai-papers", "kintai-lock"],
};

/** 場面の はじめの 様子。 */
export const kintaiAt = (sectionId: string): KintaiScene =>
  (KINTAI_DONE_AT[sectionId] ?? []).reduce(applyKintaiFx, initialKintai());

/** 3D の 様子（kintai-parts.tsx が 書き、OfficeFloorScene が 窓の 色に 使う）。 */
export const useKintaiScene = create<KintaiScene>(() => initialKintai());

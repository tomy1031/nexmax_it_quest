import { create } from "zustand";

/**
 * 管理者が 自分で 遊んで 確かめる ときだけの 印（docs/design/35_オフラインの確認.md）。学生の 端末では いつも false。
 * - debug: AIに 送る 文を 見る（キーが 無くても、送る はずの 文を 作る）。src/app/test-memo/TestMemoHost.tsx が 入れる。
 * - offline: ネットの 無い 所で 開いて いる。src/lib/auth.ts が 入れる。AIには つなぎに 行かない。
 * ほかの 部品を 読みこまない 小さな ファイルに して、AI の 部品から 読めるように する。
 */
export const testMode = { debug: false, offline: false };

/** AIに 聞いて よいか（前は「キーが あるか」だけ）。確かめる ときは、キーが 無くても 文を 作る 所まで 進む。 */
export function canAskAi(apiKey: string): boolean {
  return testMode.debug || apiKey.trim().length > 0;
}

/** AIに 送った（送る はずだった）物。 */
export interface AiLogEntry {
  at: number;
  kind: "judge" | "reply" | "voice" | "edit";
  /** 役・決まり（system）。 */
  system: string;
  /** わたした 物。 */
  input: string;
  /** 聞いた こと（判定の 決まり など）。 */
  ask?: unknown;
  /** 返事。つながらなければ その わけ。 */
  result?: string;
}

const KEEP = 30;
export const useAiLog = create<{ list: AiLogEntry[] }>(() => ({ list: [] }));

/** 1つ 残す（確かめる ときだけ）。返す 関数で、返事を あとから 足す。 */
export function logAi(entry: Omit<AiLogEntry, "at" | "result">): (result: unknown) => void {
  if (!testMode.debug) return () => undefined;
  const row: AiLogEntry = { ...entry, at: Date.now() };
  useAiLog.setState((s) => ({ list: [row, ...s.list].slice(0, KEEP) }));
  return (result) => {
    const text = typeof result === "string" ? result : JSON.stringify(result, null, 2);
    useAiLog.setState((s) => ({
      list: s.list.map((x) => (x === row ? { ...x, result: text } : x)),
    }));
  };
}

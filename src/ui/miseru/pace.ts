/** 会話の 間（テストの ?fast=1 では すぐ 進む）。 */
const isFast = (): boolean =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("fast") === "1";

export const pace = (ms: number): number => (isFast() ? Math.min(ms, 40) : ms);
export const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => window.setTimeout(resolve, pace(ms)));
/** 1つの 文を 読む 間。 */
export const readMs = (line: string): number => 700 + [...line].length * 90;

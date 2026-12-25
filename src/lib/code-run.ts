import type { CodeCase, MakeTask } from "@/content/schema";

/**
 * 学生が 書いた コードを 動かして、テストを する（docs/design/32_1人で進める仕事.md）。
 * コードは 学生の 端末の Worker の 中だけで 動かす（画面・保存・通信には さわれない。1秒で 終わらなければ 止める）。
 */

export type CodeValue = string | number;
export interface RunResult {
  /** コードが 動かない とき（文の まちがい・関数が 無い・終わらない）。 */
  error?: string;
  /** テストごとの 結果（出た 値の 字。got が 無ければ エラー）。 */
  got: (string | undefined)[];
}
export const RUN_TIMEOUT_MS = 1500;

/** 入力 { code, fn, cases } → { error?, got }。Worker と 単体テストの どちらでも 同じ 物を 使う。日本語の 入力の “ ” ‘ ’ は、ふつうの 引用符に する。 */
export const RUN_BODY = `
  const src = input.code.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/^\\s*export\\s+(default\\s+)?/gm, "");
  let f;
  try {
    f = new Function("module", '"use strict";' + src + "\\n;return typeof " + input.fn + ' === "function" ? ' + input.fn + ' : typeof module.exports === "function" ? module.exports : module.exports[' + JSON.stringify(input.fn) + "];")({ exports: {} });
  } catch (e) {
    return { error: String(e), got: [] };
  }
  if (typeof f !== "function") return { error: input.fn + " is not a function", got: [] };
  return {
    got: input.cases.map((args) => {
      try {
        const v = f(...args);
        return v === undefined ? "undefined" : typeof v === "string" ? v : JSON.stringify(v);
      } catch (e) {
        return undefined;
      }
    }),
  };
`;

const WORKER = `
  for (const k of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "importScripts", "indexedDB", "caches"])
    try { Object.defineProperty(self, k, { value: undefined }); } catch (e) {}
  const run = (input) => {${RUN_BODY}};
  self.onmessage = (e) => { self.postMessage(run(e.data)); };
`;

export function runCode(code: string, fn: string, cases: CodeValue[][]): Promise<RunResult> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
    const worker = new Worker(url);
    const end = (r: RunResult) => {
      window.clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(r);
    };
    const timer = window.setTimeout(() => end({ error: "timeout", got: [] }), RUN_TIMEOUT_MS);
    worker.onmessage = (e: MessageEvent<RunResult>) => end(e.data);
    worker.onerror = (e) => end({ error: e.message || "error", got: [] });
    worker.postMessage({ code, fn, cases });
  });
}

/** 出た 値と 正しい 値が 同じか（500 と "500" は ちがう 物に しない。画面は 字で 見せる）。 */
export const sameValue = (got: string | undefined, want: CodeValue): boolean =>
  got !== undefined && got === String(want);

/** 打った 字 → 値（数の 欄は 全角・「,」・「円」も 読む。読めなければ null）。 */
export function readValue(text: string, choice: boolean): CodeValue | null {
  const s = text.normalize("NFKC").replace(/[,\s円時]/g, "");
  if (!s) return null;
  if (choice) return s;
  if (/^無料$/.test(s)) return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** 自分の テストに まだ 無い 物（1つ目の 文）。 */
export function missingCase(task: MakeTask, cases: readonly CodeCase[]): string | null {
  const hit = (c: CodeCase, m: MakeTask["tsukuru"]["must"][number]) =>
    m.when.every((w, i) => {
      const v = c.args[i];
      if (w.is && !w.is.some((x) => x === v)) return false;
      if (w.min !== undefined && !(typeof v === "number" && v >= w.min)) return false;
      return !(w.max !== undefined && !(typeof v === "number" && v <= w.max));
    });
  return task.tsukuru.must.find((m) => !cases.some((c) => hit(c, m)))?.miss ?? null;
}

export type CodeVerdict =
  { ok: true } | { ok: false; why: "error" | "own" | "must" | "check"; text?: string };

/** 「出す」を 押した とき: 動くか → 自分の テストが 全部 合格か → 要る テストが あるか → 決まりの とおりか。 */
export function judgeCode(
  task: MakeTask,
  own: readonly CodeCase[],
  ownResult: RunResult,
  checkResult: RunResult,
): CodeVerdict {
  if (ownResult.error || checkResult.error)
    return { ok: false, why: "error", text: ownResult.error ?? checkResult.error };
  if (own.length === 0 || own.some((c, i) => !sameValue(ownResult.got[i], c.want)))
    return { ok: false, why: "own" };
  const bad = task.tsukuru.checks.find((c, i) => !sameValue(checkResult.got[i], c.want));
  if (bad) return { ok: false, why: "check", text: bad.miss };
  const must = missingCase(task, own);
  if (must) return { ok: false, why: "must", text: must };
  return { ok: true };
}

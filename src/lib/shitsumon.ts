/**
 * チャットで 先輩に 質問する（台本の panel "shitsumon"。docs/design/09_チケットと朝礼.md §12）の 計算だけ。
 * ・ターミナルの 行（どの step で 何が 出て いるか）
 * ・書いた 質問と お礼の 決まりの 判定（欄ごとに ○△✕ と 直す こと 1つ）
 * AI で 見る ときも、キーが 無い・失敗した ときは ここに 切りかえる（src/lib/ai/shitsumon-decision.ts）。
 */
import { create } from "zustand";
import shitsumonJson from "@content/shitsumon.json";
import type { ShitsumonField, ShitsumonTask } from "@/content/schema";

export const SHITSUMON_TASKS = (shitsumonJson as unknown as { tasks: ShitsumonTask[] }).tasks;

export type ShitsumonStep = "run" | "fix" | "ask" | "setup" | "thanks";
export const SHITSUMON_STEPS: readonly ShitsumonStep[] = ["run", "fix", "ask", "setup", "thanks"];

/** 台本の mode「id:step」を 分ける（知らない 値は 1つ目の 課題・run）。 */
export function parseShitsumonMode(mode: string): { task: ShitsumonTask; step: ShitsumonStep } {
  const [id, step] = mode.split(":");
  const task = SHITSUMON_TASKS.find((x) => x.id === id) ?? SHITSUMON_TASKS[0]!;
  const s = SHITSUMON_STEPS.find((x) => x === step) ?? "run";
  return { task, step: s };
}

// ── ターミナル ──

export type TermKind = "cmd" | "out" | "error" | "ok";
export interface TermLine {
  kind: TermKind;
  text: string;
}

/** データの 行（頭が ! は エラー、+ は うまく いった）を 色の 種類に 分ける。 */
export function termLines(lines: readonly string[]): TermLine[] {
  return lines.map((l) =>
    l.startsWith("!")
      ? { kind: "error", text: l.slice(1) }
      : l.startsWith("+")
        ? { kind: "ok", text: l.slice(1) }
        : l.startsWith("$ ")
          ? { kind: "cmd", text: l.slice(2) }
          : { kind: "out", text: l },
  );
}

const cmd = (c: string): TermLine => ({ kind: "cmd", text: c });

/**
 * その step を 開いた ときに、もう ターミナルに 出て いる 行（前の step で した こと）。
 * まちがえた コマンドは 残さない（正しい 流れだけ）。
 */
export function termBefore(task: ShitsumonTask, step: ShitsumonStep): TermLine[] {
  const lines: TermLine[] = termLines(task.base);
  if (step === "run") return lines;
  lines.push(cmd(task.run.cmd), ...termLines(task.run.out));
  if (step === "fix") return lines;
  const fixOk = task.fix.options.find((o) => o.ok)!;
  lines.push(cmd(fixOk.cmd), ...termLines(fixOk.out));
  lines.push(cmd(task.run.cmd), ...termLines(task.fix.rerun));
  if (step === "ask" || step === "setup") return lines;
  const setupOk = task.setup.options.find((o) => o.ok)!;
  lines.push(cmd(setupOk.cmd), ...termLines(setupOk.out));
  lines.push(cmd(task.run.cmd), ...termLines(task.setup.rerun));
  return lines;
}

/** 貼る ための エラーの 文（質問を 書く ときに 見る、いちばん 新しい エラーの 行）。 */
export function lastError(lines: readonly TermLine[]): string {
  return [...lines].reverse().find((l) => l.kind === "error")?.text ?? "";
}

// ── 書いた 文の 判定 ──

export type ShitsumonStatus = "ok" | "partial" | "missing";

export interface ShitsumonItem {
  status: ShitsumonStatus;
  /** ✕・△の ときの 直す こと（データの fix。です・ます の ときは null で、画面が 決まりの 文を 出す）。 */
  fix: string | null;
  /** です・ます で 終わって いない。 */
  impolite?: boolean;
}

export interface ShitsumonJudgeResult {
  items: Record<string, ShitsumonItem>;
  passed: boolean;
  source: "ai" | "rule";
}

export const SHITSUMON_FIELD_MAX = 200;

/** 全角の 英数字を 半角に、英字を 小文字に、空白を 消す。 */
export function normalize(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/** 文の おわりが です・ます の 形か（「。」「？」などは 見ない）。複数の 文なら、どれも。 */
export function endsPolite(text: string): boolean {
  const sentences = text
    .split(/[。．.!！?？\n]+/)
    .map((x) => x.trim())
    .filter((x) => /[ぁ-んァ-ン一-龯]/.test(x));
  if (sentences.length === 0) return false;
  return sentences.every((x) =>
    /(です|ます|ました|ません|ください|でした|でしょう|ませんか|ですか|ますか|ましょう|します)[かね]?$/.test(
      x.replace(/[、,\s」』）)]+$/, ""),
    ),
  );
}

/** 1つの 欄の 判定（決まり）。 */
export function judgeShitsumonField(text: string, field: ShitsumonField): ShitsumonItem {
  const s = normalize(text);
  if (!s) return { status: "missing", fix: field.need[0]!.fix };
  const has = (any: readonly string[]) => any.some((w) => s.includes(normalize(w)));
  const lack = field.need.find((n) => !has(n.anyOf));
  if (lack) return { status: "missing", fix: lack.fix };
  if (field.polite && !endsPolite(text)) return { status: "missing", fix: null, impolite: true };
  const soft = field.good?.find((n) => !has(n.anyOf));
  if (soft) return { status: "partial", fix: soft.fix };
  return { status: "ok", fix: null };
}

/** 合格の 決まり: ✕が 1つも 無い。 */
export function shitsumonPassed(items: Record<string, ShitsumonItem>): boolean {
  return Object.values(items).every((i) => i.status !== "missing");
}

export function judgeShitsumonRule(
  texts: Record<string, string>,
  fields: readonly ShitsumonField[],
): ShitsumonJudgeResult {
  const items: Record<string, ShitsumonItem> = {};
  for (const f of fields) items[f.id] = judgeShitsumonField(texts[f.id] ?? "", f);
  return { items, passed: shitsumonPassed(items), source: "rule" };
}

/** 不合格の ときに 出す 欄（上から 見て 最初の ✕。無ければ △）。 */
export function shitsumonFixOne(
  res: ShitsumonJudgeResult,
  fields: readonly ShitsumonField[],
): { field: ShitsumonField; item: ShitsumonItem } | null {
  const pick = (st: ShitsumonStatus) => fields.find((f) => res.items[f.id]?.status === st);
  const field = pick("missing") ?? pick("partial");
  return field ? { field, item: res.items[field.id]! } : null;
}

/**
 * 送った 質問と お礼（次の step の チャットの 上に 出す・3D の 画面を 変える）。
 * 保存は しない（ページを 読み直すと、チャットには 決まりの 見本の 形だけが 出る）。
 */
export const useShitsumon = create<{
  question: Record<string, string> | null;
  thanks: string | null;
  /** いま ターミナルが どこまで 進んだか（3D の 画面に 出す）。 */
  screen: "idle" | "error1" | "error2" | "ready";
}>(() => ({ question: null, thanks: null, screen: "idle" }));

/**
 * 設計書を 読む（ステージ sekkei。docs/design/19_案件の構成.md §16）の 判定と、画面と 3D が 分け合う 様子。
 *
 * - 読む 確認: 表を 見て 数字を 入れる（全角の 数字・単位つきも ○）か、必須／任意を 押す。
 * - 合わない 所: チケットの 文か 表の 行を 押す。人数の 2つの どちらでも ○。
 * - コード: 行を 押して 値を 入れる。3か所が 新しい 設計書と 同じで、ほかを 変えて いなければ ○。
 *   ✕の ときは、まだ 合わない 種類（必須の 印・文字数・人数）の 1つ目を 出す。
 * 画面に よらない 計算は tests/sekkei.test.ts。
 */
import { create } from "zustand";
import sekkeiJson from "@content/sekkei.json";
import type { SekkeiData, SekkeiLine, SekkeiQuestion } from "@/content/schema";

export const SEKKEI = sekkeiJson as unknown as SekkeiData;
export const SEKKEI_ITEMS = SEKKEI.shiryo.items;
export const SEKKEI_LINES: readonly SekkeiLine[] = SEKKEI.pull.lines;

export type SekkeiMode = "yomu" | "awanai" | "shitsumon" | "naosu";
export const SEKKEI_MODES: readonly SekkeiMode[] = ["yomu", "awanai", "shitsumon", "naosu"];

// ── 読む 確認 ──────────────────────────────────────────

/** 入れた 数字を 読む（全角・前後の 字は のぞく）。読めなければ null。 */
export function parseCount(text: string): number | null {
  const m = text.normalize("NFKC").match(/\d+/);
  return m ? Number(m[0]) : null;
}

export function judgeYomu(q: SekkeiQuestion, answer: string): boolean {
  if (q.kind === "pick") return answer === q.answer;
  return parseCount(answer) === q.answer;
}

// ── 合わない 所 ──────────────────────────────────────────

export type AwanaiPick = { side: "ticket" | "doc"; id: string };

export function judgeAwanai(pick: AwanaiPick): boolean {
  return pick.side === "ticket"
    ? pick.id === SEKKEI.awanai.ticketLine
    : pick.id === SEKKEI.awanai.docItem;
}

// ── コード ──────────────────────────────────────────

/** 行ごとの 値（行の 番号 → キー → 値）。 */
export type CodeValues = Record<number, Record<string, string>>;

export function initialCode(lines: readonly SekkeiLine[] = SEKKEI_LINES): CodeValues {
  const v: CodeValues = {};
  for (const l of lines) if (l.start) v[l.no] = { ...l.start };
  return v;
}

/** 値の 形を そろえる（大文字・空白・全角）。 */
export function normValue(s: string): string {
  return s.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
}

export interface CodeJudge {
  ok: boolean;
  /** まだ 合わない 種類の id（kinds の 順）。 */
  wrongKinds: string[];
  /** 種類ごとに、直せた か。 */
  done: Record<string, boolean>;
}

export function judgeCode(
  values: CodeValues,
  lines: readonly SekkeiLine[] = SEKKEI_LINES,
  kinds: SekkeiData["pull"]["kinds"] = SEKKEI.pull.kinds,
): CodeJudge {
  const wrongKeys = new Set<string>();
  for (const l of lines) {
    if (!l.want) continue;
    for (const [k, want] of Object.entries(l.want)) {
      if (normValue(values[l.no]?.[k] ?? "") !== normValue(want)) wrongKeys.add(k);
    }
  }
  const done: Record<string, boolean> = {};
  const wrongKinds: string[] = [];
  for (const kind of kinds) {
    const bad = kind.keys.some((k) => wrongKeys.has(k));
    done[kind.id] = !bad;
    if (bad) wrongKinds.push(kind.id);
  }
  return { ok: wrongKinds.length === 0, wrongKinds, done };
}

/** コードの 1行を 値つきで 作る（$キー を 値に 置きかえる）。 */
export function renderLine(line: SekkeiLine, values: CodeValues): string {
  return line.code.replace(/\$([a-zA-Z]+)/g, (_, k: string) => values[line.no]?.[k] ?? "");
}

/** 1行を 字と 値の 部分に 分ける（値の 所に 入れる 箱を 出す ため）。 */
export function splitLine(code: string): ({ text: string } | { key: string })[] {
  const parts: ({ text: string } | { key: string })[] = [];
  const re = /\$([a-zA-Z]+)/g;
  let last = 0;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    if (m.index > last) parts.push({ text: code.slice(last, m.index) });
    parts.push({ key: m[1]! });
    last = m.index + m[0].length;
  }
  if (last < code.length) parts.push({ text: code.slice(last) });
  return parts;
}

/** 答えの 記録に 残す 値の 文（先生が 読む。「name.maxLength=20 …」）。 */
export function codeSummary(values: CodeValues, lines: readonly SekkeiLine[] = SEKKEI_LINES) {
  return lines
    .filter((l) => l.field && l.start)
    .map(
      (l) =>
        `${l.field}: ${Object.keys(l.start!)
          .map((k) => `${k}=${values[l.no]?.[k] ?? ""}`)
          .join(", ")}`,
    )
    .join(" / ");
}

// ── 画面と 3D が 分け合う 様子（保存しない） ──────────────────────

export interface SekkeiState {
  /** 合わない 所を 見つけた（かべの 画面に 2つの 人数を 赤く 出す）。 */
  found: boolean;
  /** ヘンディさんが チケットを 直した。 */
  answered: boolean;
}

export const useSekkei = create<SekkeiState>(() => ({ found: false, answered: false }));

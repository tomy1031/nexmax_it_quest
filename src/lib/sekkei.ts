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
import { t } from "@/lib/t";
import { kangaeById, memoRow, type KataId } from "@/lib/yoyaku";
import { hitotsuSaved, kataSaved } from "@/lib/yoyaku-store";

export const SEKKEI = sekkeiJson as unknown as SekkeiData;
export const SEKKEI_ITEMS = SEKKEI.shiryo.items;

// ── 学生が 決めた「希望の 欄」で 変わる 所（コードの 1行と、表の メモの 行） ──

/** コードの 行。メモの 行だけ、決めた 形の 物に する（判定・ヒント・出す コードは 全部 これ）。 */
export function sekkeiLines(kata: KataId = kataSaved()): readonly SekkeiLine[] {
  const own = kangaeById(kata).pullLine;
  if (!own) return SEKKEI.pull.lines;
  return SEKKEI.pull.lines.map((l) => (l.no === own.no ? (own as unknown as SekkeiLine) : l));
}

/** 表の 1行。need は「必須／任意」の 代わりに 出す 字（「作らない」の ときだけ）。 */
export type SekkeiShownItem = SekkeiData["shiryo"]["items"][number] & { need?: string };

/** 設計書の 表。メモの 行は 決めた 形（7月 13日に 書いた 表と 同じ）。 */
export function sekkeiItems(
  kata: KataId = kataSaved(),
  hitotsu: string = hitotsuSaved(),
): SekkeiShownItem[] {
  const row = memoRow(kata, hitotsu);
  return SEKKEI_ITEMS.map((it) =>
    it.id === "memo"
      ? {
          id: it.id,
          label: row.item,
          hissu: false,
          limit: row.limit,
          ex: row.ex,
          ...(kata === "ato" ? { need: row.need } : {}),
        }
      : it,
  );
}

/** 直す 種類。「作らない」の 欄が ある ときは「出さない」も 1つの 種類。 */
export function pullKinds(
  lines: readonly SekkeiLine[] = sekkeiLines(),
): SekkeiData["pull"]["kinds"] {
  if (!lines.some((l) => l.want?.show !== undefined)) return SEKKEI.pull.kinds;
  return [
    ...SEKKEI.pull.kinds,
    { id: "show", keys: ["show"], label: t("sekkei.kindShow"), fix: t("sekkei.kindShowFix") },
  ];
}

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

export function initialCode(lines: readonly SekkeiLine[] = sekkeiLines()): CodeValues {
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
  lines: readonly SekkeiLine[] = sekkeiLines(),
  kinds: SekkeiData["pull"]["kinds"] = pullKinds(lines),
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
export function codeSummary(values: CodeValues, lines: readonly SekkeiLine[] = sekkeiLines()) {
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

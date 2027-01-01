/**
 * 生活の ステージ2の 画面（panel "seikatsu"）の データと 判定。docs/design/25_生活のステージ2.md。
 * 画面に よらない 計算だけ（src/ui/hud/SeikatsuPanel.tsx が 使う。tests/seikatsu.test.ts）。
 */
import { canAskAi } from "@/lib/test-mode";
import type {
  SeikatsuField,
  SeikatsuFile,
  SeikatsuPanelData,
  SeikatsuSheet,
  SeikatsuStep,
} from "@/content/schema";
import { parseYen } from "@/lib/kyuryo";
import { judgeRenraku, judgeRenrakuRule } from "@/lib/renraku";
import { shitsumonPassed, type ShitsumonJudgeResult } from "@/lib/shitsumon";

const files = import.meta.glob<SeikatsuFile>("../../content/seikatsu/*.json", {
  eager: true,
  import: "default",
});

export const SEIKATSU: Readonly<Record<string, SeikatsuFile>> = Object.fromEntries(
  Object.values(files).map((f) => [f.id, f]),
);

/** mode「ファイル:画面」から 画面の データを 取り出す（知らない mode は null）。 */
export function seikatsuPanelOf(
  mode: string,
): { file: SeikatsuFile; panel: SeikatsuPanelData } | null {
  const [fileId, panelId] = mode.split(":");
  const file = SEIKATSU[fileId ?? ""];
  const panel = file?.panels.find((p) => p.id === panelId);
  return file && panel ? { file, panel } : null;
}

/** 表の 合計（yen の ある 行を 足す）。 */
export function sheetTotal(sheet: Pick<SeikatsuSheet, "rows">): number {
  return sheet.rows.reduce((a, r) => a + (r.yen ?? 0), 0);
}

/** 数を 入れる 手順の 判定。fix は 次に する こと 1つ（null なら 手順の ng を 出す。"number" は 数で ない）。 */
export function checkNumber(
  step: Extract<SeikatsuStep, { kind: "number" }>,
  text: string,
): { ok: true } | { ok: false; fix: string | "number" | null } {
  const unit = step.unit.replace(/\s/g, "");
  const raw = text.replace(/[\s\u3000]/g, "");
  const n = parseYen(raw.endsWith(unit) ? raw.slice(0, -unit.length) : raw);
  if (n === null) return { ok: false, fix: "number" };
  if (n === step.answer) return { ok: true };
  return { ok: false, fix: step.near?.find((x) => x.value === n)?.fix ?? null };
}

/** 日付・金額などを くらべる 形（全角・空白・コンマを そろえる）。 */
export function exactKey(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\s,，、。.]/g, "")
    .toLowerCase();
}

function applyExact(
  res: ShitsumonJudgeResult,
  fields: readonly SeikatsuField[],
  texts: Record<string, string>,
): ShitsumonJudgeResult {
  const items = { ...res.items };
  for (const f of fields) {
    if (!f.exact) continue;
    const key = exactKey(texts[f.id] ?? "");
    items[f.id] = f.exact.some((x) => exactKey(x) === key)
      ? { status: "ok", fix: null }
      : { status: "missing", fix: f.need[0]!.fix };
  }
  return { ...res, items, passed: shitsumonPassed(items) };
}

/** 書く 欄を 決まりだけで 見る（キーが 無い とき・テスト）。 */
export function judgeFormRule(
  fields: readonly SeikatsuField[],
  texts: Record<string, string>,
): ShitsumonJudgeResult {
  return applyExact(judgeRenrakuRule(texts, fields), fields, texts);
}

/** 書く 欄の 判定。文の 欄だけ キーが あれば AI にも 見て もらう（日付・金額は 決まりだけ）。 */
export async function judgeForm(
  apiKey: string,
  context: string,
  fields: readonly SeikatsuField[],
  texts: Record<string, string>,
): Promise<ShitsumonJudgeResult> {
  const rule = judgeFormRule(fields, texts);
  const free = fields.filter((f) => !f.exact);
  if (!canAskAi(apiKey) || free.length === 0) return rule;
  const ai = await judgeRenraku(apiKey, context, free, texts);
  const items = { ...rule.items, ...ai.items };
  return { items, passed: shitsumonPassed(items), source: ai.source };
}

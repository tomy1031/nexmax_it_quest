/**
 * 電話の 伝言メモの 判定（決まりで 見る。計算だけ。docs/design/09_チケットと朝礼.md §11）。
 * AI で 見る ときも、キーが 無い・失敗した ときは ここに 切りかえる（src/lib/ai/decisions.ts の judgeDengon）。
 * 書いた メモは 3D の ヘンディさんの 机の 上の 紙にも 出す（useDengonMemo）。
 */
import { create } from "zustand";
import dengonJson from "@content/dengon.json";
import {
  DENGON_FIELD_IDS,
  type DengonField,
  type DengonFieldId,
  type DengonTask,
} from "@/content/schema";

export const DENGON_MEMOS = (dengonJson as unknown as { memos: DengonTask[] }).memos;

export type DengonStatus = "ok" | "partial" | "missing";
export type DengonTexts = Record<DengonFieldId, string>;

export interface DengonJudgeResult {
  items: Record<DengonFieldId, DengonStatus>;
  passed: boolean;
  source: "ai" | "rule";
}

export const DENGON_FIELD_MAX = 40;
export const EMPTY_DENGON: DengonTexts = { dare: "", ken: "", bango: "", jikan: "" };

/** 全角の 数字・英字を 半角に、英字を 小文字に、空白を 消す。 */
export function normalize(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/** 伝言メモの折り返し期限。午後の正時なので、分の数字や午前の同じ時刻では代用しない。 */
function matchesDeadline(text: string, hours: readonly string[]): boolean {
  const s = text
    .replace(/よじ/g, "4:00")
    .replace(/ろくじ/g, "6:00")
    .replace(/十六/g, "16")
    .replace(/十八/g, "18")
    .replace(/四/g, "4")
    .replace(/六/g, "6")
    .replace(/[零〇]/g, "0");
  // 4時、午後四時、16:00 等を許す。曖昧な二つの時刻、半、30分、日付の数字等は通さない。
  const deadline =
    /^(?:(?:今日|本日|きょう)の?)?(?:午後|ごご|夕方|pm)?(\d{1,2})(?::00|(?:時|じ)(?:0{1,2}(?:分|ぷん|ふん))?)?(?:pm)?(?:まで)?(?:に)?(?:お?電話|でんわ|折り返し|連絡)?(?:を)?(?:ください|お願いします|おねがいします|です)?[。.!！]?$/.exec(
      s,
    );
  return Boolean(deadline && hours.includes(String(Number(deadline[1]))));
}

/** 1つの 欄の 判定。 */
export function judgeDengonField(text: string, field: DengonField): DengonStatus {
  const s = normalize(text);
  if (!s) return "missing";
  if (field.digits !== undefined && s.replace(/\D/g, "") !== field.digits) return "missing";
  if (field.nums && !matchesDeadline(s, field.nums)) return "missing";
  const has = (group: string[]) => group.some((w) => s.includes(normalize(w)));
  if (field.must && !field.must.every(has)) return "missing";
  if (field.good && !field.good.every(has)) return "partial";
  return "ok";
}

/** 合格の 決まり: ✕が 1つも 無い。 */
export function dengonPassed(items: Record<DengonFieldId, DengonStatus>): boolean {
  return DENGON_FIELD_IDS.every((id) => items[id] !== "missing");
}

export function judgeDengonRule(texts: DengonTexts, memo: Pick<DengonTask, "fields">) {
  const items = { dare: "ok", ken: "ok", bango: "ok", jikan: "ok" } as Record<
    DengonFieldId,
    DengonStatus
  >;
  for (const f of memo.fields) items[f.id] = judgeDengonField(texts[f.id] ?? "", f);
  return { items, passed: dengonPassed(items), source: "rule" } satisfies DengonJudgeResult;
}

/** 不合格の ときに 出す「直す こと」の 欄（上から 見て 最初の ✕。無ければ △）。 */
export function dengonFixOne(
  res: DengonJudgeResult,
  memo: Pick<DengonTask, "fields">,
): DengonField | null {
  return (
    memo.fields.find((f) => res.items[f.id] === "missing") ??
    memo.fields.find((f) => res.items[f.id] === "partial") ??
    null
  );
}

/** 合格した メモ（3D の 机の 上の 紙に 出す）。保存は しない（ページを 読み直すと 消え、紙は 見出しだけに なる）。 */
export const useDengonMemo = create<{ texts: DengonTexts | null }>(() => ({ texts: null }));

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
export const EMPTY_DENGON: DengonTexts = { dare: "", ken: "", bango: "", jikan: "", kawari: "" };

/** 全角の 数字・英字を 半角に、英字を 小文字に、空白を 消す。 */
export function normalize(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/**
 * 伝言メモの折り返し期限。午後の正時なので、分の数字や午前の同じ時刻では代用しない。
 * 「4時までに電話する」「4時までに折り返し電話してください」のように、時刻が1つだけで
 * その時刻が合っていれば、ことばの続きは問わない（正しい短い答えを落とさない）。
 * 二つの時刻（5時と6時）・半・30分・午前・日付や電話番号の数字・「しません」などの打ち消しは通さない。
 * 「5時ではなく6時まで」のように、直ったことを書いた文は最後の時刻で見る。
 */
function matchesDeadline(text: string, hours: readonly string[]): boolean {
  const s = text
    .replace(/よじ/g, "4:00")
    .replace(/ろくじ/g, "6:00")
    .replace(/十六/g, "16")
    .replace(/十八/g, "18")
    .replace(/四/g, "4")
    .replace(/六/g, "6")
    .replace(/[零〇]/g, "0");
  if (/午前|ごぜん|am|半|はん/.test(s)) return false;
  const clock = /(\d{1,2})(?::(\d{2})|(?:時|じ)(?:(\d{1,2})(?:分|ぷん|ふん))?)/g;
  const found = [...s.matchAll(clock)];
  if (found.length === 0) return false;
  // 時刻の 字を 取り除いた 残りに、ほかの 数字が あれば 通さない（日付・電話番号・分）
  if (/\d/.test(s.replace(clock, ""))) return false;
  // 打ち消し（「電話しません」「いりません」など）は 期限の 答えでは ない
  if (/ません|しない|いらない|不要|ないで/.test(s)) return false;
  if (found.length > 1 && !/変わ|変更|ではなく|じゃなく|ではない|じゃない/.test(s)) return false;
  const last = found[found.length - 1]!;
  const minute = last[2] ?? last[3];
  if (minute !== undefined && Number(minute) !== 0) return false;
  return hours.includes(String(Number(last[1])));
}

/**
 * 何が どう 変わるか（kawari。「10人から 8人に」）。期限では なく、新しい 数（nums）が 書けて いるかを 見る。
 * 前の 数と 逆の「8人から 10人」や「8人ではありません」は 通さない。前の 数（10）が 無い ときは good で △に なる。
 */
function matchesNewNumber(text: string, nums: readonly string[]): boolean {
  const s = text
    .replace(/十八/g, "18")
    .replace(/はちにん/g, "8")
    .replace(/じゅうにん/g, "10")
    .replace(/十/g, "10")
    .replace(/八/g, "8");
  // 前の 数の 側に ある 数（8人から 10人・8を 10に）と、打ち消した 数（8人ではありません）は 数えない
  const old = s
    .replace(/(\d+)(?:人|名)?(?:まで)?(?:から|を|→|->|⇒|じゃなく|ではなく)(?=\D*\d)/g, "~")
    .replace(/\d+(?:人|名)?(?:では|じゃ)(?:ありません|ない(?!く))/g, "~");
  return nums.some((n) =>
    [...old.matchAll(/(\d+)(?![\d時日月分])/g)].some((found) => found[1] === n),
  );
}

/** 1つの 欄の 判定。 */
export function judgeDengonField(text: string, field: DengonField): DengonStatus {
  const s = normalize(text);
  if (!s) return "missing";
  if (field.digits !== undefined && s.replace(/\D/g, "") !== field.digits) return "missing";
  const matches = field.id === "kawari" ? matchesNewNumber : matchesDeadline;
  if (field.nums && !matches(s, field.nums)) return "missing";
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
  const items = Object.fromEntries(DENGON_FIELD_IDS.map((id) => [id, "ok"])) as Record<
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

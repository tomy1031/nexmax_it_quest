import { create } from "zustand";
import iraiJson from "@content/irai.json";
import type { IraiFieldId, IraiFile } from "@/content/schema";

/**
 * 先輩の 小さな 依頼（ステージ irai。docs/design/12_1日目の流れ.md §5-3）の 判定と 進み具合。
 * 画面に よらない 形（tests/irai.test.ts）。
 */

export const IRAI = iraiJson as IraiFile;

export function fieldOf(id: IraiFieldId) {
  return IRAI.fields.find((f) => f.id === id)!;
}

/** 欄ごとの 判定（✕ の 欄だけ 理由が 付く）。 */
export interface FieldMiss {
  field: IraiFieldId;
  text: string;
}

/**
 * 足りない 所に「？」を 置く 謎解き。依頼の 文だけで 分からない 欄（known = false）に 全部 置いて、
 * 分かる 欄には 置かないのが 正解。✕ の 欄は、データの miss（次に 見る こと 1つ）を 出す。
 */
export function judgeHatena(placed: ReadonlySet<IraiFieldId>): {
  ok: boolean;
  misses: FieldMiss[];
} {
  const misses = IRAI.fields
    .filter((f) => placed.has(f.id) === f.known)
    .map((f) => ({ field: f.id, text: f.miss }));
  return { ok: misses.length === 0, misses };
}

/** メモで うめる 欄（「？」を 置いた 欄。何を は 依頼の 文の まま）。 */
export const MEMO_FIELDS: IraiFieldId[] = IRAI.fields.filter((f) => !f.known).map((f) => f.id);

/**
 * 依頼メモを 札で うめる。欄に 合わない 札・ヘンディさんの 答えと ちがう 札は ✕（理由 1つ）。
 * slots は 欄 → 札の id（まだ 置いて いない 欄は 無し）。
 */
export function judgeMemo(
  slots: Partial<Record<IraiFieldId, string>>,
  wrongField: string,
): { ok: boolean; misses: FieldMiss[] } {
  const misses: FieldMiss[] = [];
  for (const field of MEMO_FIELDS) {
    const chip = IRAI.memo.chips.find((c) => c.id === slots[field]);
    if (!chip) continue;
    if (chip.field !== field) misses.push({ field, text: wrongField });
    else if (!chip.correct) misses.push({ field, text: chip.miss ?? wrongField });
  }
  const full = MEMO_FIELDS.every((f) => slots[f]);
  return { ok: full && misses.length === 0, misses };
}

/** 欄の 正解の 札（メモが できた あとの 表示・3D の 画面）。 */
export function rightChip(field: IraiFieldId) {
  return IRAI.memo.chips.find((c) => c.field === field && c.correct);
}

/** 進み具合（3D の 画面と パネルで 同じ 物を 見る）。ステージに 入る たびに はじめから。 */
export interface IraiState {
  /** 「？」の 謎解きが 正解に なった。 */
  hatena: boolean;
  /** 質問して 答えを 聞いた 欄。 */
  answered: IraiFieldId[];
  /** 依頼メモが できた。 */
  memo: boolean;
  /** AI に わたした 物（none = まだ・short = 依頼の 文だけ・memo = 4つの メモ）。 */
  ai: "none" | "short" | "memo";
}
export const INITIAL_IRAI: IraiState = { hatena: false, answered: [], memo: false, ai: "none" };
export const useIrai = create<IraiState>(() => ({ ...INITIAL_IRAI }));

/** 台本の fx（irai-ans-doko など）→ 答えを 聞いた 欄。ほかの fx は null。 */
export function answeredByFx(id: string): IraiFieldId | null {
  const m = /^irai-ans-(nani|doko|itsu|ok)$/.exec(id);
  return m ? (m[1] as IraiFieldId) : null;
}

const SECTION_ORDER = ["s01-kiku", "s02-hatena", "s03-shitsumon", "s04-memo", "s05-tanaka"];

/**
 * 途中の 場面から 始めた ときの 進み具合（その 場面の 前までを 終わった ことに する）。
 * 3D の 画面は、これと 今の 進み具合の 進んで いる 方を 出す。
 */
export function baseOf(sectionId: string | null | undefined): IraiState {
  const i = Math.max(0, SECTION_ORDER.indexOf(sectionId ?? ""));
  return {
    hatena: i >= 2,
    answered: i >= 3 ? [...MEMO_FIELDS] : [],
    memo: i >= 4,
    ai: "none",
  };
}

/** 2つの 進み具合の 進んで いる 方。 */
export function mergeIrai(a: IraiState, b: IraiState): IraiState {
  return {
    hatena: a.hatena || b.hatena,
    answered: [...new Set([...a.answered, ...b.answered])],
    memo: a.memo || b.memo,
    ai:
      a.ai === "memo" || b.ai === "memo"
        ? "memo"
        : a.ai === "short" || b.ai === "short"
          ? "short"
          : "none",
  };
}

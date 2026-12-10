import type { UiKey } from "@/lib/t";
import { norm, type FieldResult } from "@/lib/paper-form";

/**
 * 不在票と 再配達の ステージ（docs/design/08_ランチと飲み会.md §5-5）の 判定。画面に よらない 計算だけ（tests/yubin.test.ts）。
 * 番号・日にち は 作り物。時間帯の 区分は 日本郵便の 郵便物の 再配達と 同じ 6つ（docs/research/日本の生活.md「不在票と 再配達」）。
 */

/** 不在票の お問い合わせ番号（12けた。3D の 紙には ui.json の yubin.slip.number を 4けたずつ 出す）。 */
export const TRACKING_DIGITS = "410827635519";

/** 再配達の 日（不在票の 次の 日から 保管期限 まで）。0 = 明日。 */
export const REDELIVER_DATES: readonly UiKey[] = [
  "yubin.date.0",
  "yubin.date.1",
  "yubin.date.2",
  "yubin.date.3",
  "yubin.date.4",
  "yubin.date.5",
  "yubin.date.6",
];

/** 希望の 時間帯（郵便物の 再配達と 同じ 区分）。 */
export const SLOTS = ["am", "12", "14", "16", "18", "19"] as const;
export type SlotId = (typeof SLOTS)[number];

export interface RedeliverInput {
  number: string;
  /** REDELIVER_DATES の 番号。null = まだ 選んで いない。 */
  date: number | null;
  slot: SlotId | null;
}

export type RedeliverResult = Record<"number" | "date" | "slot", FieldResult>;

/** 数字だけに する（全角・ハイフン・空白を 消す）。 */
export function digitsOf(s: string): string {
  return norm(s).replace(/[^0-9]/g, "");
}

/**
 * 番号: 不在票と 同じ 12けた。日: 明日（仕事の 帰りに 受け取る と 決めた）。
 * 時間帯: 仕事は 18時まで・家に 着くのは 19時ごろ なので、19時〜21時 だけ ○。
 * ✕ には 直す こと 1つ（答えは 出さない）。
 */
export function checkRedeliver(input: RedeliverInput): RedeliverResult {
  const d = digitsOf(input.number);
  const number: FieldResult = !d
    ? { ok: false, fix: "yubin.e.empty" }
    : d.length !== TRACKING_DIGITS.length
      ? { ok: false, fix: "yubin.e.numLen" }
      : d !== TRACKING_DIGITS
        ? { ok: false, fix: "yubin.e.numDiff" }
        : { ok: true };
  const date: FieldResult =
    input.date === null
      ? { ok: false, fix: "yubin.e.pick" }
      : input.date !== 0
        ? { ok: false, fix: "yubin.e.date" }
        : { ok: true };
  const slot: FieldResult =
    input.slot === null
      ? { ok: false, fix: "yubin.e.pick" }
      : input.slot === "19"
        ? { ok: true }
        : input.slot === "18"
          ? { ok: false, fix: "yubin.e.slot18" }
          : { ok: false, fix: "yubin.e.slotWork" };
  return { number, date, slot };
}

/** 4けたずつ ハイフンで 区切る（打った 番号を 見やすく する）。 */
export function groupDigits(s: string): string {
  return (
    digitsOf(s)
      .slice(0, 12)
      .match(/.{1,4}/g)
      ?.join("-") ?? ""
  );
}

/** サインの 線（指や マウスで 書いた 点の 列）。 */
export type Stroke = readonly (readonly [number, number])[];

/**
 * サインが 書けたか（受け取りの サイン。文字の 形は 見ない）。
 * 線の 長さの 合計と、横の 広がりが 少し ある こと（点を 1つ 打った だけ は ✕）。w = 書く 所の はば（px）。
 */
export function signOk(strokes: readonly Stroke[], w: number): boolean {
  let len = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const s of strokes)
    for (let i = 0; i < s.length; i += 1) {
      const [x, y] = s[i]!;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      if (i > 0) len += Math.hypot(x - s[i - 1]![0], y - s[i - 1]![1]);
    }
  return len >= w * 0.6 && maxX - minX >= w * 0.25;
}

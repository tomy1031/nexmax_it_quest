import type { UiKey } from "@/lib/t";
import { norm, type FieldResult } from "@/lib/paper-form";

/**
 * 不在票と 再配達の ステージ（docs/design/08_ランチと飲み会.md §5-7）の 判定。画面に よらない 計算だけ（tests/yubin.test.ts）。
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

/** 申し込んだ 日の 番号（台本の vars の rdDate）。まだ 申し込んで いない・途中の 場面から 始めた ときは 0 = 次の 日。 */
export function redeliverDate(vars: Record<string, string>): number {
  const i = Number(vars.rdDate ?? 0);
  return Number.isInteger(i) && i >= 0 && i < REDELIVER_DATES.length ? i : 0;
}

/** 希望の 時間帯（郵便物の 再配達と 同じ 区分）。 */
export const SLOTS = ["am", "12", "14", "16", "18", "19"] as const;
export type SlotId = (typeof SLOTS)[number];

export interface RedeliverInput {
  /** REDELIVER_DATES の 番号。null = まだ 選んで いない。 */
  date: number | null;
  slot: SlotId | null;
}

export type RedeliverResult = Record<"date" | "slot", FieldResult>;

/** 数字だけに する（全角・ハイフン・空白を 消す）。 */
export function digitsOf(s: string): string {
  return norm(s).replace(/[^0-9]/g, "");
}

/** 土曜日と 日曜日（REDELIVER_DATES の 番号）。 */
const WEEKEND: readonly number[] = [3, 4];

/**
 * 日は どれでも よい（自分で 決める）。時間帯は、家に いる 時間なら ○。
 * 仕事の 日は 家に 着くのが 19時ごろ → 19時〜21時。土曜日と 日曜日は 18時までに 帰る → 18時〜20時も よい。
 */
export function checkRedeliver(input: RedeliverInput): RedeliverResult {
  const date: FieldResult = input.date === null ? { ok: false, fix: "yubin.e.pick" } : { ok: true };
  const weekend = input.date !== null && WEEKEND.includes(input.date);
  const slot: FieldResult =
    input.slot === null
      ? { ok: false, fix: "yubin.e.pick" }
      : input.slot === "19" || (weekend && input.slot === "18")
        ? { ok: true }
        : weekend
          ? { ok: false, fix: "yubin.e.slotSoto" }
          : input.slot === "18"
            ? { ok: false, fix: "yubin.e.slot18" }
            : { ok: false, fix: "yubin.e.slotWork" };
  return { date, slot };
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

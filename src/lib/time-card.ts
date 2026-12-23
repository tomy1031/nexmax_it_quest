import { t, type UiKey } from "@/lib/t";

/**
 * 日付と 時間の 札（台本の time-card・sleep。src/ui/hud/TimeCard.tsx）の 字と 時刻の 計算。
 * 文は content/ui.json（timecard.*・date.week*）。docs/design/21_行き方を調べる.md §1-1。
 */

/** "21:30" → 分（0〜1439）。 */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return (h % 24) * 60 + m;
}

/** 分 → "7:00"（24時間の 形。目覚ましと 同じ）。 */
export function fromMinutes(min: number): string {
  const v = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
}

/** 夜か（18時から 朝 4時まで）。 */
export function isNight(hhmm: string): boolean {
  const h = Math.floor(toMinutes(hhmm) / 60);
  return h >= 18 || h < 4;
}

/** 札の 時間の 言い方（「夜 9時」「朝 7時」「2時30分」）。 */
export function timeLabel(hhmm: string): string {
  const v = toMinutes(hhmm);
  const h24 = Math.floor(v / 60);
  const m = v % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const key: UiKey = isNight(hhmm)
    ? "timecard.night"
    : h24 >= 4 && h24 < 11
      ? "timecard.morning"
      : "timecard.hour";
  const hour = t(key, { h: key === "timecard.hour" ? h24 : h12 });
  return m === 0 ? hour : hour + t("timecard.min", { n: m });
}

/** 札の 日。base から day 日 あと。weekday（日曜日=0）が あれば、その 日から 見て 次に 来る その 曜日（同じ 日も 入れる）。 */
export function cardDate(base: Date, day: number, weekday?: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + day);
  if (weekday !== undefined) d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  return d;
}

/** 札の 日付（「3月31日（水曜日）」）。 */
export function dateLabel(d: Date): string {
  return t("timecard.date", {
    m: d.getMonth() + 1,
    d: d.getDate(),
    w: t(`date.week${d.getDay()}` as UiKey),
  });
}

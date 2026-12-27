/**
 * 有給休暇（2日目以降の ステージ yukyu。docs/design/12_1日目の流れ.md §6 の 11・12_付録_yukyuの材料.md）。計算だけ（画面に よらない。tests/yukyu.test.ts）。
 * - 日付: 曜日は 年で かわるので、データに 書かず ゲームの 中の 年（入社式の 年）から 出す。
 *   入社 = 4月1日。有給が もらえる 日 = 入社から 6か月（10月1日）。家族が 来る 週 = 11月の 第2週（月〜金。祝日が 入らない）。
 *   相談と 申請の 日（半年後）= 10月の 第2水曜日。
 * - 休む 日を 選ぶ 判定（休める 日は 3日 あり、学生が 2日 選ぶ）と、3D と 画面で 分ける 様子。
 */
import { create } from "zustand";
import yukyuJson from "@content/yukyu.json";
import type { YukyuData } from "@/content/schema";
import { weekChar } from "@/lib/nittei";
import { gameDate } from "@/lib/season";
import { t, type UiKey } from "@/lib/t";

export const YUKYU = yukyuJson as YukyuData;

/** 入社の 月（4月）。 */
export const HIRE_MONTH = 4;

/** ゲームの 中の 年（4月1日の 入社式の 年）。 */
export const yukyuYear = () => gameDate().getFullYear();

/** その 月の 第 n の 〇曜日（weekday は 日曜日=0）。 */
export function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  const first = new Date(year, month - 1, 1).getDay();
  return new Date(year, month - 1, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

/** 有給が もらえる 月（入社から 6か月 = 10月）。 */
export const grantMonth = () => HIRE_MONTH + YUKYU.grant.months;
/** 有給が もらえる 日（10月1日）。 */
export const grantDate = (year: number) => new Date(year, grantMonth() - 1, 1);

/** 半年後の 相談と 申請の 日（10月の 第2水曜日）。 */
export const octToday = (year: number) => nthWeekday(year, 10, 3, 2);

/** 家族が 来る 週の 日（11月の 第2週。day は 月曜日=1 〜 金曜日=5）。 */
export function yoteiDate(year: number, day: number): Date {
  const mon = nthWeekday(year, 11, 1, 2);
  return new Date(year, 10, mon.getDate() + day - 1);
}

/** 「11月11日」。 */
export const md = (d: Date) => t("nittei.md", { m: d.getMonth() + 1, d: d.getDate() });
/** 「11月11日（木）」。 */
export const mdw = (d: Date) => `${md(d)}${t("nittei.wParen", { w: weekChar(d) })}`;
/** 「木」（曜日の 字）。 */
export const wOf = (d: Date) => weekChar(d);
/** かべの カレンダーの 日（MM-DD）。 */
export const dayKey = (d: Date) =>
  `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// ── 休む 日を 選ぶ ──

/** その 日を 選べるか。選べない ときは 予定の 名前と 理由。 */
export function yoteiPick(day: number): { ok: true } | { ok: false; what: string; why: string } {
  for (const row of YUKYU.yotei.rows) {
    const b = row.busy.find((x) => x.day === day && x.why);
    if (b) return { ok: false, what: b.what, why: b.why ?? "" };
  }
  return { ok: true };
}
/** 選べる 日（チームの 予定が ない 日。この 中から 2日 選ぶ）。 */
export const yoteiFreeDays = () => [1, 2, 3, 4, 5].filter((d) => yoteiPick(d).ok);

/** 「11月11日（木）・11月12日（金）」（選んだ 日）。 */
export const leaveDaysText = (year: number, days: readonly number[]): string =>
  days.map((d) => mdw(yoteiDate(year, d))).join(t("nittei.bullet"));

// ── 3D と 画面で 分ける 様子 ──

/**
 * 有給の 様子（台本の fx で 変わる。3D の かべの 画面と パソコンの 画面に 出す）。
 * 復習で とちゅうの 場面から 始めた ときは YUKYU_DONE_AT の fx を 先に 当てる。
 */
export interface YukyuScene {
  /** もらえる 日（10月1日）が 分かった。 */
  morau: boolean;
  /** 休む 日を 選んだ。 */
  picked: boolean;
  /** 選んだ 日（月曜日=1。とちゅうの 場面から 始めた ときは うしろの 2日）。 */
  days: readonly number[];
  /** 半年後（10月。有給が 10日 ある）。 */
  october: boolean;
  /** 申請した。 */
  applied: boolean;
  /** 承認された（のこり 8日）。 */
  approved: boolean;
}

export function initialYukyu(): YukyuScene {
  return {
    morau: false,
    picked: false,
    days: yoteiFreeDays().slice(-YUKYU.yotei.need),
    october: false,
    applied: false,
    approved: false,
  };
}

export function applyYukyuFx(s: YukyuScene, id: string): YukyuScene {
  switch (id) {
    case "yukyu-morau":
      return { ...s, morau: true };
    case "yukyu-pick":
      return { ...s, picked: true };
    case "yukyu-october":
      return { ...s, october: true };
    case "yukyu-applied":
      return { ...s, applied: true };
    case "yukyu-approved":
      return { ...s, approved: true };
    default:
      return s;
  }
}

/** 場面の はじめに もう 終わって いる 演出（とちゅうから 始めた とき）。 */
export const YUKYU_DONE_AT: Record<string, readonly string[]> = {
  "s01-morau": [],
  "s02-yotei": ["yukyu-morau"],
  "s03-sodan": ["yukyu-morau", "yukyu-pick", "yukyu-october"],
  "s04-shinsei": ["yukyu-morau", "yukyu-pick", "yukyu-october"],
};

export const yukyuAt = (sectionId: string): YukyuScene =>
  (YUKYU_DONE_AT[sectionId] ?? []).reduce(applyYukyuFx, initialYukyu());

export const useYukyuScene = create<YukyuScene>(() => initialYukyu());

/** のこりの 有給の 日数（10月より 前は 0日。承認の あとは 2日 使って 8日）。 */
export function leftDays(s: YukyuScene): number {
  if (!s.october) return 0;
  return s.approved ? YUKYU.grant.days - YUKYU.yotei.need : YUKYU.grant.days;
}

// ── 勤怠の 画面（panel "kintai"）の 有給の mode ──

const MODES = ["yotei", "shonin"] as const;
type YukyuMode = (typeof MODES)[number];
/** 有給の mode か（panel "kintai" で YukyuPanel を 出す）。 */
export const isYukyuMode = (mode: string): mode is YukyuMode =>
  (MODES as readonly string[]).includes(mode);

const HELP: Record<YukyuMode, UiKey> = {
  yotei: "yukyu.help.yotei",
  shonin: "yukyu.help.shonin",
};
export const yukyuHelp = (mode: string): UiKey => HELP[mode as YukyuMode] ?? HELP.yotei;

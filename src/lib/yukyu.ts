/**
 * 有給休暇（2日目以降の ステージ yukyu。docs/design/12_1日目の流れ.md §6 の 11・12_付録_yukyuの材料.md）。計算だけ（画面に よらない。tests/yukyu.test.ts）。
 * - 日付: 曜日は 年で かわるので、データに 書かず ゲームの 中の 年（入社式の 年）から 出す。
 *   入社 = 4月1日。有給が もらえる 日 = 入社から 6か月（10月1日）。家族が 来る 週 = 11月の 第2週（月〜金。祝日が 入らない）。
 *   相談と 申請の 日（半年後）= 10月の 第2水曜日（締め切りより 前）。
 * - 有給が もらえる 月を 選ぶ 判定・休む 日を 選ぶ 判定・申請の 締め切りの 日の 判定・有給の 申請の 書類（PaperFormPanel）。
 * ✕の ときは 直す こと 1つ（ui.json の キー）。答えの 文は 出さない。
 */
import { create } from "zustand";
import yukyuJson from "@content/yukyu.json";
import type { YukyuData } from "@/content/schema";
import { weekChar } from "@/lib/nittei";
import { norm, type FieldResult, type FormSpec } from "@/lib/paper-form";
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

// ── 1 有給が もらえる 月 ──

/** 選べる 月（入社の 4月から 12月まで）。 */
export const MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export type MonthPick = "ok" | "early" | "late";
export function pickMonth(m: number): MonthPick {
  const g = grantMonth();
  return m === g ? "ok" : m < g ? "early" : "late";
}

// ── 2 休む 日を 選ぶ ──

/** その 日を 選べるか。選べない ときは 予定の 名前と 理由。 */
export function yoteiPick(day: number): { ok: true } | { ok: false; what: string; why: string } {
  for (const row of YUKYU.yotei.rows) {
    const b = row.busy.find((x) => x.day === day && x.why);
    if (b) return { ok: false, what: b.what, why: b.why ?? "" };
  }
  return { ok: true };
}
/** 選べる 日（正解の 日。木曜日と 金曜日）。 */
export const yoteiFreeDays = () => [1, 2, 3, 4, 5].filter((d) => yoteiPick(d).ok);

/** 休みの 1日目と 最後の 日。 */
export const leaveStart = (year: number) => yoteiDate(year, yoteiFreeDays()[0] ?? 4);
export const leaveEnd = (year: number) => {
  const free = yoteiFreeDays();
  return yoteiDate(year, free[free.length - 1] ?? 5);
};

// ── 3 申請の 締め切り ──

/** 締め切り（休みの 1日目の 2週間 前）。 */
export function deadline(year: number): Date {
  const s = leaveStart(year);
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() - YUKYU.noticeDays);
}

/** 「11月11日」「11/11」「11月11日（木）」「１１月１１日」→ 月と 日。読めない ときは null。 */
export function parseMD(raw: string): { m: number; d: number } | null {
  const s = norm(raw)
    .replace(/[（(][^）)]*[）)]$/, "")
    .replace(/[／]/g, "/");
  const m = /^(\d{1,2})(?:月|\/)(\d{1,2})日?$/.exec(s);
  if (!m) return null;
  return { m: Number(m[1]), d: Number(m[2]) };
}
const toDate = (p: { m: number; d: number }, year: number) => new Date(year, p.m - 1, p.d);
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const OK: FieldResult = { ok: true };
const ng = (fix: UiKey): FieldResult => ({ ok: false, fix });

/** 締め切りの 日。休みの 日・1週間 前・遅い・早い で 直す ことが ちがう。 */
export function checkDeadline(text: string, year = yukyuYear()): FieldResult {
  if (!norm(text)) return ng("yukyu.e.dateEmpty");
  const p = parseMD(text);
  if (!p) return ng("yukyu.e.dateForm");
  const v = toDate(p, year);
  const dl = deadline(year);
  if (sameDay(v, dl)) return OK;
  const start = leaveStart(year);
  if (v >= start) return ng("yukyu.e.dlLeave");
  const week = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 7);
  if (sameDay(v, week)) return ng("yukyu.e.dlWeek");
  return ng(v > dl ? "yukyu.e.dlLate" : "yukyu.e.dlEarly");
}

// ── 4 有給の 申請の 書類 ──

function checkDate(text: string, want: Date, wrong: UiKey): FieldResult {
  if (!norm(text)) return ng("yukyu.e.dateEmpty");
  const p = parseMD(text);
  if (!p) return ng("yukyu.e.dateForm");
  return sameDay(toDate(p, want.getFullYear()), want) ? OK : ng(wrong);
}
export const checkLeaveStart = (text: string, year = yukyuYear()) =>
  checkDate(text, leaveStart(year), "yukyu.e.startWrong");
export const checkLeaveEnd = (text: string, year = yukyuYear()) =>
  checkDate(text, leaveEnd(year), "yukyu.e.endWrong");

export function checkLeaveDays(text: string): FieldResult {
  const s = norm(text).replace(/^(二|ふつか|２)/, "2");
  const m = /^(\d+)(日|日間|にち)?$/.exec(s);
  if (!m) return ng("yukyu.e.daysForm");
  if (Number(m[1]) !== YUKYU.yotei.need) return ng("yukyu.e.daysWrong");
  return OK;
}

/** です・ます で 終わる 文か（。は 無くても よい）。 */
const polite = (s: string) => /(です|ます|ました|ません|ください)[。.！!]?$/.test(norm(s));

/** 理由: 短い 一言で よい（「私用のため」）。くわしく 書かなくて よい。長すぎる ときは 短く。 */
export function checkLeaveReason(text: string): FieldResult {
  const s = norm(text);
  if (s.length < 2) return ng("yukyu.e.reason");
  if (s.length > 30) return ng("yukyu.e.reasonLong");
  // 家族と過ごす、という今回の練習に限った確認。本人の私生活や診断名を求めない。
  if (
    /発熱|はつねつ|(?:熱|ねつ)(?:が|は|で|の|を|だ|$)|風邪|かぜ|(?:体調|たいちょう|具合|ぐあい)(?:が|は)?(?:不良|ふりょう|悪|わる|よくな|良くな)|病気|びょうき|仮病|けびょう/.test(
      s,
    )
  )
    return ng("yukyu.e.reasonStory");
  return OK;
}

/** 引きつぎ: だれに・何を を 1文で、です・ます で。 */
export function checkHandover(text: string): FieldResult {
  const s = norm(text);
  if (s.length < 4) return ng("yukyu.e.handEmpty");
  if (
    !/(引きつ|引き継|引継|ひきつ|お願い|おねがい|たのみ|頼み|わたし(?:ま|た)|渡し|(?:見|み|し|やっ)て(?:もら|いただ)|担当|引き受け|引きうけ|(?:見|み|し|やり|対応し|確認し)ます)/.test(
      s,
    ) ||
    /(?:お願い|おねがい|担当)(?:は|を)?(?:しません|しない)|(?:頼|たの)(?:みません|まない)|(?:渡|わた)(?:しません|さない)|(?:引き継|引きつ|ひきつ)(?:ぎません|がない)|(?:見|やり|対応し|確認し|し)(?:ません|ない)/.test(
      s,
    )
  )
    return ng("yukyu.e.handWhat");
  const recipient = s.replace(
    /(?:ヘンディ|へんでぃ|へんでい|ヘンデイ|hendy)(?:さん)?(?:に)?(?:では|じゃ)(?:なく|ない|ありません)/gi,
    "",
  );
  if (!/(ヘンディ|へんでぃ|へんでい|ヘンデイ|hendy)/i.test(recipient)) return ng("yukyu.e.handWho");
  if (!polite(s)) return ng("yukyu.e.polite");
  if (!/(テスト|てすと|チケット|ちけっと|#\d)/.test(s)) return ng("yukyu.e.handTask");
  return OK;
}

/** 「11月11日（木）・11月12日（金）」（選んだ 日）。 */
export function leaveDaysText(year: number): string {
  return yoteiFreeDays()
    .map((d) => mdw(yoteiDate(year, d)))
    .join(t("nittei.bullet"));
}

/** 有給休暇の 申請（台本の panel "form" mode "yukyu"）。 */
export const YUKYU_FORM: FormSpec = {
  title: "yukyu.form.title",
  office: "yukyu.system",
  help: "yukyu.form.help",
  color: "#2f6f5e",
  icon: "🌴",
  memoTitle: "yukyu.form.memoTitle",
  memo: [
    { key: "yukyu.form.mDays", value: () => leaveDaysText(yukyuYear()) },
    { key: "yukyu.form.mLeft", value: "yukyu.form.mLeftV" },
    { key: "yukyu.form.mTalk", value: "yukyu.form.mTalkV" },
  ],
  memoStack: true,
  memoNote: "yukyu.form.memoNote",
  fields: [
    {
      id: "start",
      label: "yukyu.form.start",
      hint: "yukyu.form.dateHint",
      check: (s) => checkLeaveStart(s),
    },
    {
      id: "end",
      label: "yukyu.form.end",
      hint: "yukyu.form.dateHint",
      check: (s) => checkLeaveEnd(s),
    },
    { id: "days", label: "yukyu.form.days", hint: "yukyu.form.daysHint", check: checkLeaveDays },
    {
      id: "reason",
      label: "yukyu.form.reason",
      hint: "yukyu.form.reasonHint",
      check: checkLeaveReason,
    },
    {
      id: "handover",
      label: "yukyu.form.handover",
      hint: "yukyu.form.handHint",
      check: checkHandover,
    },
  ],
  ok: "yukyu.form.ok",
  go: "yukyu.form.go",
  submit: "yukyu.form.submit",
};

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
  /** 締め切りが 分かった。 */
  shimekiri: boolean;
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
    shimekiri: false,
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
    case "yukyu-shimekiri":
      return { ...s, shimekiri: true };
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
  "s03-sodan": ["yukyu-morau", "yukyu-pick", "yukyu-shimekiri", "yukyu-october"],
  "s04-shinsei": ["yukyu-morau", "yukyu-pick", "yukyu-shimekiri", "yukyu-october"],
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

const MODES = ["morau", "yotei", "shimekiri", "shonin"] as const;
type YukyuMode = (typeof MODES)[number];
/** 有給の mode か（KintaiPanel が YukyuPanel を 出す）。 */
export const isYukyuMode = (mode: string): mode is YukyuMode =>
  (MODES as readonly string[]).includes(mode);

const HELP: Record<YukyuMode, UiKey> = {
  morau: "yukyu.help.morau",
  yotei: "yukyu.help.yotei",
  shimekiri: "yukyu.help.shimekiri",
  shonin: "yukyu.help.shonin",
};
export const yukyuHelp = (mode: string): UiKey => HELP[mode as YukyuMode] ?? HELP.morau;

/**
 * 会議の 日を 決める（仕事の ステージ mail。docs/design/09_チケットと朝礼.md §13）。計算だけ（画面に よらない）。
 * - 予定の 表（content/nittei.json）: 「weekAfter の 次の 月曜日から 金曜日」の こま。年は ゲームの 中の 年。
 *   曜日は 年で かわるので、日付は データに 書かず ここで 計算する。
 * - 候補日の 欄の 判定（日付・曜日・時間の 形・2人とも 空いて いるか・重なり）と、1行の 返信の 判定。
 *   どちらも 決まりで 見る（AI には 聞かない。決まりの ✕を AI が 変える ことは ない）。
 */
import { create } from "zustand";
import nitteiJson from "@content/nittei.json";
import type { NitteiCell, NitteiTask } from "@/content/schema";
import { gameDate } from "@/lib/season";
import { DOUMO_POLITE } from "@/lib/mail";
import { t, type UiKey } from "@/lib/t";

const NITTEI = nitteiJson as unknown as { weekChars: string; tasks: NitteiTask[] };
export const NITTEI_TASKS = NITTEI.tasks;

export function nitteiById(id: string | undefined): NitteiTask | undefined {
  return NITTEI_TASKS.find((x) => x.id === id);
}

/** ゲームの 中の 年（4月1日の 入社式の 年）。 */
export const gameYear = () => gameDate().getFullYear();

export const cellKey = (c: NitteiCell) => `${c.day}-${c.slot}`;

/** weekAfter（MM-DD）の 次の 月曜日（その 日が 月曜日でも 次の 週）。 */
export function mondayAfter(weekAfter: string, year: number): Date {
  const [m, d] = weekAfter.split("-").map(Number) as [number, number];
  const base = new Date(year, m - 1, d);
  const add = (8 - base.getDay()) % 7 || 7;
  return new Date(year, m - 1, d + add);
}

/** こまの 日（月曜日=1 〜 金曜日=5）。 */
export function dayDate(weekAfter: string, day: number, year: number): Date {
  const mon = mondayAfter(weekAfter, year);
  return new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + day - 1);
}

/** 曜日の 字（content/nittei.json の weekChars。日曜日から）。 */
export const weekChar = (d: Date) => [...NITTEI.weekChars][d.getDay()] ?? "";

/** 日付を 2つに 分けて（「4月20日」と「（火）」）。表の 見出しで 2行に する。 */
export function dayParts(weekAfter: string, day: number, year: number): { md: string; w: string } {
  const d = dayDate(weekAfter, day, year);
  return {
    md: t("nittei.md", { m: d.getMonth() + 1, d: d.getDate() }),
    w: t("nittei.wParen", { w: weekChar(d) }),
  };
}

/** 日付だけ（「4月20日（火）」）。 */
export function formatDay(weekAfter: string, day: number, year: number): string {
  const p = dayParts(weekAfter, day, year);
  return `${p.md}${p.w}`;
}

/** 日本の 書き方の 日時（「4月20日（火）10:00〜11:00」）。 */
export function formatCell(
  task: Pick<NitteiTask, "slots">,
  weekAfter: string,
  cell: NitteiCell,
  year: number,
): string {
  const slot = task.slots.find((s) => s.id === cell.slot);
  return `${formatDay(weekAfter, cell.day, year)}${slot?.start ?? ""}${t("nittei.wave")}${slot?.end ?? ""}`;
}

/** その こまに 予定が ある 人（だれ・何の 予定）。 */
export function busyAt(task: NitteiTask, cell: NitteiCell): { name: string; what: string }[] {
  return task.people.flatMap((p) =>
    p.busy
      .filter((b) => b.day === cell.day && b.slot === cell.slot)
      .map((b) => ({ name: p.name, what: b.what })),
  );
}

/** 2人とも 空いて いる こま（表の 順: 月曜日の 朝から）。 */
export function freeCells(task: NitteiTask): NitteiCell[] {
  const out: NitteiCell[] = [];
  for (let day = 1; day <= 5; day += 1)
    for (const s of task.slots) {
      const cell = { day, slot: s.id };
      if (busyAt(task, cell).length === 0) out.push(cell);
    }
  return out;
}

// ── 書いた 日時を 読む ──

/** 全角の 数字・記号を 半角に。空白を とる。「～」「~」「-」「ー」を「〜」に そろえる。 */
export function normalize(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[：]/g, ":")
    .replace(/[／]/g, "/")
    .replace(/[（]/g, "(")
    .replace(/[）]/g, ")")
    .replace(/[～~〰−－‐-]/g, "〜")
    .replace(/\s+/g, "");
}

export interface ParsedSlot {
  month: number | null;
  date: number | null;
  /** （ ）の 中の 曜日の 字（無ければ null）。 */
  week: string | null;
  start: string | null;
  end: string | null;
  /** 時間を「10時」の 形で 書いた（「10:00」で ない）。 */
  jiForm: boolean;
}

const hm = (h: string, m: string | undefined) =>
  `${h.padStart(2, "0")}:${(m ?? "00").padStart(2, "0")}`;

/** 「4月20日（火）10:00〜11:00」「4/20(火) 10:00-11:00」「4月20日（火）10時〜11時」を 読む。 */
export function parseSlot(text: string): ParsedSlot {
  const s = normalize(text);
  const date = s.match(/(\d{1,2})(?:月|\/)(\d{1,2})日?/);
  const week = s.match(/\(([日月火水木金土])(?:曜日?)?\)/);
  // 日付の あとの 所で 時間を さがす（日付の 数字を 時間と まちがえない）
  const rest = date ? s.slice((date.index ?? 0) + date[0].length) : s;
  const colon = rest.match(/(\d{1,2}):(\d{2})(?:〜(?:(\d{1,2}):(\d{2}))?)?/);
  const ji = rest.match(/(\d{1,2})時(?:(\d{1,2})分?)?(?:〜(?:(\d{1,2})時(?:(\d{1,2})分?)?)?)?/);
  let start: string | null = null;
  let end: string | null = null;
  let jiForm = false;
  if (colon) {
    start = hm(colon[1]!, colon[2]);
    end = colon[3] ? hm(colon[3], colon[4]) : null;
    // 「10:00〜11時」の ような まぜた 形
    if (!end && ji && ji[3]) {
      end = hm(ji[3], ji[4]);
      jiForm = true;
    }
  } else if (ji) {
    start = hm(ji[1]!, ji[2]);
    end = ji[3] ? hm(ji[3], ji[4]) : null;
    jiForm = true;
  }
  return {
    month: date ? Number(date[1]) : null,
    date: date ? Number(date[2]) : null,
    week: week ? week[1]! : null,
    start,
    end,
    jiForm,
  };
}

// ── 候補日の 欄の 判定 ──

export type SlotStatus = "ok" | "partial" | "missing";
export type SlotProblem =
  | "date"
  | "week"
  | "weekday"
  | "weekdayWrong"
  | "time"
  | "timeEnd"
  | "slot"
  | "busy"
  | "dup"
  | "jiForm";

export interface SlotJudge {
  status: SlotStatus;
  /** 読めた こま（日付と 時間が 表の こまに 合う とき）。 */
  cell: NitteiCell | null;
  problem: SlotProblem | null;
  /** 直す こと（学生が 読む 文。ui.json から）。 */
  note: string | null;
}

/** 書いた 日時が、表の どの こまか（日付が 来週の 月〜金で、時間が こまの はじめと おわりに 合う とき）。 */
export function cellOf(
  task: NitteiTask,
  p: ParsedSlot,
  year: number,
): { day: number | null; cell: NitteiCell | null } {
  if (p.month === null || p.date === null) return { day: null, cell: null };
  let day: number | null = null;
  for (let i = 1; i <= 5; i += 1) {
    const d = dayDate(task.weekAfter, i, year);
    if (d.getMonth() + 1 === p.month && d.getDate() === p.date) day = i;
  }
  if (day === null) return { day: null, cell: null };
  const slot = task.slots.find((s) => s.start === p.start && s.end === p.end);
  return { day, cell: slot ? { day, slot: slot.id } : null };
}

const note = (key: UiKey, vars?: Record<string, string | number>) => t(key, vars);

/**
 * 候補日 1つの 判定（上から 1つ目の まちがいを 返す）。before は 前の 欄で 読めた こま（重なりを 見る）。
 * ✕: 日付が 無い・来週の 月〜金で ない・曜日が 無い／合わない・時間が 無い・おわりの 時間が 無い・こまに 合わない・予定が ある・重なる。
 * △: 時間を「10時〜11時」の 形で 書いた（合格は する）。
 */
export function judgeSlot(
  text: string,
  task: NitteiTask,
  year: number,
  before: readonly NitteiCell[] = [],
): SlotJudge {
  const miss = (problem: SlotProblem, n: string, cell: NitteiCell | null = null): SlotJudge => ({
    status: "missing",
    cell,
    problem,
    note: n,
  });
  const p = parseSlot(text);
  if (p.month === null || p.date === null) return miss("date", note("nittei.rule.date"));
  const { day, cell } = cellOf(task, p, year);
  if (day === null) return miss("week", note("nittei.rule.week"));
  if (!p.week) return miss("weekday", note("nittei.rule.weekday"));
  const real = weekChar(dayDate(task.weekAfter, day, year));
  if (p.week !== real)
    return miss(
      "weekdayWrong",
      note("nittei.rule.weekdayWrong", { m: p.month, d: p.date, w: p.week }),
    );
  if (!p.start) return miss("time", note("nittei.rule.time"));
  if (!p.end) return miss("timeEnd", note("nittei.rule.timeEnd"));
  if (!cell) return miss("slot", note("nittei.rule.slot"));
  const busy = busyAt(task, cell);
  if (busy.length > 0)
    return miss(
      "busy",
      note("nittei.rule.busy", { who: busy[0]!.name, what: busy[0]!.what }),
      cell,
    );
  if (before.some((b) => cellKey(b) === cellKey(cell)))
    return miss("dup", note("nittei.rule.dup"), cell);
  if (p.jiForm)
    return { status: "partial", cell, problem: "jiForm", note: note("nittei.rule.jiForm") };
  return { status: "ok", cell, problem: null, note: null };
}

/** 候補日の 欄を 順に 見る（2つ目からは 前の 欄と 重なって いないかも 見る）。 */
export function judgeSlots(texts: readonly string[], task: NitteiTask, year: number): SlotJudge[] {
  const seen: NitteiCell[] = [];
  return texts.map((text) => {
    const r = judgeSlot(text, task, year, seen);
    if (r.cell && r.status !== "missing") seen.push(r.cell);
    return r;
  });
}

export interface NitteiOutcome {
  /** そのまま えらばない 返事（無ければ いつもの 返事）。 */
  change: NonNullable<NitteiTask["reply"]["changes"]>[number] | null;
  /** 山本社長の 新しい 予定を 足した 表（change が 無ければ もとの 表）。 */
  task: NitteiTask;
  /** 決まる こま。 */
  cell: NitteiCell;
}

/** お客さまの 列（予定の 表の 2人目）。 */
const CLIENT = 1;

/**
 * 山本社長の 返事を 決める（送った 候補日と 予定の 表だけで 決まる。AI には 聞かない。docs/design/09 §13-8）。
 * 1. reply.changes の when の こまが 全部 候補日に ある → その busy が 山本社長に 入る。のこった 候補日が あれば それを えらび、
 *    無ければ 2人とも 空いて いる ほかの 日を 聞く。
 * 2. どれにも 合わない → 候補日の 2つ目（無ければ 2人とも 空いて いる 2つ目）。
 */
export function nitteiOutcome(task: NitteiTask, kouho: readonly NitteiCell[]): NitteiOutcome {
  const has = (c: NitteiCell) => kouho.some((k) => cellKey(k) === cellKey(c));
  const change = task.reply.changes?.find((c) => c.when.every(has));
  if (change) {
    const next: NitteiTask = {
      ...task,
      people: task.people.map((p, i) =>
        i === CLIENT
          ? { ...p, busy: [...p.busy, ...change.busy.map((c) => ({ ...c, what: change.what }))] }
          : p,
      ),
    };
    const cell = kouho.find((c) => busyAt(next, c).length === 0) ?? freeCells(next)[0];
    if (cell) return { change, task: next, cell };
  }
  const free = freeCells(task);
  return { change: null, task, cell: kouho[1] ?? kouho[0] ?? free[1] ?? free[0]! };
}

/** 山本社長と 決まる こま。 */
export const pickedCell = (task: NitteiTask, kouho: readonly NitteiCell[]): NitteiCell =>
  nitteiOutcome(task, kouho).cell;

// ── 1行の 返信（「承知いたしました。」＋ 日時の 復唱） ──

export type ReplyProblem =
  "casual" | "shochi" | "date" | "weekday" | "time" | "timeWrong" | "endWrong" | "polite";
export interface ReplyJudge {
  status: SlotStatus;
  problem: ReplyProblem | null;
  note: string | null;
}

const POLITE_END =
  /(です|ます|ました|ません|でした|ございます|ございました|ください|いたします|いたしました|おります|申し上げます)[ねよ]?$/;

export function judgeReply(
  text: string,
  task: NitteiTask,
  cell: NitteiCell,
  year: number,
): ReplyJudge {
  const miss = (problem: ReplyProblem, n: string): ReplyJudge => ({
    status: "missing",
    problem,
    note: n,
  });
  const s = normalize(text);
  const plain = s.replace(DOUMO_POLITE, "");
  const casual = task.reply.casual.find((w) => plain.includes(normalize(w)));
  if (casual) return miss("casual", note("nittei.reply.casual", { word: casual }));
  if (!/承知|かしこまり/.test(s)) return miss("shochi", note("nittei.reply.shochi"));
  const p = parseSlot(s);
  const d = dayDate(task.weekAfter, cell.day, year);
  if (p.month !== d.getMonth() + 1 || p.date !== d.getDate())
    return miss("date", note("nittei.reply.date"));
  if (p.week && p.week !== weekChar(d)) return miss("weekday", note("nittei.reply.weekday"));
  const slot = task.slots.find((x) => x.id === cell.slot);
  if (!p.start) return miss("time", note("nittei.reply.time"));
  if (!slot || p.start !== slot.start) return miss("timeWrong", note("nittei.reply.timeWrong"));
  if (p.end && p.end !== slot.end) return miss("endWrong", note("nittei.reply.endWrong"));
  const sentences = s
    .split(/[。！!]/)
    .map((x) => x.replace(/[、,]+$/, ""))
    .filter((x) => x.length > 0);
  if (sentences.length === 0 || !sentences.every((x) => POLITE_END.test(x)))
    return miss("polite", note("nittei.reply.polite"));
  if (!/承知いたし|かしこまりました/.test(s))
    return { status: "partial", problem: null, note: note("nittei.reply.itashimasu") };
  return { status: "ok", problem: null, note: null };
}

// ── 進み具合（3D の かべの 画面と 画面の 間で 分ける。保存は しない） ──

interface NitteiState {
  /** 予定の 表で 見つけた こま。 */
  found: string[];
  /** 送った メールの 候補日（読めた こま）。 */
  kouho: NitteiCell[];
  /** 予定に 入れた こま（決まった 打ち合わせ）。 */
  added: NitteiCell | null;
  /** 山本社長の 返事の 中で、学生の メールに 合わせた 文（content/replies.json）。 */
  words: string[] | null;
}

export const useNittei = create<NitteiState>(() => ({
  found: [],
  kouho: [],
  added: null,
  words: null,
}));
export const resetNittei = () =>
  useNittei.setState({ found: [], kouho: [], added: null, words: null });

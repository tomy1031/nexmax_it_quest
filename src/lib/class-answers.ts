import {
  isFree,
  type AnswerKind,
  type AnswerResult,
  type ClassAnswerRow,
} from "@/lib/answers-rules";
import { supabaseClient, useAuth } from "@/lib/auth";
import { fakeProgress } from "@/lib/progress-fake";
import { currentOf, groupStudents, type ClassRow } from "@/lib/progress-rules";
import { clearSections, withSplitSections } from "@/lib/section-splits";

/**
 * 先生の 画面の 答えの まとめ方（docs/design/05_先生の画面.md §8）。
 * 読むのは fetchClassAnswers だけ。ほかは 画面も DB も 使わない 計算（tests/class-answers.test.ts）。
 */

/** DB の 関数が 1回に 返す 行の 上限（こえる ときは ステージごとに 分けて 読む）。 */
export const ANSWER_ROW_LIMIT = 10_000;
/** 「つまずいた 問題」に 出す 問題の 答えた 人数（クラスが 小さい ときは SMALL）。 */
export const HARD_MIN_STUDENTS = 3;
export const HARD_MIN_STUDENTS_SMALL = 2;
/** 遊んだ 学生が これより 少ない クラスは「小さい クラス」。 */
export const SMALL_CLASS = 4;
export const HARD_ITEMS_MAX = 8;

// ── 読む ──

/** 1回に 読む 行の 数（Supabase は 1回に 1,000行までしか 返さない のが ふつうなので、分けて 読む）。 */
export const ANSWER_PAGE = 1000;

/** 読んだ 答え。full = 1つの ステージだけで 上限に 届き、古い 分を 出せて いない。 */
export interface ClassAnswers {
  rows: ClassAnswerRow[];
  full: boolean;
}

/** 1ページずつ、上限まで 読む。どこかで 読めなければ null。 */
export async function readPages(
  readPage: (from: number, to: number) => Promise<ClassAnswerRow[] | null>,
): Promise<ClassAnswerRow[] | null> {
  const out: ClassAnswerRow[] = [];
  for (let from = 0; from < ANSWER_ROW_LIMIT; from += ANSWER_PAGE) {
    const page = await readPage(from, from + ANSWER_PAGE - 1);
    if (!page) return null;
    out.push(...page);
    if (page.length < ANSWER_PAGE) break;
  }
  return out;
}

/** 読んだ 分を 合わせる（同じ 行は 1つに。新しい 順）。 */
export function mergeAnswers(...lists: readonly (readonly ClassAnswerRow[])[]): ClassAnswerRow[] {
  const byId = new Map<number, ClassAnswerRow>();
  for (const list of lists) for (const r of list) byId.set(r.id, r);
  return [...byId.values()].sort(byNewest);
}

/**
 * 期間の 答えを 全部 読む。まとめて 読んで 上限に 届いたら、ステージごとに 分けて 読み足す。
 * read = 1つの ステージ（null なら 全部）を 上限まで 読む。
 */
export async function readAllStages(
  read: (stageId: string | null) => Promise<ClassAnswerRow[] | null>,
  stageIds: readonly string[],
): Promise<ClassAnswers | null> {
  const first = await read(null);
  if (!first) return null;
  if (first.length < ANSWER_ROW_LIMIT) return { rows: mergeAnswers(first), full: false };
  const lists = [first];
  let full = false;
  for (const id of stageIds) {
    const rows = await read(id);
    if (!rows) return null;
    if (rows.length >= ANSWER_ROW_LIMIT) full = true;
    lists.push(rows);
  }
  return { rows: mergeAnswers(...lists), full };
}

/** 前に 読んだ 分（この ページを 開いて いる 間だけ。端末には 残さない）。 */
interface Kept extends ClassAnswers {
  since: string | null;
}
const kept = new Map<string, Kept>();
/** 読み足す ときに 少し 戻る 時間（ほとんど 同時に 入った 行を 落とさない）。 */
const OVERLAP_MS = 60_000;

/** 前に 読んだ 分で 足りるか（前の 期間が、いま 見たい 期間を ふくむ）。 */
export function covers(keptSince: string | null, since: string | null): boolean {
  if (keptSince === null) return true;
  return since !== null && Date.parse(keptSince) <= Date.parse(since);
}

/**
 * 学校 × 期生の 答え（管理者だけ。DB の 関数 itquest_class_answers。新しい 順）。
 * sinceIso が null なら 全部の 期間。読めなければ null。
 *
 * 無料の 枠（1か月に 読める 量）の ために、1回 読んだ 答えは もう 読まない。
 * 答えは 足すだけで 書きかわらないので、2回目からは 新しい 分だけ 読み足す。
 */
export async function fetchClassAnswers(
  university: string,
  cohort: number,
  stageIds: readonly string[],
  sinceIso: string | null,
): Promise<ClassAnswers | null> {
  const inPeriod = (rows: readonly ClassAnswerRow[]) => {
    const since = sinceIso ? Date.parse(sinceIso) : null;
    return rows.filter((r) => since === null || Date.parse(r.created_at) >= since);
  };
  const fake = fakeProgress();
  if (fake) return { rows: inPeriod(fake.classAnswers ?? []).sort(byNewest), full: false };
  const uid = useAuth.getState().session?.user.id;
  if (!uid) return null;
  const key = `${uid}:${university}:${cohort}`;
  const old = kept.get(key);
  const reuse = old && !old.full && covers(old.since, sinceIso) ? old : null;
  const newest = reuse?.rows[0] ? Date.parse(reuse.rows[0].created_at) : null;
  const from = reuse
    ? newest === null
      ? reuse.since
      : new Date(newest - OVERLAP_MS).toISOString()
    : sinceIso;
  try {
    const supabase = await supabaseClient();
    const got = await readAllStages(
      (stage) =>
        readPages(async (a, b) => {
          const { data, error } = await supabase
            .rpc("itquest_class_answers", {
              p_university: university,
              p_cohort: cohort,
              p_stage: stage,
              p_since: from,
            })
            .order("id", { ascending: false })
            .range(a, b);
          return error || !Array.isArray(data) ? null : (data as ClassAnswerRow[]);
        }),
      stageIds,
    );
    if (!got) return null;
    const next: Kept = {
      since: reuse ? reuse.since : sinceIso,
      rows: reuse ? mergeAnswers(reuse.rows, got.rows) : got.rows,
      full: got.full,
    };
    kept.set(key, next);
    return { rows: inPeriod(next.rows), full: next.full };
  } catch {
    return null;
  }
}

// ── 期間 ──

export type Period = "today" | "week" | "all";

/** 期間の 始め（ISO）。today = この 端末の 今日の 0時。week = 7日前。all = null。 */
export function periodSince(period: Period, now = new Date()): string | null {
  if (period === "all") return null;
  if (period === "week") return new Date(now.getTime() - 7 * 24 * 3600_000).toISOString();
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

// ── ならべ方 ──

const ms = (s: string | null | undefined) => (s ? Date.parse(s) || 0 : 0);

/** 古い 順（同じ 時刻なら 回数・id の 順）。 */
export function byOldest(a: ClassAnswerRow, b: ClassAnswerRow): number {
  return ms(a.created_at) - ms(b.created_at) || a.try - b.try || a.id - b.id;
}
export function byNewest(a: ClassAnswerRow, b: ClassAnswerRow): number {
  return -byOldest(a, b);
}

/** 問題の 鍵（同じ item_id でも ステージが ちがえば 別の 問題）。 */
export const itemKey = (r: Pick<ClassAnswerRow, "stage_id" | "item_id">) =>
  `${r.stage_id}|${r.item_id}`;

export const nameOf = (r: { display_name: string | null }) => (r.display_name ?? "").trim() || "?";

// ── 1回目の 正解の 割合 ──

/**
 * 1回目の 正解の 割合（0〜1）。学生 × 問題ごとに、いちばん 古い 答えが ok なら 正解と 数える。
 * part（△）は 正解に 数えない。正解の ない 入力（free:）は 入れない。答えが 無ければ null。
 */
export function firstTryRate(rows: readonly ClassAnswerRow[]): number | null {
  const first = new Map<string, ClassAnswerRow>();
  for (const r of rows) {
    if (isFree(r.item_id)) continue;
    const k = `${r.profile_id}|${itemKey(r)}`;
    const prev = first.get(k);
    if (!prev || byOldest(r, prev) < 0) first.set(k, r);
  }
  if (first.size === 0) return null;
  let ok = 0;
  for (const r of first.values()) if (r.result === "ok") ok += 1;
  return ok / first.size;
}

// ── 問題ごと ──

export interface AnswerCount {
  answer: string;
  /** この 答えを 出した 学生の 数（1人が 何回 出しても 1人）。 */
  students: number;
  /** この 答えが 正解と 判定された ことが ある。 */
  ok: boolean;
  result: AnswerResult;
}

export interface ItemSummary {
  key: string;
  stageId: string;
  sectionId: string;
  kind: AnswerKind;
  itemId: string;
  /** 問題の 文（いちばん 新しい 行の もの）。 */
  label: string;
  /** 答えた 学生の 数。 */
  students: number;
  /** 英語ヒントを 見て 答えた 学生の 数。 */
  enHintStudents: number;
  /** 正解の ない 入力（free:）は null。 */
  firstOkRate: number | null;
  /** 学生 1人が 答えた 回数の 平均。 */
  avgTries: number;
  /** 答えごとの 人数（多い 順）。 */
  answers: AnswerCount[];
  /** 学生ごとの 答え（古い 順。書く・話す 問題で 見る）。 */
  byStudent: { id: string; name: string; rows: ClassAnswerRow[] }[];
  /** はじめて 答えが 来た 時刻（場面の 中の 順に 使う）。 */
  firstAt: number;
}

export function summarizeItems(rows: readonly ClassAnswerRow[]): ItemSummary[] {
  const groups = new Map<string, ClassAnswerRow[]>();
  for (const r of rows) {
    const k = itemKey(r);
    let g = groups.get(k);
    if (!g) groups.set(k, (g = []));
    g.push(r);
  }
  const out: ItemSummary[] = [];
  for (const [key, list] of groups) {
    const sorted = [...list].sort(byOldest);
    const first = sorted[0]!;
    const latest = sorted[sorted.length - 1]!;
    const students = new Map<string, { id: string; name: string; rows: ClassAnswerRow[] }>();
    const enHintWho = new Set<string>();
    for (const r of sorted) {
      let s = students.get(r.profile_id);
      if (!s) students.set(r.profile_id, (s = { id: r.profile_id, name: nameOf(r), rows: [] }));
      s.rows.push(r);
      if (r.used_en_hint) enHintWho.add(r.profile_id);
    }
    const answers = new Map<string, { who: Set<string>; ok: boolean; result: AnswerResult }>();
    for (const r of sorted) {
      let a = answers.get(r.answer);
      if (!a) answers.set(r.answer, (a = { who: new Set(), ok: false, result: r.result }));
      a.who.add(r.profile_id);
      if (r.result === "ok") a.ok = true;
      a.result = r.result;
    }
    const n = students.size;
    out.push({
      key,
      stageId: first.stage_id,
      sectionId: first.section_id,
      kind: first.kind,
      itemId: first.item_id,
      label: latest.label,
      students: n,
      enHintStudents: enHintWho.size,
      firstOkRate: firstTryRate(sorted),
      avgTries: n === 0 ? 0 : sorted.length / n,
      answers: [...answers.entries()]
        .map(([answer, a]) => ({
          answer,
          students: a.who.size,
          ok: a.ok,
          result: a.ok ? ("ok" as const) : a.result,
        }))
        .sort((a, b) => b.students - a.students || Number(b.ok) - Number(a.ok)),
      byStudent: [...students.values()],
      firstAt: ms(first.created_at),
    });
  }
  return out;
}

/** 場面の 順（sectionOrder に 無い 場面は 後ろ）→ はじめて 答えが 来た 順。 */
export function sortItemsBySection(
  items: readonly ItemSummary[],
  sectionOrder: readonly string[],
): ItemSummary[] {
  const at = (id: string) => {
    const i = sectionOrder.indexOf(id);
    return i < 0 ? sectionOrder.length : i;
  };
  return [...items].sort((a, b) => at(a.sectionId) - at(b.sectionId) || a.firstAt - b.firstAt);
}

/** 「つまずいた 問題」に 出す 人数の 下限（遊んだ 学生が SMALL_CLASS より 少ない クラスは 2人）。 */
export function hardMinStudents(players: number): number {
  return players < SMALL_CLASS ? HARD_MIN_STUDENTS_SMALL : HARD_MIN_STUDENTS;
}

/**
 * つまずいた 問題: 1回目の 正解の 割合が 低い 順（同じなら 答えた 人が 多い 順）。
 * 答えた 学生が 下限より 少ない 問題・全員が 1回目で 正解した 問題は 出さない。
 */
export function hardItems(
  items: readonly ItemSummary[],
  players: number,
  limit = HARD_ITEMS_MAX,
): ItemSummary[] {
  const min = hardMinStudents(players);
  return items
    .flatMap((i) =>
      i.firstOkRate !== null && i.firstOkRate < 1 && i.students >= min
        ? [{ i, rate: i.firstOkRate }]
        : [],
    )
    .sort(
      (a, b) => a.rate - b.rate || b.i.students - a.i.students || a.i.key.localeCompare(b.i.key),
    )
    .slice(0, limit)
    .map((x) => x.i);
}

// ── 学生ごと ──

export interface StudentSummary {
  id: string;
  name: string;
  /** さいごに 遊んだ 時刻（答え・進み具合の 新しい ほう）。無ければ 0。 */
  lastAt: number;
  /** 全部の 場面を 終えた ステージの 数。 */
  cleared: number;
  /** いま 居る 場面。 */
  current: { stageId: string; sectionId: string } | null;
  answers: number;
  firstOkRate: number | null;
  /** 書く・話すの 答えの うち ○ の 割合（答えが 無ければ null）。 */
  outputOkRate: number | null;
  outputAnswers: number;
  rows: ClassAnswerRow[];
}

export type StageSections = readonly { id: string; sections: readonly { id: string }[] }[];

/** 学生 1人の 終えた ステージ（全部の 場面に finished_at が ある。あとから 足した 場面は 数えない）。 */
export function clearedStageIds(rows: readonly ClassRow[], stages: StageSections): string[] {
  return stages
    .filter((s) => {
      const mine = rows.filter((r) => r.finished_at && r.stage_id === s.id && r.section_id);
      const done = new Set(
        withSplitSections(
          s.id,
          mine.map((r) => r.section_id!),
        ),
      );
      const need = clearSections(
        s.id,
        s.sections.map((x) => x.id),
      );
      return need.length > 0 && need.every((id) => done.has(id));
    })
    .map((s) => s.id);
}

/**
 * 学生ごとの まとめ。進み具合に いる 学生（まだ 答えが 無い 人も）と、答えだけ ある 学生の 両方を 出す。
 * 順は 進み具合の 順（DB の 登録の 順）→ 答えだけの 人。
 */
export function summarizeStudents(
  answers: readonly ClassAnswerRow[],
  progress: readonly ClassRow[],
  stages: StageSections,
): StudentSummary[] {
  const byId = new Map<string, ClassAnswerRow[]>();
  const names = new Map<string, string>();
  for (const r of answers) {
    let l = byId.get(r.profile_id);
    if (!l) byId.set(r.profile_id, (l = []));
    l.push(r);
    if (!names.has(r.profile_id)) names.set(r.profile_id, nameOf(r));
  }
  const prog = groupStudents(progress);
  const ids = [
    ...prog.map((p) => p.id),
    ...[...byId.keys()].filter((id) => !prog.some((p) => p.id === id)),
  ];
  return ids.map((id) => {
    const p = prog.find((x) => x.id === id);
    const rows = [...(byId.get(id) ?? [])].sort(byOldest);
    const out = rows.filter(
      (r) => (r.kind === "write" || r.kind === "speak") && !isFree(r.item_id),
    );
    const cur = p ? currentOf(p.rows) : null;
    const lastAnswer = rows.length ? ms(rows[rows.length - 1]!.created_at) : 0;
    const lastProgress = Math.max(0, ...(p?.rows ?? []).map((r) => ms(r.updated_at)));
    return {
      id,
      name: p?.name ?? names.get(id) ?? "?",
      lastAt: Math.max(lastAnswer, lastProgress),
      cleared: p ? clearedStageIds(p.rows, stages).length : 0,
      current: cur ? { stageId: cur.stageId, sectionId: cur.sectionId } : null,
      answers: rows.length,
      firstOkRate: firstTryRate(rows),
      outputOkRate: out.length ? out.filter((r) => r.result === "ok").length / out.length : null,
      outputAnswers: out.length,
      rows,
    };
  });
}

export type StudentSortKey =
  "name" | "lastAt" | "cleared" | "answers" | "firstOkRate" | "outputOkRate";

/** 学生の 表の 並べかえ（null は いつも 後ろ。名前は 五十音・アルファベットの 順）。 */
export function sortStudents(
  list: readonly StudentSummary[],
  key: StudentSortKey,
  asc: boolean,
): StudentSummary[] {
  const dir = asc ? 1 : -1;
  return [...list].sort((a, b) => {
    if (key === "name") return dir * a.name.localeCompare(b.name, "ja");
    const x = a[key];
    const y = b[key];
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return dir * (x - y) || a.name.localeCompare(b.name, "ja");
  });
}

// ── ステージごとの 進み ──

export interface StageProgress {
  stageId: string;
  /** 全部の 場面を 終えた 人。 */
  done: number;
  /** 始めたが、まだ 終えて いない 人。 */
  doing: number;
}

/** ステージごとに、終えた 人・とちゅうの 人を 数える（だれも 始めて いない ステージは 出さない）。 */
export function stageProgress(
  progress: readonly ClassRow[],
  stages: StageSections,
): StageProgress[] {
  const students = groupStudents(progress);
  const out: StageProgress[] = [];
  for (const st of stages) {
    let done = 0;
    let doing = 0;
    for (const s of students) {
      const mine = s.rows.filter((r) => r.stage_id === st.id);
      if (mine.length === 0) continue;
      if (clearedStageIds(mine, [st]).length) done += 1;
      else doing += 1;
    }
    if (done + doing > 0) out.push({ stageId: st.id, done, doing });
  }
  return out;
}

/** 遊んだ 学生（答えが ある・進み具合の 行が ある）の 数。 */
export function playerCount(
  answers: readonly ClassAnswerRow[],
  progress: readonly ClassRow[],
): number {
  const ids = new Set(answers.map((r) => r.profile_id));
  for (const r of progress) if (r.stage_id) ids.add(r.profile_id);
  return ids.size;
}

// ── CSV ──

/** 表計算で 式として 動く 頭の 字。 */
const FORMULA_HEAD = /^[=+\-@]/;

/** CSV の 1つの セル（式に しない・" と 改行を 包む）。 */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (FORMULA_HEAD.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** CSV の 文字列（先頭に BOM。Excel で 文字化け しない。行は CRLF）。 */
export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

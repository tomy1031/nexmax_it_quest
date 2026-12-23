import type { ClassAnswerRow } from "@/lib/answers-rules";
import { nameOf } from "@/lib/class-answers";
import { NIPPO_ROWS, type NippoLines, type NippoRow } from "@/lib/class-nippo-rules";
import { dateKey } from "@/lib/word-quiz";

/**
 * 先生の 画面の「日報」（docs/design/05_先生の画面.md §14）の 計算。答えの 記録から 日報だけを 集める。
 * 画面も 保存も 使わない（tests/class-nippo-board.test.ts）。
 */

/** 1人の 1日分の 日報。 */
export interface NippoSheet {
  profileId: string;
  name: string;
  /** 出した 時刻（書き直した ときは 新しい ほう）。 */
  at: string;
  /** 書いた ときに いた ステージと 場面。 */
  stageId: string;
  sectionId: string;
  lines: NippoLines;
}

export interface NippoDay {
  /** 日（YYYY-MM-DD。先生の 端末の 時刻で 数える）。 */
  date: string;
  sheets: NippoSheet[];
  /** その 日に 答えが あるのに、日報が 無い 学生の 名前。 */
  missing: { profileId: string; name: string }[];
}

const PREFIX = "free:nippo-day:";
/** 答えの 記録の 行が 日報の どの 行か。日報で なければ null。 */
export function nippoRowOf(itemId: string): NippoRow | null {
  const id = itemId.startsWith(PREFIX) ? itemId.slice(PREFIX.length) : null;
  return NIPPO_ROWS.find((r) => r === id) ?? null;
}

/**
 * 1回に 出した 3行は、ほとんど 同じ 時刻に 入る。書き直すと 新しい 行が 足される。
 * 書き直して 消した 行（前は 書いて、今は 空）を 残さない ために、いちばん 新しい 行から この 間の 分だけを 1回と 数える。
 */
const ONE_SEND_MS = 5_000;

/** 日ごとに まとめる（新しい 日が 先）。日報が 1つも 無い 日は 出さない。 */
export function nippoDays(rows: readonly ClassAnswerRow[]): NippoDay[] {
  const days = new Map<string, Map<string, ClassAnswerRow[]>>();
  for (const r of rows) {
    const date = dateKey(new Date(r.created_at));
    const people = days.get(date) ?? new Map<string, ClassAnswerRow[]>();
    days.set(date, people);
    people.set(r.profile_id, [...(people.get(r.profile_id) ?? []), r]);
  }
  const out: NippoDay[] = [];
  for (const [date, people] of days) {
    const sheets: NippoSheet[] = [];
    const missing: NippoDay["missing"] = [];
    for (const [profileId, list] of people) {
      const nippo = list
        .filter((r) => nippoRowOf(r.item_id))
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
      const last = nippo[0];
      const name = nameOf(list[0]!);
      if (!last) {
        missing.push({ profileId, name });
        continue;
      }
      const lines: NippoLines = { did: "", learned: "", next: "" };
      for (const r of nippo) {
        if (Date.parse(last.created_at) - Date.parse(r.created_at) > ONE_SEND_MS) break;
        const row = nippoRowOf(r.item_id)!;
        lines[row] ||= r.answer;
      }
      sheets.push({
        profileId,
        name,
        at: last.created_at,
        stageId: last.stage_id,
        sectionId: last.section_id,
        lines,
      });
    }
    if (!sheets.length) continue;
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "ja");
    out.push({ date, sheets: sheets.sort(byName), missing: missing.sort(byName) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

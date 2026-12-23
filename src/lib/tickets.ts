import ticketsJson from "@content/tickets.json";
import { create } from "zustand";
import type { TicketBoard } from "@/content/schema";
import { t } from "@/lib/t";

export const TICKET_BOARDS = ticketsJson.boards as TicketBoard[];
/** 学生が 作った イシューを 出す board（ステージ2の stage2-bug）。番号と リポジトリの 名前に 使う。 */
export const OWN_BOARD = TICKET_BOARDS.find((b) => b.own);

/** コメントの 判定。keywords の 組ごとに、どれか 1つが 入って いれば 合格。 */
/** 「確認しました。押せません。」「大丈夫では ありません。」「確認して いません。」（reject の ある 所だけで 見る）。 */
const STILL_BROKEN =
  /(?:押せ|おせ)(?:ません(?:でした)?|ない(?:です)?|なかった(?:です)?)(?:[。.!！]|$)|大丈夫(?:では|じゃ)|(?:確認|かくにん)して(?:い)?(?:ません|ない)|確かめて(?:い)?(?:ません|ない)/;

export function judgeTicketComment(
  text: string,
  keywords: string[][],
  reject: readonly string[] = [],
): boolean {
  const s = text.replace(/\s+/g, "").toLowerCase();
  if (s.length < 3) return false;
  if (hitsReject(text, reject)) return false;
  return keywords.every((group) => group.some((k) => s.includes(k.toLowerCase())));
}

/** 反対の 意味の ことば（reject）が 入って いるか。入って いたら、miss の 代わりに rejectMiss を 出す。 */
export function hitsReject(text: string, reject: readonly string[] = []): boolean {
  const s = text.replace(/\s+/g, "").toLowerCase();
  if (reject.length > 0 && STILL_BROKEN.test(s)) return true;
  return reject.some((k) => s.includes(k.replace(/\s+/g, "").toLowerCase()));
}

// ── 学生が 作った イシュー（docs/design/09_チケットと朝礼.md §2-3） ──

/** バグ報告書の 4つの 欄（テスターの 画面と 同じ 形）。 */
export interface IssueDraft {
  where: string;
  action: string;
  actual: string;
  expected: string;
}

/** 学生が テストの 報告書から 作った イシュー。番号は 作った 順（1つ目が 0）。 */
export interface MyIssue {
  /** テストした 画面（content/bug-tasks.json の id）。 */
  task: string;
  screen: string;
  draft: IssueDraft;
  /** 学生が 自分で 書いた 題（無ければ「画面： どう なったか」）。本番の エラー（docs/design/09 §8）。 */
  title?: string;
  /** 重要度（本番の エラーで 選ぶ。一覧に priority: high などの ラベルが 付く）。 */
  priority?: "high" | "middle" | "low";
}

interface MyIssuesState {
  issues: MyIssue[];
}

/**
 * 学生が 作った イシュー。ステージ2の テスターの 画面で 作り、あとの イシューと プルリクエストの 画面で 読む。
 * 端末には 残さない（テスターの 仕事を 始める ときに 空に する）。
 */
export const useMyIssues = create<MyIssuesState>(() => ({ issues: [] }));

/** 欄の 文の 終わりの「。」や 空白を 取る。 */
export const cleanField = (s: string) => s.trim().replace(/[。.．\s]+$/u, "");

/** 報告書を イシューに する。同じ 画面の イシューが もう あれば、本文を 書きかえる（番号は 変えない）。 */
export function saveMyIssue(issue: MyIssue): void {
  const list = useMyIssues.getState().issues;
  const at = list.findIndex((i) => i.task === issue.task);
  const next = at < 0 ? [...list, issue] : list.map((i, n) => (n === at ? issue : i));
  useMyIssues.setState({ issues: next });
}

/** イシューの 題（「画面： どう なったか」）。 */
export function myIssueTitle(issue: Pick<MyIssue, "screen" | "draft" | "title">): string {
  if (issue.title?.trim()) return issue.title.trim();
  return t("issue.titleOf", {
    screen: issue.screen,
    actual: cleanField(issue.draft.actual) || "＿＿",
  });
}

export function resetMyIssues(): void {
  useMyIssues.setState({ issues: [] });
}

/** 学生の イシューの 番号（start から 作った 順）。 */
export function myIssueNo(issues: readonly MyIssue[], task: string, start: number): number | null {
  const at = issues.findIndex((i) => i.task === task);
  return at < 0 ? null : start + at;
}

/**
 * 直した バグの イシューの 番号。その 画面の イシューが 無ければ、1つ目の イシュー。
 * 学生の イシューが 1つも 無い（途中の 場面から 始めた）ときは null（データの 番号を 使う）。
 */
export function fixedIssueNo(
  issues: readonly MyIssue[],
  task: string | undefined,
  start: number,
): number | null {
  if (issues.length === 0) return null;
  return (task ? myIssueNo(issues, task, start) : null) ?? start;
}

/**
 * 本番の エラー（障害）の 判定（決まりで 見る。計算だけ。docs/design/09_チケットと朝礼.md §8）。
 * 再現の 手順の 進み方と、学生が 書いた イシュー（題・4つの 欄・重要度と 理由）を 見る。
 */
import incidentsJson from "@content/incidents.json";
import type { Incident, IncidentDevice, IncidentIssue } from "@/content/schema";
import { judgeTicketComment } from "@/lib/tickets";

export const INCIDENTS = (incidentsJson as unknown as { incidents: Incident[] }).incidents;

export type IncidentMode = "repro" | "issue" | "verify";

/** 台本の mode（「aoba-reserve:issue」の 形）を 分ける。分からない ときは 1つ目の エラーの 再現。 */
export function parseIncidentMode(mode: string): { incident: Incident; mode: IncidentMode } {
  const [id, m] = mode.split(":");
  const incident = INCIDENTS.find((x) => x.id === id) ?? INCIDENTS[0]!;
  const kind: IncidentMode = m === "issue" || m === "verify" ? m : "repro";
  return { incident, mode: kind };
}

/** 押した 結果（どの 幅で、押せたか）。 */
export interface Press {
  device: IncidentDevice;
  ok: boolean;
}

/** 手順ごとに、その 幅で 押したか（押した 結果。まだなら null）。 */
export function stepResults(
  steps: readonly { device: IncidentDevice }[],
  presses: readonly Press[],
): (boolean | null)[] {
  return steps.map((s) => {
    const last = [...presses].reverse().find((p) => p.device === s.device);
    return last ? last.ok : null;
  });
}

/** 手順を 全部 ためしたか。 */
export function allTried(results: readonly (boolean | null)[]): boolean {
  return results.every((r) => r !== null);
}

// ── イシュー ──

export const ISSUE_FIELDS = ["title", "where", "action", "actual", "expected"] as const;
export type IssueFieldId = (typeof ISSUE_FIELDS)[number];
export type Priority = "high" | "middle" | "low";
export const PRIORITIES: readonly Priority[] = ["high", "middle", "low"];

export type IssueTexts = Record<IssueFieldId, string> & { why: string };
export const EMPTY_ISSUE: IssueTexts = {
  title: "",
  where: "",
  action: "",
  actual: "",
  expected: "",
  why: "",
};

/** はじめの 欄。given の ある 欄は、その 文を 入れて おく（学生は 書かない）。 */
export function initialIssue(spec: IncidentIssue): IssueTexts {
  const texts = { ...EMPTY_ISSUE };
  for (const id of ISSUE_FIELDS) texts[id] = spec[id].given ?? "";
  return texts;
}

export interface IssueJudge {
  items: Record<IssueFieldId, boolean>;
  /** 重要度が 正しいか（選んで いない ときも false）。 */
  priority: boolean;
  why: boolean;
  passed: boolean;
  /** 直す こと 1つ（上の 欄から 順に。全部 よければ null）。 */
  fix: IssueFieldId | "priority" | "why" | null;
}

/** 学生が 書いた イシューを 見る。欄は 組ごとに どれか 1つの ことばが 入って いれば よい。 */
export function judgeIssue(
  spec: IncidentIssue,
  texts: IssueTexts,
  priority: Priority | null,
): IssueJudge {
  const check = (text: string, field: Incident["issue"][IssueFieldId]) => {
    const norm = (value: string) => value.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    const normalized = norm(text);
    return (
      judgeTicketComment(
        normalized,
        field.keywords.map((group) => group.map(norm)),
      ) && !(field.reject ?? []).some((phrase) => normalized.includes(norm(phrase)))
    );
  };
  const items = {} as Record<IssueFieldId, boolean>;
  for (const id of ISSUE_FIELDS) items[id] = check(texts[id], spec[id]);
  // 正しい 重要度が 2つ ある 時も ある（テストの ステージ）
  const answers = ([] as Priority[]).concat(spec.priority.answer);
  const pr = priority !== null && answers.includes(priority);
  const why = check(texts.why, spec.priority.why);
  const miss = ISSUE_FIELDS.find((id) => !items[id]);
  const fix = miss ?? (!pr ? "priority" : !why ? "why" : null);
  return { items, priority: pr, why, passed: fix === null, fix };
}

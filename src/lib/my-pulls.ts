import myPullsJson from "@content/my-pulls.json";
import { create } from "zustand";
import type { MyPull } from "@/content/schema";

/**
 * 自分の プルリクエストに 来た レビュー（docs/design/09_チケットと朝礼.md §10）。
 * 画面に よらない 計算（返事の 判定・台本の mode の 読み方）と、書いた 返事の 置き場所。
 */
export const MY_PULLS = myPullsJson.pulls as MyPull[];

/** 台本の mode「id:step」の step。並びの 順に 進む。 */
export const MY_PULL_STEPS = ["read", "fix", "reply", "merge"] as const;
export type MyPullStep = (typeof MY_PULL_STEPS)[number];

/** mode「contact-fix:reply」→ pull と step。知らない ときは 1つ目の pull の read。 */
export function parseMyPullMode(mode: string): { pull: MyPull; step: MyPullStep } {
  const [id, raw] = mode.split(":");
  const pull = MY_PULLS.find((p) => p.id === id) ?? MY_PULLS[0]!;
  const step = (MY_PULL_STEPS as readonly string[]).includes(raw ?? "")
    ? (raw as MyPullStep)
    : "read";
  return { pull, step };
}

/** step が at より 後か 同じか（前の step で した ことは、終わった 形で 見せる）。 */
export function stepAtLeast(step: MyPullStep, at: MyPullStep): boolean {
  return MY_PULL_STEPS.indexOf(step) >= MY_PULL_STEPS.indexOf(at);
}

/** どの 行の 話か（読む 確認）。押した 行が、コメントの 行なら 正解。 */
export function judgeCommentLine(comment: MyPull["comments"][number], no: number): boolean {
  return comment.line === no;
}

// ── 返事の 判定（決まりで 見る。選択式に しない） ──

export type ReplyCheck = MyPull["comments"][number]["checks"][number];

export interface ReplyItem {
  /** "polite" か、checks の id。 */
  id: string;
  ok: boolean;
}
export interface ReplyResult {
  items: ReplyItem[];
  passed: boolean;
  /** いちばん 上の ✕の 項目（直す ことは 1つだけ 出す）。合格の ときは 無し。 */
  first?: string;
}

/** 返事に 要る 字の 数（句読点と 空白は 数えない）。 */
export const REPLY_MIN = 6;
export const REPLY_MAX = 80;

const strip = (s: string) => s.replace(/\s+/g, "");
const POLITE_END = /(です|ます|ました|でした|ません|ください|いたします|お願いします)$/;

/** 文が ていねいか: 文ごとに 終わりが です・ます などで 終わる（「OK」だけ・「直しません。」で 言い返す 文も ここで 見る）。 */
export function isPoliteReply(text: string): boolean {
  const sentences = strip(text)
    .split(/[。！？!?]+/)
    .filter((x) => x.length > 0);
  return sentences.length > 0 && sentences.every((x) => POLITE_END.test(x));
}

/**
 * 返事の 判定。短すぎる 文は 全部 ✕。ていねいか（文の 終わり）と、checks の 項目（keywords の どれか）を 見る。
 * 「直しません」の ような 言い返しは、ていねいでも 合格に しない（ていねいの ✕に する）。
 */
export function judgeReply(text: string, checks: readonly ReplyCheck[]): ReplyResult {
  const s = strip(text);
  const long = [...s.replace(/[。、！？!?,.]/g, "")].length >= REPLY_MIN;
  const refuse = /直しません|なおしません|いやです|必要ない|ひつようない|前も|まえも/.test(s);
  const items: ReplyItem[] = [
    ...checks.map((c) => ({
      id: c.id,
      ok: long && c.keywords.some((k) => s.toLowerCase().includes(k.toLowerCase())),
    })),
    { id: "polite", ok: long && !refuse && isPoliteReply(text) },
  ];
  const first = items.find((i) => !i.ok)?.id;
  return { items, passed: !first, first };
}

// ── 書いた 返事（あとの step で 見せる。端末には 残さない） ──

interface RepliesState {
  /** コメントの id → 学生が 書いて 合格した 返事。 */
  replies: Record<string, string>;
}
export const useMyPullReplies = create<RepliesState>(() => ({ replies: {} }));
export function saveMyPullReply(commentId: string, text: string): void {
  useMyPullReplies.setState((s) => ({ replies: { ...s.replies, [commentId]: text } }));
}

/**
 * ミーティングの 上級（03_ステージ2.md §9-1）。画面を 使わない 計算だけ。
 *
 * - カードは 2回で 開く: 1回目の 質問で 山本社長の 1回目の 答え（短い・あいまい）→ 同じ 人が 続けて 深掘り →
 *   深掘りに 要る 言葉（理由の 形: なぜ・どうして・理由 ／ 確かめる 形: 具体的・いくら など）が あれば 2回目の 答えで 開く。
 * - 深掘りは 回数を 使わない。2回 続けて 要る 言葉が 無ければ 次の 人へ（カードは 半分の まま）。
 * - 半分の カードを 選んで 深掘りだけを 言っても よい（回数を 1回 使う）。
 * - 「もう 聞いた」「関係の ない」「相談中」「短すぎる」と ボーナスは 初級と 同じ 見かた（judgeQuestion）。
 * - 山本社長の 答えの 文は ここで 決める（AI に 作らせない）。
 */
import type { MeetingAdv, MeetingAdvCard, MeetingFile } from "@/content/schema";
import { cardById } from "./content";
import { hit, judgeQuestion, meetingStatement, norm, replyText, feedbackText } from "./match";
import { applyTurn, currentMember } from "./state";
import type { AdvFollow, Judgement, TeamMeetingState, TurnLog } from "./types";

/** 深掘りは 何回 まで 言えるか（2回 続けて 入らなければ 次の 人へ）。 */
export const FOLLOW_TRIES = 2;

export function advOf(m: MeetingFile): MeetingAdv | undefined {
  return m.adv;
}

export function advCard(m: MeetingFile, cardId: string | undefined): MeetingAdvCard | undefined {
  return cardId ? m.adv?.cards[cardId] : undefined;
}

/** 深掘りに 要る 言葉（どれか 1つ）か「もう 少し くわしく」が 入って いるか。 */
export function hasFollowWord(m: MeetingFile, cardId: string, heard: string): boolean {
  const a = m.adv;
  const c = a?.cards[cardId];
  if (!a || !c || meetingStatement(heard)) return false;
  // 深掘りも別の話題への質問で開かない（例：予算の後に給料を聞く）。
  const other = judgeQuestion(m, heard, { opened: [] });
  if (other.cardId && other.cardId !== cardId && other.result !== "bonus") return false;
  const h = norm(heard);
  return [...c.need, ...a.always].some((k) => hit(h, k));
}

/** 何か 1つでも キーワードに 当たるか（当たれば「何に ついてですか」、当たらなければ「関係が ありません」）。 */
function anyKeyword(m: MeetingFile, heard: string): boolean {
  const h = norm(heard);
  const lists = [
    ...m.cards.map((c) => c.keywords),
    ...m.bonus.map((c) => c.keywords),
    ...m.known.map((k) => k.keywords),
    ...m.undecided.map((u) => u.keywords),
  ];
  return lists.some((ks) => ks.some((k) => hit(h, k)));
}

export interface AdvContext {
  selected?: string | null;
  opened: string[];
  half: string[];
  follow: AdvFollow | null;
}

/**
 * 上級の 1回分を 見る。初級と ちがって、お客さまの 返事で 決める こと（judgeReply）は しない
 * （山本社長の 答えは 端末が 決めるので、AI の 返事は 使わない）。決まらない ときは、
 * キーワードに 少しでも 当たれば `unclear`、まったく 当たらなければ `offTopic`。
 */
export function judgeAdv(m: MeetingFile, heard: string, ctx: AdvContext): Judgement {
  // 深掘りを 待って いる（同じ 人が 続けて 言う）
  if (ctx.follow) {
    const id = ctx.follow.cardId;
    if (hasFollowWord(m, id, heard))
      return { result: "new", cardId: id, deep: true, step: "opened" };
    const step = ctx.follow.tries + 1 >= FOLLOW_TRIES ? "handoff" : "followMiss";
    return { result: "unclear", cardId: id, deep: false, step };
  }
  // 半分の カードを 選んで、深掘りだけを 言った（回数を 1回 使う）
  if (ctx.selected && ctx.half.includes(ctx.selected) && hasFollowWord(m, ctx.selected, heard)) {
    return { result: "new", cardId: ctx.selected, deep: true, step: "opened" };
  }
  let j = judgeQuestion(m, heard, { selected: ctx.selected, opened: ctx.opened });
  if (j.result === "pending") j = { ...j, result: anyKeyword(m, heard) ? "unclear" : "offTopic" };
  if (j.result === "new" && advCard(m, j.cardId)) {
    const id = j.cardId!;
    if (ctx.half.includes(id) && hasFollowWord(m, id, heard)) return { ...j, step: "opened" };
    return { ...j, step: "first" };
  }
  return j;
}

const nextTurn = (s: TeamMeetingState) => (s.turn + 1) % Math.max(1, s.members.length);

function isDone(s: TeamMeetingState, m: MeetingFile): boolean {
  if (m.cards.every((c) => s.opened[c.id])) return true;
  // 最後の 回数で 1回目の 答えを 聞いた ときは、深掘りを 待つ（深掘りは 回数を 使わない）
  return s.slotsUsed >= m.slots && !s.follow;
}

/** 上級の 1回分を 足す。深掘りの 段（step）が ない 答えは 初級と 同じ（applyTurn）。 */
export function applyAdvTurn(
  s: TeamMeetingState,
  m: MeetingFile,
  t: { q: string; a: string; j: Judgement },
): TeamMeetingState {
  if (s.done) return s;
  const half = s.half ?? [];
  const step = t.j.step;
  if (!step) {
    const next = applyTurn({ ...s, follow: null }, m, t);
    return { ...next, half, follow: null, done: isDone({ ...next, follow: null }, m) };
  }
  const id = t.j.cardId!;
  const by = currentMember(s).id;
  const entry: TurnLog = {
    by,
    q: t.q,
    a: t.a,
    result: t.j.result === "pending" ? "unclear" : t.j.result,
    cardId: id,
    adv: step,
  };
  if (t.j.deep) entry.deep = true;
  const log = [...s.log, entry];
  let next: TeamMeetingState;
  switch (step) {
    case "first":
      next = {
        ...s,
        log,
        half: half.includes(id) ? half : [...half, id],
        follow: { cardId: id, tries: 0 },
        slotsUsed: s.slotsUsed + 1,
        unclearStreak: 0,
      };
      break;
    case "opened": {
      const fromFollow = s.follow?.cardId === id;
      next = {
        ...s,
        log,
        opened: { ...s.opened, [id]: { by, q: t.q } },
        half: half.filter((x) => x !== id),
        follow: null,
        slotsUsed: fromFollow ? s.slotsUsed : s.slotsUsed + 1,
        unclearStreak: 0,
        turn: nextTurn(s),
      };
      break;
    }
    case "followMiss":
      next = { ...s, log, follow: { cardId: id, tries: (s.follow?.tries ?? 0) + 1 } };
      break;
    case "handoff":
      next = { ...s, log, follow: null, unclearStreak: 0, turn: nextTurn(s) };
      break;
  }
  return { ...next, done: isDone(next, m) };
}

/** 上級の 山本社長の 答え（端末が 決めた 文。声も この 文を 読む）。 */
export function advReplyText(m: MeetingFile, j: Judgement): string {
  const a = m.adv;
  const c = advCard(m, j.cardId);
  if (a && c) {
    if (j.step === "first") return c.first;
    if (j.step === "opened") return cardById(m, j.cardId!)?.secret ?? "";
    if (j.step === "followMiss" || j.step === "handoff") return a.again;
    // もう 開いた カード: 理由の 形は 1回目の 答え（事実）を くり返す
    if (j.result === "known" && c.kind === "reason") {
      return m.replies.known.split("%answer%")[0] + c.first;
    }
  }
  return replyText(m, j);
}

/** 上級の 1回ごとの ひとこと（学生へ。次に する ことを 1文で）。handoff は 2つ。 */
export function advFeedback(m: MeetingFile, j: Judgement): string[] {
  const a = m.adv;
  const c = advCard(m, j.cardId);
  if (a && c && j.step) {
    switch (j.step) {
      case "first":
        return [a.next[c.kind]];
      case "opened":
        return [a.opened[c.kind]];
      case "followMiss":
        return [a.miss[c.kind]];
      case "handoff":
        return [a.miss[c.kind], a.handoff];
    }
  }
  const fb = feedbackText(m, j);
  return fb ? [fb] : [];
}

/** 半分の カード（結果の 画面と 議事録の メモ）。 */
export function halfCards(s: TeamMeetingState, m: MeetingFile) {
  return m.cards.filter((c) => (s.half ?? []).includes(c.id) && !s.opened[c.id]);
}

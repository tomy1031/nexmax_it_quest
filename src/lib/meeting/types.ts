/** お客さまとの ミーティング（質問の 時間）の 形。設計 docs/design/03_ステージ2.md §2・§4。 */

export type TurnResult = "new" | "bonus" | "known" | "undecided" | "offTopic" | "unclear";

export interface MeetingMember {
  id: string;
  name: string;
}

export interface TurnLog {
  by: string;
  q: string;
  a: string;
  result: TurnResult;
  cardId?: string;
  deep?: boolean;
  /** あいまいな 答え（カードの aimai）を 聞いた 回。 */
  aimai?: boolean;
  /** 上級の 深掘りの 段（first = 1回目の 答え ／ opened = 深掘りで 開いた ／ followMiss・handoff = 深掘りに 要る 言葉が 無い）。 */
  adv?: AdvStep;
}

/** 上級の 深掘りの 段（03_ステージ2.md §9-1）。 */
export type AdvStep = "first" | "opened" | "followMiss" | "handoff";

/** 上級: 1回目の 答えの あと、同じ 人が 続けて 深掘りする カード。 */
export interface AdvFollow {
  cardId: string;
  /** 深掘りに 要る 言葉が 入らなかった 回数。 */
  tries: number;
}

export interface TeamMeetingState {
  meetingId: string;
  /** 順番（1人目は 自分）。 */
  members: MeetingMember[];
  /** 次に 話す 人（members の 番号）。 */
  turn: number;
  /** 使った 質問の 回数。 */
  slotsUsed: number;
  /** 同じ 人が つづけて `unclear` に なった 回数。 */
  unclearStreak: number;
  /** 開いた カード（必ず 聞く こと・ボーナス）。 */
  opened: Record<string, { by: string; q: string }>;
  /** 「まだ 相談中」と 言われた こと（undecided の id）。 */
  undecided: string[];
  log: TurnLog[];
  done: boolean;
  /** 上級: 1回目の 答えだけ 聞いた「半分」の カード。 */
  half?: string[];
  /** 上級: いま 深掘りを 待って いる カード（同じ 人が 続けて 言う）。 */
  follow?: AdvFollow | null;
}

export interface Judgement {
  /** `pending` は 端末だけでは 決まらない（お客さまの 返事で judgeReply が 決める）。 */
  result: TurnResult | "pending";
  cardId?: string;
  knownId?: string;
  undecidedId?: string;
  deep: boolean;
  /** あいまいな 答え（カードの aimai の first）が 返った。同じ 人が 続けて 確かめる。 */
  aimai?: boolean;
  /** 上級の 深掘りの 段（上級の ときだけ）。 */
  step?: AdvStep;
}

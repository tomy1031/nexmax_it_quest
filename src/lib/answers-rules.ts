/**
 * 学生の 答えの 記録の 決まり（画面も DB も 使わない 計算だけ。docs/design/05_先生の画面.md §7）。
 * 送る 仕組みは src/lib/answers.ts、先生の 画面の まとめ方は src/lib/class-answers.ts。
 */

/** 答えの 種類。choice = 選ぶ ／ write = 書く ／ speak = 話す ／ listen = 聞きとる ／ word = 言葉 ／ task = する こと。 */
export type AnswerKind = "choice" | "write" | "speak" | "listen" | "word" | "task";

/** 判定。ok = 正解 ／ part = おしい（△）／ ng = 不正解。 */
export type AnswerResult = "ok" | "part" | "ng";

export const ANSWER_KINDS: readonly AnswerKind[] = [
  "choice",
  "write",
  "speak",
  "listen",
  "word",
  "task",
];

/** 画面の 部品が 知らせる 答え（logAnswer に 渡す）。 */
export interface AnswerInput {
  kind: AnswerKind;
  /**
   * 問題の id。同じ 問題なら、だれが いつ 答えても 同じ 名前に する（先生の 画面で まとめる 鍵）。
   * 形は「部品:教材の id:欄」（例 "mail:yamamoto-thanks:subject"・"talk:morning:0"・"word:yosan"）。
   * 半角の 英数字・":"・"-"・"_"・"." だけ。日本語を 入れない（文は label に 入れる）。
   */
  itemId: string;
  /** 学生が 見た 問題の 文（先生の 画面に そのまま 出す。日本語）。 */
  label: string;
  /** 学生の 答え（選んだ 文・書いた 文・聞きとった 文字）。声（音）は 入れない。 */
  answer: string;
  result: AnswerResult;
  /** Gemini（使う 人の キー）が 判定した ときは "ai"。決まりで 判定した ときは 書かない。 */
  judge?: "rule" | "ai";
  /** ことば チェック等で 英語ヒントを 見てから 答えたか。 */
  usedEnHint?: boolean;
  /**
   * ステージの 外で 答えた とき（ステージ選択の「今日の ことば 5問」など）の 置き場。
   * 書かなければ、いま 遊んで いる ステージと 場面に 入る。
   */
  where?: { stageId: string; sectionId: string };
}

/**
 * 正解の ない 入力（スキルの 札・好みの 選択・バグ報告書の 下書き など）の しるし。問題の id の 頭に 付ける。
 * 先生の 画面は、これを 見て「判定なし」と 出し、正解の 割合に 数えない（DB の 列は ふやさない）。
 */
export const FREE_PREFIX = "free:";
export const isFree = (itemId: string) => itemId.startsWith(FREE_PREFIX);

/** DB に 送る 1行（itquest_answers。profile_id は 送る ときに 足す。時刻は DB が 押す）。 */
export interface AnswerPayload {
  stage_id: string;
  section_id: string;
  kind: AnswerKind;
  item_id: string;
  label: string;
  answer: string;
  result: AnswerResult;
  try: number;
  judge: "rule" | "ai";
  /** 英語ヒントを 見てから 答えたか（未適用 DB では 送信時に 省略する）。 */
  used_en_hint?: boolean;
}

/** 先生の 画面が 読む 1行（DB の 関数 itquest_class_answers の 返す 形）。 */
export interface ClassAnswerRow extends AnswerPayload {
  id: number;
  profile_id: string;
  display_name: string | null;
  created_at: string;
}

export const LABEL_MAX = 200;
export const ANSWER_MAX = 800;
export const ITEM_ID_MAX = 120;
export const TRY_MAX = 99;
/** ためて まとめて 送る 間（ミリ秒）と、ためる 数。 */
export const ANSWER_SEND_GAP_MS = 10_000;
export const ANSWER_BATCH = 20;
/** 1つの ページで ためて おける 数（つながらない 間に ふくらまない ように）。 */
export const ANSWER_QUEUE_MAX = 400;

const ID_OK = /^[a-z0-9-]{1,40}$/;
const SECTION_OK = /^[a-z0-9-]{1,60}$/;

/** 文を 1行に ならして、長さを 切る（文字の 途中で 切らない）。 */
export function clip(text: string, max: number): string {
  const one = text.replace(/\s+/g, " ").trim();
  const chars = Array.from(one);
  return chars.length <= max ? one : chars.slice(0, max - 1).join("") + "…";
}

/** 問題の id に 使えない 字を "-" に する（日本語は 入れない 決まり。入って いたら 文の しるしに 直す）。 */
export function cleanItemId(id: string): string {
  const ascii = /^[A-Za-z0-9:._-]+$/.test(id)
    ? id
    : `${id.replace(/[^A-Za-z0-9:._-]+/g, "")}:${hashText(id)}`;
  return ascii.slice(0, ITEM_ID_MAX) || "item";
}

/** 文から 短い しるしを 作る（台本の 選択の ように id が 無い 問題の 名前に 使う）。同じ 文なら 同じ しるし。 */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (const ch of text) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** 何回目の 答えかを 数える（場面 × 問題）。 */
export function nextTry(counts: Map<string, number>, key: string): number {
  const n = Math.min(TRY_MAX, (counts.get(key) ?? 0) + 1);
  counts.set(key, n);
  return n;
}

/**
 * 送る 形に 直す。置き場（ステージ・場面）が 決まりに 合わない ときは null（送らない）。
 * 文は 切って そろえる。
 */
export function toAnswerPayload(
  a: AnswerInput,
  where: { stageId: string; sectionId: string },
  tryNo: number,
): AnswerPayload | null {
  if (!ID_OK.test(where.stageId) || !SECTION_OK.test(where.sectionId)) return null;
  if (!ANSWER_KINDS.includes(a.kind)) return null;
  return {
    stage_id: where.stageId,
    section_id: where.sectionId,
    kind: a.kind,
    item_id: cleanItemId(a.itemId),
    label: clip(a.label, LABEL_MAX),
    answer: clip(a.answer, ANSWER_MAX),
    result: a.result,
    try: Math.max(1, Math.min(TRY_MAX, Math.round(tryNo))),
    judge: a.judge === "ai" ? "ai" : "rule",
    ...(a.usedEnHint !== undefined ? { used_en_hint: Boolean(a.usedEnHint) } : {}),
  };
}

import myPullsJson from "@content/my-pulls.json";
import { create } from "zustand";
import type { MyPull } from "@/content/schema";
import { kangaeById, type KataId } from "@/lib/yoyaku";
import { kataSaved } from "@/lib/yoyaku-store";

/**
 * 自分の プルリクエストに 来た レビュー（docs/design/09_チケットと朝礼.md §10）。
 * 画面に よらない 計算（返事の 判定・台本の mode の 読み方）と、書いた 返事の 置き場所。
 */
export const MY_PULLS = myPullsJson.pulls as MyPull[];

/** 台本の mode「id:step」の step。並びの 順に 進む。 */
export const MY_PULL_STEPS = ["read", "fix", "reply", "merge"] as const;
export type MyPullStep = (typeof MY_PULL_STEPS)[number];

/**
 * 学生が 打ち合わせで 決めた 形に 合わせた pull。コードの 行と 画面と 判定は、全部 これを 読む。
 * textFrom の コメントは 文・形・見本を かえ、pullLine の 行は $の 所に want の 値を 入れて 作る。
 */
export function decidedPull(pull: MyPull, kata: KataId = kataSaved()): MyPull {
  const asked = pull.comments.find((c) => c.textFrom === "uchiawase.iken");
  const { review, pullLine } = kangaeById(kata);
  if (!asked || !review || !pullLine) return pull;
  const code = pullLine.code.replace(
    /\$(\w+)/g,
    (all, name: string) => (pullLine.want as Record<string, string | undefined>)[name] ?? all,
  );
  const put = (lines: MyPull["before"], no: number) =>
    lines.map((l) => (l.no === no ? { ...l, code } : l));
  return {
    ...pull,
    before: put(pull.before, pullLine.no),
    after: put(pull.after, asked.afterLine),
    comments: pull.comments.map((c) => (c === asked ? { ...c, ...review } : c)),
  };
}

/** mode「contact-fix:reply」→ pull と step。知らない ときは 1つ目の pull の read。 */
export function parseMyPullMode(mode: string): { pull: MyPull; step: MyPullStep } {
  const [id, raw] = mode.split(":");
  const pull = MY_PULLS.find((p) => p.id === id) ?? MY_PULLS[0]!;
  const step = (MY_PULL_STEPS as readonly string[]).includes(raw ?? "")
    ? (raw as MyPullStep)
    : "read";
  return { pull: decidedPull(pull), step };
}

/** step が at より 後か 同じか（前の step で した ことは、終わった 形で 見せる）。 */
export function stepAtLeast(step: MyPullStep, at: MyPullStep): boolean {
  return MY_PULL_STEPS.indexOf(step) >= MY_PULL_STEPS.indexOf(at);
}

/** どの 行の 話か（読む 確認）。押した 行が、コメントの 行（同じ 話の ほかの 行 lineAlso も）なら 正解。 */
export function judgeCommentLine(comment: MyPull["comments"][number], no: number): boolean {
  return comment.line === no || (comment.lineAlso?.includes(no) ?? false);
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
const POLITE_END =
  /(です|ます|ました|でした|ません|ください|いたします|お願いします|ますか|ませんか|でしょうか)$/;

/** 文が ていねいか: 文ごとに 終わりが です・ます などで 終わる（「OK」だけ・「直しません。」で 言い返す 文も ここで 見る）。 */
export function isPoliteReply(text: string, alsoEnd?: RegExp): boolean {
  const sentences = strip(text)
    .split(/[。！？!?]+/)
    .filter((x) => x.length > 0);
  return (
    sentences.length > 0 &&
    sentences.every((x) => POLITE_END.test(x) || (alsoEnd?.test(x) ?? false))
  );
}

/** この課題では、変更済みの報告、相手への確認依頼、空白を消す理由を別々に見る。 */
function replyMatches(s: string, check: ReplyCheck): boolean {
  const mentions = check.keywords.some((k) => s.includes(k.toLowerCase()));
  if (check.id === "fixed") {
    // 「修正します」「まだ修正していません」は完了報告ではない。
    const change =
      /(?:修正|変更|しゅうせい|へんこう|定数化)(?:を)?(?:し|いたし|でき)(?:ました|た)(?!い|ら|か)/;
    // 「定数を 作りました」「定数を 使いました」「足しました」も 直した 報告（定数を 作る・使うのが 直し方）。
    const edited =
      /(?:直し|なおし|変え|かえ|作り|つくり|使い|つかい|足し|たし|付け|つけ|追加し|ついかし|(?:定数|ていすう|max_message)にし)(?:ました|た)(?!い|ら|か)|(?:作っ|つくっ|使っ|つかっ)た(?!い|ら|か)/;
    const done = /(?:修正|変更|しゅうせい|へんこう)(?:済み|ずみ|が?完了)(?:です|しました|[。！]|$)/;
    return change.test(s) || edited.test(s) || done.test(s);
  }
  if (check.id === "ask") {
    // 自分が「確認しました」と言っただけでは、相手への依頼にならない。
    // 「チェックを お願いします」「レビューを お願いします」も 見て ほしい 依頼（IT で よく 使う 言い方）。
    return (
      mentions &&
      /(?:確認|かくにん|見て|みて|チェック|ちぇっく|レビュー|れびゅー|見直し|みなおし)(?:を|のほど|して|しても)?[、,]?(?:よろしく|お願い|おねがい|ください|下さい|ほしい|いただけ|もらえ)/.test(
        s,
      )
    );
  }
  if (check.id === "topic" && check.keywords.includes("trim")) {
    // 好みではなく、空白だけの名前の扱い・誤送信・入力チェック等の結果が必要。
    if (/(?:送信|そうしん)(?:できるように|したい)|(?:送|おく)(?:れるように|りたい)/.test(s))
      return false;
    // 「空白だけの 名前は だめ」「空白も 文字」「スペースは いらない」のような 短い 答えも 理由として 通す。
    return (
      mentions &&
      /送信|そうしん|送ら|おくら|送れ|おくれ|送って|おくって|空(?:と同じ|にする|欄|文字|扱い|だと)|からとおなじ|未入力|みにゅうりょく|入力なし|何も入|なにもはい|防ぐ|ふせぐ|エラー|えらー|無効|むこう|チェック|ちぇっく|判定|はんてい|だめ|ダメ|駄目|いけません|いけない|いらない|いりません|不要|ふよう|文字|もじ|1字|一字|まちがい|間違い|おかしい|問題|もんだい|見え(?:ない|ません)|みえ(?:ない|ません)|困る|こまる|困り|こまり|だけ(?:を)?入力/.test(
        s,
      )
    );
  }
  return mentions;
}

export function judgeReply(text: string, checks: readonly ReplyCheck[]): ReplyResult {
  const s = strip(text);
  const long = [...s.replace(/[。、！？!?,.]/g, "")].length >= REPLY_MIN;
  // 理由を 聞く コメント（reason）は、理由の 形なら よい。「〜ため。」も 通し、「必要ないからです」を 言い返しに しない
  const why = checks.some((c) => c.id === "reason");
  const refuse =
    !why && /直しません|なおしません|いやです|必要ない|ひつようない|前も|まえも/.test(s);
  const items: ReplyItem[] = [
    ...checks.map((c) => ({
      id: c.id,
      ok: long && replyMatches(s.toLowerCase(), c),
    })),
    { id: "polite", ok: long && !refuse && isPoliteReply(text, why ? /ため$/ : undefined) },
  ];
  const first = items.find((i) => !i.ok)?.id;
  return { items, passed: !first, first };
}

// ── 書いた 返事（あとの step で 見せる。端末には 残さない） ──

interface RepliesState {
  /** コメントの id → 学生が 書いて 合格した 返事。 */
  replies: Record<string, string>;
  /** pull の id → 学生が 自分で 打って 直した コード（あとの step の「変わった 所」に 出す）。 */
  codes: Record<string, string>;
}
export const useMyPullReplies = create<RepliesState>(() => ({ replies: {}, codes: {} }));
export function saveMyPullReply(commentId: string, text: string): void {
  useMyPullReplies.setState((s) => ({ replies: { ...s.replies, [commentId]: text } }));
}
export function saveMyPullCode(pullId: string, source: string): void {
  useMyPullReplies.setState((s) => ({ codes: { ...s.codes, [pullId]: source } }));
}

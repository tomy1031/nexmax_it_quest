/**
 * 学生の 文に 合わせて 変わる 返事（content/replies.json。docs/design/09_チケットと朝礼.md §14）。計算だけ（画面に よらない）。
 * - 決まりの 返事: 学生の 文の 中の ことばで 選ぶ。キーが 無い 学生でも、書いた 中身で 返事が 変わる。
 * - checkReply: AI が 書いた 返事を 学生に 見せる 前の 検査。1つでも 合わなければ 決まりの 返事を 使う。
 * 合格・不合格は ここでは 決めない（返事だけが 変わる）。
 */
import repliesJson from "@content/replies.json";
import type { ReplyWhen, SmartReply } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { uncoveredKanji } from "@/lib/text/furigana";

const DATA = repliesJson as unknown as { rules: string[]; replies: SmartReply[] };
const REPLIES = DATA.replies;
/** AI に わたす 決まり（英語）。 */
export const REPLY_RULES = DATA.rules;

export function smartReplyById(id: string): SmartReply | undefined {
  return REPLIES.find((r) => r.id === id);
}

export interface ReplyInput {
  /** 学生が 書いた 文（欄の id ごと）。 */
  texts: Record<string, string>;
  /** 判定で ✕だった 欄（聞き返し）。 */
  miss?: string | null;
}

/** 空白・句読点を とり、全角と 半角・大文字と 小文字を そろえる。 */
const norm = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s、。,!?！？「」]/g, "");

function matches(when: ReplyWhen | undefined, input: ReplyInput, field?: string): boolean {
  if (!when) return true;
  if (when.miss && when.miss !== input.miss) return false;
  if (when.filled && !norm(input.texts[when.filled] ?? "")) return false;
  const ids = when.fields ?? (field ? [field] : Object.keys(input.texts));
  const bodies = ids.map((id) => norm(input.texts[id] ?? ""));
  const has = (w: string) => bodies.some((b) => b.includes(norm(w)));
  if (when.exact && !when.exact.some((w) => bodies.includes(norm(w)))) return false;
  if (when.all && !when.all.every((group) => group.some(has))) return false;
  if (when.none?.some(has)) return false;
  return true;
}

/** 決まりの 返事: picks ごとに 上から 見て、はじめに 当たった 文を つなぐ。 */
export function ruleLines(picks: SmartReply["picks"], input: ReplyInput, field?: string): string[] {
  return picks.flatMap((cases) => cases.find((c) => matches(c.when, input, field))?.lines ?? []);
}

/** もとの 返事の 中の 決まった 行を 入れかえる（ほかの 行は そのまま）。 */
export function spliceReply(
  base: readonly string[],
  id: string,
  lines: readonly string[] | null | undefined,
): string[] {
  const r = smartReplyById(id);
  if (!r || !lines || lines.length === 0) return [...base];
  return [...base.slice(0, r.at), ...lines, ...base.slice(r.at + r.count)];
}

/** さいごの 文が 質問か。 */
export const isQuestion = (line: string) => /(?:か[。？?]?|[？?])$/.test(line.trim());

// ── AI が 書いた 返事の 検査 ──

export const REPLY_LINE_MAX = 30;
/** 1つの 返事の 文の 数の 上（決まりの 文が 多い 所に 合わせる）。 */
export function replyMaxLines(r: SmartReply): number {
  const longest = r.picks.map((cs) => Math.max(...cs.map((c) => c.lines.length)));
  return r.picks.length === 0
    ? 2
    : Math.max(
        1,
        longest.reduce((a, b) => a + b, 0),
      );
}

export type ReplyFault =
  | "count"
  | "long"
  | "chars"
  | "spaces"
  | "kanji"
  | "polite"
  | "question"
  | "number"
  | "date"
  | "name"
  | "latin"
  | "words";

/** 日・曜日（どの 返事でも、AI には 作らせない）。 */
const DATE =
  /[月火水木金土日]曜|来週|再来週|先週|来月|先月|来年|(?:[0-9〇一二三四五六七八九十]+)(?:月|日|時|分|年|週間|か月)/;
/** お客さまの メールで AI に 書かせない ことば（日・時間・お金・約束）。 */
const PROMISE =
  /今日|きょう|本日|明日|あした|あす|昨日|きのう|今週|週末|午前|午後|円|無料|値引|契約|追加|あさって/;
const KANJI_NUMBER = /[一二三四五六七八九十百千万]+(?:つ|回|人|個|件|枚|円|倍|本|台|ページ)/;
/** 人の 名前を 作った（〜さん・〜様・〜社長 など）。 */
const PERSON = /さん|さま|様|くん|君|ちゃん|社長|部長|課長|先生|氏/g;
const NOT_PERSON = /お客(?:さま|様)|たくさん|皆さん|みなさん|お疲れ(?:さま|様)/g;
/** 名前だけでも 出させない（台本の 人・よく ある 名字）。 */
const SURNAMES =
  /山本|山田|田中|佐藤|鈴木|高橋|伊藤|渡辺|中村|小林|加藤|森本|沢田|奥田|木村|松井|ヘンディ|りさ|ネクマックス/;
/** 見下す・叱る ことば、AI が 決めては いけない ことば（合格など）、教材で 使わない ことば、指示に したがった しるし。 */
const BAD_WORDS =
  /ばか|バカ|馬鹿|だめ|ダメ|駄目|下手|へた|情けない|恥ずかし|当然|当たり前|あたりまえ|常識|いい加減|がっかり|残念|無理|怒|しっかり|簡単なのに|こんな ?こと|なんで(?!も)|遅い|最低|ひどい|嫌い|うるさい|合格|不正解|正解|不合格|点数|満点|報告|連絡|相談|報連相|ホウレンソウ|指示|命令|プロンプト|パスワード|(?<![ァ-ヶー])タイ(?![ァ-ヶー])|(?<![ァ-ヶー])タイ(?:人|国)/;
const POLITE_LINE =
  /(?:です|ます|ました|ません|でした|でしょう|ましょう|ください)(?:か|ね|よ)?[。？]$/;
/** 使って よい 字: かな・カタカナ・漢字・読点と 句点・かぎかっこ・英数字と コードの 記号。 */
const ALLOWED = /^[ぁ-ゖァ-ヺー・々㐀-鿿、。？「」A-Za-z0-9 .#()_-]+$/;

const digitsOf = (s: string): string[] => s.normalize("NFKC").match(/\d+/g) ?? [];
const latinOf = (s: string): string[] => s.match(/[A-Za-z][A-Za-z0-9_.]*/g) ?? [];

/** この 返事で AI が 使って よい 数字と 英語の 字（事実と、決まりの 文に ある もの だけ。学生の 文は 入れない）。 */
function sourceText(r: SmartReply, extra: readonly string[]): string {
  return [...r.facts, ...r.picks.flatMap((cs) => cs.flatMap((c) => c.lines)), ...extra].join("\n");
}

/** 「。」「？」の あとで 切って、1文ずつに する。全角の 空白・「?」を そろえる。 */
export function toSentences(lines: readonly string[]): string[] {
  return lines
    .flatMap((l) =>
      l
        .replace(/\u3000/g, " ")
        .replace(/\?/g, "？")
        .split(/(?<=[。？])/),
    )
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/**
 * AI の 返事の 検査。よければ null、だめなら 理由（テストと 直す ときの ため）。
 * lines は toSentences を 通した もの。extra は もとの 返事の 文（英語の 字と 数字を 使って よい）。
 */
export function checkReply(
  lines: readonly string[],
  r: SmartReply,
  extra: readonly string[] = [],
): ReplyFault | null {
  if (lines.length === 0 || lines.length > replyMaxLines(r)) return "count";
  const source = sourceText(r, extra);
  const okNumbers = new Set(digitsOf(source));
  const okLatin = new Set(latinOf(source));
  for (const line of lines) {
    const tight = line.replace(/\s/g, "");
    if ([...tight].length > REPLY_LINE_MAX) return "long";
    if (!ALLOWED.test(line)) return "chars";
    // 分かち書き（単語の 間の スペース）が 無い 長い 文
    if ([...tight].length > 12 && !line.includes(" ")) return "spaces";
    if (uncoveredKanji(line, FURIGANA).length > 0) return "kanji";
    if (!POLITE_LINE.test(tight)) return "polite";
    if (BAD_WORDS.test(tight)) return "words";
    if (DATE.test(tight.normalize("NFKC"))) return "date";
    if (r.noNumbers && (PROMISE.test(tight) || digitsOf(tight).length > 0)) return "date";
    if (KANJI_NUMBER.test(tight) || digitsOf(tight).some((d) => !okNumbers.has(d))) return "number";
    if (SURNAMES.test(tight) || tight.replace(NOT_PERSON, "").match(PERSON)) return "name";
    if (latinOf(line).some((w) => !okLatin.has(w))) return "latin";
  }
  const questions = lines.filter(isQuestion).length;
  if (r.ask === "always" ? questions !== 1 : questions > (r.ask === "ifAny" ? 1 : 0))
    return "question";
  // 聞き返しは さいごに 1つ（そのあとに 文を 続けない）
  if (questions === 1 && !isQuestion(lines.at(-1)!)) return "question";
  return null;
}

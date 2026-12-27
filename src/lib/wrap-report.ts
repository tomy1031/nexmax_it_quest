/**
 * 章の おわりの 報告の 判定（決まりで 見る。計算だけ。docs/design/06_報告と復習.md）。
 * AI で 見る ときも、失敗したり キーが 無い ときは ここに 切りかえる（src/lib/ai/decisions.ts）。
 */
import type { WrapItem, WrapReportData } from "@/content/schema";

export type WrapItemId = WrapItem["id"];
export type WrapStatus = "ok" | "partial" | "missing";

export interface WrapJudgeResult {
  items: Record<WrapItemId, WrapStatus>;
  /** 文の 終わりが です・ます で そろって いるか。 */
  polite: boolean;
  passed: boolean;
  source: "ai" | "rule";
}

export type WrapTexts = Record<WrapItemId, string>;

export const WRAP_ITEM_IDS: readonly WrapItemId[] = ["result", "reason", "next"];
export const WRAP_ONE_MAX = 160;
export const WRAP_THREE_MAX = 120;
/** 3文の 1つの 項目に 要る 字の 数（句読点は 数えない）。 */
export const WRAP_ITEM_MIN = 5;

const strip = (s: string) => s.normalize("NFKC").replace(/\s+/g, "");

const NO_BLOCKER = /^(?:特に|とくに)?(?:なし(?:です)?|ないです|ありません)[。！!]?$/;
const NEGATED_WORK =
  /(?:していません|してない|しません|しなかった|やっていません|やってない|やりません|やらなかった|できません|できなかった|できない|終わっていません|おわっていません|終わっていない|していない|(?:完了|かんりょう|終わり|おわり)(?:では|じゃ)(?:ない|ありません)|未着手|未完了|何も|なにも)/;
const COMPLETED_WORK =
  /(?:しました|(?<!あ)した|やりました|やった|終わりました|終わった|完了|済み|おわりました|おわった|(?:終わり|おわり)です|済ませ)/;
const PLANNED_WORK = /(?:します|する|やります|やる|行います|行う|予定|よてい)/;
/** 明日の 予定の 書き方: 「始めます」「見ます」「#43です」も 予定。「〜ません」「終わりました」は 予定では ない。 */
const PLAN_VERB = /(?:ます|ましょう|です|だ|予定|よてい|する|やる)(?:[ねよ])?$/;
const NOT_PLAN =
  /(?:ません|ない(?:です)?$|なかった|終わりました|おわりました|しました|やりました|でした)/;

/** この 日報は カンバンの 状態を 伝える。番号だけや 逆の 意味の 文は 正解に しない。 */
function nippoFacts(texts: WrapTexts): Record<WrapItemId, WrapStatus> {
  const { result: today, reason: tomorrow, next: blocker } = texts;
  const clauses = (text: string) =>
    strip(text)
      .split(
        /[。！!？?]|[、,](?=#?\d+|注文|ちゅうもん|予約|よやく|API|開発|かいはつ|環境|かんきょう|エラー|えらー)/i,
      )
      .filter(Boolean);
  // 今日 した こと（朝の「チャットで 質問」）: 開発の 環境（#41）と エラー（#42）。明日する こと: 注文の API（#43。前の 台本の「予約の API」も 同じ）
  const doneNo = /(?<!\d)#?(?:41|42)(?!\d)/;
  const doneTask =
    /(?:(?<!\d)#?(?:41|42)(?!\d)|開発|かいはつ|環境|かんきょう|準備|じゅんび|エラー|えらー|error|node|質問|しつもん)/i;
  const nextTask =
    /(?:(?<!\d)#?43(?!\d)|API|(?:注文|ちゅうもん|予約|よやく)(?!.*(?:開発|かいはつ|環境|かんきょう|準備|じゅんび|エラー|えらー)))/i;
  const todayLines = clauses(today);
  // Done が一つ合っても、To Do の作業まで完了と書けば、引き継ぐ人が困る。
  const falseDone = todayLines.some(
    (s) => nextTask.test(s) && COMPLETED_WORK.test(s) && !NEGATED_WORK.test(s),
  );
  const finished =
    !falseDone &&
    todayLines.some(
      (s) =>
        doneTask.test(s) && !nextTask.test(s) && COMPLETED_WORK.test(s) && !NEGATED_WORK.test(s),
    );
  const planned = clauses(tomorrow).some(
    (s) =>
      nextTask.test(s) &&
      !doneNo.test(s) &&
      !NEGATED_WORK.test(s) &&
      ((PLANNED_WORK.test(s) && !NOT_PLAN.test(s)) || (PLAN_VERB.test(s) && !NOT_PLAN.test(s))),
  );
  const hasBlocker =
    NO_BLOCKER.test(strip(blocker)) ||
    /(?:困って|こまって|分から|わから|質問|教えて|ありません|ない|できません|大丈夫|だいじょうぶ|難し|むずかし|心配|不安|問題|もんだい|日本語|にほんご|漢字|かんじ)/.test(
      strip(blocker),
    ) ||
    // ほかの 日本語の 文でも、困って いる ことの 欄は 広く 通す（です・ます は ていねいさで 見る）
    ([...strip(blocker).replace(/[。！？!?、,]/g, "")].length >= 4 &&
      /[ぁ-んァ-ン一-龯]/.test(blocker));
  return {
    result: finished ? "ok" : "missing",
    reason: planned ? "ok" : "missing",
    next: hasBlocker ? "ok" : "missing",
  };
}

/** 1文の 報告: 組ごとに どれか 1つの ことばが 入って いる 組が need 以上なら 合格。4字より 短いと 不合格。 */
export function judgeWrapOne(text: string, keywords: string[][], need: number): boolean {
  const s = strip(text);
  if ([...s].length < 4) return false;
  const hit = keywords.filter((group) => group.some((w) => s.includes(w))).length;
  return hit >= need;
}

/** 文の 終わりが「ます。」（「ました」ではない）か。 */
function endsWithMasu(text: string): boolean {
  return /ます[。！]?$/.test(strip(text));
}

/** 聞かれた ことと 反対の 文か（ban の ことばで 終わる 文だけの とき。「SESは 好きじゃ ありませんが、受託が 好きです。」は よい）。 */
function banned(s: string, item: WrapItem): boolean {
  const list = item.ban;
  if (!list) return false;
  const lines = s.split(/[。！!？?]/).filter(Boolean);
  return lines.length > 0 && lines.every((x) => list.some((w) => x.endsWith(w)));
}

/** 3文の 項目ごとの 判定。 */
export function judgeWrapItems(
  texts: WrapTexts,
  items: readonly WrapItem[],
): Record<WrapItemId, WrapStatus> {
  const out: Record<WrapItemId, WrapStatus> = {
    result: "missing",
    reason: "missing",
    next: "missing",
  };
  for (const item of items) {
    const s = strip(texts[item.id] ?? "");
    // 短すぎる 文（「あです。」など）・聞かれた ことと 反対の 文は、書けて いないと 見る
    if (banned(s, item)) {
      out[item.id] = "missing";
    } else if ([...s.replace(/[。！？!?、,]/g, "")].length < WRAP_ITEM_MIN) {
      out[item.id] = "missing";
    } else if (item.keywords.some((w) => s.includes(w))) {
      out[item.id] = "ok";
    } else if (item.strict) {
      // 決まった ことば（チケットの 番号など）が 要る 欄。ぼんやりした 文は 書けて いないと 見る
      out[item.id] = "missing";
    } else if (item.id === "next" && endsWithMasu(s)) {
      out[item.id] = "ok";
    } else {
      out[item.id] = "partial";
    }
  }
  return out;
}

const POLITE_END = /(です|ます|ました|でした|ません|ましょう|ください)[ねよ]?$/;

/** ていねいさ: 3つの 文を「。！？」で 切り、空でない 文が 全部 です・ます などで 終われば 合格。 */
export function judgeWrapPolite(texts: WrapTexts): boolean {
  const sentences = WRAP_ITEM_IDS.flatMap((id) =>
    strip(texts[id] ?? "").split(/[。！？!?]/),
  ).filter((x) => x.length > 0);
  if (sentences.length === 0) return false;
  return sentences.every((x) => POLITE_END.test(x));
}

/** 合格の 決まり: missing が 1つも 無く、ていねい。 */
export function wrapPassed(items: Record<WrapItemId, WrapStatus>, polite: boolean): boolean {
  return polite && WRAP_ITEM_IDS.every((id) => items[id] !== "missing");
}

/**
 * strict の 欄（決まった ことばが 要る 欄）は、AI が ○と 見ても、ことばが 1つも 無ければ ✕に する。
 * AI の 判定と 決まりの 判定で、合格の 線が ずれない ように する。
 */
export function applyStrict(
  items: Record<WrapItemId, WrapStatus>,
  texts: WrapTexts,
  report: Pick<WrapReportData, "three">,
): Record<WrapItemId, WrapStatus> {
  const out = { ...items };
  for (const item of report.three) {
    if (banned(strip(texts[item.id] ?? ""), item)) out[item.id] = "missing";
    if (!item.strict) continue;
    const s = strip(texts[item.id] ?? "");
    if (!item.keywords.some((w) => s.includes(w))) out[item.id] = "missing";
  }
  return out;
}

/** 3文の 報告を 決まりで 見る。 */
export function judgeWrapRule(
  texts: WrapTexts,
  report: Pick<WrapReportData, "three"> & Partial<Pick<WrapReportData, "id">>,
): WrapJudgeResult {
  const nippo = report.id === "nippo-yugata";
  const items = nippo ? nippoFacts(texts) : judgeWrapItems(texts, report.three);
  const polite = judgeWrapPolite(
    nippo && NO_BLOCKER.test(strip(texts.next)) ? { ...texts, next: "" } : texts,
  );
  return { items, polite, passed: wrapPassed(items, polite), source: "rule" };
}

import { norm, type FieldResult, type FormSpec } from "@/lib/paper-form";
import { endsPolite } from "@/lib/shitsumon";

/**
 * 「SES：カードが ない！」（ステージ card。docs/design/19_案件の構成.md §13）の 報告書。
 * 台本の panel "form" の mode "card-report"（申込書の 画面 PaperFormPanel を 使う。新しい 画面は 作らない）。
 * いつ・どこで・何が・した こと・これから する こと を 自分で 書く（選択式に しない。必ず守るルール3）。
 * 画面に よらない 計算だけ（tests/card.test.ts）。
 */

// かな書き・漢字の ゆれは、両方を 書いて おく（空白は norm で 消して から 見る）
const CARD = /入館証|にゅうかんしょう|カード/;
const LOST = /ありません|ない|無い|無くし|なくし|なくなり|落とし|おとし|外れ|はずれ|見つかりません/;
const WHERE = /ドア|30階|部屋|へや|ろうか|廊下|レジ|食堂|しょくどう/;
const WHO = /奥田|おくだ|木村|きむら|りさ|リサ|ヘンディ|先輩|せんぱい/;
const TOLD = /言い|言っ|いい|伝え|つたえ|報告|ほうこく|話し|はなし|連絡|れんらく|知らせ|しらせ/;
/** 何を するか 分からない 文（「がんばります」「気を つけます」だけ）。 */
const VAGUE =
  /^(?:次は|つぎは|次から|つぎから|これから|もっと|よく|今度から|こんどから)?(?:がんば|頑張|気をつけ|気を付け|きをつけ|すみません|ごめんなさい)[^。]*。?$/;

/** 「です・ます」で 終わって いない 文が ある。 */
const politeOr = (text: string, ok: FieldResult): FieldResult =>
  endsPolite(text) ? ok : { ok: false, fix: "card.form.e.polite" };

/** いつ: 時刻（12時55分・12:55）か「昼」。 */
export function checkItsu(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (/\d{1,2}時|\d{1,2}:\d{2}|十二時|昼/.test(s)) return { ok: true };
  return { ok: false, fix: "card.form.e.itsu" };
}

/** どこで: 気づいた 所（30階の ドア）か、最後に 使った 所（食堂の レジ）。 */
export function checkDoko(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (WHERE.test(s)) return { ok: true };
  return { ok: false, fix: "card.form.e.doko" };
}

/** 何が: 入館証が なく なった。 */
export function checkNani(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (!CARD.test(s)) return { ok: false, fix: "card.form.e.naniCard" };
  if (!LOST.test(s)) return { ok: false, fix: "card.form.e.naniLost" };
  return { ok: true };
}

/** した こと: だれかに（奥田さん・木村さん・りささん）言った・伝えた・報告した。 */
export function checkShita(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (!WHO.test(s)) return { ok: false, fix: "card.form.e.shitaWho" };
  if (!TOLD.test(s)) return { ok: false, fix: "card.form.e.shitaDo" };
  return politeOr(text, { ok: true });
}

/** これから: 自分の 案（金具を 見る・すぐ 言う・鈴を 付ける など、何でも よい。何を するかが 分かれば よい）。 */
export function checkTsugi(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (VAGUE.test(s) || s.length < 6) return { ok: false, fix: "card.form.e.tsugi" };
  return politeOr(text, { ok: true });
}

/** 入館証を なくした 時の 報告書。台本の panel "form" の mode "card-report"。 */
export const CARD_REPORT_FORM: FormSpec = {
  title: "card.form.title",
  office: "card.form.office",
  help: "card.form.help",
  color: "#2f6f86",
  icon: "🪪",
  memoTitle: "card.form.memoTitle",
  memo: [
    { key: "card.form.mNoticed", value: "card.form.mNoticedV" },
    { key: "card.form.mWhere", value: "card.form.mWhereV" },
    { key: "card.form.mLast", value: "card.form.mLastV" },
    { key: "card.form.mFound", value: "card.form.mFoundV" },
  ],
  memoStack: true,
  memoNote: "card.form.memoNote",
  fields: [
    { id: "itsu", label: "card.form.itsu", hint: "card.form.itsuHint", check: checkItsu },
    { id: "doko", label: "card.form.doko", hint: "card.form.dokoHint", check: checkDoko },
    { id: "nani", label: "card.form.nani", hint: "card.form.naniHint", check: checkNani },
    { id: "shita", label: "card.form.shita", hint: "card.form.shitaHint", check: checkShita },
    { id: "tsugi", label: "card.form.tsugi", hint: "card.form.tsugiHint", check: checkTsugi },
  ],
  ok: "card.form.ok",
  go: "card.form.go",
  submit: "card.form.submit",
};

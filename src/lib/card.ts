import { norm, type FieldResult, type FormSpec } from "@/lib/paper-form";
import { endsPolite } from "@/lib/shitsumon";

/**
 * 「SES：カードが ない！」（ステージ card。docs/design/19_案件の構成.md §13）の 報告書。
 * 台本の panel "form" の mode "card-report"（申込書の 画面 PaperFormPanel を 使う。新しい 画面は 作らない）。
 * いつ・どこで・何が・した こと は 奥田さんが 書いて ある（左の 紙）。学生は、これから する こと（自分の 案）を
 * 自分で 書く（選択式に しない。必ず守るルール3）。
 * 画面に よらない 計算だけ（tests/card.test.ts）。
 */

/** 何を するか 分からない 文（「がんばります」「気を つけます」だけ）。 */
const VAGUE =
  /^(?:次は|つぎは|次から|つぎから|これから|もっと|よく|今度から|こんどから)?(?:がんば|頑張|気をつけ|気を付け|きをつけ|すみません|ごめんなさい)[^。]*。?$/;

/** 「です・ます」で 終わって いない 文が ある。 */
const politeOr = (text: string, ok: FieldResult): FieldResult =>
  endsPolite(text) ? ok : { ok: false, fix: "card.form.e.polite" };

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
    { key: "card.form.itsu", value: "card.form.itsuV" },
    { key: "card.form.doko", value: "card.form.dokoV" },
    { key: "card.form.nani", value: "card.form.naniV" },
    { key: "card.form.shita", value: "card.form.shitaV" },
  ],
  memoStack: true,
  fields: [
    { id: "tsugi", label: "card.form.tsugi", hint: "card.form.tsugiHint", check: checkTsugi },
  ],
  ok: "card.form.ok",
  go: "card.form.go",
  submit: "card.form.submit",
};

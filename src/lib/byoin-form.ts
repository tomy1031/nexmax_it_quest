import { norm, setWrittenName, type FieldResult, type FormSpec } from "@/lib/paper-form";
import { checkKana } from "@/lib/yakusho-form";

/**
 * 病院（クリニック）の 問診票と、診察の 答え（docs/design/08_ランチと飲み会.md §5-5）。
 * 学生が 自分で 書く（選択式に しない。必ず守るルール3）。画面に よらない 計算だけ（tests/byoin-form.test.ts）。
 * 左の「けさの メモ」は 事実だけ（体温計の 数字・始まった 日・えび・ネクマール）。学生は それを 問診票の 文に する。
 */

/** 生年月日: 年（4けた）・月・日の 3つの 数字が ある（2004年5月12日・2004/5/12・2004-05-12 など）。 */
export function checkBirth(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  const m = /((?:19|20)\d{2})\D+(\d{1,2})\D+(\d{1,2})/.exec(s);
  // 日・月・年の 順（12/05/2004）は、3つ 書いて あっても 順番が ちがう
  if (!m && /^\d{1,2}\D+\d{1,2}\D+(?:19|20)\d{2}\D*$/.test(s))
    return { ok: false, fix: "mform.e.birthOrder" };
  if (!m) return { ok: false, fix: "mform.e.birth" };
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return { ok: false, fix: "mform.e.birth" };
  return { ok: true };
}

const NODO = /のど|喉|ノド|咽/;
const ITAI = /痛|いた|イタ/;
const NETSU = /熱|ねつ|37|３７/;

/** 症状: のどが 痛い ことと、熱が ある ことの 両方。 */
export function checkSymptom(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (!(NODO.test(s) && ITAI.test(s))) return { ok: false, fix: "mform.e.nodo" };
  if (!NETSU.test(s)) return { ok: false, fix: "mform.e.netsu" };
  return { ok: true };
}

/** いつから: 今日（4月15日）から 見て「おととい（から）」。メモの 日付（13日）や「2日前」でも よい。薬局の 朝（13日）から 始まって いる。 */
export function checkSince(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (
    /おととい|一昨日|13日|十三日|じゅうさんにち|2日前|二日前|ふつかまえ|4\/13|月曜|げつよう/.test(s)
  )
    return { ok: true };
  return { ok: false, fix: "mform.e.since" };
}

/** アレルギー: メモの「えびを 食べると かゆく なる」を 読んで、えびと 書く。 */
export function checkAllergy(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (/えび|エビ|海老|蝦|shrimp/i.test(s)) return { ok: true };
  return { ok: false, fix: "mform.e.allergy" };
}

/** 飲んで いる 薬: おととい 薬局で 買った 風邪薬（ネクマール）。 */
export function checkMedicine(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (/ネクマール|ねくまーる|風邪薬|かぜぐすり|かぜ薬/.test(s)) return { ok: true };
  return { ok: false, fix: "mform.e.medicine" };
}

/** 熱は 何度か: 体温計の 37.8度（37度8分・37,8 でも よい）。 */
export function checkDegree(text: string): FieldResult {
  const s = norm(text).replace(/[．，,]/g, ".");
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (/37\.8|37点8|37度8|三十七度八|三十七点八|さんじゅうなな(?:ど|てん)はち/.test(s))
    return { ok: true };
  return { ok: false, fix: "sform.e.degree" };
}

const MEMO = [
  { key: "mform.memo.today", value: "mform.memo.todayValue" },
  { key: "mform.memo.nodo", value: "mform.memo.nodoValue" },
  { key: "mform.memo.thermo", value: "mform.memo.thermoValue" },
  { key: "mform.memo.start", value: "mform.memo.startValue" },
  { key: "mform.memo.food", value: "mform.memo.foodValue" },
  { key: "mform.memo.medicine", value: "mform.memo.medicineValue" },
] as const;

/** 問診票。台本の panel "form" の mode "monshin"。 */
export const MONSHIN_FORM: FormSpec = {
  title: "mform.title",
  office: "byoin.sign",
  help: "mform.help",
  color: "#2f8f9a",
  icon: "📋",
  memoTitle: "mform.memo",
  memoStack: true,
  memo: MEMO,
  fields: [
    { id: "kana", label: "mform.kana", hint: "yform.kanaHint", check: checkKana },
    { id: "birth", label: "mform.birth", hint: "mform.birthHint", check: checkBirth },
    { id: "symptom", label: "mform.symptom", hint: "mform.symptomHint", check: checkSymptom },
    { id: "since", label: "mform.since", hint: "mform.sinceHint", check: checkSince },
    { id: "allergy", label: "mform.allergy", hint: "mform.allergyHint", check: checkAllergy },
    { id: "medicine", label: "mform.medicine", hint: "mform.medicineHint", check: checkMedicine },
  ],
  ok: "mform.ok",
  go: "mform.go",
  submit: "mform.submit",
  onPass: (texts) => setWrittenName(texts.kana ?? ""),
};

/**
 * 診察で 医者の 質問に 書いて 答える（Gemini の キーが 無い 人だけ。台本の ifVar "nolive"）。
 * キーが ある 人は 3つの 質問に 声で 答える（content/talks.json の byoin-shinsatsu）。
 * キーが 無い 人は、問診票に 同じ 内容を 書いて 来たので、熱の「何度ですか」だけを 書く。
 */
export const SHINSATSU_FORM: FormSpec = {
  title: "sform.title",
  office: "byoin.sign",
  help: "sform.help",
  color: "#3c7a6a",
  icon: "🩺",
  memoTitle: "mform.memo",
  memoStack: true,
  memo: [MEMO[0], MEMO[2]],
  // 問診票で 同じ ことを もう 書いたので、診察では 熱の 数字だけ 書く（どう しましたか・いつからは 声の 会話で 聞く）
  fields: [{ id: "nando", label: "sform.q3", hint: "sform.q3Hint", check: checkDegree }],
  ok: "sform.ok",
  go: "sform.go",
  submit: "sform.submit",
};

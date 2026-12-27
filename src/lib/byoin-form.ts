import { norm, type FieldResult, type FormSpec } from "@/lib/paper-form";

/**
 * 病院（クリニック）の 診察の 答え（docs/design/08_ランチと飲み会.md §5-5）。
 * 学生が 自分で 書く（選択式に しない。必ず守るルール3）。画面に よらない 計算だけ（tests/byoin-form.test.ts）。
 * 左の「けさの メモ」は 事実だけ（のど・体温計の 数字・始まった 日）。学生は それを 自分の 文に する。
 */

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

/** いつから: 今日（7月14日）から 見て「おととい（から）」。メモの 日付（12日）や「2日前」でも よい。薬局の 朝（12日）から 始まって いる。 */
export function checkSince(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (
    /おととい|一昨日|12日|十二日|じゅうににち|2日前|二日前|ふつかまえ|7\/12|月曜|げつよう/.test(s)
  )
    return { ok: true };
  return { ok: false, fix: "mform.e.since" };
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
] as const;

/**
 * 診察で 医者の 質問に 書いて 答える（Gemini の キーが 無い 人だけ。台本の ifVar "nolive"）。
 * キーが ある 人は 3つの 質問に 声で 答える（content/talks.json の byoin-shinsatsu）。
 * キーが 無い 人は、同じ 3つの 質問に 自分で 書いて 答える。
 */
export const SHINSATSU_FORM: FormSpec = {
  title: "sform.title",
  office: "byoin.sign",
  help: "sform.help",
  color: "#3c7a6a",
  icon: "🩺",
  memoTitle: "mform.memo",
  memoStack: true,
  memo: MEMO,
  fields: [
    { id: "doushita", label: "sform.q1", hint: "sform.q1Hint", check: checkSymptom },
    { id: "itsu", label: "sform.q2", hint: "sform.q2Hint", check: checkSince },
    { id: "nando", label: "sform.q3", hint: "sform.q3Hint", check: checkDegree },
  ],
  ok: "sform.ok",
  go: "sform.go",
  submit: "sform.submit",
};

import { norm, setWrittenName, type FieldResult, type FormSpec } from "@/lib/paper-form";
import { t } from "@/lib/t";
import { checkAddress, checkKana, checkName } from "@/lib/yakusho-form";

/**
 * 銀行の 口座開設の 申込書と、暗証番号の 決まり（docs/design/08_ランチと飲み会.md §5-3）。
 * 学生が 自分で 書く（選択式に しない。必ず守るルール3）。画面に よらない 計算だけ（tests/ginko-form.test.ts）。
 * 名前・フリガナ・住所の 見方は 区役所の 転入届と 同じ（住所は 住民票と 同じ 家）。
 */

/** 電話番号: 0から 始まる 10けたか 11けた（ハイフン・空白・全角は 問わない）。 */
export function checkTel(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  const digits = s.replace(/[-()（）]/g, "");
  if (!/^0\d{9,10}$/.test(digits)) return { ok: false, fix: "kform.e.tel" };
  return { ok: true };
}

/** 勤務先: 会社の 名前（ネクストメイク）が 入って いる（株式会社 は 無くても よい。ローマ字でも よい）。 */
export function checkWork(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (s.includes(norm(t("kform.company"))) || /next-?make/i.test(s)) return { ok: true };
  return { ok: false, fix: "kform.e.work" };
}

/** 取引の 目的: 会社からの お知らせを 読んで、給与（給料）の 受け取り だと 書けて いる。 */
export function checkPurpose(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (/給与|給料|きゅうよ|きゅうりょう/.test(s)) return { ok: true };
  return { ok: false, fix: "kform.e.purpose" };
}

/** 銀行の 口座開設の 申込書。台本の panel "form" の mode "koza"。 */
export const KOZA_FORM: FormSpec = {
  title: "kform.title",
  office: "ginko.sign",
  help: "kform.help",
  color: "#2f7d5b",
  icon: "🏦",
  memoTitle: "kform.memo",
  memoStack: true,
  memo: [
    { key: "kform.memo.addr", value: "yakusho.card.value" },
    { key: "kform.memo.tel", value: "kform.memo.telValue" },
    { key: "kform.memo.work", value: "kform.memo.workValue" },
    { key: "kform.memo.news", value: "kform.memo.newsValue" },
  ],
  fields: [
    { id: "name", label: "yform.name", hint: "yform.nameHint", check: checkName },
    { id: "kana", label: "yform.kana", hint: "yform.kanaHint", check: checkKana },
    {
      id: "address",
      label: "kform.address",
      hint: "kform.addressHint",
      initial: "kform.address.start",
      check: checkAddress,
    },
    { id: "tel", label: "kform.tel", hint: "kform.telHint", check: checkTel },
    { id: "work", label: "kform.work", hint: "kform.workHint", check: checkWork },
    { id: "purpose", label: "kform.purpose", hint: "kform.purposeHint", check: checkPurpose },
  ],
  ok: "kform.ok",
  go: "yform.go",
  onPass: (texts) => setWrittenName(texts.name ?? ""),
};

/** 暗証番号の 判定。分かりやすい 番号（同じ 数字だけ・続いた 数字）は だめ。 */
export type PinProblem = "same" | "seq";
export function pinProblem(code: string): PinProblem | null {
  if (!/^\d{4}$/.test(code)) return null;
  const d = [...code].map(Number);
  if (d.every((x) => x === d[0])) return "same";
  const steps = d.slice(1).map((x, i) => (x - d[i]! + 10) % 10);
  if (steps.every((x) => x === 1) || steps.every((x) => x === 9)) return "seq";
  return null;
}

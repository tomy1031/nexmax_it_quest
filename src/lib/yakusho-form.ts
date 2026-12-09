import { norm, setWrittenName, type FieldResult, type FormSpec } from "@/lib/paper-form";
import { t, type UiKey } from "@/lib/t";

/**
 * 区役所の 申請書（転入届）の 判定（docs/design/08_ランチと飲み会.md §5-2）。
 * 学生が 自分で 書く 欄を、欄ごとに ○✕ で 見る（選択式に しない。必ず守るルール3）。
 * 画面に よらない 計算だけ（src/ui/hud/PaperFormPanel.tsx が TENNYU_FORM を 使う。tests/yakusho-form.test.ts）。
 */

export type FormFieldId = "name" | "kana" | "country" | "address";
export const FORM_FIELDS: readonly FormFieldId[] = ["name", "kana", "country", "address"];
export type FormTexts = Record<FormFieldId, string>;
export const EMPTY_FORM: FormTexts = { name: "", kana: "", country: "", address: "" };

export type { FieldResult } from "@/lib/paper-form";
export { getWrittenName, setWrittenName } from "@/lib/paper-form";

/**
 * 家の 住所（作り物）。メモには 小さい 所から 大きい 所の 順（英語の 住所の 順）で 書いて あり、
 * 学生が 日本の 順（大きい 所から）に 並べかえて 書く。key は 見出し、value は 中身（どちらも ui.json）。
 */
export const HOME_ADDRESS = [
  { key: "yform.memo.room", value: "yform.addr.room" },
  { key: "yform.memo.building", value: "yform.addr.building" },
  { key: "yform.memo.banchi", value: "yform.addr.banchi" },
  { key: "yform.memo.town", value: "yform.addr.town" },
  { key: "yform.memo.ward", value: "yform.addr.ward" },
  { key: "yform.memo.city", value: "yform.addr.city" },
] as const satisfies readonly { key: UiKey; value: UiKey }[];

const HIRA = /[ぁ-ゖ]/;
const KATA_ONLY = /^[ァ-ヺー・･]+$/;

export function checkName(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (!/^[A-Za-zÀ-ÿ.,'-]+$/.test(s) || s.replace(/[^A-Za-z]/g, "").length < 2)
    return { ok: false, fix: "yform.e.romaji" };
  return { ok: true };
}

export function checkKana(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  if (HIRA.test(s)) return { ok: false, fix: "yform.e.hira" };
  if (!KATA_ONLY.test(s) || s.length < 2) return { ok: false, fix: "yform.e.kana" };
  return { ok: true };
}

export function checkCountry(text: string): FieldResult {
  const s = norm(text);
  if (s.length < 2) return { ok: false, fix: "yform.e.empty" };
  return { ok: true };
}

/**
 * 住所: メモの 6つが 全部 あり、大きい 所から 小さい 所の 順（市 → 区 → 町 → 番地 → 建物 → 部屋）。
 * 番地は「2丁目5-8」「2-5-8」の どちらでも よい。空白は 見ない。
 */
export function checkAddress(text: string): FieldResult {
  const s = norm(text);
  if (!s) return { ok: false, fix: "yform.e.empty" };
  const pieces = [...HOME_ADDRESS].reverse().map((a) => norm(t(a.value)));
  const banchiAlt = pieces[3]!.replace(/\D+/, "-");
  const parts = pieces.map((p, i) => {
    const at = s.indexOf(p);
    return i === 3 && at < 0 ? s.indexOf(banchiAlt) : at;
  });
  // 番地の 中の 数字と 部屋の 番号を まちがえない ように、部屋は 建物より 後ろの ものを 見る
  const bldg = parts[4]!;
  if (bldg >= 0) {
    const after = s.indexOf(pieces[5]!, bldg);
    if (after >= 0) parts[5] = after;
  }
  if (parts.some((i) => i < 0)) return { ok: false, fix: "yform.e.missing" };
  for (let i = 1; i < parts.length; i += 1)
    if (parts[i]! < parts[i - 1]!) return { ok: false, fix: "yform.e.order" };
  return { ok: true };
}

export function checkForm(texts: FormTexts): Record<FormFieldId, FieldResult> {
  return {
    name: checkName(texts.name),
    kana: checkKana(texts.kana),
    country: checkCountry(texts.country),
    address: checkAddress(texts.address),
  };
}

export function formPassed(r: Record<FormFieldId, FieldResult>): boolean {
  return FORM_FIELDS.every((id) => r[id].ok);
}

/** 区役所の 申請書（転入届）。台本の panel "form" の mode "tennyu"。 */
export const TENNYU_FORM: FormSpec = {
  title: "yform.title",
  office: "yform.office",
  help: "yform.help",
  color: "#2f5d8a",
  icon: "📝",
  memoTitle: "yform.memo",
  memo: HOME_ADDRESS,
  memoNote: "yform.order",
  fields: [
    { id: "name", label: "yform.name", hint: "yform.nameHint", check: checkName },
    { id: "kana", label: "yform.kana", hint: "yform.kanaHint", check: checkKana },
    { id: "country", label: "yform.country", hint: "yform.countryHint", check: checkCountry },
    { id: "address", label: "yform.address", hint: "yform.addressHint", check: checkAddress },
  ],
  ok: "yform.ok",
  go: "yform.go",
  onPass: (texts) => setWrittenName(texts.name ?? ""),
};

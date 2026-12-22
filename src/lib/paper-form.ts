import type { UiKey } from "@/lib/t";

/**
 * 自分で 書く 申込書の 形（区役所の 転入届・銀行の 口座開設 など）。
 * 台本の panel "form" の mode が、どの 申込書かを 決める（src/lib/forms.ts の FORMS）。
 * 欄ごとに ○✕ で 見る（選択式に しない。必ず守るルール3）。画面は src/ui/hud/PaperFormPanel.tsx。
 */

/** 欄の 判定。ok で なければ、直す こと 1つ（ui.json の キー。答えの 文は 出さない）。 */
export type FieldResult = { ok: true } | { ok: false; fix: UiKey };

export interface FormField {
  id: string;
  /** 欄の 見出しと 小さい 説明。 */
  label: UiKey;
  hint: UiKey;
  /** 先に 書いて ある 文字（前の 申込書で 書いた 住所を 写す。足りない 所だけ 自分で 書く）。 */
  initial?: UiKey;
  check: (text: string) => FieldResult;
}

export interface FormSpec {
  title: UiKey;
  /** 見出しの 右（出す 先。「ひまわり区長 様」など）。 */
  office: UiKey;
  help: UiKey;
  /** 見出しの 帯の 色（こい 色。字は 白）。 */
  color: string;
  icon: string;
  /** 左の メモ（見て 書く もの）。 */
  memoTitle: UiKey;
  /** value は ui.json の キーか、計算で 出す 字（年で かわる 日付 など）。 */
  memo: readonly { key: UiKey; value: UiKey | (() => string) }[];
  /** メモの 見出しを 中身の 上に 置く（中身が 長い とき）。 */
  memoStack?: boolean;
  /** メモの 下の 一言（住所の 順番 など）。 */
  memoNote?: UiKey;
  fields: readonly FormField[];
  /** 全部 ○ の ときの 一言と、次へ の ボタン。 */
  ok: UiKey;
  go: UiKey;
  /** 「たしかめる」の ボタンの 字（無い ときは「窓口に 出す 前に たしかめる」）。 */
  submit?: UiKey;
  /** 合格して 次へ 進む ときに、書いた 文を わたす（3D の 紙に 名前を 出す など）。 */
  onPass?: (texts: Record<string, string>) => void;
}

/** 全角の 数字・数字の 間の ハイフンを 半角に し、空白を 消す。 */
export function norm(s: string): string {
  return s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[－−‐ー―]/g, (c, i: number, all: string) =>
      // カタカナの 長音（コーポ の ー）は 残す。数字の 間の ものだけ ハイフンに する
      /\d/.test(all[i - 1] ?? "") && /\d/.test(all[i + 1] ?? "") ? "-" : c,
    )
    .replace(/[\s\u3000]/g, "");
}

export function checkFields(
  spec: Pick<FormSpec, "fields">,
  texts: Record<string, string>,
): Record<string, FieldResult> {
  return Object.fromEntries(spec.fields.map((f) => [f.id, f.check(texts[f.id] ?? "")]));
}

export function allPassed(r: Record<string, FieldResult>): boolean {
  return Object.values(r).every((x) => x.ok);
}

/**
 * 学生が 申込書に 書いた 名前（ローマ字）。3D の 紙（住民票の 写し・通帳）の 名前に 出す（自分の 書いた 字が 紙に なる）。
 * 復習で 申込書を 飛ばした ときは 空（紙の 名前は 空白に なる）。保存は しない。
 */
let writtenName = "";
export function setWrittenName(name: string): void {
  writtenName = name.trim().replace(/\s+/g, " ").toUpperCase();
}
export function getWrittenName(): string {
  return writtenName;
}

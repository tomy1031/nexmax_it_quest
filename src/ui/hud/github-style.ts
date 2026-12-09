/**
 * アプリの 中の GitHub の 形の 画面の 見た目（src/ui/hud/GitHubParts.tsx と いっしょに 使う）。
 * 形（タブ・番号・ラベル・コメントの 箱・マージの 箱）は 本物と 同じ。色・角の 丸さ・余白は、
 * この アプリの あたたかい 色に そろえる（docs/design/10_見た目の決まり.md）。色の 意味は 本物の まま:
 * Open = みどり・Merged と 閉じた イシュー = むらさき・Closed（マージ しない）と bug = 赤。
 */

export type DiffSign = "+" | "-" | " ";
export interface DiffLine {
  no: number;
  sign: DiffSign;
  code: string;
}

/** 行の 色（足した 行は 緑、消した 行は 赤）。 */
export const ROW_COLOR = { "+": "bg-leaf-soft", "-": "bg-coral-soft", " ": "bg-paper" } as const;
export const SIGN_COLOR = {
  "+": "bg-leaf-btn/25",
  "-": "bg-coral-btn/20",
  " ": "bg-paper-3",
} as const;
/** 押した 行の わく（正解 = 緑・不正解 = 赤・選んで いる = teal）。 */
export const LINE_MARK = {
  ok: "outline outline-[3px] -outline-offset-[3px] outline-leaf-btn",
  ng: "outline outline-[3px] -outline-offset-[3px] outline-coral-btn",
  chosen: "outline outline-[3px] -outline-offset-[3px] outline-teal-btn",
} as const;

/** 外わく（クリームの 大きい カード）。大きさは 画面ごとに 足す。 */
export const GH_FRAME = "glass-light pop text-ink flex flex-col overflow-hidden rounded-[28px]";
/** 上の 帯（リポジトリの 名前）。右上の メニューの ボタンの 分を 空ける。 */
export const GH_HEADER = "panel-header flex-wrap gap-x-3 gap-y-1 py-2.5 sm:pr-36";
/** タブの 列と、タブ 1つ（選んで いる タブは 下に 線）。 */
export const GH_TABS = "flex gap-1 border-b-2 border-line bg-paper px-4 text-base font-bold";
export const GH_TAB = "px-3 py-2 text-cocoa";
export const GH_TAB_ON = "border-b-[3px] border-amber-btn px-3 py-2 font-extrabold text-ink";
/** 数の 丸い 札（タブの 横・Files changed の 横）。 */
export const GH_COUNT = "rounded-full bg-line px-2 text-sm text-ink";
/** 今 する こと（タブの 下の 帯）。おわったら みどり。 */
export const GH_LEAD =
  "border-b-2 border-amber-btn/35 bg-amber-soft px-4 py-1.5 text-xl leading-[2.1] font-extrabold text-ink";
export const GH_LEAD_DONE =
  "border-b-2 border-leaf-btn/35 bg-leaf-soft px-4 py-1.5 text-xl leading-[2.1] font-extrabold text-leaf-deep";
/** コメントなどの 箱と、その 見出しの 行。 */
export const GH_BOX = "overflow-hidden rounded-2xl border-2 border-line bg-paper";
export const GH_BOX_HEAD = "border-b-2 border-line bg-paper-3 px-3 py-1 text-base font-extrabold";
/** 題の 下の 行（状態・ブランチ・ラベル）。 */
export const GH_META = "flex flex-wrap items-center gap-2 border-b-2 border-line pb-3";
/** 状態の 札（色＋記号＋字）。 */
export const GH_STATE = {
  open: "pill pill-leaf px-3.5 py-1 text-base",
  merged: "pill pill-grape px-3.5 py-1 text-base",
  closed: "pill pill-grape px-3.5 py-1 text-base",
} as const;
/** ラベル（bug = 赤・task = 空色・design = むらさき）。 */
export const GH_LABEL = "pill px-2.5 py-0.5 text-sm";
export const LABEL_TONE: Record<string, string> = {
  bug: "pill-coral",
  task: "pill-sky",
  design: "pill-grape",
};
/** 今 する ことの 箱（質問・どこを 押すか）。うすい やまぶきの 紙。 */
export const GH_ASK = "rounded-2xl border-2 border-amber-btn/45 bg-amber-soft px-3 py-2 text-ink";
/** 書く 所の 箱と、書く 欄。 */
export const GH_WRITE = "flex flex-col gap-2 rounded-2xl border-2 border-line-2 bg-paper-2 p-3";
export const GH_TEXTAREA = "input px-3 py-2 text-xl";
/** 判定の 箱（色＋記号＋字。GitHubParts の VerdictBox が 使う）。 */
export const VERDICT_OK =
  "flex items-start gap-2 rounded-2xl border-2 border-leaf-btn bg-leaf-soft px-3 py-1.5 text-lg leading-[2] font-extrabold text-leaf-deep";
export const VERDICT_NG =
  "flex items-start gap-2 rounded-2xl border-2 border-coral-btn bg-coral-soft px-3 py-1.5 text-lg leading-[2] font-extrabold text-coral-deep";
/** GitHub の ボタン（字は 本物と 同じ 英語）。みどり = 送る・マージ、ココア = やめる、むらさき = 閉じる。 */
export const GH_BTN = "btn btn-primary min-h-12 px-6 text-lg";
export const GH_BTN_SUB = "btn btn-sub min-h-12 px-5 text-lg";
export const GH_BTN_GRAPE =
  "btn min-h-12 px-6 text-lg [--b-top:color-mix(in_srgb,var(--color-grape-btn),white_16%)] [--b-bot:var(--color-grape-btn)] [--b-line:var(--color-grape-deep)] [--b-edge:color-mix(in_srgb,var(--color-grape-deep),black_22%)] [--b-glow:90_60_140]";
/** 下の 帯（「次へ」を 置く）。 */
export const GH_FOOTER = "flex justify-end border-t-2 border-line bg-paper-2 p-3";

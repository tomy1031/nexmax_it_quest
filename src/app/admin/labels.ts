import { ADMIN_STAGES, sectionTitle } from "@/app/admin/stages";
import {
  isFree,
  type AnswerKind,
  type AnswerResult,
  type ClassAnswerRow,
} from "@/lib/answers-rules";
import { t, type UiKey } from "@/lib/t";

/**
 * 先生の 画面の 名前と 色の 決まり（部品は parts.tsx）。
 * 札と ボタンは 濃い 地に 白い 字。○ 緑・△ 黄土・✕ 赤・判定なし こげ茶（記号と 字も 出す）。
 * 棒は 1つの 色（青）の 濃い・うすいだけ。数と 字は いつも 文字の 色（こげ茶）。
 */

/** 先生の 画面に 出す 判定。free = 正解の ない 入力（判定なし）。 */
export type ShownResult = AnswerResult | "free";

export const shownResult = (r: Pick<ClassAnswerRow, "item_id" | "result">): ShownResult =>
  isFree(r.item_id) ? "free" : r.result;

export const RESULT_STYLE: Record<ShownResult, { mark: string; key: UiKey; bg: string }> = {
  ok: { mark: "○", key: "admin.resultOk", bg: "#1f8a5a" },
  part: { mark: "△", key: "admin.resultPart", bg: "#94660a" },
  ng: { mark: "✕", key: "admin.resultNg", bg: "#c43a4b" },
  free: { mark: "–", key: "admin.resultFree", bg: "#6e5648" },
};

export const KIND_KEY: Record<AnswerKind, UiKey> = {
  choice: "admin.kindChoice",
  write: "admin.kindWrite",
  speak: "admin.kindSpeak",
  listen: "admin.kindListen",
  word: "admin.kindWord",
  task: "admin.kindTask",
};

/** 棒の 色（1つの 色相。濃い＝終えた・割合、うすい＝とちゅう）。 */
export const BAR_DARK = "#1f74c4";
export const BAR_LIGHT = "#8ec7f2";
export const BAR_TRACK = "#efe2c8";

export const pct = (rate: number | null) => (rate === null ? "—" : `${Math.round(rate * 100)}%`);

/** 時刻の 短い 形（12/11 09:30）。0 なら —。 */
export function timeLabel(ms: number): string {
  if (!ms) return "—";
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** ステージの 外の 置き場（今日の ことば・ライブラリの ゲーム）。 */
const OUTSIDE: Record<string, UiKey> = {
  words: "admin.stageWords",
  // 「聞く 練習」の 一覧で くり返した 答え（docs/design/16_社長の話.md §11）
  listen: "listenList.title",
  library: "library.title",
  // チームの 企画シート（プノンペン。ステージの 外。docs/design/19_案件の構成.md §25-5）
  "ido-team": "idoTeam.title",
};

/** 答えの ある 置き場の id 全部（答えが 多い とき、これごとに 分けて 読む）。 */
export const ANSWER_STAGE_IDS: readonly string[] = [
  ...ADMIN_STAGES.map((s) => s.id),
  ...Object.keys(OUTSIDE),
];

/** ステージの 名前（「ステージ1 …」・生活は 題だけ・ステージの 外は 置き場の 名前）。 */
export function stageName(stageId: string): string {
  const outside = OUTSIDE[stageId];
  if (outside) return t(outside);
  const st = ADMIN_STAGES.find((s) => s.id === stageId);
  if (!st) return stageId;
  return st.label ? `${st.label}  ${st.title}` : st.title;
}

/** ステージの 短い 名前（仕事は「ステージ1」。番号の ない ステージは 題）。 */
export function stageShort(stageId: string): string {
  const outside = OUTSIDE[stageId];
  if (outside) return t(outside);
  const st = ADMIN_STAGES.find((s) => s.id === stageId);
  return st ? st.label || st.title : stageId;
}

/** ステージの 場面の 順（ステージの 外は 空）。 */
export function sectionOrder(stageId: string): string[] {
  return ADMIN_STAGES.find((s) => s.id === stageId)?.sections.map((s) => s.id) ?? [];
}

export function whereName(stageId: string, sectionId: string): string {
  if (stageId === "library") return t("library.quest.title");
  const outside = OUTSIDE[stageId];
  if (outside) return t(outside);
  return sectionTitle(stageId, sectionId);
}

/** 答えの ある ステージを、先生の 画面の 一覧の 順に（一覧に 無い ものは 後ろ）。 */
export function stagesWithAnswers(rows: readonly ClassAnswerRow[]): string[] {
  const ids = new Set(rows.map((r) => r.stage_id));
  const known = ADMIN_STAGES.map((s) => s.id).filter((id) => ids.has(id));
  return [...known, ...[...ids].filter((id) => !known.includes(id)).sort()];
}

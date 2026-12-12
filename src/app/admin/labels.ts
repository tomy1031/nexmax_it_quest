import { ADMIN_STAGES, sectionTitle } from "@/app/admin/stages";
import type { AnswerKind, AnswerResult, ClassAnswerRow } from "@/lib/answers-rules";
import { t, type UiKey } from "@/lib/t";

/**
 * 先生の 画面の 名前と 色の 決まり（部品は parts.tsx）。
 * 札と ボタンは 濃い 地に 白い 字。○ 緑・△ 黄土・✕ 赤（記号と 字も 出す）。
 * 棒は 1つの 色（青）の 濃い・うすいだけ。数と 字は いつも 文字の 色（こげ茶）。
 */

export const RESULT_STYLE: Record<AnswerResult, { mark: string; key: UiKey; bg: string }> = {
  ok: { mark: "○", key: "admin.resultOk", bg: "#1f8a5a" },
  part: { mark: "△", key: "admin.resultPart", bg: "#94660a" },
  ng: { mark: "✕", key: "admin.resultNg", bg: "#c43a4b" },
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

/** ステージの 名前（「ステージ1 …」・生活は 題だけ・ステージの 外は「今日の ことば」）。 */
export function stageName(stageId: string): string {
  if (stageId === "words") return t("admin.stageWords");
  const st = ADMIN_STAGES.find((s) => s.id === stageId);
  if (!st) return stageId;
  return st.label ? `${st.label}  ${st.title}` : st.title;
}

/** ステージの 短い 名前（仕事は「ステージ1」。番号の ない ステージは 題）。 */
export function stageShort(stageId: string): string {
  if (stageId === "words") return t("admin.stageWords");
  const st = ADMIN_STAGES.find((s) => s.id === stageId);
  return st ? st.label || st.title : stageId;
}

/** ステージの 場面の 順（ステージの 外は 空）。 */
export function sectionOrder(stageId: string): string[] {
  return ADMIN_STAGES.find((s) => s.id === stageId)?.sections.map((s) => s.id) ?? [];
}

export function whereName(stageId: string, sectionId: string): string {
  if (stageId === "words") return t("admin.stageWords");
  return sectionTitle(stageId, sectionId);
}

/** 答えの ある ステージを、先生の 画面の 一覧の 順に（一覧に 無い ものは 後ろ）。 */
export function stagesWithAnswers(rows: readonly ClassAnswerRow[]): string[] {
  const ids = new Set(rows.map((r) => r.stage_id));
  const known = ADMIN_STAGES.map((s) => s.id).filter((id) => ids.has(id));
  return [...known, ...[...ids].filter((id) => !known.includes(id)).sort()];
}

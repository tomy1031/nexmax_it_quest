import { useSettings } from "@/lib/store";

/**
 * 本だなで 押した 本の 場所（本が 開く 動きの 出発点。docs/design/11_ネクストメイクライブラリ.md §10）。
 */
export interface BookFrom {
  id: string;
  rect: { x: number; y: number; w: number; h: number };
  cover: string;
}

let pending: (BookFrom & { at: number }) | null = null;

/** 本だなで 押した 本の 場所と 表紙の 色を 残す（次に 開く まんがの 画面が 1回だけ 使う）。 */
export function rememberBook(id: string, el: Element | null, cover: string): void {
  if (!el) return;
  const r = el.getBoundingClientRect();
  pending = { id, rect: { x: r.left, y: r.top, w: r.width, h: r.height }, cover, at: Date.now() };
}

/**
 * 残した 本の 場所を 受けとる（id が ちがう・押してから 時間が たった ときは 無かった ことに する）。
 * 開発の StrictMode で 2回 呼ばれても 同じ 答えに なる ように、消さずに 時間で 古く する。
 */
export function takeBook(id: string): BookFrom | null {
  const p = pending;
  return p && p.id === id && Date.now() - p.at < 3000 ? p : null;
}

/** 動きを 止める 人か（OS の「視差効果を 減らす」・設定で 3D を 軽く）。 */
export function calmMotion(): boolean {
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return Boolean(reduce) || useSettings.getState().quality === "low";
}

/**
 * 空気読みゲームの「50の 場面を ぜんぶ 遊んだ」記録（docs/design/11_ネクストメイクライブラリ.md §ゲーム: 空気読み）。
 *
 * - ゲームの 中の 合図（public/tools/kuuki-yomi/nexmax-bridge.js。academy が 足した もの）は、
 *   iframe で 開いた ときに 全部の 場面を 1回ずつ 遊び終えると、親へ
 *   `{ type: "nexmax:link-done", id: "kuuki_yomi_game" }` を 同じ 置き場（origin）あてに 1回 送る。
 *   前に ぜんぶ 遊んで いた 人は、開いた だけで 届く。
 * - 記録は 端末だけ（DB には 送らない）。ライブラリ全体の 記録（`nexmax-it-quest:library`）とは
 *   別の かぎに 置く。まとめ役が ライブラリの 記録に つなぐ ときは `kuukiDone()` を 読む。
 * - ゲームの 中の 遊んだ 記録は、ゲームが 自分で `kuukiyomi-it.v2` に 置いて いる（ここでは さわらない）。
 */

import { useSyncExternalStore } from "react";

export const KUUKI_STORAGE_KEY = "nexmax-it-quest:library-kuuki";
/** 合図の 種類と、academy での この ゲームの id（nexmax-bridge.js の LINK_ID）。 */
export const KUUKI_DONE_TYPE = "nexmax:link-done";
export const KUUKI_LINK_ID = "kuuki_yomi_game";

interface KuukiRecord {
  /** 50の 場面を ぜんぶ 遊んだ 日時（ISO）。 */
  doneAt?: string;
}

function read(): KuukiRecord {
  try {
    const raw = localStorage.getItem(KUUKI_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as KuukiRecord) : {};
  } catch {
    return {};
  }
}

/** 50の 場面を ぜんぶ 遊んだか。 */
export function kuukiDone(): boolean {
  return Boolean(read().doneAt);
}

/** ぜんぶ 遊んだ ことを 残す（2回目からは 最初の 日時の まま）。 */
export function markKuukiDone(now = new Date()): void {
  if (kuukiDone()) return;
  try {
    localStorage.setItem(KUUKI_STORAGE_KEY, JSON.stringify({ doneAt: now.toISOString() }));
  } catch {
    // 保存できない 端末（プライベートの 窓など）では 残さない
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(KUUKI_EVENT));
}

/** 記録が 変わった 合図（ゲーム機の 札・ゲーム機の ボタンの 帯が 読み直す）。 */
export const KUUKI_EVENT = "nexmax-library-kuuki";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(KUUKI_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(KUUKI_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** 50の 場面を ぜんぶ 遊んだか（変わると 描き直す）。 */
export function useKuukiDone(): boolean {
  return useSyncExternalStore(subscribe, kuukiDone, () => false);
}

/**
 * iframe から 届いた メッセージが「ぜんぶ 遊んだ」の 合図か。
 * 同じ 置き場（origin）から で、送り主が その iframe の ときだけ 認める。
 */
export function isKuukiDoneMessage(
  event: Pick<MessageEvent, "origin" | "data" | "source">,
  expected: { origin: string; source: MessageEventSource | null | undefined },
): boolean {
  if (event.origin !== expected.origin) return false;
  if (!expected.source || event.source !== expected.source) return false;
  const data = event.data as { type?: unknown; id?: unknown } | null;
  return (
    typeof data === "object" &&
    data !== null &&
    data.type === KUUKI_DONE_TYPE &&
    data.id === KUUKI_LINK_ID
  );
}

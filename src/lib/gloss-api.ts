import { useSyncExternalStore } from "react";
import type { WordEntry } from "@/content/schema";
import type { GlossGroup } from "@/lib/gloss";
import type { RubySegment } from "@/lib/text/furigana";

/**
 * 文の 中の ことばを さがす 仕組み（src/lib/gloss.ts）と、ことばの データ（content/words.json）への 入口。
 * データは 大きいので、タイトルでは 読みこまない。学生の 画面の 文（RubyText）が はじめて 出た ときに 取りに 行き、
 * 届いたら 点線が 付く。ステージの 画面は はじめから gloss.ts を 使うので、待たない。
 */
export interface GlossApi {
  groups: (text: string, ruby: readonly RubySegment[]) => GlossGroup[];
  chips: (texts: readonly string[], ask?: string) => WordEntry[];
}

let current: GlossApi | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const now = () => current;

/** gloss.ts が 読みこまれた ときに 自分で 入れる。 */
export function registerGloss(api: GlossApi): void {
  current = api;
  listeners.forEach((listener) => listener());
}

let loading = false;
export function loadGloss(): void {
  if (loading || current) return;
  loading = true;
  import("@/lib/gloss").catch(() => {
    // 通信が 切れて いても 文は 読める。次に 文が 出た ときに もう 一度 取りに 行く
    loading = false;
  });
}

/** まだ 届いて いない ときは null（文は そのまま 出す）。 */
export function useGlossApi(): GlossApi | null {
  return useSyncExternalStore(subscribe, now, now);
}

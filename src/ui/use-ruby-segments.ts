import { useMemo } from "react";
import { useFuriganaIndex } from "@/lib/furigana-index";
import { useSettings } from "@/lib/store";
import {
  annotateRuby,
  buildFuriganaIndex,
  type FuriganaEntry,
  type FuriganaIndex,
  type RubySegment,
} from "@/lib/text/furigana";

/**
 * 足す 読み（extra）を 重ねた 索引。**同じ 表記なら extra が 勝つ**（先に 並べる。長さが 同じなら 先の ものが 当たる）。
 * ライブラリの 教材（academy から 写した もの）は 教材ごとに 読み方を 持つので、それを 先に 使い、無い 言葉だけ content/furigana.json で 読む。
 * 同じ 配列を 何度も わたされる（教材の 読み方は 数百 ある）ので、配列ごとに 1回だけ 作る。
 */
const merged = new WeakMap<
  readonly FuriganaEntry[],
  { base: FuriganaIndex; index: FuriganaIndex }
>();
function withExtra(base: FuriganaIndex, extra: readonly FuriganaEntry[]): FuriganaIndex {
  const hit = merged.get(extra);
  if (hit && hit.base === base) return hit.index;
  const index = buildFuriganaIndex([...extra.filter(([b, r]) => b && r), ...base.entries]);
  merged.set(extra, { base, index });
  return index;
}

/** 文に ふりがなを 付けた 断片（設定で ふりがなを 消して いる ときは 文 1つ）。GlossText も これを 使う。 */
export function useRubySegments(text: string, extra?: readonly FuriganaEntry[]): RubySegment[] {
  const show = useSettings((s) => s.furigana);
  const base = useFuriganaIndex();
  const index = useMemo(() => (extra?.length ? withExtra(base, extra) : base), [base, extra]);
  return useMemo(() => (show ? annotateRuby(text, index) : [{ text }]), [text, show, index]);
}

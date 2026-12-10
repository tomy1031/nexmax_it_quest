import { useMemo } from "react";
import { useFuriganaIndex } from "@/lib/furigana-index";
import { useSettings } from "@/lib/store";
import {
  annotateRuby,
  buildFuriganaIndex,
  mergeFuriganaEntries,
  type FuriganaEntry,
  type FuriganaIndex,
  type RubySegment,
} from "@/lib/text/furigana";

/**
 * 教材が 自分で 持つ 読み（own）を 先に 使う 索引。同じ 字は own が 勝ち、無い 字は アプリの 読み方のデータを 使う。
 * ライブラリ（academy から 写した まんが・読みもの）は 教材ごとに 読みを 持つ（docs/design/11_ネクストメイクライブラリ.md §3）。
 * 同じ 教材の 文は 何百も あるので、索引は 読みの 配列ごとに 1回だけ 作る。
 */
const ownCache = new WeakMap<
  readonly FuriganaEntry[],
  { base: FuriganaIndex; index: FuriganaIndex }
>();
function ownIndex(base: FuriganaIndex, own: readonly FuriganaEntry[]): FuriganaIndex {
  const hit = ownCache.get(own);
  if (hit && hit.base === base) return hit.index;
  const index = buildFuriganaIndex(mergeFuriganaEntries(base.entries, own));
  ownCache.set(own, { base, index });
  return index;
}

/** 文に ふりがなを 付けた 断片（設定で ふりがなを 消して いる ときは 文 1つ）。GlossText も これを 使う。 */
export function useRubySegments(
  text: string,
  extra?: FuriganaEntry[],
  own?: readonly FuriganaEntry[],
): RubySegment[] {
  const show = useSettings((s) => s.furigana);
  const base = useFuriganaIndex();
  const extraKey = extra ? JSON.stringify(extra) : "";
  const index = useMemo(() => {
    if (own?.length) return ownIndex(base, own);
    return extra?.length
      ? buildFuriganaIndex([...base.entries, ...extra.filter(([b, r]) => b && r)])
      : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, extraKey, own]);
  return useMemo(() => (show ? annotateRuby(text, index) : [{ text }]), [text, show, index]);
}

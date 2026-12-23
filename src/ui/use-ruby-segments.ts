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

/** 同じ 文の 結果を 使い回す（索引ごと）。学生が 打った 文も 通るので、たまりすぎたら はじめから。 */
const annotated = new WeakMap<FuriganaIndex, Map<string, RubySegment[]>>();
const ANNOTATED_MAX = 4000;
function annotate(text: string, index: FuriganaIndex): RubySegment[] {
  let byText = annotated.get(index);
  if (!byText) annotated.set(index, (byText = new Map()));
  const known = byText.get(text);
  if (known) return known;
  if (byText.size >= ANNOTATED_MAX) byText.clear();
  const segments = annotateRuby(text, index);
  byText.set(text, segments);
  return segments;
}

/** 文に ふりがなを 付けた 断片（設定で ふりがなを 消して いる ときは 文 1つ）。GlossText も これを 使う。 */
export function useRubySegments(
  text: string,
  extra?: readonly FuriganaEntry[],
  own?: readonly FuriganaEntry[],
): RubySegment[] {
  const show = useSettings((s) => s.furigana);
  const base = useFuriganaIndex();
  const index = useMemo(() => {
    if (own?.length) return ownIndex(base, own);
    return extra?.length ? withExtra(base, extra) : base;
  }, [base, extra, own]);
  return useMemo(() => (show ? annotate(text, index) : [{ text }]), [text, show, index]);
}

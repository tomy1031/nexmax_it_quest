import { useMemo } from "react";
import { useFuriganaIndex } from "@/lib/furigana-index";
import { useSettings } from "@/lib/store";
import {
  annotateRuby,
  buildFuriganaIndex,
  type FuriganaEntry,
  type RubySegment,
} from "@/lib/text/furigana";

/** 文に ふりがなを 付けた 断片（設定で ふりがなを 消して いる ときは 文 1つ）。GlossText も これを 使う。 */
export function useRubySegments(text: string, extra?: FuriganaEntry[]): RubySegment[] {
  const show = useSettings((s) => s.furigana);
  const base = useFuriganaIndex();
  const extraKey = extra ? JSON.stringify(extra) : "";
  const index = useMemo(
    () =>
      extra?.length
        ? buildFuriganaIndex([...base.entries, ...extra.filter(([b, r]) => b && r)])
        : base,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, extraKey],
  );
  return useMemo(() => (show ? annotateRuby(text, index) : [{ text }]), [text, show, index]);
}

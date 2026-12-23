import { useMemo, type ReactNode } from "react";
import { GlossZoneContext, useGlossZone } from "@/ui/gloss-zone";

/**
 * この 中の 文では、ことばを 押せなく する 印（docs/design/04_ことばと読む補助.md §16）。
 * 答えが 分かって しまう 所（ことばの テスト など）・先生の 画面・設定・タイトルを、これで 囲む。
 * `word` を わたすと、その ことばだけ 押せなく する（言葉カードの 見出し）。
 */
export function GlossOff({ children, word }: { children?: ReactNode; word?: string }) {
  const outer = useGlossZone();
  const zone = useMemo(
    () => (word ? { on: outer.on, skip: word } : { on: false }),
    [outer.on, word],
  );
  return <GlossZoneContext.Provider value={zone}>{children}</GlossZoneContext.Provider>;
}

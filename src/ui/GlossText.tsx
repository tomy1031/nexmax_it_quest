import type { FuriganaEntry } from "@/lib/text/furigana";
import { RubyText } from "@/ui/RubyText";

/**
 * ふりがなを 付けて 出し、ことばの 助け（content/words.json）に ある ことばを 押せるように する。
 * 押すと ことばの カード（src/ui/hud/WordCard.tsx）が 開く。使い方は RubyText と 同じ。
 * button の 中では 使わない（押せる 物の 中に 押せる 物を 入れない）。
 */
export function GlossText({
  text,
  className,
  extra,
}: {
  text: string;
  className?: string;
  extra?: FuriganaEntry[];
}) {
  return <RubyText text={text} className={className} extra={extra} />;
}

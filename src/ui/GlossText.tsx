import type { FuriganaEntry } from "@/lib/text/furigana";
import { RubyText } from "@/ui/RubyText";

/**
 * ふりがなを 付けて 出し、ことばの 助け（content/words.json）に ある ことばを 押せるように する。
 * いまは RubyText も 同じように 押せる。ちがいは、空白の 無い 文も 言葉の 途中で 折らない ことだけ。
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
  return (
    <RubyText
      text={text}
      className={`[overflow-wrap:anywhere] break-keep ${className ?? ""}`.trim()}
      extra={extra}
    />
  );
}

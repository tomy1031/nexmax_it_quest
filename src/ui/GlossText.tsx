import { useMemo } from "react";
import { groupRuby } from "@/lib/gloss";
import type { FuriganaEntry } from "@/lib/text/furigana";
import { playActions } from "@/stages/play-store";
import { RubyParts } from "@/ui/RubyText";
import { useRubySegments } from "@/ui/use-ruby-segments";

/**
 * ふりがなを 付けて 出し、ことばの 助け（content/words.json）に ある ことばを 押せるように する。
 * 押すと ことばの カード（src/ui/hud/WordCard.tsx）が 開く。使い方は RubyText と 同じ。
 * button の 中では 使わない（押せる 物の 中に 押せる 物を 入れない）。
 * ふりがなは 文 全体で 付けてから ことばの 所で 分ける（RubyText と 同じ 読みに なる）。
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
  const segments = useRubySegments(text, extra);
  const groups = useMemo(() => groupRuby(text, segments), [text, segments]);
  // 分かち書きの 空白の 所だけで 折る（「困っ／て」の ように 言葉の 途中で 折れない）。
  // 空白の 無い 長い 文（学生が 打った 文 など）が 枠から はみ出す ときだけ、どこででも 折る
  return (
    <span className={`[overflow-wrap:anywhere] break-keep ${className ?? ""}`}>
      {groups.map((g, i) =>
        g.wordId ? (
          <GlossWord key={i} id={g.wordId}>
            <RubyParts parts={g.parts} />
          </GlossWord>
        ) : (
          <RubyParts key={i} parts={g.parts} />
        ),
      )}
    </span>
  );
}

function GlossWord({ id, children }: { id: string; children: React.ReactNode }) {
  const open = (e: React.SyntheticEvent) => {
    // セリフの 枠は 押すと 進むので、ここで 止める
    e.stopPropagation();
    e.preventDefault();
    playActions.openWord(id);
  };
  return (
    <span
      role="button"
      tabIndex={0}
      className="cursor-help rounded-sm underline decoration-[#c47a14] decoration-dotted decoration-2 underline-offset-[0.35em] hover:bg-[#c47a14]/15"
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") open(e);
      }}
      data-testid="gloss-word"
      data-word={id}
    >
      {children}
    </span>
  );
}

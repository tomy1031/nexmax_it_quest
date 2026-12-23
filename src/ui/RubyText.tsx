import { useEffect } from "react";
import { loadGloss, useGlossApi } from "@/lib/gloss-api";
import type { FuriganaEntry, RubySegment } from "@/lib/text/furigana";
import { armGlossWord } from "@/ui/gloss-events";
import { useGlossZone } from "@/ui/gloss-zone";
import { useRubySegments } from "@/ui/use-ruby-segments";

/**
 * ふりがなの 断片を 出し、ことばの 助け（content/words.json）に ある ことばを 押せる 形で 包む
 * （docs/design/04_ことばと読む補助.md §16）。押すと ことばの カードが 開く（処理は src/ui/gloss-events.ts の 1か所）。
 * ボタンの 中の ことばは 包む だけで、押せる 形には しない（armGlossWord が 決める）。
 */
function GlossParts({ text, segments }: { text: string; segments: readonly RubySegment[] }) {
  const zone = useGlossZone();
  const api = useGlossApi();
  useEffect(() => {
    if (zone.on) loadGloss();
  }, [zone.on]);
  if (!zone.on || !api) return <RubyParts parts={segments} />;
  return (
    <>
      {api.groups(text, segments).map((g, i) =>
        g.wordId && g.wordId !== zone.skip ? (
          // ちがう ことばに 変わったら 作り直す（押せる 形は 出た ときに 1回 付ける）
          <span
            key={`${i}-${g.wordId}`}
            ref={armGlossWord}
            data-gloss={g.wordId}
            data-easy={g.easy}
          >
            <RubyParts parts={g.parts} />
          </span>
        ) : (
          <RubyParts key={i} parts={g.parts} />
        ),
      )}
    </>
  );
}

/**
 * 読み方のデータからふりがなを付けて出す。ことばの 助けに ある ことばは、どの 画面でも 押せる。**ふりがなの HTML を手で書かない**ための入口（AGENTS.md 必ず守るルール2）。
 * 文字の色とふりがなの色はいつもそろう（rt の色は currentColor。src/styles/app.css）。
 */
/**
 * ふりがなが漢字より長いとき（入社式＝にゅうしゃしき など）、ふりがなの字の間を少しつめて、
 * 漢字の間が広がらない（「入 社 式」にならない）ようにする。ふりがなは漢字の半分の大きさ。
 */
function squeeze(base: string, reading: string): React.CSSProperties | undefined {
  const n = [...reading].length;
  const m = [...base].length;
  if (n * 0.5 <= m) return undefined;
  const ls = Math.max(-0.3, -(1 - (2 * m) / n));
  return { letterSpacing: `${ls.toFixed(3)}em` };
}

/**
 * すぐ あとの ふりがなの 字と 1つに まとめる 所。数字（「50円」）と、ことばの 前の「お・ご」（「お願いします」）。
 * まとめないと、ふりがなの 前で 折れて「50／円です」「お／願いします」に なる。
 */
const HEAD = /(?:[0-9.,]*[0-9]|(?:^|[ \u3000「（])[おご])$/;
const headOf = (text: string) => (HEAD.exec(text)?.[0] ?? "").replace(/^[ \u3000「（]/, "");

/** ふりがなの 断片を 出す（<ruby> を 組み立てるのは ここだけ）。 */
export function RubyParts({ parts }: { parts: readonly RubySegment[] }) {
  const joinOf = (i: number) => {
    const seg = parts[i];
    if (!seg || seg.reading || !parts[i + 1]?.reading) return "";
    return headOf(seg.text);
  };
  return (
    <>
      {parts.map((seg, i) => {
        if (!seg.reading) {
          const head = joinOf(i);
          return <span key={i}>{head ? seg.text.slice(0, -head.length) : seg.text}</span>;
        }
        const ruby = (
          <ruby key={i}>
            {seg.text}
            <rt style={squeeze(seg.text, seg.reading)}>{seg.reading}</rt>
          </ruby>
        );
        const head = joinOf(i - 1);
        return head ? (
          <span key={i} className="whitespace-nowrap">
            {head}
            {ruby}
          </span>
        ) : (
          ruby
        );
      })}
    </>
  );
}

export function RubyText({
  text,
  className,
  extra,
  own,
}: {
  text: string;
  className?: string;
  /**
   * この文だけに足す読み。同じ表記なら content/furigana.json より先に使う
   * （管理者の画面の見本で入れている途中の読み・ライブラリの教材が持つ読み）。
   */
  extra?: readonly FuriganaEntry[];
  /**
   * 教材が 自分で 持つ 読み（ライブラリの まんが・読みもの）。同じ 字は こちらが 勝ち、
   * 無い 字は 読み方のデータ（content/furigana.json）を 使う。同じ 配列を わたし続けること（索引を 使い回す）。
   */
  own?: readonly FuriganaEntry[];
}) {
  const segments = useRubySegments(text, extra, own);
  // 分かち書きの 文は、空白の 所だけで 折る（「どう なっ／て」の ように 言葉の 途中で 折れない。GlossText と 同じ）。
  // 1つの 言葉が 枠より 長い ときだけ、途中で 折る。空白の 無い 文（tomy さん・先生 向け）は 今までの まま
  const wakachi = /[ \u3000]/.test(text) ? "[overflow-wrap:anywhere] break-keep" : "";
  return (
    <span className={`${wakachi} ${className ?? ""}`.trim() || undefined}>
      <GlossParts text={text} segments={segments} />
    </span>
  );
}

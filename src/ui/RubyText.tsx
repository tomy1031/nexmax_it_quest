import { Fragment, useEffect } from "react";
import { loadGloss, useGlossApi } from "@/lib/gloss-api";
import type { FuriganaEntry, RubySegment } from "@/lib/text/furigana";
import { EmojiText } from "@/ui/EmojiPic";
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
  const groups = api.groups(text, segments);
  const rest = (i: number) => groups.slice(i + 1).flatMap((g) => g.parts);
  return (
    <>
      {groups.map((g, i) => {
        const parts = (
          <RubyParts
            parts={g.parts}
            after={closeRun(rest(i))}
            skip={i > 0 ? closeRun(g.parts).length : 0}
          />
        );
        return g.wordId && g.wordId !== zone.skip ? (
          // ちがう ことばに 変わったら 作り直す（押せる 形は 出た ときに 1回 付ける）
          <span
            key={`${i}-${g.wordId}`}
            ref={armGlossWord}
            data-gloss={g.wordId}
            data-easy={g.easy}
          >
            {parts}
          </span>
        ) : (
          <Fragment key={i}>{parts}</Fragment>
        );
      })}
    </>
  );
}

/**
 * 読み方のデータからふりがなを付けて出す。ことばの 助けに ある ことばは、どの 画面でも 押せる。**ふりがなの HTML を手で書かない**ための入口（AGENTS.md 必ず守るルール2）。
 * 文字の色とふりがなの色はいつもそろう（rt の色は currentColor。src/styles/app.css）。
 */
/**
 * ふりがなが漢字より長いとき（入社式＝にゅうしゃしき など）、ふりがなの字を横に細くして、
 * 漢字の間が広がらない（「入 社 式」にならない）ようにする。字と字は重ねない（2026-12-24。前は字の間をつめて重なっていた）。
 * ふりがなは漢字の半分の大きさ。漢字の幅より すこし（ふりがな 0.7字ぶん）はみ出すのは よい。
 */
const OVER = 0.7;
const THINNEST = 0.72;
function squeeze(base: string, reading: string): React.CSSProperties | undefined {
  const n = [...reading].length;
  const room = [...base].length * 2 + OVER;
  if (n <= room) return undefined;
  const k = Math.max(THINNEST, room / n);
  return { width: `${(n * k).toFixed(2)}em`, transform: `scaleX(${k.toFixed(3)})` };
}

/** ふりがな 1つ。長い ときだけ、細く した 字を 決まった 幅に おさめる。 */
function Reading({ base, reading }: { base: string; reading: string }) {
  const thin = squeeze(base, reading);
  return (
    <rt>
      {thin ? (
        <span className="rt-thin" style={thin}>
          {reading}
        </span>
      ) : (
        reading
      )}
    </rt>
  );
}

/**
 * すぐ あとの ふりがなの 字と 1つに まとめる 所。数字（「50円」）と、ことばの 前の「お・ご」（「お願いします」）。
 * まとめないと、ふりがなの 前で 折れて「50／円です」「お／願いします」に なる。
 */
const HEAD = /(?:[0-9.,]*[0-9]|(?:^|[ \u3000「（])[おご])$/;
const headOf = (text: string) => (HEAD.exec(text)?.[0] ?? "").replace(/^[ \u3000「（]/, "");

/** すぐ 前の 字と 1つに まとめる 所。まとめないと、せまい 枠で「」」「）」「。」が 行の 頭に 落ちる。 */
const CLOSE = /^[」』）】〕、。！？!?…]+/;
/** 文の 中の「字＋閉じ記号」（「した。」の「た。」）。枠より 長い 言葉は どこでも 折れるので、ここも まとめて おく。 */
const KEEP = /([ぁ-ヶー一-龠々〜A-Za-z0-9０-９][」』）】〕、。！？!?…]+)/;
/** 後ろに 閉じ記号を 付ける とき、いっしょに する さいごの 字。 */
const LAST = /[ぁ-ヶー一-龠々〜A-Za-z0-9０-９][」』）】〕、。！？!?…]*$/;
const closeOf = (seg: RubySegment | undefined) =>
  !seg || seg.reading ? "" : (CLOSE.exec(seg.text)?.[0] ?? "");
/** はじめに つづく 閉じ記号の 全部（「。」」の ように 断片が 1字ずつ 分かれて いても、つなげて 返す）。 */
function closeRun(parts: readonly RubySegment[]): string {
  let run = "";
  for (const seg of parts) {
    const close = closeOf(seg);
    run += close;
    if (!close || close.length < seg.text.length) break;
  }
  return run;
}

/** ふりがなの 無い 断片。「字＋閉じ記号」は 折れない 形で 出す。 */
function Plain({ text }: { text: string }) {
  if (!KEEP.test(text)) return <EmojiText text={text} />;
  return text.split(KEEP).map((t, i) =>
    i % 2 ? (
      <span key={i} className="whitespace-nowrap">
        {t}
      </span>
    ) : (
      t && <EmojiText key={i} text={t} />
    ),
  );
}

/**
 * ふりがなの 断片を 出す（<ruby> を 組み立てるのは ここだけ）。
 * after＝すぐ 後ろに 付ける 閉じかっこ・句読点、skip＝はじめの 断片（たち）で 前の ことばに わたした 字の 数。
 */
export function RubyParts({
  parts,
  after = "",
  skip = 0,
}: {
  parts: readonly RubySegment[];
  after?: string;
  skip?: number;
}) {
  const joinOf = (i: number) => {
    const seg = parts[i];
    if (!seg || seg.reading || !parts[i + 1]?.reading) return "";
    return headOf(seg.text);
  };
  /** i番目の 後ろに 付ける 字。後ろの 断片が ぜんぶ 閉じ記号なら、after も つなげる。 */
  const endOf = (i: number) => {
    const next = parts.slice(i + 1);
    const run = closeRun(next);
    return run.length === next.reduce((n, seg) => n + seg.text.length, 0) ? run + after : run;
  };
  return (
    <>
      {parts.map((seg, i) => {
        const cut = i > 0 ? closeOf(seg).length : skip;
        // 閉じ記号だけの 断片は、もう 前の 字に 付いて いる
        if (cut > 0 && cut >= seg.text.length) return null;
        const end = endOf(i);
        // 字と 1つに まとめるが、ことばの 点線は 引かない（inline-block）
        const tail = end && <span className="inline-block">{end}</span>;
        if (!seg.reading) {
          const text = seg.text.slice(cut, seg.text.length - joinOf(i).length);
          const last = end ? (LAST.exec(text)?.[0] ?? "") : "";
          return (
            <span key={i}>
              <Plain text={text.slice(0, text.length - last.length)} />
              {last ? (
                <span className="whitespace-nowrap">
                  {last}
                  {tail}
                </span>
              ) : (
                tail
              )}
            </span>
          );
        }
        const ruby = (
          <ruby key={i}>
            {seg.text}
            <Reading base={seg.text} reading={seg.reading} />
          </ruby>
        );
        const head = joinOf(i - 1);
        return head || tail ? (
          <span key={i} className="whitespace-nowrap">
            {head}
            {ruby}
            {tail}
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

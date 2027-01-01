import { useEffect, useMemo, useRef, useState } from "react";
import type { TypeWord } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { acceptsKey, typingKana, typingView } from "@/lib/junbi/typing";
import { speakJa } from "@/lib/speak";
import { kanaOf } from "@/lib/text/furigana";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { Keyboard } from "@/ui/junbi/Keyboard";
import { useKeys } from "@/ui/junbi/keys";

/** 光が 無い ときも、これだけ 手が 止まったら つぎの キーが 光る（ミリ秒）。 */
const STUCK_MS = 4500;

export interface TypeTally {
  ok: number;
  ng: number;
  ms: number;
  kana: number;
}

/** 打つ かな（教材に kana が あれば それ。無ければ ふりがなの データから）。 */
export const kanaFor = (w: Pick<TypeWord, "text" | "kana">): string =>
  typingKana(w.kana ?? kanaOf(w.text, FURIGANA) ?? w.text);

/**
 * 1つの 言葉を ローマ字で 打つ（あかさたな・例外・腕だめし・仕事の 文で 同じ 物を 使う）。
 * かなは 打った 所から 色が つき、下に 打った ローマ字が 出る。ちがう キーは 入らない（消す 手間が 無い）。
 */
export function TypeWordBox({
  word,
  guide,
  onDone,
  keys,
  speak = true,
  compact = false,
}: {
  word: TypeWord;
  /** つぎの キーを はじめから 光らせる（無ければ 手が 止まった ときだけ）。 */
  guide: boolean;
  onDone: (tally: TypeTally) => void;
  keys?: ReadonlySet<string>;
  speak?: boolean;
  compact?: boolean;
}) {
  const kana = useMemo(() => kanaFor(word), [word]);
  const [raw, setRaw] = useState("");
  const [flash, setFlash] = useState<{ key: string; ok: boolean; n: number } | null>(null);
  /** 手が 止まった 時の 打ちかけ（打つと 変わるので、光は 自分で 消える）。 */
  const [stuckAt, setStuckAt] = useState<string | null>(null);
  const now = `${raw}/${flash?.n ?? 0}`;
  const stuck = stuckAt === now;
  const tally = useRef({ ok: 0, ng: 0, from: 0, n: 0 });
  const done = useRef(false);
  const view = typingView(kana, raw);

  useEffect(() => {
    if (speak) speakJa(word.text, { localOnly: true });
  }, [word, speak]);

  // 手が 止まったら、つぎの キーを 光らせる
  useEffect(() => {
    const id = window.setTimeout(() => setStuckAt(now), STUCK_MS);
    return () => window.clearTimeout(id);
  }, [now]);

  const press = (k: string) => {
    if (done.current || !/^[a-z'-]$/.test(k)) return;
    const s = tally.current;
    s.from ||= performance.now();
    const ok = acceptsKey(kana, raw, k);
    if (ok) s.ok += 1;
    else s.ng += 1;
    s.n += 1;
    setFlash({ key: k, ok, n: s.n });
    if (!ok) return;
    const next = raw + k;
    setRaw(next);
    if (!typingView(kana, next).done) return;
    done.current = true;
    const result = { ok: s.ok, ng: s.ng, ms: performance.now() - s.from, kana: kana.length };
    window.setTimeout(() => onDone(result), 420);
  };
  useKeys(press);

  const light = guide || stuck;
  return (
    <div
      className="low:flex-row low:gap-3 flex w-full flex-col items-center gap-3"
      data-testid="type-word"
      data-kana={kana}
    >
      <div className="low:flex-1 low:gap-1.5 flex flex-col items-center gap-3">
        {word.en && (
          <div className="flex flex-col items-center gap-0.5 text-center">
            <p
              className={`text-ink flex items-center gap-3 leading-[1.7] font-black ${compact ? "phone:text-2xl text-3xl" : "phone:text-3xl text-4xl sm:text-5xl"}`}
            >
              <span>
                <RubyText text={word.text} />
              </span>
              <SpeakButton text={word.text} variant="icon" localOnly testid="type-speak" />
            </p>
            <p lang="en" className="text-cocoa text-base font-bold">
              {word.en}
            </p>
          </div>
        )}
        <div
          key={flash?.ok === false ? `ng${flash.n}` : "ok"}
          className={`low:pt-1 low:pb-0.5 rounded-[1.2rem] bg-white px-5 pt-2 pb-1.5 text-center shadow-[var(--lift-s)] ${flash?.ok === false ? "type-shake" : ""}`}
        >
          <p
            className="type-kana phone:text-2xl text-3xl leading-snug font-black tracking-wider"
            lang="ja"
          >
            {[...kana].map((c, i) => (
              <b key={i} data-done={i < view.kanaDone || undefined}>
                {c}
              </b>
            ))}
          </p>
          <p
            className="type-romaji text-xl font-bold"
            data-testid="type-raw"
            data-next={view.next ?? ""}
          >
            <span className="text-[#11767a]">{raw}</span>
            <span className={light ? "text-[#a89c92]" : "text-transparent"}>
              {light ? view.guide.slice(raw.length) : "_"}
            </span>
          </p>
        </div>
      </div>
      <Keyboard
        next={light ? view.next : null}
        onKey={press}
        keys={keys}
        flash={flash}
        numbers={/ー/.test(kana)}
      />
    </div>
  );
}

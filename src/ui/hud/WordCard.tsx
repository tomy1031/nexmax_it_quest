import { useEffect, useRef, useState } from "react";
import type { WordEntry } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { kanaOf } from "@/lib/text/furigana";
import { WORD_RUNGS, wordById } from "@/lib/words";
import { playActions, usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { IconClose } from "@/ui/icons";

/**
 * ことばの カード（docs/design/04_ことばと読む補助.md §3）。文の 中の 点線の ことばを 押すと 出る。
 * 助けは 1段ずつ: 1 読み方 → 2 絵 → 3 やさしい 日本語 → 4 英語。いつも 1 から 始まる。
 * ヒントを 見ても 点は 引かない（何段まで 見たかを ことばノートに 書くだけ）。
 */
export function WordCard() {
  const id = usePlay((s) => s.wordCard);
  const word = id ? wordById(id) : undefined;
  if (!word) return null;
  return <WordCardOverlay key={word.id} word={word} />;
}

function WordCardOverlay({ word }: { word: WordEntry }) {
  const [level, setLevel] = useState(1);
  const ok = useGame((s) => s.words[word.id]?.ok ?? false);
  const counted = useRef(false);

  useEffect(() => {
    // 開いた ときに 1回だけ 数える（開発の 2回 動く 仕組みでも 1回）
    if (counted.current) return;
    counted.current = true;
    useGame.getState().meetWord(word.id, 1);
  }, [word.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") playActions.closeWord();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const more = () => {
    const next = Math.min(WORD_RUNGS, level + 1);
    setLevel(next);
    useGame.getState().seeWordLevel(word.id, next);
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-[60] grid place-items-center bg-[#3b2c23]/50 p-4"
      onClick={(e) => {
        e.stopPropagation();
        playActions.closeWord();
      }}
    >
      <div
        className="glass-light pop text-ink flex max-h-full w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-[28px] p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
        data-testid="word-card"
        data-word={word.id}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between gap-3">
          <Dots level={level} />
          <button
            type="button"
            className="btn btn-ghost px-3"
            onClick={() => playActions.closeWord()}
            data-testid="word-card-close"
          >
            <IconClose className="h-5 w-5" />
            <RubyText text={t("hud.close")} />
          </button>
        </div>
        <WordHints word={word} level={level} ok={ok} />
        <div className="flex justify-center">
          {level < WORD_RUNGS ? (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-8 text-xl"
              onClick={more}
              data-testid="word-card-more"
            >
              💡 <RubyText text={t("word.more")} />
            </button>
          ) : (
            <p className="text-cocoa text-lg font-extrabold" data-testid="word-card-last">
              <RubyText text={t("word.last")} />
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** のこりの ヒントが 見える 点（4つ）。 */
function Dots({ level }: { level: number }) {
  return (
    <span className="flex items-center gap-1.5" aria-hidden>
      {Array.from({ length: WORD_RUNGS }, (_, i) => (
        <span
          key={i}
          className={`h-3 w-3 rounded-full border-2 ${i < level ? "border-[#c47a14] bg-[#c47a14]" : "border-[#d8c3a0] bg-white"}`}
        />
      ))}
    </span>
  );
}

/**
 * 助けの 段（カードと ことばノートで 同じ 物を 使う）。level までの 段を 出す。
 * ことばノートでは level を 4 に して、全部の 段を 出す。
 */
export function WordHints({ word, level, ok }: { word: WordEntry; level: number; ok?: boolean }) {
  const canSpeak = useCanSpeak();
  const kana = kanaOf(word.word, FURIGANA);
  return (
    <div className="flex flex-col gap-2.5">
      <section className="flex flex-col items-center gap-1 text-center" data-testid="word-rung-1">
        <RungLabel text={t("word.rungReading")} />
        <p className="text-5xl leading-[1.8] font-extrabold">
          <RubyText text={word.word} />
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {kana && kana !== word.word && (
            <span className="text-cocoa text-2xl font-bold tracking-wide">{kana}</span>
          )}
          {canSpeak && (
            <button
              type="button"
              className="btn btn-sky px-4 py-1.5"
              onClick={() => speakJa(word.word)}
              data-testid="word-card-speak"
            >
              🔊 <RubyText text={t("hud.speak")} />
            </button>
          )}
        </div>
        {ok && (
          <p
            className="flex items-center gap-1.5 rounded-full bg-[#8f6626] px-3 py-1 text-sm font-extrabold text-white"
            data-testid="word-card-star"
          >
            <span aria-hidden>★</span>
            <RubyText text={t("word.starred")} />
          </p>
        )}
      </section>
      {level >= 2 && (
        <Rung n={2} label={t("word.rungIcon")}>
          <span className="text-6xl leading-none" aria-hidden>
            {word.icon}
          </span>
        </Rung>
      )}
      {level >= 3 && (
        <Rung n={3} label={t("word.rungEasy")}>
          <p className="text-xl leading-[2.1] font-bold sm:text-2xl">
            <RubyText text={word.easy} />
          </p>
        </Rung>
      )}
      {level >= 4 && (
        <Rung n={4} label={t("word.rungEn")}>
          <p lang="en" className="text-2xl font-extrabold">
            {word.en}
          </p>
          {word.km && (
            <p className="flex flex-wrap items-center justify-center gap-2 text-xl font-bold">
              <RungLabel text={t("word.rungKm")} />
              <span lang="km">{word.km}</span>
            </p>
          )}
        </Rung>
      )}
    </div>
  );
}

function Rung({ n, label, children }: { n: number; label: string; children: React.ReactNode }) {
  return (
    <section
      className="cream-box pop flex flex-col items-center gap-1.5 rounded-2xl px-4 py-2.5 text-center"
      data-testid={`word-rung-${n}`}
    >
      <RungLabel text={label} />
      {children}
    </section>
  );
}

function RungLabel({ text }: { text: string }) {
  return (
    <span className="rounded-full bg-[#6e5648] px-3 py-0.5 text-xs font-extrabold text-white">
      <RubyText text={text} />
    </span>
  );
}

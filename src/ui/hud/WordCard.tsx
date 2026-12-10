import { useEffect, useRef } from "react";
import type { WordEntry } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { kanaOf } from "@/lib/text/furigana";
import { wordById } from "@/lib/words";
import { playActions, usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { IconClose } from "@/ui/icons";

const BASE = import.meta.env.BASE_URL;

/**
 * ことばの カード（docs/design/04_ことばと読む補助.md §3）。文の 中の 点線の ことばを 押すと 出る。
 * 1回 押すと、絵・読み方・やさしい 日本語・英語が 全部 出る（tomy さん 2026-12-08「小出しは めんどくさいだけ」）。
 * 下の「知って いる」「知らない」を 押すと、ことばノート（自分の 辞書）に 印が 付いて 閉じる。点は 引かない。
 */
export function WordCard() {
  const id = usePlay((s) => s.wordCard);
  const word = id ? wordById(id) : undefined;
  if (!word) return null;
  return <WordCardOverlay key={word.id} word={word} />;
}

function WordCardOverlay({ word }: { word: WordEntry }) {
  const note = useGame((s) => s.words[word.id]);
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

  const mark = (know: boolean) => {
    useGame.getState().markWord(word.id, know);
    playActions.closeWord();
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
        className="glass-rainbow pop text-ink relative mt-6 flex max-h-[88vh] w-full max-w-xl flex-col gap-3 overflow-visible rounded-[30px] px-5 pt-10 pb-5"
        onClick={(e) => e.stopPropagation()}
        data-testid="word-card"
        data-word={word.id}
        role="dialog"
        aria-modal="true"
      >
        {/* 上部中央：nanobanana 3 の 青いリボンバナー */}
        <div className="pointer-events-none absolute -top-9 left-1/2 flex -translate-x-1/2 items-center justify-center">
          <img
            src={`${BASE}img/ui/ribbon-blue.webp`}
            alt=""
            className="h-18 w-auto max-w-[270px] drop-shadow-[0_6px_10px_rgba(25,121,200,0.28)]"
          />
          <span className="absolute -mt-1 text-base font-extrabold text-white drop-shadow-[0_2px_3px_rgba(14,74,128,0.55)]">
            <RubyText text={t("word.cardTitle")} />
          </span>
        </div>
        <button
          type="button"
          className="btn btn-ghost absolute -top-3.5 -right-2.5 rounded-full px-3.5 py-1 text-sm"
          onClick={() => playActions.closeWord()}
          data-testid="word-card-close"
        >
          <IconClose className="h-4 w-4" />
          <RubyText text={t("hud.close")} />
        </button>
        <div className="pretty-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          <WordHints word={word} ok={note?.ok} />
          <KnowButtons know={note?.know} onMark={mark} />
        </div>
      </div>
    </div>
  );
}

/** 「知って いる」「知らない」の 2つの ボタン（押した 方に 印）。 */
export function KnowButtons({ know, onMark }: { know?: boolean; onMark: (know: boolean) => void }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <p className="text-cocoa text-base font-extrabold">
        <RubyText text={t("word.askKnow")} />
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          className={`btn btn-primary min-h-14 flex-col gap-0 px-6 text-xl ${know === true ? "ring-4 ring-[#f2c14e]" : ""}`}
          onClick={() => onMark(true)}
          aria-pressed={know === true}
          data-testid="word-card-know"
        >
          <span>
            😀 <RubyText text={t("word.know")} />
          </span>
          <span lang="en" className="text-xs font-bold">
            I know
          </span>
        </button>
        <button
          type="button"
          className={`btn btn-sub min-h-14 flex-col gap-0 px-6 text-xl ${know === false ? "ring-4 ring-[#f2c14e]" : ""}`}
          onClick={() => onMark(false)}
          aria-pressed={know === false}
          data-testid="word-card-dontknow"
        >
          <span>
            🤔 <RubyText text={t("word.dontKnow")} />
          </span>
          <span lang="en" className="text-xs font-bold">
            {"I didn't know"}
          </span>
        </button>
      </div>
    </div>
  );
}

/** ことばの 絵（Codex で 作った 絵。無ければ 絵文字）。 */
export function WordPicture({ word, size }: { word: WordEntry; size: "lg" | "md" | "sm" }) {
  const box =
    size === "lg" ? "h-56 w-56 sm:h-64 sm:w-64" : size === "md" ? "h-28 w-28" : "h-11 w-11";
  const emoji = size === "lg" ? "text-8xl" : size === "md" ? "text-6xl" : "text-3xl";
  if (word.img) {
    return (
      <img
        src={`${BASE}img/words/${word.img}`}
        alt=""
        className={`${box} shrink-0 rounded-2xl border-2 border-[#e6d4b3] bg-white object-cover`}
        loading="lazy"
        data-testid="word-picture"
      />
    );
  }
  return (
    <span className={`${emoji} leading-none`} aria-hidden>
      {word.icon}
    </span>
  );
}

/**
 * ことばの 助け（カードと ことばノートで 同じ 物を 使う）。絵 → ことば → やさしい 日本語 → 英語を 1度に 出す。
 * 文の 全訳は 出さない（その ことばだけ）。
 */
export function WordHints({ word, ok }: { word: WordEntry; ok?: boolean }) {
  const canSpeak = useCanSpeak();
  const kana = kanaOf(word.word, FURIGANA);
  return (
    <div className="flex flex-col items-center gap-2.5 text-center">
      <WordPicture word={word} size="lg" />
      <section className="flex flex-col items-center gap-1" data-testid="word-reading">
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
      <section
        className="cream-box flex w-full flex-col items-center gap-1 rounded-2xl px-4 py-2.5"
        data-testid="word-meaning"
      >
        <p className="text-xl leading-[2.1] font-bold sm:text-2xl" data-testid="word-easy">
          <RubyText text={word.easy} />
        </p>
        <p lang="en" className="text-cocoa text-xl font-extrabold" data-testid="word-en">
          {word.en}
        </p>
        {word.km && (
          <p lang="km" className="text-cocoa text-xl font-bold">
            {word.km}
          </p>
        )}
      </section>
    </div>
  );
}

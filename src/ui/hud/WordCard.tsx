import { useEffect, useId, useRef, useState } from "react";
import type { WordEntry } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { jlptBadgeColor, kindBadgeColor, kindIcon } from "@/lib/grammar";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { kanaOf } from "@/lib/text/furigana";
import { wordById } from "@/lib/words";
import { playActions, usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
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
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    // 開いた ときに 1回だけ 数える（開発の 2回 動く 仕組みでも 1回）
    if (counted.current) return;
    counted.current = true;
    useGame.getState().meetWord(word.id, 1);
  }, [word.id]);

  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") playActions.closeWord();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);

  const mark = (know: boolean) => {
    useGame.getState().markWord(word.id, know);
    playActions.closeWord();
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-[60] grid place-items-center bg-[#e3f4ff]/80 p-4"
      onClick={(e) => {
        e.stopPropagation();
        playActions.closeWord();
      }}
    >
      <div
        className="pop text-ink relative mt-6 flex max-h-[90vh] w-full max-w-[560px] flex-col overflow-visible rounded-[32px] border-[5px] border-transparent px-6 pt-11 pb-5 shadow-[0_18px_42px_rgba(74,98,132,0.22)] sm:px-7"
        style={{
          background:
            "linear-gradient(180deg,#fffef9 0%,#fff9ee 100%) padding-box, linear-gradient(135deg,#ffc4de 0%,#ffe5a8 28%,#b2f0d4 58%,#a9dbff 80%,#d9bfff 100%) border-box",
        }}
        onClick={(e) => e.stopPropagation()}
        data-testid="word-card"
        data-word={word.id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        {/* 上部中央：鮮やかな青いリボン（アーチの中央に白文字をぴったり配置） */}
        <div className="pointer-events-none absolute -top-10 left-1/2 flex -translate-x-1/2 items-center justify-center">
          <img
            src={`${BASE}img/ui/ribbon-blue.webp`}
            alt=""
            className="h-20 w-auto max-w-[290px] drop-shadow-[0_6px_12px_rgba(25,121,200,0.28)]"
          />
          <span
            id={titleId}
            className="absolute top-[16px] text-[17px] leading-tight font-black tracking-wide whitespace-nowrap text-white [text-shadow:0_2px_4px_rgba(14,74,128,0.55)]"
          >
            <RubyText text={t("word.cardTitle")} />
          </span>
        </div>
        {/* 右上：メニューと揃えた まるいコーラルピンク×ボタン */}
        <button
          ref={closeRef}
          type="button"
          className="btn absolute -top-4 -right-4 z-10 grid h-11 w-11 place-items-center rounded-full border-[3px] border-[#ffd8de] bg-[linear-gradient(180deg,#ff9ca8,#ef6c7e)] p-0 text-white shadow-[inset_0_2px_4px_rgba(255,255,255,0.6),0_5px_12px_rgba(232,102,122,0.34)] hover:brightness-105"
          onClick={() => playActions.closeWord()}
          aria-label={t("hud.close")}
          title={t("hud.close")}
          data-testid="word-card-close"
        >
          <IconClose className="h-5 w-5" />
        </button>
        <div className="pretty-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-1 pb-3">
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
    <div className="flex flex-col items-center gap-2 pt-0.5 pb-1">
      <div className="flex flex-col items-center">
        <p className="text-cocoa text-sm font-extrabold sm:text-base">
          <RubyText text={t("word.askKnow")} />
        </p>
        <p lang="en" className="text-cocoa/80 text-xs font-bold">
          Did you know this word?
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3.5">
        <button
          type="button"
          className={`btn btn-primary min-w-[168px] flex-col gap-0 rounded-[22px] px-6 py-2 text-lg leading-snug ${know === true ? "ring-4 ring-[#f2c14e]" : ""}`}
          onClick={() => onMark(true)}
          aria-pressed={know === true}
          data-testid="word-card-know"
        >
          <span>
            😀 <RubyText text={t("word.know")} />
          </span>
          <span lang="en" className="text-xs font-bold opacity-95">
            I know
          </span>
        </button>
        <button
          type="button"
          className={`btn btn-sub min-w-[168px] flex-col gap-0 rounded-[22px] px-6 py-2 text-lg leading-snug ${know === false ? "ring-4 ring-[#f2c14e]" : ""}`}
          onClick={() => onMark(false)}
          aria-pressed={know === false}
          data-testid="word-card-dontknow"
        >
          <span>
            🤔 <RubyText text={t("word.dontKnow")} />
          </span>
          <span lang="en" className="text-xs font-bold opacity-95">
            {"I didn't know"}
          </span>
        </button>
      </div>
    </div>
  );
}

/** ことばの 絵（絵本風の 絵。無ければ 絵文字）。 */
export function WordPicture({ word, size }: { word: WordEntry; size: "lg" | "md" | "sm" }) {
  const box =
    size === "lg" ? "h-32 w-32 sm:h-36 sm:w-36" : size === "md" ? "h-28 w-28" : "h-11 w-11";
  const emoji = size === "lg" ? "text-7xl" : size === "md" ? "text-6xl" : "text-3xl";
  if (word.img) {
    return (
      <img
        src={`${BASE}img/words/${word.img}`}
        alt=""
        className={`${box} shrink-0 rounded-[20px] border-2 border-[#e6d4b3] bg-white object-cover shadow-xs`}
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
 * ことばの 助け（カードと ことばノートで 同じ 物を 使う）。
 * 絵 → ことば＋JLPTレベル・カテゴリ・みんなの日本語の課 → やさしい 日本語＋英語（横並び） → 使われた文・例文（押したときだけ英語訳）。
 */
export function WordHints({ word, ok }: { word: WordEntry; ok?: boolean }) {
  const canSpeak = useCanSpeak();
  const kana = kanaOf(word.word, FURIGANA);
  const [openUsedId, setOpenUsedId] = useState<string | null>(null);
  const [openExampleId, setOpenExampleId] = useState<string | null>(null);
  const showUsedEn = openUsedId === word.id;
  const showExampleEn = openExampleId === word.id;

  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <WordPicture word={word} size="lg" />
      <section className="flex flex-col items-center gap-1" data-testid="word-reading">
        <p className="text-4xl leading-[1.45] font-black">
          <RubyText text={word.word} />
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {kana && kana !== word.word && (
            <span className="text-cocoa text-xl font-bold tracking-wide">{kana}</span>
          )}
          {canSpeak && (
            <button
              type="button"
              className="btn btn-sky rounded-full px-4 pt-2 pb-1.5 text-sm leading-snug"
              onClick={() => speakJa(word.word)}
              data-testid="word-card-speak"
            >
              🔊 <RubyText text={t("hud.speak")} />
            </button>
          )}
        </div>
        {/* JLPT レベル・カテゴリ（IT用語／ビジネス用語／日本の生活）・みんなの日本語の課 */}
        <div
          className="mt-1 flex flex-wrap items-center justify-center gap-1.5"
          data-testid="word-meta"
        >
          {word.jlpt && (
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs leading-none font-black text-white shadow-2xs ${jlptBadgeColor(word.jlpt)}`}
              data-testid="word-jlpt"
            >
              JLPT {word.jlpt}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 pt-2 pb-1 text-xs leading-snug font-extrabold text-white shadow-2xs ${kindBadgeColor(word.kind)}`}
            data-testid="word-kind"
          >
            <span aria-hidden>{kindIcon(word.kind)}</span>
            <RubyText text={t(`word.kind.${word.kind}` as UiKey)} />
          </span>
          {word.minna && (
            <span
              className="inline-flex items-center rounded-full bg-[#5c463a] px-3 pt-2 pb-1 text-xs leading-snug font-extrabold text-white shadow-2xs"
              data-testid="word-minna"
            >
              <RubyText text={t("word.minna", { n: word.minna })} />
            </span>
          )}
          {ok && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-[#8f6626] px-3 pt-2 pb-1 text-xs leading-snug font-extrabold text-white shadow-2xs"
              data-testid="word-card-star"
            >
              <span aria-hidden>★</span>
              <RubyText text={t("word.starred")} />
            </span>
          )}
        </div>
      </section>
      <section
        className="cream-box flex w-full flex-col items-center gap-1 rounded-[20px] px-4 py-2.5"
        data-testid="word-meaning"
      >
        <div className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
          <p className="text-lg leading-[1.85] font-bold sm:text-xl" data-testid="word-easy">
            <RubyText text={word.easy} />
          </p>
          <span
            lang="en"
            className="rounded-full bg-[#5c463a] px-3 py-0.5 text-sm font-extrabold text-white sm:text-base"
            data-testid="word-en"
          >
            {word.en}
          </span>
        </div>
        {word.km && (
          <p lang="km" className="text-cocoa text-base font-bold">
            {word.km}
          </p>
        )}
      </section>
      {(word.used || word.example) && (
        <section
          className="flex w-full flex-col gap-2 rounded-[20px] border-2 border-[#e6d4b3] bg-white/95 px-4 py-3 text-left"
          data-testid="word-examples"
        >
          {word.used && (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-baseline gap-1 rounded-full bg-[#235d6e] px-2.5 pt-2 pb-0.5 text-[11px] leading-snug font-extrabold text-white">
                    <RubyText text={t("word.used")} />
                    <span lang="en" className="text-[10px] font-bold opacity-90">
                      Used in
                    </span>
                  </span>
                  <span className="inline-block rounded-full bg-[#6e5648] px-2.5 pt-2 pb-0.5 text-[11px] leading-snug font-extrabold text-white">
                    <RubyText text={word.used.where} />
                  </span>
                </div>
                <p className="text-ink text-base leading-[2.05] font-bold">
                  <RubyText text={word.used.text} />
                </p>
                {word.used.en && (
                  <div className="mt-1 flex flex-col items-start gap-1">
                    <button
                      type="button"
                      className="rounded-full bg-[#5c463a] px-2.5 pt-1.5 pb-1 text-xs leading-snug font-extrabold text-white hover:brightness-110"
                      onClick={() => setOpenUsedId(showUsedEn ? null : word.id)}
                      aria-expanded={showUsedEn}
                      data-testid="word-used-en-btn"
                    >
                      <RubyText text={t(showUsedEn ? "word.hideEn" : "word.showEn")} />{" "}
                      <span lang="en" className="text-[11px] opacity-90">
                        (English)
                      </span>
                    </button>
                    {showUsedEn && (
                      <p
                        lang="en"
                        className="text-cocoa text-sm font-bold"
                        data-testid="word-used-en"
                      >
                        {word.used.en}
                      </p>
                    )}
                  </div>
                )}
              </div>
              <SpeakButton text={word.used.text} who="nexmax" variant="icon" />
            </div>
          )}
          {word.example && (
            <div
              className={`flex items-start justify-between gap-2 ${word.used ? "border-t border-[#f0e3ca] pt-2" : ""}`}
            >
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-baseline gap-1 rounded-full bg-[#1f8a5e] px-2.5 pt-2 pb-0.5 text-[11px] leading-snug font-extrabold text-white">
                    <RubyText text={t("word.example")} />
                    <span lang="en" className="text-[10px] font-bold opacity-90">
                      Example
                    </span>
                  </span>
                </div>
                <p className="text-ink text-base leading-[2.05] font-bold">
                  <RubyText text={word.example} />
                </p>
                {word.exampleEn && (
                  <div className="mt-1 flex flex-col items-start gap-1">
                    <button
                      type="button"
                      className="rounded-full bg-[#5c463a] px-2.5 pt-1.5 pb-1 text-xs leading-snug font-extrabold text-white hover:brightness-110"
                      onClick={() => setOpenExampleId(showExampleEn ? null : word.id)}
                      aria-expanded={showExampleEn}
                      data-testid="word-example-en-btn"
                    >
                      <RubyText text={t(showExampleEn ? "word.hideEn" : "word.showEn")} />{" "}
                      <span lang="en" className="text-[11px] opacity-90">
                        (English)
                      </span>
                    </button>
                    {showExampleEn && (
                      <p
                        lang="en"
                        className="text-cocoa text-sm font-bold"
                        data-testid="word-example-en"
                      >
                        {word.exampleEn}
                      </p>
                    )}
                  </div>
                )}
              </div>
              <SpeakButton text={word.example} who="nexmax" variant="icon" />
            </div>
          )}
        </section>
      )}
    </div>
  );
}

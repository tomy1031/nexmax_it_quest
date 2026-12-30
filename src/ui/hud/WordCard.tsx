import { useEffect, useId, useRef, useState } from "react";
import type { WordEntry } from "@/content/schema";
import { jlptBadgeColor, kindBadgeColor, kindIcon } from "@/lib/grammar";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { wordById } from "@/lib/words";
import { playActions, usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiText } from "@/ui/EmojiPic";
import { GlossOff } from "@/ui/GlossOff";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { IconClose } from "@/ui/icons";

const BASE = import.meta.env.BASE_URL;

/**
 * ことばの カード（docs/design/04_ことばと読む補助.md §3・§16）。文の 中の 点線の ことばを 押すと 出る。
 * どの 画面の 上にも 出る（App の WordCardHost が 置く）。開いて いる 間の キーは src/ui/gloss-events.ts が 止める。
 * 中の 文の ほかの ことばを 押すと、その ことばの カードに 入れかわる。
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
    return () => {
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
      className="veil pointer-events-auto fixed inset-0 z-[900] grid place-items-center p-4 select-none print:hidden"
      onClick={(e) => {
        e.stopPropagation();
        playActions.closeWord();
      }}
    >
      <div
        className="glass-rainbow pop text-ink phone:max-h-[calc(var(--app-h)-3.5rem)] low:max-h-[calc(var(--app-h)-2.75rem)] low:pt-6 low:pb-2 phone:px-3 relative mt-4 flex max-h-[90vh] w-full max-w-[860px] flex-col overflow-visible rounded-[var(--r-card)] px-4 pt-9 pb-4 sm:px-6"
        onClick={(e) => e.stopPropagation()}
        data-testid="word-card"
        data-word={word.id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <span
          id={titleId}
          className="name-tag absolute -top-5 left-8 max-w-[calc(100%-6rem)] bg-[var(--c-teal)] text-lg whitespace-nowrap"
        >
          <GlossOff>
            <RubyText text={t("word.cardTitle")} />
          </GlossOff>
        </span>
        <button
          ref={closeRef}
          type="button"
          className="close-round phone:-right-1.5 narrow:right-0 absolute -top-4 -right-4 z-10"
          onClick={() => playActions.closeWord()}
          aria-label={t("hud.close")}
          title={t("hud.close")}
          data-testid="word-card-close"
        >
          <IconClose className="h-5 w-5" />
        </button>
        <div className="pretty-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 pt-1 pb-4">
          <WordHints word={word} ok={note?.ok} />
        </div>
        <KnowButtons know={note?.know} onMark={mark} />
      </div>
    </div>
  );
}

/** 「知って いる」「知らない」の 2つの ボタン（押した 方に 印）。 */
export function KnowButtons({ know, onMark }: { know?: boolean; onMark: (know: boolean) => void }) {
  return (
    <div className="low:flex-nowrap low:gap-x-3 low:[&_.btn]:py-1 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-0.5 pb-1">
      <div className="flex flex-col items-center">
        <p className="text-cocoa text-sm font-extrabold sm:text-base">
          <RubyText text={t("word.askKnow")} />
        </p>
        <p lang="en" className="text-cocoa/80 text-xs font-bold">
          Did you know this word?
        </p>
      </div>
      <div className="phone:min-w-[17rem] phone:flex-1 phone:flex-nowrap phone:gap-2.5 flex flex-wrap justify-center gap-4">
        <button
          type="button"
          className={`btn btn-primary phone:min-w-0 phone:flex-1 phone:px-2 phone:text-lg narrow:text-base phone:whitespace-nowrap min-w-[190px] flex-col gap-0 rounded-[1.4rem] px-5 pt-2.5 pb-1.5 text-xl leading-snug ${know === true ? "outline-4 outline-offset-2 outline-[#f2c14e]" : ""}`}
          onClick={() => onMark(true)}
          aria-pressed={know === true}
          data-testid="word-card-know"
        >
          <span className="inline-flex items-center gap-1.5">
            <BtnIcon name="smile" className="narrow:-ml-1 ml-0" />
            <RubyText text={t("word.know")} />
          </span>
          <span lang="en" className="text-xs font-bold opacity-95">
            I know
          </span>
        </button>
        <button
          type="button"
          className={`btn btn-sub phone:min-w-0 phone:flex-1 phone:px-2 phone:text-lg narrow:text-base phone:whitespace-nowrap min-w-[190px] flex-col gap-0 rounded-[1.4rem] px-5 pt-2.5 pb-1.5 text-xl leading-snug ${know === false ? "outline-4 outline-offset-2 outline-[#f2c14e]" : ""}`}
          onClick={() => onMark(false)}
          aria-pressed={know === false}
          data-testid="word-card-dontknow"
        >
          <span className="inline-flex items-center gap-1.5">
            <BtnIcon name="question" className="narrow:-ml-1 ml-0" />
            <RubyText text={t("word.dontKnow")} />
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
    size === "lg" ? "h-44 w-44 sm:h-52 sm:w-52" : size === "md" ? "h-28 w-28" : "h-16 w-16";
  const emoji = size === "lg" ? "text-8xl" : size === "md" ? "text-6xl" : "text-4xl";
  if (word.img) {
    return (
      <img
        src={`${BASE}img/words/${word.img}`}
        alt=""
        className={`${box} shrink-0 rounded-[1.1rem] border-[3px] border-white bg-white object-cover shadow-[var(--lift-s)]`}
        loading="lazy"
        data-testid="word-picture"
      />
    );
  }
  return (
    <span
      className={`${box} grid shrink-0 place-items-center rounded-[1.1rem] border-[3px] border-white bg-[#eaf6f1] leading-none shadow-[var(--lift-s)] ${emoji}`}
      aria-hidden
    >
      <EmojiText text={word.icon ?? ""} />
    </span>
  );
}

/**
 * ことばの 助け（カードと ことばノートで 同じ 物を 使う）。
 * 絵 → ことば＋英語（横並び）・聞くボタン・JLPTレベル・カテゴリ・みんなの日本語の課 → やさしい 日本語 → 使われた文・例文（押したときだけ英語訳）。
 */
export function WordHints({ word, ok }: { word: WordEntry; ok?: boolean }) {
  // 見出しの ことば 自身は 押しても 同じ カードなので、点線を 付けない
  return (
    <GlossOff word={word.id}>
      <WordHintsBody word={word} ok={ok} />
    </GlossOff>
  );
}

function WordHintsBody({ word, ok }: { word: WordEntry; ok?: boolean }) {
  const canSpeak = useCanSpeak();
  const [openUsedId, setOpenUsedId] = useState<string | null>(null);
  const [openExampleId, setOpenExampleId] = useState<string | null>(null);
  const showUsedEn = openUsedId === word.id;
  const showExampleEn = openExampleId === word.id;

  return (
    <div className="low:grid low:grid-cols-[auto_minmax(0,1fr)] low:gap-x-4 low:gap-y-1.5 low:text-left low:items-start flex flex-col items-center gap-x-6 gap-y-3 text-center sm:grid sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-start sm:text-left">
      <div className="low:row-span-3 low:[&>*]:h-[min(11rem,38vh)] low:[&>*]:w-[min(11rem,38vh)] flex justify-center sm:row-span-3 sm:[&>*]:h-56 sm:[&>*]:w-56">
        <WordPicture word={word} size="lg" />
      </div>
      <section
        className="low:items-start flex flex-col items-center gap-1.5 sm:items-start"
        data-testid="word-reading"
      >
        <div className="low:justify-start flex flex-wrap items-baseline justify-center gap-x-4 gap-y-1 sm:justify-start">
          <p className="text-5xl leading-[1.5] font-black">
            <RubyText text={word.word} />
          </p>
          <span
            lang="en"
            className="text-xl font-extrabold text-[#8a5a34] sm:text-2xl"
            data-testid="word-en"
          >
            {word.en}
          </span>
        </div>
        {canSpeak && (
          <button
            type="button"
            className="btn btn-sub rounded-full px-5 pt-2 pb-1.5 text-base leading-snug"
            onClick={() => speakJa(word.word)}
            data-testid="word-card-speak"
          >
            <BtnIcon name="speaker" />
            <RubyText text={t("hud.speak")} />
          </button>
        )}
        {/* JLPT レベル・カテゴリ（IT用語／ビジネス用語／日本の生活）・みんなの日本語の課 */}
        <div
          className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start"
          data-testid="word-meta"
        >
          {word.jlpt && (
            <span className={`tag ${jlptBadgeColor(word.jlpt)}`} data-testid="word-jlpt">
              JLPT {word.jlpt}
            </span>
          )}
          <span className={`tag gap-1 ${kindBadgeColor(word.kind)}`} data-testid="word-kind">
            <span
              aria-hidden
              className="-my-1 -ml-1.5 grid h-6 w-6 place-items-center rounded-full bg-white text-base"
            >
              <EmojiText text={kindIcon(word.kind)} />
            </span>
            <RubyText text={t(`word.kind.${word.kind}` as UiKey)} />
          </span>
          {word.minna && (
            <span className="tag bg-[#6e5648]" data-testid="word-minna">
              <RubyText text={t("word.minna", { n: word.minna })} />
            </span>
          )}
          {ok && (
            <span className="tag tag-amber gap-1" data-testid="word-card-star">
              <span aria-hidden>★</span>
              <RubyText text={t("word.starred")} />
            </span>
          )}
        </div>
      </section>
      <section
        className="cream-box flex w-full flex-col items-center gap-1 rounded-[var(--r-box)] px-5 pt-3 pb-1.5 sm:items-start"
        data-testid="word-meaning"
      >
        <p className="text-xl leading-[1.85] font-bold" data-testid="word-easy">
          <RubyText text={word.easy} />
        </p>
        {word.km && (
          <p lang="km" className="text-cocoa text-base font-bold">
            {word.km}
          </p>
        )}
      </section>
      {(word.used || word.example) && (
        <section
          className="paper-card flex w-full flex-col gap-2.5 px-5 pt-3.5 pb-3 text-left"
          data-testid="word-examples"
        >
          {word.used && (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <span className="tag tag-teal items-baseline gap-1">
                    <RubyText text={t("word.used")} />
                    <span lang="en" className="text-[10px] font-bold opacity-90">
                      Used in
                    </span>
                  </span>
                  <span className="tag bg-[#6e5648]">
                    <RubyText text={word.used.where} />
                  </span>
                </div>
                <p className="text-ink text-lg leading-[2] font-bold">
                  <RubyText text={word.used.text} />
                </p>
                {word.used.en && (
                  <div className="mt-1 flex flex-col items-start gap-1">
                    <button
                      type="button"
                      className="btn btn-sub min-h-9 rounded-full px-4 pt-2 pb-1 text-xs leading-snug"
                      onClick={() => setOpenUsedId(showUsedEn ? null : word.id)}
                      aria-expanded={showUsedEn}
                      data-testid="word-used-en-btn"
                    >
                      <BtnIcon name="eyes" />
                      <RubyText text={t(showUsedEn ? "word.hideEn" : "word.showEn")} />
                      <span lang="en" className="text-[11px] opacity-90">
                        (English)
                      </span>
                    </button>
                    {showUsedEn && (
                      <p
                        lang="en"
                        className="text-cocoa text-base font-bold"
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
                  <span className="tag tag-green items-baseline gap-1">
                    <RubyText text={t("word.example")} />
                    <span lang="en" className="text-[10px] font-bold opacity-90">
                      Example
                    </span>
                  </span>
                </div>
                <p className="text-ink text-lg leading-[2] font-bold">
                  <RubyText text={word.example} />
                </p>
                {word.exampleEn && (
                  <div className="mt-1 flex flex-col items-start gap-1">
                    <button
                      type="button"
                      className="btn btn-sub min-h-9 rounded-full px-4 pt-2 pb-1 text-xs leading-snug"
                      onClick={() => setOpenExampleId(showExampleEn ? null : word.id)}
                      aria-expanded={showExampleEn}
                      data-testid="word-example-en-btn"
                    >
                      <BtnIcon name="eyes" />
                      <RubyText text={t(showExampleEn ? "word.hideEn" : "word.showEn")} />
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

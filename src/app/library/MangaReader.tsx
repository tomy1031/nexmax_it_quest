import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { BookOpen } from "@/app/library/BookOpen";
import { calmMotion, takeBook } from "@/app/library/book-open";
import { MangaStage } from "@/app/library/MangaStage";
import { LIBRARY_PATH, LIBRARY_SHELVES_PATH } from "@/app/library/paths";
import { DoneMark, R, ReadingsProvider, Zoom } from "@/app/library/parts";
import type { LibraryManga } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { libraryImg, loadManga, startPanel, useLibrary, useLibraryContent } from "@/lib/library";
import { kashiItem } from "@/lib/manga-kashi";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { LoadingScreen } from "@/ui/LoadingMeter";
import { MangaKashi } from "@/ui/manga/MangaKashi";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/**
 * まんがを 読む（/library/manga/:id）。はじめは アニメで 読む 見方（MangaStage。§10）。
 * 「ページ全体を 見る」で、下の 1ページずつ めくる 見方（Reader）に 切りかえる（?view=page でも 開ける）。
 * 本だなから 来た ときは 本が 開く 動き（BookOpen）を 重ねる。
 *
 * ページ全体の 見方: academy の 読み方（manga-slides.tsx）と 同じ く、1コマずつ めくる。
 * 次へ 進むのに 1回 押す ので、その コマの セリフを 読んだ ことに なる。
 * セリフは 絵の 下（PC では 右）に ふりがな つきで 出す（絵の 中の 字は 小さく、ふりがなの 切りかえも 効かない）。
 * めくり方: 「つぎ」「まえ」・← → キー・絵の 左右の 矢印・指で 横に スワイプ。絵を 押すと 大きく なる。
 */
export default function MangaReader({ id }: { id: string }) {
  const manga = useLibraryContent(id, loadManga);
  const [, navigate] = useLocation();
  // 「コマの 言葉を 書く」（?kaku=<content/manga-kashi.json の id>。docs/design/24_レクチャーの時間.md §10）
  const kaku = new URLSearchParams(useSearch()).get("kaku") ?? undefined;
  if (kashiItem(kaku)?.manga === id)
    return (
      <MangaKashi
        key={kaku}
        id={kaku!}
        start="write"
        onDone={() => navigate(`/library/manga/${id}`)}
      />
    );
  if (manga === undefined) return <LoadingScreen />;
  if (manga === null) return <NotFound />;
  return (
    <ReadingsProvider readings={manga.furigana}>
      <Book key={manga.id} manga={manga} />
    </ReadingsProvider>
  );
}

/** 見方の 切りかえと、本が 開く・とじる 動き。しおりは どちらの 見方でも 同じ（ページ 単位）。 */
function Book({ manga }: { manga: LibraryManga }) {
  const [, navigate] = useLocation();
  const search = useSearch();
  const [view, setView] = useState<"anime" | "page">(() =>
    new URLSearchParams(search).get("view") === "page" ? "page" : "anime",
  );
  const count = useMemo(() => manga.pages.reduce((n, p) => n + p.panels.length, 0), [manga.pages]);
  const at = useRef(startPanel(useLibrary.getState().bookmark[manga.id], count));
  const onIndex = useCallback((i: number) => {
    at.current = i;
  }, []);
  const [from] = useState(() => takeBook(manga.id));
  const [opening, setOpening] = useState(() => !calmMotion());
  const [closing, setClosing] = useState(false);
  const firstImage = manga.pages[0]?.panels[0]?.image ?? null;
  // 2D の 本だなから 来た ときは 本だなへ、ほか（3D の 図書館・URL）は ライブラリの 入口へ もどる
  const backTo = from ? LIBRARY_SHELVES_PATH : LIBRARY_PATH;
  const close = useCallback(() => {
    if (calmMotion()) navigate(backTo);
    else setClosing(true);
  }, [navigate, backTo]);

  return (
    <>
      {view === "anime" ? (
        <MangaStage
          manga={manga}
          initial={at.current}
          onIndex={onIndex}
          onPageView={() => setView("page")}
          onBack={close}
        />
      ) : (
        <Reader
          manga={manga}
          initial={at.current}
          onIndex={onIndex}
          onAnime={() => setView("anime")}
        />
      )}
      {opening && (
        <BookOpen
          mode="open"
          title={manga.title}
          own={manga.furigana}
          coverImage={`${BASE}library/covers/${manga.id}.webp`}
          firstImage={firstImage}
          from={from}
          onDone={() => setOpening(false)}
        />
      )}
      {closing && (
        <BookOpen
          mode="close"
          title={manga.title}
          own={manga.furigana}
          coverImage={`${BASE}library/covers/${manga.id}.webp`}
          firstImage={firstImage}
          from={from}
          onDone={() => navigate(backTo)}
        />
      )}
    </>
  );
}

export function NotFound() {
  const [, navigate] = useLocation();
  return (
    <main
      className="bg-pastel-page grid h-full place-items-center p-6"
      data-testid="library-missing"
    >
      <div className="glass-rainbow flex flex-col items-center gap-4 rounded-[28px] px-8 py-6">
        <p className="text-ink text-lg font-extrabold">
          <RubyText text={t("library.notFound")} />
        </p>
        <button type="button" className="btn btn-primary" onClick={() => navigate("/library")}>
          <BtnIcon name="book" />
          <RubyText text={t("library.toShelf")} />
        </button>
      </div>
    </main>
  );
}

/** 話す 人の 札の 色（登場人物の 並びの 順に 配る。濃い 地なので 字と ふりがなは 白）。 */
const ACCENTS = ["#258be0", "#1f9e68", "#d9821a", "#e25868", "#8a5cd1", "#2a9bb0", "#b8577f"];
const NARRATION = "#7a6457";

interface Slide {
  pageIndex: number;
  panel: LibraryManga["pages"][number]["panels"][number];
  firstOfPage: boolean;
}

function Reader({
  manga,
  initial,
  onIndex,
  onAnime,
}: {
  manga: LibraryManga;
  initial: number;
  onIndex: (i: number) => void;
  onAnime: () => void;
}) {
  const [, navigate] = useLocation();
  const markDone = useLibrary((s) => s.markDone);
  const setBookmark = useLibrary((s) => s.setBookmark);
  const slides = useMemo<Slide[]>(
    () =>
      manga.pages.flatMap((page, pageIndex) =>
        page.panels.map((panel, i) => ({ pageIndex, panel, firstOfPage: i === 0 })),
      ),
    [manga.pages],
  );
  const last = slides.length - 1;
  const [index, setIndex] = useState(() => Math.min(initial, slides.length - 1));
  const [zoom, setZoom] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);

  const speakers = useMemo(() => {
    const map = new Map<string, { name: string; role?: string; color: string }>();
    manga.characters.forEach((c, i) =>
      map.set(c.id, { name: c.name, role: c.role, color: ACCENTS[i % ACCENTS.length]! }),
    );
    map.set("narration", { name: t("library.narration"), color: NARRATION });
    return map;
  }, [manga.characters]);

  const go = useCallback(
    (next: number) => {
      const n = Math.max(0, Math.min(last, next));
      if (n === index) return;
      playSfx("click");
      setIndex(n);
    },
    [last, index],
  );

  // しおりと「読んだ」。最後の コマまで 来たら 読んだ ことに する
  useEffect(() => {
    setBookmark(manga.id, index);
    onIndex(index);
    if (index >= last) markDone(`manga:${manga.id}`);
    textRef.current?.scrollTo({ top: 0 });
  }, [index, last, manga.id, markDone, setBookmark, onIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  // 指で 横に スワイプ
  const touch = useRef<number | null>(null);

  const slide = slides[index]!;
  const page = manga.pages[slide.pageIndex]!;
  const text = [slide.panel.caption ?? "", ...slide.panel.lines.map((l) => l.text)].join("");
  const panelWords = manga.vocab.filter((v) => text.includes(v.term));
  const finished = index >= last;

  return (
    <main
      className="bg-pastel-page flex h-full flex-col overflow-hidden"
      data-testid="manga-reader"
      data-index={index}
      data-count={slides.length}
    >
      {/* 上の 帯: もどる・題・何コマめか */}
      <header className="tall:flex-wrap flex shrink-0 items-center gap-2.5 px-3 pt-2.5 pb-2 md:px-5">
        <button
          type="button"
          className="btn btn-sub shrink-0 px-3.5 py-1.5 text-sm"
          onClick={() => navigate("/library")}
          data-testid="manga-back"
        >
          <BtnIcon name="book" />
          <RubyText text={t("library.toShelf")} />
        </button>
        <h1 className="text-ink tall:order-first tall:basis-full min-w-0 flex-1 truncate pt-2 text-lg leading-snug font-black md:text-2xl">
          <EmojiPic ch="📖" /> <R text={manga.title} />
        </h1>
        <span
          className="shrink-0 rounded-full bg-[var(--paper)] px-4 py-1.5 text-sm font-extrabold shadow-[var(--lift-s)]"
          data-testid="manga-count"
        >
          {t("library.count", { i: index + 1, n: slides.length })}
        </span>
        <button
          type="button"
          className="btn btn-sub shrink-0 px-3 py-1.5 text-xs"
          onClick={onAnime}
          data-testid="manga-mode-anime"
        >
          <BtnIcon name="film" />
          <RubyText text={t("library.anime.animeView")} />
        </button>
      </header>

      {/* 進み具合の バー */}
      <div className="mx-3 h-3 shrink-0 overflow-hidden rounded-full bg-[#fffaf0] p-[2px] md:mx-5">
        <div
          className="h-full rounded-full bg-[#2f9b6e] transition-all duration-300"
          style={{ width: `${((index + 1) / slides.length) * 100}%` }}
        />
      </div>

      {/* 開いた 本の わく（見開きの 紙・ページの 厚み・中央の しおりひも） */}
      <div className="flex min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-3 md:px-5 lg:overflow-hidden">
        <div className="relative mx-auto flex min-h-0 w-full max-w-[1220px] flex-1 flex-col rounded-[1.4rem] bg-[#4c8f86] p-2.5 shadow-[0_6px_0_#397068,var(--lift)] lg:flex-row lg:p-3">
          {/* 見開きの 紙（左右 50/50 の 2ページ・ページの 厚みの すじ） */}
          {/* 横の スマホも、本の 見ひらきの ように 絵を 左・セリフを 右に 置く */}
          <div className="low:grid low:grid-cols-2 low:grid-rows-[minmax(0,1fr)] relative flex min-h-0 flex-1 flex-col gap-3 rounded-[0.9rem] bg-[#fffdf7] p-2.5 shadow-[-3px_0_0_#efe2c8,-6px_0_0_#fffaf0,3px_0_0_#efe2c8,6px_0_0_#fffaf0] lg:grid lg:grid-cols-2 lg:gap-12 lg:bg-[linear-gradient(90deg,#fffdf7_calc(50%_-_46px),#ecdfc4_calc(50%_-_3px),#c9b48c_50%,#ecdfc4_calc(50%_+_3px),#fffdf7_calc(50%_+_46px))] lg:px-6 lg:py-4">
            {/* しおりの リボン（とじ目の 下から 少しだけ 出る） */}
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-6 left-1/2 z-20 hidden h-24 w-5 -translate-x-1/2 lg:block"
            >
              <div
                className="h-full w-full bg-[linear-gradient(180deg,rgb(214_92_110/0)_0%,#dd6f80_30%,#d65c6e)]"
                style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 86%, 0 100%)" }}
              />
            </div>

            {/* 左ページ: まんがの 絵（たて長 2:3 の 絵が おさまる 枠） */}
            <div
              className="low:min-h-0 relative flex min-h-[46vh] min-w-0 items-center justify-center overflow-hidden rounded-[0.7rem] bg-[#f3e6cd] lg:min-h-0"
              onTouchStart={(e) => {
                touch.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const start = touch.current;
                const end = e.changedTouches[0]?.clientX;
                touch.current = null;
                if (start == null || end == null) return;
                if (end - start < -50) go(index + 1);
                if (end - start > 50) go(index - 1);
              }}
            >
              {/* 絵の まわりの あき: 同じ 絵を ぼかして しく */}
              {slide.panel.image && (
                <img
                  src={libraryImg(slide.panel.image)}
                  alt=""
                  aria-hidden
                  className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-2xl saturate-150"
                />
              )}
              {slide.panel.image ? (
                <button
                  type="button"
                  className="relative flex h-full w-full cursor-zoom-in items-center justify-center p-1"
                  onClick={() => setZoom(true)}
                  aria-label={t("library.zoom")}
                  data-testid="manga-image"
                >
                  <img
                    key={slide.panel.image}
                    src={libraryImg(slide.panel.image)}
                    alt=""
                    className="pop max-h-full max-w-full rounded-lg object-contain"
                    draggable={false}
                  />
                </button>
              ) : (
                <img src={`${BASE}img/nexmax/book.webp`} alt="" className="h-32 w-32 opacity-80" />
              )}
              <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[#47352b]/85 px-4 pt-2 pb-1 text-sm font-extrabold text-white [&_rt]:text-white">
                <EmojiPic ch="🔍" /> <RubyText text={t("library.zoom")} />
              </span>
              {/* 絵の 左右の めくり */}
              {index > 0 && (
                <button
                  type="button"
                  aria-label={t("library.prev")}
                  className="absolute top-1/2 left-2 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full border-4 border-white bg-[var(--c-mustard)] text-3xl font-black text-white shadow-[var(--lift-s)] transition hover:brightness-110"
                  onClick={() => go(index - 1)}
                >
                  ‹
                </button>
              )}
              {!finished && (
                <button
                  type="button"
                  aria-label={t("library.next")}
                  className="absolute top-1/2 right-2 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full border-4 border-white bg-[var(--c-green)] text-3xl font-black text-white shadow-[var(--lift-s)] transition hover:brightness-110"
                  onClick={() => go(index + 1)}
                >
                  ›
                </button>
              )}
            </div>

            {/* 右ページ: セリフと ページめくり（PC では 右、せまい 画面では 下） */}
            <aside className="flex min-h-0 min-w-0 flex-col gap-2.5">
              <div
                ref={textRef}
                className="pretty-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 py-2"
                data-testid="manga-lines"
              >
                {slide.firstOfPage && page.title && (
                  <p className="inline-flex items-center gap-1.5 self-start rounded-[1.1rem] bg-[#fff0bd] px-5 pt-3 pb-1.5 text-lg font-extrabold">
                    <EmojiPic ch="🎬" /> <R text={page.title} />
                  </p>
                )}
                {slide.panel.caption && (
                  <Line
                    speaker={speakers.get("narration")}
                    text={slide.panel.caption}
                    fallback="narration"
                  />
                )}
                {slide.panel.lines.map((line, i) => (
                  <Line
                    key={i}
                    speaker={speakers.get(line.speaker)}
                    text={line.text}
                    fallback={line.speaker}
                  />
                ))}
                {slide.firstOfPage && page.note && (
                  <p className="cream-box rounded-[1.1rem] px-4 pt-3 pb-2 text-base leading-relaxed font-bold">
                    <EmojiPic ch="💡" /> <R text={page.note} />
                  </p>
                )}
                {panelWords.length > 0 && (
                  <dl className="flex flex-col gap-1 rounded-[1.1rem] bg-[#e2f2f3] px-4 pt-3 pb-2">
                    {panelWords.map((w) => (
                      <div key={w.term} className="flex flex-wrap items-baseline gap-x-2">
                        <dt className="text-xl font-black text-[#1a5560]">
                          <R text={w.term} />
                        </dt>
                        <dd className="text-cocoa min-w-0 flex-1 text-base font-bold">
                          {w.en && <span className="text-[#1a6b76]">{w.en} — </span>}
                          <R text={w.meaning} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {finished && (
                  <section
                    className="pop flex flex-col items-center gap-2 rounded-[var(--r-box)] bg-[#fff0bd] px-4 py-4 text-center"
                    data-testid="manga-finish"
                  >
                    <img src={`${BASE}img/nexmax/cheer.webp`} alt="" className="bob h-16 w-16" />
                    <p className="text-ink text-lg font-black">
                      <RubyText text={t("library.finish")} />
                    </p>
                    {manga.vocab.length > 0 && (
                      <div className="mt-1 w-full text-left">
                        <p className="text-cocoa text-xs font-extrabold">
                          <RubyText text={t("library.words")} />
                        </p>
                        <ul className="mt-1 flex flex-wrap gap-1.5">
                          {manga.vocab.map((w) => (
                            <li
                              key={w.term}
                              className="rounded-full bg-[#fffefa] px-3 pt-2 pb-1 text-base font-extrabold"
                              title={w.en}
                            >
                              <R text={w.term} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn btn-sub mt-1 px-4 py-2 text-sm"
                      onClick={() => go(0)}
                    >
                      <BtnIcon name="again" />
                      <RubyText text={t("library.again")} />
                    </button>
                  </section>
                )}
              </div>

              {/* めくる ボタン */}
              <nav className="flex shrink-0 items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  className="btn btn-sub px-4 py-2 text-sm"
                  onClick={() => go(index - 1)}
                  disabled={index === 0}
                  data-testid="manga-prev"
                >
                  <BtnIcon name="back" />
                  <RubyText text={t("library.prev")} />
                </button>
                {finished ? (
                  <DoneMark label={t("library.read")} testId="manga-read-mark" />
                ) : (
                  <span className="text-cocoa phone:hidden hidden text-sm font-bold sm:inline">
                    <RubyText text={t("library.keys")} />
                  </span>
                )}
                {finished ? (
                  <button
                    type="button"
                    className="btn btn-primary px-4 py-2 text-sm"
                    onClick={() => navigate("/library")}
                    data-testid="manga-finish-shelf"
                  >
                    <BtnIcon name="book" />
                    <RubyText text={t("library.toShelf")} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary px-7 py-2 text-lg"
                    onClick={() => go(index + 1)}
                    data-testid="manga-next"
                  >
                    <RubyText text={t("library.next")} /> <BtnIcon name="next" end />
                  </button>
                )}
              </nav>
            </aside>
          </div>
        </div>
      </div>

      {zoom && slide.panel.image && (
        <Zoom src={libraryImg(slide.panel.image)} onClose={() => setZoom(false)} />
      )}
    </main>
  );
}

/** セリフ 1行（話す 人の 札 ＋ 文）。 */
function Line({
  speaker,
  text,
  fallback,
}: {
  speaker: { name: string; role?: string; color: string } | undefined;
  text: string;
  fallback: string;
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-4 pt-2.5 pb-1 text-base font-black text-white [&_rt]:text-white"
        style={{ background: speaker?.color ?? NARRATION }}
      >
        <R text={speaker?.name ?? fallback} />
        {speaker?.role && (
          <span className="font-bold opacity-90">
            <R text={speaker.role} />
          </span>
        )}
      </span>
      <p className="text-ink pl-1 text-xl leading-loose font-bold break-words whitespace-pre-line">
        <R text={text} />
      </p>
    </div>
  );
}

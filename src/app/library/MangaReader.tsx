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
import { LoadingScreen } from "@/ui/LoadingMeter";
import { MangaKashi } from "@/ui/manga/MangaKashi";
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
      <header className="flex shrink-0 items-center gap-2.5 px-3 pt-2.5 pb-2 md:px-5">
        <button
          type="button"
          className="btn btn-ghost shrink-0 px-3.5 py-1.5 text-sm"
          onClick={() => navigate("/library")}
          data-testid="manga-back"
        >
          ← <RubyText text={t("library.toShelf")} />
        </button>
        <h1 className="text-ink min-w-0 flex-1 truncate pt-1 text-base font-black md:text-lg">
          📖 <R text={manga.title} />
        </h1>
        <span
          className="glass shrink-0 rounded-full px-3 py-1 text-xs font-extrabold"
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
          🎬 <RubyText text={t("library.anime.animeView")} />
        </button>
      </header>

      {/* 進み具合の 虹の バー */}
      <div className="mx-3 h-2 shrink-0 overflow-hidden rounded-full border border-[#e3d1b2] bg-[#f7efe0] md:mx-5">
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,#ff9ec4,#39a8f0,#5ce0a8)] transition-all duration-300"
          style={{ width: `${((index + 1) / slides.length) * 100}%` }}
        />
      </div>

      {/* 開いた 本の わく（見開きの 紙・ページの 厚み・中央の しおりひも） */}
      <div className="flex min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-3 md:px-5 lg:overflow-hidden">
        <div className="relative mx-auto flex min-h-0 w-full max-w-[1220px] flex-1 flex-col rounded-[24px] border-[4px] border-[#e4b9b0] bg-[linear-gradient(180deg,#f5dcd4,#ecd0c7)] p-2 shadow-[0_8px_0_#c6978d,0_18px_34px_rgba(74,52,38,0.2)] lg:flex-row lg:p-2.5">
          {/* 見開きの 紙（左右 50/50 の 2ページ・ページの 厚みの すじ） */}
          <div className="relative flex min-h-0 flex-1 flex-col gap-3 rounded-[18px] border-2 border-[#e5d5bc] bg-[linear-gradient(90deg,#f3e8d2_0px,#fffdf7_14px,#fffdf7_calc(50%_-_18px),#efe2c8_50%,#fffdf7_calc(50%_+_18px),#fffdf7_calc(100%_-_14px),#f3e8d2_100%)] p-2.5 shadow-[inset_0_0_0_2px_rgba(255,255,255,0.8)] lg:grid lg:grid-cols-2 lg:gap-8 lg:px-6 lg:py-3.5">
            {/* 中央の しおりの ひも（PC の 見開きで 背の すきまに たれる） */}
            <div
              aria-hidden
              className="pointer-events-none absolute top-[-10px] bottom-[-14px] left-1/2 z-20 hidden w-4 -translate-x-1/2 flex-col items-center lg:flex"
            >
              <div
                className="h-full w-3 rounded-t-sm bg-[linear-gradient(90deg,#e48a94,#ffafb8_45%,#d97582)] shadow-[2px_3px_6px_rgba(74,52,38,0.22)]"
                style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 96%, 0 100%)" }}
              />
            </div>

            {/* 左ページ: まんがの 絵（たて長 2:3 の 絵が おさまる 枠） */}
            <div
              className="relative flex min-h-[46vh] min-w-0 items-center justify-center overflow-hidden rounded-[16px] border-[3px] border-[#e8dac2] bg-[#2d2622] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12),0_4px_12px_rgba(74,52,38,0.16)] lg:min-h-0"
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
              {slide.panel.image ? (
                <button
                  type="button"
                  className="flex h-full w-full cursor-zoom-in items-center justify-center p-1"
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
              <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-3 pt-2 pb-1 text-xs font-extrabold text-white [&_rt]:text-white">
                🔍 <RubyText text={t("library.zoom")} />
              </span>
              {/* 絵の 左右の めくり */}
              {index > 0 && (
                <button
                  type="button"
                  aria-label={t("library.prev")}
                  className="absolute top-1/2 left-2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-white/85 text-2xl font-black text-[#5c463a] shadow transition hover:bg-white"
                  onClick={() => go(index - 1)}
                >
                  ‹
                </button>
              )}
              {!finished && (
                <button
                  type="button"
                  aria-label={t("library.next")}
                  className="absolute top-1/2 right-2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-[#f472a8]/92 text-2xl font-black text-white shadow transition hover:bg-[#f472a8]"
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
                className="pretty-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-[16px] border-2 border-[#efe2c8] bg-[#fffef9] px-4 py-3.5 shadow-[inset_0_2px_6px_rgba(160,130,90,0.08)]"
                data-testid="manga-lines"
              >
                {slide.firstOfPage && page.title && (
                  <p className="inline-flex items-center gap-1 self-start rounded-2xl border-2 border-[#f5bf3b] bg-[#fff8de] px-3.5 pt-2.5 pb-1 text-sm font-extrabold">
                    🎬 <R text={page.title} />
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
                  <p className="cream-box rounded-2xl px-3.5 py-2 text-sm leading-relaxed font-bold">
                    💡 <R text={page.note} />
                  </p>
                )}
                {panelWords.length > 0 && (
                  <dl className="flex flex-col gap-1 rounded-2xl border-2 border-dashed border-[#c8e3f5] bg-[#f2f9ff] px-3 py-2">
                    {panelWords.map((w) => (
                      <div key={w.term} className="flex flex-wrap items-baseline gap-x-2">
                        <dt className="text-base font-black text-[#1c66a6]">
                          <R text={w.term} />
                        </dt>
                        <dd className="text-cocoa min-w-0 flex-1 text-sm font-bold">
                          {w.en && <span className="text-[#1c66a6]">{w.en} — </span>}
                          <R text={w.meaning} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {finished && (
                  <section
                    className="pop flex flex-col items-center gap-2 rounded-2xl bg-[linear-gradient(180deg,#fff7df,#ffeec4)] px-3 py-3 text-center"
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
                              className="rounded-full border border-[#e3d1b2] bg-white px-2.5 pt-2 pb-1 text-sm font-extrabold"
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
                      className="btn btn-sky mt-1 px-4 py-2 text-sm"
                      onClick={() => go(0)}
                    >
                      <RubyText text={t("library.again")} />
                    </button>
                  </section>
                )}
              </div>

              {/* めくる ボタン */}
              <nav className="flex shrink-0 items-center justify-between gap-2 rounded-[16px] border-2 border-[#efe2c8] bg-[#fff9ec] px-3 py-2">
                <button
                  type="button"
                  className="btn btn-sub px-4 py-2 text-sm"
                  onClick={() => go(index - 1)}
                  disabled={index === 0}
                  data-testid="manga-prev"
                >
                  ← <RubyText text={t("library.prev")} />
                </button>
                {finished ? (
                  <DoneMark label={t("library.read")} testId="manga-read-mark" />
                ) : (
                  <span className="text-cocoa hidden text-[11px] font-bold sm:inline">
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
                    <RubyText text={t("library.toShelf")} /> →
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-coral px-5 py-2 text-sm"
                    onClick={() => go(index + 1)}
                    data-testid="manga-next"
                  >
                    <RubyText text={t("library.next")} /> →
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
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 pt-2 pb-1 text-xs font-black text-white [&_rt]:text-white"
        style={{ background: speaker?.color ?? NARRATION }}
      >
        <R text={speaker?.name ?? fallback} />
        {speaker?.role && (
          <span className="font-bold opacity-90">
            <R text={speaker.role} />
          </span>
        )}
      </span>
      <p className="text-ink pl-1 text-lg leading-loose font-bold break-words whitespace-pre-line">
        <R text={text} />
      </p>
    </div>
  );
}

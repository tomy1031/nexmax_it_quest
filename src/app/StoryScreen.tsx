import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { OpeningMovie } from "@/app/story/OpeningMovie";
import { OPENING_MOVIE, STORY_PAGES, type StoryPage } from "@/app/story/story-data";
import { stopSpeak } from "@/lib/speak";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

const BASE = import.meta.env.BASE_URL;
const url = (p: string) => `${BASE}${p.replace(/^\//, "")}`;

/**
 * ストーリー（オープニング。docs/design/18_オープニングのストーリー.md）。
 * 最初に 短い ムービー（仮）→ 絵 8枚（1枚に 1文）→ 今日 する ことを 1文。
 * 先生は 教室に 映して 1枚ずつ 進めながら 話す（→／←・PageDown／PageUp・スペースでも 進む。手元の リモコンで 動く）。
 * 学生は あとで 自分の 端末で 同じ 画面を 開いて 見直せる（上の「ムービー」で もう一度 流せる）。
 */
export function StoryScreen() {
  const [, navigate] = useLocation();
  const [movie, setMovie] = useState(true);
  // 0〜7: 絵、8: 今日 する こと
  const [page, setPage] = useState(0);
  const total = STORY_PAGES.length;
  const isToday = page >= total;
  const p = STORY_PAGES[page];
  const text = isToday ? t("story.today") : t(p!.text);

  const next = useCallback(() => {
    if (page >= total) navigate("/");
    else setPage(page + 1);
  }, [page, total, navigate]);
  const back = useCallback(() => setPage((n) => Math.max(0, n - 1)), []);

  useEffect(() => {
    stopSpeak();
  }, [page, movie]);
  useEffect(() => () => stopSpeak(), []);

  // 先生の リモコン（多くは →／← か PageDown／PageUp を 送る）と キーボードで 進む・もどる
  useEffect(() => {
    if (movie) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea")) return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        next();
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [movie, next, back]);

  const endMovie = useCallback(() => setMovie(false), []);

  return (
    <main
      className="bg-pastel-page relative grid h-full place-items-center overflow-hidden p-3 sm:p-4"
      style={{
        backgroundImage: `url(${BASE}img/ui/bg-story-dream.webp)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
      data-testid="story-screen"
      data-page={movie ? "movie" : isToday ? "today" : String(page + 1)}
    >
      {movie && <OpeningMovie movie={OPENING_MOVIE} onDone={endMovie} />}

      {!movie && (
        <div className="glass-rainbow relative flex max-h-full w-full max-w-5xl flex-col gap-3 rounded-[32px] px-5 pt-4 pb-4 sm:px-7">
          <img
            src={`${BASE}img/ui/cloud-sakura.webp`}
            alt=""
            className="pointer-events-none absolute -top-8 -right-5 h-16 w-auto drop-shadow-[0_6px_12px_rgba(74,52,38,0.16)]"
          />

          {/* 上: ストーリーの 札・何枚目か・ムービーを もう一度 */}
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-full bg-[linear-gradient(180deg,#3aa5f0,#1979c8)] px-4 pt-1 pb-0.5 text-sm leading-snug font-extrabold text-white shadow-xs">
              <RubyText text={t("story.title")} />
            </span>
            <span className="text-ink/70 text-lg font-black tabular-nums" data-testid="story-count">
              {isToday ? "" : `${page + 1} / ${total}`}
            </span>
            <button
              type="button"
              className="flex items-center gap-1.5 rounded-full border-2 border-[#e6d4b3] bg-white/85 px-3.5 pt-1.5 pb-1 text-sm font-extrabold text-[#5c463a] shadow-xs hover:border-[#39a8f0]"
              onClick={() => setMovie(true)}
              data-testid="story-replay"
            >
              <span aria-hidden className="text-xs text-[#1979c8]">
                ▶
              </span>
              <RubyText text={t("story.movie")} />
            </button>
          </div>

          {/* 中: 絵（毎回 少し はずんで 出る） */}
          <div
            key={page}
            className="pop relative flex h-[min(50vh,430px)] min-h-[200px] items-center justify-center overflow-hidden rounded-[24px] border-4 border-white bg-[#fff8ea] shadow-[inset_0_2px_10px_rgba(74,52,38,0.08)]"
            data-testid="story-picture"
          >
            {isToday ? <TodayPicture /> : <PageBody p={p!} />}
          </div>

          {/* 下: 説明の 文（大きい 字）・点・もどる／聞く／つぎへ */}
          <p
            className="text-ink min-h-[4.2rem] text-center text-[1.7rem] leading-[2.1] font-extrabold sm:text-[1.9rem]"
            data-testid="story-text"
          >
            <RubyText text={text} />
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {STORY_PAGES.map((_, i) => (
                <button
                  type="button"
                  key={i}
                  aria-label={`${i + 1}`}
                  onClick={() => setPage(i)}
                  className={`h-3 rounded-full transition-all ${
                    i === page
                      ? "w-8 bg-[linear-gradient(90deg,#30c286,#39a8f0)]"
                      : i < page
                        ? "w-3 bg-[#30c286]"
                        : "w-3 bg-[#dfd0b8]"
                  }`}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {page > 0 && (
                <button
                  type="button"
                  className="btn btn-sub rounded-full px-5 text-lg"
                  onClick={back}
                  data-testid="story-back"
                >
                  <RubyText text={t("story.back")} />
                </button>
              )}
              <SpeakButton text={text} who="nexmax" testid="story-speak" />
              <button
                type="button"
                className="btn btn-primary min-w-40 rounded-full px-7 text-lg"
                onClick={next}
                data-testid="story-next"
              >
                <RubyText text={t(isToday ? "story.close" : "story.next")} />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function PageBody({ p }: { p: StoryPage }) {
  if (p.kind === "icons") {
    return (
      <div className="flex items-center justify-center gap-3 px-4 sm:gap-6">
        {p.icons.map((ic, i) => (
          <div key={ic.label} className="flex items-center gap-3 sm:gap-6">
            {p.flow && i > 0 && (
              <span aria-hidden className="text-4xl font-black text-[#39a8f0]">
                ➜
              </span>
            )}
            <div
              className="flex flex-col items-center gap-2"
              style={{ animation: `pop 0.5s ${0.15 + i * 0.18}s both` }}
            >
              <div className="grid h-36 w-36 place-items-center overflow-hidden rounded-full border-4 border-white bg-white shadow-[0_8px_18px_rgba(74,52,38,0.16)] sm:h-44 sm:w-44">
                <img
                  src={url(ic.src)}
                  alt=""
                  className={
                    ic.round ? "h-full w-full object-cover" : "h-[78%] w-[78%] object-contain"
                  }
                />
              </div>
              <span className="text-ink rounded-full bg-white/90 px-4 pt-3 pb-1 text-xl font-black shadow-xs">
                <RubyText text={t(ic.label)} />
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <>
      <StoryPicture image={p.image} draft={p.draft} />
      {p.work && (
        <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full border-[3px] border-white bg-[linear-gradient(180deg,#3aa5f0,#1979c8)] py-1 pr-5 pl-1 text-white shadow-[0_6px_14px_rgba(16,108,186,0.3)]">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-white">
            <img src={url(p.work.icon)} alt="" className="h-9 w-9 object-contain" />
          </span>
          <span className="text-2xl font-black tabular-nums">{p.work.n}</span>
          <span className="text-xl font-extrabold">
            <RubyText text={t(p.work.name)} />
          </span>
        </div>
      )}
    </>
  );
}

/** 本物の 絵（image）→ 無ければ 仮の 絵（draft）。うしろに 同じ 絵を ぼかして 敷く。 */
function StoryPicture({ image, draft }: { image: string; draft: string }) {
  const [src, setSrc] = useState(image);
  // 絵が 替わる ときは 親の key で 作り直す（ページごとに 最初から）
  const [shown, setShown] = useState(false);
  return (
    <>
      {shown && (
        <img
          src={url(src)}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl"
        />
      )}
      <img
        key={src}
        src={url(src)}
        alt=""
        className={`relative h-full w-full object-contain transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`}
        data-draft={src === draft ? "true" : undefined}
        onLoad={() => setShown(true)}
        onError={() => {
          if (src !== draft) setSrc(draft);
        }}
      />
    </>
  );
}

/** 8枚の あとの「今日は 会社の 1日目を やって みます。」。ネクマックスが 元気に 送り出す。 */
function TodayPicture() {
  return (
    <div className="flex items-center gap-6">
      <img
        src={url("img/words/nyusha.webp")}
        alt=""
        className="h-64 w-64 rounded-[20px] object-cover shadow-md"
      />
      <img
        src={url("img/nexmax/cheer.webp")}
        alt=""
        className="bob h-56 w-56 drop-shadow-[0_10px_16px_rgba(74,52,38,0.22)]"
      />
    </div>
  );
}

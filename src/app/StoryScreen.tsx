import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { OpeningMovie } from "@/app/story/OpeningMovie";
import { OPENING_MOVIE, STORY_PAGES, type StoryPage } from "@/app/story/story-data";
import { stopSpeak } from "@/lib/speak";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

const BASE = import.meta.env.BASE_URL;
const url = (p: string) => `${BASE}${p.replace(/^\//, "")}`;

/**
 * ストーリー（オープニング。docs/design/18_オープニングのストーリー.md）。
 * 最初に ムービー（90秒）→ 絵 8枚（1枚に 1文）→ 今日 する ことを 1文。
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
      className="bg-pastel-page phone:overflow-y-auto phone:grid-rows-[auto] phone:[align-content:safe_center] low:grid-rows-[minmax(0,1fr)] low:p-2 relative grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden p-3 sm:p-4"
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
        <div className="glass-rainbow phone:max-h-none phone:px-4 low:grid low:h-full low:max-w-[1000px] low:grid-cols-2 low:grid-rows-[auto_minmax(0,1fr)_auto] low:gap-x-4 low:gap-y-2 low:px-4 low:py-2.5 relative flex max-h-full w-full max-w-[920px] flex-col gap-2.5 rounded-[var(--r-card)] px-5 pt-3.5 pb-4 sm:px-7">
          <img
            src={`${BASE}img/ui/cloud-sakura.webp`}
            alt=""
            className="phone:-top-3 phone:-left-3 phone:h-12 pointer-events-none absolute -top-9 -left-7 h-16 w-auto drop-shadow-[0_6px_12px_rgba(74,52,38,0.16)]"
          />

          {/* 上: ストーリーの 札・何枚目か・ムービーを もう一度 */}
          <div className="phone:gap-2 low:col-span-2 flex items-center justify-between gap-3">
            <span className="tag tag-teal phone:ml-10 phone:px-3 narrow:text-sm ml-14 px-4 text-base">
              <RubyText text={t("story.title")} />
            </span>
            <span
              className="text-ink/70 text-lg font-black whitespace-nowrap tabular-nums"
              data-testid="story-count"
            >
              {isToday ? "" : `${page + 1} / ${total}`}
            </span>
            <button
              type="button"
              className="btn btn-sub phone:px-3 narrow:gap-1 narrow:px-2 narrow:text-xs shrink-0 px-4 pt-2 pb-1.5 text-sm leading-snug whitespace-nowrap"
              onClick={() => setMovie(true)}
              data-testid="story-replay"
            >
              <BtnIcon name="film" />
              <RubyText text={t("story.movie")} />
            </button>
          </div>

          {/* 中: 絵（毎回 少し はずんで 出る） */}
          <div
            key={page}
            className={`pop phone:min-h-0 low:row-span-2 low:max-h-full low:self-center relative mx-auto flex h-[min(56vh,430px)] min-h-[200px] max-w-full items-center justify-center overflow-hidden rounded-[var(--r-box)] ${p?.kind === "picture" ? "phone:h-auto phone:w-full tall:h-auto tall:w-full aspect-video border-[6px] border-white shadow-[var(--lift-s)]" : "tall:h-[min(44dvh,430px)] phone:h-[min(34dvh,300px)] low:h-full w-full bg-[linear-gradient(180deg,#e2f4f8,#fdf3dc)]"}`}
            data-testid="story-picture"
          >
            {isToday ? <TodayPicture /> : <PageBody p={p!} />}
          </div>

          {/* 下: 説明の 文（大きい 字）・点・もどる／聞く／つぎへ */}
          <p
            className="text-ink phone:text-[clamp(1.2rem,5.9vw,1.6rem)] low:pretty-scroll low:min-h-0 low:self-center low:overflow-y-auto low:max-h-full low:text-[clamp(1.15rem,2.7vw,1.5rem)] low:leading-[1.9] min-h-[4.2rem] text-center text-[1.7rem] leading-[2.1] font-extrabold sm:text-[1.9rem]"
            data-testid="story-text"
          >
            <RubyText text={text} />
          </p>
          <div className="phone:justify-center flex flex-wrap items-center justify-between gap-3">
            <div className="low:hidden flex items-center gap-2">
              {STORY_PAGES.map((_, i) => (
                <button
                  type="button"
                  key={i}
                  aria-label={`${i + 1}`}
                  onClick={() => setPage(i)}
                  className={`relative h-3 rounded-full transition-all after:absolute after:-inset-x-1 after:-inset-y-3 ${
                    i === page
                      ? "w-8 bg-[var(--c-green)]"
                      : i < page
                        ? "w-3 bg-[#7ccda6]"
                        : "w-3 bg-[#dfd0b8]"
                  }`}
                />
              ))}
            </div>
            <div className="phone:w-full phone:flex-nowrap flex flex-wrap items-center gap-2.5">
              {page > 0 && (
                <button
                  type="button"
                  className="btn btn-sub phone:shrink-0 phone:px-4 px-5 text-lg whitespace-nowrap"
                  onClick={back}
                  data-testid="story-back"
                >
                  <BtnIcon name="back" />
                  <RubyText text={t("story.back")} />
                </button>
              )}
              <SpeakButton
                text={text}
                who="nexmax"
                className="phone:px-3 phone:[&>span:last-child]:hidden"
                testid="story-speak"
              />
              <button
                type="button"
                className="btn btn-primary phone:min-w-0 phone:flex-1 phone:px-3 phone:text-base min-w-40 px-7 text-lg whitespace-nowrap"
                onClick={next}
                data-testid="story-next"
              >
                <BtnIcon name={isToday ? "back" : "next"} />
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
      <div className="phone:gap-1.5 phone:px-1 flex items-center justify-center gap-3 px-4 sm:gap-6">
        {p.icons.map((ic, i) => (
          <div key={ic.label} className="phone:gap-1.5 flex items-center gap-3 sm:gap-6">
            {p.flow && i > 0 && (
              <EmojiPic ch="➡" className="phone:-mt-10 phone:text-2xl -mt-12 text-5xl" />
            )}
            <div
              className="flex flex-col items-center gap-2"
              style={{ animation: `pop 0.5s ${0.15 + i * 0.18}s both` }}
            >
              <div className="phone:size-[min(22vw,8rem)] low:size-[min(11vw,6rem)] grid h-36 w-36 place-items-center overflow-hidden rounded-full border-4 border-white bg-white shadow-[0_8px_18px_rgba(74,52,38,0.16)] sm:h-44 sm:w-44">
                <img
                  src={url(ic.src)}
                  alt=""
                  className={
                    ic.round ? "h-full w-full object-cover" : "h-[78%] w-[78%] object-contain"
                  }
                />
              </div>
              <span className="text-ink phone:px-2 phone:pt-2.5 phone:text-[clamp(0.8rem,3.7vw,1.1rem)] low:text-[clamp(0.8rem,1.8vw,1rem)] rounded-full bg-white/90 px-5 pt-3 pb-1 text-xl font-black whitespace-nowrap">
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
        <div className="phone:top-1.5 phone:left-1.5 phone:origin-top-left phone:scale-[0.72] absolute top-3 left-3 flex items-center gap-2 rounded-full border-[3px] border-white bg-[var(--c-teal)] py-1 pr-5 pl-1 text-white shadow-[var(--lift-s)]">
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
    <div className="phone:gap-2 flex items-center gap-6">
      <img
        src={url("img/words/nyusha.webp")}
        alt=""
        className="phone:size-[min(38vw,26dvh)] low:size-[min(20vw,40dvh)] h-64 w-64 rounded-[20px] object-cover shadow-md"
      />
      <img
        src={url("img/nexmax/cheer.webp")}
        alt=""
        className="bob phone:size-[min(34vw,24dvh)] low:size-[min(18vw,36dvh)] h-56 w-56 drop-shadow-[0_10px_16px_rgba(74,52,38,0.22)]"
      />
    </div>
  );
}

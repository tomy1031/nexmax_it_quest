import { useEffect, useMemo, useState } from "react";
import type { OpeningMovieDef } from "@/app/story/story-data";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;
const url = (p: string) => `${BASE}${p.replace(/^\//, "")}`;

const CSS = `
@keyframes story-kb-a { from { transform: scale(1.04) translate(-1.5%, 1%); } to { transform: scale(1.16) translate(1.5%, -1%); } }
@keyframes story-kb-b { from { transform: scale(1.16) translate(1.5%, 0); } to { transform: scale(1.04) translate(-1.5%, 0); } }
@keyframes story-rise { from { opacity: 0; transform: translateY(18px) scale(0.96); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .story-kb, .story-rise { animation: none !important; }
}
`;

/**
 * ストーリーの 最初の ムービー（仮）。何を 流すかは story-data.ts の OPENING_MOVIE が 決める。
 * slides: 絵を ゆっくり 寄せながら 切りかえる。video: 動画を 流す。どちらも 最後に「ようこそ」と 世界の 名前を 出す。
 * 「とばす」で いつでも 絵と 説明に 進む。文字は 最後の 2つだけ・ナレーションは 無い。
 */
export function OpeningMovie({ movie, onDone }: { movie: OpeningMovieDef; onDone: () => void }) {
  const shots = useMemo(() => (movie.kind === "slides" ? movie.shots : []), [movie]);
  const [i, setI] = useState(0);
  const [ended, setEnded] = useState(false);
  const total = useMemo(() => shots.reduce((s, x) => s + x.seconds, 0), [shots]);
  const elapsed = shots.slice(0, i).reduce((s, x) => s + x.seconds, 0);

  // スライドを 時間で 進める
  useEffect(() => {
    if (movie.kind !== "slides" || ended) return;
    const shot = shots[i];
    if (!shot) return;
    const last = i >= shots.length - 1;
    const id = window.setTimeout(
      () => (last ? setEnded(true) : setI((n) => n + 1)),
      shot.seconds * 1000,
    );
    return () => window.clearTimeout(id);
  }, [movie.kind, shots, i, ended]);

  // Esc で とばす・おわりの 画面では Enter／→ で 次へ（先生の 手元の リモコンでも 進める）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" ||
        (ended && ["Enter", "ArrowRight", "PageDown", " "].includes(e.key))
      ) {
        e.preventDefault();
        onDone();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ended, onDone]);

  return (
    <div
      className="absolute inset-0 z-30 overflow-hidden bg-[#2a2140]"
      data-testid="story-movie"
      data-ended={ended ? "true" : undefined}
    >
      <style>{CSS}</style>

      {movie.kind === "slides" &&
        shots.map((s, n) => (
          <MovieFrame key={s.image + n} src={s.image} on={!ended && n === i} alt={n % 2 === 0} />
        ))}

      {movie.kind === "video" && !ended && (
        <video
          className="absolute inset-0 h-full w-full object-contain"
          src={url(movie.src)}
          autoPlay
          muted
          playsInline
          onEnded={() => setEnded(true)}
          onError={() => setEnded(true)}
        />
      )}

      {/* おわり: 町の 広場で「ようこそ」「ネクストシティ大阪」 */}
      <MovieFrame src={movie.end.image} on={ended} alt cover />
      {ended && (
        <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_50%,rgba(30,22,50,0.55)_0%,rgba(30,22,50,0.15)_70%)]">
          <div className="story-rise flex [animation:story-rise_0.9s_ease-out_both] flex-col items-center gap-3 text-center text-white [text-shadow:0_3px_14px_rgba(20,14,40,0.75)]">
            <p className="text-6xl font-black tracking-[0.2em]" data-testid="story-movie-welcome">
              <RubyText text={t("story.welcome")} />
            </p>
            <p className="rounded-full bg-[linear-gradient(180deg,#27a3e8,#1688d6)] px-10 pt-3 pb-2 text-5xl leading-snug font-black text-white shadow-[0_8px_24px_rgba(16,108,186,0.45)] ring-4 ring-white/90 [text-shadow:none]">
              <RubyText text={t("story.world")} />
            </p>
            <button
              type="button"
              className="btn btn-primary mt-6 min-w-44 rounded-full px-8 text-xl [text-shadow:none]"
              onClick={onDone}
              data-testid="story-movie-next"
            >
              <RubyText text={t("story.next")} />
            </button>
          </div>
        </div>
      )}

      {/* 下の 細い 進み具合（スライドの とき） */}
      {movie.kind === "slides" && !ended && (
        <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20">
          <div
            className="h-full bg-[linear-gradient(90deg,#30c286,#39a8f0)] transition-[width] duration-1000 ease-linear"
            style={{ width: `${Math.min(100, ((elapsed + 0.5) / total) * 100)}%` }}
          />
        </div>
      )}

      {!ended && (
        <button
          type="button"
          className="absolute top-4 right-4 flex items-center gap-1.5 rounded-full border-2 border-white/80 bg-[rgba(30,22,50,0.6)] px-5 pt-2 pb-1.5 text-lg font-extrabold text-white shadow-lg backdrop-blur-sm hover:bg-[rgba(30,22,50,0.8)]"
          onClick={onDone}
          data-testid="story-movie-skip"
        >
          <RubyText text={t("story.skip")} />
          <span aria-hidden className="text-base">
            ▶▶
          </span>
        </button>
      )}
    </div>
  );
}

/** 1場面。うしろに 同じ 絵を ぼかして 敷き、前に 絵を 全部 見せて ゆっくり 寄せる（正方形の 絵も 横長の 画面に 合う）。 */
function MovieFrame({
  src,
  on,
  alt,
  cover,
}: {
  src: string;
  on: boolean;
  alt: boolean;
  cover?: boolean;
}) {
  return (
    <div
      className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${on ? "opacity-100" : "opacity-0"}`}
      aria-hidden
    >
      {!cover && (
        <img
          src={url(src)}
          alt=""
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-2xl"
        />
      )}
      <img
        key={on ? "on" : "off"}
        src={url(src)}
        alt=""
        className={`story-kb absolute inset-0 h-full w-full ${cover ? "object-cover" : "object-contain"}`}
        style={
          on ? { animation: `${alt ? "story-kb-a" : "story-kb-b"} 7s ease-in-out both` } : undefined
        }
      />
    </div>
  );
}

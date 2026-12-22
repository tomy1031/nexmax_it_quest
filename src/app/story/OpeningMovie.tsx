import { useEffect, useRef, useState } from "react";
import type { OpeningMovieDef } from "@/app/story/story-data";
import type { MovieData } from "@/content/schema";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;
const url = (p: string) => `${BASE}${p.replace(/^\//, "")}`;

const CSS = `
@keyframes story-kb { from { transform: scale(1.04) translate(-1.5%, 1%); } to { transform: scale(1.16) translate(1.5%, -1%); } }
@keyframes story-rise { from { opacity: 0; transform: translateY(18px) scale(0.96); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .story-kb, .story-rise { animation: none !important; }
}
`;

const PILL =
  "flex items-center gap-1.5 rounded-full border-2 border-white/80 bg-[rgba(30,22,50,0.6)] px-5 pt-2 pb-1.5 text-lg font-extrabold text-white shadow-lg backdrop-blur-sm hover:bg-[rgba(30,22,50,0.8)]";

/**
 * ストーリーの 最初の ムービー（2032年の 自分からの 電話。docs/design/24_オープニングの動画.md）。
 * 字幕は 動画の 時間に 合わせて 上に 重ねる（ふりがな つき・英語は 小さく）。おわりに「ようこそ」と 世界の 名前を 出す。
 * 「とばす」で いつでも 絵と 説明に 進む。音は 設定の「音」に 合わせる。ブラウザが 音を 止めた ときは「音を 出す」が 出る。
 */
export function OpeningMovie({ movie, onDone }: { movie: OpeningMovieDef; onDone: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const sound = useSettings((s) => s.sound);
  const wantSound = useRef(sound);
  const [muted, setMuted] = useState(!sound);
  const [line, setLine] = useState<MovieData["lines"][number] | null>(null);
  const [ended, setEnded] = useState(false);

  // 音つきで 流す。ブラウザが 許さない ときだけ、音なしで 流して「音を 出す」を 見せる
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.muted = !wantSound.current;
    v.play().catch((e: unknown) => {
      if (!(e instanceof DOMException) || e.name !== "NotAllowedError") return;
      v.muted = true;
      setMuted(true);
      v.play().catch(() => {
        // 音なしでも 止められた（省電力 など）。最初の 絵と「とばす」が 出て いるので、先へ 進める
      });
    });
  }, []);

  // 字幕を 動画の 時間に 合わせる（コマごとに 見て、行が 替わった ときだけ 描き直す）
  useEffect(() => {
    if (ended) return;
    let id = 0;
    const tick = () => {
      const now = video.current?.currentTime ?? 0;
      setLine(movie.captions.lines.find((l) => now >= l.start && now < l.end) ?? null);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [ended, movie]);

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

  const last = movie.sources.length - 1;
  return (
    <div
      className="absolute inset-0 z-30 overflow-hidden bg-[#12152f]"
      data-testid="story-movie"
      data-ended={ended ? "true" : undefined}
    >
      <style>{CSS}</style>

      {!ended && (
        <video
          ref={video}
          className="absolute inset-0 h-full w-full object-contain"
          poster={url(movie.poster)}
          playsInline
          onEnded={() => setEnded(true)}
          data-testid="story-movie-video"
        >
          {movie.sources.map((s, i) => (
            <source
              key={s.src}
              src={url(s.src)}
              type={s.type}
              // どの 形式も 流せない ときは、おわりの 画面へ 進む
              onError={i === last ? () => setEnded(true) : undefined}
            />
          ))}
        </video>
      )}

      {!ended && line && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[5%] flex justify-center px-4">
          <div
            key={line.id}
            className="flex flex-col items-center rounded-[26px] bg-[rgba(18,14,40,0.72)] px-[clamp(1.2rem,3vw,2.8rem)] pt-3 pb-2.5 text-center text-white"
            data-testid="story-movie-caption"
          >
            <p className="text-[clamp(1.3rem,3.1vw,2.6rem)] leading-[1.9] font-black">
              <RubyText text={line.text} />
            </p>
            {line.en && (
              <p className="text-[clamp(0.85rem,1.35vw,1.15rem)] font-bold text-white" lang="en">
                {line.en}
              </p>
            )}
          </div>
        </div>
      )}

      {/* おわり: 町の 広場で「ようこそ」「ネクストシティ大阪」 */}
      {ended && (
        <>
          <img
            src={url(movie.end.image)}
            alt=""
            className="story-kb absolute inset-0 h-full w-full [animation:story-kb_7s_ease-in-out_both] object-cover"
          />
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
        </>
      )}

      {!ended && (
        <div className="absolute top-4 right-4 flex items-center gap-2.5">
          {muted && (
            <button
              type="button"
              className={PILL}
              onClick={() => {
                const v = video.current;
                if (!v) return;
                v.muted = false;
                setMuted(false);
                void v.play();
              }}
              data-testid="story-movie-sound"
            >
              <span aria-hidden>🔊</span>
              <RubyText text={t("movie.sound")} />
            </button>
          )}
          <button type="button" className={PILL} onClick={onDone} data-testid="story-movie-skip">
            <RubyText text={t("story.skip")} />
            <span aria-hidden className="text-base">
              ▶▶
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

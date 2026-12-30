import { useEffect, useRef, useState } from "react";
import type { OpeningMovieDef } from "@/app/story/story-data";
import type { MovieData } from "@/content/schema";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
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
  "flex items-center gap-1.5 min-h-[2.75rem] rounded-full border-2 border-white/80 bg-[rgba(30,22,50,0.6)] px-5 pt-2 pb-1.5 text-lg font-extrabold text-white shadow-lg backdrop-blur-sm hover:bg-[rgba(30,22,50,0.8)]";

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
      // 縦長の 画面では 動画が 横はばに そろって 小さく なるので、字幕は 絵に 重ねず すぐ 下に 大きく 出す
      className="tall:flex tall:flex-col tall:justify-center absolute inset-0 z-30 overflow-hidden bg-[#12152f]"
      data-testid="story-movie"
      data-ended={ended ? "true" : undefined}
    >
      <style>{CSS}</style>

      {/* 縦長の ときの 地。同じ 絵を ぼかして、黒い 帯を 見せない */}
      {!ended && (
        <img
          src={url(movie.poster)}
          alt=""
          aria-hidden
          className="tall:block absolute inset-0 hidden h-full w-full scale-110 object-cover opacity-45 blur-2xl"
        />
      )}
      {!ended && (
        <video
          ref={video}
          className="tall:relative tall:h-auto tall:aspect-video tall:shrink-0 tall:shadow-[0_10px_40px_rgba(60,46,120,0.55)] absolute inset-0 h-full w-full object-contain"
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

      {!ended && (
        <div className="tall:relative tall:bottom-auto tall:mt-4 tall:min-h-[13rem] tall:px-3 pointer-events-none absolute inset-x-0 bottom-[5%] flex items-start justify-center px-4">
          {line && (
            <div
              key={line.id}
              className="flex flex-col items-center rounded-[26px] bg-[rgba(18,14,40,0.72)] px-[clamp(1.2rem,3vw,2.8rem)] pt-3 pb-2.5 text-center text-white"
              data-testid="story-movie-caption"
            >
              <p className="text-[clamp(1.3rem,3.1vw,2.6rem)] leading-[1.9] font-black">
                <RubyText text={line.text} />
              </p>
              {line.en && (
                <p className="text-[clamp(0.95rem,1.8vw,1.6rem)] font-bold text-white" lang="en">
                  {line.en}
                </p>
              )}
            </div>
          )}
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
          <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_50%,rgba(20,18,60,0.8)_0%,rgba(20,18,60,0.45)_75%)]">
            <div className="story-rise low:gap-1 flex [animation:story-rise_0.9s_ease-out_both] flex-col items-center gap-3 text-center text-white [text-shadow:0_3px_14px_rgba(20,14,40,0.75)]">
              <p
                className="tall:text-5xl low:text-4xl text-6xl font-black tracking-[0.2em]"
                data-testid="story-movie-welcome"
              >
                <RubyText text={t("story.welcome")} />
              </p>
              <img
                src={url("img/story/title-city.webp")}
                alt={t("story.world")}
                className="tall:w-[min(94vw,900px)] low:w-[min(82vw,120dvh)] -mt-4 w-[min(82vw,900px)] drop-shadow-[0_6px_18px_rgba(20,14,40,0.8)]"
                data-testid="story-movie-world"
              />
              <button
                type="button"
                className="btn btn-primary mt-2 min-w-44 rounded-full px-8 text-xl [text-shadow:none]"
                onClick={onDone}
                data-testid="story-movie-next"
              >
                <RubyText text={t("story.next")} />
                <BtnIcon name="next" end />
              </button>
            </div>
          </div>
        </>
      )}

      {!ended && (
        <div className="absolute top-[max(1rem,var(--safe-t))] right-[max(1rem,var(--safe-r))] flex items-center gap-2.5">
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

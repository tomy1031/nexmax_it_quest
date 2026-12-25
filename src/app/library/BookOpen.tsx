import { useEffect, useState } from "react";
import type { BookFrom } from "@/app/library/book-open";
import { playSfx } from "@/lib/audio";
import { libraryImg } from "@/lib/library";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import type { FuriganaEntry } from "@/lib/text/furigana";
import "./manga-anime.css";

/**
 * 本が 開く・とじる 動き（docs/design/11_ネクストメイクライブラリ.md §10）。
 * 本だなで 押した 本が たなから 画面の 真ん中へ 来て、表紙が 開いて、中の ページが まんがの 画面に なる。
 * - 本だなで 押した 本の 場所は rememberBook で 残す（LibraryScreen）。無い とき（URL を 直接 開いた）は 真ん中から 短く 開く。
 * - 動きを 弱く したい 人・3D を 軽く した 人は 動かさない（calmMotion）。
 */

const DEFAULT_COVER = "linear-gradient(160deg,#ffe3ee,#ffd0e4)";

type Phase = "start" | "fly" | "open" | "out" | "done";

/**
 * 本の 動き（画面の 上に 重ねる）。mode="open": 飛んで 来て 開いて 消える。mode="close": 開いた 本が とじて 小さく なる。
 * 動きが 終わったら onDone。
 */
export function BookOpen({
  mode,
  title,
  own,
  coverImage,
  firstImage,
  from,
  onDone,
}: {
  mode: "open" | "close";
  title: string;
  own?: readonly FuriganaEntry[];
  coverImage?: string;
  firstImage: string | null;
  from: BookFrom | null;
  onDone: () => void;
}) {
  const [phase, setPhase] = useState<Phase>(mode === "open" ? "start" : "open");
  const [view] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));

  // 閉じた 本の 大きさ（たて長）。開くと 右に ずれて 見開きの 真ん中に 来る
  const H = Math.min(view.h * 0.62, 470);
  const W = H * 0.72;
  const cx = view.w / 2;
  const cy = view.h / 2;

  useEffect(() => {
    const timers: number[] = [];
    const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    if (mode === "open") {
      const fly = from ? 460 : 0;
      at(30, () => setPhase("fly"));
      at(fly + 60, () => {
        playSfx("book-open");
        setPhase("open");
      });
      at(fly + 820, () => setPhase("out"));
      at(fly + 1180, () => {
        setPhase("done");
        onDone();
      });
    } else {
      playSfx("book-close");
      at(40, () => setPhase("fly"));
      at(560, () => setPhase("out"));
      at(820, () => {
        setPhase("done");
        onDone();
      });
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
    // 1回だけ 動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "done") return null;

  // 本の 体の 置き方
  const opened = mode === "open" ? phase === "open" || phase === "out" : phase === "open";
  let bodyTransform = opened ? `translateX(${W / 2}px)` : "none";
  if (mode === "open" && phase === "start" && from) {
    const s = from.rect.w / W;
    const dx = from.rect.x + from.rect.w / 2 - cx;
    const dy = from.rect.y + from.rect.h / 2 - cy;
    bodyTransform = `translate(${dx}px, ${dy}px) scale(${s}) rotate(-4deg)`;
  }
  if (mode === "open" && phase === "start" && !from) bodyTransform = "scale(0.86)";
  if (phase === "out")
    bodyTransform =
      mode === "open" ? `translateX(${W / 2}px) scale(1.25)` : "translateY(30px) scale(0.6)";
  const backdrop =
    mode === "open" ? (phase === "out" ? 0 : phase === "start" ? 0 : 1) : phase === "out" ? 0 : 1;

  return (
    <div
      className="book-scene pointer-events-none fixed inset-0 z-[60]"
      data-testid={mode === "open" ? "book-open" : "book-close"}
      data-phase={phase}
      aria-hidden
    >
      <div
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(255,247,226,0.96),rgba(239,222,192,0.97))] transition-opacity duration-300"
        style={{ opacity: backdrop }}
      />
      <div
        className="book-body absolute"
        style={{
          left: cx - W / 2,
          top: cy - H / 2,
          width: W,
          height: H,
          transform: bodyTransform,
          opacity: phase === "out" ? 0 : 1,
          transition:
            phase === "fly"
              ? "transform 0.46s cubic-bezier(0.2,0.8,0.3,1)"
              : "transform 0.62s cubic-bezier(0.4,0,0.2,1), opacity 0.34s ease-in 0.04s",
        }}
      >
        {/* 中の ページ（右）。ページの 重なりを 下の 影で */}
        <div className="absolute inset-0 overflow-hidden rounded-l-[3px] rounded-r-[10px] bg-[#fffaf0] shadow-[2px_2px_0_#efe2c8,4px_4px_0_#e6d4b3,6px_6px_0_#dcc6a0,0_18px_40px_rgba(74,52,38,0.35)]">
          {firstImage && (
            <img
              src={libraryImg(firstImage)}
              alt=""
              className="h-full w-full object-contain p-2"
              draggable={false}
            />
          )}
          <span className="absolute inset-y-0 left-0 w-6 bg-[linear-gradient(90deg,rgba(74,52,38,0.22),transparent)]" />
        </div>
        {/* 表紙（左の 辺を 軸に 開く） */}
        <div
          className="book-cover absolute inset-0"
          style={{
            transform: opened ? "rotateY(-178deg)" : "rotateY(0deg)",
            transition: "transform 0.7s cubic-bezier(0.45,0.05,0.25,1)",
          }}
        >
          <div
            className="book-face absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-hidden rounded-l-[3px] rounded-r-[10px] border-[3px] border-white bg-[#f8f0e4] text-center shadow-[0_10px_26px_rgba(74,52,38,0.28)]"
            style={
              coverImage || from?.cover?.includes("/")
                ? undefined
                : { background: from?.cover ?? DEFAULT_COVER }
            }
          >
            <span className="absolute inset-y-0 left-0 z-20 w-3 bg-[linear-gradient(90deg,rgb(71_53_43/0.28),rgb(255_255_255/0.35)_55%,rgb(71_53_43/0.18))]" />
            {coverImage || from?.cover?.includes("/") ? (
              <>
                <img
                  src={coverImage ?? from?.cover}
                  alt=""
                  className="h-full w-full object-cover"
                  draggable={false}
                />
                <div className="absolute inset-x-0 top-0 z-10 bg-[linear-gradient(180deg,rgba(255,253,248,0.95)_0%,rgba(255,253,248,0.88)_64%,rgba(255,253,248,0)_100%)] pt-4 pr-4 pb-8 pl-6 text-center">
                  <span className="text-ink block text-lg leading-snug font-black [overflow-wrap:anywhere] [word-break:keep-all]">
                    <RubyText text={title} own={own} />
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="text-4xl">
                  <EmojiPic ch="📖" />
                </span>
                <span className="text-ink px-6 text-xl leading-relaxed font-black [overflow-wrap:anywhere] [word-break:keep-all]">
                  <RubyText text={title} own={own} />
                </span>
              </>
            )}
          </div>
          {/* 表紙の 裏（開くと 左に 見える） */}
          <div
            className="book-face absolute inset-0 rounded-l-[10px] rounded-r-[3px] bg-[linear-gradient(90deg,#fbf2de,#fffaf0)] shadow-[inset_-14px_0_18px_rgba(74,52,38,0.16)]"
            style={{ transform: "rotateY(180deg)" }}
          />
        </div>
      </div>
    </div>
  );
}

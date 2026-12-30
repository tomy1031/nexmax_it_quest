import { useEffect, useId, useRef } from "react";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { wordById } from "@/lib/words";
import { playActions, usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { WordPicture } from "@/ui/hud/WordCard";

const BASE = import.meta.env.BASE_URL;

/**
 * 場面の 始めの「この 場面の ことば」（docs/design/04_ことばと読む補助.md §5）。
 * 絵と ことばだけを 見せる（3〜5こ）。意味は、カードを 押すと 出る ことばの カード（WordCard）で 見る。
 * ぜんぶの カードで「知って いる」「知らない」を 選ぶと「はじめる」が 押せる。
 */
export function WordPreview({ covered = false }: { covered?: boolean }) {
  const ids = usePlay((s) => s.wordPreview);
  return ids ? <PreviewContents ids={ids} covered={covered} /> : null;
}

function PreviewContents({ ids, covered }: { ids: string[]; covered: boolean }) {
  const hasWordCard = usePlay((s) => Boolean(s.wordCard));
  const wordNotes = useGame((s) => s.words);
  const startRef = useRef<HTMLButtonElement>(null);
  const wordTrigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const leadId = useId();
  const interactive = !covered && !hasWordCard;

  const words = ids.map((id) => wordById(id)).filter((w) => w !== undefined);
  const allMarked = words.every((w) => wordNotes[w.id]?.know !== undefined);

  useEffect(() => {
    if (!interactive) return;
    // ことばの カードを とじたら、押した カードへ もどる。全部 選べて いれば「はじめる」へ。
    const target = wordTrigger.current ?? (allMarked ? startRef.current : null);
    target?.focus({ preventScroll: true });
    wordTrigger.current = null;
  }, [interactive, ids, allMarked]);
  // 枚数が 少ない ときは、絵を 大きく する
  const few = words.length <= 2;
  return (
    <div
      className="veil pointer-events-auto absolute inset-0 grid grid-rows-[minmax(0,1fr)] place-items-center px-2 pt-[max(var(--hud-bar),0.75rem)] pb-3 sm:px-4"
      inert={!interactive}
    >
      <div
        // 4枚・5枚の ときは 横に ひろげて 1段に する（下の カードや 説明の 文が 切れない）
        className={`glass-rainbow pop text-ink relative flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-[var(--r-card)] ${words.length >= 5 ? "sm:max-w-[64rem]" : words.length === 4 ? "sm:max-w-[52rem]" : ""}`}
        role="dialog"
        aria-labelledby={titleId}
        aria-describedby={leadId}
        data-testid="word-preview"
      >
        <header className="low:pt-1.5 low:pb-0 flex shrink-0 items-center justify-center gap-3 px-3 pt-4 pb-1">
          <EmojiPic ch="📖" className="text-4xl" />
          <h3
            id={titleId}
            className="text-ink pt-2 text-center text-3xl leading-relaxed font-black"
          >
            <RubyText text={t("preview.title")} />
          </h3>
        </header>

        <div className="pretty-scroll low:gap-1.5 low:pb-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-2 pt-1 pb-3 sm:gap-4 sm:px-5">
          {/* 公式ネクマックスの 案内吹き出し */}
          <div className="low:hidden mx-auto flex shrink-0 items-center gap-2 rounded-full bg-[#dff1ea] px-4 pt-2 pb-1 sm:gap-3 sm:px-6">
            <img
              src={`${BASE}img/nexmax/guide.webp`}
              alt=""
              className="bob size-10 shrink-0 drop-shadow-[0_4px_8px_rgba(32,110,170,0.2)] sm:size-13"
            />
            <p id={leadId} className="text-ink text-sm leading-relaxed font-extrabold sm:text-lg">
              <RubyText text={t("preview.lead")} />
            </p>
          </div>

          {/* ぷっくり絵本風 ことばカード（3〜5枚） */}
          <div className="low:pb-0 flex shrink-0 flex-wrap justify-center gap-3 px-1 py-2 sm:gap-4">
            {words.map((w) => {
              const know = wordNotes[w.id]?.know;
              return (
                <button
                  key={w.id}
                  type="button"
                  className={`pick-card group relative w-[calc((100%-0.75rem)/2)] min-w-0 flex-col items-center gap-1 rounded-[var(--r-box)] px-2.5 pt-2.5 pb-2 ${few ? "low:w-[min(10rem,34vh)] sm:w-68" : "low:w-[min(8rem,32vh)] sm:w-44"}`}
                  onClick={(e) => {
                    wordTrigger.current = e.currentTarget;
                    playActions.openWord(w.id);
                  }}
                  data-testid={`word-preview-card-${w.id}`}
                  data-know={know === undefined ? "unset" : String(know)}
                >
                  {know !== undefined && (
                    <span
                      className="absolute -top-2.5 -right-2.5 z-10 grid h-11 w-11 place-items-center rounded-full bg-white text-3xl leading-none shadow-[var(--lift-s)]"
                      data-testid={`word-preview-status-${w.id}`}
                      data-know={String(know)}
                      aria-label={know ? t("word.know") : t("word.dontKnow")}
                    >
                      <EmojiPic ch={know ? "😀" : "🤔"} />
                    </span>
                  )}
                  <div
                    className={`grid aspect-square w-full place-items-center [&>*]:size-full [&>*]:border-0 [&>*]:shadow-none ${few ? "[&_span]:text-8xl" : "[&_span]:text-6xl"}`}
                  >
                    <WordPicture word={w} size="md" />
                  </div>
                  <span className="text-ink max-w-full pt-1.5 text-center text-xl leading-[1.6] font-black break-words sm:text-2xl">
                    <RubyText text={w.word} />
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-cocoa text-center text-sm font-extrabold sm:text-base">
            <RubyText text={t(allMarked ? "preview.tap" : "preview.mustMark")} />
          </p>
        </div>
        <footer className="low:pb-2.5 flex shrink-0 justify-center px-4 pt-1 pb-5">
          <button
            ref={startRef}
            type="button"
            disabled={!allMarked}
            className="btn btn-primary low:min-h-[2.75rem] low:py-1 min-h-14 w-full rounded-full px-8 py-2 text-2xl sm:w-auto sm:min-w-60"
            onClick={() => playActions.closeWords()}
            data-testid="word-preview-go"
          >
            <BtnIcon name="play" />
            <RubyText text={t("preview.go")} />
          </button>
        </footer>
      </div>
    </div>
  );
}

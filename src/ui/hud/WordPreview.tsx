import { useEffect, useId, useRef } from "react";
import { t } from "@/lib/t";
import { wordById } from "@/lib/words";
import { playActions, usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { WordPicture } from "@/ui/hud/WordCard";

const BASE = import.meta.env.BASE_URL;

/**
 * 場面の 始めの「この 場面の ことば」（docs/design/04_ことばと読む補助.md §5）。
 * 絵と ことばだけを 見せる（3〜5こ）。意味は、カードを 押すと 出る ことばの カード（WordCard）で 見る。
 */
export function WordPreview({ covered = false }: { covered?: boolean }) {
  const ids = usePlay((s) => s.wordPreview);
  return ids ? <PreviewContents ids={ids} covered={covered} /> : null;
}

function PreviewContents({ ids, covered }: { ids: string[]; covered: boolean }) {
  const hasWordCard = usePlay((s) => Boolean(s.wordCard));
  const startRef = useRef<HTMLButtonElement>(null);
  const wordTrigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const leadId = useId();
  const interactive = !covered && !hasWordCard;

  useEffect(() => {
    if (!interactive) return;
    // ことばの カードを とじたら、押した カードへ もどる。
    const target = wordTrigger.current ?? startRef.current;
    target?.focus({ preventScroll: true });
    wordTrigger.current = null;
  }, [interactive, ids]);
  const words = ids.map((id) => wordById(id)).filter((w) => w !== undefined);
  const cardStyles = [
    {
      shell:
        "border-[#b5dffc] bg-[linear-gradient(180deg,#ffffff_0%,#eef8ff_100%)] shadow-[0_5px_0_#a5d2f2,0_10px_20px_rgba(48,136,204,0.14)]",
      band: "bg-[linear-gradient(90deg,#7ad0ff,#58b6f7)]",
      frame: "border-[#cde8fc]",
    },
    {
      shell:
        "border-[#f6d98c] bg-[linear-gradient(180deg,#ffffff_0%,#fff9e6_100%)] shadow-[0_5px_0_#e5c16c,0_10px_20px_rgba(206,154,32,0.14)]",
      band: "bg-[linear-gradient(90deg,#ffe06e,#f5be3e)]",
      frame: "border-[#f6e3ae]",
    },
    {
      shell:
        "border-[#f8c2d6] bg-[linear-gradient(180deg,#ffffff_0%,#fff2f7_100%)] shadow-[0_5px_0_#e8a8c0,0_10px_20px_rgba(214,96,136,0.14)]",
      band: "bg-[linear-gradient(90deg,#ffacc7,#f47fa6)]",
      frame: "border-[#f9d4e2]",
    },
    {
      shell:
        "border-[#ade8c9] bg-[linear-gradient(180deg,#ffffff_0%,#eefcf4_100%)] shadow-[0_5px_0_#92d6b3,0_10px_20px_rgba(44,168,108,0.14)]",
      band: "bg-[linear-gradient(90deg,#79e6ae,#48c98a)]",
      frame: "border-[#c3eed7]",
    },
    {
      shell:
        "border-[#d8c0fa] bg-[linear-gradient(180deg,#ffffff_0%,#f7f1ff_100%)] shadow-[0_5px_0_#bfa4e8,0_10px_20px_rgba(132,88,204,0.14)]",
      band: "bg-[linear-gradient(90deg,#cfaeff,#a782f2)]",
      frame: "border-[#e3d3fb]",
    },
  ];

  return (
    <div
      className="pointer-events-auto absolute inset-0 grid grid-rows-[minmax(0,1fr)] place-items-center px-2 pt-16 pb-3 sm:px-4"
      inert={!interactive}
      style={{
        backgroundColor: "rgba(230, 246, 255, 0.78)",
        backgroundImage: "radial-gradient(rgba(255,255,255,0.65) 2px, transparent 2px)",
        backgroundSize: "24px 24px",
      }}
    >
      <div
        className="pop text-ink relative flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-[26px] border-[5px] border-transparent shadow-[0_18px_42px_rgba(74,98,132,0.18)] sm:rounded-[34px]"
        role="dialog"
        aria-labelledby={titleId}
        aria-describedby={leadId}
        style={{
          background:
            "linear-gradient(180deg,#fffef9 0%,#fff9ee 100%) padding-box, linear-gradient(135deg,#ffc4de 0%,#ffe5a8 28%,#b2f0d4 58%,#a9dbff 80%,#d9bfff 100%) border-box",
        }}
        data-testid="word-preview"
      >
        <header className="relative grid shrink-0 place-items-center overflow-hidden px-3 pt-7 pb-2 sm:pt-9">
          <img
            src={`${BASE}img/ui/menu-rainbow-arch.webp`}
            alt=""
            className="pointer-events-none absolute top-0 left-1/2 w-56 -translate-x-1/2 sm:w-72"
          />
          <h3
            id={titleId}
            className="text-ink relative rounded-full bg-[#fffef8]/95 px-3 py-1 text-center text-xl font-black sm:text-2xl"
          >
            <RubyText text={t("preview.title")} />
          </h3>
        </header>

        <div className="pretty-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-2 pt-1 pb-3 sm:gap-4 sm:px-5">
          {/* 公式ネクマックスの 案内吹き出し */}
          <div className="mx-auto flex shrink-0 items-center gap-2 rounded-[24px] border-2 border-[#cce8fa] bg-[linear-gradient(90deg,#f0faff,#fffcf2)] px-3 py-1 shadow-2xs sm:gap-3 sm:px-4 sm:py-2">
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
          <div className="flex shrink-0 flex-wrap justify-center gap-3 px-1 py-2 sm:gap-4">
            {words.map((w, idx) => {
              const st = cardStyles[idx % cardStyles.length]!;
              return (
                <button
                  key={w.id}
                  type="button"
                  className={`group relative flex w-[calc((100%-0.75rem)/2)] min-w-0 flex-col items-center gap-1.5 overflow-hidden rounded-[20px] border-[2.5px] px-2 pt-3 pb-2 transition duration-150 hover:-translate-y-1 active:translate-y-0.5 sm:w-40 sm:gap-2.5 sm:rounded-[26px] sm:px-3 sm:pt-4 sm:pb-3.5 ${st.shell}`}
                  onClick={(e) => {
                    wordTrigger.current = e.currentTarget;
                    playActions.openWord(w.id);
                  }}
                  data-testid={`word-preview-card-${w.id}`}
                >
                  <span aria-hidden className={`absolute inset-x-0 top-0 h-2.5 ${st.band}`} />
                  <div
                    className={`mt-1 grid size-24 max-w-full place-items-center overflow-hidden rounded-[16px] border-2 bg-white shadow-inner transition group-hover:scale-[1.03] sm:size-28 sm:rounded-[20px] [&_img]:size-full [&_span]:text-5xl ${st.frame}`}
                  >
                    <WordPicture word={w} size="md" />
                  </div>
                  <span className="text-ink max-w-full text-center text-lg leading-[1.7] font-black break-words sm:text-xl">
                    <RubyText text={w.word} />
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-cocoa text-center text-sm font-extrabold sm:text-base">
            <RubyText text={t("preview.tap")} />
          </p>
        </div>
        <footer className="flex shrink-0 justify-center border-t border-[#e8d9bf] bg-[#fff9ec] px-4 pt-2.5 pb-3.5">
          <button
            ref={startRef}
            type="button"
            className="btn btn-primary min-h-12 w-full rounded-full px-6 py-2 text-xl sm:w-auto sm:min-w-52"
            onClick={() => playActions.closeWords()}
            data-testid="word-preview-go"
          >
            <RubyText text={t("preview.go")} /> <span aria-hidden="true">▶</span>
          </button>
        </footer>
      </div>
    </div>
  );
}

import { Fragment, useState } from "react";
import { useLocation } from "wouter";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { IconPlay } from "@/ui/icons";

const PAGES: { key: UiKey; pose: string }[] = [
  { key: "story.1", pose: "hello" },
  { key: "story.2", pose: "build" },
  { key: "story.3", pose: "guide" },
  { key: "story.4", pose: "guide" },
  { key: "story.5", pose: "cheer" },
];

/**
 * ストーリー（はじめに読む話）。1画面1文。
 * 読みもの として 気持ちよく: カードの 大きさは ページを めくっても 変わらない（中の 絵と 文だけが ぽんと 出る）。
 * 文は 文節の 切れ目で 折り返す。前の ページにも タイトルにも いつでも もどれる（行き止まりを 作らない）。
 */
export function StoryScreen() {
  const [, navigate] = useLocation();
  const [page, setPage] = useState(0);
  const p = PAGES[page] ?? PAGES[0]!;
  const last = page === PAGES.length - 1;
  return (
    <main className="bg-pastel-page relative grid h-full place-items-center overflow-hidden p-4">
      {/* 春の飾り（絵が届くまでは CSS の 丸い ぼかしだけ） */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="bg-sakura/45 absolute -top-20 -left-24 h-80 w-80 rounded-full blur-3xl" />
        <span className="bg-leaf/20 absolute -right-28 -bottom-24 h-96 w-96 rounded-full blur-3xl" />
        <span className="bg-sakura/30 absolute top-1/4 -right-16 h-56 w-56 rounded-full blur-3xl" />
      </div>

      <button
        type="button"
        className="btn btn-ghost absolute top-5 right-5 min-h-12 px-6 text-lg"
        onClick={() => navigate("/")}
        data-testid="story-to-title"
      >
        <RubyText text={t("settings.toTitle")} />
      </button>

      <div className="glass-light relative flex w-full max-w-3xl flex-col items-center gap-4 rounded-[32px] px-6 pt-12 pb-7 text-center sm:px-12">
        <span className="nameplate absolute -top-5 left-8 text-xl [--p-bg:var(--color-teal-btn)]">
          <RubyText text={t("story.title")} />
        </span>
        <span className="pill pill-cocoa absolute top-4 right-5 px-3.5 py-0.5 text-base tabular-nums">
          {page + 1} / {PAGES.length}
        </span>

        <div className="pop flex flex-col items-center gap-3" key={page}>
          <div className="relative grid h-48 w-48 place-items-center">
            <span
              aria-hidden
              className="bg-sky-soft absolute inset-2 rounded-full border-4 border-white shadow-[inset_0_-6px_0_rgb(35_130_207/0.08),0_6px_14px_rgb(var(--shadow-rgb)/0.12)]"
            />
            <img
              src={`${import.meta.env.BASE_URL}img/nexmax/${p.pose}.webp`}
              alt=""
              className="bob relative h-44 w-44 drop-shadow-[0_6px_8px_rgba(74,52,38,0.16)]"
              draggable={false}
            />
          </div>
          {/* 2行ぶんの 高さを いつも 取る（ページで カードの 高さが 変わらない） */}
          <div className="grid min-h-[4.2em] place-items-center text-[26px] leading-[2.1]">
            <p className="text-ink max-w-[640px] font-extrabold text-balance">
              <Phrases text={t(p.key)} />
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5" aria-hidden>
          {PAGES.map((_, i) => (
            <span
              key={i}
              className={`rounded-full transition-all duration-200 ${
                i === page
                  ? "bg-leaf-btn h-3.5 w-8"
                  : i < page
                    ? "bg-leaf-btn/45 h-3 w-3"
                    : "bg-line-2 h-3 w-3"
              }`}
            />
          ))}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {page > 0 && (
            <button
              type="button"
              className="btn btn-ghost min-h-13 min-w-32 text-lg"
              onClick={() => setPage(page - 1)}
              data-testid="story-prev"
            >
              <RubyText text={t("settings.back")} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary min-h-13 min-w-48 text-lg"
            onClick={() => (last ? navigate("/") : setPage(page + 1))}
            data-testid="story-next"
          >
            <RubyText text={t(last ? "story.close" : "story.next")} />
            {!last && <IconPlay className="next-nudge h-4 w-4" />}
          </button>
        </div>
      </div>
    </main>
  );
}

/** 文節（空白の 切れ目）ごとに まとめて、文節の 途中で 行が 折れない ように する。 */
function Phrases({ text }: { text: string }) {
  return text.split(" ").map((phrase, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="inline-block whitespace-nowrap">
        <RubyText text={phrase} />
      </span>
    </Fragment>
  ));
}

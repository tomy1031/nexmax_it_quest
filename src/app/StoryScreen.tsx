import { useState } from "react";
import { useLocation } from "wouter";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

const PAGES: { key: UiKey; pose: string }[] = [
  { key: "story.1", pose: "hello" },
  { key: "story.2", pose: "build" },
  { key: "story.3", pose: "guide" },
  { key: "story.4", pose: "guide" },
  { key: "story.5", pose: "cheer" },
];

/** ストーリー（はじめに読む話）。1画面1文。nanobanana 3 の虹空背景＋虹枠カード。 */
export function StoryScreen() {
  const [, navigate] = useLocation();
  const [page, setPage] = useState(0);
  const p = PAGES[page] ?? PAGES[0]!;
  const last = page === PAGES.length - 1;
  return (
    <main
      className="bg-pastel-page relative grid h-full place-items-center overflow-hidden p-4"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(255,255,255,0.28), rgba(255,248,242,0.45)), url(${BASE}img/ui/pastel-sky.webp)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div
        className="glass-rainbow pop relative flex w-full max-w-2xl flex-col items-center gap-6 rounded-[34px] p-8 text-center"
        key={page}
      >
        <span className="rounded-full bg-[linear-gradient(180deg,#3aa5f0,#1979c8)] px-4 py-1 text-sm font-extrabold text-white shadow-xs">
          <RubyText text={t("story.title")} />
        </span>
        <img
          src={`${BASE}img/nexmax/${p.pose}.webp`}
          alt=""
          className="bob h-40 w-40 drop-shadow-[0_8px_14px_rgba(74,52,38,0.2)]"
        />
        <p className="text-ink text-2xl leading-loose font-extrabold">
          <RubyText text={t(p.key)} />
        </p>
        <div className="flex items-center gap-2">
          {PAGES.map((_, i) => (
            <span
              key={i}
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
        <button
          type="button"
          className="btn btn-primary min-w-48 text-lg"
          onClick={() => (last ? navigate("/") : setPage(page + 1))}
        >
          <RubyText text={t(last ? "story.close" : "story.next")} />
        </button>
      </div>
    </main>
  );
}

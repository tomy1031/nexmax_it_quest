import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { stopSpeak } from "@/lib/speak";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

const BASE = import.meta.env.BASE_URL;

const PAGES: { key: UiKey; pose: string }[] = [
  { key: "story.1", pose: "hello" },
  { key: "story.2", pose: "build" },
  { key: "story.3", pose: "guide" },
  { key: "story.4", pose: "guide" },
  { key: "story.5", pose: "cheer" },
];

/** ストーリー（はじめに読む話）。1画面1文。nanobanana 3 の春の虹空・浮島背景＋雲桜つき横型カード。 */
export function StoryScreen() {
  const [, navigate] = useLocation();
  const [page, setPage] = useState(0);
  const p = PAGES[page] ?? PAGES[0]!;
  const last = page === PAGES.length - 1;
  const text = t(p.key);

  useEffect(() => {
    stopSpeak();
  }, [page]);
  useEffect(() => () => stopSpeak(), []);

  return (
    <main
      className="bg-pastel-page relative grid h-full place-items-center overflow-hidden p-4"
      style={{
        backgroundImage: `url(${BASE}img/ui/bg-story-dream.webp)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div
        className="glass-rainbow pop relative flex w-full max-w-3xl flex-col items-center gap-6 rounded-[36px] px-8 py-8 sm:flex-row sm:items-center sm:gap-8 sm:px-10 sm:py-9"
        key={page}
      >
        {/* 右上と左下の ふわふわ雲＋桜の かざり */}
        <img
          src={`${BASE}img/ui/cloud-sakura.webp`}
          alt=""
          className="pointer-events-none absolute -top-9 -right-6 h-20 w-auto drop-shadow-[0_6px_12px_rgba(74,52,38,0.16)]"
        />
        <img
          src={`${BASE}img/ui/cloud-sakura.webp`}
          alt=""
          className="pointer-events-none absolute -bottom-7 -left-7 h-16 w-auto -scale-x-100 opacity-90 drop-shadow-[0_4px_10px_rgba(74,52,38,0.14)]"
        />

        {/* 左: 公式の ネクマックス */}
        <div className="relative flex shrink-0 flex-col items-center">
          <span className="mb-2 rounded-full bg-[linear-gradient(180deg,#3aa5f0,#1979c8)] px-4 pt-1 pb-0.5 text-xs leading-snug font-extrabold text-white shadow-xs">
            <RubyText text={t("story.title")} />
          </span>
          <img
            src={`${BASE}img/nexmax/${p.pose}.webp`}
            alt=""
            className="bob h-44 w-44 drop-shadow-[0_10px_16px_rgba(74,52,38,0.22)]"
          />
        </div>

        {/* 右: メッセージ・ステップ・聞く＆次へボタン */}
        <div className="flex min-w-0 flex-1 flex-col items-center gap-5 text-center sm:items-start sm:text-left">
          <p className="text-ink text-2xl leading-[2.15] font-extrabold sm:text-[1.65rem]">
            <RubyText text={text} />
          </p>
          <div className="flex w-full flex-wrap items-center justify-between gap-3 pt-1">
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
            <div className="flex flex-wrap items-center gap-2.5">
              <SpeakButton text={text} who="nexmax" testid="story-speak" />
              <button
                type="button"
                className="btn btn-primary min-w-40 rounded-full px-7 text-lg"
                onClick={() => (last ? navigate("/") : setPage(page + 1))}
              >
                <RubyText text={t(last ? "story.close" : "story.next")} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

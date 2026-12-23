import { useLocation } from "wouter";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * ステージ選択の「🎧 聞く 練習」の 札（「単語 セット」の となり。docs/design/16_社長の話.md §11）。
 * 押すと、ステージで 聞いた 話を もう 一度 聞いて 打つ 画面（/listen）へ。
 */
export function ListenShortcut({ wide }: { wide?: boolean }) {
  const [, navigate] = useLocation();
  return (
    <button
      type="button"
      className={`flex max-w-full items-center rounded-full border-2 border-[#a9d3f2] bg-[#eaf6ff]/95 pt-2 pb-1.5 shadow transition hover:-translate-y-0.5 ${wide ? "gap-2 px-3.5" : "gap-1.5 px-3"}`}
      onClick={() => {
        playSfx("click");
        navigate("/listen");
      }}
      data-testid="listen-open"
    >
      <span aria-hidden className={wide ? "text-base leading-none" : "text-sm leading-none"}>
        🎧
      </span>
      <span className={`text-ink text-xs font-extrabold ${wide ? "sm:text-sm" : ""}`}>
        <RubyText text={t("listenList.open")} />
      </span>
    </button>
  );
}

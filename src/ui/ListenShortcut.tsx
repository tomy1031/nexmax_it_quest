import { useLocation } from "wouter";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { EmojiPic } from "@/ui/EmojiPic";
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
      className="text-ink flex h-11 max-w-full items-center gap-2 rounded-full bg-[#fffaeb]/95 px-3.5 pt-1 shadow-[var(--lift-s)] transition hover:-translate-y-0.5 hover:bg-white"
      onClick={() => {
        playSfx("click");
        navigate("/listen");
      }}
      data-testid="listen-open"
    >
      <EmojiPic ch="🎧" className="-mt-1 text-xl" />
      <span className={`text-xs font-extrabold ${wide ? "sm:text-sm" : ""}`}>
        <RubyText text={t("listenList.open")} />
      </span>
    </button>
  );
}

import { useLocation } from "wouter";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/**
 * ステージ選択の 左下の「📒 単語 セット」の 札（docs/design/04_ことばと読む補助.md §12）。
 * 押すと 単語 セット（授業で 配る 20語・単語 テスト）の 画面へ。
 */
export function WordSetShortcut({ wide }: { wide?: boolean }) {
  const [, navigate] = useLocation();
  return (
    <button
      type="button"
      className="text-ink flex h-11 max-w-full items-center gap-2 rounded-full bg-[#fffaeb]/95 px-3.5 pt-1 shadow-[var(--lift-s)] transition hover:-translate-y-0.5 hover:bg-white"
      onClick={() => {
        playSfx("click");
        navigate("/words/w1");
      }}
      data-testid="wset-open"
    >
      <EmojiPic ch="📒" className="-mt-1 text-xl" />
      <span className={`text-xs font-extrabold ${wide ? "sm:text-sm" : ""}`}>
        <RubyText text={t("wset.open")} />
      </span>
    </button>
  );
}

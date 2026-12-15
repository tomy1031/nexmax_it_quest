import { useLocation } from "wouter";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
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
      className={`flex max-w-full items-center rounded-full border-2 border-[#f3c98e] bg-[#fff4df]/95 pt-2 pb-1.5 shadow transition hover:-translate-y-0.5 ${wide ? "gap-2 px-3.5" : "gap-1.5 px-3"}`}
      onClick={() => {
        playSfx("click");
        navigate("/words/w1");
      }}
      data-testid="wset-open"
    >
      <span aria-hidden className={wide ? "text-base leading-none" : "text-sm leading-none"}>
        📒
      </span>
      <span className={`text-ink text-xs font-extrabold ${wide ? "sm:text-sm" : ""}`}>
        <RubyText text={t("wset.open")} />
      </span>
    </button>
  );
}

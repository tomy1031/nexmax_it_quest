import { TIPS } from "@/ui/hud/TipCard";
import { t } from "@/lib/t";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/** 「困った ときに 見る」の 棚の 豆知識（content/tips.json の shelf: "komatta"）。 */
export const HELP_TIPS = Object.values(TIPS).filter((x) => x.shelf === "komatta");

/**
 * 豆知識ずかんの「困った ときに 見る」の 棚（docs/design/04_ことばと読む補助.md §15。tomy さん 2026-12-27）。
 * 役所・銀行・病院・ごみの 分け方などは、覚える 物では なく、要る ときに 見る 物。
 * ステージで 見て いなくても、いつでも 読める。
 */
export function TipShelf({ onOpen }: { onOpen: (id: string) => void }) {
  return (
    <section
      className="col-span-full flex flex-col gap-2 rounded-[1.4rem] bg-[#fff6dd] p-3"
      data-testid="tip-shelf"
    >
      <h3 className="flex items-center gap-2 text-lg font-extrabold">
        <EmojiPic ch="🧰" className="text-2xl" />
        <RubyText text={t("tips.shelf")} />
      </h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {HELP_TIPS.map((tip) => (
          <button
            key={tip.id}
            type="button"
            className="pick-card items-center text-left"
            onClick={() => onOpen(tip.id)}
            data-testid={`tip-shelf-${tip.id}`}
          >
            <RubyText text={tip.title} />
          </button>
        ))}
      </div>
    </section>
  );
}

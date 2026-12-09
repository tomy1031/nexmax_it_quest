import { useEffect } from "react";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { WHYS, whyById } from "@/lib/whys";
import { playActions, usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { TipView } from "@/ui/hud/TipCard";

/**
 * 「日本の なぜ？」の カード（docs/design/07_好奇心と日本の生活.md §6）。3D の 中の むらさきの 印を 押すと 出る。
 * 形は 豆知識と 同じ。開いた ときに ずかんに 入り、見つけた 数を 出す。台本は 待たない。
 */
export function WhyCard() {
  const id = usePlay((s) => s.why);
  const why = id ? whyById(id) : undefined;
  const found = useGame((s) => s.whys.length);
  useEffect(() => {
    if (why) useGame.getState().findWhy(why.id);
  }, [why]);
  if (!why) return null;
  return (
    <div
      className="scrim fade-in pointer-events-auto absolute inset-0 z-[60] grid place-items-center p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <TipView
        key={why.id}
        tip={why}
        label={t("why.label")}
        testid="why"
        onClose={() => playActions.closeWhy()}
        note={
          <p
            className="bg-grape-soft text-grape-deep self-start rounded-full px-4 py-1 text-base font-extrabold"
            data-testid="why-count"
          >
            <RubyText text={t("why.found", { n: found, all: WHYS.length })} />
          </p>
        }
      />
    </div>
  );
}

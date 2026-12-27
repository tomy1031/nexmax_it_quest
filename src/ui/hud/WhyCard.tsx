import { useEffect } from "react";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { BASHO, isBasho, NAZE, whyById } from "@/lib/whys";
import { playActions, usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { TipView } from "@/ui/hud/TipCard";

/**
 * 「日本の なぜ？」の カード（docs/design/07_好奇心と日本の生活.md §6）。3D の 中の むらさきの 印を 押すと 出る。
 * 町の 場所（id が basho- で 始まる。桃色の ピン）も 同じ カードで 出す（題の 札だけ「町の 場所」）。
 * 問いを 先に 出し、「答えを 見る」を 押すと 答えが 出る（町の 場所は 問いでは ないので、すぐ 全部 出す）。
 * 形は 豆知識と 同じ。開いた ときに ずかんに 入り、見つけた 数を 出す。台本は 待たない。
 */
export function WhyCard() {
  const id = usePlay((s) => s.why);
  const why = id ? whyById(id) : undefined;
  const basho = Boolean(id && isBasho(id));
  // 町の 場所と 日本の なぜ？は、ずかんの 別の たなに 集まる（数も 別に 出す）
  const found = useGame((s) => s.whys.filter((w) => isBasho(w) === basho).length);
  useEffect(() => {
    if (why) useGame.getState().findWhy(why.id);
  }, [why]);
  if (!why) return null;
  return (
    <div
      className="veil pointer-events-auto absolute inset-0 z-[60] grid place-items-center p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <TipView
        key={why.id}
        tip={why}
        label={t(basho ? "basho.label" : "why.label")}
        testid="why"
        ask={!basho}
        onClose={() => playActions.closeWhy()}
        note={
          <p className="text-cocoa text-base font-extrabold" data-testid="why-count">
            <RubyText
              text={t(basho ? "basho.found" : "why.found", {
                n: found,
                all: (basho ? BASHO : NAZE).length,
              })}
            />
          </p>
        }
      />
    </div>
  );
}

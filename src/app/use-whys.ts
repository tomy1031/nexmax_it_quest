import { useMemo } from "react";
import { isStageHidden } from "@/app/stage-order";
import type { Tip } from "@/content/schema";
import { useAppSettings } from "@/lib/app-settings";
import { useGame } from "@/lib/store";
import { isBasho, shownWhys } from "@/lib/whys";

/** 「日本の なぜ？」か「町の 場所」の、学生に 見せる 一覧と、見つけた 数（隠した ステージの 物は 入れない）。 */
export function useWhyList(kind: "why" | "basho"): { list: readonly Tip[]; found: number } {
  const whys = useGame((s) => s.whys);
  const openUntil = useAppSettings((s) => s.openUntil);
  return useMemo(() => {
    const list = shownWhys(whys, (stage) => isStageHidden(openUntil, stage)).filter(
      (w) => isBasho(w.id) === (kind === "basho"),
    );
    return { list, found: list.filter((w) => whys.includes(w.id)).length };
  }, [whys, openUntil, kind]);
}

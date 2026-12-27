import { useMemo } from "react";
import { stageOrderFor, type StageNode } from "@/app/stage-order";
import { useAppSettings } from "@/lib/app-settings";

/** 学生に 見せる ステージの 並び（管理者の 画面で 決めた 並び。隠した ステージは 入らない）。 */
export function useStageOrder(): readonly StageNode[] {
  const openUntil = useAppSettings((s) => s.openUntil);
  return useMemo(() => stageOrderFor(openUntil), [openUntil]);
}

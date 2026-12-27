import { ADMIN_STAGES } from "@/app/admin/stages";
import {
  classOpenAreas,
  stageOrderFor,
  stageStates,
  type SavedStages,
  type StageState,
} from "@/app/stage-order";
import { isLocked } from "@/lib/progress-rules";
import { renamedSection } from "@/lib/section-splits";
import type { UiKey } from "@/lib/t";

export interface RequiredStageLink {
  stageId: string;
  titleKey: UiKey;
  actionKey: "cert.nextRequiredStart" | "cert.nextRequiredResume";
  href: string;
  sectionId?: string;
}

interface NextOptions {
  afterStageId?: string;
  unlockAll?: boolean;
  sectionExempt?: boolean;
}

const required = ({ node }: StageState) => node.road === "work" && !node.optionalExperience;

/**
 * 地図は既定の授業推薦を使う。修了証からは現在の仕事より先だけを見る。
 * 直後に必要な仕事が開いていなければ、それを飛ばさず地図に戻る。
 * URL の先でも StageRunner が授業の場面制限を確認する。
 */
export function nextRequiredStage(
  saved: SavedStages,
  openUntil: Record<string, string> | null,
  { afterStageId, unlockAll = false, sectionExempt = false }: NextOptions = {},
): RequiredStageLink | null {
  const states = stageStates(saved, unlockAll, classOpenAreas(openUntil), stageOrderFor(openUntil));
  let next: StageState | undefined;
  if (afterStageId !== undefined) {
    const current = states.findIndex(
      ({ node }) => node.save === afterStageId && node.road === "work",
    );
    if (current < 0 || !states[current]?.cleared) return null;
    next = states.slice(current + 1).find((s) => required(s) && !s.cleared);
  } else {
    next = states.find((s) => s.next && required(s) && !s.cleared);
  }
  if (!next?.open) return null;

  const stageId = next.node.save;
  const ids = ADMIN_STAGES.find((s) => s.id === stageId)?.sections.map((s) => s.id);
  const start = ids?.[0];
  if (!ids || !start) return null;
  const savedSection = saved[stageId]?.section;
  const section = savedSection && renamedSection(stageId, savedSection);
  const sectionId = section && ids.includes(section) ? section : undefined;
  if (!sectionExempt && isLocked(ids, stageId, sectionId ?? start, openUntil)) return null;
  return {
    stageId,
    titleKey: next.node.labelKey,
    actionKey: sectionId ? "cert.nextRequiredResume" : "cert.nextRequiredStart",
    href: sectionId
      ? `/stage/${stageId}?from=${encodeURIComponent(sectionId)}`
      : `/stage/${stageId}`,
    ...(sectionId ? { sectionId } : {}),
  };
}

export const AME_DELAY_SECTION = "a03-delay";
export const isOptionalStageExperience = (stageId: string) =>
  stageId === "lunch" || stageId === "konbini";

/** 名指しした体験のみ。必修の会社連絡・安全・技術は飛ばさない。 */
export function experienceSkip(stageId: string, sectionId: string): "later" | "rain" | null {
  if (!sectionId) return null;
  if (isOptionalStageExperience(stageId)) return "later";
  if (stageId === "ame" && (sectionId === "a01-kasa" || sectionId === "a02-street")) return "rain";
  return null;
}

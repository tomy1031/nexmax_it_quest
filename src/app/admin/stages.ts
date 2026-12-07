import stage1Json from "@content/stages/stage1.json";
import stage2Json from "@content/stages/stage2.json";
import stage3Json from "@content/stages/stage3.json";
import type { StageFile } from "@/content/schema";

/** 先生の 画面で 使う ステージと 場面の 一覧（id と 題だけ）。 */
export interface StageInfo {
  no: number;
  id: string;
  title: string;
  sections: { id: string; title: string }[];
}

export const ADMIN_STAGES: StageInfo[] = [stage1Json, stage2Json, stage3Json].map((j, i) => {
  const s = j as StageFile;
  return {
    no: i + 1,
    id: s.id,
    title: s.title,
    sections: s.sections.map((x) => ({ id: x.id, title: x.title })),
  };
});

/** 場面の 題（どの ステージでも さがす）。見つからなければ id。 */
export function sectionTitle(stageId: string, sectionId: string): string {
  const st = ADMIN_STAGES.find((s) => s.id === stageId);
  return st?.sections.find((x) => x.id === sectionId)?.title ?? sectionId;
}

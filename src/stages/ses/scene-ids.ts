import type { SceneId } from "@/content/schema";

/** SES の ステージ（スキルシートと 面接）の 新しい 場面の 名前（docs/design/12_スキルシートと面接.md §10）。 */
const SES_SCENES = ["neon-tower", "neon-meeting"] as const;

export function isSesScene(id: SceneId): boolean {
  return (SES_SCENES as readonly string[]).includes(id);
}

import type { SceneId } from "@/content/schema";
import { NeonMeetingScene } from "@/stages/ses/NeonMeetingScene";
import { NeonTowerScene } from "@/stages/ses/NeonTowerScene";

/** 台本の scene の名前 → 3D の場面（SES の ステージ）。 */
export function SesScene({ id }: { id: SceneId }) {
  switch (id) {
    case "neon-tower":
      return <NeonTowerScene />;
    case "neon-meeting":
      return <NeonMeetingScene />;
    default:
      return null;
  }
}

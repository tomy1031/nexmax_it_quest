import type { SceneId } from "@/content/schema";
import { NeonLobbyScene } from "@/stages/ses/NeonLobbyScene";
import { NeonMeetingScene } from "@/stages/ses/NeonMeetingScene";
import { NeonOfficeScene } from "@/stages/ses/NeonOfficeScene";
import { NeonShokudoScene } from "@/stages/ses/NeonShokudoScene";
import { NeonTowerScene } from "@/stages/ses/NeonTowerScene";

/** 台本の scene の名前 → 3D の場面（SES の ステージ）。 */
export function SesScene({ id }: { id: SceneId }) {
  switch (id) {
    case "neon-tower":
      return <NeonTowerScene />;
    case "neon-meeting":
      return <NeonMeetingScene />;
    case "neon-lobby":
      return <NeonLobbyScene />;
    case "neon-office":
      return <NeonOfficeScene />;
    case "neon-shokudo":
      return <NeonShokudoScene />;
    default:
      return null;
  }
}

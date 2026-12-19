import type { SceneId } from "@/content/schema";
import { OsakaCastleScene } from "@/stages/ido/OsakaCastleScene";

/** 台本の scene の名前 → 3D の場面（自社開発 IDO の ステージ）。 */
export function IdoScene({ id }: { id: SceneId }) {
  switch (id) {
    case "osaka-castle":
      return <OsakaCastleScene />;
    default:
      return null;
  }
}

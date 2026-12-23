import type { SceneId } from "@/content/schema";
import { MgSiteScene } from "@/stages/juta/MgSiteScene";

/** 台本の scene の名前 → 3D の場面（受託の 本編）。 */
export function JutaScene({ id }: { id: SceneId }) {
  switch (id) {
    case "mg-site":
      return <MgSiteScene />;
    default:
      return null;
  }
}

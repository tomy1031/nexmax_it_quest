import type { Mesh, Object3D } from "three";

interface OutlinePart {
  mesh: Mesh;
  originalVisibility: boolean;
}

/** ネクマックスの GLB に入っている、りんかく線だけの部品を拾う。 */
export function findNexmaxOutlines(root: Object3D): OutlinePart[] {
  const outlines: OutlinePart[] = [];
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (
      mesh.isMesh &&
      mesh.name.endsWith("_outline") &&
      !Array.isArray(mesh.material) &&
      mesh.material.name === "outline"
    ) {
      outlines.push({ mesh, originalVisibility: mesh.visible });
    }
  });
  return outlines;
}

/** 見えるかだけを変える。元の形、色、親子のつながりと動きは変えない。 */
export function showNexmaxOutlines(parts: OutlinePart[], show: boolean): void {
  for (const { mesh, originalVisibility } of parts) mesh.visible = show && originalVisibility;
}

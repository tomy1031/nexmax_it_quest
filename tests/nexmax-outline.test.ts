import { readFileSync } from "node:fs";
import { Group, Mesh, MeshBasicMaterial, SphereGeometry } from "three";
import { describe, expect, it } from "vitest";
import { findNexmaxOutlines, showNexmaxOutlines } from "@/three/nexmax-outline";

describe("ネクマックスの りんかく線", () => {
  it("かるい画面では線の部品だけ消し、動きと表情、本体、元のモデルにはさわらない", () => {
    const geometry = new SphereGeometry();
    const inks = new MeshBasicMaterial({ color: "#17303d" });
    inks.name = "outline";
    const shell = new MeshBasicMaterial({ color: "#3b80ca" });
    shell.name = "vinyl";
    const model = new Group();
    const mesh = (name: string, material = shell, visible = true) => {
      const part = new Mesh(geometry, material);
      part.name = name;
      part.visible = visible;
      model.add(part);
      return part;
    };
    const source = mesh("helmet_outline", inks);
    mesh("handR_fist_outline", inks, false);
    const body = mesh("helmet_mesh");
    mesh("features_happy");
    mesh("features_surprised", shell, false);
    mesh("not_an_outline_part", inks);
    mesh("plate_outline", shell);
    const copy = model.clone(true);
    const parts = findNexmaxOutlines(copy);
    expect(parts.map(({ mesh }) => mesh.name)).toEqual(["helmet_outline", "handR_fist_outline"]);
    showNexmaxOutlines(parts, false);
    expect(copy.getObjectByName("helmet_outline")?.visible).toBe(false);
    expect(copy.getObjectByName("helmet_mesh")).toMatchObject({
      visible: true,
      material: body.material,
      geometry,
    });
    expect(copy.getObjectByName("features_happy")?.visible).toBe(true);
    expect(copy.getObjectByName("features_surprised")?.visible).toBe(false);
    expect(copy.getObjectByName("not_an_outline_part")?.visible).toBe(true);
    expect(copy.getObjectByName("plate_outline")?.visible).toBe(true);
    expect(source.visible).toBe(true);

    showNexmaxOutlines(parts, true);
    expect(copy.getObjectByName("helmet_outline")).toMatchObject({ visible: true, material: inks });
    expect(copy.getObjectByName("handR_fist_outline")?.visible).toBe(false);
  });

  it("配布するモデルの線は独立した材質の部品で、アニメーションと表情を残している", () => {
    const glb = readFileSync(new URL("../public/models/nexmax/nexmax.glb", import.meta.url));
    const definition = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as {
      nodes: Array<{ name: string; mesh?: number }>;
      meshes: Array<{ primitives: Array<{ material: number }> }>;
      materials: Array<{ name: string }>;
      animations: Array<{ name: string }>;
    };
    const outlines = definition.nodes.filter((node) => node.name.endsWith("_outline"));
    expect(outlines).toHaveLength(16);
    for (const node of outlines) {
      expect(
        definition.meshes[node.mesh!]?.primitives.map(
          (part) => definition.materials[part.material]?.name,
        ),
      ).toEqual(["outline"]);
    }
    expect(definition.animations.map(({ name }) => name).sort()).toEqual(
      [
        "dash",
        "face_determined",
        "face_happy",
        "face_surprised",
        "face_worried",
        "hurt",
        "idle",
        "jump",
        "punch",
        "punchL",
        "run",
        "sit",
        "walk",
        "wave",
      ].sort(),
    );
  });
});

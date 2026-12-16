import { readFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { nexmaxLightFace } from "@/three/nexmax-face";

type Accessor = {
  bufferView: number;
  byteOffset?: number;
  count: number;
  type: "SCALAR" | "VEC3";
  componentType: 5123 | 5126;
};
type Json = {
  nodes: { name: string; mesh?: number }[];
  meshes: {
    primitives: { indices: number; attributes: { POSITION: number; COLOR_0: number } }[];
  }[];
  bufferViews: { byteOffset?: number }[];
  accessors: Accessor[];
};

const file = readFileSync(new URL("../public/models/nexmax/nexmax.glb", import.meta.url));
const jsonEnd = 20 + file.readUInt32LE(12);
const asset = JSON.parse(file.subarray(20, jsonEnd).toString()) as Json;
function accessor(id: number) {
  const a = asset.accessors[id]!;
  const bytesPerValue = a.componentType === 5126 ? 4 : 2;
  const size = a.type === "VEC3" ? 3 : 1;
  const start =
    jsonEnd + 8 + (asset.bufferViews[a.bufferView]?.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const buffer = Uint8Array.from(
    file.subarray(start, start + a.count * size * bytesPerValue),
  ).buffer;
  const array = a.componentType === 5126 ? new Float32Array(buffer) : new Uint16Array(buffer);
  return new BufferAttribute(array, size);
}

function geometry(name: string) {
  const node = asset.nodes.find((node) => node.name === name);
  const part = node?.mesh === undefined ? undefined : asset.meshes[node.mesh]?.primitives[0];
  if (!part) throw new Error("Missing face mesh: " + name);
  return new BufferGeometry()
    .setAttribute("position", accessor(part.attributes.POSITION))
    .setAttribute("color", accessor(part.attributes.COLOR_0))
    .setIndex(accessor(part.indices));
}

const faces = ["happy", "determined", "worried", "surprised"] as const;
describe.each(faces)("ネクマックスの %s の 表情", (face) => {
  it("青い帯と口の濃いふちだけ除き、眉、赤い口や歯は全て残す", () => {
    const name = "features_" + face;
    const source = geometry(name);
    const old = Array.from(source.index!.array);
    const smooth = nexmaxLightFace(source, name);
    expect(nexmaxLightFace(source, name)).toBe(smooth);
    expect(smooth.getAttribute("position")).toBe(source.getAttribute("position"));
    expect(smooth.getAttribute("color")).toBe(source.getAttribute("color"));
    expect(smooth.index!.count / 3).toBe(1008);
    const left: number[] = [];
    for (let i = 0; i < old.length; i += 3) {
      const firstInTriangle = old[i]!;
      // 公式GLBの頂点順: 眉(0〜303)、口のふち、口と歯(401〜641)、青い帯。
      if (firstInTriangle < 304 || (firstInTriangle >= 401 && firstInTriangle < 642))
        left.push(...old.slice(i, i + 3));
    }
    expect(Array.from(smooth.index!.array)).toEqual(left);
    expect(Array.from(source.index!.array)).toEqual(old);
  });

  it("目の形・白い光・中心の黒は変えず、黒い目の外周だけを軽くする", () => {
    const name = "eyeballs_" + face;
    const source = geometry(name);
    const original = source.getAttribute("color");
    const light = nexmaxLightFace(source, name);
    const color = light.getAttribute("color");
    expect(light.index).toBe(source.index);
    expect(light.getAttribute("position")).toBe(source.getAttribute("position"));
    expect(color).not.toBe(original);
    expect(nexmaxLightFace(source, name)).toBe(light);
    let changed = 0;
    for (let i = 0; i < color.count; i++) {
      if (color.getX(i) === original.getX(i)) continue;
      expect(original.getX(i)).toBeLessThan(0.03);
      expect(color.getX(i)).toBeGreaterThan(original.getX(i));
      changed++;
    }
    expect(changed).toBe(80);
    expect(color.getX(0)).toBe(original.getX(0)); // 黒目の中心
    expect(color.getX(161)).toBe(original.getX(161)); // 光の点
    expect(nexmaxLightFace(source, "helmet_mesh")).toBe(source);
  });
});

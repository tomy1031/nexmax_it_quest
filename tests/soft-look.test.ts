import * as THREE from "three";
import { afterEach, describe, expect, it } from "vitest";
import { autoSurface, box, cyl, merge, paint } from "@/factory/kit";
import { SURFACE_NAMES, surfCode } from "@/factory/surface-atlas";
import { useSettings } from "@/lib/store";

/** 丸い かど・材質の 模様（docs/design/28_画面の見た目の底上げ.md §8）。 */

const triangles = (g: THREE.BufferGeometry) => g.getAttribute("position").count / 3;
const first = useSettings.getState().quality;
afterEach(() => useSettings.getState().setSettings({ quality: first }));

describe("丸い かどの 箱", () => {
  it("大きさは 変わらず、三角形は 44 まで", () => {
    useSettings.getState().setSettings({ quality: "normal" });
    const g = box(1, 0.5, 0.8, "#ffffff");
    expect(triangles(g)).toBe(44);
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3()).toArray();
    [1, 0.5, 0.8].forEach((v, i) => expect(size[i]).toBeCloseTo(v, 5));
  });

  it("どの 面も 外を 向く（うら返しの 面が 無い）", () => {
    useSettings.getState().setSettings({ quality: "normal" });
    const p = box(1, 0.5, 0.8, "#ffffff").getAttribute("position");
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1).sub(a);
      c.fromBufferAttribute(p, i + 2).sub(a);
      expect(b.cross(c).dot(a)).toBeGreaterThan(0);
    }
  });

  it("画質「かるい」・小さい 物・大きい かべは ふつうの 箱（12）", () => {
    useSettings.getState().setSettings({ quality: "normal" });
    expect(triangles(box(0.05, 0.02, 0.05, "#ffffff"))).toBe(12);
    expect(triangles(box(8, 3, 0.2, "#ffffff"))).toBe(12);
    expect(triangles(box(1, 0.5, 0.8, "#ffffff", { round: 0 }))).toBe(12);
    useSettings.getState().setSettings({ quality: "low" });
    expect(triangles(box(1, 0.5, 0.8, "#ffffff"))).toBe(12);
  });
});

describe("材質の 模様", () => {
  it("茶色の 長い 物は 木目、白い 大きな 面は しっくい、小さい 物と はっきりした 色は なし", () => {
    expect(autoSurface("#a9744a", 1.2, 0.05, 0.6)).toBe("wood");
    expect(autoSurface("#fffaf0", 6, 3, 0.1)).toBe("plaster");
    expect(autoSurface("#a9744a", 0.1, 0.05, 0.1)).toBeNull();
    expect(autoSurface("#2f7fd6", 2, 2, 0.1)).toBeNull();
  });

  it("番号は 0〜255 に 入る（1バイトで 持つ）", () => {
    for (const n of SURFACE_NAMES) {
      const code = surfCode(n, "up");
      expect(code).toBeGreaterThan(0);
      expect(code).toBeLessThan(256);
    }
    expect(surfCode(null)).toBe(0);
  });

  it("模様や 向きの 無い 形が まざって いても、1つに まとめられる", () => {
    const bare = paint(new THREE.BoxGeometry(1, 1, 1), "#ffffff");
    bare.deleteAttribute("surf");
    bare.deleteAttribute("normal");
    const g = merge([box(1, 1, 1, "#a9744a"), cyl(0.2, 1, "#ffffff"), bare]);
    expect(g.getAttribute("surf").count).toBe(g.getAttribute("position").count);
    expect(g.getAttribute("normal").array).toBeInstanceOf(Int8Array);
  });
});

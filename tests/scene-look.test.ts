import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildTown } from "@/factory/town-backdrop";
import { LIGHT_SHADOW_TAPS } from "@/three/SceneShadows";

/** 画面の 見た目の 底上げ（docs/design/28_画面の見た目の底上げ.md）。弱い PC の 負担が ふえない ように 見はる。 */
describe("場面の 見た目の 負担", () => {
  const triangles = (g: THREE.BufferGeometry | null) =>
    g ? (g.index ? g.index.count : g.getAttribute("position").count) / 3 : 0;

  it("まわりの 町は、どの 種類でも 三角形が 4万より 少ない", () => {
    for (const kind of ["machi", "city", "sato"] as const)
      for (const night of [false, true]) {
        const t = buildTown({ kind, night, landmark: "tower" }, "spring");
        const n = triangles(t.town) + triangles(t.lights);
        expect(n, `${kind} ${night}`).toBeGreaterThan(500);
        expect(n, `${kind} ${night}`).toBeLessThan(40_000);
      }
  });

  it("かげの 読み取りは 2回に へらして ある（three.js の 中身が 変わったら 気づく）", () => {
    // 点の 光の かげ（使って いない）の 前まで
    const chunk = THREE.ShaderChunk.shadowmap_pars_fragment.split("getPointShadow")[0];
    expect(chunk).toContain(LIGHT_SHADOW_TAPS);
    expect(chunk).not.toMatch(/float phi = interleavedGradientNoise/);
  });
});

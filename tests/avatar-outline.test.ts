import { describe, expect, it } from "vitest";
import { faceShapeOf } from "../src/lib/store";
import { avatarHeadGeometry, shapeHeadPoint } from "../src/three/avatar-head";
import { recommendationsFor } from "../src/three/avatar-presets";

describe("顔の形と髪の収まり", () => {
  it("元の保存と未対応の値は今までの形を使い、形ごとにだけジオメトリを共有する", () => {
    expect(faceShapeOf(undefined)).toBe("classic");
    expect(faceShapeOf("future-shape")).toBe("classic");
    expect(faceShapeOf("oval")).toBe("oval");
    const classic = avatarHeadGeometry("classic");
    expect(avatarHeadGeometry(faceShapeOf(undefined))).toBe(classic);
    expect(avatarHeadGeometry("oval")).toBe(avatarHeadGeometry("oval"));
    expect(avatarHeadGeometry("oval")).not.toBe(avatarHeadGeometry("softTaper"));
    expect(avatarHeadGeometry("oval").getAttribute("position").count).toBe(
      classic.getAttribute("position").count,
    );
  });

  it("目の外の幅とあごを変え、髪がかかる額・後頭部と目の中心は動かさない", () => {
    const temple = [0.81, -0.08, 0.58] as const;
    const cheek = [0.61, -0.63, 0.48] as const;
    for (const shape of ["oval", "softTaper"] as const) {
      expect(shapeHeadPoint(...temple, shape)[0]).toBeLessThan(
        shapeHeadPoint(...temple, "classic")[0],
      );
      for (const fixed of [
        [0.4, 0.7, 0.5],
        [0.7, -0.2, -0.6],
        [0.24, -0.07, 0.96],
      ] as const) {
        const [x, y, z] = fixed;
        expect(shapeHeadPoint(x, y, z, shape)).toEqual(shapeHeadPoint(x, y, z, "classic"));
      }
    }
    expect(shapeHeadPoint(...cheek, "softTaper")[0]).toBeLessThan(
      shapeHeadPoint(...cheek, "oval")[0],
    );
  });
});

describe("おすすめ一覧", () => {
  it("女性・男性で候補が違い、自由コーデも両方に残る", () => {
    for (const figure of ["f", "m"] as const) {
      const list = recommendationsFor(figure);
      expect(list.some((p) => p.patch.figure === figure && p.patch.outfit === "suit")).toBe(true);
      expect(list.some((p) => p.id === "frog")).toBe(true);
      expect(list.some((p) => p.patch.figure && p.patch.figure !== figure)).toBe(false);
    }
    const all = recommendationsFor("all");
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    expect(recommendationsFor("f", true)[0]?.patch.outfit).toBe("suit");
  });
});

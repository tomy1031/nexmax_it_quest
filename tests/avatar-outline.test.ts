import { Vector3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { faceShapeOf, type FaceShape } from "../src/lib/store";
import {
  FACE,
  HEAD_RAW,
  avatarHeadGeometry,
  earScale,
  wornFaceShape,
} from "../src/three/avatar/head";
import { HAIRS } from "../src/three/avatar/hair/index";
import { recommendationsFor } from "../src/three/avatar-presets";

const pointsOf = (g: BufferGeometry, k = 1) => {
  const p = g.getAttribute("position");
  return Array.from({ length: p.count }, (_, i) =>
    new Vector3().fromBufferAttribute(p, i).multiplyScalar(k),
  );
};
/** 頭の 点（m。頭の まん中が 原点）。 */
const headOf = (shape: FaceShape) => pointsOf(avatarHeadGeometry(shape), 1 / HEAD_RAW);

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

  it("ほおとあごの細さは形ごとに変わり、髪がかかる額・後頭部は外へ出ず、目の中心は動かない", () => {
    const wide = (shape: FaceShape, y: number) =>
      Math.max(
        ...headOf(shape)
          .filter((p) => Math.abs(p.y - y) < 0.015)
          .map((p) => p.x),
      );
    for (const shape of ["oval", "softTaper"] as const) {
      expect(wide(shape, -0.13)).toBeLessThan(wide("classic", -0.13) - 0.01);
      expect(wide(shape, -0.16)).toBeLessThan(wide("classic", -0.16) - 0.01);
      const classic = headOf("classic");
      headOf(shape).forEach((p, i) => {
        // どの 髪型も ふっくらの 頭に 合わせて ある
        if (p.y > FACE.eyeY) expect(p.length()).toBeLessThan(classic[i]!.length() + 0.001);
        if (Math.hypot(p.x - FACE.eyeX, p.y - FACE.eyeY) < 0.02 && p.z > 0)
          expect(Math.abs(p.z - classic[i]!.z)).toBeLessThan(0.004);
      });
    }
    expect(wide("softTaper", -0.16)).toBeLessThan(wide("oval", -0.16));
  });
  it("どの髪型も、横の髪が左右の目にかからない", () => {
    for (const [id, hair] of Object.entries(HAIRS)) {
      const near = pointsOf(hair!.make("none").hair)
        .filter((p) => p.z > 0.05 && Math.abs(p.y - FACE.eyeY) < 0.015)
        .map((p) => Math.abs(p.x));
      expect(Math.min(9, ...near), id).toBeGreaterThan(FACE.eyeX + 0.05);
    }
  });
});

describe("ゲーム内の着用状態", () => {
  it("着ぐるみの開口は従来のままで、着替えても設定は失わない", () => {
    expect(wornFaceShape({ outfit: "casual" })).toBe("classic");
    for (const faceShape of ["oval", "softTaper"] as const) {
      expect(wornFaceShape({ outfit: "kigurumi", faceShape })).toBe("classic");
      expect(wornFaceShape({ outfit: "suit", faceShape })).toBe(faceShape);
      expect(earScale(faceShape)).toBeLessThan(earScale("classic"));
    }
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

describe("生成した正面・斜めの輪郭をゲームの顔に合わせる", () => {
  it("元の顔には陰を足さず、新しい形では目の中心の色を変えない", () => {
    expect(avatarHeadGeometry("classic").hasAttribute("color")).toBe(false);
    for (const shape of ["oval", "softTaper"] as const) {
      const g = avatarHeadGeometry(shape);
      const p = g.getAttribute("position"),
        tint = g.getAttribute("color");
      expect(tint.count).toBe(p.count);
      const mid = Array.from({ length: p.count }, (_, i) => i).find(
        (i) =>
          p.getZ(i) > 0.25 &&
          Math.abs(p.getX(i) - FACE.eyeX) < 0.02 &&
          Math.abs(p.getY(i) - FACE.eyeY) < 0.02,
      );
      expect(mid).toBeDefined();
      expect(tint.getX(mid!)).toBe(1);
      expect(tint.getY(mid!)).toBe(1);
      expect(tint.getZ(mid!)).toBe(1);
    }
  });
});

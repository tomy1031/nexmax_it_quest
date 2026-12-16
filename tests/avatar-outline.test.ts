import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { faceShapeOf } from "../src/lib/store";
import {
  AVATAR_HEAD_RADIUS,
  avatarHeadGeometry,
  drapeHair,
  earScale,
  shapeHeadPoint,
  wornFaceShape,
} from "../src/three/avatar-head";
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

describe("ゲーム内の着用状態", () => {
  it("着ぐるみの開口は従来のままで、着替えても設定は失わない", () => {
    expect(wornFaceShape({ outfit: "casual" })).toBe("classic");
    for (const faceShape of ["oval", "softTaper"] as const) {
      expect(wornFaceShape({ outfit: "kigurumi", faceShape })).toBe("classic");
      expect(wornFaceShape({ outfit: "suit", faceShape })).toBe(faceShape);
      expect(earScale(faceShape)).toBeLessThan(earScale("classic"));
    }
  });

  it("髪は元データを変えず、左右のこめかみだけを同じ角度で目の方へ寄せる", () => {
    const g = new BufferGeometry();
    const pos = new Float32BufferAttribute(
      [-0.27, -0.02, 0.16, 0.27, -0.02, 0.16, 0, 0.33, 0, -0.2, -0.05, -0.23, 0.2, -0.05, -0.23],
      3,
    );
    g.setAttribute("position", pos);
    g.setIndex([0, 1, 2, 2, 3, 4]);
    const original = pos.array.slice();
    const offset = new Vector3();
    expect(drapeHair(g, offset, "longwave", "classic")).toBe(g);
    expect(drapeHair(g, offset, "buzz", "oval")).toBe(g);
    const next = drapeHair(g, offset, "longwave", "oval");
    expect(drapeHair(g, offset, "longwave", "softTaper")).toBe(next);
    expect(next.index?.count).toBe(g.index?.count);
    const p = next.getAttribute("position");
    expect(p.count).toBe(pos.count);
    expect(p.getX(1)).toBeLessThan(pos.getX(1));
    expect(p.getX(1)).toBeGreaterThan(0.19);
    expect(p.getZ(1)).toBeGreaterThan(pos.getZ(1));
    expect(p.getX(0)).toBeCloseTo(-p.getX(1));
    expect(p.getZ(0)).toBeCloseTo(p.getZ(1));
    expect(Array.from(p.array).slice(6)).toEqual(Array.from(original).slice(6));
    expect(pos.array).toEqual(original);
    expect(drapeHair(g, offset, "longwave", "classic")).toBe(g);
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
          Math.abs(p.getX(i) - 0.11) < 0.02 &&
          Math.abs(p.getY(i) + 0.055) < 0.02,
      );
      expect(mid).toBeDefined();
      expect(tint.getX(mid!)).toBe(1);
      expect(tint.getY(mid!)).toBe(1);
      expect(tint.getZ(mid!)).toBe(1);
    }
  });
  it("ロングウェーブの横髪は目尻にかからず、頬の外へ左右同じだけ流れる", () => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 0, 0.1, 0, 0.1, 0, 0], 3));
    g.setAttribute("color", new Float32BufferAttribute(new Float32Array(12).fill(1), 4));
    g.setIndex([0, 1, 2]);
    const offset = new Vector3(0, -0.86, 0);
    const next = drapeHair(g, offset, "longwave", "oval");
    expect(drapeHair(g, offset, "longwave", "softTaper")).toBe(next);
    expect(drapeHair(g, offset, "longwave", "classic")).toBe(g);
    const p = next.getAttribute("position");
    expect(next.getAttribute("color").count).toBe(p.count);
    expect(next.getAttribute("normal").count).toBe(p.count);
    expect(next.index!.count - g.index!.count).toBeLessThan(3000 * 3);
    expect(Array.from(next.index!.array).every((i) => i < p.count)).toBe(true);
    const edge = (side: number, y: number) => {
      let x = Infinity;
      for (let i = 3; i < p.count; i++) {
        const u = (p.getX(i) * side) / AVATAR_HEAD_RADIUS;
        if (u > 0 && Math.abs((p.getY(i) + offset.y) / AVATAR_HEAD_RADIUS - y) < 0.037)
          x = Math.min(x, u);
      }
      return x;
    };
    const temple = edge(1, -0.195);
    expect(temple).toBeGreaterThan(0.74);
    expect(temple).toBeLessThan(0.8);
    expect(edge(-1, -0.195)).toBeCloseTo(temple, 5);
    expect(edge(1, -0.44)).toBeGreaterThan(temple + 0.03);
    expect(edge(1, 0.08)).toBeGreaterThan(temple + 0.02);
    expect(g.getAttribute("position").count).toBe(3);
  });
});

import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AREA_DEFS as AREAS } from "@/app/stage-order";
import { Craft, earth, frame, type Site } from "@/three/planet/craft";
import { district, districtAnchor } from "@/three/planet/facades";
import { AREA_GLOBE_COORDS, PLANET_RADIUS } from "@/three/planet/planet-layout";
import { river, waterfront } from "@/three/planet/quays";
import { loopRailPoint } from "@/three/planet/rail-path";
import { Vector3 } from "three";

describe("大阪の川辺の模型", () => {
  it("エリアの札はすべて別の絵で、各玄関はエリアの位置と一致する", () => {
    expect(new Set(AREAS.map((area) => area.iconImg)).size).toBe(AREAS.length);
    for (const { id, iconImg } of AREAS) {
      expect(existsSync("public/" + iconImg)).toBe(true);
      const { site, yaw, lift, tilt } = districtAnchor(id);
      const { lon, lat } = AREA_GLOBE_COORDS[id];
      expect(site).toEqual([lon, lat]);
      const anchor = new Vector3().setFromMatrixPosition(frame(site, yaw, lift, tilt));
      expect(anchor.distanceTo(earth(site))).toBeCloseTo(lift, 6);
      expect(anchor.length()).toBeGreaterThan(PLANET_RADIUS);
      expect(Math.abs(lat - river(lon))).toBeGreaterThan(12);
    }
  });
  it.each([true, false])("軽量=%s で建物ごとに一つの有限な描画メッシュを生成", (low) => {
    for (const { id } of AREAS) {
      const block = new Craft(false, low);
      district(block, id);
      const geom = block.build();
      expect(geom.index!.count).toBeGreaterThan(120);
      expect(geom.getAttribute("position").count).toBe(geom.getAttribute("color").count);
      expect(Array.from(geom.getAttribute("position").array).every(Number.isFinite)).toBe(true);
      expect(geom.boundingSphere!.radius).toBeLessThan(0.89);
      geom.dispose();
    }
  });
  it("川は裏側でも連続し、列車の周回路に重ならない", () => {
    const rail = new Vector3();
    for (let lon = -180; lon <= 180; lon++) {
      expect(river(lon)).toBeCloseTo(river(lon + 360), 5);
      expect(Math.abs(river(lon) - river(lon + 0.1))).toBeLessThan(0.1);
      const site: Site = [lon, river(lon)];
      loopRailPoint((lon * Math.PI) / 180, PLANET_RADIUS, rail);
      expect(earth(site).distanceTo(rail)).toBeGreaterThan(0.34);
    }
    const dock = new Craft(true, true);
    waterfront(dock);
    const shape = dock.build();
    expect(shape.boundingSphere!.radius).toBeLessThan(2.4);
    shape.dispose();
  });
});

import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AREA_DEFS } from "@/app/stage-order";
import { Craft, earth, frame, type Site } from "@/three/planet/craft";
import { district, districtAnchor, districtLookOf } from "@/three/planet/facades";
import { AREA_GLOBE_COORDS, PLANET_RADIUS } from "@/three/planet/planet-layout";
import { coast } from "@/three/planet/coast";
import { poles, Water } from "@/three/planet/poles";
import { clearings, river, waterfront } from "@/three/planet/quays";
import { loopRailPoint } from "@/three/planet/rail-path";
import { Vector3 } from "three";

describe("大阪の川辺の模型", () => {
  it("札の絵は建物と同じ形の絵で、各玄関はエリアの座標と一致する", () => {
    for (const { id, iconImg } of AREA_DEFS) {
      expect(existsSync("public/" + iconImg)).toBe(true);
      expect(iconImg).toBe(`img/ui/district-${districtLookOf[id]}.webp`);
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
    for (const { id } of AREA_DEFS) {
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
  it("エリアの建物どうしは重ならない", () => {
    const ids = AREA_DEFS.map((a) => a.id);
    for (const a of ids)
      for (const b of ids)
        if (a < b)
          expect(
            earth(districtAnchor(a).site).distanceTo(earth(districtAnchor(b).site)),
          ).toBeGreaterThan(0.6);
  });
  it("名所の 木を 植えない 所は、川の 上や エリアの 建物に かからない", () => {
    for (const [lon, lat] of clearings) {
      if (lat > 40) continue;
      expect(Math.abs(lat - river(lon))).toBeGreaterThan(9);
      for (const { id } of AREA_DEFS)
        expect(earth([lon, lat]).distanceTo(earth(districtAnchor(id).site))).toBeGreaterThan(0.4);
    }
  });
  it.each([true, false])("北と 南（軽量=%s）は 数が 有限で、海は 線路の 南に ある", (low) => {
    const c = new Craft(false, low);
    const water = new Water(false);
    poles(c, water, []);
    for (const shape of [c.build(), water.build()]) {
      expect(Array.from(shape.getAttribute("position").array).every(Number.isFinite)).toBe(true);
      expect(shape.index!.count / 3).toBeLessThan(low ? 5000 : 20000);
      shape.dispose();
    }
    const rail = new Vector3();
    for (let lon = -180; lon < 180; lon += 3) {
      loopRailPoint((lon * Math.PI) / 180, PLANET_RADIUS, rail);
      expect((Math.asin(rail.y / PLANET_RADIUS) * 180) / Math.PI).toBeGreaterThan(coast(lon) + 3);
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

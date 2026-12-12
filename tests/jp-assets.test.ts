import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  atlasUv,
  cutBand,
  extractJpSection,
  footOffset,
  glbFileOf,
  hexRgb,
  isGlassMaterial,
  jpCreditSection,
  keepName,
  moveOf,
  packAtlas,
  recolorHit,
  replaceJpSection,
  sizeTable,
} from "../scripts/jp_assets_lib.ts";
import { isAtlas, isGlass, makeJpMaterial } from "@/factory/jp-props";
import assetsJp from "../assets-jp.json";

/** 日本の 3D 素材の 取り寄せ（scripts/fetch_assets_jp.mjs）と 置く 部品（src/factory/jp-props.tsx）。 */
describe("日本の 3D 素材", () => {
  it("pick と drop で 形を 選ぶ", () => {
    expect(keepName("CVS_Door", ["CVS_"])).toBe(true);
    expect(keepName("CVT_Door", ["CVS_"])).toBe(false);
    expect(keepName("anything")).toBe(true);
    expect(keepName("CVS_Sign", ["CVS_"], ["CVS_Sign"])).toBe(false);
  });

  it("動かす量は いちばん長い 先頭が 勝つ", () => {
    const move: Record<string, [number, number, number]> = { RF_: [0, -3, 0], RF_X: [1, 0, 0] };
    expect(moveOf("RF_Roof", move)).toEqual([0, -3, 0]);
    expect(moveOf("RF_Xtra", move)).toEqual([1, 0, 0]);
    expect(moveOf("GF_A", move)).toBeNull();
    expect(moveOf("GF_A")).toBeNull();
  });

  it("階を 抜くと 間の 三角形は 消え、上は 下がり、たての かべは 絵が のびない", () => {
    // 0: たての かべ（y 0〜10）／1: 抜く 階の 窓（y 5〜6）／2: 屋根（y 10）
    const pos = [
      0, 0, 0, 0, 10, 0, 1, 0, 0, 0, 5, 1, 0, 6, 1, 1, 5, 1, 0, 10, 2, 1, 10, 2, 0, 10, 3,
    ];
    const uv = [0, 1, 0, -9, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const idx = cutBand(pos, uv, [0, 1, 2, 3, 4, 5, 6, 7, 8], 4, 10);
    expect(idx).toEqual([0, 1, 2, 6, 7, 8]);
    expect(pos[4]).toBeCloseTo(4); // かべの 上は 屋根の 高さへ
    expect(uv[3]).toBeCloseTo(-3); // v は 高さあたり -1 の まま
    expect(pos[19]).toBeCloseTo(4); // 屋根は 6 下がる
    expect(pos[1]).toBe(0); // 下の 点は そのまま
  });

  it("足もとの まん中を 原点に する", () => {
    expect(footOffset([2, 1, -4], [6, 5, 0])).toEqual([-4, -1, 2]);
    expect(footOffset([-1, 0, -1], [1, 3, 1])).toEqual([0, 0, 0]);
  });

  it("CC0 で なければ 止まる。GLB は API の download_url を 使う", () => {
    const files = [
      { role: "fbx_zip", download_url: "https://x/a.zip?dl=1", size: 1, sha256: "a" },
      { role: "glb", download_url: "https://x/b.glb?dl=1", size: 2, sha256: "b" },
    ];
    expect(glbFileOf({ slug: "s", license: "CC0-1.0", files })).toEqual({
      download_url: "https://x/b.glb?dl=1",
      size: 2,
      sha256: "b",
    });
    expect(() => glbFileOf({ slug: "s", license: "CC-BY-4.0", files })).toThrow();
    expect(() => glbFileOf({ slug: "s", license: "CC0-1.0", files: [] })).toThrow();
  });

  it("CREDITS.md の 節を 入れかえても、ほかの 節は 残る", () => {
    const sec = jpCreditSection([
      { file: "town/a", slug: "kit-a" },
      { file: "town/b", slug: "kit-a" },
    ]);
    expect(sec).toContain("https://3d.freegameui.net/models/kit-a");
    expect(sec).toContain("public/models/jp/town/a.glb・public/models/jp/town/b.glb");
    const base = "# 3D モデルのクレジット\n\n## polyfork\n\n- X by Polyfork\n";
    const once = replaceJpSection(base, sec);
    expect(once).toContain("- X by Polyfork");
    expect(extractJpSection(once)).toBe(sec);
    const sec2 = jpCreditSection([{ file: "town/c", slug: "kit-c" }]);
    const twice = replaceJpSection(once, sec2);
    expect(twice).toContain("- X by Polyfork");
    expect(twice).toContain("kit-c");
    expect(twice).not.toContain("kit-a");
  });

  it("色の 置きかえ と ガラスの 見分け", () => {
    expect(hexRgb("#2f7fd1")).toEqual([47, 127, 209]);
    expect(() => hexRgb("blue")).toThrow();
    expect(recolorHit([90, 92, 98], [89, 93, 97])).toBe(true);
    expect(recolorHit([120, 92, 98], [89, 93, 97])).toBe(false);
    expect(isGlassMaterial("MAT_KK_GlassClear", 1, "OPAQUE")).toBe(true);
    expect(isGlassMaterial("MAT_wall", 0.3, "BLEND")).toBe(true);
    expect(isGlassMaterial("MAT_wall", 1, "OPAQUE")).toBe(false);
  });

  it("絵を 1枚に まとめる 並べ方: 重ならず、のりしろの 中に 収まる", () => {
    const tiles = [
      { w: 512, h: 512 },
      { w: 256, h: 512 },
      { w: 512, h: 372 },
      { w: 48, h: 16 },
      { w: 8, h: 8 },
    ];
    const pad = 8;
    const { width, height, rects } = packAtlas(tiles, pad);
    expect(width % 4).toBe(0);
    expect(height % 4).toBe(0);
    rects.forEach((r, i) => {
      expect(r.w).toBe(tiles[i]!.w);
      expect(r.h).toBe(tiles[i]!.h);
      expect(r.x - pad).toBeGreaterThanOrEqual(0);
      expect(r.y - pad).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w + pad).toBeLessThanOrEqual(width);
      expect(r.y + r.h + pad).toBeLessThanOrEqual(height);
      rects.forEach((o, j) => {
        if (i === j) return;
        const apart =
          r.x + r.w + pad <= o.x - pad ||
          o.x + o.w + pad <= r.x - pad ||
          r.y + r.h + pad <= o.y - pad ||
          o.y + o.h + pad <= r.y - pad;
        expect(apart).toBe(true);
      });
    });
    expect(atlasUv({ x: 8, y: 16, w: 32, h: 64 }, 64, 128)).toEqual([0.125, 0.125, 0.5, 0.5]);
  });

  it("まとめた 絵の 素材は、折りかえしの 描き方を 足す（パステルは 残す）", () => {
    expect(isAtlas("JpAtlas")).toBe(true);
    expect(isAtlas("JpAtlasMask")).toBe(true);
    expect(isAtlas("MAT_wall")).toBe(false);
    const m = makeJpMaterial(
      new THREE.MeshStandardMaterial({ name: "JpAtlas", map: new THREE.Texture() }),
      true,
    ) as THREE.MeshStandardMaterial;
    const shader = {
      uniforms: {},
      vertexShader: "void main() {\n#include <uv_vertex>\n}",
      fragmentShader:
        "void main() {\n#include <map_fragment>\n#include <color_fragment>\n#include <emissivemap_fragment>\n}",
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain("attribute vec4 jpAtlas;");
    expect(shader.fragmentShader).toContain("fract(vMapUv)");
    expect(shader.fragmentShader).toContain("textureGrad");
    expect(shader.fragmentShader).toContain("pastelTint");
    expect(m.customProgramCacheKey()).toContain("jp-atlas");
  });

  it("大きさの 表に 合計が 出る", () => {
    const t = sizeTable([
      { file: "a", kb: 10, maxKB: 20, size: [1, 2, 3] },
      { file: "b", kb: 5, maxKB: 20, size: [1, 1, 1] },
    ]);
    expect(t).toContain("| 合計 | 15 |");
  });

  it("assets-jp.json の 形が 正しく、上限が 決まりの 中に ある", () => {
    const files = new Set<string>();
    for (const m of assetsJp.models) {
      expect(m.slug).toMatch(/^[a-z0-9-]+$/);
      expect(files.has(m.file)).toBe(false);
      files.add(m.file);
      // 1ファイル 1.5MB まで（大きい建物だけ 2.5MB まで。docs/design/12_日本の3D素材.md §3）
      expect(m.maxKB).toBeLessThanOrEqual(2500);
      // 絵は 512・1024 px（食べ物と 小さい 物だけ 256 px。§6「食べ物」）
      expect([256, 512, 1024]).toContain(m.tex);
    }
  });

  it("置く 部品の 素材: 金属は 0、ガラスは 半透明、光る物は 残す", () => {
    const map = new THREE.Texture();
    const wall = makeJpMaterial(
      new THREE.MeshStandardMaterial({ name: "wall", map, metalness: 1, roughness: 0.2 }),
      true,
    ) as THREE.MeshStandardMaterial;
    expect(wall.map).toBe(map);
    expect(wall.metalness).toBe(0);
    expect(wall.roughness).toBeCloseTo(0.85);
    expect(wall.vertexColors).toBe(true);
    const glass = makeJpMaterial(
      new THREE.MeshStandardMaterial({ name: "Glass" }),
      false,
    ) as THREE.MeshStandardMaterial;
    expect(glass.transparent).toBe(true);
    expect(glass.opacity).toBeLessThan(1);
    const lamp = makeJpMaterial(
      new THREE.MeshStandardMaterial({ name: "lamp", emissive: new THREE.Color("#ff0000") }),
      false,
    ) as THREE.MeshStandardMaterial;
    expect(lamp.emissive.r).toBeGreaterThan(0.5);
    expect(isGlass("window", 1, false)).toBe(false);
    expect(isGlass("x", 0.4, true)).toBe(true);
  });
});

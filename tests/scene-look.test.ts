import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildTown } from "@/factory/town-backdrop";
import { FLAT } from "@/factory/kit";
import { clearLook, look, mirrorTarget } from "@/factory/look";
import { floorMaterial, SURFACE_NAMES } from "@/factory/surface-atlas";
import { useSettings } from "@/lib/store";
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

/** 3Dの 光と 空気（docs/design/33_3Dの光と空気.md）。three.js の 中身が 変わって 差しこみ口が 消えたら 気づく。 */
describe("3Dの 光と 空気", () => {
  // 画面カードの 無い PC の「かるい」の ふり（模様の 絵を 読みに 行かない）
  const renderer = {
    getContext: () => ({
      getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }),
      getParameter: () => "SwiftShader",
    }),
  } as unknown as THREE.WebGLRenderer;

  function built(m: THREE.Material, lib: "basic" | "standard") {
    useSettings.setState({ quality: "low" });
    const from = THREE.ShaderLib[lib];
    const shader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: from.vertexShader,
      fragmentShader: from.fragmentShader,
    };
    m.onBeforeCompile(shader as never, renderer);
    return shader;
  }

  it("床の 絵は、足もとの かげ・明かり・うつりこみを 読む（どの 模様でも）", () => {
    for (const surf of [null, ...SURFACE_NAMES]) {
      const s = built(floorMaterial(new THREE.Texture(), surf), "basic");
      for (const f of ["lookGround(vSurfP)", "lookPool(vSurfP)", "lookSheen(vSurfP"])
        expect(s.fragmentShader, `${surf}`).toContain(f);
      expect(s.uniforms.lookAo).toBe(look.lookAo);
    }
  });

  it("工場の 部品は、日なたと 日かげ・うつりこみ・葉の ゆれを 持つ", () => {
    const s = built(FLAT, "standard");
    expect(s.fragmentShader).toContain("lookGround(wp)");
    expect(s.fragmentShader).toContain("lookMirror(wp");
    expect(s.fragmentShader).toContain("lookSunK");
    expect(s.vertexShader).toContain("lookSway(transformed)");
    expect(s.uniforms.lookEnv).toBe(look.lookEnv);
  });

  it("うつりこみの 絵は、画面と 同じ 計算式で 写す（ちがうと、歩きはじめに 画面が 止まる）", () => {
    const t = mirrorTarget(64);
    expect(t).toMatchObject({ isXRRenderTarget: true });
    expect(t.texture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(t.texture.type).toBe(THREE.HalfFloatType);
    // three.js が、この 印を 見て 色の 出し方を 決めて いる
    const three = readFileSync(
      "node_modules/three/src/renderers/webgl/WebGLPrograms.js",
      "utf8",
    ).replace(/\s+/g, " ");
    expect(three).toContain(
      "outputColorSpace: ( currentRenderTarget === null ) ? renderer.outputColorSpace : ( currentRenderTarget.isXRRenderTarget === true ? currentRenderTarget.texture.colorSpace",
    );
  });

  it("場面が 出る 前と、うつりこみを 作らない PC では、うつりこみの 計算を しない", () => {
    clearLook();
    expect(look.lookEnvAt.value.w).toBe(0);
    expect(look.lookAoAt.value.w).toBe(0);
    for (const lib of [floorMaterial(new THREE.Texture(), "stone")])
      expect(built(lib, "basic").fragmentShader).toMatch(/lookEnvAt\.w;\s*if \(shine > 0\.01\)/);
  });
});

describe("場面の 部品", () => {
  it("どの ファイルも、エラーなしで 読みこめる（あとで 決める 値を 先に 使うと、公開した 版では だまって こわれる）", async () => {
    const files = {
      ...import.meta.glob("../src/three/**/*.tsx"),
      ...import.meta.glob("../src/stages/**/*.tsx"),
      ...import.meta.glob("../src/factory/**/*.{ts,tsx}"),
    };
    expect(Object.keys(files).length).toBeGreaterThan(150);
    const bad: string[] = [];
    for (const [path, load] of Object.entries(files))
      await load().catch((e: unknown) => bad.push(`${path}: ${String(e)}`));
    expect(bad).toEqual([]);
  }, 60_000);
});

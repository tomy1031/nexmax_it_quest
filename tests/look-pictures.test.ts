import { existsSync, readFileSync, readdirSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { SURFACE_NAMES } from "@/factory/surface-atlas";
import {
  cutBlack,
  cutKey,
  evenSurface,
  joinSides,
  promptFor,
  usedArea,
} from "../scripts/make_look_pictures.mjs";

/** 画像生成に 頼む 絵の 一覧（docs/codex/材質と景色の絵.md）と、置いて ある 絵が 合って いるか。 */

interface Picture {
  id: string;
  group: string;
  name: string;
  where: string;
  file: string;
  kind: "surface" | "art";
  gen: string;
  w: number;
  h: number;
  std?: number;
  /** 切りぬきの 色。 */
  key?: "green" | "magenta" | "black";
  /** 左右を つなぐ。 */
  wrap?: boolean | "both";
  /** 上から すける 所（0〜1）。 */
  fade?: number;
  /** 作る ます目 → 置く ます目。 */
  grid?: { from: [number, number]; to: [number, number]; count?: number; keep?: boolean };
  prompt: string;
}
const { pictures } = JSON.parse(readFileSync("tools/look_pictures/pictures.json", "utf8")) as {
  pictures: Picture[];
};

describe("頼む 絵の 一覧", () => {
  it("名前と 置き場所が 重ならない", () => {
    expect(new Set(pictures.map((p) => p.id)).size).toBe(pictures.length);
    expect(new Set(pictures.map((p) => p.file)).size).toBe(pictures.length);
  });

  it("絵が まだでも 動くように、同じ 名前・同じ 大きさの 仮の 絵が ある", async () => {
    for (const p of pictures) {
      expect(existsSync(p.file), p.file).toBe(true);
      const m = await sharp(p.file).metadata();
      expect([m.width, m.height], p.file).toEqual([p.w, p.h]);
    }
  });

  it("材質の 模様は、束の 名前と 同じ 物が 全部 ある", () => {
    const names = pictures.filter((p) => p.kind === "surface").map((p) => p.id);
    expect([...names].sort()).toEqual([...SURFACE_NAMES].sort());
  });

  it("場面に はる 絵は、全部 一覧に ある（頼み わすれが 無い）", () => {
    const listed = new Set(pictures.map((p) => p.file));
    const dir = "public/img/tex/art";
    // きまった 模様（青海波）と、上に 3D の 家が のる 地面は、プログラムで 描く ほうが 正しい
    const byProgram = ["seigaiha.webp", "town-ground.webp"];
    for (const f of readdirSync(dir))
      expect(listed.has(`${dir}/${f}`) || byProgram.includes(f), f).toBe(true);
  });

  it("ます目の 数と 形が 合う（切り出した 絵が 半分より 多く 残る）", () => {
    for (const p of pictures) {
      const [gw, gh] = p.gen.split("x").map(Number) as [number, number];
      if (!p.grid) continue;
      const count = p.grid.count ?? p.grid.to[0] * p.grid.to[1];
      expect(p.grid.from[0] * p.grid.from[1], p.id).toBeGreaterThanOrEqual(count);
      const made = gw / p.grid.from[0] / (gh / p.grid.from[1]);
      const put = p.w / p.grid.to[0] / (p.h / p.grid.to[1]);
      expect(Math.min(made / put, put / made), p.id).toBeGreaterThan(0.6);
    }
  });

  it("使う 所が せますぎない（小さく 作って のばさない）", () => {
    for (const p of pictures) {
      if (p.grid || p.kind === "surface") continue;
      const [w, h] = usedArea(p);
      expect(w * h, p.id).toBeGreaterThan(p.w * p.h * 0.5);
    }
  });

  it("指示の 文に、書いては いけない 言葉が 無い", () => {
    const never =
      /animal crossing|nintendo|nook|ghibli|disney|pixar|pokemon|\bthai|thailand|タイ|starbucks|7-eleven|lawson|familymart/i;
    for (const p of pictures) expect(promptFor(p), p.id).not.toMatch(never);
  });
});

describe("できた 絵を そろえる", () => {
  it("模様は 平均が まん中の 灰色に なり、左右・上下の つなぎ目が 消える", () => {
    const n = 64;
    const px = Uint8Array.from({ length: n * n }, (_, i) => 90 + (i % n) + Math.floor(i / n));
    const out = evenSurface(px, n, 0.05);
    const mean = out.reduce((s: number, v: number) => s + v, 0) / out.length / 255;
    expect(mean).toBeCloseTo(0.5, 1);
    const seam = (a: (i: number) => number) =>
      Array.from({ length: n }, (_, i) => Math.abs(a(i))).reduce((s, v) => s + v, 0) / n;
    expect(seam((y) => out[y * n]! - out[y * n + n - 1]!)).toBeLessThan(8);
    expect(seam((x) => out[x]! - out[(n - 1) * n + x]!)).toBeLessThan(8);
  });

  /** 1色の 点を ならべた 絵。 */
  const image = (w: number, h: number, at: (x: number, y: number) => number[]) =>
    Uint8Array.from(Array.from({ length: w * h }, (_, i) => at(i % w, Math.floor(i / w))).flat());

  it("赤むらさきの 地と、ふちの まざった 色だけが すける", () => {
    // 左から: 地・まざった 色・クリーム色（中身）
    const px = image(12, 6, (x) =>
      x < 5 ? [255, 0, 255, 255] : x === 5 ? [255, 120, 240, 255] : [255, 246, 230, 255],
    );
    cutKey(px, 12, 6);
    const alpha = (x: number) => px[(3 * 12 + x) * 4 + 3];
    expect([alpha(0), alpha(4), alpha(5), alpha(6), alpha(11)]).toEqual([0, 0, 0, 255, 255]);
  });

  it("黒い 地の 雲は、うすい 所ほど すけて、色は 白く もどる", () => {
    const px = cutBlack(
      image(3, 1, (x) =>
        x === 0 ? [0, 0, 0, 255] : x === 1 ? [95, 95, 100, 255] : [250, 250, 255, 255],
      ),
    );
    expect([px[3], px[11]]).toEqual([0, 255]);
    expect(px[7]).toBeGreaterThan(100);
    expect(px[7]).toBeLessThan(160);
    expect(px[4]).toBeGreaterThan(160);
  });

  it("桜の 桃色・葉の 緑・紺・むらさきは すけない", () => {
    for (const [r, g, b] of [
      [255, 180, 205],
      [80, 200, 60],
      [30, 40, 90],
      [150, 110, 200],
    ]) {
      const px = cutKey(
        image(8, 8, () => [r!, g!, b!, 255]),
        8,
        8,
      );
      expect(px[(4 * 8 + 4) * 4 + 3], `${r},${g},${b}`).toBe(255);
    }
  });

  it("左右を つなぐと、はしの 色の 段が 無くなる（2段に 切った 絵も）", () => {
    const [w, h, band] = [40, 2, 8];
    const ramp = (from: number) => image(w + band, h, (x) => [from + x, 0, 0, 255]);
    const one = joinSides([ramp(100)], w, h, band);
    // さいごの 点の 次は、のばした 帯の はじめ（140）に 近い
    expect(Math.abs(one[0]! - 140)).toBeLessThan(4);
    expect(one[20 * 4]).toBe(120);
    const two = joinSides([ramp(50), ramp(150)], w, h, band);
    expect(two.length).toBe(w * 2 * h * 4);
    expect(Math.abs(two[w * 4]! - 90)).toBeLessThan(4);
    expect(Math.abs(two[0]! - 190)).toBeLessThan(4);
  });
});

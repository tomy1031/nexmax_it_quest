import { describe, expect, it } from "vitest";
import { BROW_MOVES, BROW_SHAPES, browColor, browPoint, drawBrowPair } from "../src/three/brows";
import type { EyebrowStyle } from "../src/lib/store";

/** まゆの 向きと 形が 名前と 合って いること（tomy さん 2026-12-22「垂れ眉が垂れていない」）。 */
const BASIC = ["soft", "thick", "straight", "gentle", "arch", "sharp"] as const;
const FUN = ["tsunagari", "gokubuto", "maro", "hachi", "inazuma", "kirekomi"] as const;
const ends = (s: EyebrowStyle) => ({ inner: browPoint(s, 0)[1], outer: browPoint(s, 1)[1] });

interface Drawn {
  x: number;
  y: number;
  /** 何回目の ぬりか。 */
  fill: number;
}
/** 描いた 線の ふちの 点を、顔の まん中を 0・上を プラスに して 集める。 */
function draw(style: EyebrowStyle, expr = "normal"): Drawn[] {
  let m = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const pts: Drawn[] = [];
  let fill = 0;
  const mul = (n: number[]) => {
    const [a, b, c, d, e, f] = m as [number, number, number, number, number, number];
    const [g, h, i, j, k, l] = n as [number, number, number, number, number, number];
    m = [
      a * g + c * h,
      b * g + d * h,
      a * i + c * j,
      b * i + d * j,
      a * k + c * l + e,
      b * k + d * l + f,
    ];
  };
  const put = (x: number, y: number) =>
    void pts.push({
      x: m[0]! * x + m[2]! * y + m[4]!,
      y: -(m[1]! * x + m[3]! * y + m[5]!),
      fill,
    });
  const round = (x: number, y: number, rx: number, ry: number) => {
    for (let a = 0; a < 8; a++)
      put(x + rx * Math.cos((a * Math.PI) / 4), y + ry * Math.sin((a * Math.PI) / 4));
  };
  const ctx = {
    save: () => void stack.push(m),
    restore: () => void (m = stack.pop()!),
    translate: (x: number, y: number) => mul([1, 0, 0, 1, x, y]),
    scale: (x: number, y: number) => mul([x, 0, 0, y, 0, 0]),
    rotate: (r: number) => mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
    arc: (x: number, y: number, r: number) => round(x, y, r, r),
    ellipse: round,
    roundRect: (x: number, y: number, w: number, h: number) => {
      put(x, y);
      put(x + w, y);
      put(x, y + h);
      put(x + w, y + h);
    },
    moveTo: put,
    lineTo: put,
    beginPath() {},
    closePath() {},
    fill: () => void fill++,
  } as unknown as CanvasRenderingContext2D;
  drawBrowPair(ctx, style, "#000", 0, 0, 60, 512, expr);
  return pts;
}
const top = (p: Drawn[]) => Math.max(...p.map((q) => q.y));
const bottom = (p: Drawn[]) => Math.min(...p.map((q) => q.y));
const middle = (p: Drawn[]) => (top(p) + bottom(p)) / 2;
const sideOf = (p: Drawn[], side: number) => p.filter((q) => Math.sign(q.x) === side);
/** 片方の まゆの、内がわと 外がわの はしの 高さ。 */
function drawnEnds(style: EyebrowStyle, expr = "normal") {
  return ([-1, 1] as const).map((side) => {
    const own = sideOf(draw(style, expr), side);
    const xs = own.map((q) => Math.abs(q.x));
    const [near, far] = [Math.min(...xs), Math.max(...xs)];
    const w = (far - near) * 0.12;
    return {
      inner: middle(own.filter((q) => Math.abs(q.x) <= near + w)),
      outer: middle(own.filter((q) => Math.abs(q.x) >= far - w)),
    };
  });
}

describe("ふつうの まゆ", () => {
  it("たれまゆは 外がわが 下がり、きりっは 外がわが 上がる", () => {
    expect(ends("gentle").outer).toBeLessThan(ends("gentle").inner - 0.5);
    expect(ends("sharp").outer).toBeGreaterThan(ends("sharp").inner + 0.5);
    for (const e of drawnEnds("gentle")) expect(e.outer).toBeLessThan(e.inner);
    for (const e of drawnEnds("sharp")) expect(e.outer).toBeGreaterThan(e.inner);
  });

  it("まっすぐは 水平、あげまゆは やさしいより 高い 山", () => {
    expect(ends("straight").outer).toBeCloseTo(ends("straight").inner, 5);
    const rise = (s: EyebrowStyle) => browPoint(s, 0.5)[1] - (ends(s).inner + ends(s).outer) / 2;
    expect(rise("straight")).toBeLessThan(0.05);
    expect(rise("arch")).toBeGreaterThan(rise("soft") * 2);
  });

  it("線の 太さは、ふとめ だけが はっきり 太い", () => {
    for (const s of BASIC) {
      if (s === "thick") continue;
      expect(BROW_SHAPES[s].weight).toBeGreaterThan(0.9);
      expect(BROW_SHAPES[s].weight).toBeLessThan(1.25);
      expect(BROW_SHAPES.thick.weight).toBeGreaterThan(BROW_SHAPES[s].weight * 1.6);
    }
  });
});

describe("おもしろい まゆ", () => {
  it("つながりまゆは まん中で 切れず、まん中が 少し へこむ", () => {
    const p = draw("tsunagari");
    const center = p.filter((q) => Math.abs(q.x) < 6);
    expect(center.length).toBeGreaterThan(8);
    // まん中を またぐ ぬりが ある（左右を 別々に 描いた つなぎ目に ならない）
    const crossing = new Set(p.filter((q) => q.x < 0).map((q) => q.fill));
    expect(p.some((q) => q.x > 0 && crossing.has(q.fill))).toBe(true);
    const overEye = p.filter((q) => Math.abs(Math.abs(q.x) - 54) < 6);
    expect(middle(center)).toBeLessThan(middle(overEye));
    // ほかの まゆは、鼻の 上が あいて いる
    for (const s of [...BASIC, ...FUN])
      if (s !== "tsunagari")
        expect(
          draw(s).every((q) => Math.abs(q.x) > 15),
          s,
        ).toBe(true);
  });

  it("ごくぶとは ふとめより 太い", () => {
    const h = (s: EyebrowStyle) => top(sideOf(draw(s), 1)) - bottom(sideOf(draw(s), 1));
    expect(BROW_SHAPES.gokubuto.weight).toBeGreaterThan(BROW_SHAPES.thick.weight * 1.5);
    expect(h("gokubuto")).toBeGreaterThan(h("thick") * 1.3);
  });

  it("まろまゆは 小さい 点で、ほかの まゆより 高い", () => {
    const own = sideOf(draw("maro"), 1);
    const w = Math.max(...own.map((q) => q.x)) - Math.min(...own.map((q) => q.x));
    expect(w).toBeLessThan(30);
    expect(middle(own)).toBeGreaterThan(middle(sideOf(draw("soft"), 1)) + 5);
  });

  it("ハの字は たれまゆより 大きく 下がる", () => {
    const fall = (s: EyebrowStyle) => ends(s).inner - ends(s).outer;
    expect(fall("hachi")).toBeGreaterThan(fall("gentle") * 1.5);
    for (const e of drawnEnds("hachi")) expect(e.outer).toBeLessThan(e.inner);
  });

  it("いなずまは 上がって・下がって・上がる", () => {
    const y = BROW_SHAPES.inazuma.points.map((p) => p[1]);
    expect(y.slice(1).map((v, i) => Math.sign(v - y[i]!))).toEqual([1, -1, 1]);
  });

  it("きれこみは 外がわに すきまが 1つ", () => {
    const own = sideOf(draw("kirekomi"), 1)
      .map((q) => q.x)
      .sort((a, b) => a - b);
    const holes = own.slice(1).flatMap((x, i) => (x - own[i]! > 2.5 ? [(x + own[i]!) / 2] : []));
    expect(holes).toHaveLength(1);
    expect(holes[0]).toBeGreaterThan(60);
    expect(ends("kirekomi").outer).toBeGreaterThan(ends("kirekomi").inner);
  });
});

describe("表情の ときの まゆ", () => {
  it("左右は 鏡の 形", () => {
    for (const s of [...BASIC, ...FUN]) {
      const [l, r] = drawnEnds(s);
      expect(r!.inner, s).toBeCloseTo(l!.inner, 1);
      expect(r!.outer, s).toBeCloseTo(l!.outer, 1);
    }
  });

  it("びっくりは 選んだ 形の まま 上がる", () => {
    for (const s of [...BASIC, ...FUN]) {
      const a = draw(s);
      const b = draw(s, "surprised");
      expect(b.length, s).toBe(a.length);
      const d = b.map((q, i) => q.y - a[i]!.y);
      expect(Math.min(...d), s).toBeGreaterThan(4);
      expect(Math.max(...d) - Math.min(...d), s).toBeLessThan(0.01);
    }
  });

  it("困った 顔は 内がわが 上がり、考える 顔は 片方だけ 上がる（困った 顔に 見えない）", () => {
    for (const e of drawnEnds("straight", "troubled")) expect(e.inner).toBeGreaterThan(e.outer);
    const [l, r] = drawnEnds("straight", "thinking");
    expect(r!.inner).toBeGreaterThan(l!.inner);
    for (const a of BROW_MOVES.thinking!.innerUp) expect(a).toBeLessThanOrEqual(0);
  });

  it("髪の 色が ない 古い 保存でも 色が 決まる", () => {
    expect(browColor(undefined)).toBe(browColor("#4a3326"));
    expect(browColor(undefined)).not.toContain("NaN");
  });
});

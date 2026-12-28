import { pool, random } from "@/stages/travel-art/drawing";

/**
 * 木もれ日（画面の 外の 木の かげ）。うすい 青むらさきの かげと、葉の すき間から こぼれた 丸い 日。
 * かげは「かける 色」で ぬるので、下の 石や れんがの 色が のこる（はい色の しみに 見えない）。
 * 葉を ぜんぶ 1つの 形に して 1回で ぬる（重なっても こく ならず、ぼかしも 1回で すむ）。
 */
export function leafShade(
  ctx: CanvasRenderingContext2D,
  x: number,
  z: number,
  r: number,
  seed: number,
) {
  const rnd = random(seed);
  /** 木の 形の 中の 点（ふちは でこぼこ）。 */
  const spot = (k: number): [number, number] => {
    const a = rnd() * Math.PI * 2;
    const m = r * k * Math.sqrt(rnd()) * (0.86 + 0.24 * Math.sin(a * 5 + seed));
    return [x + Math.cos(a) * m, z + Math.sin(a) * m * 0.74];
  };
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  pool(ctx, x, z, r * 1.2, r * 0.9, "#e6e0ecc8");
  ctx.filter = "blur(2.5px)";
  ctx.fillStyle = "#cabfd4d8";
  ctx.beginPath();
  for (let i = 0; i < r * 22; i += 1) {
    // 葉の ふさ
    const [cx, cz] = spot(1);
    for (let k = 0; k < 11; k += 1) {
      const [lx, lz] = [cx + (rnd() - 0.5) * 0.52, cz + (rnd() - 0.5) * 0.36];
      const [w, d, t] = [0.07 + rnd() * 0.07, 0.038 + rnd() * 0.03, rnd() * Math.PI];
      ctx.moveTo(lx + Math.cos(t) * w, lz + Math.sin(t) * w);
      ctx.ellipse(lx, lz, w, d, t, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  ctx.filter = "none";
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < r * 26; i += 1) {
    const [cx, cz] = spot(1.05);
    const s = 0.05 + rnd() * rnd() * 0.16;
    pool(ctx, cx, cz, s * 1.35, s, "#fff4cfa0");
  }
  ctx.restore();
}

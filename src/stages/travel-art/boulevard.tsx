import { box } from "@/factory/kit";
import { Detail, Surface } from "./surfaces";
import { useCallback } from "react";
import { flowers, shade, storeEaves } from "./garden";
import { bud, random, pool, terrazzo, type Parts, type PaintFloor } from "./drawing";

function street(low: boolean) {
  const p: Parts = [],
    rnd = random(712);
  // 玄関を塞がないよう両側に 明るい木の格子と、つるの たれる 花だな。
  for (const sign of [-1, 1]) {
    const x = sign * 3.65;
    p.push(
      box(3.9, 0.2, 0.42, "#d9ab78", { pos: [x, 2.83, -0.12], surf: "wood" }),
      box(3.96, 0.05, 0.45, "#fbe3b4", { pos: [x, 2.7, -0.1], round: 0.02 }),
    );
    for (let i = 0; i < (low ? 8 : 15); i++) {
      const cx = x + ((i + 0.5) / (low ? 8 : 15) - 0.5) * 3.8,
        h = 0.12 + rnd() * 0.5;
      for (let j = 0; j <= Math.floor(6 * h) + 1; j++)
        p.push(
          bud(
            cx + 0.05 * Math.sin(j * 1.5),
            3.02 - 0.12 * j + (rnd() - 0.5) * 0.06,
            0.09 + rnd() * 0.05,
            (j ? 0.095 : 0.16) + 0.03 * rnd(),
            0.1 + 0.04 * rnd(),
            0.12,
            ["#6aa85c", "#8fc668", "#b2d97a", "#7ab864"][(i + j) % 4]!,
            i,
          ),
        );
      // つるの 間の 小さい 花
      if (i % 3 === 1)
        p.push(bud(cx, 3.08, 0.2, 0.08, 0.07, 0.08, i % 2 ? "#ffc2d4" : "#fff1c9", i));
    }
    for (let k = 0; k < 6; k++)
      p.push(
        box(0.06, 2.6, 0.07, "#d9ab78", {
          pos: [sign * (1.76 + k * 0.16), 1.37, -0.286],
          surf: "wood",
        }),
      );
    for (const y of [0.55, 1.5, 2.45])
      p.push(box(0.94, 0.06, 0.05, "#c99a68", { pos: [sign * 2.16, y, -0.25], surf: "wood" }));
  }
  storeEaves(p, 7.32, -0.33, 2.58, "#bf5240");
  storeEaves(p, 11.77, -0.35, 2.93, "#387965");
  storeEaves(p, 22, 13.46, 3.2, "#386366", -1);
  for (const x of [14.9, 21.2]) if (!low) flowers(p, x, 0.41, 0, low);
  return p;
}

function sidewalk(ctx: CanvasRenderingContext2D, rain: boolean) {
  const rnd = random(198);
  terrazzo(ctx, 28, 3.5, rain ? "#d3d3d6" : "#f3e2c8", 0.6);
  // 建物際の石の縁と2列の差し色。点字ブロック・横断歩道は元の3Dモデルをそのまま見せる。
  for (const z of [0.13, 2.75]) {
    ctx.fillStyle = "#c9a98666";
    ctx.fillRect(-6, z, 34, 0.047);
    ctx.fillStyle = "#fff8e4bc";
    ctx.fillRect(-6, z + 0.055, 34, 0.022);
  }
  pool(ctx, 5, -0.2, 60, 1.21, rain ? "#6b708052" : "#8a6a4e4d");
  for (const x of [-2.2, 2.2, 7.1, 8.27, 14.9, 17.5, 21.2])
    pool(ctx, x, 0.17, 0.75, 0.61, "#7d5f4a55");
  for (const x of [10, 20]) {
    shade(ctx, x - 0.58, 2.2, 2.81, true);
    pool(ctx, x, 2.95, 0.68, 0.6, "#7a5f4c55");
  }
  for (const x of [-0.48, 5.2, 15.7, 23.7]) shade(ctx, x, 3.42, 2.55, true);
  if (!rain) return;
  // 雨の日の空や店先を映す薄い水膜。既存の雨の表現より下に置く。
  for (let i = 0; i < 17; i++) {
    const x = rnd() * 33 - 5,
      z = rnd() * 2.83,
      w = 0.18 + rnd() * 0.8,
      d = 0.14 + rnd() * 0.47;
    pool(ctx, x, z, w * 1.33, d * 1.55, "#dcecff70");
    ctx.beginPath();
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12,
        r = 0.77 + 0.21 * Math.sin(3 * a + i) + 0.16 * rnd();
      ctx.lineTo(x + Math.cos(a) * w * r, z + Math.sin(a) * d * r);
    }
    ctx.closePath();
    ctx.fillStyle = i % 3 ? "#d4edff32" : "#8190a222";
    ctx.fill();
    ctx.lineWidth = 0.018;
    ctx.strokeStyle = "#e2eeff48";
    ctx.stroke();
    ctx.fillStyle = "#ffffffad";
    for (let k = 0; k < 4; k++)
      ctx.fillRect(x - 0.43 * w + rnd() * 0.7 * w, z + (rnd() - 0.5) * d, 0.024, 0.32 * d);
  }
  for (const x of [0, 6.8, 8.2, 14.5, 18.2, 21.4]) pool(ctx, x, 0.8, 0.7, 1.76, "#ffe1a3c4");
}
export function Boulevard({ rain }: { rain: boolean }) {
  const draw = useCallback<PaintFloor>((ctx) => sidewalk(ctx, rain), [rain]);
  return (
    <>
      <Detail make={street} />
      <Surface extent={[-5.8, -0.4, 27.68, 3.145]} y={0.088} draw={draw} />
    </>
  );
}

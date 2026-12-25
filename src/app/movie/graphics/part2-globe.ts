import { clamp01, EASE, mix, tween } from "@/app/movie/film-time";
import { badge, burst, lightLine } from "@/app/movie/graphics/brushes";
import { curve } from "@/app/movie/graphics/path";
import { globeAt } from "@/app/movie/graphics/part2-places";
import matsuri from "@/app/movie/graphics/pics/matsuri.webp";
import office from "@/app/movie/graphics/pics/office.webp";
import shop from "@/app/movie/graphics/pics/shop.webp";
import train from "@/app/movie/graphics/pics/train.webp";
import type { Part } from "@/app/movie/graphics/tools";

/**
 * 昼の 町（35.25〜41秒）。町で 会う 場面（電車・店・会社・祭り。ゲームの 中を 撮った 絵）が、
 * 1本の 線で つながって 出る。ネクマックスが 横を 通りすぎてから 出て、もどって 来る 前に 町へ 吸いこまれる。
 */
const file = (url: string) => url.slice(import.meta.env.BASE_URL.length);
const spots = [
  { img: file(train), rim: "#7fd0a8", x: 134, y: 352 },
  { img: file(shop), rim: "#8fcbe6", x: 286, y: 528 },
  { img: file(office), rim: "#ffc45c", x: 1314, y: 528 },
  { img: file(matsuri), rim: "#ff9d88", x: 1466, y: 352 },
];
const R = 108;
const way = curve(
  [-60, 190],
  [134, 352],
  [286, 528],
  [540, 574],
  [1060, 574],
  [1314, 528],
  [1466, 352],
);
const [IN, GONE] = [36.1, 38.2];
const go = (t: number) => tween(t, IN, 1.05, "move");
/** 線の 頭が 来た 秒。 */
const hits = spots.map((q) => {
  let t = IN;
  while (way.at(go(t)).x < q.x - 14 && t < IN + 1) t += 0.005;
  return t - 0.04;
});
const places: Part = {
  from: IN,
  to: 39.3,
  draw(ctx, t, g) {
    const o = globeAt(t);
    // 線は 町と 絵の 後ろを 通る
    const holes = spots.map((q, i) => ({
      ...q,
      r: R * 1.08 * tween(t, hits[i]!, 0.3, "bounce"),
    }));
    for (const c of [g.light, g.glow]) {
      c.save();
      for (const q of [{ ...o, r: o.r * 1.1 }, ...holes]) {
        if (q.r < 1) continue;
        c.beginPath();
        c.rect(0, 0, 1600, 900);
        c.moveTo(q.x + q.r, q.y);
        c.arc(q.x, q.y, q.r, 0, Math.PI * 2);
        c.clip("evenodd");
      }
    }
    lightLine(g, way, {
      head: go,
      trail: "keep",
      width: 10,
      power: 1 - tween(t, GONE - 0.1, 0.25, "in"),
      sparks: 10,
      seed: "way",
    });
    for (const c of [g.light, g.glow]) c.restore();
    spots.forEach((q, i) => {
      const from = hits[i]!;
      // 字幕の 場所（y 660 から 下）に 入らない ように、少し 上で はじける
      burst(g, q.x, q.y - 34, { start: from + 0.06, r: R * 1.32, size: 17, count: 9, seed: q.img });
      // ゆっくり うく → 少し 引いてから 町の まん中へ（ネクマックスが 来る 右上から 先に）
      const late = clamp01((t - GONE - (3 - i) * 0.03) / 0.4);
      const k = EASE.in(late);
      const pull = Math.sin(Math.PI * clamp01(late / 0.45)) * 26 * (1 - k);
      const away = q.x < 800 ? -1 : 1;
      const y = q.y + Math.sin((t - from) * 1.7 + i * 1.4) * 7 * clamp01((t - from) / 0.6);
      ctx.save();
      const [x, yy] = [mix(q.x + away * pull, o.x, k), mix(y, o.y - 60, k)];
      ctx.translate(x, yy);
      const s = 1 - 0.94 * k;
      ctx.scale(s, s);
      ctx.globalAlpha = 1 - clamp01((late - 0.85) / 0.15);
      if (late < 1) badge(g, q.img, 0, 0, R, { from, to: 99, rim: q.rim, tilt: away * 3 });
      ctx.restore();
    });
  },
};

export const globe = [places];

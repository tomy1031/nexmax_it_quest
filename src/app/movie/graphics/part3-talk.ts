import { clamp01, EASE, mix, SOUND, tween } from "@/app/movie/film-time";
import { glowRing, lightLine, pill } from "@/app/movie/graphics/brushes";
import { curve } from "@/app/movie/graphics/path";
import { INK, type Part } from "@/app/movie/graphics/tools";
import { t as ui } from "@/lib/t";

/** 66.5〜74秒: 6つの 場面。左の 光の 道に 丸が 1つずつ つき、その 横に 場面の 名前が 出る。 */
const TAU = Math.PI * 2;
const NAMES = [
  ["movie.scene.chorei", INK.coral],
  ["movie.scene.lunch", INK.green],
  ["movie.scene.nomikai", INK.amber],
  ["movie.scene.meeting", INK.teal],
  ["movie.scene.shitsumon", INK.brown],
  ["movie.scene.yoyaku", INK.coral],
] as const;
/** 丸の 場所。町の 場面（part3-town.ts）で ここから 光が とび出す。 */
export const STOPS: [number, number][] = [272, 337, 402, 467, 532, 597].map((y, i) => [
  70 + (i % 2 ? 9 : -9),
  y,
]);
export const road = curve([96, -30], [52, 120], ...STOPS);
/** 道の どこに 丸が あるか（0〜1）。 */
export const stopAt = STOPS.map(([, y]) => {
  let u = 0;
  while (u < 1 && road.at(u).y < y) u += 0.002;
  return u;
});
/** 道と 丸が 消えはじめる 秒（光が 町へ とび出す）。 */
export const LIFT = 73.8;

const head = (t: number) =>
  SOUND.scenes.reduce(
    (a, s, i) => a + tween(t, s - 0.26, 0.36, "move") * (stopAt[i]! - (stopAt[i - 1] ?? 0)),
    0,
  );
const talk: Part = {
  from: 66.2,
  to: LIFT + 0.5,
  draw(ctx, t, g) {
    const show = tween(t, 66.24, 0.3) * (1 - tween(t, LIFT, 0.36, "in"));
    // まだ 光って いない 道
    const all = tween(t, 66.24, 0.5, "move");
    ctx.globalAlpha = show;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const line = (to: number, w: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let i = 0; i <= 80; i += 1) {
        const p = road.at((to * i) / 80);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    };
    line(all, 17, "rgba(71,53,43,0.16)");
    line(all, 13, "rgba(255,251,240,0.92)");
    line(Math.min(head(t), all), 7, INK.gold);
    lightLine(g, road, { head, trail: 0.24, width: 9, sparks: 7, seed: "road", power: show });
    STOPS.forEach(([x, y], i) => {
      const s = SOUND.scenes[i]!;
      const born = tween(t, 66.36 + i * 0.045, 0.4, "bounce");
      const on = tween(t, s + 0.06, 0.42, "bounce");
      const r = (mix(12, 16, on) + 3 * Math.sin(Math.PI * clamp01((t - s - 0.06) / 0.3))) * born;
      if (r <= 0) return;
      ctx.globalAlpha = show;
      for (const [q, color] of [
        [r + 7, "rgba(71,53,43,0.16)"],
        [r + 5, INK.white],
        [r, on > 0 ? INK.gold : "#d9cdbb"],
      ] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, q, 0, TAU);
        ctx.fill();
      }
      const k = (t - s - 0.06) / 0.6;
      if (k > 0 && k < 1)
        glowRing(g, x, y, mix(18, 44, EASE.out(k)), { width: 6 * (1 - k), power: 1 - k });
      // 札は すぐ 出して、次の 札が 出るまで 残す（ふりがなを 読む 時間）
      const [key, color] = NAMES[i]!;
      const next = SOUND.scenes[i + 1] ?? 74.05;
      pill(g, ui(key), 118, y, {
        from: s + 0.03,
        to: next + 0.05,
        fade: 0.13,
        color,
        size: i === 3 ? 50 : 58, // 長い 名前は 人の 頭に かからない 大きさ
        align: "left",
        tilt: -2,
      });
    });
  },
};
export default talk;

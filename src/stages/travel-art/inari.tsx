import { Detail, Surface } from "./surfaces";
import { Foliage, grassTufts, type TreeAt } from "@/factory/foliage";
import { Panorama } from "@/factory/art";
import { shade } from "./garden";
import { b, post, random, pool, terrazzo, toro, type Parts, type PaintFloor } from "./drawing";

const gold = "#f9bd52",
  bronze = "#424054",
  cedar = "#a13121",
  moss = "#396f60";

function ridge(p: Parts) {
  // 反りのある軒先。両端に向けて持ち上げ、屋根の下の層を見せる。
  const roof = (x: number) => 3.95 + Math.pow(x / 6.45, 4) * 0.71;
  for (let i = -12; i <= 12; i++) {
    const x = i * 0.515,
      y = roof(x),
      slope = Math.atan(roof(x + 0.5) - roof(x - 0.5));
    p.push(
      b(x, y, -13.24, 0.56, 0.2, 1.5, bronze, [0, 0, slope]),
      b(x, y - 0.11, -12.55, 0.56, 0.047, 0.19, gold, [0, 0, slope]),
      b(x, y - 0.25, -12.83, 0.54, 0.19, 0.39, cedar, [0, 0, slope]),
      b(x, y - 0.24, -12.61, 0.14, 0.13, 0.13, "#fff3c9", [0, 0, slope]),
      b(x, y + 0.13, -13.26, 0.052, 0.08, 1.46, "#7b9484"),
      b(x, 4.71, -15.08, 0.061, 0.076, 3.9, moss, [0.36, 0, 0]),
    );
  }
  for (const s of [-1, 1]) {
    p.push(
      b(s * 6.27, 4.96, -15, 0.19, 0.24, 3.8, bronze, [0.29, 0, 0]),
      b(s * 6.16, 5.6, -16.55, 0.26, 0.66, 0.33, gold, [0, 0, -s * 0.24]),
    );
  }
  for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) {
    p.push(
      post(x, 3.22, -14.5, 0.209, 0.1, gold),
      post(x, 0.62, -14.5, 0.24, 0.24, bronze),
      b(x, 3.47, -13.77, 0.36, 0.22, 1.71, cedar),
      b(x, 3.49, -12.91, 0.275, 0.15, 0.095, gold),
    );
  }
  for (const x of [-3.45, -1.15, 1.15, 3.45]) {
    p.push(
      b(x, 1.9, -14.49, 1.88, 2.44, 0.09, "#634131"),
      b(x, 2.14, -14.44, 1.68, 1.68, 0.06, "#ffce85"),
    );
    for (let i = -4; i <= 4; i++)
      p.push(b(x + i * 0.18, 2.14, -14.38, 0.052, 1.77, 0.071, "#7e3425"));
    for (let i = -1; i <= 1; i++)
      p.push(b(x, 2.14 + i * 0.47, -14.36, 1.76, 0.062, 0.071, "#7e3425"));
    p.push(b(x, 1.2, -14.39, 1.88, 0.096, 0.085, gold));
  }
  // 木枠の灯籠。既存の鈴・賽銭箱・額の正面は開けておく。
  for (const x of [-4.6, -2.3, 2.3, 4.6]) {
    p.push(
      post(x, 3.19, -13.43, 0.022, 0.49, bronze),
      post(x, 2.68, -13.43, 0.22, 0.54, "#ffd677", 6),
      post(x, 2.95, -13.43, 0.29, 0.1, bronze, 6),
      post(x, 2.39, -13.43, 0.26, 0.08, bronze, 6),
      post(x, 2.31, -13.43, 0.085, 0.14, gold),
    );
    for (let i = 0; i < 6; i++)
      p.push(
        post(
          x + 0.216 * Math.sin((i * Math.PI) / 3),
          2.68,
          -13.43 + 0.216 * Math.cos((i * Math.PI) / 3),
          0.018,
          0.54,
          bronze,
          4,
        ),
      );
  }
  for (const x of [-2.5, 2.5]) {
    p.push(
      post(x, 0.076, 3.2, 0.398, 0.15, "#817873", 12),
      post(x, 0.22, 3.2, 0.358, 0.15, "#393445", 14),
      post(x, 0.64, 3.2, 0.337, 0.058, gold, 14),
      post(x, 0.77, 3.2, 0.312, 0.032, cedar, 14),
      post(x, 5.17, 3.2, 0.326, 0.085, gold, 14),
    );
  }
}

/** 参道の 森（杉・いつも 緑の 木・もみじ）。千本鳥居の 歩道と 写真を 撮る 所は あける。 */
const WOODS: readonly TreeAt[] = (() => {
  const t: TreeAt[] = [
    // 広場の まわり
    { kind: "round", p: [-9.7, 0, 5.6], s: 1.25, evergreen: true },
    { kind: "cedar", p: [-10.4, 0, 0.6], s: 0.95 },
    { kind: "maple", p: [-9.8, 0, -8.4], s: 1.12 },
    { kind: "cedar", p: [11.9, 0, 5.4], s: 1.0 },
    { kind: "maple", p: [11.8, 0, -0.4], s: 1.15 },
    { kind: "round", p: [11.9, 0, -7.2], s: 1.3, evergreen: true },
    // 本殿の うしろ（左右で 高さも 間も ちがえる）
    { kind: "cedar", p: [-8.4, 0, -21.4], s: 1.3, far: true },
    { kind: "cedar", p: [-5.6, 0, -23.6], s: 1.05, far: true },
    { kind: "round", p: [-2.6, 0, -23.2], s: 1.7, evergreen: true, far: true },
    { kind: "round", p: [1.6, 0, -24.6], s: 1.85, evergreen: true, far: true },
    { kind: "cedar", p: [4.2, 0, -21.2], s: 1.12, far: true },
  ];
  const rnd = random(183);
  for (const side of [-1, 1])
    for (let i = 0; i < 8; i += 1) {
      const roll = rnd();
      t.push({
        kind: roll < 0.45 ? "cedar" : roll < 0.8 ? "round" : "maple",
        evergreen: true,
        far: true,
        p: [side * (13.6 + rnd() * 3.4) + 1, 0, 9 - i * 4.6 - rnd() * 1.5],
        s: 1.05 + rnd() * 0.55,
      });
    }
  for (let i = 0; i < 9; i += 1)
    t.push({
      kind: i % 3 === 1 ? "round" : "cedar",
      evergreen: true,
      far: true,
      p: [-19 + i * 4.9 + rnd() * 1.6, 0, -31 - rnd() * 5],
      s: 1.3 + rnd() * 0.5,
    });
  // 参道と 千本鳥居の わきの 植えこみ
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i += 1)
      t.push({
        kind: "shrub",
        p: [side === 1 ? 10.75 : -8.7, 0, 7.4 - i * 3.3],
        size: [0.95, 0.6 + rnd() * 0.3, 1.9 + rnd() * 0.9],
        r: 0,
        bloom: i % 3 === 1 ? "#ff9fbd" : undefined,
      });
    for (let i = 0; i < 6; i += 1)
      t.push({
        kind: "shrub",
        far: true,
        p: [7.2 + side * 1.95, i ? 0.9 : 0, -13.4 - i * 3.0],
        size: [1.0, 0.75 + rnd() * 0.35, 2.4],
        r: 0,
      });
  }
  return t;
})();

function garden(low: boolean) {
  const p: Parts = [];
  ridge(p);
  for (const z of [7, 0.2, -6.5]) for (const s of [-1, 1]) p.push(...toro(s * 3.3, z, 1, z * s));
  // 草の 束（灯ろうの 根もとと 広場の はし）
  const rnd = random(77);
  const spots: { x: number; z: number; s: number }[] = [];
  for (const z of [7, 0.2, -6.5])
    for (const s of [-1, 1])
      for (let k = 0; k < (low ? 5 : 12); k += 1) {
        const a = rnd() * 6.3;
        spots.push({
          x: s * 3.3 + Math.cos(a) * 0.42,
          z: z + Math.sin(a) * 0.42,
          s: 0.5 + rnd() * 0.4,
        });
      }
  for (let i = 0; i < (low ? 40 : 110); i += 1) {
    const s = i % 2 ? 1 : -1;
    spots.push({ x: s * (9 + rnd() * 0.7) + 1.1, z: 9 - rnd() * 21, s: 0.6 + rnd() * 0.6 });
  }
  p.push(grassTufts(spots));
  return p;
}

const stones: PaintFloor = (ctx) => {
  terrazzo(ctx, 11, 14, "#ede0c6", 0);
  const rnd = random(429);
  for (const s of [-1, 1]) {
    ctx.fillStyle = "#b5aa95";
    ctx.fillRect(s * 1.73 - 0.066, -13, 0.132, 23);
    for (let i = 0; i < 26; i++) {
      const z = 9.3 - i * 0.88;
      ctx.fillStyle = rnd() < 0.5 ? "#c8bcb2" : "#bcaea3";
      ctx.fillRect(s * 1.73 - 0.05, z, 0.1, 0.852);
    }
  }
  ctx.fillStyle = "#a39f82";
  ctx.fillRect(-1.6, -12.8, 3.2, 22.1);
  for (let i = 0; i < 27; i++) {
    const z = 9.2 - i * 0.84;
    const cuts = i % 2 ? [-1.6, -0.68, 0.68, 1.6] : [-1.6, 0, 1.6];
    for (let k = 0; k < cuts.length - 1; k++) {
      const x = cuts[k]!,
        w = cuts[k + 1]! - x;
      ctx.fillStyle = ["#d9d1c6", "#e3dcd0", "#d9d0bc", "#cec9be"][Math.floor(rnd() * 4)]!;
      ctx.fillRect(x + 0.01, z + 0.012, w - 0.022, 0.81);
      ctx.fillStyle = "#fff2de";
      ctx.fillRect(x + 0.017, z + 0.012, w - 0.025, 0.023);
      // 1まいの 中の むらと、角の こけ
      pool(ctx, x + rnd() * w, z + rnd() * 0.8, 0.5, 0.34, i % 2 ? "#fff8ea70" : "#b9ae9a50");
      if (rnd() < 0.5)
        pool(ctx, x + (rnd() < 0.5 ? 0.04 : w - 0.04), z + 0.8, 0.3, 0.12, "#9db07a90");
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [7.1, 2, -3.2, -9]) shade(ctx, side * 6.4, z, 4.56, true);
    pool(ctx, side * 2.5, 3.2, 0.85, 0.65, "#6b523066");
    shade(ctx, side * 2.5, 3.36, 2.2, true);
  }
  pool(ctx, 0, -12.67, 9.79, 2.3, "#6b523070");
  pool(ctx, -5.62, -4.2, 3.1, 2.14, "#6b523080");
  pool(ctx, 0, 5.3, 4.9, 0.47, "#6b523030");
};
export function InariGarden() {
  return (
    <>
      <Panorama name="horizon-satoyama" radius={92} height={46} y={-3} repeat={3} />
      <Foliage trees={WOODS} />
      <Detail make={garden} />
      <Surface draw={stones} extent={[-8.3, -12.67, 10.3, 9.26]} y={0.014} />
    </>
  );
}

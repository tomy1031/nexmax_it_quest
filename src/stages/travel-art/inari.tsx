import { Detail, Surface } from "./surfaces";
import { crown, shade } from "./garden";
import { b, bud, post, random, pool, terrazzo, type Parts, type PaintFloor } from "./drawing";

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

function garden(low: boolean) {
  const p: Parts = [],
    rnd = random(183);
  ridge(p);
  // 遠くは明るい稜線、近くは常緑樹。千本鳥居の歩道と撮影地点は空ける。
  for (let i = -5; i <= 5; i++) {
    const h = 5.6 + 2.4 * Math.cos(i * 1.36 + 1.47);
    p.push(bud(i * 7, 1, -45, 9.8, h + 5, 8, "#779e96", i * 0.34 + 0.86));
  }
  for (let i = -16; i <= 16; i++) {
    const h = 8.7 + Math.sin(i * 0.42) * 0.74 + Math.cos(i * 0.78) * 0.75;
    p.push(
      bud(
        i * 1.5,
        h,
        -38,
        1.62,
        1.6 + 0.57 * Math.cos(i * 2.73),
        1.7,
        i % 2 ? "#70946e" : "#699377",
        i,
      ),
    );
  }
  for (let i = -12; i <= 12; i++) {
    const x = i * 2.8,
      z = -35 - rnd() * 4,
      h = 4 + rnd() * 4;
    p.push(bud(x, 1, z, 4.7, h, 5.4, i % 2 ? "#528266" : "#628971", i));
    for (let j = 0; j < (low ? 2 : 5); j++)
      p.push(
        bud(
          x + rnd() * 3,
          h - 0.4 + rnd() * 0.85,
          z + 2.3,
          1.3,
          1.5 + rnd() * 1.6,
          1.4,
          ["#538564", "#4c7769", "#689351"][j % 3]!,
          j,
        ),
      );
  }
  for (const side of [-1, 1]) {
    const edge = side === 1 ? 11.6 : -9.55;
    for (let j = 0; j < 12; j++) {
      p.push(
        bud(
          edge + side * 3,
          0.25,
          9 - j * 3.5,
          4.6,
          3 + rnd() * 2,
          4.55,
          j % 2 ? "#447a51" : "#568756",
          j,
        ),
      );
      p.push(bud(edge + side * 5, 2, 10 - j * 3.5, 3.2, 4 + rnd() * 5, 4.1, "#4f826e", j));
    }
    for (const z of [6, -1, -8, -15, -23])
      crown(
        p,
        edge,
        3.9 + rnd(),
        z,
        1.37 + rnd() * 0.65,
        low,
        true,
        z === -1 || z === -15 || z === -23,
      );
    for (let i = 0; i < (low ? 16 : 30); i++) {
      const z = 8 - i * (low ? 1.73 : 0.94);
      p.push(
        bud(
          edge - side * (1 + rnd() * 0.65),
          0.16,
          z,
          0.78,
          0.55 + rnd() * 0.82,
          1.25,
          i % 2 ? "#809a48" : "#517850",
          i,
        ),
      );
    }
    for (let i = 0; i < 14; i++)
      p.push(
        bud(
          7.2 + side * 2.23,
          0.56,
          -12.9 - 1.45 * i,
          1.1,
          0.4 + rnd() * 0.36,
          1.13,
          i % 3 ? "#548450" : "#8bae52",
          i,
        ),
      );
  }
  for (const x of [-7, -2, 2, 4]) crown(p, x, 5.96, -22.4, 1.65, low, true, x !== -7);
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
  ctx.fillStyle = "#988d81";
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
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [7.1, 2, -3.2, -9]) shade(ctx, side * 6.4, z, 4.56, true);
    pool(ctx, side * 2.5, 3.2, 0.85, 0.65, "#463345aa");
    shade(ctx, side * 2.5, 3.36, 2.2, true);
  }
  pool(ctx, 0, -12.67, 9.79, 2.3, "#49363ab9");
  pool(ctx, -5.62, -4.2, 3.1, 2.14, "#523c4cba");
  pool(ctx, 0, 5.3, 4.9, 0.47, "#523c4c35");
};
export function InariGarden() {
  return (
    <>
      <Detail make={garden} />
      <Surface draw={stones} extent={[-8.3, -12.67, 10.3, 9.26]} y={0.014} />
    </>
  );
}

import { sceneSeason, type SceneSeason } from "@/lib/season";
import { b, bud, post, random, pool, type Parts } from "./drawing";

const leaf = ["#366b64", "#56865e", "#76a966", "#b1c778"];
/** 葉のかたまりの色（季節ごと）。 */
export const shades: Record<SceneSeason, string[]> = {
  spring: ["#ca6982", "#e991a5", "#ffbed1", "#fff2ee"],
  hazakura: ["#6f9f55", "#94bd6a", "#c6dc92", "#f7bccd"],
  fresh: ["#5c9a4a", "#82bd59", "#abd86d", "#d6ee9a"],
  summer: leaf,
  autumn: ["#b45039", "#d17642", "#ea9955", "#ffc869"],
  winter: ["#507664", "#749581", "#a3b594", "#d7e4d8"],
};

// 幹と枝を1本ずつ置かず、花のかたまりと小さな縁の色までまとめて1メッシュにする。
// 町の並木には既設の幹があるので樹冠だけ。稲荷山の自生木には幹を足す。
export function crown(
  parts: Parts,
  x: number,
  y: number,
  z: number,
  scale: number,
  low: boolean,
  trunk = false,
  evergreen = false,
) {
  const season = sceneSeason();
  const rnd = random(Math.round((x + 100) * 71 + (z + 100) * 135));
  const c = evergreen ? leaf : shades[season];
  if (trunk) parts.push(post(x, y * 0.5, z, 0.16 * scale, y, "#744736"));
  if (season === "winter" && !trunk && !evergreen) return;
  const count = low ? 6 : 11;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4,
      r = scale * (0.56 + 0.65 * rnd());
    const u = Math.sin(a),
      v = Math.cos(a);
    const dx = x + r * u,
      dz = z + r * v,
      dy = y + scale * (rnd() - 0.4);
    if (trunk && i < 5)
      parts.push(
        post(0, 0, 0, 0.09 * scale, 2.04 * scale, "#674231", 5)
          .rotateZ(-0.64)
          .rotateY(a - Math.PI / 2)
          .translate(x + 0.61 * scale * u, dy - 0.59 * scale, z + 0.61 * scale * v),
      );
    const w = scale * (0.62 + rnd() * 0.37);
    parts.push(bud(dx, dy, dz, w, 0.66 * w, 0.87 * w, c[i % 2]!, a));
    parts.push(
      bud(dx + u * 0.21 * w, dy + 0.3 * w, dz + v * 0.2 * w, w * 0.89, w * 0.55, w * 0.8, c[2]!, a),
    );
    if (!low)
      for (let j = 0; j < 4; j++) {
        const t = a + 0.8 * (rnd() - 0.5),
          k = w * (0.11 + 0.17 * rnd());
        parts.push(
          bud(
            dx + Math.sin(t) * w * 0.81,
            dy + (0.77 * rnd() - 0.13) * w,
            dz + Math.cos(t) * w * 0.75,
            k,
            0.77 * k,
            k,
            c[2 + (j % 2)]!,
            t,
          ),
        );
      }
  }
  if (trunk) parts.push(bud(x, y + 0.45 * scale, z, scale, scale * 0.83, scale, c[2]!));
}

export function flowers(parts: Parts, x: number, y: number, z: number, low: boolean) {
  const rnd = random(171);
  for (let i = 0; i < (low ? 7 : 19); i++) {
    const a = 2.4 * i,
      u = Math.sin(a),
      v = Math.cos(a);
    const h = 0.47 * rnd();
    parts.push(bud(x + 0.31 * u, y + h, z + 0.31 * v, 0.22, 0.17, 0.14, leaf[i % 3]!, a));
    if (i % 3 === 0)
      parts.push(
        bud(
          x + 0.37 * u,
          y + h + 0.13,
          z + 0.37 * v,
          0.12,
          0.094,
          0.11,
          ["#ffe4ef", "#fa9583", "#cac6ff"][(i % 9) / 3]!,
        ),
      );
  }
}

export function shade(
  ctx: CanvasRenderingContext2D,
  x: number,
  z: number,
  r: number,
  petals = false,
) {
  const rnd = random(Math.floor(711 * x + 943 * z));
  pool(ctx, x, z, r, r * 0.82, "#53476b68");
  for (let i = 0; i < 65; i++) {
    const a = i * 2.4,
      m = r * rnd();
    pool(
      ctx,
      x + m * Math.sin(a),
      z + m * 0.75 * Math.cos(a),
      0.22 + rnd() * 0.6,
      0.18 + rnd() * 0.34,
      "#51466531",
    );
  }
  const season = sceneSeason();
  // 地面に落ちた花びら・落ち葉
  const fallen =
    season === "spring" || season === "hazakura"
      ? ["#f6a6bf", "#fff3f6"]
      : season === "autumn"
        ? ["#d1642f", "#f0b544"]
        : null;
  if (petals && fallen) {
    for (let i = 0; i < (season === "hazakura" ? 40 : 65); i++) {
      ctx.fillStyle = fallen[i % 3 ? 1 : 0]!;
      ctx.beginPath();
      ctx.ellipse(
        x + (rnd() - 0.5) * 2.4 * r,
        z + (rnd() - 0.5) * 1.9 * r,
        0.04,
        0.021,
        Math.PI * rnd(),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
}

export function storeEaves(
  parts: Parts,
  x: number,
  z: number,
  width: number,
  color: string,
  direction = 1,
) {
  const n = Math.ceil(width / 0.3);
  for (let i = 0; i < n; i++) {
    const cx = x - width * 0.5 + ((i + 0.5) * width) / n;
    const cloth = i % 3 === 2 ? "#fff0d5" : color;
    parts.push(
      b(cx, 2.54, z + 0.39 * direction, width / n, 0.08, 0.94, cloth, [direction * 0.31, 0, 0]),
      b(cx, 2.327, z + 0.817 * direction, width / n, 0.16, 0.062, cloth),
    );
  }
  parts.push(
    b(x, 2.3, z + 0.77 * direction, width, 0.054, 0.068, "#654137"),
    b(x, 2.72, z, width, 0.094, 0.13, "#6d5045"),
  );
}

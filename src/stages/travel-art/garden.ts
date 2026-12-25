import { buildFoliage } from "@/factory/foliage";
import { sceneSeason, type SceneSeason } from "@/lib/season";
import { b, bud, random, pool, type Parts } from "./drawing";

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

/**
 * 木の 葉の かたまり（foliage.tsx と 同じ 形と 色。切りぬきの 板は 付かない ので、1つの 形に まとめる 遠めの 木に 使う）。
 * y は 葉の まん中の 高さ。町の 並木には もう 幹が あるので 葉だけ。trunk で 幹を 足す。
 */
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
  const bare = sceneSeason() === "winter" && !evergreen;
  if (bare && !trunk) return;
  const s = scale * 0.84;
  const { solid, cards } = buildFoliage(
    [
      {
        kind: evergreen ? "round" : "sakura",
        p: [x, trunk ? 0 : y - 3 * s, z],
        s: trunk ? y / 3 : s,
        evergreen,
        far: true,
        crownOnly: !trunk,
      },
    ],
    { low },
  );
  cards?.dispose();
  parts.push(solid);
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

/**
 * 木の 下の 木もれ日。うすい あたたかい かげの 中に、明るい 丸が こぼれる（むらさきの しみに しない）。
 * petals は 落ちた 花びら・落ち葉も かく。
 */
export function shade(
  ctx: CanvasRenderingContext2D,
  x: number,
  z: number,
  r: number,
  petals = false,
) {
  const rnd = random(Math.floor(711 * x + 943 * z));
  pool(ctx, x, z, r * 1.15, r * 0.95, "#7a5f4e42");
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4,
      m = r * Math.sqrt((i + 0.5) / 26);
    pool(
      ctx,
      x + m * Math.sin(a),
      z + m * 0.78 * Math.cos(a),
      0.32 + rnd() * 0.5,
      0.24 + rnd() * 0.32,
      "#75604a26",
    );
  }
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4 + 1.1,
      m = r * 0.95 * Math.sqrt(rnd()),
      s = 0.07 + rnd() * 0.17;
    pool(ctx, x + m * Math.sin(a), z + m * 0.78 * Math.cos(a), s * 1.25, s, "#fff3cf8c");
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

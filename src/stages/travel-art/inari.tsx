import * as THREE from "three";
import { Detail, Surface } from "./surfaces";
import { Foliage, grassTufts, type TreeAt } from "@/factory/foliage";
import { Panorama } from "@/factory/art";
import { Halos, type Halo } from "@/factory/atmosphere";
import { block, box, cyl, paint } from "@/factory/kit";
import { Komorebi, TravelSun, TreeRays } from "./light";
import { shadesOf, type Shade, type SunBeam } from "./sun";
import { b, bud, post, random, pool, terrazzo, toro, type Parts, type PaintFloor } from "./drawing";

/** 日の 向き（右の 前から。手水の 札と 本殿の 正面が 明るく、鳥居の かげが ななめに のびる）。 */
const SUN = [9, 10.5, 6.6] as const;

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
        // 5月の つつじ
        bloom: ["#ff8fb8", "#ff6f9f", undefined, "#fff4f7"][(i + (side > 0 ? 1 : 0)) % 4],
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
  p.push(...fox(-3.0, -12.85, 0.3, low), ...fox(3.0, -12.85, -0.3, low));
  return p;
}

/**
 * 白い きつねの 石の 像（赤い 前かけ。+z を 向く）。原点は 地面。高さ 約1.6m。
 */
function fox(x: number, z: number, turn: number, low: boolean): Parts {
  const [w, w2] = ["#fdf9f0", "#efe8dc"];
  const p: Parts = [
    block(0.86, 0.16, 0.86, "#b9b2a4", { surf: "stone" }),
    block(0.66, 0.5, 0.66, "#cbc4b6", { pos: [0, 0.16, 0], surf: "stone" }),
    block(0.78, 0.1, 0.78, "#d9d2c4", { pos: [0, 0.66, 0], surf: "stone" }),
  ];
  const y = 0.76;
  // 体（すわった 形）・胸・首・頭
  p.push(
    bud(0, y + 0.2, -0.12, 0.18, 0.21, 0.23, w, 0, null),
    bud(0, y + 0.36, 0.02, 0.135, 0.27, 0.15, w, 0, null),
    bud(0, y + 0.66, 0.08, 0.115, 0.12, 0.13, w, 0, null),
    bud(0, y + 0.62, 0.22, 0.05, 0.045, 0.1, w2, 0, null),
    bud(0, y + 0.635, 0.315, 0.02, 0.018, 0.018, "#4a3f3c", 0, null),
  );
  for (const s of [-1, 1]) {
    p.push(
      cyl(0.045, 0.36, w, { pos: [s * 0.075, y + 0.18, 0.13], surf: null }, 9),
      bud(s * 0.075, y + 0.03, 0.17, 0.052, 0.04, 0.08, w2, 0, null),
      bud(s * 0.16, y + 0.12, -0.08, 0.08, 0.12, 0.15, w2, 0, null),
      paint(new THREE.ConeGeometry(0.052, 0.17, 5), w)
        .rotateZ(-s * 0.16)
        .translate(s * 0.075, y + 0.82, 0.05),
      paint(new THREE.ConeGeometry(0.026, 0.1, 4), "#f2a08c")
        .rotateZ(-s * 0.16)
        .translate(s * 0.075, y + 0.8, 0.085),
      // 細い 目と、口の 横の 赤い 線
      box(0.05, 0.012, 0.01, "#4a3f3c", {
        pos: [s * 0.052, y + 0.69, 0.2],
        rot: [0, s * 0.5, s * 0.35],
        surf: null,
      }),
    );
  }
  // しっぽ（上へ 立つ）
  for (const [k, r] of (low ? [0.1, 0.12, 0.08] : [0.075, 0.1, 0.11, 0.095, 0.06]).entries())
    p.push(
      bud(
        0,
        y + 0.14 + k * 0.15,
        -0.36 - Math.sin(k * 0.75) * 0.1,
        r,
        0.12,
        r,
        k > 3 ? w2 : w,
        0,
        null,
      ),
    );
  // 赤い 前かけと 金の 鈴
  p.push(
    paint(
      new THREE.CylinderGeometry(0.115, 0.215, 0.24, 14, 1, true, -1.25, 2.5),
      "#ea3b2c",
      "fabric",
    ).translate(0, y + 0.41, 0.05),
    cyl(0.125, 0.045, "#d42f22", { pos: [0, y + 0.54, 0.05], surf: null }, 14),
    bud(0, y + 0.5, 0.19, 0.032, 0.032, 0.032, gold, 0, "metal"),
  );
  return p.map((g) => g.scale(1.12, 1.12, 1.12).rotateY(turn).translate(x, 0, z));
}

/** 白い 砂（ほうきの 線）・こけ・大きさの ちがう 石の 参道。木もれ日は Komorebi が 重ねる。 */
const stones: PaintFloor = (ctx) => {
  terrazzo(ctx, 11, 14, "#efe3cb", 0);
  const rnd = random(429);
  // ほうきで はいた 砂の 線
  for (const [from, to] of [
    [-6.7, -1.95],
    [1.95, 8.9],
  ] as const)
    for (let x = from; x < to; x += 0.21) {
      const wave = (z: number) => x + 0.05 * Math.sin(z * 0.8 + x * 0.6);
      for (const [d, c, w] of [
        [0, "#d2c19e68", 0.055],
        [0.055, "#fff9eb78", 0.05],
      ] as const) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (let z = -12.6; z <= 9.4; z += 0.5) ctx.lineTo(wave(z) + d, z);
        ctx.stroke();
      }
    }
  // 広場の はしの こけ（やわらかい 緑が 砂に かぶさる）
  const mossy = ["#7fa552", "#94b862", "#6d9849", "#a9c876"];
  for (let i = 0; i < 260; i += 1) {
    const s = i % 2 ? 1 : -1;
    const out = rnd() * rnd();
    const x = s > 0 ? 10.4 - out * 2.0 : -8.5 + out * 2.0;
    pool(ctx, x, -12.8 + rnd() * 22.4, 0.5 + rnd() * 0.7, 0.4 + rnd() * 0.5, `${mossy[i % 4]!}c8`);
  }
  // 参道の ふちの 石
  for (const s of [-1, 1]) {
    ctx.fillStyle = "#8d8f74";
    ctx.fillRect(s * 1.75 - 0.12, -13, 0.24, 23);
    for (let i = 0; i < 30; i++) {
      const z = 9.3 - i * 0.78;
      ctx.fillStyle = ["#c9c0b2", "#b9b2a6", "#d3cabb"][Math.floor(rnd() * 3)]!;
      ctx.beginPath();
      ctx.roundRect(s * 1.75 - 0.1, z + 0.012, 0.2, 0.75, 0.04);
      ctx.fill();
    }
  }
  // 石と 石の 間は こけの 緑
  ctx.fillStyle = "#8c9a68";
  ctx.fillRect(-1.62, -12.8, 3.24, 22.1);
  const tones = ["#e9dfcf", "#dcd3c6", "#d2cfc8", "#f0e7d7", "#e0d2bd", "#d8d6cc"];
  for (let i = 0; i < 27; i++) {
    const z = 9.2 - i * 0.84;
    const cuts = [
      [-1.6, -0.74, 0.5, 1.6],
      [-1.6, 0.12, 1.6],
      [-1.6, -0.36, 0.86, 1.6],
    ][i % 3]!;
    for (let k = 0; k < cuts.length - 1; k++) {
      const x = cuts[k]!;
      const w = cuts[k + 1]! - x;
      ctx.beginPath();
      ctx.roundRect(x + 0.018, z + 0.018, w - 0.036, 0.805, 0.07);
      ctx.fillStyle = tones[Math.floor(rnd() * tones.length)]!;
      ctx.fill();
      ctx.save();
      ctx.clip();
      // 上の ふちは 明るく、下の ふちは こい（石の 厚み）
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(x, z + 0.018, w, 0.026);
      ctx.fillStyle = "#a59a8a90";
      ctx.fillRect(x, z + 0.79, w, 0.034);
      for (let q = 0; q < 3; q += 1)
        pool(
          ctx,
          x + rnd() * w,
          z + rnd() * 0.8,
          0.3 + rnd() * 0.4,
          0.2 + rnd() * 0.2,
          ["#fffaf07a", "#b3a99a48", "#c7c9c25c"][q]!,
        );
      ctx.restore();
      // 角の こけ
      if (rnd() < 0.62)
        pool(ctx, x + (rnd() < 0.5 ? 0.06 : w - 0.06), z + 0.8, 0.26, 0.13, "#7f9f55c0");
    }
  }
  for (const side of [-1, 1]) pool(ctx, side * 2.5, 3.2, 0.85, 0.65, "#6b523066");
  pool(ctx, 0, -12.67, 9.79, 1.6, "#5a5068a0");
  pool(ctx, -5.62, -4.2, 2.6, 1.9, "#5a506870");
};

/** 参道に かかる 木かげ（まわりの 木と、画面の 外の 高い 木）。 */
const SHADES: readonly Shade[] = [
  ...shadesOf(WOODS, SUN),
  [-4.6, 8.6, 3.4, 1],
  [-5.6, 2.4, 3.6, 0.95],
  [-0.6, -5.2, 3.6, 0.8],
  [4.8, -1.4, 3.6, 0.9],
  [6.6, 6.2, 3.4, 0.95],
  [1.6, 7.4, 2.4, 0.6],
  [-4.6, -8.8, 3.4, 0.95],
  [5.2, -9.4, 3.0, 0.8],
];
const RAYS: readonly SunBeam[] = [
  [-7.4, -8.2, 1.6],
  [-4.6, -7.0, 1.1],
  [-1.8, -8.6, 1.6],
  [1.4, -7.4, 1.1],
  [4.4, -9.0, 1.5],
];
/** 本殿の つり灯ろうと、石の 灯ろうの 明かり。 */
const GLOWS: readonly Halo[] = [
  ...[-4.6, -2.3, 2.3, 4.6].map((x): Halo => [x, 2.66, -13.3, 0.85, "#ffc061"]),
  ...[7, 0.2, -6.5].flatMap((z) => [-1, 1].map((s): Halo => [s * 3.3, 1.0, z, 0.5, "#ffcf7a"])),
];

export function InariGarden() {
  return (
    <>
      <TravelSun at={SUN} />
      <fog attach="fog" args={["#cfe9f2", 15, 88]} />
      <Panorama name="horizon-satoyama" radius={92} height={46} y={-3} repeat={3} />
      <Foliage trees={WOODS} />
      <Detail make={garden} />
      <Surface draw={stones} extent={[-8.3, -12.67, 10.3, 9.26]} y={0.014} dark={0.5} />
      <Komorebi extent={[-19, -24, 21, 13]} shades={SHADES} glow="#fff4e0" gain={1.07} />
      <TreeRays beams={RAYS} sun={SUN} strength={0.26} />
      <Halos at={GLOWS} strength={0.42} />
    </>
  );
}

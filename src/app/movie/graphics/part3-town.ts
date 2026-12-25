import { clamp01, EASE, mix, onScreen, ramp, tween } from "@/app/movie/film-time";
import { blend, glowDot, glowRing, lightLine, twinkle } from "@/app/movie/graphics/brushes";
import { FINALE, FINALE_CAMERA, onTown, type P3, townY } from "@/app/movie/graphics/part3-kit";
import { LIFT, STOPS } from "@/app/movie/graphics/part3-talk";
import { curve, type Path } from "@/app/movie/graphics/path";
import { INK, type Part, rng, type Tools, WARM } from "@/app/movie/graphics/tools";

/** 73.8〜81秒: 道の 光が 町へ 流れこむ → 町を 1周して 町の 名前を 書く → 花火。 */
const TAU = Math.PI * 2;

/* ---------------------------------------------- 6つの 光が 町の 窓へ */
/** 着く 窓（まわる 町の 上の 点）と、着く ときの 画面の 場所。道の 下の 丸から 順に。 */
const WINDOWS: [P3, number, number][] = [
  [[0.814, -0.128, 1.667], 552, 705],
  [[-0.796, 0.812, 1.694], 240, 288],
  [[1.379, 0.804, 1.171], 872, 322],
  [[1.673, -0.145, 0.267], 1166, 652],
  [[1.404, 0.63, -0.05], 1149, 359],
  [[1.795, 0.064, -0.554], 1328, 531],
];
const FLIGHT = 0.9;
/** 道の 丸から 1つずつ、丸く 山なりに 飛ぶ（下の 丸から 順に）。 */
const roads = WINDOWS.map(([, x, y], i) => {
  const [x0, y0] = STOPS[STOPS.length - 1 - i]!;
  const top = Math.min(y0, y) - 90 - Math.min(110, (x - x0) * 0.11);
  return {
    go: LIFT + i * 0.1,
    path: curve(
      [x0, y0],
      [mix(x0, x, 0.2), mix(y0, top, 0.72)],
      [mix(x0, x, 0.52), top],
      [mix(x0, x, 0.85), mix(top, y, 0.5)],
      [x, y],
    ),
  };
});
/** はじめ 速く、着く 前に 少し おそく なる。 */
const fly = (t: number, go: number) => 1 - (1 - clamp01((t - go) / FLIGHT)) ** 2.2;
const flow: Part = {
  from: LIFT,
  to: 77.2,
  draw(_, t, g) {
    WINDOWS.forEach(([p], i) => {
      const { go, path } = roads[i]!;
      const land = go + FLIGHT;
      if (t < land + 0.4)
        lightLine(g, path, {
          head: (q) => fly(q, go),
          trail: 0.17,
          width: 7,
          sparks: 4,
          gold: 0.55,
          seed: `flow${i}`,
        });
      if (t < land - 0.04) return;
      const s = onScreen(FINALE_CAMERA, t - FINALE, onTown(t - FINALE, p));
      const pop = tween(t, land - 0.04, 0.4, "bounce");
      const stay = 1 - tween(t, i === 1 ? 76.05 : 76.5 + i * 0.05, 0.4, "in");
      glowDot(g, s.x, s.y, s.size * 0.055 * pop, stay * 0.95);
      const k = (t - land) / 0.8;
      if (k > 0 && k < 1)
        glowRing(g, s.x, s.y, mix(14, 92, EASE.out(k)), {
          width: 9 * (1 - k),
          power: 1 - k,
          squash: 0.62,
        });
    });
  },
};

/* ---------------------------------------------- 光が 町を 1周して、町の 名前を 書く */
/** ロゴ（film-shots.tsx の Logo）の 場所と、左から 出て くる 速さ。 */
const LOGO = { w: 6.2, h: 1.984, y: 1.98, z: 0.6 };
/** 光が 通る 線が、ロゴの まん中から どれだけ 下か。 */
const LOW = 0.97;
const written = (t: number) => ramp(t - FINALE, 4.5, 5.7) * 1.25 - 0.06;
const ORBIT = { r: 2.28, from: 76.05, to: 78.5 };
/** 道の 中で、町を まわり 終わる 所（0〜1）。 */
const TURN = 0.62;
/** 光の 道の u の 所（3D）。左の うしろ → 前 → 右 → うしろ → 左の 上 → 町の 名前。 */
function orbit(u: number, t: number): P3 {
  const v = (u - TURN) / (1 - TURN);
  // 字を 横切らない ように、英語の 下の 細い 弧に そって 通る
  const name: P3 = [(v - 0.5) * LOGO.w * 0.94, LOGO.y - LOW + 0.1 * Math.sin(Math.PI * v), LOGO.z];
  if (u >= TURN) return name;
  const k = u / TURN;
  const a = mix(0.92, -1.06, k) * Math.PI;
  const p: P3 = [
    Math.cos(a) * ORBIT.r,
    townY(t - FINALE) - 0.36 * Math.sin(a) + mix(-0.25, 0.9, k),
    Math.sin(a) * ORBIT.r,
  ];
  // 終わりは 町から はなれて、名前の はじめへ
  const near = ramp(k, 0.84, 1);
  const start: P3 = [-0.47 * LOGO.w, LOGO.y - LOW, LOGO.z];
  // はじめは、左の 会社の 窓から 出る
  const home = onTown(t - FINALE, WINDOWS[1]![0]);
  const off = 1 - ramp(k, 0, 0.2);
  return [0, 1, 2].map((i) => mix(mix(p[i]!, home[i]!, off), start[i]!, near)) as P3;
}
const head = (t: number) => {
  const x = clamp01((t - ORBIT.from) / (ORBIT.to - ORBIT.from));
  if (x < 1) return TURN * mix(x, x * x * (3 - 2 * x), 0.62);
  return mix(TURN, 1, clamp01(written(t)));
};
function orbitPath(t: number): Path {
  const at = (u: number) => onScreen(FINALE_CAMERA, t - FINALE, orbit(clamp01(u), t));
  return {
    length: 4600,
    at,
    dir: (u) => {
      const [a, b] = [at(u - 0.002), at(u + 0.002)];
      return Math.atan2(b.y - a.y, b.x - a.x);
    },
  };
}
/** 町の うしろを 通る 間は かくす（町の 丸の 上の 半分を 切りぬく）。 */
function behindTown(g: Tools, t: number) {
  const s = onScreen(FINALE_CAMERA, t - FINALE, [0, townY(t - FINALE), 0]);
  const r = 1.9 * s.size;
  for (const c of [g.light, g.glow]) {
    c.beginPath();
    c.rect(-200, -200, 2000, 1300);
    c.moveTo(s.x + r, s.y + r * 0.02);
    c.arc(s.x, s.y, r, 0, Math.PI, true);
    c.closePath();
    c.clip("evenodd");
  }
}
const writer: Part = {
  from: ORBIT.from,
  to: 80.4,
  draw(_, t, g) {
    const path = orbitPath(t);
    for (const c of [g.light, g.glow]) c.save();
    if (t < 78.5) behindTown(g, t);
    lightLine(g, path, {
      head,
      trail: (q) => head(q - mix(0.42, 0.2, clamp01((q - 78.2) / 0.5))),
      width: 12,
      sparks: 12,
      seed: "writer",
    });
    for (const c of [g.light, g.glow]) c.restore();
    const end = path.at(1);
    twinkle(g, end.x, end.y, 26, 79.62, 0.8);
  },
};

/* ---------------------------------------------- 名前の 終わりの 星が、つぎの 場面の ノートへ おりる */
/** ノートの 所（timeline.mjs の promise の iris の まん中と 同じ）。 */
const BOOK = [800, 600] as const;
const [DROP, ARRIVE] = [80.12, 80.86];
const drop: Part = {
  from: DROP - 0.1,
  to: 81.2,
  draw(_, t, g) {
    const from = orbitPath(DROP).at(1);
    const way = curve(
      [from.x, from.y],
      [from.x - 40, from.y + 110],
      [from.x - 230, from.y + 235],
      [980, 590],
      [...BOOK],
    );
    lightLine(g, way, {
      head: (q) => tween(q, DROP, ARRIVE - DROP, "move"),
      trail: 0.26,
      width: 11,
      sparks: 8,
      seed: "drop",
    });
    const k = clamp01((t - ARRIVE + 0.06) / 0.3);
    if (k > 0) glowDot(g, ...BOOK, 16 + 26 * Math.sin(Math.PI * k), 1 - k);
  },
};

/* ---------------------------------------------- 静かな 花火 */
/** 左右に 1つずつ。80.7秒までに 消えて、名前だけの 静かな 時間を 作る。 */
const HANABI = [
  { x: 196, y: 440, r: 140, at: 79.4 },
  { x: 1404, y: 440, r: 140, at: 79.55 },
];
const hanabi: Part = {
  from: 78.95,
  to: 80.75,
  draw(_, t, g) {
    HANABI.forEach((f, n) => {
      const up = curve(
        [f.x + (n % 2 ? -26 : 26), 930],
        [f.x + (n % 2 ? -10 : 10), f.y + 150],
        [f.x, f.y],
      );
      lightLine(g, up, {
        head: (q) => tween(q, f.at - 0.42, 0.42, "out"),
        trail: 0.16,
        width: 5,
        sparks: 0,
        power: 0.8 * (1 - tween(t, f.at - 0.04, 0.1, "flat")),
      });
      // 丸い つぶが 広がり、少し たれて 消える。後ろに 小さい つぶが 2つ ついて いく
      for (let j = 0; j < 4; j += 1) {
        const k = (t - f.at - j * 0.055) / 1.08;
        if (k <= 0 || k >= 1) continue;
        const e = 1 - (1 - k) ** 3;
        const fade = Math.min(1, k * 8) * (1 - k) ** 0.9;
        for (const [far, count, turn, color] of [
          [1, 15, 0, WARM[n % 2 ? 0 : 1]],
          [0.55, 9, 0.2, WARM[n % 2 ? 1 : 3]],
        ] as const)
          for (let i = 0; i < count; i += 1) {
            const a = (i / count) * TAU + turn;
            const q = f.r * far * (0.93 + 0.14 * rng(`h${n}:${i}`)()) * e;
            const x = f.x + Math.cos(a) * q;
            const y = f.y + Math.sin(a) * q + 52 * k ** 2.2;
            const r = (4.4 - j * 0.9) * (1 - 0.45 * k);
            for (const [ctx, big, c, power] of [
              [g.light, 1, blend(color!, INK.core, 0.5), 1],
              [g.glow, 2.4, color!, 0.8],
            ] as const) {
              ctx.globalAlpha = fade * power * (1 - j * 0.2);
              ctx.fillStyle = c;
              ctx.beginPath();
              ctx.arc(x, y, r * big, 0, TAU);
              ctx.fill();
            }
          }
      }
    });
  },
};

export const town: Part[] = [flow, writer, drop, hanabi];

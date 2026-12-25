import { clamp01, EASE, mix, SOUND, tween } from "@/app/movie/film-time";
import {
  burst,
  glowDot,
  glowRing,
  lightBall,
  lightLine,
  loopArrow,
  pill,
  soundWave,
  twinkle,
} from "@/app/movie/graphics/brushes";
import { arc, curve } from "@/app/movie/graphics/path";
import { NIGHT, onNightAt } from "@/app/movie/graphics/part2-places";
import { comet } from "@/app/movie/graphics/part2-tools";
import { INK, type Part, type Tools } from "@/app/movie/graphics/tools";
import { t as ui } from "@/lib/t";

/**
 * 間違える → もう 1回 → 通じる → 町に はじめての 明かり（41〜53.5秒）。
 */
/**
 * 丸い 矢印の まん中。2つの 場面の どちらも、右は あいて いる。矢印は「ぽよん」の 音で 走り、札は 少し 後
 * （先に、ふきだしを 読む 時間を 作る）。場面の 終わりまで 残して、いっしょに 消える。
 */
const [AX, AY] = [1370, 430];
const again: Part[] = SOUND.oops.map((s) => ({
  from: s - 0.05,
  to: s + 2.6,
  draw(_, __, g) {
    // 光が 先に 走り、矢印は 少し あとから 伸びる
    const o = { from: s + 0.16, secs: 0.62, to: s + 2.52, startDeg: -75, turns: 0.9 };
    loopArrow(g, AX, AY, 188, { ...o, ry: 146, color: INK.green, width: 17, seed: "again" });
    // 矢印の 先を 光が ひっぱる
    lightLine(g, arc(AX, AY, 192, 143, o.startDeg, 1.35), {
      head: (q) => tween(q, s - 0.05, 1.0, "move"),
      trail: 0.2,
      width: 13,
      sparks: 10,
      seed: `again${s}`,
    });
    pill(g, ui("movie.again"), AX, AY + 2, {
      from: s + 0.75,
      to: s + 2.52,
      size: 50,
      color: INK.green,
      tilt: -4,
    });
  },
}));

/** 「おねがいします！」男の子の 口 → 店員さん。 */
const voice: Part = {
  from: SOUND.voice,
  to: 49.3,
  draw(_, __, g) {
    soundWave(g, 884, 506, 192, {
      from: 47.25,
      to: 48.1,
      gap: 0.21,
      life: 0.8,
      r0: 56,
      r1: 300,
      spread: 88,
      width: 15,
    });
  },
};

/** ビルの 窓の 面（町の 中の 3Dの 場所。動画の 51.0秒と 52.5秒の コマから 計算した）。 */
const WALL = {
  at: [-0.5309, 0.9112, 1.9609],
  right: [0.179, 0.0649, -0.1057],
  down: [0.0335, -0.2475, -0.0997],
} as const;
const wall = (t: number, u: number, v: number) => {
  const [x, y, z] = [0, 1, 2].map((i) => WALL.at[i]! + WALL.right[i]! * u + WALL.down[i]! * v) as [
    number,
    number,
    number,
  ];
  return onNightAt(t, x, y, z);
};
/** 町の 1つ目の 窓までの 道。 */
const [FLY, LAND] = [NIGHT + 0.08, SOUND.lights[0]!];
const fly = curve([850, 300], [1120, 250], [1230, 470], [900, 640], [560, 560], [345, 330]);
function flyAt(t: number) {
  const goal = wall(LAND, 0.527, 0.52);
  const u = tween(t, FLY, LAND - FLY, "move");
  const p = fly.at(u);
  const pull = clamp01((u - 0.6) / 0.4) ** 2;
  return { x: p.x + (goal.x - 345) * pull, y: p.y + (goal.y - 330) * pull };
}

/** 「はい！」で 2人の 間に 光の 丸が はじける。2人の 顔の 間の 空いた 所で 大きく なり、町へ 開く 窓に なる。 */
const YES = SOUND.yes;
const BALL = { x: 826, y: 345 };
/** 窓が 開く 所（timeline.mjs の first-light の iris と 同じ）。 */
const BURST = { x: 850, y: 300 };
/** 「はい！」の ふきだし（film-shots.tsx の Please の Bubble）の まん中。 */
const SAY = { x: 604, y: 108 };
const ball = (t: number) => {
  const up = tween(t, YES, 0.5, "bounce");
  const float = Math.sin((t - YES) * 5) * 6 * clamp01((t - YES - 0.4) / 0.3);
  const go = tween(t, 49.88, 0.36, "pull");
  return {
    x: mix(BALL.x, BURST.x, go),
    y: mix(mix(BALL.y + 75, BALL.y - 7, up) + float, BURST.y, go),
    r: 40 * up * (1 + 0.1 * Math.sin((t - YES) * 9) * (1 - go)) + 62 * Math.max(0, go) ** 2,
  };
};
const yes: Part = {
  from: YES,
  to: NIGHT + 0.4,
  draw(ctx, t, g) {
    const b = ball(t);
    // 町に 入ると、小さく なって 飛んで いく
    if (t > FLY) Object.assign(b, flyAt(t), { r: mix(b.r, 9, tween(t, FLY, 0.3, "move")) });
    // ふきだしの まわりの 短い 線
    const k = clamp01((t - YES - 0.02) / 0.5);
    if (k > 0 && k < 1) {
      ctx.strokeStyle = "#f0a02c";
      ctx.lineCap = "round";
      for (let i = 0; i < 7; i += 1) {
        const a = ((-168 + i * 26) * Math.PI) / 180;
        const [c, n] = [Math.cos(a), Math.sin(a)];
        const e = EASE.out(k);
        const inner = mix(0.98, 1.12, e);
        const outer = mix(1.0, 1.32, EASE.out(clamp01(k * 1.6)));
        ctx.lineWidth = 11 * (1 - EASE.in(k));
        ctx.beginPath();
        ctx.moveTo(SAY.x + c * 172 * inner, SAY.y + n * 108 * inner);
        ctx.lineTo(SAY.x + c * 172 * outer, SAY.y + n * 108 * outer);
        ctx.stroke();
      }
    }
    burst(g, BALL.x, BALL.y, {
      start: YES + 0.06,
      r: 128,
      size: 18,
      count: 10,
      life: 0.6,
      seed: "yes",
    });
    for (const [d, r] of [
      [0.04, 142],
      [0.18, 100],
    ] as const) {
      const q = clamp01((t - YES - d) / 0.75);
      if (q > 0 && q < 1)
        glowRing(g, BALL.x, BALL.y, r * EASE.out(q), {
          width: 12 * (1 - q),
          power: (1 - q) ** 1.2,
        });
    }
    // 光の 丸
    lightBall(ctx, b.x, b.y, b.r);
    for (let i = 0; i < 3; i += 1)
      twinkle(
        g,
        BALL.x + [-92, 96, 78][i]!,
        BALL.y - 7 + [-44, -34, 60][i]!,
        26,
        YES + 0.26 + i * 0.11,
        0.42,
      );
  },
};

/* ---- 町の はじめての 明かり */
/** 窓（横・たて 3つずつ）が つく 順。鐘の 音に 合わせる。 */
const COLS = [
  [0, 0.33],
  [0.365, 0.69],
  [0.725, 1],
] as const;
const ROWS = [
  [0, 0.265],
  [0.39, 0.65],
  [0.77, 1],
] as const;
const WINDOWS: [number, number, number][] = [
  [1, 1, 0],
  [0, 1, 1],
  [2, 1, 1],
  [1, 0, 2],
  [0, 0, 2],
  [1, 2, 3],
  [2, 2, 3],
  [2, 0, 4],
  [0, 2, 4],
];
function light(g: Tools, t: number, [c, r, n]: [number, number, number]) {
  const on = SOUND.lights[n]!;
  const k = tween(t, on, 0.3, "bounce");
  // 上の 2段は、町の 絵の 窓が 自分で つく ところで ゆずる
  const power = r < 2 ? 1 - tween(t, 52.54, 0.28, "move") : 1;
  if (k <= 0 || power <= 0) return;
  const [cu, cv] = [(COLS[c]![0] + COLS[c]![1]) / 2, (ROWS[r]![0] + ROWS[r]![1]) / 2];
  const [w, h] = [(COLS[c]![1] - COLS[c]![0]) / 2, (ROWS[r]![1] - ROWS[r]![0]) / 2];
  const pts = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => wall(t, cu + a! * w * k, cv + b! * h * k));
  const flash = 1 - clamp01((t - on) / 0.5);
  for (const [q, color, alpha] of [
    [g.light, "#ffdc86", 0.8 + 0.2 * flash],
    [g.glow, INK.gold, 0.32 + 0.5 * flash],
  ] as const) {
    q.globalAlpha = alpha * power;
    q.fillStyle = color;
    q.beginPath();
    for (const p of pts) q.lineTo(p.x, p.y);
    q.closePath();
    q.fill();
  }
}
const first: Part = {
  from: NIGHT + 0.05,
  to: 53.5,
  draw(_, t, g) {
    comet(g, flyAt, {
      from: FLY + 0.18,
      to: LAND,
      trail: 0.42,
      width: 15,
      sparks: 14,
      seed: "first",
    });
    for (const w of WINDOWS) light(g, t, w);
    const here = wall(t, 0.5, 0.52);
    // 着いた 所の 光と、町に ひろがる 輪
    const hit = clamp01((t - LAND) / 0.45);
    if (t >= LAND && hit < 1) glowDot(g, here.x, here.y, 62 * EASE.out(hit), (1 - hit) ** 1.2);
    const foot = wall(t, 0.6, 1.5);
    const k = clamp01((t - LAND - 0.02) / 1.5);
    if (k > 0 && k < 1)
      glowRing(g, foot.x, foot.y, mix(40, 980, EASE.out(k)), {
        squash: 0.5,
        width: 11 * (1 - 0.6 * k),
        power: Math.min(1, k * 8) * (1 - k) ** 1.5,
      });
  },
};

export const yesParts = [...again, voice, yes, first];

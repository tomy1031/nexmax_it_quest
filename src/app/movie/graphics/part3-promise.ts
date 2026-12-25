import * as THREE from "three";
import { clamp01, EASE, mix, onScreen, ramp, SOUND, tween } from "@/app/movie/film-time";
import { burst, glowDot, lightBall, lightLine, rings, twinkle } from "@/app/movie/graphics/brushes";
import { MERGE, PROMISE, PROMISE_CAMERA } from "@/app/movie/graphics/part3-kit";
import { curve, svg, track } from "@/app/movie/graphics/path";
import { INK, type Part, type Tools } from "@/app/movie/graphics/tools";

/**
 * 81〜90秒: ノートから 光が もれる → 2本の 光が ノートを つつんで、上で ちょう結びに なる（あなたへの おくり物）
 * → そこから 出た 光の 玉が まん中で 待つ → 2つの 影が 光へ 歩いて 1つに なる → 光が「？」を かく。
 */
/** ノートの 面の 点（m。まん中が 0,0・y は 上）が 画面の どこか。film-shots.tsx の Promise の book と 同じ 動き。 */
const [HALF_W, HALF_H] = [0.178, 0.226];
const spot = new THREE.Vector3();
const lean = new THREE.Euler();
function onBook(t: number, x: number, y: number) {
  const q = t - PROMISE;
  const k = ramp(q, 0.3, 1.5);
  spot
    .set(x, y, 0.034)
    .multiplyScalar(1.12)
    .applyEuler(lean.set(-0.12, Math.sin(q * 1.3) * 0.05, 0));
  return onScreen(PROMISE_CAMERA, q, [
    spot.x,
    spot.y + mix(0.5, 0.65, k),
    spot.z + mix(0.2, 0.44, k),
  ]);
}
const GO = 82.0;
const MEET = 83.35;
const head = (t: number) => tween(t, GO, MEET - GO, "move");
/** ノートの ふち（下の まん中 → 角 → 上の まん中）。side 1 右・-1 左。 */
const edge = (t: number, side: 1 | -1) => {
  const r = 0.03;
  const pts: [number, number][] = [
    [0, -HALF_H],
    [HALF_W - r, -HALF_H],
  ];
  for (let i = 1; i <= 6; i += 1) {
    const a = (i / 6 - 1) * (Math.PI / 2);
    pts.push([HALF_W - r + Math.cos(a) * r, -HALF_H + r + Math.sin(a) * r]);
  }
  for (let i = 0; i <= 6; i += 1) {
    const a = (i / 6) * (Math.PI / 2);
    pts.push([HALF_W - r + Math.cos(a) * r, HALF_H - r + Math.sin(a) * r]);
  }
  pts.push([0, HALF_H]);
  return track(pts.map(([x, y]) => onBook(t, x * side, y)));
};

/** ノートから 上へ もれる 光。 */
function leak(g: Tools, t: number) {
  const power = tween(t, 81.25, 0.7, "move") * (1 - tween(t, 83.2, 0.9, "move"));
  if (power <= 0) return;
  const s = onBook(t, 0, HALF_H);
  for (let i = 0; i < 5; i += 1) {
    const a = -Math.PI / 2 + (i - 2) * 0.17 + 0.05 * Math.sin(t * 1.4 + i * 2);
    const long = (210 + 50 * Math.sin(i * 2.4 + t * 1.8)) * power;
    const x = s.x + (i - 2) * 30;
    const f = g.glow.createLinearGradient(x, s.y, x + Math.cos(a) * long, s.y + Math.sin(a) * long);
    f.addColorStop(0, "rgba(255,226,160,1)");
    f.addColorStop(1, "rgba(255,196,92,0)");
    g.glow.globalAlpha = power;
    g.glow.fillStyle = f;
    g.glow.beginPath();
    g.glow.moveTo(x - 13, s.y);
    g.glow.lineTo(x + Math.cos(a - 0.09) * long, s.y + Math.sin(a - 0.09) * long);
    g.glow.lineTo(x + Math.cos(a + 0.09) * long, s.y + Math.sin(a + 0.09) * long);
    g.glow.lineTo(x + 13, s.y);
    g.glow.fill();
  }
}
/** ちょうむすび（まん中が 0,0）。 */
const BOW = [
  svg("M0 0C-16 -46 -84 -58 -92 -16C-98 20 -36 22 0 0"),
  svg("M0 0C16 -46 84 -58 92 -16C98 20 36 22 0 0"),
  svg("M0 0C-8 22 -26 44 -50 54"),
  svg("M0 0C8 22 26 44 50 54"),
];
const promise: Part = {
  from: 81.2,
  to: MERGE + 0.4,
  draw(_, t, g) {
    leak(g, t);
    // 影の 場面に 変わる 前に、むすび目は 消える（玉だけが 残る）
    const fade = 1 - tween(t, MERGE - 0.25, 0.4, "move");
    const tied = tween(t, MEET, 0.4, "move");
    for (const side of [1, -1] as const)
      lightLine(g, edge(t, side), {
        head,
        trail: "keep",
        width: mix(8, 5, tied),
        power: fade * mix(1, 0.72, tied),
        sparks: 6,
        seed: `gift${side}`,
      });
    if (t <= MEET || fade <= 0) return;
    const { x, y } = onBook(t, 0, HALF_H + 0.012);
    const breathe = 1 + 0.03 * Math.sin((t - MEET) * 2.4);
    const k = mix(0.4, 0.8, tween(t, MEET, 0.5, "bounce")) * breathe;
    for (const c of [g.light, g.glow]) {
      c.save();
      c.translate(x, y);
      c.scale(k, k);
    }
    BOW.forEach((p, i) =>
      lightLine(g, p, {
        head: (q) => tween(q, MEET + (i > 1 ? 0.22 : 0), i > 1 ? 0.3 : 0.42, "move"),
        trail: "keep",
        width: i > 1 ? 7 : 9,
        sparks: 0,
        power: fade,
        seed: `bow${i}`,
      }),
    );
    for (const c of [g.light, g.glow]) c.restore();
    glowDot(g, x, y, 8 * k, fade);
    burst(g, x, y, {
      start: MEET + 0.3,
      life: 0.8,
      shape: "star",
      light: true,
      ring: false,
      r: 96,
      count: 7,
      size: 7,
      colors: [INK.gold, INK.core],
    });
  },
};

/* ---------------------------------------------- 光の 玉が まん中で 待つ */
/** 玉が 待つ 所（2人の 顔の 間。影の 場面でも 同じ 所）。 */
const WAIT = { x: 800, y: 396 };
const RISE = 84.55;
/** 影が 1つに なって、玉が「？」を かきはじめる 秒。 */
const WRITE = 87.66;
const ball: Part = {
  from: RISE,
  to: WRITE,
  draw(ctx, t) {
    const k = tween(t, RISE, 0.75, "move");
    const from = onBook(RISE, 0, HALF_H + 0.012);
    const x = mix(from.x, WAIT.x, k);
    // 書きはじめる 前に 止まる
    const still = tween(t, WRITE - 0.5, 0.5, "move");
    const y = mix(from.y, WAIT.y, k) + Math.sin((t - RISE) * 2.6) * 7 * k * (1 - still);
    // 影が 近づくと、少し 大きく あたたかく なる。1つに なる 時に、線の 太さに もどる
    const near = ramp(t, MERGE + 0.3, MERGE + 1.6);
    const r = mix(mix(7, 19, k), 27, near) * mix(1, 0.45, still);
    lightBall(ctx, x, y, r);
  },
};

/* ---------------------------------------------- 「？」の 点で 止まる → 朝の 光 */
const DOT = { x: 792, y: 482 };
const fall = curve([WAIT.x, WAIT.y], [842, 372], [838, 440], [DOT.x, DOT.y]);
const question: Part = {
  from: WRITE,
  to: 90,
  draw(_, t, g) {
    const end = 1 - tween(t, 89, 0.7, "move");
    lightLine(g, fall, {
      head: (q) => tween(q, WRITE, SOUND.question - WRITE, "move"),
      trail: 0.2,
      width: 11,
      hold: true,
      sparks: 6,
      power: end,
    });
    twinkle(g, DOT.x, DOT.y, 34, SOUND.question + 0.06, 0.6);
    // ベルの 音で、輪が 朝の 光の 中へ ひろがる
    rings(g, DOT.x, DOT.y, {
      start: SOUND.question,
      count: 1,
      life: 1.4,
      r0: 24,
      r1: 620,
      width: 12,
      power: 0.7 * EASE.out(clamp01(end + 0.2)),
    });
  },
};
export const ending: Part[] = [promise, ball, question];

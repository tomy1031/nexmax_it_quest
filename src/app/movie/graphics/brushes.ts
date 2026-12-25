import { appear, clamp01, EASE, mix, spring, tween } from "@/app/movie/film-time";
import { arc, type Path, part as partOf } from "@/app/movie/graphics/path";
import { INK, noise, rng, type Tools, WARM } from "@/app/movie/graphics/tools";
import { FONT_FAMILY } from "@/factory/text-canvas";
import { FURIGANA } from "@/lib/furigana-index";
import { annotateRuby } from "@/lib/text/furigana";

/**
 * 動く 絵の 共通の 筆。どれも 1つ目に draw の g を わたす。x・y は 1600×900 の 座標、時間は 動画の 頭からの 秒。
 * 光の 物（lightLine・glowDot・glowRing・rings・soundWave・twinkle・shine）は 光の 層へ、
 * 形の ある 物（burst・title・pill・badge・question・loopArrow の color つき）は ふつうの 層へ 描く。
 */
type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const font = (size: number) => `800 ${size}px ${FONT_FAMILY}`;
/** 色 a → b を k（0〜1）で まぜる。#rrggbb だけ。 */
export function blend(a: string, b: string, k: number): string {
  const n = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(mix(n(a, i), n(b, i), clamp01(k)))).join(" ")})`;
}

/* ------------------------------------------------------------------ 光 */
/** 光の 丸（まん中 クリーム・まわり 金）。 */
export function glowDot(
  g: Tools,
  x: number,
  y: number,
  r: number,
  power = 1,
  core: string = INK.core,
) {
  if (r <= 0.05 || power <= 0) return;
  const f = g.light.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, core);
  f.addColorStop(0.55, core);
  f.addColorStop(1, "rgba(255,196,92,0)");
  g.light.globalAlpha = clamp01(power);
  g.light.fillStyle = f;
  g.light.beginPath();
  g.light.arc(x, y, r, 0, TAU);
  g.light.fill();
  g.glow.globalAlpha = clamp01(power * 0.9);
  g.glow.fillStyle = INK.gold;
  g.glow.beginPath();
  g.glow.arc(x, y, r * 1.7 + 2, 0, TAU);
  g.glow.fill();
}

/** 光の 玉（「はい！」・最後の「？」に なる 光）。どんな 明るさの 地でも 同じに 見える ように、ふつうの 層へ 描く。 */
export function lightBall(ctx: Ctx, x: number, y: number, r: number, alpha = 1) {
  if (r <= 0.1 || alpha <= 0) return;
  const f = ctx.createRadialGradient(x, y, 0, x, y, r * 1.9);
  f.addColorStop(0, "#fffdf2");
  f.addColorStop(0.42, "#fff3cf");
  f.addColorStop(0.56, "rgba(255,206,110,0.85)");
  f.addColorStop(1, "rgba(255,196,92,0)");
  ctx.globalAlpha = alpha;
  ctx.fillStyle = f;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.9, 0, TAU);
  ctx.fill();
}

/** 太さの 変わる 帯を 塗る。width(v) は v（0〜1）の 所の 太さ。 */
function ribbon(ctx: Ctx, p: Path, a: number, b: number, width: (v: number) => number) {
  const n = Math.max(3, Math.min(260, Math.ceil((p.length * Math.abs(b - a)) / 7)));
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i <= n; i += 1) {
    const u = mix(a, b, i / n);
    const { x, y } = p.at(u);
    const d = p.dir(u) + Math.PI / 2;
    const w = width(i / n) / 2;
    left.push([x + Math.cos(d) * w, y + Math.sin(d) * w]);
    right.push([x - Math.cos(d) * w, y - Math.sin(d) * w]);
  }
  ctx.beginPath();
  for (const [x, y] of left) ctx.lineTo(x, y);
  for (const [x, y] of right.reverse()) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

export type LightLine = {
  /** 頭の 場所（0〜1）。秒から 決める 式で わたす。例 (t) => tween(t, 24, 1.2, "move") */
  head: (t: number) => number;
  /** 尾: 数なら「その 秒だけ 前の 頭の 場所」まで（頭が 止まると 尾が 追いつく）。"keep" なら 線が 残る。式でも よい。 */
  trail?: number | "keep" | ((t: number) => number);
  /** いちばん 太い 所（px） */
  width?: number;
  /** 明るさ 0〜1 */
  power?: number;
  /** とぎれとぎれ 0（つながる）〜1（ほとんど 切れる） */
  gaps?: number;
  /** 後ろに つく 光の つぶの 数 */
  sparks?: number;
  /** 頭が 止まっても 丸い 光を 残す */
  hold?: boolean;
  /** まん中の 色を 金に 寄せる（0 クリーム 〜 1 金） */
  gold?: number;
  seed?: string;
};
/** ひとすじの 光。はじめ 細く、まん中が 太い。頭に 丸い 光、後ろに 小さい つぶ。 */
export function lightLine(g: Tools, p: Path, o: LightLine) {
  const { width = 9, power = 1, gaps = 0, sparks = 9, seed = "line" } = o;
  const { trail = 0.45, hold = false } = o;
  const core: string = o.gold ? blend(INK.core, INK.gold, o.gold) : INK.core;
  const t = g.t;
  const head = o.head(t);
  const tail =
    trail === "keep" ? 0 : typeof trail === "number" ? o.head(t - trail) : clamp01(trail(t));
  if (power <= 0) return;
  const len = Math.abs(head - tail) * p.length;
  if (len > 1) {
    const kept = trail === "keep";
    const shape = (v: number) => {
      const u = mix(tail, head, v);
      const s = u * p.length;
      const body = kept
        ? 0.62 + 0.38 * Math.sin(Math.PI * v)
        : 0.1 + 0.9 * Math.sin(Math.PI * v ** 0.72) ** 0.8;
      const tip = Math.min(1, (v * len) / 60 + 0.12, ((1 - v) * len) / 14 + 0.3);
      const hand = 0.86 + 0.28 * noise(seed, s / 70);
      const gate = gaps > 0 ? clamp01((noise(`${seed}g`, s / 46) - gaps) * 7 + 0.5) : 1;
      return width * body * tip * hand * gate;
    };
    g.light.globalAlpha = clamp01(power);
    g.light.fillStyle = core;
    ribbon(g.light, p, tail, head, shape);
    g.glow.globalAlpha = clamp01(power * 0.95);
    g.glow.fillStyle = INK.gold;
    ribbon(g.glow, p, tail, head, (v) => shape(v) * 2.6);
  }
  // 頭の 丸い 光。動いて いる 間だけ
  const moved = Math.abs(head - o.head(t - 0.22)) * p.length;
  const ball = hold ? 1 : clamp01(moved / 50);
  if (ball > 0 && (head > 0 || hold)) {
    const at = p.at(head);
    glowDot(g, at.x, at.y, width * (0.75 + 0.4 * ball), power * ball, core);
  }
  // 光の つぶ: 通った 所で 生まれて、ただよって 消える
  const life = 0.62;
  const rate = sparks / life;
  for (let j = 0; j <= sparks; j += 1) {
    const tick = Math.floor(t * rate) - j;
    const born = tick / rate;
    const age = (t - born) / life;
    const u = o.head(born);
    if (age > 1 || Math.abs(u - o.head(born - 0.04)) * p.length < 3) continue;
    const r = rng(`${seed}:${tick}`);
    const at = p.at(u);
    const d = p.dir(u);
    const side = (r() - 0.5) * 2;
    const go = 14 + 34 * EASE.out(age);
    glowDot(
      g,
      at.x + Math.cos(d + Math.PI / 2) * side * go - Math.cos(d) * r() * go,
      at.y + Math.sin(d + Math.PI / 2) * side * go - Math.sin(d) * r() * go - 10 * age,
      width * (0.2 + 0.32 * r()) * (1 - age * age),
      power * (1 - age),
      core,
    );
  }
}

export type Ring = {
  width?: number;
  power?: number;
  /** たての つぶれ（机の 上の 輪は 0.35 くらい） */
  squash?: number;
  /** 金（0）〜 クリーム（1） */
  core?: number;
};
/** 丸い 光の 輪 1本。 */
export function glowRing(g: Tools, x: number, y: number, r: number, o: Ring = {}) {
  const { width = 7, power = 1, squash = 1, core = 1 } = o;
  if (r <= 0 || width <= 0 || power <= 0) return;
  for (const [ctx, w, a, color] of [
    [g.light, width, power, blend(INK.gold, INK.core, core)],
    [g.glow, width * 2.4, power * 0.8, INK.gold],
  ] as const) {
    ctx.globalAlpha = clamp01(a);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * squash, 0, 0, TAU);
    ctx.stroke();
  }
}
/** ひろがる 光の 輪 count 本（電話の ベル・町に ひろがる 明かり）。 */
export function rings(
  g: Tools,
  x: number,
  y: number,
  o: Ring & {
    start: number;
    count?: number;
    gap?: number;
    life?: number;
    r0?: number;
    r1?: number;
  },
) {
  const { start, count = 3, gap = 0.2, life = 0.95, r0 = 20, r1 = 190, width = 8, power = 1 } = o;
  for (let i = 0; i < count; i += 1) {
    const k = (g.t - start - i * gap) / life;
    if (k <= 0 || k >= 1) continue;
    const fade = Math.min(1, k * 8) * (1 - k) ** 1.3;
    glowRing(g, x, y, mix(r0, r1, EASE.out(k * 0.8) / EASE.out(0.8)), {
      ...o,
      width: width * (1 - 0.6 * k),
      power: power * fade,
    });
  }
}
/** 声の 三日月 1つ（まん中が 太く、両はしが 細い）。a 進む 向き・open 開きの 半分（ラジアン）。 */
export function crescent(
  g: Tools,
  x: number,
  y: number,
  r: number,
  o: { a: number; open: number; width: number; power: number; gold?: number },
) {
  const { a, open, width, power, gold = 0 } = o;
  if (power <= 0) return;
  const n = 24;
  for (const [ctx, scale, alpha, color] of [
    [g.light, 1, power, blend(INK.core, INK.gold, gold)],
    [g.glow, 2.3, power * 0.85, INK.gold],
  ] as const) {
    ctx.globalAlpha = clamp01(alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const side of [1, -1])
      for (let i = 0; i <= n; i += 1) {
        const v = side > 0 ? i / n : 1 - i / n;
        const q = a + mix(-open, open, v);
        const w = side * (width * scale * 0.5 * Math.sin(Math.PI * v) ** 0.7 + 0.8);
        ctx.lineTo(x + Math.cos(q) * (r + w), y + Math.sin(q) * (r + w));
      }
    ctx.closePath();
    ctx.fill();
  }
}
/** 声・音の 波。angle の 向き（度。0 右・180 左）へ、弧が 順に すすむ。 */
export function soundWave(
  g: Tools,
  x: number,
  y: number,
  angle: number,
  o: {
    from: number;
    to: number;
    /** 弧の 開き（度） */
    spread?: number;
    gap?: number;
    life?: number;
    r0?: number;
    r1?: number;
    width?: number;
    power?: number;
    /** 0 クリーム 〜 1 金 */
    gold?: number;
  },
) {
  const { from, to, spread = 64, gap = 0.3, life = 1.0, r0 = 26, r1 = 260 } = o;
  const { width = 11, power = 1, gold = 0 } = o;
  const a = (angle * Math.PI) / 180;
  const half = (spread * Math.PI) / 360;
  for (let start = from; start < to - 0.05; start += gap) {
    const k = (g.t - start) / life;
    if (k <= 0 || k >= 1) continue;
    const r = mix(r0, r1, k);
    const fade = Math.min(1, k * 6) * Math.min(1, (1 - k) * 2.2);
    const open = half * (0.75 + 0.25 * k);
    crescent(g, x, y, r, { a, open, width, power: fade * power, gold });
  }
}
function starPath(ctx: Ctx, x: number, y: number, r: number, turn: number, waist = 0.2) {
  ctx.beginPath();
  for (let i = 0; i < 4; i += 1) {
    const a = turn + (i * Math.PI) / 2 - Math.PI / 2;
    const b = a + Math.PI / 4;
    const c = a + Math.PI / 2;
    if (!i) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.quadraticCurveTo(
      x + Math.cos(b) * r * waist,
      y + Math.sin(b) * r * waist,
      x + Math.cos(c) * r,
      y + Math.sin(c) * r,
    );
  }
  ctx.closePath();
}
/** 小さい 星の 光。at 秒に いちばん 明るく なり、life 秒で 消える。 */
export function twinkle(g: Tools, x: number, y: number, r: number, at: number, life = 0.9) {
  const k = (g.t - at) / life + 0.25;
  if (k <= 0 || k >= 1) return;
  const s = Math.sin(Math.PI * k) ** 0.8;
  g.light.globalAlpha = s;
  g.light.fillStyle = INK.core;
  starPath(g.light, x, y, r * (0.5 + 0.5 * s), k * 0.5);
  g.light.fill();
  g.glow.globalAlpha = s * 0.7;
  g.glow.fillStyle = INK.gold;
  starPath(g.glow, x, y, r * 1.2 * s, k * 0.5, 0.4);
  g.glow.fill();
}
/** ロゴなどの 絵の 形の 中だけを、光の 筋が 左から 右へ 通る。k 0 → 1。x,y,w,h は 絵を 置いて ある 所。 */
export function shine(
  g: Tools,
  path: string,
  x: number,
  y: number,
  w: number,
  h: number,
  k: number,
  power = 0.6,
) {
  const im = g.img(path);
  if (!im || k <= 0 || k >= 1) return;
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  const q = c.getContext("2d")!;
  q.drawImage(im, 0, 0, c.width, c.height);
  q.globalCompositeOperation = "source-in";
  const cx = mix(-0.25, 1.25, k) * w;
  const f = q.createLinearGradient(cx - w * 0.13, 0, cx + w * 0.13, h * 0.35);
  f.addColorStop(0, "rgba(255,196,92,0)");
  f.addColorStop(0.5, INK.core);
  f.addColorStop(1, "rgba(255,196,92,0)");
  q.fillStyle = f;
  q.fillRect(0, 0, c.width, c.height);
  g.light.globalAlpha = power;
  g.light.drawImage(c, x, y, w, h);
  g.glow.globalAlpha = power * 0.6;
  g.glow.drawImage(c, x, y, w, h);
}

/* ------------------------------------------------------------------ はじける 点と 丸 */
export type Burst = {
  start: number;
  life?: number;
  /** 点が とぶ 遠さ */
  r?: number;
  count?: number;
  size?: number;
  colors?: readonly string[];
  /** dot 丸・star 星・paper 紙ふぶき */
  shape?: "dot" | "star" | "paper";
  /** 落ちる 強さ（紙ふぶきは 1 くらい） */
  gravity?: number;
  /** ひろがる 輪も 出す */
  ring?: boolean;
  /** 光の 層へ 描く（夜の 場面・花火） */
  light?: boolean;
  seed?: string;
};
/** ぽんと はじける 点と 丸。start 秒から life 秒で 消える。 */
export function burst(g: Tools, x: number, y: number, o: Burst) {
  const { start, r = 74, count = 9, size = 9, colors = WARM, shape = "dot", light = false } = o;
  const { gravity = shape === "paper" ? 1 : 0, ring = shape !== "paper", seed = "burst" } = o;
  const life = o.life ?? (shape === "paper" ? 1.5 : 0.5);
  const k = (g.t - start) / life;
  if (k <= 0 || k >= 1) return;
  const e = EASE.out(k);
  const small = 1 - EASE.in(k);
  const layers: [Ctx, number][] = light
    ? [
        [g.light, 1],
        [g.glow, 1.8],
      ]
    : [[g.ctx, 1]];
  for (const [ctx, big] of layers) {
    if (ring) {
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = light ? INK.gold : colors[0]!;
      ctx.lineWidth = size * 0.9 * (1 - e) * big;
      if (ctx.lineWidth > 0.3) {
        ctx.beginPath();
        ctx.arc(x, y, r * 0.72 * e, 0, TAU);
        ctx.stroke();
      }
    }
    for (let i = 0; i < count; i += 1) {
      const q = rng(`${seed}:${i}`);
      const a = ((i + 0.6 * q()) / count) * TAU + 0.3;
      const far = r * (0.62 + 0.5 * q()) * e;
      const px = x + Math.cos(a) * far;
      const py = y + Math.sin(a) * far + gravity * r * 1.1 * k * k;
      const s = size * (0.6 + 0.6 * q()) * big * Math.min(1, k * 7);
      const color = colors[i % colors.length]!;
      ctx.fillStyle = light ? blend(color, INK.core, big > 1 ? 0 : 0.55) : color;
      ctx.globalAlpha = shape === "paper" ? Math.min(1, (1 - k) * 4) : 1;
      if (shape === "paper") {
        const turn = q() * TAU + k * (5 + 5 * q());
        ctx.save();
        ctx.translate(px + Math.sin(k * 7 + i) * 10, py);
        ctx.rotate(turn);
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(turn * 1.3)));
        ctx.beginPath();
        ctx.roundRect(-s, -s * 0.62, s * 2, s * 1.24, s * 0.3);
        ctx.fill();
        ctx.restore();
      } else if (shape === "star") {
        starPath(ctx, px, py, s * 1.7 * small, k + i, 0.42);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0, s * 0.62 * small), 0, TAU);
        ctx.fill();
      }
    }
  }
}

/* ------------------------------------------------------------------ 字 */
type Glyph = { c: string; x: number; w: number };
type Kana = { text: string; x: number; w: number; first: number };
/** 1行を 字ごとに 分け、ふりがなの 場所も 決める。x は 行の まん中が 0。 */
function layout(ctx: Ctx, text: string, size: number) {
  ctx.font = font(size);
  const glyphs: Glyph[] = [];
  const kana: Kana[] = [];
  let x = 0;
  for (const seg of annotateRuby(text, FURIGANA)) {
    const from = x;
    const first = glyphs.length;
    for (const c of seg.text) {
      const w = ctx.measureText(c).width;
      glyphs.push({ c, x: x + w / 2, w });
      x += w;
    }
    if (seg.reading) kana.push({ text: seg.reading, x: (from + x) / 2, w: x - from, first });
  }
  for (const q of glyphs) q.x -= x / 2;
  for (const q of kana) q.x -= x / 2;
  return { glyphs, kana, width: x };
}
/** ふりがなを 1つ 描く（漢字より 長い ときは 細める）。 */
function drawKana(ctx: Ctx, k: Kana, size: number, y: number, edge?: string) {
  ctx.font = font(size * 0.42);
  const w = ctx.measureText(k.text).width;
  ctx.save();
  ctx.translate(k.x, y);
  ctx.scale(Math.min(1, (k.w * 1.12) / w), 1);
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = size * 0.15;
    ctx.strokeText(k.text, 0, 0);
  }
  ctx.fillText(k.text, 0, 0);
  ctx.restore();
}

export type Title = {
  from: number;
  to: number;
  size?: number;
  color?: string;
  /** 字の ふちの 色 */
  edge?: string;
  /** 1字の ずれ（秒） */
  gap?: number;
  align?: "left" | "center" | "right";
};
/** 題字。下から 1字ずつ、少し 行きすぎて 止まる。x,y は 字の 下の 線（align の 所）。 */
export function title(g: Tools, text: string, x: number, y: number, o: Title) {
  const { from, to, size = 96, color = INK.white, edge = "#3b2f5c", gap = 0.05 } = o;
  const { align = "center" } = o;
  const { ctx, t } = g;
  const { glyphs, kana, width } = layout(ctx, text, size);
  const leave = tween(t, to - 0.24, 0.24, "in");
  if (t < from || leave >= 1) return;
  const step = Math.min(gap, 0.5 / Math.max(1, glyphs.length - 1));
  ctx.save();
  ctx.translate(x + (align === "left" ? width / 2 : align === "right" ? -width / 2 : 0), y);
  ctx.translate(0, -size * 0.14 * leave);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  // ふちを 全部 描いてから 字を 描く（となりの 字に ふちが かからない）
  for (const pass of ["edge", "fill"] as const) {
    ctx.fillStyle = color;
    ctx.strokeStyle = edge;
    glyphs.forEach((q, i) => {
      const a = from + i * step;
      const k = tween(t, a, 0.5, "bounce");
      ctx.globalAlpha = tween(t, a, 0.16) * (1 - leave);
      ctx.save();
      ctx.translate(q.x, (1 - k) * size * 0.62);
      ctx.scale(mix(0.7, 1, k), mix(0.7, 1, k));
      ctx.font = font(size);
      ctx.lineWidth = size * 0.2;
      if (pass === "edge") ctx.strokeText(q.c, 0, 0);
      else ctx.fillText(q.c, 0, 0);
      ctx.restore();
    });
    for (const q of kana) {
      const a = from + q.first * step + 0.12;
      ctx.globalAlpha = tween(t, a, 0.3) * (1 - leave);
      const up = (1 - tween(t, a, 0.42, "bounce")) * size * 0.2;
      drawKana(ctx, q, size, -size * 0.95 + up, pass === "edge" ? edge : undefined);
    }
  }
  ctx.restore();
}

export type Pill = {
  from: number;
  to: number;
  size?: number;
  /** 地の 濃い 色（INK.coral・green・amber・teal・brown・navy） */
  color?: string;
  /** かたむき（度） */
  tilt?: number;
  align?: "left" | "center" | "right";
  /** 消えるのに かける 秒 */
  fade?: number;
};
/** 丸い 札（濃い 地に 白い 字・白い ふち）。はずんで 出る。x,y は 札の まん中（align の はし）。 */
export function pill(g: Tools, text: string, x: number, y: number, o: Pill) {
  const { from, to, size = 46, color = INK.teal, tilt = -3, align = "center", fade = 0.24 } = o;
  const { ctx, t } = g;
  const k = tween(t, from, 0.5, "bounce");
  const leave = tween(t, to - fade, fade, "in");
  if (k <= 0 || leave >= 1) return;
  const { glyphs, kana, width } = layout(ctx, text, size);
  const w = width + size * 1.5;
  const h = size * (kana.length ? 2.06 : 1.7);
  ctx.save();
  ctx.translate(x + (align === "left" ? w / 2 : align === "right" ? -w / 2 : 0), y);
  ctx.rotate(((tilt + (1 - spring(t, from, { hz: 2.1, damp: 0.42 })) * 9) * Math.PI) / 180);
  const s = mix(0.35, 1, k) * mix(1, 0.8, leave);
  ctx.scale(s, s);
  ctx.globalAlpha = tween(t, from, 0.12) * (1 - leave);
  const box = (grow: number, dy = 0) => {
    ctx.beginPath();
    ctx.roundRect(-w / 2 - grow, -h / 2 - grow + dy, w + grow * 2, h + grow * 2, h / 2 + grow);
    ctx.fill();
  };
  ctx.fillStyle = "rgba(84,66,130,0.2)";
  box(size * 0.13, size * 0.14);
  ctx.fillStyle = INK.white;
  box(size * 0.13);
  ctx.fillStyle = color;
  box(0);
  ctx.fillStyle = INK.white;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const base = size * (kana.length ? 0.62 : 0.36);
  ctx.font = font(size);
  for (const q of glyphs) ctx.fillText(q.c, q.x, base);
  for (const q of kana) drawKana(ctx, q, size, base - size * 0.95);
  ctx.restore();
}

export type Question = {
  alpha?: number;
  /** かたむき（度） */
  tilt?: number;
  /** 赤みと 青みの ずれ（px）。0 で なし */
  split?: number;
  color?: string;
  edge?: string;
};
/** 「？」1つ。x,y は まん中。 */
export function question(g: Tools, x: number, y: number, size: number, o: Question = {}) {
  const { alpha = 1, tilt = 0, split = 2.5, color = "#f6efe0", edge = "rgba(52,48,74,0.55)" } = o;
  if (alpha <= 0) return;
  const { ctx } = g;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.font = font(size);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  const put = (dx: number) => ctx.fillText("?", dx, size * 0.36);
  ctx.globalAlpha = clamp01(alpha);
  ctx.strokeStyle = edge;
  ctx.lineWidth = size * 0.12;
  ctx.strokeText("?", 0, size * 0.36);
  if (split) {
    ctx.globalAlpha = clamp01(alpha * 0.85);
    ctx.fillStyle = "#ff8a86";
    put(-split);
    ctx.fillStyle = "#7fc4ff";
    put(split);
  }
  ctx.globalAlpha = clamp01(alpha);
  ctx.fillStyle = color;
  put(0);
  ctx.restore();
}

/* ------------------------------------------------------------------ 丸い 絵の 札・丸い 矢印 */
/** 丸く 切った 絵（白い ふち）。はずんで 出る。path は public の 絵。 */
export function badge(
  g: Tools,
  path: string,
  x: number,
  y: number,
  r: number,
  o: { from: number; to: number; rim?: string; tilt?: number },
) {
  const { from, to, rim = INK.white, tilt = 0 } = o;
  const im = g.img(path);
  const k = appear(g.t, from, to, { enter: 0.5, ease: "bounce" });
  if (!im || k <= 0.01) return;
  const { ctx } = g;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(((tilt + (1 - spring(g.t, from, { hz: 2, damp: 0.42 })) * -10) * Math.PI) / 180);
  ctx.scale(k, k);
  const disc = (q: number, color: string, dy = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, dy, q, 0, TAU);
    ctx.fill();
  };
  disc(r * 1.1, "rgba(84,66,130,0.2)", r * 0.08);
  disc(r * 1.1, rim);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();
  const s = (2 * r) / Math.min(im.naturalWidth, im.naturalHeight);
  const [w, h] = [im.naturalWidth * s, im.naturalHeight * s];
  ctx.drawImage(im, -w / 2, -h / 2, w, h);
  ctx.restore();
}

export type LoopArrow = {
  from: number;
  /** 1周に かける 秒 */
  secs?: number;
  to: number;
  width?: number;
  ry?: number;
  /** はじめの 向き（度）と まわる 量 */
  startDeg?: number;
  turns?: number;
  /** 書くと、その 色の インクの 線（白い ふち）。無ければ 光の 線 */
  color?: string;
  seed?: string;
};
/** 手で 描いた ような 丸い 矢印（もう 1回）。 */
export function loopArrow(g: Tools, cx: number, cy: number, r: number, o: LoopArrow) {
  const { from, to, secs = 0.8, width = 14, ry = r, startDeg = -60, turns = 0.86, color } = o;
  const seed = o.seed ?? "loop";
  const head = tween(g.t, from, secs, "move");
  const leave = 1 - tween(g.t, to - 0.24, 0.24, "in");
  if (head <= 0 || leave <= 0) return;
  // 手描きの ゆれ: 円を ほんの 少し だ円に し、終わりを 外へ 開く
  const p = arc(cx, cy, r * 1.02, ry * 0.98, startDeg, turns);
  const at = p.at(head);
  const back = partOf(p, 0, Math.max(0.02, head));
  const d = back.dir(1) + (turns < 0 ? 0.12 : -0.12);
  // 線が 少し 伸びてから 先を 大きく する（先だけが 出ると「＞」に 見える）
  const size = width * 2.7 * EASE.out(clamp01((head - 0.12) / 0.2)) * leave;
  const tips = [0.62, -0.62].map((q) => ({
    x: at.x - Math.cos(d + q) * size,
    y: at.y - Math.sin(d + q) * size,
  }));
  if (!color) {
    lightLine(g, p, {
      head: (t) => tween(t, from, secs, "move"),
      trail: "keep",
      width,
      power: leave,
      seed,
    });
  }
  const strokes: [Ctx, number, string, number][] = color
    ? [
        [g.ctx, 1.75, INK.white, 1],
        [g.ctx, 1, color, 1],
      ]
    : [
        [g.light, 0.8, INK.core, 1],
        [g.glow, 2.1, INK.gold, 0.85],
      ];
  for (const [ctx, big, style, alpha] of strokes) {
    ctx.globalAlpha = alpha * leave;
    ctx.fillStyle = style;
    ctx.strokeStyle = style;
    const extra = width * (big - 1);
    if (color)
      ribbon(ctx, p, 0, head, (v) => {
        const hand = 0.78 + 0.3 * Math.sin(Math.PI * v) + 0.14 * noise(seed, v * 9);
        return width * hand * Math.min(1, v * 9 + 0.35) + extra;
      });
    ctx.lineWidth = width * (color ? 0.95 : big) + (color ? extra : 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(tips[0]!.x, tips[0]!.y);
    ctx.lineTo(at.x, at.y);
    ctx.lineTo(tips[1]!.x, tips[1]!.y);
    ctx.stroke();
  }
}

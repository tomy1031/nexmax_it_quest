import { appear, EASE, mix, onScreen, SOUND, spring, stagger, tween } from "@/app/movie/film-time";
import { crescent, glowDot, glowRing, lightLine, twinkle } from "@/app/movie/graphics/brushes";
import { curve3, seen, WORK, WORK_CAMERA } from "@/app/movie/graphics/part3-kit";
import { curve } from "@/app/movie/graphics/path";
import { INK, type Part, rng, WARM } from "@/app/movie/graphics/tools";

/** 53.5〜66.5秒: AI が プログラムを 作る → 人の 話を 聞く → いい アプリが できる。 */
type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const at = (t: number, p: [number, number, number]) => onScreen(WORK_CAMERA, t - WORK, p);

/* ---------------------------------------------- コードが 部品に なって 積み上がる */
const BAR = ["#ff8f7a", "#ffc45c", "#6cc59b", "#86a8f2"] as const;
const COLS = 3;
const BARS = Array.from({ length: 12 }, (_, i) => {
  const r = rng(`bar${i}`);
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  return {
    go: 54.28 + i * 0.06,
    // 画面の 中の コードの 行（film-shots.tsx の drawApp と 同じ 場所）
    from: [-0.86 + 0.24 * (i % 2), 2.55 - 1.6 * (0.11 + (i % 9) * 0.095), -1.98] as const,
    to: [1.86 + col * 0.56, 1.36 + row * 0.32, -1.5] as const,
    w: 0.42 + 0.1 * r(),
    lift: 0.5 + 0.18 * r(),
    color: BAR[(i * 2 + row) % BAR.length]!,
  };
});
/** 積んだ 部品が 画面へ もどる（アプリが 出る 直前）。 */
const BACK = 55.44;

function bar(ctx: Ctx, x: number, y: number, w: number, h: number, tilt: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const box = (g: number, dy: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(-w / 2 - g, -h / 2 - g + dy, w + g * 2, h + g * 2, h / 2 + g);
    ctx.fill();
  };
  box(h * 0.1, h * 0.16, "rgba(71,53,43,0.16)");
  box(h * 0.1, 0, INK.white);
  box(0, 0, color);
  ctx.fillStyle = "rgba(255,255,255,0.62)";
  ctx.beginPath();
  ctx.roundRect(-w / 2 + h * 0.36, -h * 0.13, (w - h * 0.72) * 0.62, h * 0.26, h * 0.13);
  ctx.fill();
  ctx.restore();
}
const code: Part = {
  from: 54.25,
  to: 55.85,
  draw(ctx, t) {
    BARS.forEach((b, i) => {
      if (t < b.go) return;
      const k = tween(t, b.go, 0.42, "move");
      const back = tween(t, BACK + stagger(BARS.length - 1 - i, BARS.length, 0.009), 0.2, "in");
      if (back >= 1) return;
      const lift = Math.sin(Math.PI * k) * b.lift;
      const p = [0, 1, 2].map((q) => mix(b.from[q]!, b.to[q]!, k)) as [number, number, number];
      p[1] += lift;
      const home = [mix(p[0], 0.2, back), mix(p[1], 1.75, back), mix(p[2], -2, back)] as const;
      const s = at(t, [...home]);
      // 着いた ときに 少し つぶれて もどる
      const land = 1 - spring(t, b.go + 0.39, { hz: 3, damp: 0.42 });
      const squash = t > b.go + 0.39 ? land * 0.3 : 0;
      const grow = mix(0.45, 1, tween(t, b.go, 0.4)) * (1 - 0.7 * back);
      const h = 0.235 * s.size * grow;
      const tilt = Math.sin(Math.PI * k) * -0.32;
      ctx.globalAlpha = tween(t, b.go, 0.08);
      bar(
        ctx,
        s.x,
        s.y + h * 0.5 * squash,
        b.w * s.size * grow * (1 + squash * 0.5),
        h * (1 - squash),
        tilt,
        b.color,
      );
    });
  },
};

/* ---------------------------------------------- お客さんの「？」から 2人へ */
const noticed = curve3([-1.6, 1.74, 0.3], [-0.9, 1.8, 0.4], [0.4, 1.74, 0.5], [1.4, 1.5, 0.5]);
const notice: Part = {
  from: 57.7,
  to: 59.2,
  draw(_, t, g) {
    const p = seen(WORK_CAMERA, t - WORK, noticed);
    lightLine(g, p, { head: (q) => tween(q, 57.72, 0.6, "move"), trail: 0.3, width: 10 });
    const end = p.at(1);
    twinkle(g, end.x, end.y, 46, 58.36, 0.7);
  },
};

/* ---------------------------------------------- 話を 聞く */
/** お客さんの 口から、2人の まん中の 前まで（顔の 高さを すすむ）。 */
const VOICE = curve3([-1.62, 0.86, 0.45], [-0.7, 1.0, 0.6], [0.3, 1.0, 0.6], [1.18, 0.92, 0.45]);
/** 声が 出る 秒。1つの まとまり（三日月 3つ）が とどいてから、次が 出る。とどくと、メモに しるしが 1つ ふえる。 */
const SAID = [60.74, 61.36, 61.98];
const FLY = 0.54;
const HEARD = SAID.map((s) => s + FLY + 0.18);
/** とどいた 光が 上がる 所: 女の子・男の子・2人の 間から 1回ずつ。 */
const FROM: [number, number, number][] = [
  [1.35, 1.24, 0.1],
  [2.05, 1.24, 0.1],
  [1.7, 1.2, 0.1],
];

const voice: Part = {
  from: 60.7,
  to: 63.1,
  draw(_, t, g) {
    const p = seen(WORK_CAMERA, t - WORK, VOICE);
    SAID.forEach((said, k) => {
      for (let i = 0; i < 3; i += 1) {
        const u = (t - said - i * 0.06) / FLY;
        if (u <= 0 || u >= 1) continue;
        // 47.5秒の「おねがいします！」と 同じ 三日月。進むほど 大きく、金色に なる
        const go = mix(u, EASE.move(u), 0.5);
        const { x, y } = p.at(go);
        const a = p.dir(go);
        const r = mix(40, 130, u);
        // ネクマックスの 顔と パソコンの 前では うすく
        const pass = 1 - 0.72 * Math.max(0, 1 - Math.abs(x - 800) / 190) ** 0.6;
        const power = Math.min(1, u * 6) * Math.min(1, (1 - u) * 5) * pass;
        crescent(g, x - Math.cos(a) * r, y - Math.sin(a) * r, r, {
          a,
          open: 0.72,
          width: mix(11, 16, u),
          power,
          gold: tween(u, 0.55, 0.4, "flat") * 0.7,
        });
      }
      // とどいた 光が、頭の 上の メモへ 上がる
      const from = at(t, FROM[k]!);
      const m = at(t, MEMO);
      const to = m.x + (k - 1) * 0.35 * m.size;
      const up = curve(
        [from.x, from.y],
        [mix(from.x, to, 0.35) - 14, mix(from.y, m.y, 0.6)],
        [to, m.y],
      );
      lightLine(g, up, {
        head: (q) => tween(q, said + FLY - 0.04, 0.24, "move"),
        trail: 0.12,
        width: 7,
        sparks: 0,
        seed: `up${k}`,
      });
    });
  },
};

/** メモの 絵のしるし。大きさ 1 が 半径。 */
const MARKS: ((ctx: Ctx) => void)[] = [
  // 写真（できあがる アプリの 絵と 同じ カレー）
  (ctx) => {
    const box = (r: number, c: string) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(-r * 1.08, -r * 0.92, r * 2.16, r * 1.84, 0.26);
      ctx.fill();
    };
    box(0.98, INK.white);
    box(0.84, "#ff9d6b");
    const dish = (x: number, y: number, rx: number, ry: number, c: string) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
      ctx.fill();
    };
    dish(0, 0.04, 0.66, 0.5, INK.white);
    dish(0.16, 0.08, 0.4, 0.33, "#a8622a");
    dish(-0.26, 0, 0.22, 0.28, "#fff6e0");
  },
  // ハート
  (ctx) => heart(ctx, 0, 0, 0.92, "#ff6b81"),
  // にこにこ顔（よろこんで もらえた）
  (ctx) => {
    ctx.fillStyle = "#ffcb52";
    ctx.beginPath();
    ctx.arc(0, 0, 0.94, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = INK.ink;
    ctx.lineWidth = 0.15;
    ctx.lineCap = "round";
    for (const [x, y, r, from, to] of [
      [-0.34, -0.12, 0.17, Math.PI, TAU],
      [0.34, -0.12, 0.17, Math.PI, TAU],
      [0, 0.08, 0.46, 0.25, Math.PI - 0.25],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r, from, to);
      ctx.stroke();
    }
  },
];
function heart(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.92);
  ctx.bezierCurveTo(x - r * 1.75, y - r * 0.2, x - r * 0.75, y - r * 1.4, x, y - r * 0.42);
  ctx.bezierCurveTo(x + r * 0.75, y - r * 1.4, x + r * 1.75, y - r * 0.2, x, y + r * 0.92);
  ctx.fill();
}
/** メモの 紙の 場所（2人の 頭の 上）と、しるしが 飛びこむ パソコン。 */
const MEMO: [number, number, number] = [1.7, 1.86, 0];
const LAPTOP: [number, number, number] = [0.02, 0.7, 0.05];
const LEAVE = 63.0;
const memo: Part = {
  from: 61.1,
  to: 63.75,
  draw(ctx, t, g) {
    const s = at(t, MEMO);
    const k = appear(t, 61.15, 63.55, { enter: 0.5, ease: "bounce" });
    const sway = (1 - spring(t, 61.15, { hz: 1.9, damp: 0.38 })) * -14 + 3;
    const u = s.size / 100;
    const [w, h] = [116 * u, 50 * u];
    const slot = (i: number) => ({ x: (i - 1) * 35 * u, y: 3 * u });
    const place = (body: () => void) => {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate((sway * Math.PI) / 180);
      ctx.scale(k, k);
      body();
      ctx.restore();
    };
    if (k > 0.01)
      place(() => {
        const sheet = (dx: number, dy: number, c: string) => {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.roundRect(-w / 2 + dx, -h / 2 + dy, w, h, 6 * u);
          ctx.fill();
        };
        sheet(0, 2.6 * u, "rgba(71,53,43,0.18)");
        sheet(0, 0, "#fffaf0");
        // メモの とじ穴
        ctx.fillStyle = "#e9a08f";
        for (let i = 0; i < 9; i += 1) {
          ctx.beginPath();
          ctx.roundRect((-44 + i * 11 - 1.4) * u, -h / 2 - 2.6 * u, 2.8 * u, 8 * u, 1.4 * u);
          ctx.fill();
        }
        ctx.strokeStyle = "#dccbb0";
        ctx.lineWidth = 1.1 * u;
        ctx.setLineDash([3.4 * u, 3 * u]);
        for (let i = 0; i < 3; i += 1) {
          const q = slot(i);
          ctx.beginPath();
          ctx.arc(q.x, q.y, 13.5 * u, 0, TAU);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      });
    MARKS.forEach((mark, i) => {
      const pop = tween(t, HEARD[i]!, 0.45, "bounce");
      if (pop <= 0) return;
      const q = slot(i);
      const a = (sway * Math.PI) / 180;
      const x0 = s.x + (Math.cos(a) * q.x - Math.sin(a) * q.y) * k;
      const y0 = s.y + (Math.sin(a) * q.x + Math.cos(a) * q.y) * k;
      // 写真と ハートは、AI の パソコンへ とどく。にこにこ顔は メモに 残る
      const go = i < 2 ? tween(t, LEAVE + i * 0.14, 0.62, "move") : 0;
      const pc = at(t, LAPTOP);
      // 先に 下へ おりてから 左へ（ネクマックスの 顔の 前を 通らない）
      const x = mix(x0, pc.x, go ** 2.2);
      const y = mix(y0, pc.y, 1 - (1 - go) ** 1.7);
      const size = 14.5 * u * pop * (i < 2 ? 1 : k) * mix(1, 0.24, EASE.in(go));
      if (go < 1 && size > 0.3) {
        ctx.save();
        ctx.globalAlpha = 1 - tween(t, LEAVE + i * 0.14 + 0.54, 0.08, "flat");
        ctx.translate(x, y);
        ctx.rotate(a + go * -0.5);
        ctx.scale(size, size);
        mark(ctx);
        ctx.restore();
      }
      const ring = (t - HEARD[i]!) / 0.45;
      if (ring > 0 && ring < 1)
        glowRing(g, x0, y0, mix(12, 24, EASE.out(ring)) * u, { width: 7 * (1 - ring), power: 1 });
      if (go > 0.02 && go < 0.98) glowDot(g, x, y, 10 * u, 0.32);
    });
  },
};

/* ---------------------------------------------- できた アプリの ハートが はじける */
/** 紙ふぶきが おちる 所（x）。 */
const FALL = [1290, 640, 1120, 70, 930, 1400, 700, 1200, 130, 1030, 860, 1340];
const HEART: [number, number, number] = [0.756, 1.974, -2.03];
const love: Part = {
  from: SOUND.app,
  to: 66.5,
  draw(ctx, t, g) {
    const start = SOUND.app + 0.08;
    const h = at(t, HEART);
    // 丸い 紙ふぶき 12こ。画面から 上へ とんで、ひらひら おちる（ふきだしと 顔の 所には おちない）
    const age = t - start;
    if (age > 0)
      FALL.forEach((x1, i) => {
        const r = rng(`paper${i}`);
        const out = 1 - Math.exp(-age * 4.2);
        const x = mix(800 + (x1 - 800) * 0.25, x1, out) + Math.sin(age * 4 + i * 2) * 16 * out;
        const y =
          300 - (190 + 90 * r()) * (1 - Math.exp(-age * 6)) + (120 + 50 * r()) * age ** 1.35;
        const spin = r() * TAU + age * (2.5 + 2.5 * r());
        const size = 14 + 6 * r();
        ctx.globalAlpha = Math.min(1, age * 12);
        ctx.fillStyle = WARM[i % 4]!;
        ctx.beginPath();
        const s = size * (1 - tween(age, 1.4 + 0.25 * r(), 0.3, "in"));
        ctx.ellipse(x, y, s, s * (0.3 + 0.7 * Math.abs(Math.cos(spin * 1.4))), spin, 0, TAU);
        ctx.fill();
      });
    // ハートから 小さい ハートが 5つ
    const k = (t - start) / 0.95;
    if (k > 0 && k < 1) {
      ctx.globalAlpha = 1 - EASE.in(k);
      for (let i = 0; i < 5; i += 1) {
        const a = -Math.PI / 2 + (i - 2) * 0.62;
        const far = (70 + (i % 2) * 34) * EASE.out(k);
        const size = (15 - (i % 2) * 4) * Math.min(1, k * 8);
        heart(ctx, h.x + Math.cos(a) * far, h.y + Math.sin(a) * far - 26 * k, size, "#ff6b81");
      }
      glowRing(g, h.x, h.y, mix(20, 104, EASE.out(k)), { width: 9 * (1 - k), power: 1 - k });
    }
  },
};

export const work: Part[] = [code, notice, voice, memo, love];

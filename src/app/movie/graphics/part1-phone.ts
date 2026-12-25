import { clamp01, EASE, mix, ramp, SOUND, tween } from "@/app/movie/film-time";
import { glowDot, lightLine, twinkle } from "@/app/movie/graphics/brushes";
import { arc, curve, frame, type Path, svg, track } from "@/app/movie/graphics/path";
import {
  cast,
  inHalf,
  onDesk,
  onHeldPhone,
  onPhone,
  type Side,
  SIDES,
  zoomBox,
} from "@/app/movie/graphics/part1-tools";
import { INK, type Part, type Tools } from "@/app/movie/graphics/tools";
import { FONT_FAMILY } from "@/factory/text-canvas";

/* ------------------------------------------------------------------ 電話が 鳴る（2.2〜4.4） */
/** スマホの 場所（つくえの 上の x・z）。 */
const CALL = [0.38, 0.55] as const;
/** スマホから 出て、2人の 前を 通って、2回目の ベルで スマホへ もどる 道。 */
const orbit = curve(
  [0.38, 0.55],
  [0.24, 0.66],
  [-0.12, 0.69],
  [-0.56, 0.6],
  [-0.66, 0.34],
  [-0.4, 0.1],
  [0.02, 0.06],
  [0.36, 0.16],
  [0.47, 0.4],
  [0.38, 0.55],
);
/** つくえの 面に ひろがる 輪。つくえの 外へは 出ない。 */
function deskRings(g: Tools, side: Side, start: number, count: number, power: number) {
  const to = onDesk(g.t, side);
  const clip = [
    [-0.85, -0.02],
    [0.85, -0.02],
    [0.85, 0.725],
    [-0.85, 0.725],
  ].map(([x, z]) => to(x!, z!));
  for (const c of [g.light, g.glow]) {
    c.save();
    c.beginPath();
    for (const q of clip) c.lineTo(q.x, q.y);
    c.clip();
  }
  for (let i = 0; i < count; i += 1) {
    const k = (g.t - start - i * 0.17) / 0.95;
    if (k <= 0 || k >= 1) continue;
    const ring = cast(arc(CALL[0], CALL[1], mix(0.1, 0.62, EASE.out(k * 0.7) / EASE.out(0.7))), to);
    const fade = power * Math.min(1, k * 9) * (1 - k) ** 0.9;
    for (const [c, w, a, color] of [
      [g.light, 9 * (1 - 0.5 * k), fade, INK.core],
      [g.glow, 24 * (1 - 0.4 * k), fade * 0.8, INK.gold],
    ] as const) {
      c.globalAlpha = clamp01(a);
      c.strokeStyle = color;
      c.lineWidth = w;
      c.beginPath();
      for (let j = 0; j <= 72; j += 1) {
        const q = ring.at(j / 72);
        c.lineTo(q.x, q.y);
      }
      c.stroke();
    }
  }
  for (const c of [g.light, g.glow]) c.restore();
}
const call: Part = {
  from: 2.2,
  to: 4.6,
  draw(_, t, g) {
    for (const side of SIDES)
      inHalf(g, side, () => {
        deskRings(g, side, SOUND.ring[0]!, 2, 0.8);
        deskRings(g, side, SOUND.ring[1]!, 3, 0.95);
        lightLine(g, cast(orbit, onDesk(t, side)), {
          head: (q) => tween(q, 2.3, 0.95, "move"),
          trail: 0.3,
          width: 11,
          sparks: 8,
          seed: "orbit",
        });
      });
  },
};

/* ------------------------------------------------------------------ 光が スマホへ 入る（5.1〜6.25） */
const ENTER = 5.95;
const enter: Part = {
  from: 5.05,
  to: 6.4,
  draw(ctx, t, g) {
    for (const side of SIDES)
      inHalf(g, side, () => {
        const to = onHeldPhone(t, side);
        const c = to(0, -0.01);
        const left = side === "left" ? 0 : 800;
        // 手前を 通り、スマホの 右を まわって、画面の まん中へ
        const edge = to(0.105, -0.02);
        const top = to(0.05, 0.15);
        const road = curve(
          [left - 60, 700],
          [left + 170, 815],
          [mix(left + 170, edge.x, 0.7), Math.min(850, to(0, -0.17).y)],
          [edge.x, edge.y],
          [top.x, top.y],
          [to(-0.03, 0.09).x, to(-0.03, 0.09).y],
          [c.x, c.y],
        );
        lightLine(g, road, {
          head: (q) => tween(q, 5.15, ENTER - 5.15, "move"),
          trail: 0.26,
          width: 11,
          power: 1 - ramp(t, 5.88, 5.97),
          sparks: 8,
          seed: "enter",
        });
        // 画面が 光に なり、その 光が ひろがって 次の 場面が 見えて くる
        const lit = tween(t, ENTER - 0.12, 0.16, "flat") * (1 - ramp(t, 6.1, 6.34));
        if (lit <= 0) return;
        const box = zoomBox(t, side);
        ctx.globalAlpha = lit;
        ctx.fillStyle = "#fff1cc";
        ctx.beginPath();
        if (box) ctx.roundRect(box.x, box.y, box.w, box.h, box.r);
        else {
          const screen = cast(frame(-59, -122, 118, 244, 13), (x, y) => to(x / 1000, y / 1000));
          for (let i = 0; i <= 72; i += 1) {
            const p = screen.at(i / 72);
            ctx.lineTo(p.x, p.y);
          }
        }
        ctx.fill();
      });
  },
};

/* ------------------------------------------------------------------ 2027 → 2032（6.05〜8.2） */
/** 数字が 1つ 上がりきる 秒。だんだん 速く なり、7.75 の ベルで 止まる。 */
const TICKS = [6.82, 7.06, 7.26, 7.43, SOUND.year];
const ROLL = [0.2, 0.18, 0.15, 0.13, 0.26];
/** 今の 年からの 数（2027 が 0。とちゅうは 小数）。 */
const years = (t: number) =>
  TICKS.reduce(
    (sum, at, i) => sum + tween(t, at - ROLL[i]!, ROLL[i]!, i === 4 ? "bounce" : "move"),
    0,
  );
/** 電話の 板の 大きさ（film-shots.tsx の Phone の 字と 同じ 式）。 */
const PANEL = { w: 1.1, h: 2.18 };
function yearText(t: number) {
  const big = 1 - ramp(t, SOUND.year, SOUND.year + 0.4);
  return {
    size: PANEL.w * mix(0.17, 0.33, big),
    y: PANEL.h * (0.5 - mix(0.115, 0.27, big)),
  };
}
const year: Part = {
  from: 6.04,
  to: 8.25,
  draw(ctx, t, g) {
    const up = years(t);
    const plate = 1 - tween(t, SOUND.year - 0.02, 0.26, "out");
    for (const side of SIDES)
      inHalf(g, side, () => {
        const to = onPhone(t, side);
        const at = yearText(t);
        const o = to(0, at.y);
        const px = to(0.5, at.y).x - to(-0.5, at.y).x;
        if (plate > 0.01) {
          ctx.save();
          ctx.translate(o.x, o.y);
          const size = at.size * px;
          const h = size * 1.24;
          const mid = -size * 0.36;
          ctx.font = `800 ${size}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "alphabetic";
          const widths = [..."2032"].map((c) => ctx.measureText(c).width);
          const all = widths.reduce((a, b) => a + b, 0);
          const pad = size * 0.09;
          // 下の「2032」を かくす 板
          ctx.globalAlpha = plate;
          ctx.fillStyle = "#1c2154";
          ctx.beginPath();
          ctx.roundRect(-all / 2 - pad, mid - h / 2 - pad, all + pad * 2, h + pad * 2, size * 0.24);
          ctx.fill();
          let x = -all / 2;
          widths.forEach((w, i) => {
            const digit = i === 0 ? 2 : i === 1 ? 0 : i === 2 ? 2 : 7;
            const roll = i === 3 ? up : i === 2 ? clamp01(up - 2) : 0;
            const step = Math.floor(roll + 1e-6);
            const part = roll - step;
            ctx.save();
            ctx.globalAlpha = plate;
            const face = ctx.createLinearGradient(0, mid - h / 2, 0, mid + h / 2);
            face.addColorStop(0, "#232a66");
            face.addColorStop(0.5, "#38418c");
            face.addColorStop(1, "#232a66");
            ctx.fillStyle = face;
            ctx.beginPath();
            ctx.roundRect(x + size * 0.018, mid - h / 2, w - size * 0.036, h, size * 0.13);
            ctx.fill();
            ctx.clip();
            for (const j of [-1, 0, 1, 2]) {
              const n = (digit + step + j + 10) % 10;
              // 上がる: 今の 数は 上へ ぬけ、次の 数が 下から 来る
              const y = (j - part) * h;
              if (Math.abs(y) > h) continue;
              // 止まった 後は、下の 3Dの 字と 同じ 所に 白い まま 残す（板だけが 消える）
              ctx.globalAlpha =
                (t >= SOUND.year ? 1 : plate) * (1 - 0.75 * Math.min(1, Math.abs(y) / h));
              ctx.fillStyle = "#ffffff";
              ctx.fillText(String(n), x + w / 2, y);
            }
            ctx.restore();
            x += w;
          });
          ctx.restore();
        }
        // 数字の 下を 引く 光の 線
        const low = at.y - at.size * 0.3;
        const line = cast(
          curve([-0.52, 0.0], [-0.1, -0.014], [0.3, 0.004], [0.52, -0.006]),
          (x, y) => to((x * at.size) / 0.363, low + y),
        );
        lightLine(g, line, {
          head: (q) => tween(q, 7.38, 0.42, "move"),
          trail: 0.34,
          width: 9,
          sparks: 8,
          seed: "year",
        });
        const end = to(0.5, 0.63);
        twinkle(g, end.x, end.y, 24, SOUND.year + 0.08, 0.6);
      });
  },
};

/* ------------------------------------------------------------------ 話す 人の スマホの ふち（8.2・11.0） */
/** 左上 → 下 → 右上（右上の すみは「とばす」の 場所なので、手前で 止まる）。 */
const rim = svg("M-600 -900V960A190 190 0 0 0 -410 1150H410A190 190 0 0 0 600 960V-860");
const speak: Part = {
  from: 8.15,
  to: 13.4,
  draw(ctx, t, g) {
    for (const [side, start, end] of [
      ["left", 8.2, 11.0],
      ["right", 11.0, 13.35],
    ] as const)
      inHalf(g, side, () => {
        const to = onPhone(t, side);
        // 話して いる 間、その 人の スマホの まわりを うすく 光らせて おく（だれの 番か 分かる）。
        // どちらの 地の 色でも 同じに 見える ように、光を 足さずに クリームを ぬる
        const on = tween(t, start + 0.15, 0.7) * (1 - tween(t, end - 0.2, 0.3, "move"));
        if (on > 0) {
          const breathe = 0.86 + 0.14 * Math.sin((t - start) * 2.6);
          const edge = cast(rim, (x, y) => to((x * 1.022) / 1000, (-y * 1.012) / 1000), 160);
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          for (const [w, alpha, color] of [
            [58, 0.16, "#fff3cd"],
            [38, 0.24, "#fff3cd"],
            [20, 0.5, "#fff6dd"],
            [8, 1, "#ffcf6e"],
          ] as const) {
            ctx.globalAlpha = on * alpha * breathe;
            ctx.strokeStyle = color;
            ctx.lineWidth = w;
            ctx.beginPath();
            for (let i = 0; i <= 160; i += 1) {
              const q = edge.at(i / 160);
              ctx.lineTo(q.x, q.y);
            }
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        lightLine(
          g,
          cast(rim, (x, y) => to(x / 1000, -y / 1000), 160),
          {
            head: (q) => tween(q, start, 1.2, "move"),
            trail: 0.28,
            width: 8,
            power: 0.9,
            sparks: 6,
            seed: "rim",
          },
        );
      });
  },
};

/* ------------------------------------------------------------------ 仕切りの 光（13.1〜13.7）。開くのは 切りかえの「open」 */
const upward: Path = track([
  { x: 800, y: 450 },
  { x: 800, y: -20 },
]);
const downward: Path = track([
  { x: 800, y: 450 },
  { x: 800, y: 920 },
]);
const divide: Part = {
  from: 13.0,
  to: 13.5,
  draw(_, t, g) {
    const leave = 1 - ramp(t, 13.4, 13.47);
    glowDot(g, 800, 450, 22 * tween(t, 13.0, 0.16) * (1 - ramp(t, 13.16, 13.38)), leave);
    for (const p of [upward, downward])
      lightLine(g, p, {
        head: (q) => tween(q, SOUND.open - 0.05, 0.34, "move"),
        trail: "keep",
        width: 11,
        power: leave,
        sparks: 6,
        seed: p === upward ? "up" : "down",
      });
  },
};

// enter の 光の 板は、出て くる 数字の 上に 重ねる
export const phoneParts: Part[] = [call, year, enter, speak, divide];

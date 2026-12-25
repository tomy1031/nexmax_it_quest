import { clamp01, EASE, mix, tween } from "@/app/movie/film-time";
import { burst, glowDot } from "@/app/movie/graphics/brushes";
import { curve } from "@/app/movie/graphics/path";
import { BOOK, layOnPage, leafShape, onPage, TURN, TURNS } from "@/app/movie/graphics/part2-places";
import { comet } from "@/app/movie/graphics/part2-tools";
import { onStreet, STREET, STREET_END } from "@/app/movie/graphics/part2-town";
import type { Part, Tools } from "@/app/movie/graphics/tools";
import { FONT_FAMILY } from "@/factory/text-canvas";

/**
 * ノート（23.5〜27.1秒）。ひとすじの 光が 左から 右へ 走って「？」を 消し、紙の かどを つかんで めくる。
 * 出て きた 言葉の 写真が 順に はねる。光は 写真の 上を 通らず、紙の ふちを 走って 次の かどへ 行く。
 * 2回目に めくった 後（設計・会議）は、言葉を 読む 時間。光は 休み、27秒に 地図の 道から また 走る。
 */
/** 紙の 色。CGの 色の 調子を 変えたら、24.2秒の 紙の 色に 合わせる。 */
const PAPER = "#fbf3dc";
/** 紙の けい線の 色（同じ コマの けい線に 合わせる）。 */
const RULE = "#dcdad5";
const PEN = ["#4a4f66", "#6a7090", "#8a5a5a"] as const;
const [FLIP1, FLIP2] = [TURNS[0].at, TURNS[1].at];

/* 光が 通る 道（紙の 上の px。x は 見開きで 0〜1840） */
const wave = curve(
  [-160, 420],
  [122, 180],
  [420, 610],
  [700, 250],
  [1010, 600],
  [1290, 420],
  [1560, 230],
  [1838, 300],
);
const photos = [
  { img: "densha", x: 250, y: 290, tilt: -0.05 },
  { img: "chumon", x: 670, y: 380, tilt: 0.05 },
  { img: "code", x: 1170, y: 290, tilt: -0.05 },
  { img: "bug", x: 1590, y: 380, tilt: 0.05 },
  { img: "sekkei", x: 250, y: 290, tilt: -0.05 },
  { img: "kaigi", x: 670, y: 380, tilt: 0.05 },
] as const;
/** 1回目に めくった 後: 左の はし → 紙の 上の ふち → 右の かど。 */
const top = curve(
  [2, 300],
  [4, 120],
  [40, 16],
  [260, 8],
  [920, 8],
  [1580, 8],
  [1800, 16],
  [1836, 120],
  [1838, 300],
);
/** めくり終わる 秒。光は、2回目の 後は WAKE まで 休む。 */
const [GO1, GO2] = [FLIP1 + TURN, FLIP2 + TURN];
const WAKE = STREET - 0.12;

/** はじめの 波を 走る 進み（0〜1）。まん中で 速く なりすぎない ように、一定の 速さと まぜる。 */
const START = 23.6;
const run = (t: number) =>
  mix(tween(t, START, FLIP1 - START, "move"), clamp01((t - START) / (FLIP1 - START)), 0.6);
/** 光の 頭が t 秒に どこか。 */
function head(t: number) {
  if (t < FLIP1) {
    const p = wave.at(run(t));
    return onPage(t, p.x, p.y);
  }
  if (t < GO1) return onPage(t, 1838, 300, TURNS[0]);
  if (t < FLIP2) {
    const p = top.at(tween(t, GO1, FLIP2 - GO1, "move"));
    return onPage(t, p.x, p.y);
  }
  if (t < GO2) return onPage(t, 1838, 300, TURNS[1]);
  if (t >= STREET) return onStreet(t);
  const from = onPage(t, 2, 300);
  const to = onStreet(STREET);
  const k = clamp01((t - WAKE) / (STREET - WAKE));
  return { x: mix(from.x, to.x, k), y: mix(from.y, to.y, k) };
}

/** 紙に 書いて ある「？」（film-shots.tsx の usePageArt と 同じ 式）と、光が さわる 秒。 */
const marks = [0, 1].flatMap((page) =>
  Array.from({ length: 26 }, (_, k) => {
    const r = (n: number) => {
      const v = Math.sin(k * 12.9898 + n * 78.233 + page * 39.4) * 43758.5453;
      return v - Math.floor(v);
    };
    const x = 90 + r(1) * 740 + page * 920;
    const y = 130 + r(2) * 650;
    let hit = START;
    while (hit < FLIP1 - 0.06) {
      const p = wave.at(run(hit));
      if (p.x > x + Math.abs(p.y - y) * 0.12) break;
      hit += 0.005;
    }
    // 大きい 字の いくつかだけ、はじける
    const big = page ? [2, 8, 10, 6].includes(k) : [22, 6, 1, 11].includes(k);
    return { k, page, x, y, hit, big, turn: (r(3) - 0.5) * 0.9, size: 50 + r(4) * 120 };
  }),
);
type Mark = (typeof marks)[number];
/** 「？」の 字。grow で 大きさ、lift で 紙から うく 高さ（px）。 */
function glyph(ctx: CanvasRenderingContext2D, t: number, q: Mark, paint: () => void) {
  layOnPage(
    ctx,
    t,
    [q.x, q.y],
    () => {
      ctx.rotate(q.turn);
      ctx.font = `800 ${q.size}px ${FONT_FAMILY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.lineJoin = "round";
      paint();
    },
    q.page ? TURNS[0] : undefined,
  );
}
/** 紙の けい線を x0〜x1 だけ 引き直す（消した 所に 線が のこって いる ように）。 */
function rules(ctx: CanvasRenderingContext2D, t: number, box: number[], leaf = false) {
  const [x0, x1, y0, y1] = box as [number, number, number, number];
  ctx.strokeStyle = RULE;
  for (let y = 90; y < 850; y += 54) {
    if (y < y0 || y > y1) continue;
    const at = (x: number) => onPage(t, x, y, leaf ? TURNS[0] : undefined);
    ctx.lineWidth = onPage(t, 460, y + 1).y - onPage(t, 460, y - 1).y;
    ctx.beginPath();
    for (let i = 0; i <= 12; i += 1) {
      const p = at(mix(x0, x1, i / 12));
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    }
    ctx.stroke();
  }
}
const erase: Part = {
  from: START,
  to: GO1 + 0.1,
  draw(ctx, t, g) {
    const flat = t < FLIP1;
    ctx.save();
    if (!flat) {
      // たおれて きた 紙の 上には ぬらない
      ctx.beginPath();
      ctx.rect(0, 0, 1600, 900);
      leafShape(ctx, t, TURNS[0]);
      ctx.clip("evenodd");
    }
    for (const q of marks) {
      if (t < q.hit || (q.page && !flat) || t > GO1) continue;
      glyph(ctx, t, q, () => {
        ctx.fillStyle = PAPER;
        ctx.strokeStyle = PAPER;
        ctx.lineWidth = 15;
        ctx.strokeText("？", 0, 0);
        ctx.fillText("？", 0, 0);
      });
      const left = q.page * 920;
      const half = q.size * 0.62;
      rules(ctx, t, [
        Math.max(left + 40, q.x - half),
        Math.min(left + 880, q.x + half),
        q.y - q.size,
        q.y + q.size * 0.3,
      ]);
    }
    ctx.restore();
    // めくれる 紙は 白く する（もう「？」は 無い）
    if (!flat && t < FLIP1 + TURN * 0.56) {
      ctx.beginPath();
      leafShape(ctx, t, TURNS[0]);
      ctx.fillStyle = PAPER;
      ctx.fill();
      // 紙が 立つ 前まで（立つと、線が 紙の 外へ 出て 見える）
      if (t < FLIP1 + TURN * 0.43) rules(ctx, t, [960, 1800, 0, 864], true);
    }
    // 消した 所に 重なって いた、まだの「？」を 描き直す
    for (const q of marks)
      if (t < q.hit)
        glyph(ctx, t, q, () => {
          ctx.fillStyle = PEN[q.k % 3]!;
          ctx.fillText("？", 0, 0);
        });
    for (const q of marks) {
      const age = t - q.hit;
      const life = q.big ? 0.3 : 0.2;
      if (age >= 0 && age < life) {
        const up = tween(t, q.hit, 0.14, "out");
        const gone = tween(t, q.hit + life * 0.4, life * 0.6, "in");
        glyph(ctx, t, q, () => {
          ctx.translate(0, -q.size * (0.36 + (q.big ? 0.32 : 0.16) * up));
          const s = mix(1, q.big ? 1.4 : 1.1, up) * (1 - gone);
          ctx.scale(s, s);
          if (q.big) {
            ctx.strokeStyle = "#fffdf4";
            ctx.lineWidth = q.size * 0.18;
            ctx.strokeText("？", 0, q.size * 0.36);
          }
          ctx.fillStyle = up > 0.25 ? "#f0a02c" : PEN[q.k % 3]!;
          ctx.fillText("？", 0, q.size * 0.36);
        });
      }
      if (q.big) {
        const p = onPage(q.hit, q.x, q.y - q.size * 0.6);
        burst(g, p.x, p.y, {
          start: q.hit + 0.2,
          r: 78,
          size: 14,
          count: 7,
          life: 0.46,
          seed: `m${q.page}${q.k}`,
        });
      }
    }
  },
};

/** 光が 上の ふちを 通った 時に、写真が はねる。設計・会議は、めくれて すぐ 順に はねる。 */
const cards = photos.map((q, i) => {
  const late = i > 3;
  let hit = late ? GO2 + 0.04 + (i - 4) * 0.12 : GO1;
  while (!late && top.at(tween(hit, GO1, FLIP2 - GO1, "move")).x < q.x - 60) hit += 0.005;
  return { ...q, hit, end: late ? BOOK + 3.6 : FLIP2 - 0.02 };
});
function hop(g: Tools, q: (typeof cards)[number]) {
  const { ctx, t } = g;
  const im = g.img(`img/words/${q.img}.webp`);
  const k = clamp01((t - q.hit) / 0.42);
  if (k > 0 && k < 1 && im) {
    const s = 1 + 0.13 * Math.sin(Math.PI * EASE.out(k) ** 1.4);
    layOnPage(ctx, t, [q.x, q.y], () => {
      ctx.rotate(q.tilt + 0.04 * Math.sin(Math.PI * k) * (q.tilt > 0 ? 1 : -1));
      ctx.scale(s, s);
      ctx.fillStyle = "rgba(120,86,50,0.22)";
      ctx.fillRect(-189, -183, 390, 390);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-195, -195, 390, 390);
      ctx.drawImage(im, -180, -180, 360, 360);
    });
  }
  const p = onPage(t, q.x + 175, q.y - 190);
  burst(g, p.x, p.y, { start: q.hit + 0.08, r: 84, size: 14, count: 8, seed: q.img });
}
const words: Part = {
  from: GO1,
  to: 27.6,
  draw(_, t, g) {
    for (const q of cards) if (t >= q.hit && t < q.end) hop(g, q);
  },
};

const line: Part = {
  from: START,
  to: STREET_END + 0.5,
  draw(_, t, g) {
    comet(g, head, {
      from: START,
      to: STREET_END,
      trail: 0.4,
      width: 12,
      sparks: 10,
      seed: "book",
    });
    // 紙の かどを つかんで いる 間は、丸い 光が 残る
    for (const a of [FLIP1, FLIP2]) {
      const k = clamp01((t - a + 0.12) / 0.2) * clamp01((a + 0.5 - t) / 0.2);
      const p = head(t);
      glowDot(g, p.x, p.y, 13 * k, k);
    }
  },
};

export const book = [erase, words, line];

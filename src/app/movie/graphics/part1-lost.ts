import { clamp01, EASE, mix, onScreen, ramp, tween } from "@/app/movie/film-time";
import { lightLine } from "@/app/movie/graphics/brushes";
import { curve } from "@/app/movie/graphics/path";
import type { Keys } from "@/app/movie/graphics/part1-tools";
import { INK, noise, type Part, type Tools } from "@/app/movie/graphics/tools";
import { FONT_FAMILY } from "@/factory/text-canvas";

/**
 * 分からなかった ころ（18.25〜23.5）。「？」が 人の 頭の 近くに ふえて いき（5 → 8 → 12こ）、
 * 最後に、次の ノートの ページに 書いて ある「？」の 場所へ 飛んで、その 字に なる。
 */
/** 電車・店・会議の 場面の はじまりと、ノートの はじまり。 */
const CUT = [18.25, 20, 21.75, 23.5] as const;
/** ノートの 紙と 字（film-shots.tsx の Book・usePageArt と 同じ 式）。 */
const BOOK: Keys = [
  { t: 0, pos: [0, 7.6, 5.0], look: [0, 0, 0.35], fov: 42 },
  { t: 3.4, pos: [0, 7.0, 5.4], look: [0, 0, 0.3], fov: 42 },
];
const PAGE = { w: 5.75, h: 5.4, px: 920, py: 864 };
const PEN = ["#4a4f66", "#6a7090", "#8a5a5a"] as const;

/** 絵の 置き方（ctx.transform の 6つの 数）。「？」は 大きさ 100 で 描く。 */
type Pose = [number, number, number, number, number, number];
type Goal = { size: number; color: string; pose: (t: number) => Pose };
const goals: Goal[] = [0, 1].flatMap((page) =>
  Array.from({ length: 26 }, (_, k) => {
    const r = (n: number) => {
      const v = Math.sin(k * 12.9898 + n * 78.233 + page * 39.4) * 43758.5453;
      return v - Math.floor(v);
    };
    const [x, y, turn] = [90 + r(1) * 740, 130 + r(2) * 650, (r(3) - 0.5) * 0.9];
    const size = 50 + r(4) * 120;
    /** 紙の 上の 点が 画面の どこか（右の 紙は 少し 高い） */
    const put = (t: number, px: number, py: number) =>
      onScreen(BOOK, Math.max(0, t - CUT[3]), [
        ((page ? 0 : -1) + px / PAGE.px) * PAGE.w,
        page * 0.09,
        (py / PAGE.py - 0.5) * PAGE.h,
      ]);
    const [c, n] = [(Math.cos(turn) * size) / 100, (Math.sin(turn) * size) / 100];
    return {
      size,
      color: PEN[k % 3]!,
      pose: (t: number): Pose => {
        // 字の まん中（線の 36% 上）を 0,0 に する
        const [ox, oy] = [x + n * 36, y - c * 36];
        const o = put(t, ox, oy);
        const a = put(t, ox + c * 50, oy + n * 50);
        const b = put(t, ox - n * 50, oy + c * 50);
        return [(a.x - o.x) / 50, (a.y - o.y) / 50, (b.x - o.x) / 50, (b.y - o.y) / 50, o.x, o.y];
      },
    };
  }),
);

/** 1つの「？」の 場所 [x, y, 大きさ]。電車・店・会議の 順。null は まだ 無い。 */
type Spot = [number, number, number];
const MARKS: (Spot | null)[][] = [
  [
    [505, 462, 176],
    [800, 332, 150],
    [1030, 484, 164],
  ],
  [
    [735, 378, 78],
    [668, 372, 74],
    [885, 396, 104],
  ],
  [
    [930, 388, 130],
    [1078, 432, 122],
    [1172, 556, 88],
  ],
  [
    [1410, 516, 152],
    [1200, 566, 80],
    [1345, 424, 96],
  ],
  [
    [196, 440, 96],
    [410, 398, 104],
    [250, 524, 122],
  ],
  [null, [684, 540, 134], [490, 372, 146]],
  [null, [905, 606, 84], [700, 560, 78]],
  [null, [1310, 430, 66], [1205, 366, 68]],
  [null, null, [374, 440, 80]],
  [null, null, [606, 432, 74]],
  [null, null, [780, 446, 66]],
  [null, null, [118, 400, 70]],
];
/** 新しい「？」は、ふきだしの 下の ふちから 出て くる（ふきだしの 字に 重ならない）。 */
const BORN: Spot[] = [
  [420, 244, 40],
  [700, 244, 40],
  [580, 244, 40],
  [560, 236, 40],
  [680, 236, 40],
  [800, 236, 40],
  [440, 236, 40],
];
/** 会議の 場面の 人の 頭。ここへ 着く「？」は 選ばない。 */
const HEADS = [
  [890, 505],
  [484, 560],
  [1032, 606],
] as const;
/** 近い 物どうしで、ノートの 大きい「？」に 組に する。 */
const goalOf = (() => {
  const free: { x: number; y: number; goal: Goal }[] = [];
  for (const goal of [...goals].sort((a, b) => b.size - a.size)) {
    const [, , , , x, y] = goal.pose(CUT[3]);
    if (HEADS.some(([a, b]) => Math.hypot(a - x, b - y) < 110)) continue;
    if (free.every((q) => Math.hypot(q.x - x, q.y - y) > 120)) free.push({ x, y, goal });
    if (free.length === MARKS.length) break;
  }
  return MARKS.map((m) => {
    const [x, y] = m[2]!;
    free.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    return free.shift()!.goal;
  });
})();

/** 「？」1つ。edge は クリームの ふちの こさ、split は 赤みと 青みの ずれ（px）。 */
function mark(g: Tools, pose: Pose, alpha: number, color: string, edge: number, split: number) {
  if (alpha <= 0) return;
  const { ctx } = g;
  const s = Math.hypot(pose[0], pose[1]) || 1;
  ctx.save();
  ctx.transform(...pose);
  ctx.font = `800 100px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  const q = "\uff1f";
  if (edge > 0) {
    ctx.lineWidth = 15;
    if (split > 0) {
      ctx.globalAlpha = alpha * edge * 0.55;
      ctx.strokeStyle = "#ff8f86";
      ctx.strokeText(q, -split / s, 36);
      ctx.strokeStyle = "#7cc0ff";
      ctx.strokeText(q, split / s, 36);
    }
    ctx.globalAlpha = alpha * edge;
    ctx.strokeStyle = INK.cream;
    ctx.strokeText(q, 0, 36);
  }
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillText(q, 0, 36);
  ctx.restore();
}

const marks: Part = {
  from: 18.3,
  to: 24.0,
  draw(_, t, g) {
    MARKS.forEach((spots, i) => {
      const first = spots.findIndex(Boolean);
      const seen = spots[first]!;
      const order = first === 0 ? i : first === 1 ? i - 5 : i - 8;
      const start = CUT[first]! + (first === 0 ? 0.3 + order * 0.13 : 0.12 + order * 0.1);
      const show = tween(t, start, 0.55, first ? "move" : "bounce");
      if (show <= 0) return;
      // 場面が 変わると、次の 場面の 頭の 近くへ ゆっくり うつる
      let [x, y, size] = first ? BORN[i - 5]! : seen;
      if (first) [x, y, size] = [0, 1, 2].map((q) => mix([x, y, size][q]!, seen[q]!, show)) as Spot;
      // 学生の 頭の 上を 通らない ように、右へ ふくらむ
      if (i === 6) x += Math.sin(Math.PI * show) * 110;
      for (let c = first + 1; c < 3; c += 1) {
        const k = tween(t, CUT[c]! - 0.12 + (i % 4) * 0.04, 0.75, "move");
        const next = spots[c]!;
        [x, y, size] = [mix(x, next[0], k), mix(y, next[1], k), mix(size, next[2], k)];
      }
      // ゆっくり 浮いて ゆれる
      const wave = (seed: string) => noise(`${seed}${i}`, t * 0.75) - 0.5;
      x += wave("x") * 34;
      y += wave("y") * 26;
      const turn = (wave("r") * 34 * Math.PI) / 180;
      const pop = first ? 1 : mix(0.4, 1, show);
      const s = (size / 100) * pop;
      const float: Pose = [
        Math.cos(turn) * s,
        Math.sin(turn) * s,
        -Math.sin(turn) * s,
        Math.cos(turn) * s,
        x,
        y,
      ];
      // ノートの「？」へ
      const go = clamp01((t - 22.96 - (i % 6) * 0.018) / 0.44);
      const k = EASE.pull(go);
      const goal = goalOf[i]!;
      const page = goal.pose(t);
      const pose = float.map((v, q) => mix(v, page[q]!, k)) as Pose;
      const near = clamp01(k);
      mark(
        g,
        pose,
        tween(t, start, 0.2) * (1 - ramp(t, 23.88, 24)),
        goal.color,
        1 - ramp(t, 23.42, 23.78),
        2.6 * (1 - near),
      );
    });
  },
};

/** 光は、電車の 場面で かぼそく なり、とぎれて、人の 頭の 近くで 消える（店と 会議の 場面には 出ない）。 */
const road = curve([-40, 210], [130, 300], [330, 262], [520, 330], [690, 268], [850, 300]);
const thin: Part = {
  from: 18.3,
  to: 20.0,
  draw(_, t, g) {
    lightLine(g, road, {
      head: (q) => 1 - (1 - clamp01((q - 18.35) / 1.4)) ** 1.7,
      trail: 0.42,
      width: mix(11, 4, ramp(t, 18.6, 19.6)),
      power: mix(1, 0.6, ramp(t, 18.9, 19.6)) * (1 - ramp(t, 19.5, 19.95)),
      gaps: mix(0, 0.62, ramp(t, 18.9, 19.6)),
      sparks: 5,
      seed: "thin",
    });
  },
};
export const lostParts: Part[] = [thin, marks];

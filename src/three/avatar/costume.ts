import { Color, MathUtils, Vector3, type BufferGeometry } from "three";
import { ARM, HIP, bareArm, cuffRing, hand, sleeveTo, trouser } from "@/three/avatar/body";
import {
  ball,
  curve,
  cuts,
  detailNow,
  frontOf,
  grid,
  join,
  mirror,
  onBody,
  sheet,
  smoothNormals,
  atHeight,
  spline,
  tone,
  tube,
  SKULL,
  type P2,
  type P3,
  type Paint,
  type Torso,
} from "@/three/avatar/form";
import { rimAt } from "@/three/avatar/hair/fit";
import { legMaterial } from "@/three/avatar/leg-fabric";
import { round } from "@/three/avatar/marks";
import { printMaterial, type Ink } from "@/three/avatar/materials";
import { everywhere, starPath } from "@/three/avatar/patterns";
import { both, lapDown, lapLid, neck, path2, shell, soft, type Lap } from "@/three/avatar/sew";
import { angleAt, bib, edged, far, fronts, nape, panel, patch, stud } from "@/three/avatar/suits";
import {
  on,
  sides,
  type HairPress,
  type PartArgs,
  type PartTable,
  type Piece,
} from "@/three/avatar/types";
import { SANTA_RED } from "@/three/avatar/wear";

const { smoothstep, lerp } = MathUtils;
const TURN = Math.PI * 2;

/**
 * 寝巻き・アロハ・サンタ・浴衣（outfit が 1着ぜんぶの 服）。
 * a.color = 寝巻きの 色か coat、a.color2 = pants（浴衣の 帯）。くつは wear.ts が 足す。
 */

/** 明るさ（0〜1）。もようの 色を 地の 色に 合わせる。 */
const light = (hex: string) => {
  const { r, g, b } = new Color(hex);
  return r * 0.3 + g * 0.59 + b * 0.11;
};
/** 前の はしに そう ふちどり（細い ひも）。edge は 前の はしの 線。 */
const piping = (
  t: Torso,
  edge: (v: number) => P2,
  [from, to]: P2,
  color: string,
  lift: number,
  r = 0.0026,
) =>
  tube(
    (v) => {
      const [x, y] = edge(lerp(from, to, v));
      return frontOf(t, x, y, lift);
    },
    () => [r, r],
    14,
    4,
    () => new Vector3(0, 0, 1),
    { color },
  );
/** 開いた 前の えり（パジャマ・アロハ）: 折り目 roll から 外へ、まるい 先。 */
function campCollar(t: Torso, color: Paint, line: string | null): BufferGeometry[] {
  // [うちの 角度・高さ・浮き, そとの 角度・高さ・浮き]
  const rows = [
    [0.03, 0.548, 0.0085, 0.2, 0.53, 0.0125],
    [0.12, 0.562, 0.0085, 0.52, 0.546, 0.0145],
    [0.26, 0.584, 0.0085, 0.74, 0.569, 0.0145],
    [0.5, 0.616, 0.0085, 0.92, 0.592, 0.0145],
    [0.95, 0.645, 0.0075, 1.25, 0.607, 0.0135],
    [1.6, 0.657, 0.0065, 1.8, 0.616, 0.0125],
    [2.4, 0.66, 0.006, 2.5, 0.62, 0.012],
    [Math.PI, 0.66, 0.006, Math.PI, 0.6205, 0.012],
  ] as const;
  const n = rows.length - 1;
  const at = (u: number, v: number, up = 0) => {
    const i = Math.min(n - 1, Math.floor(u * n + 1e-6));
    const k = u * n - i;
    const q = (j: number) => lerp(rows[i]![j]!, rows[i + 1]![j]!, k);
    const y = lerp(q(1), q(4), v);
    const fat = 0.0045 * Math.sin(Math.min(1, v * 1.2) * Math.PI);
    return onBody(t, lerp(q(0), q(3), v), Math.min(y, 0.65), lerp(q(2), q(5), v) + fat + up).setY(
      y,
    );
  };
  return both(() =>
    join([
      grid(at, 0, 0, {
        color,
        us: rows.map((_, i) => i / n),
        vs: [0, 0.35, 0.72, 0.94, 1],
        flip: true,
        rim: 0.007,
        rims: "u0v1",
      }),
      ...(line
        ? [
            tube(
              // 前の はしから、えりの 外の ふちへ
              (k) => (k < 0.12 ? at(0, k / 0.12, 0.001) : at((k - 0.12) / 0.88, 0.995, 0.001)),
              () => [0.0026, 0.0026],
              16,
              4,
              (p) => new Vector3(p.x, 0.4 * Math.hypot(p.x, p.z), p.z),
              { color: line },
            ),
          ]
        : []),
    ]),
  );
}
/** 足の つけ根の あいだ。 */
const seat = (t: Torso, color: string) =>
  grid(
    (u, v) => {
      const y = lerp(0.24, 0.35, v);
      const p = onBody(t, u * TURN, Math.max(0.27, y), -0.014);
      const k = smoothstep(y, 0.255, 0.33);
      return new Vector3(p.x * lerp(0.82, 1, k), y, p.z * lerp(0.55, 0.98, k));
    },
    14,
    3,
    { loop: true, color },
  );

// ── 寝巻き ──────────────────────────────────────────

/** 月と 星が ちらばる 布。 */
const nightInk: Ink = (g, S, _, base) => {
  const pale = light(base) > 0.82;
  const white = pale ? "#8fb6e0" : "#ffffff";
  const { r, b } = new Color(base);
  const moon = pale || r - b > 0.25 ? "#ffb95e" : "#fff2a6";
  const put = (list: [number, number, number, number][], color: string, draw: () => void) => {
    g.fillStyle = g.strokeStyle = color;
    for (const [x, y, turn, size] of list) everywhere(g, S, x * S, y * S, turn, size * S, draw);
  };
  put(
    [
      [0.24, 0.26, -0.35, 0.135],
      [0.76, 0.76, 0.3, 0.12],
    ],
    moon,
    () => {
      g.lineJoin = "round";
      g.lineWidth = 0.16;
      g.beginPath();
      g.arc(0, 0, 0.86, 0.75, TURN - 0.75);
      g.arc(0.46, 0, 0.72, TURN - 1.17, 1.17, true);
      g.closePath();
      g.stroke();
      g.fill();
    },
  );
  put(
    [
      [0.73, 0.24, 0.2, 0.105],
      [0.27, 0.74, -0.2, 0.115],
      [0.51, 0.5, 0.4, 0.062],
      [0.02, 0.02, 0, 0.055],
    ],
    white,
    () => {
      g.lineJoin = "round";
      g.lineWidth = 0.3;
      g.beginPath();
      starPath(g);
      g.closePath();
      g.stroke();
      g.fill();
    },
  );
  put(
    [
      [0.5, 0.14, 0, 0.022],
      [0.06, 0.5, 0, 0.022],
      [0.52, 0.86, 0, 0.022],
      [0.94, 0.48, 0, 0.022],
      [0.38, 0.45, 0, 0.016],
      [0.64, 0.57, 0, 0.016],
    ],
    white,
    () => {
      g.beginPath();
      g.arc(0, 0, 1, 0, TURN);
      g.fill();
    },
  );
};
/** 寝巻き: 月と 星の 布・白い ふちどり・大きい ボタン・長い ズボン。 */
const pajama = (a: PartArgs): Piece[] => {
  const { t, color, skin } = a;
  const f = a.figure === "f";
  const mat = printMaterial("pajama", nightInk, color, color, { tile: 1.2 });
  mat.userData.legs = true;
  const plain = tone(color, 1.09);
  const line = light(color) > 0.82 ? "#8fb6e0" : "#ffffff";
  const low = 0.262;
  const edge = (x0: number) =>
    path2([
      [x0, low],
      [x0, 0.32],
      [x0, 0.38],
      [x0, 0.44],
      [x0, 0.5],
      [x0 * 0.6 + 0.001, 0.545],
      [0.018, 0.572],
      [0.034, 0.594],
      [0.048, 0.616],
    ]);
  const over = edge(-0.013);
  const cloth = fronts(
    f,
    panel(t, over, () => low, color),
    panel(t, edge(0.004), () => low, color, true),
  );
  const wrist = ARM(0.95);
  const w = (y: number) => lerp(0.0665, 0.064, smoothstep(0.3 - y, 0, 0.26));
  return [
    on("body", [soft(cloth)], { print: true, mat }),
    on(
      "body",
      [
        soft([
          neck(t, skin),
          nape(t, skin),
          bib(t, skin, 0.53),
          ...(f
            ? [mirror(piping(t, over, [0.01, 0.6], line, 0.0105))]
            : [piping(t, over, [0.01, 0.6], line, 0.0105)]),
          ...campCollar(t, plain, line),
          ...[0.49, 0.432, 0.374, 0.316].map((y) =>
            stud(t, 0, y, 0.0112, light(color) > 0.82 ? "#a9c9ec" : "#fffaf0", 0.0115),
          ),
          // むねの ポケット（ふちどりと 小さい 月）
          patch(
            t,
            [0.046, 0.438],
            [0.05, 0.05],
            0.002,
            edged(plain, 0.8, (_, v) => v < 0.001),
            0.0125,
          ),
          patch(t, [0.046, 0.479], [0.05, 0.0095], 0.002, line, 0.015, 0.006),
          sheet(
            round(
              Array.from({ length: 10 }, (_, i): P2 => {
                const q = (i / 10) * TURN + 0.2;
                const r = i % 2 ? 0.0066 : 0.0152;
                return [0.0715 + Math.sin(q) * r, 0.459 + Math.cos(q) * r];
              }),
              0.0025,
              1,
            ),
            (x, y) => frontOf(t, x, y, 0.0152),
            { color: "#ffd25a" },
          ),
          // すその ふちどり
          grid((u, v) => onBody(t, u * TURN, low + 0.014 + 0.0045 * v, 0.0135), 24, 1, {
            loop: true,
            color: line,
            rim: 0.004,
          }),
          seat(t, color),
        ]),
      ],
      { mat },
    ),
    ...sides("arm", () => [sleeveTo(0.95, color, (v) => 1.06 + 0.14 * v)], { print: true, mat }),
    ...sides(
      "arm",
      () => [
        ...hand(skin),
        // 折り返した 袖口
        cuffRing([-0.004, 0.026], 0.0455, 0.002, plain, 0.95),
        cuffRing([0.022, 0.0275], 0.0475, 0.0012, line, 0.95),
        grid(
          (u, v) => {
            const q = u * TURN;
            return new Vector3(
              wrist.x + Math.sin(q) * 0.0445 * v,
              wrist.y + 0.004,
              wrist.z + Math.cos(q) * 0.047 * v,
            );
          },
          10,
          1,
          { loop: true, color: tone(color, 0.7) },
        ),
      ],
      { mat },
    ),
    ...sides("leg", () => [trouser(0.05, w(0.3), w(0.05), color)], { print: true, mat }),
    ...sides(
      "leg",
      () => [
        // すその 折り返し
        grid(
          (u, v) => {
            const q = u * TURN;
            const y = lerp(0.04, 0.072, v) - HIP;
            const r = 0.0708 + 0.0014 * Math.sin(v * Math.PI);
            return new Vector3(Math.sin(q) * r, y, 0.002 + Math.cos(q) * r * 1.06);
          },
          14,
          2,
          { loop: true, color: plain, rim: 0.02, rims: "v0v1" },
        ),
        grid(
          (u, v) => {
            const q = u * TURN;
            return new Vector3(
              Math.sin(q) * 0.0728,
              lerp(0.0675, 0.0725, v) - HIP,
              0.002 + Math.cos(q) * 0.0772,
            );
          },
          14,
          1,
          { loop: true, color: line, rim: 0.004 },
        ),
        // すその 口を ふさぐ（正座を 後ろから 見ても 中が 見えない）
        grid(
          (u, v) => {
            const q = u * TURN;
            return new Vector3(Math.sin(q) * 0.069 * v, 0.05 - HIP, Math.cos(q) * 0.073 * v);
          },
          9,
          1,
          { loop: true, color: tone(plain, 0.76) },
        ),
      ],
      { mat },
    ),
  ];
};

// ── アロハ ──────────────────────────────────────────

/** 大きい ハイビスカスと、切れこみの ある 葉。 */
const alohaInk: Ink = (g, S, _, base) => {
  const dark = light(base) < 0.12;
  const deep = tone(base, dark ? 1.5 : 0.62);
  const leaf = dark ? "#3f8f6a" : tone(base, 0.77);
  // やしの 葉（うすく 下に）
  const frond = () => {
    g.strokeStyle = leaf;
    g.lineCap = "round";
    g.lineWidth = 0.05;
    g.beginPath();
    g.moveTo(0, 0.9);
    g.quadraticCurveTo(0.12, 0, 0, -0.95);
    g.stroke();
    // 細い 葉を すき間を あけて（かたまりに 見えない ように）
    for (let i = 0; i < 6; i += 1) {
      const y = 0.55 - i * 0.27;
      const long = 0.3 + 0.55 * Math.sin(((i + 0.6) / 6.4) * Math.PI);
      for (const s of [-1, 1]) {
        g.fillStyle = leaf;
        g.beginPath();
        g.moveTo(0, y + 0.06);
        g.quadraticCurveTo(s * long * 0.6, y + 0.03, s * long, y - 0.24);
        g.quadraticCurveTo(s * long * 0.4, y - 0.17, 0, y - 0.05);
        g.fill();
      }
    }
  };
  for (const [x, y, turn, size] of [
    [0.5, 0.06, 0.45, 0.25],
    [0.04, 0.54, -0.35, 0.27],
    [0.53, 0.54, 2.75, 0.25],
    [0.99, 0.98, -2.7, 0.24],
  ] as const)
    everywhere(g, S, x * S, y * S, turn, size * S, frond);
  const bloom = (petal: string, throatColor: string) => () => {
    for (let i = 0; i < 5; i += 1) {
      g.save();
      g.rotate((i / 5) * TURN);
      // ふちの 波うつ 花びら
      const path = (k: number) => {
        g.beginPath();
        g.moveTo(0, 0.05);
        g.bezierCurveTo(-0.34 * k, -0.18, -0.6 * k, -0.62 * k, -0.36 * k, -0.9 * k);
        g.quadraticCurveTo(-0.2 * k, -0.86 * k, -0.12 * k, -1.0 * k);
        g.quadraticCurveTo(0.02 * k, -0.9 * k, 0.16 * k, -1.0 * k);
        g.quadraticCurveTo(0.24 * k, -0.84 * k, 0.42 * k, -0.84 * k);
        g.bezierCurveTo(0.6 * k, -0.55 * k, 0.3 * k, -0.16, 0, 0.05);
      };
      g.fillStyle = petal;
      path(1);
      g.fill();
      g.strokeStyle = deep;
      g.globalAlpha = 0.25;
      g.lineWidth = 0.035;
      g.stroke();
      g.globalAlpha = 1;
      g.restore();
    }
    const glow = g.createRadialGradient(0, 0, 0.05, 0, 0, 0.55);
    glow.addColorStop(0, throatColor);
    glow.addColorStop(1, `${throatColor}00`);
    g.fillStyle = glow;
    g.beginPath();
    g.arc(0, 0, 0.55, 0, TURN);
    g.fill();
    // しべ
    g.strokeStyle = "#fff3c4";
    g.lineCap = "round";
    g.lineWidth = 0.09;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(0.2, -0.22, 0.42, -0.42);
    g.stroke();
    g.fillStyle = "#ffc93d";
    for (const [x, y] of [
      [0.42, -0.42],
      [0.33, -0.44],
      [0.45, -0.32],
      [0.36, -0.3],
      [0.5, -0.47],
    ] as const) {
      g.beginPath();
      g.arc(x, y, 0.06, 0, TURN);
      g.fill();
    }
  };
  const red = new Color(base);
  const warm = red.r > red.b * 1.6;
  const [one, two] = warm
    ? [bloom("#fff6e8", "#f2607a"), bloom("#ffd987", "#ef7a3c")]
    : [bloom("#fff6ec", "#f2607a"), bloom("#ff9db0", "#d63a5e")];
  for (const [x, y, turn, size, k] of [
    [0.27, 0.27, 0.2, 0.225, 0],
    [0.77, 0.73, -0.5, 0.215, 0],
    [0.79, 0.25, 0.8, 0.16, 1],
    [0.27, 0.8, -0.2, 0.165, 1],
  ] as const)
    everywhere(g, S, x * S, y * S, turn, size * S, k ? two : one);
};
/** アロハ: 大きい 花の 布・開いた えり・木の ボタン・広い 半そで（下は 短パン）。 */
const aloha = (a: PartArgs): Piece[] => {
  const { t, color, skin } = a;
  const f = a.figure === "f";
  const mat = printMaterial("aloha", alohaInk, color, color, { tile: 1.6 });
  const low = 0.254;
  const edge = (x0: number) =>
    path2([
      [x0, low],
      [x0, 0.32],
      [x0, 0.38],
      [x0, 0.44],
      [x0, 0.495],
      [x0 * 0.6 + 0.001, 0.545],
      [0.018, 0.572],
      [0.034, 0.594],
      [0.048, 0.616],
    ]);
  const inside = tone(color, 0.6);
  const end = ARM(0.6);
  return [
    on(
      "body",
      [
        soft([
          ...fronts(
            f,
            panel(t, edge(-0.012), () => low, color),
            panel(t, edge(0.004), () => low, color, true),
          ),
          ...campCollar(
            t,
            edged(color, 0.72, (_, v) => v > 0.999),
            null,
          ),
          patch(
            t,
            [0.05, 0.43],
            [0.05, 0.052],
            0.002,
            edged(color, 0.66, (_, v) => v < 0.001),
            0.0125,
          ),
        ]),
      ],
      { print: true, mat },
    ),
    on(
      "body",
      [
        soft([
          neck(t, skin),
          nape(t, skin),
          bib(t, skin, 0.53),
          patch(t, [0.05, 0.474], [0.05, 0.0075], 0.002, tone(color, 0.8), 0.0148, 0.005),
          ...[0.5, 0.44, 0.38, 0.32].map((y) => stud(t, 0, y, 0.0098, "#e2b47c", 0.0115)),
        ]),
      ],
      { mat },
    ),
    ...sides("arm", () => [sleeveTo(0.6, color, (v) => 1.04 + 0.5 * v)], { print: true, mat }),
    ...sides(
      "arm",
      () => [
        ...hand(skin),
        bareArm(skin),
        // 袖の うち
        grid(
          (u, v) => {
            const q = u * TURN;
            return new Vector3(
              end.x + Math.sin(q) * lerp(0.03, 0.0525, v),
              end.y + 0.005,
              end.z + Math.cos(q) * lerp(0.03, 0.057, v),
            );
          },
          10,
          1,
          { loop: true, color: inside },
        ),
      ],
      { mat },
    ),
  ];
};

// ── サンタ ──────────────────────────────────────────

const FUR = "#fffaf2";
/** ふわふわの ふち: 小さい 玉が ならんだ ような 太い 輪。 */
const fur = (at: (a: number, out: number, up: number) => Vector3, fat: number, puffs: number) => {
  const shade = [new Color(FUR), new Color("#eadfd3")];
  if (far()) puffs = Math.round(puffs * 0.7);
  return grid(
    (u, v) => {
      const a = u * TURN;
      const b = v * TURN;
      const puff = 0.78 + 0.3 * Math.abs(Math.sin((puffs * a) / 2)) ** 0.8;
      return at(a, Math.cos(b) * fat * puff, Math.sin(b) * fat * puff);
    },
    puffs * (far() ? 2 : 3),
    far() ? 4 : 5,
    {
      loop: true,
      exact: true,
      color: (_, u) =>
        shade[0]!.clone().lerp(shade[1]!, 0.6 * (1 - Math.abs(Math.sin(puffs * u * Math.PI))) ** 2),
    },
  );
};
const HAT: HairPress = { rim: [0.098, 0.062, 0.03], lift: 0.012 };
/** サンタの ぼうし: ふわふわの ふち・横へ 折れた 先・大きい 玉。 */
function santaHat(): BufferGeometry[] {
  // 左の りんかく（上を まわって 先へ）と、右の りんかく（折れ目）。間を だ円の 輪で つなぐ
  const left = spline([
    [-0.246, 0.05, 0],
    [-0.232, 0.15, -0.004],
    [-0.168, 0.24, -0.014],
    [-0.052, 0.296, -0.026],
    [0.082, 0.303, -0.034],
    [0.187, 0.258, -0.03],
    [0.243, 0.165, -0.016],
  ]);
  const right = spline([
    [0.246, 0.05, 0],
    [0.234, 0.118, -0.004],
    [0.213, 0.158, -0.014],
    [0.196, 0.178, -0.024],
    [0.186, 0.186, -0.03],
    [0.19, 0.182, -0.03],
    [0.2, 0.15, -0.016],
  ]);
  const deep = curve([
    [0, 0.226],
    [0.17, 0.214],
    [0.34, 0.176],
    [0.5, 0.126],
    [0.67, 0.08],
    [0.84, 0.048],
    [1, 0.024],
  ]);
  const red = new Color(SANTA_RED);
  const crease = new Color(tone(SANTA_RED, 0.72));
  const cone = grid(
    (u, v) => {
      const q = u * TURN;
      const [p, r] = [left(v), right(v)];
      const mid = p.clone().add(r).multiplyScalar(0.5);
      return mid
        .addScaledVector(r.sub(p), Math.sin(q) / 2)
        .add(new Vector3(0, 0, Math.cos(q) * deep(v)));
    },
    22,
    12,
    {
      loop: true,
      // 折れ目の しわを 暗く
      color: (_, u, v) =>
        red
          .clone()
          .lerp(crease, 0.85 * smoothstep(Math.sin(u * TURN), 0.45, 1) * smoothstep(v, 0.25, 0.55)),
    },
  );
  const tip: P3 = [0.224, 0.15, -0.016];
  // ふちは 頭の 形に ぴったり
  const pos = cone.getAttribute("position");
  for (let i = 0; i < pos.count; i += 1) {
    const p = new Vector3().fromBufferAttribute(pos, i);
    const k = 1 - smoothstep(p.y, 0.1, 0.2);
    if (!k) continue;
    const phi = Math.atan2(p.x, p.z);
    const s = atHeight(SKULL, phi, Math.max(p.y, rimAt(HAT, phi)), 0.021);
    p.lerp(s, k);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  smoothNormals(cone);
  return [
    cone,
    fur(
      (a, out, up) => {
        const y = rimAt(HAT, a) + 0.004;
        const p = atHeight(SKULL, a, y, 0.0225 + out);
        return p.setY(y + up);
      },
      0.0275,
      14,
    ),
    pom([tip[0] + 0.012, tip[1] - 0.022, tip[2] + 0.004], 0.049),
  ];
}
/** 白い 玉（ぽこぽこ）。 */
const pom = (at: P3, r: number) =>
  ball(at, [r, r, r], 12, 8, {
    color: FUR,
    bend: (p) =>
      p.multiplyScalar(
        1 + 0.07 * Math.sin((p.x / r) * 6) * Math.sin((p.y / r) * 6 + 1) * Math.sin((p.z / r) * 6),
      ),
  });
/** サンタ: 白い ふわふわの えり・前・すそ、太い ベルトと 金の バックル。 */
const santa = (a: PartArgs): Piece[] => {
  const { t, skin } = a;
  const low = 0.252;
  const belt = 0.36;
  const strap = (y0: number, y1: number, lift: number, color: string) =>
    grid(
      (u, v) => onBody(t, u * TURN, lerp(y0, y1, v), lift + 0.0025 * Math.sin(v * Math.PI)),
      20,
      1,
      { loop: true, color, rim: 0.008 },
    );
  const at = (x: number, y: number, lift: number) => frontOf(t, x, y, lift);
  /** 四角い 金の 輪。 */
  const buckle = (w: number, h: number, r: number) => {
    const y = belt;
    return tube(
      (k) => {
        const q = k * TURN;
        const e = 0.42;
        const pw = (v: number) => Math.sign(v) * Math.abs(v) ** e;
        return at(pw(Math.cos(q)) * w, y + pw(Math.sin(q)) * h, 0.0215);
      },
      () => [r, r * 0.8],
      16,
      4,
      () => new Vector3(0, 0, 1),
      { color: "#f4c04a" },
    );
  };
  const coat = soft([
    shell(
      t,
      () => low,
      0.645,
      (y) => 0.007 + 0.017 * (1 - smoothstep(y, 0.26, 0.345)) - 0.002 * smoothstep(y, 0.5, 0.6),
      SANTA_RED,
      20,
      8,
    ),
    neck(t, skin),
    // 前の ふわふわ（ベルトの 上と 下）
    ...(
      [
        [0.386, 0.6],
        [0.262, 0.322],
      ] as const
    ).map(([y0, y1]) =>
      tube(
        (v) => {
          const y = lerp(y0, y1, v);
          return at(0, y, y < 0.34 ? 0.016 : 0.004);
        },
        (v) => {
          const k = 0.84 + 0.2 * Math.abs(Math.sin(v * Math.round((y1 - y0) * 46) * Math.PI));
          return [0.021 * k, 0.0135 * k];
        },
        Math.round((y1 - y0) * 46) * 2,
        6,
        () => new Vector3(0, 0, 1),
        { color: FUR },
      ),
    ),
    // すそと えり
    fur((q, out, up) => onBody(t, q, 0.27, 0.019 + out).setY(low + 0.004 + up), 0.0215, 15),
    fur(
      (q, out, up) => {
        const front = 0.5 + 0.5 * Math.cos(q);
        const y = 0.636 - 0.018 * front;
        return onBody(t, q, Math.min(0.65, y + Math.min(0, up)), 0.0125 + out).setY(y + up);
      },
      0.021,
      11,
    ),
    // ベルトと バックル
    strap(belt - 0.0205, belt + 0.0205, 0.0145, "#3a3034"),
    buckle(0.031, 0.0265, 0.0056),
    patch(t, [-0.004, belt - 0.0042], [0.036, 0.0084], 0, "#f4c04a", 0.0232, 0.004),
  ]);
  return [
    on("body", [coat]),
    ...sides("arm", () => [
      sleeveTo(0.95, SANTA_RED, (v) => 1.06 + 0.1 * v),
      ...hand(skin),
      fur(
        (q, out, up) => {
          const w = ARM(0.95);
          const r = 0.0355 + out;
          return new Vector3(w.x + Math.sin(q) * r, w.y + 0.004 + up, w.z + Math.cos(q) * r * 1.05);
        },
        0.0165,
        8,
      ),
    ]),
    on("head", santaHat()),
  ];
};

// ── 浴衣 ────────────────────────────────────────────

/** 浴衣: あさがおの ような まるい 花と、細い 水の 線。明るい 地では 花の 色を 変える。 */
const yukataInk: Ink = (g, S, _, base) => {
  const pale = light(base) > 0.45;
  const petals = pale ? ["#3f6fb5", "#d9628c"] : ["#ffffff", "#ffd0de"];
  g.strokeStyle = pale ? "#9fc3e6" : "#ffffff66";
  g.lineCap = "round";
  for (const [y, w] of [
    [54, 4],
    [68, 2.4],
    [182, 4],
    [196, 2.4],
  ] as const) {
    g.lineWidth = w;
    g.beginPath();
    for (let x = -8; x <= S + 8; x += 4) g.lineTo(x, y + Math.sin((x / S) * TURN * 2) * 12);
    g.stroke();
  }
  for (const [x, y, q, i] of [
    [60, 52, 34, 0],
    [188, 120, 38, 1],
    [70, 196, 30, 1],
    [214, 226, 26, 0],
  ] as const)
    everywhere(g, S, x, y, -0.3 + i * 0.4, q, () => {
      g.fillStyle = petals[i]!;
      for (let k = 0; k < 5; k += 1) {
        const w = (k / 5) * TURN;
        g.beginPath();
        g.arc(Math.cos(w) * 0.5, Math.sin(w) * 0.5, 0.5, 0, TURN);
        g.fill();
      }
      // 花の すじ（星の 形に うすく）
      g.strokeStyle = pale ? "#ffffff" : base;
      g.globalAlpha = pale ? 0.55 : 0.28;
      g.lineWidth = 0.08;
      g.beginPath();
      for (let k = 0; k < 5; k += 1) {
        const w = (k / 5) * TURN;
        g.moveTo(Math.cos(w) * 0.3, Math.sin(w) * 0.3);
        g.lineTo(Math.cos(w) * 0.8, Math.sin(w) * 0.8);
      }
      g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = "#ffe08a";
      g.beginPath();
      g.arc(0, 0, 0.24, 0, TURN);
      g.fill();
    });
};
/** 浴衣の 胴の 表（こしから 下は、足首へ 少し 細い 筒）。 */
function robe(t: Torso, a: number, y: number, lift: number): Vector3 {
  const k = smoothstep(y, 0.04, 0.3);
  const p = onBody(t, a, Math.max(y, 0.3), lift);
  return new Vector3(p.x * lerp(0.86, 1, k), y, p.z * lerp(0.95, 1, k));
}
/** 後ろの 帯の 結び（女の人は 大きい リボンの 形、男の人は 小さい 結び）。 */
function obiKnot(t: Torso, color: string, y: number, f: boolean): BufferGeometry[] {
  const z = -(t.b(y) + 0.0195);
  const [lit, deep] = [tone(color, 1.14), tone(color, 0.78)];
  const [nu, nv] = detailNow() === "close" ? [10, 6] : [8, 5];
  const wing = (long: number, tall: number, drop: number, fat: number, paint: string) =>
    ball([0, 0, 0], [long / 2, tall / 2, fat], nu, nv, {
      e: 0.72,
      color: (p) => {
        // ひだの 線（中心から 外へ）
        const r = Math.abs(p.y / tall) * 6;
        return new Color(paint).multiplyScalar(0.86 + 0.14 * Math.cos(r * Math.PI));
      },
      bend: (p) => {
        const k = (p.x + long / 2) / long;
        p.y *= lerp(0.34, 1.08, smoothstep(k, 0, 0.75));
        p.z *= lerp(0.8, 1.25, smoothstep(k, 0.1, 0.8));
        p.x += long / 2;
        p.y -= drop * k * k;
        return p;
      },
    });
  const at = (g: BufferGeometry, dz = 0) => g.translate(0, y, z + dz);
  if (!f)
    return [
      at(wing(0.052, 0.044, 0.004, 0.012, lit).rotateZ(0.34)),
      at(mirror(wing(0.046, 0.04, 0.012, 0.012, color))),
      at(ball([0, 0, -0.006], [0.0165, 0.02, 0.014], nu, nv, { e: 0.7, color: lit })),
      at(tail(0.018, 0.07, 0.013, color), -0.002),
    ];
  return [
    // 下の 小さい 羽・上の 大きい 羽・たれ・まん中の 結び目
    ...(far() ? [] : both(() => at(wing(0.092, 0.05, 0.05, 0.012, deep), 0.006))),
    ...both(() => at(wing(0.104, 0.078, 0.02, 0.0165, color).rotateZ(0.16), -0.006)),
    at(tail(0.022, 0.118, 0.021, deep), 0.004),
    at(mirror(tail(0.022, 0.104, 0.021, color)), -0.001),
    at(ball([0, 0.002, -0.016], [0.0205, 0.026, 0.0165], nu, nv, { e: 0.68, color: lit })),
  ];
}
/** 結びから たれる 帯の はし（少し 外へ 広がる）。 */
const tail = (x: number, long: number, wide: number, color: string) =>
  grid(
    (u, v) =>
      new Vector3(
        lerp(0, x, v) + lerp(-wide, wide, u) * lerp(0.6, 1, v),
        -long * v + (v > 0.99 ? 0.008 * (u - 0.5) : 0),
        -0.004 - 0.012 * Math.sin(v * 2.2) - 0.003 * Math.cos((u - 0.5) * 5),
      ),
    2,
    4,
    { color, rim: far() ? 0 : 0.005 },
  );
/** 浴衣（夏祭りの 間だけ。docs/design/13_週ごとの並び.md §20）。えりは 着る 人の 左がわが 上。 */
const yukata = (a: PartArgs): Piece[] => {
  const { t, color, skin } = a;
  const f = a.figure === "f";
  const mat = printMaterial("yukata", yukataInk, color, color, { tile: 1.6 });
  const pale = light(color) > 0.45;
  const obi = a.color2 ?? "#e8b04a";
  const collar = tone(color, pale ? 0.86 : 0.74);
  const deep = tone(color, pale ? 0.72 : 0.55);
  // 帯: 女の人は むねの 下に 太く、男の人は こしに 細く（前が 少し 下がる）
  const [mid, half] = f ? [0.424, 0.032] : [0.352, 0.0245];
  const dip = (q: number) => (f ? 0 : -0.012 * Math.cos(q));
  // えりの 線（下 → 首の 横）: 帯の 中から、反対がわの 肩へ ななめに
  const V = f ? 0.548 : 0.535;
  const edge = path2([
    [-0.078, mid],
    [-0.066, lerp(mid, V, 0.2)],
    [-0.053, lerp(mid, V, 0.42)],
    [-0.037, lerp(mid, V, 0.64)],
    [-0.017, lerp(mid, V, 0.86)],
    [0.0035, V + 0.006],
    [0.022, V + 0.03],
    [0.0375, 0.596],
    [0.049, 0.62],
  ]);
  /** えりの 帯 1本: 前の 線に そって 首の 後ろまで。w0〜w1 = 線から 服の 方へ。 */
  const band = (w0: number, w1: number, lift: number, paint: Paint, wide = true) => {
    const line = (k: number): P2 => {
      if (k < 0.6) {
        const [x, y] = edge(k / 0.6);
        return [angleAt(t, x, y), y];
      }
      const u = (k - 0.6) / 0.4;
      const s = 1 - (1 - Math.min(1, u / 0.5)) ** 2;
      return [lerp(angleAt(t, 0.049, 0.62), Math.PI, u), lerp(0.62, 0.652, s)];
    };
    const at = (k: number, l: number) => {
      const [q, y] = line(MathUtils.clamp(k, 0, 1));
      return onBody(t, q, Math.min(0.65, y), l).setY(y);
    };
    return grid(
      (u, v) => {
        // 帯の 所では、帯の 下に もぐる
        const p = at(
          v,
          lerp(0.004, lift, smoothstep(v, 0.02, 0.2)) + 0.003 * Math.sin(u * Math.PI),
        );
        const along = at(v + 0.012, lift).sub(at(v - 0.012, lift));
        const inward = along.cross(at(v, lift + 0.01).sub(at(v, lift))).normalize();
        return p.addScaledVector(inward, lerp(w0, w1, u));
      },
      wide ? 2 : 1,
      wide ? 17 : 14,
      { color: paint, rim: wide ? 0.006 : 0, rims: "u0u1" },
    );
  };
  const edging = edged(collar, 0.78, (u) => u > 0.999);
  // 上に なる 左の 前・下に なる 右の 前
  const upper = [
    panel(t, edge, () => mid - half - 0.004, color),
    mirror(panel(t, edge, () => mid - half - 0.004, color, true)),
  ];
  const bands = [
    band(-0.004, 0.0215, 0.0125, edging),
    mirror(band(-0.004, 0.0215, 0.0085, edging)),
    // 白い 半えりが 細く のぞく
    band(-0.0085, 0.002, 0.0098, "#fffdf8", false),
    mirror(band(-0.0085, 0.002, 0.006, "#fffdf8", false)),
  ];
  const HEM = 0.042;
  // こしから 下: 右の 前の 上に、左の 前が かさなる
  const skirt = grid((u, v) => robe(t, u * TURN, lerp(HEM + 0.004, mid, v), 0.0035), 20, 4, {
    loop: true,
    color,
    rim: 0.014,
    rims: "v0",
  });
  const lapped = (us: number[]) =>
    grid(
      (u, v) => {
        const y = lerp(HEM, mid, v);
        const from = lerp(-0.42, -0.62, v);
        return robe(t, lerp(from, 2.4, u), y + 0.007 * (1 - u) * (1 - v), lerp(0.0085, 0.004, u));
      },
      0,
      0,
      {
        color: edged(color, 0.62, (u) => u < 0.001),
        us,
        vs: [0, 0.035, 0.35, 0.68, 1],
        rim: 0.009,
        rims: "u0v0",
      },
    );
  const lap = lapped([0, 0.02, 0.14, 0.28, 0.42, 0.56, 0.7, 0.85, 1]);
  // おはしょり: 帯の 下で 折った 布の ふくらみ（女の人だけ）
  const fold = f
    ? [
        grid(
          (u, v) => {
            const q = u * TURN;
            const b = lerp(-0.5, 0.62, v) * Math.PI;
            const y = mid - half - 0.028 + 0.012 * Math.cos(q + 0.6) * 0.3;
            return robe(
              t,
              q,
              y + 0.029 * Math.max(-0.42, Math.sin(b)),
              0.0045 + 0.0105 * Math.cos(b * 0.8),
            );
          },
          16,
          4,
          { loop: true, color },
        ),
      ]
    : [];
  const cloth = soft([skirt, lap]);
  // すわった 形: ひざの 先まで かぶさって、前が とじる
  const knees: Lap = {
    top: 0.352,
    hem: HEM,
    knee: 0.25,
    side: 0.172,
    out: (y) => lerp(-0.014, 0.0035, smoothstep(y, 0.04, 0.3)),
  };
  const sat = join([lapDown(cloth, t, knees), lapLid(t, knees, deep)]);
  // 正座では、上に かさなる 前を 細かく 分けて 少し 浮かせる（下の 布が ひざの 角から 出ない）
  const fineLap = [0, 0.02, 0.08, 0.14, 0.2, 0.25, 0.3, 0.35, 0.4, 0.46, 0.56, 0.7, 0.85, 1];
  sat.userData.seiza = () =>
    join([
      lapDown(soft([skirt]), t, knees),
      lapDown(soft([lapped(fineLap)]), t, { ...knees, inner: -0.005 }),
      lapLid(t, knees, deep),
    ]);
  const ring = (y0: number, y1: number, lift: number, fat: number, color: string, nv = 2) =>
    grid(
      (u, v) => {
        const q = u * TURN;
        // うでと 当たる 横は 少し 体へ よせる
        const side = 0.0025 * Math.abs(Math.sin(q)) ** 6;
        return onBody(t, q, lerp(y0, y1, v) + dip(q), lift - side + fat * Math.sin(v * Math.PI));
      },
      0,
      0,
      {
        loop: true,
        exact: true,
        us: cuts({ far: 13, normal: 17, close: 26 }[detailNow()]),
        vs: cuts(nv),
        color,
        rim: fat ? 0.007 : 0,
      },
    );
  const stripe = tone(obi, light(obi) > 0.4 ? 0.8 : 1.35);
  const wrist = 0.93;
  /** たもと: 袖口へ 広く、後ろの 下が たれた 四角い 袖。 */
  const sleeve = (k: number, v: number, inner = 0): Vector3 => {
    const q = k * TURN;
    const c = ARM(v * wrist);
    const e = 2 / lerp(2, 3.4, v);
    const pw = (n: number) => Math.sign(n) * Math.abs(n) ** e;
    const dome = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, v / 0.2)) ** 2));
    const wx = (lerp(0.043, 0.0485, v) - inner) * dome;
    const wz = (lerp(0.046, 0.074, smoothstep(v, 0.15, 1)) - inner) * dome;
    const z = pw(Math.cos(q));
    return new Vector3(
      c.x + pw(Math.sin(q)) * wx + 0.004 * v,
      c.y - 0.046 * v ** 3 * smoothstep(-z, -0.35, 0.85),
      c.z + z * wz - 0.022 * smoothstep(v, 0.2, 1),
    );
  };
  return [
    on("body", [soft([...upper, ...fold])], { print: true, mat }),
    on("body", [cloth], { print: true, mat, sit: sat }),
    on(
      "body",
      [
        soft([
          neck(t, skin),
          nape(t, skin),
          bib(t, skin, V - 0.02),
          ...bands,
          // 帯: 布の 上 5mm に そう
          ring(mid - half, mid + half, 0.0112, 0.0042, obi, detailNow() === "close" ? 4 : 2),
          ...(far()
            ? []
            : [half - 0.0085, 0.0085 - half].map((d) =>
                ring(mid + d - 0.0025, mid + d + 0.0025, 0.0158, 0, stripe, 1),
              )),
          // 帯じめと 小さい 玉（女の人）
          ...(f
            ? [
                ring(mid - 0.0045, mid + 0.0045, 0.0172, 0, "#fff4dc", 1),
                stud(t, 0, mid, 0.0115, pale ? "#e8788c" : "#f58a9c", 0.0192),
              ]
            : []),
          ...obiKnot(t, obi, mid + (f ? 0.012 : 0.012), f),
        ]),
      ],
      { mat },
    ),
    ...sides(
      "arm",
      () => [
        grid((u, v) => sleeve(u, v), 0, 0, {
          loop: true,
          flip: true,
          us: Array.from({ length: 15 }, (_, i) => i / 14),
          vs: [0, 0.03, 0.09, 0.2, 0.42, 0.64, 0.84, 0.97, 1],
          color: edged(color, 0.7, (_, v) => v > 0.999),
        }),
      ],
      { print: true, mat },
    ),
    // すその 中の 布: 足と いっしょに 動く ので、おじぎを しても すねが 見えない
    ...sides(
      "leg",
      () => [
        tube(
          (v) => new Vector3(-0.003, lerp(0, 0.05 - HIP, v), 0.002),
          (v) => [lerp(0.06, 0.056, v), lerp(0.062, 0.054, v)],
          1,
          far() ? 8 : 10,
          () => new Vector3(0, 0, 1),
          { color: tone(color, 0.9), square: 2.6 },
        ),
      ],
      { mat: legMaterial() },
    ),
    ...sides(
      "arm",
      () => [
        ...hand(skin),
        // 袖の うち
        grid((u, v) => sleeve(u, lerp(1, 0.72, v), lerp(0.0005, 0.03, v)), 14, 1, {
          loop: true,
          color: deep,
        }),
      ],
      { mat },
    ),
  ];
};

export const COSTUMES: PartTable<"pajama" | "aloha" | "santa" | "yukata"> = {
  pajama: { make: pajama, whole: true },
  aloha: { make: aloha },
  santa: { make: santa, press: HAT, clear: { y: [0.58, 0.66], out: 0.036 } },
  yukata: { make: yukata, whole: true, clear: { y: [0.36, 0.5], out: 0.05, back: true } },
};

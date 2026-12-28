import { ArtQuads, type ArtItem } from "@/factory/art";
import { box, paint, shade as tint } from "@/factory/kit";
import type { SurfaceName } from "@/factory/surface-atlas";
import { JAPAN_GRID } from "@/factory/subway-parts";
import * as THREE from "three";
import { Detail } from "./surfaces";
import { PLATFORM_PLAN } from "@/factory/station-parts";
import {
  hallPlan,
  LightSheet,
  Lit,
  PolishedFloor,
  wetSpot,
  type Posts,
} from "@/factory/station-finish";
import { LINE } from "@/factory/signs";
import { useCallback, useMemo } from "react";
import { b, bud, pool, terrazzo, type Parts, type PaintFloor } from "./drawing";

type Station = "kyoto" | "tennoji" | "awaza" | "transfer" | "platform";
const sides = [-1, 1];
const hinoki = "#cf9f6c",
  oak = "#a8774c",
  steel = "#b3a797",
  silver = "#e9e2d6",
  cream = "#fff0c4";

// 駅の実際の床形状。天王寺の階段一か所は床面を抜き、ホーム端の点字ブロックや乗車列・各路線の色は既存のまま。
const spans: Record<Station, [number, number]> = {
  kyoto: [9, 7],
  tennoji: [15, 8],
  awaza: [8, 8],
  transfer: [3.73, 22],
  platform: [3.73, 22],
};
/** 床の 石の 色（夜は 電球の 色で 少し こく）。目地は この 色を 暗く した 線（stoneJoints）。 */
const stone = (kind: Station, night: boolean) =>
  night
    ? "#c3b5bd"
    : kind === "kyoto"
      ? "#dccec2"
      : kind === "awaza"
        ? "#e8ddcf"
        : kind === "tennoji"
          ? "#e8dccb"
          : "#e3d7c6";
/** 天王寺の ホームへ 下りる 階段の 穴。 */
const HOLE = { x0: -6.42, x1: -3.58, z0: 4.58 };

function stationFloor(ctx: CanvasRenderingContext2D, kind: Station, night: boolean, wet: boolean) {
  const [w, d] = spans[kind],
    rail = kind === "platform" || kind === "transfer";
  terrazzo(ctx, w, d, stone(kind, night), 0);
  if (rail) {
    // まん中の 通り道は 明るい 石、両がわは 少し こい 石。間に しんちゅうの 細い 線
    ctx.fillStyle = night ? "#e8c79a59" : "#fff6e65c";
    ctx.fillRect(-1.5, -d, 3, 2 * d);
    ctx.fillStyle = night ? "#4f56a02b" : "#8a7a9a22";
    for (const s of sides) ctx.fillRect(s > 0 ? 1.5 : -3, -d, 1.5, 2 * d);
    ctx.fillStyle = night ? "#e8b96c" : "#d9b272";
    for (const s of sides) ctx.fillRect(s * 1.5 - 0.022, -d, 0.044, 2 * d);
  }
  // 1m の 石を、少しだけ 色を 変えて しきつめる（目地の 線は 形で 置く。絵だと ぼやける）
  for (let x = -Math.ceil(w); x < w; x++)
    for (let z = -d; z < d; z++) {
      const k = (((x * 7 + z * 13) % 5) + 5) % 5;
      if (k > 2) continue;
      ctx.fillStyle = ["#ffffff30", "#c79f6a1a", "#ffffff18"][k]!;
      ctx.fillRect(x, z, 1, 1);
    }
  if (rail) {
    // 点字ブロックの 内がわの、少し こい 石の 帯
    ctx.fillStyle = night ? "#a98c6c40" : "#c9a57a38";
    for (const s of sides) ctx.fillRect(s > 0 ? 2.72 : -2.98, -d, 0.26, 2 * d);
  }
  if (kind === "tennoji" || kind === "awaza") {
    // かべに そった 少し こい 石の 帯と、しんちゅうの 細い 線（部屋の 形が 見える）
    ctx.fillStyle = "#9a7f7630";
    ctx.fillRect(-w, -d, 2 * w, 1);
    ctx.fillRect(-w, d - 1, 2 * w, 1);
    for (const s of sides) ctx.fillRect(s > 0 ? w - 1 : -w, -d + 1, 1, 2 * d - 2);
    ctx.strokeStyle = "#d2a765";
    ctx.lineWidth = 0.035;
    ctx.strokeRect(-w + 1, -d + 1, 2 * w - 2, 2 * d - 2);
    // 改札へ 向かう 広い 通り道（明るい 石）
    ctx.fillStyle = "#fff6e64a";
    for (const [cx, z] of gateCenters(kind)) ctx.fillRect(cx - 2, z - 4, 4, 8);
    // 行灯・事務室の 窓から 床に こぼれる 明かりと、阿波座の 出口から 入る 外の 光
    if (kind === "tennoji") for (const x of ANDON) pool(ctx, x, -7.3, 1.5, 1.7, "#ffc878c8");
    else {
      pool(ctx, OFFICE_WINDOW[0], 0.9, 2.1, 1.7, "#ffcd84b0");
      pool(ctx, -4.5, -4.3, 2.6, 2.4, "#fff8e0d8");
    }
  }
  // 天井の 明かりの 下の、やわらかい 光
  for (let x = rail ? 1.6 : 2; x < w; x += 3.4)
    for (const side of sides)
      for (let z = -d + 1.2; z < d; z += 3)
        pool(ctx, side * x, z, 1.3, 1.5, night ? "#ffcf80a8" : rail ? "#fffaee7a" : "#fffaee52");
  for (const dir of sides) {
    pool(ctx, dir * w, 0, rail ? 0.5 : 0.9, 2 * d, "#8a6a4c40");
    pool(ctx, 0, dir * d, 2 * w, 1.1, "#8a6a4c38");
  }
  // 雨の 日: 階段の 下と 人の 通る 所が、かさの 水で ぬれて いる
  if (wet) {
    // 水たまり（天井の 明かりが くっきり うつる）と、入口から 続く 水の しずく
    const puddle = (x: number, z: number, r: number, turn: number) => {
      ctx.beginPath();
      for (let k = 0; k <= 26; k++) {
        const a = (k / 26) * Math.PI * 2;
        const q = r * (1 + 0.16 * Math.sin(a * 2 + turn) + 0.1 * Math.sin(a * 3 - turn * 2));
        ctx.lineTo(x + Math.cos(a) * q * 1.25, z + Math.sin(a) * q * 0.8);
      }
      ctx.closePath();
      ctx.fill();
    };
    const wetAt = (grow: number) => {
      for (let i = 0; i < 9; i++)
        puddle(Math.sin(i * 2.4) * 1.5, 17.6 - i * 1.55, 0.3 + ((i * 5) % 4) * 0.1 + grow, i * 1.7);
      for (let i = 0; i < 90; i++)
        ctx.fillRect(Math.sin(i * 5.1) * 2, 18.4 - ((i * 1.71) % 15), 0.045, 0.045);
    };
    ctx.fillStyle = "#6f86a83a";
    wetAt(0.016);
    wetSpot(ctx, () => wetAt(0));
  }
  const shade = (x: number, z: number) => pool(ctx, x, z, 0.66, 0.66, "#5c405a70");
  if (rail) {
    for (const s of sides)
      for (const z of kind === "platform" ? [-18, -10, -2, 10, 18] : [-8, 0, 8]) shade(s * 2.55, z);
  } else if (kind === "kyoto") {
    for (const s of sides) {
      shade(s * 6.6, 2.4);
      pool(ctx, s * 1.5, -6.5, 1.7, 2.2, "#ffd99da0");
    }
    // ガラスの 屋根から さす 日の 光（鉄の 骨の かげで 格子に なる）
    ctx.save();
    ctx.transform(1, 0, -0.42, 1, 0, 0);
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 7; j++) {
        const [x, z] = [-5.2 + i * 1.62, -4.9 + j * 1.75];
        const far = Math.hypot((x - 0.4) / 6.2, (z - 0.6) / 6.4);
        if (far > 1) continue;
        ctx.fillStyle = `rgba(255,247,226,${(0.92 * (1 - far * far)).toFixed(3)})`;
        ctx.fillRect(x + 0.09, z + 0.11, 1.44, 1.53);
      }
    ctx.restore();
    // 石の 市松の 帯（まん中の 通り道の 両がわ）
    for (let k = 0; k < 36; k++)
      for (const s of sides)
        for (const r of [0, 1]) {
          ctx.fillStyle = (k + r) % 2 ? "#a9774a66" : "#fff6e566";
          ctx.fillRect(-9 + k * 0.5, s * 3.5 + (r - 1) * 0.25, 0.5, 0.25);
        }
  } else if (kind === "tennoji") {
    for (const s of sides) {
      shade(s * 9, -2);
      shade(s * 9, 4);
    }
    shade(0, -3);
    ctx.clearRect(HOLE.x0, HOLE.z0, HOLE.x1 - HOLE.x0, 3.42);
  } else {
    shade(-4, 3.2);
    shade(4, 4.6);
    shade(-4, -3.2);
  }
  for (const [cx, z] of gateCenters(kind))
    for (let i = -2; i <= 2; i++) pool(ctx, cx + i * 0.95, z, 0.3, 1.1, "#5c405a5c");
}

/** 床の 目地（1m ごとの 細い 線）。絵では なく 形なので、近くでも はっきり 見える。 */
function stoneJoints(p: Parts, kind: Station, night: boolean) {
  const [w, d] = spans[kind];
  const c = tint(stone(kind, night), kind === "platform" || kind === "transfer" ? 0.8 : 0.84);
  const strip = (x0: number, x1: number, z0: number, z1: number) =>
    p.push(
      paint(new THREE.PlaneGeometry(x1 - x0, z1 - z0), c)
        .rotateX(-Math.PI / 2)
        .translate((x0 + x1) / 2, 0.0078, (z0 + z1) / 2),
    );
  const e = kind === "platform" || kind === "transfer" ? 0.005 : 0.007;
  const holed = kind === "tennoji";
  const edge = kind === "platform" || kind === "transfer" ? 2.98 : w;
  for (let x = -Math.ceil(edge) + 1; x < edge; x++)
    strip(x - e, x + e, -d, holed && x > HOLE.x0 && x < HOLE.x1 ? HOLE.z0 : d);
  for (let z = -d + 1; z < d; z++)
    if (holed && z > HOLE.z0) {
      strip(-w, HOLE.x0, z - e, z + e);
      strip(HOLE.x1, w, z - e, z + e);
    } else strip(-edge, edge, z - e, z + e);
}

function gateCenters(kind: Station): [number, number][] {
  if (kind === "awaza") return [[0, 0]];
  if (kind === "tennoji")
    return [
      [-5, 1],
      [6, 1],
    ];
  return [];
}

// 既存の読取面と改札扉には触れず、前の 面に 通れる しるし（みどりの 光）と 点検口の 線を 足す。
function gateSkins(p: Parts, kind: Station) {
  for (const [cx, z] of gateCenters(kind))
    for (let i = -2; i <= 2; i++)
      for (const s of sides) {
        const x = cx + i * 0.95;
        p.push(
          b(x, 0.62, z + s * 0.754, 0.15, 0.2, 0.02, "#2f4a68"),
          b(x, 0.62, z + s * 0.766, 0.1, 0.13, 0.012, "#7be0b4"),
          b(x, 0.3, z + s * 0.752, 0.13, 0.24, 0.012, "#e2d9ca"),
        );
      }
}

/** つきあたりの 地下通路（阿波座の 改札の 外）。外の わくは hallTrim。 */
const AWAZA_VIEW: ArtItem[] = [
  { at: [0.16, 1.62, -7.93], size: [6.3, 3.06], crop: [0, 0.2, 1, 0.848] },
];
/** 京都駅の 階段の 上の 明るい ホーム。 */
const KYOTO_LIGHT: ArtItem[] = sides.map((s) => ({
  at: [4.6 * s, 2.24, -6.9],
  size: [2.4, 1.9],
  crop: s < 0 ? [0, 0.01, 1, 1] : [1, 0.01, 0, 1],
}));
/** 京都駅の 横の かべの 旅の 絵（赤い 鳥居・夕方の まち・お茶・もみじの 奈良）。 */
const KYOTO_POSTERS: ArtItem[] = sides.flatMap((s) =>
  [-3.4, 0.2, 3.8].map((z, i) => ({
    at: [s * 8.95, 1.86, z] as [number, number, number],
    size: [1.2, 1.6] as [number, number],
    yaw: (-s * Math.PI) / 2,
    cell: s < 0 ? [1, 5, 3][i]! : [7, 1, 4][i]!,
  })),
);

function hallTrim(p: Parts, kind: Station, low: boolean) {
  const kyoto = kind === "kyoto";
  if (kyoto) {
    for (let x = -8.7; x < 8.9; x += low ? 0.5 : 0.32) {
      if (Math.abs(Math.abs(x) - 4.6) < 1.42) continue;
      p.push(b(x, 1.76, -6.92, 0.11, 3.1, 0.12, hinoki));
    }
    for (const [x, w] of [
      [0, 6.3],
      [-7.48, 2.94],
      [7.48, 2.94],
    ] as const) {
      p.push(
        b(x, 0.11, -6.9, w, 0.21, 0.19, oak),
        b(x, 0.24, -6.867, w, 0.057, 0.2, cream),
        b(x, 3.13, -6.86, w, 0.11, 0.2, oak),
      );
    }
    for (const s of sides) {
      const x = 4.6 * s;
      for (const k of sides)
        p.push(
          b(x + k * 1.32, 1.6, -4.86, 0.16, 3.2, 0.14, oak),
          b(x + k * 1.2, 1.24, -5.95, 0.055, 0.06, 2.62, cream, [0.47, 0, 0]),
        );
      p.push(b(x, 2.36, -4.86, 2.72, 0.16, 0.16, oak));
      for (let i = 0; i < 8; i++)
        p.push(b(x, 0.2 * (i + 1) + 0.01, -4.92 - i * 0.26, 2.36, 0.026, 0.045, "#ffcf4a"));
      // かべの 絵の わく
      for (const z of [-3.4, 0.2, 3.8]) p.push(b(s * 8.98, 1.86, z, 0.05, 1.74, 1.34, oak));
    }
  } else if (kind === "awaza") {
    // 改札の 外の ガラスの かべ（向こうに 地下通路が 見える）。わくだけ。
    for (let x = -3.03; x < 3.4; x += 1.28) p.push(b(x, 1.65, -7.87, 0.06, 3.2, 0.1, silver));
    p.push(
      b(0.17, 1.03, -7.86, 6.4, 0.07, 0.06, "#2fa877"),
      b(0.17, 3.17, -7.86, 6.46, 0.1, 0.1, silver),
      b(0.17, 0.05, -7.86, 6.46, 0.12, 0.12, steel),
    );
    p.push(
      box(5.88, 0.62, 0.046, "#dcebe4", { pos: [-4.95, 0.72, 0.14], surf: null }),
      b(-4.95, 0.21, 0.14, 5.88, 0.4, 0.046, "#d8c7ae"),
      b(-4.95, 1.104, 0, 5.9, 0.05, 0.3, hinoki),
    );
    for (let x = -7.8; x < -2; x += 1.17) p.push(b(x, 0.57, 0.17, 0.036, 1.0, 0.04, silver));
    p.push(
      // 事務室の かべ: 木の こしの 板と、上の 細い 線
      box(5.85, 0.9, 0.05, hinoki, { pos: [4.94, 0.45, 0.145], surf: "plank" }),
      b(4.94, 0.92, 0.15, 5.87, 0.05, 0.08, oak),
      b(4.94, 0.06, 0.16, 5.86, 0.12, 0.06, oak),
      b(4.94, 3.05, 0.135, 5.86, 0.12, 0.02, "#2fa877"),
    );
    // 事務室の 明かりの ついた 窓の、木の わくと さん（光る 紙は hallGlow）
    const [ox, oy, ow, oh] = OFFICE_WINDOW;
    for (const s of sides)
      p.push(
        b(ox + (s * ow) / 2, oy, 0.16, 0.09, oh + 0.17, 0.1, oak),
        b(ox, oy + (s * oh) / 2, 0.16, ow + 0.17, 0.09, 0.12, oak),
      );
    for (let i = 1; i < 6; i++)
      p.push(b(ox - ow / 2 + (ow * i) / 6, oy, 0.15, 0.028, oh, 0.03, hinoki));
    for (const k of [-1, 1]) p.push(b(ox, oy + (k * oh) / 6, 0.15, ow, 0.026, 0.03, hinoki));
    // 左の ひくい かべの 上の、木の 箱の 緑
    p.push(b(-5.3, 1.2, 0, 4.4, 0.15, 0.24, hinoki), b(-5.3, 1.28, 0, 4.44, 0.03, 0.28, oak));
    const leaves = ["#8cc973", "#a6d98a", "#7dbd7c", "#b5e095"];
    const n = low ? 13 : 24;
    for (let i = 0; i < n; i++) {
      const r = 0.1 + ((i * 7) % 5) * 0.012;
      p.push(bud(-7.38 + (4.16 * (i + 0.5)) / n, 1.35, 0, 2.5 / n, r, 0.13, leaves[(i * 3) % 4]!));
    }
  } else {
    // 天王寺の駅図と券売機は元の位置を保つ。入口と地図横の余白への行灯・格子。
    for (const x of ANDON) {
      p.push(box(1.42, 2.4, 0.04, "#fff7e4", { pos: [x, 1.9, -7.96], surf: null }));
      for (let i = -3; i <= 3; i++) p.push(b(x + i * 0.19, 1.9, -7.9, 0.04, 2.4, 0.05, hinoki));
      for (const y of [1.3, 2.5]) p.push(b(x, y, -7.885, 1.42, 0.04, 0.04, hinoki));
      for (const s of sides) p.push(b(x + s * 0.72, 1.9, -7.88, 0.09, 2.5, 0.12, oak));
      p.push(b(x, 0.68, -7.88, 1.53, 0.09, 0.13, oak), b(x, 3.13, -7.86, 1.56, 0.1, 0.18, oak));
    }
    for (let i = 0; i < 10; i++) {
      const x = -12 - i * 0.32 - 0.024;
      p.push(b(x, (i + 1) * 0.2 + 0.004, -6.8, 0.05, 0.015, 2.58, "#ffcf4a"));
    }
  }
  gateSkins(p, kind);
}

/** 天王寺の かべの 行灯（あんどん）の まん中の x。 */
const ANDON = [-11.3, -9.52, -5.57, 5.85];
/** 阿波座の 駅の 事務室の、明かりの ついた 窓: x・y・はば・高さ。 */
const OFFICE_WINDOW = [6.05, 1.98, 1.9, 1.16] as const;

/** 中から 光る 紙（まん中が 白く、ふちは 電球の 色）。 */
function paperGlow(L: LightSheet, x: number, y: number, z: number, w: number, h: number) {
  const n = 5;
  const c = new THREE.Color();
  const at = (i: number, k: number) => {
    const [u, v] = [(i / n) * 2 - 1, (k / n) * 2 - 1];
    const f = Math.min(1, Math.hypot(u * 0.8, v * 0.9) ** 1.6);
    return `#${c.set("#fffbe8").lerp(new THREE.Color("#ffc67a"), f).getHexString()}`;
  };
  const px = (i: number) => x + (i / n - 0.5) * w;
  const py = (k: number) => y + (k / n - 0.5) * h;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++)
      L.quad(
        [
          [px(i), py(k), z],
          [px(i + 1), py(k), z],
          [px(i + 1), py(k + 1), z],
          [px(i), py(k + 1), z],
        ],
        [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)],
      );
}
/** 駅の 中の 暖かい 明かり（天王寺 = 行灯・阿波座 = 事務室の 窓）。まとめて 1回で 描く。 */
const HALL_GLOW: Partial<Record<Station, () => LightSheet>> = {
  tennoji: () => {
    const L = new LightSheet();
    for (const x of ANDON) paperGlow(L, x, 1.9, -7.934, 1.4, 2.38);
    return L;
  },
  awaza: () => {
    const L = new LightSheet();
    const [x, y, w, h] = OFFICE_WINDOW;
    paperGlow(L, x, y, 0.132, w, h);
    return L;
  },
};

/** 京都駅の かべの 高さ（この 上が ガラスの 屋根）。 */
export const KYOTO_WALL = 3.5;
/** ひろい 部屋の 床の つや（柱の 数が 少ない 分、明かりを 少し やわらかく）。 */
const HALL_POLISH = { k: 0.9, rough: 0.03 };
/** 夜は 明かりの うつりを 強く（電球の 色の 光の 道）。 */
const NIGHT_POLISH = { k: 1.5, rough: 0.028 };
/** 床に うつる 柱の 場所。 */
const both = (x: number, zs: number[]): [number, number][] =>
  zs.flatMap((z) => sides.map((s): [number, number] => [s * x, z]));
const POSTS: Record<Station, [number, number][]> = {
  platform: both(2.55, [-18, -10, -2, 10, 18]),
  transfer: both(2.55, [-8, 0, 8]),
  kyoto: both(6.6, [2.4]),
  tennoji: [[0, -3], ...both(9, [-2, 4])],
  awaza: [
    [-4, 3.2],
    [4, 4.6],
    [-4, -3.2],
  ],
};

/** 駅ごとの こしの 板（色と 模様）。同じ 作りの ホームでも、どこの 駅か 見分けられる ように。 */
const WAIST: Record<string, { color: string; surf: SurfaceName; cap: string }> = {
  tennoji: { color: "#d39a63", surf: "plank", cap: oak },
  hommachi: { color: "#e3a48c", surf: "brick", cap: "#f3e4cc" },
  awaza: { color: "#8fcfb8", surf: "tile", cap: "#f3efe2" },
};

export function RailSetting({
  kind,
  night = false,
  arrival = false,
  station = "hommachi",
  wet = false,
}: {
  kind: Station;
  night?: boolean;
  arrival?: boolean;
  /** ホームの 駅（こしの 板の 色が 変わる）。 */
  station?: string;
  /** 雨の 日の ぬれた 床。 */
  wet?: boolean;
}) {
  const [w, d] = spans[kind];
  const floor = useCallback<PaintFloor>(
    (ctx) => stationFloor(ctx, kind, night, wet),
    [kind, night, wet],
  );
  const rail = kind === "transfer" || kind === "platform";
  const plan = !rail
    ? hallPlan(
        2 * w,
        2 * d,
        kind === "kyoto" ? KYOTO_WALL : 3.4,
        kind === "kyoto" ? "glass" : "wood",
      )
    : night
      ? PLATFORM_PLAN.night
      : PLATFORM_PLAN.day;
  const band =
    kind === "kyoto"
      ? "#cf9f6c"
      : (LINE[kind === "awaza" || (rail && station === "awaza") ? "C" : "M"]?.color ?? "#e5171f");
  const posts = useMemo<Posts>(
    () => ({
      list: POSTS[kind],
      half: rail ? 0.31 : 0.35,
      band,
      color: night ? "#c9b3a6" : "#efe9e0",
    }),
    [kind, rail, band, night],
  );
  const design = useCallback(
    (low: boolean) => {
      const p: Parts = [];
      stoneJoints(p, kind, night);
      if (!rail) {
        hallTrim(p, kind, low);
        return p;
      }
      const waist = WAIST[station] ?? WAIST.hommachi!;
      // ホーム幅・駅の色・既存の柱が透ける仕組みはそのまま。柱には飾りを重ねない。
      for (const s of sides) {
        const x = s * (s < 0 && (arrival || kind === "transfer") ? 4.05 : 7.6);
        p.push(
          box(0.05, 0.62, 44, waist.color, { pos: [x - s * 0.026, 0.4, 0], surf: waist.surf }),
          b(x - s * 0.05, 0.73, 0, 0.09, 0.05, 44, waist.cap),
          // 上の 帯（夜は 紺。電球色の 明かりが 引き立つ）
          box(0.09, 0.43, 44, night ? "#3c4c86" : "#fff6e6", {
            pos: [x - s * 0.028, 3.36, 0],
            surf: null,
          }),
          b(x - s * 0.06, 3.14, 0, 0.12, 0.05, 44, waist.cap),
        );
      }
      return p;
    },
    [kind, rail, night, arrival, station],
  );
  return (
    <>
      <PolishedFloor
        y={0.0055}
        extent={[-w, -d, w, d]}
        draw={floor}
        plan={plan}
        posts={posts}
        polish={rail ? (night ? NIGHT_POLISH : undefined) : HALL_POLISH}
      />
      <Detail make={design} />
      {HALL_GLOW[kind] && <Lit make={HALL_GLOW[kind]} />}
      {kind === "awaza" && <ArtQuads name="passage-view" items={AWAZA_VIEW} />}
      {kind === "kyoto" && (
        <>
          <ArtQuads name="platform-light" items={KYOTO_LIGHT} />
          <ArtQuads name="posters-japan" grid={JAPAN_GRID} items={KYOTO_POSTERS} />
        </>
      )}
    </>
  );
}

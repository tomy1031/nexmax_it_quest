import { ArtQuads, type ArtItem } from "@/factory/art";
import { box, paint, shade as tint } from "@/factory/kit";
import type { SurfaceName } from "@/factory/surface-atlas";
import { JAPAN_GRID } from "@/factory/subway-parts";
import * as THREE from "three";
import { Detail, Surface } from "./surfaces";
import { useCallback } from "react";
import { b, pool, terrazzo, type Parts, type PaintFloor } from "./drawing";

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
    ? "#dcc7ac"
    : kind === "kyoto"
      ? "#ecd8c3"
      : kind === "awaza"
        ? "#f0e5d3"
        : kind === "tennoji"
          ? "#f0e4d1"
          : "#e6dccb";
/** 天王寺の ホームへ 下りる 階段の 穴。 */
const HOLE = { x0: -6.42, x1: -3.58, z0: 4.58 };

function stationFloor(ctx: CanvasRenderingContext2D, kind: Station, night: boolean, wet: boolean) {
  const [w, d] = spans[kind],
    rail = kind === "platform" || kind === "transfer";
  terrazzo(ctx, w, d, stone(kind, night), 0);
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
  // 天井の 明かりの 下の、やわらかい 光
  for (let x = rail ? 1.6 : 2; x < w; x += 3.4)
    for (const side of sides)
      for (let z = -d + 1.2; z < d; z += 3)
        pool(ctx, side * x, z, 1.3, 1.5, night ? "#ffd99290" : "#fffaee7a");
  for (const dir of sides) {
    pool(ctx, dir * w, 0, rail ? 0.5 : 0.9, 2 * d, "#8a6a4c40");
    pool(ctx, 0, dir * d, 2 * w, 1.1, "#8a6a4c38");
  }
  // 雨の 日: 階段の 下と 人の 通る 所が、かさの 水で ぬれて いる
  if (wet) {
    const drop = (x: number, z: number, r: number, k: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, z, r * k, r * 0.62, 0.3, 0, Math.PI * 2);
      ctx.ellipse(x + r * 0.9, z + r * 0.28, r * 0.55, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    for (let i = 0; i < 9; i++) {
      const z = 17.6 - i * 1.55;
      const x = Math.sin(i * 2.4) * 1.5;
      const r = 0.2 + ((i * 5) % 4) * 0.07;
      drop(x, z, r, 1.3, "#8d9ba04d");
      drop(x - 0.02, z - 0.02, r * 0.86, 1.3, "#dfeef366");
    }
    // 入口から 続く 水の しずく
    ctx.fillStyle = "#8d9ba04d";
    for (let i = 0; i < 90; i++)
      ctx.fillRect(Math.sin(i * 5.1) * 2, 18.4 - ((i * 1.71) % 15), 0.035, 0.035);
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
  const c = tint(stone(kind, night), 0.84);
  const strip = (x0: number, x1: number, z0: number, z1: number) =>
    p.push(
      paint(new THREE.PlaneGeometry(x1 - x0, z1 - z0), c)
        .rotateX(-Math.PI / 2)
        .translate((x0 + x1) / 2, 0.0078, (z0 + z1) / 2),
    );
  const e = 0.007;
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
  const [w, d] = spans[kind];
  const kyoto = kind === "kyoto";
  // 明るい 天井。京都だけ ひのきの 格子。中央の表示板・運賃表の前には何も置かない。
  p.push(
    box(2 * w, 0.018, 2 * d, kyoto ? "#e3bd8e" : "#fffaf0", {
      pos: [0, 3.334, 0],
      surf: kyoto ? "wood" : "ceiling",
    }),
  );
  if (kyoto)
    for (let x = -w + 0.2; x < w; x += low ? 0.64 : 0.42)
      p.push(b(x, 3.292, 0, 0.09, 0.075, 2 * d, hinoki));
  for (let z = -d + 0.5; z < d; z += 2.2)
    for (let x = -w + 1.1; x < w; x += 3.3)
      p.push(
        b(x, 3.262, z, 0.3, 0.07, 1.62, kyoto ? oak : silver),
        // 下から 見える 面は 明るい 電球色（下向きの 面は 暗く なるので、少し こい 白で 補う）
        b(x, 3.222, z, 0.22, 0.02, 1.54, "#fffdf4"),
      );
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
  } else {
    // 天王寺の駅図と券売機は元の位置を保つ。入口と地図横の余白への行灯・格子。
    for (const x of [-11.3, -9.52, -5.57, 5.85]) {
      p.push(box(1.42, 2.4, 0.04, "#fff0cc", { pos: [x, 1.9, -7.96], surf: "plaster" }));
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
  const design = useCallback(
    (low: boolean) => {
      const p: Parts = [];
      stoneJoints(p, kind, night);
      if (kind !== "transfer" && kind !== "platform") {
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
          b(s * 1.36, 3.459, 0, 0.12, 0.1, 44, hinoki),
        );
      }
      // 中央の あかり天井（木の 格子）
      p.push(b(0, 3.46, 0, 2.62, 0.06, 43.99, night ? "#ffe9bd" : "#fffbee"));
      for (let z = -21.5; z < 22; z += 1) p.push(b(0, 3.42, z, 2.6, 0.05, 0.05, hinoki));
      for (const x of [-0.65, 0.65]) p.push(b(x, 3.418, 0, 0.05, 0.05, 44, hinoki));
      return p;
    },
    [kind, night, arrival, station],
  );
  return (
    <>
      <Surface y={0.0055} extent={[-w, -d, w, d]} draw={floor} />
      <Detail make={design} />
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

import { Falling, Halos, SunRays, type Halo, type Ray } from "@/factory/atmosphere";
import { FloorLights, type FloorLight } from "@/factory/wood-texture";

/**
 * 自分の 家（同じ 間取りの 空の 部屋も）の 光（docs/design/33_3Dの光と空気.md §4）。
 *
 * - 朝: 太陽は 窓の 右の 上。窓の 光が 床に 落ち、部屋の かげは すずしい 青むらさきに なる。
 * - 雨の 朝: 外は 青い はい色。まくらもとの 電気スタンドだけ あたたかい。
 * - 夜: 電気スタンドの オレンジ色と、窓からの 月明かり。
 * - 明かりを 消した あと: 月明かりだけ（黒く しない）。
 * 点の 光（pointLight）は 前と 同じ 数。
 */
export type HomeTime = "day" | "rain" | "night" | "off";

/** 窓（x −1.1〜0.5・y 1.0〜2.1・z −2.8）の 光が 床に 落ちる 所。太陽は 右の 上。 */
const pane = (color: string, strength: number, far = 0.62): FloorLight => ({
  kind: "pane",
  corners: [
    [-1.42, -1.62],
    [0.3, -1.62],
    [0.02, far],
    [-1.9, far],
  ],
  panes: [2, 2],
  color,
  strength,
});

/** まくらもとの 電気スタンド。 */
const LAMP: [number, number, number] = [-1.55, 0.79, -2.56];

const FLOOR: Record<HomeTime, FloorLight[]> = {
  day: [
    pane("#ffe6b4", 0.62),
    // ろうかの おくの 明るさ
    { kind: "round", at: [1.25, -1.2], r: [0.9, 1.7], color: "#ffe2b0", strength: 0.16 },
  ],
  rain: [
    pane("#c4dcff", 0.42, 0.3),
    { kind: "round", at: [-1.35, -1.85], r: [1.75, 1.6], color: "#ffb055", strength: 0.8 },
  ],
  night: [
    // 青い 光を 強く すると、木の 床が ももいろに 見える
    pane("#8fb4ff", 0.15, 0.3),
    { kind: "round", at: [-1.2, -1.75], r: [1.9, 1.7], color: "#ffb04f", strength: 0.5 },
    // 台所の 小さい 明かり
    { kind: "round", at: [1.35, 0.7], r: [0.8, 1.3], color: "#ffc988", strength: 0.24 },
  ],
  off: [pane("#a9bcff", 0.55, 0.5)],
};

const GLOW: Record<HomeTime, { at: Halo[]; strength: number } | null> = {
  day: { at: [[-0.3, 1.85, -2.6, 1.15, "#fff0c4"]], strength: 0.2 },
  rain: {
    at: [
      [...LAMP, 0.95, "#ffbf6b"],
      [LAMP[0], LAMP[1] + 0.25, LAMP[2], 1.7, "#ff9d3c"],
    ],
    strength: 0.85,
  },
  night: {
    at: [
      [...LAMP, 1.05, "#ffb861"],
      [-0.3, 1.6, -2.6, 0.95, "#8fa4ff"],
    ],
    strength: 0.75,
  },
  off: { at: [[-0.3, 1.6, -2.6, 1.1, "#8fa4ff"]], strength: 0.4 },
};

const RAYS: Ray[] = [
  { from: [0.12, 2.05, -2.72], to: [-0.16, 0, 0.3], width: 0.62 },
  { from: [-0.66, 2.05, -2.72], to: [-1.3, 0, 0.3], width: 0.62 },
];

export function HomeLight({ time, empty = false }: { time: HomeTime; empty?: boolean }) {
  const glow = GLOW[time];
  return (
    <>
      {time === "day" && (
        <>
          <hemisphereLight args={["#fdf6f2", "#f8dcbc", 1.78]} />
          <directionalLight position={[2.9, 6, -2.5]} intensity={2.35} color="#ffe8c6" />
          <pointLight position={[0, 2.5, 0]} intensity={5.2} distance={10.5} color="#ffeed6" />
          <ambientLight intensity={0.34} color="#fbf0ea" />
        </>
      )}
      {time === "rain" && (
        <>
          <hemisphereLight args={["#e2ecff", "#ecd6c0", 2.3]} />
          <directionalLight position={[1.2, 6, -3.4]} intensity={1.5} color="#e6eeff" />
          <ambientLight intensity={0.6} color="#f8efe8" />
        </>
      )}
      {time === "night" && (
        <>
          <hemisphereLight args={["#ece4ea", "#dcb08c", 1.5]} />
          <directionalLight position={[1.8, 6, -2.6]} intensity={0.8} color="#d2d6ff" />
          <pointLight position={[-1.3, 1.5, -1.9]} intensity={8.5} distance={8.5} color="#ffb568" />
          <ambientLight intensity={0.5} color="#ffe0c0" />
        </>
      )}
      {time === "off" && (
        <>
          <hemisphereLight args={["#aab8f0", "#5a5f8f", 1.05]} />
          <directionalLight position={[1.6, 4, -3]} intensity={0.75} color="#c7d2ff" />
          <ambientLight intensity={0.28} color="#b9c2f2" />
        </>
      )}
      <FloorLights at={empty ? EMPTY : FLOOR[time]} />
      {glow && <Halos at={glow.at} strength={glow.strength} />}
      {time === "day" && (
        <>
          <SunRays rays={RAYS} strength={0.3} slats={2} />
          <Falling
            kind="dust"
            center={[-0.7, 0.15, -1.2]}
            box={[1.9, 1.7, 2.6]}
            count={26}
            opacity={0.8}
          />
        </>
      )}
    </>
  );
}

/** 家具の ない 部屋は、光が もっと おくまで とどく。 */
const EMPTY: FloorLight[] = [
  {
    kind: "pane",
    corners: [
      [-1.5, -2.05],
      [0.34, -2.05],
      [0.1, 0.85],
      [-2.25, 0.85],
    ],
    panes: [2, 2],
    color: "#ffe6b4",
    strength: 0.66,
  },
];

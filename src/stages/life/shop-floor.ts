import * as THREE from "three";

const rooms = {
  bank: [14, 10],
  ward: [14, 10],
  clinic: [14, 13.8],
  pharmacy: [10, 8],
  market: [12, 9],
  konbini: [10, 8],
  sample: [8, 7],
  lunch: [8, 7],
  izakaya: [10, 8],
} as const;
export type Interior = keyof typeof rooms;
type Footprint = [x: number, z: number, width: number, depth: number];
const shadows: Record<Interior, Footprint[]> = {
  bank: [
    [2.3, 2.5, 0.72, 0.48],
    [-2.55, -3.55, 9, 0.8],
    [4.75, -4.5, 3.75, 0.84],
    [-6.55, 1.9, 0.6, 3.4],
  ],
  ward: [
    [2.4, 2.6, 1.35, 0.45],
    [0, -3.55, 13.8, 0.82],
    [6, 2.5, 0.7, 1.7],
    [-6.55, 1.9, 0.6, 3.4],
  ],
  clinic: [
    [1.6, 6, 1.45, 0.43],
    [4.45, 0.55, 5.12, 0.74],
    [3.1, 4.45, 0.5, 0.5],
  ],
  pharmacy: [
    [2.6, -2.6, 3.3, 0.63],
    [-1.4, 0.02, 0.97, 3.24],
    [4.7, 0.5, 0.66, 3.28],
    [1, 2.3, 1, 0.65],
    [-2.65, -3.8, 4.4, 0.5],
  ],
  konbini: [
    [-1.7, -0.34, 0.98, 3.8],
    [0.5, -0.34, 0.98, 3.8],
    [3.5, -0.65, 0.69, 3.94],
    [-0.58, -3.65, 7.4, 0.79],
    [-4.6, -1.4, 0.8, 3.9],
  ],
  market: [
    [5.35, 0.9, 1.3, 2.28],
    [2.75, 2, 0.5, 0.39],
    [-2.7, -0.82, 0.96, 3.21],
    [0.3, -0.82, 0.96, 3.21],
    [0, -4.2, 11.3, 0.78],
    [-0.5, 2.9, 0.72, 1.5],
  ],
  sample: [
    [3.6, 0.7, 0.79, 2.84],
    [0, -0.6, 1.2, 1.25],
    [-3.52, 0.7, 0.8, 2.1],
  ],
  lunch: [
    [-0.1, -3.08, 3.68, 0.89],
    [0, -0.6, 1.12, 1.13],
    [-2.9, 2.5, 1.9, 0.87],
    [2.9, -2.25, 1.3, 0.85],
  ],
  izakaya: [
    [2.9, -2.4, 4.1, 0.9],
    [-1.3, -0.6, 1.32, 3.65],
    [-4.3, -1, 1.1, 2.6],
  ],
};

// 床材と建具の接地影、窓の光を一度だけ合成。動く登場人物の影は焼き込まない。
export function floorFinish(kind: Interior) {
  const [width, depth] = rooms[kind],
    z = kind === "clinic" ? 1.9 : 0;
  const canvas = document.createElement("canvas");
  const ppm = 80;
  canvas.width = Math.round(width * ppm);
  canvas.height = Math.round(depth * ppm);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(ppm, ppm);
  ctx.translate(width / 2, depth / 2 - z);
  const fill = (x: number, y: number, w: number, d: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, d);
  };
  const spot = (x: number, y: number, w: number, d: number, c: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, d);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, c);
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  // うすい 四角の 光（天井の 明かりの うつりこみ・窓の 日だまり）。ふちを ぼかす
  const sheen = (x: number, y: number, w: number, d: number, alpha: number) => {
    for (let i = 0; i < 6; i++) {
      const g = i * 0.05;
      ctx.fillStyle = `rgba(255,252,240,${alpha / 6})`;
      ctx.beginPath();
      ctx.roundRect(x - w / 2 + g, y - d / 2 + g, w - g * 2, d - g * 2, 0.08);
      ctx.fill();
    }
  };
  const woody = kind === "izakaya";
  const civic = kind === "ward" || kind === "bank";
  const top = -depth / 2 + z;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (woody) {
    fill(-width / 2, top, width, depth, "#3c222188");
    const step = 0.21;
    for (let row = 0; row < depth / step; row++) {
      const y = top + step * row;
      for (let k = -1; k < width; k++) {
        const x = k - width / 2 + ((row * 0.337) % 1);
        fill(
          x + 0.006,
          y + 0.006,
          0.99,
          0.197,
          ["#b57043c8", "#a36238b8", "#ab6a40cc", "#c98350b8"][(row * 7 + k + 4) % 4]!,
        );
        for (let i = 0; i < 5; i++)
          fill(x + 0.075 * i, y + 0.035 * i + 0.012, 0.6, 0.009, "#f3ab7739");
      }
    }
  } else if (kind !== "lunch") {
    // みがいた 石の タイル。1まいは 足 2つ分くらい（大きいと 体育館に 見える）
    const sample = kind === "sample";
    const step = sample ? 0.4 : civic ? 0.6 : 0.5;
    const cols = Math.ceil(width / step);
    const tones = ["#fffaf03a", "#ead9bd26", "#f7ecd630", "#efe0c824"];
    for (let row = 0; row < depth / step; row++)
      for (let k = 0; k < cols; k++) {
        const x = -width / 2 + k * step;
        const y = top + row * step;
        const tone = sample
          ? (row + k) % 2
            ? "#a9d9bcb4"
            : "#fff6e6b0"
          : tones[Math.floor(rnd() * 4)]!;
        fill(x, y, step, step, tone);
        fill(x, y, step, 0.01, "#a58c6c42");
        fill(x, y, 0.01, step, "#a58c6c42");
        fill(x + 0.012, y + 0.012, step - 0.02, 0.012, "#fffdf55c");
        // 石の つぶ
        for (let i = 0; i < 7; i++)
          fill(
            x + 0.03 + rnd() * (step - 0.07),
            y + 0.03 + rnd() * (step - 0.07),
            0.016 + rnd() * 0.02,
            0.016 + rnd() * 0.016,
            ["#c7a98a50", "#ffffff80", "#a9a29a42", "#d9b48a50"][i % 4]!,
          );
      }
  }
  // カーペットに石目の継ぎ目が乗らないようにする。
  if (civic) {
    const w = kind === "bank" ? 7.35 : 7.65;
    const x = kind === "bank" ? -2 : -1.5;
    ctx.clearRect(x - w / 2, -0.99, w, 3.78);
    // 入口の マットも 同じ
    ctx.clearRect(3.7, 3.85, 1.8, 1.0);
  }
  if (civic || kind === "clinic" || kind === "lunch") {
    ctx.save();
    if (civic) {
      ctx.translate(-5, 4.4);
      ctx.transform(1, -0.54, 0, 1, 0, 0);
    } else if (kind === "lunch") {
      ctx.translate(-4, -2.3);
      ctx.transform(1, 0.48, 0, 1, 0, 0);
    } else {
      ctx.translate(-2.4, 5);
      ctx.transform(1, 0, 0.57, 1, 0, 0);
    }
    // 窓 2つ分の 日だまり（わくの 十字の かげが 入る）
    for (const i of [0, 1])
      for (const k of [0, 1])
        for (const j of [0, 1]) sheen(0.7 + i * 2.7 + k * 0.84, 0.5 + j * 0.86, 0.78, 0.8, 0.26);
    ctx.restore();
  }
  if (woody) {
    for (const x of [1.3, 2.45, 3.6, 4.5]) spot(x, -1.86, 0.85, 1.55, "#ffe3a04c");
    spot(0.28, 2.3, 2.35, 2.65, "#ffb95c40");
  }
  // 天井の 明かりの うつりこみ（場面の 明かりと 同じ 列）
  if (kind === "market") {
    for (const y of [-1, 1, 3]) for (const x of [-4.2, -1.4, 1.4, 4.2]) sheen(x, y, 1.7, 0.4, 0.3);
  } else if (kind === "konbini") {
    for (const y of [-2.6, -0.7, 1.2, 3])
      for (const x of [-3.6, -1.2, 1.2]) sheen(x, y, 1.5, 0.4, 0.3);
  } else if (kind === "pharmacy") {
    for (const y of [-2.2, 0, 2.5]) for (const x of [-3, 0, 3]) sheen(x, y, 1.6, 0.4, 0.3);
  }
  const shade = ([x, y, w, d]: Footprint) => {
    ctx.save();
    ctx.shadowBlur = 0.17 * ppm;
    ctx.shadowColor = "#32131ab0";
    fill(x - w / 2, y - d / 2, w, d, "#3a272438");
    ctx.restore();
    spot(x, y, w * 0.68 + 0.2, d * 0.68 + 0.2, "#4b262b55");
  };
  for (const f of shadows[kind]) shade(f);
  if (civic || kind === "clinic") {
    const xs = kind === "clinic" ? [-4.7, -1.5] : [-3.6, kind === "bank" ? -0.4 : 0.6];
    for (const x of xs)
      for (const y of kind === "clinic" ? [1.5, 3] : [-0.4, 0.9, 2.2]) shade([x, y, 2.51, 0.49]);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, width, depth, z };
}

/** 小さい 店の 床の 絵: 山の 形に 組んだ 木（bakery）・長い 木の 板（plank）・つやの ある 白い タイル（tile）。 */
export type SmallFloor = "bakery" | "plank" | "tile";

/** 小さい 店の 床（下の 床が 受ける 光を 生かす ように、少し すける 絵）。 */
export function smallFloor(kind: SmallFloor, width: number, depth: number): THREE.CanvasTexture {
  const ppm = 96;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * ppm);
  canvas.height = Math.round(depth * ppm);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(ppm, ppm);
  let seed = 23;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (kind === "tile") {
    // 白と うすい さくら色の 市松
    const tones = ["#fffaf0a8", "#fdf1e2a8", "#f6bfcbb0", "#f8c9d3b0"];
    for (let x = 0; x < width; x += 0.5)
      for (let y = 0; y < depth; y += 0.5) {
        ctx.fillStyle = tones[(Math.round((x + y) * 2) % 2) * 2 + (rnd() < 0.5 ? 0 : 1)]!;
        ctx.fillRect(x, y, 0.5, 0.5);
        for (let k = 0; k < 16; k += 1) {
          ctx.fillStyle = ["#c9a98a40", "#ffffff66", "#e79fb140"][k % 3]!;
          ctx.fillRect(x + rnd() * 0.49, y + rnd() * 0.49, 0.012, 0.01);
        }
        ctx.fillStyle = "#b9987a4d";
        ctx.fillRect(x, y, 0.5, 0.009);
        ctx.fillRect(x, y, 0.009, 0.5);
        ctx.fillStyle = "#ffffff80";
        ctx.fillRect(x + 0.012, y + 0.011, 0.476, 0.007);
      }
  } else {
    /** 板 1まい（左上が 0,0。木目と、明るい ふち・暗い すき間）。 */
    const board = (long: number, wide: number, tones: readonly string[]) => {
      ctx.fillStyle = "#6b3f1e99";
      ctx.fillRect(0, 0, long, wide);
      ctx.fillStyle = tones[Math.floor(rnd() * tones.length)]!;
      ctx.fillRect(0.004, 0.004, long - 0.008, wide - 0.008);
      for (let k = 0; k < 7; k += 1) {
        ctx.fillStyle = k % 2 ? "#8a552422" : "#ffe3b02e";
        ctx.fillRect(rnd() * long * 0.4, rnd() * wide, long * (0.3 + rnd() * 0.3), 0.005);
      }
      ctx.fillStyle = "#fff0cc55";
      ctx.fillRect(0.006, 0.006, long - 0.012, 0.006);
    };
    if (kind === "bakery") {
      const tones = ["#d9a066e0", "#cd8f54e0", "#e2ad74e0", "#c48449e0", "#dba56ce0"];
      const wide = 0.11;
      const long = wide * 5;
      const step = wide * Math.SQRT2;
      for (let c = -1; c < width / (long * Math.SQRT2) + 1; c += 1)
        for (let r = -6; r < depth / step + 6; r += 1)
          for (const s of [0, 1]) {
            ctx.save();
            ctx.translate(
              c * long * Math.SQRT2 + (s ? long * Math.SQRT1_2 : 0),
              r * step + (s ? long * Math.SQRT1_2 : 0),
            );
            ctx.rotate(s ? -Math.PI / 4 : Math.PI / 4);
            if (s) ctx.translate(-wide, 0);
            board(long + (s ? wide : 0), wide, tones);
            ctx.restore();
          }
    } else {
      const tones = ["#e8c08cd8", "#dfb27ad8", "#efcc9cd8", "#e4b983d8"];
      for (let row = 0; row < depth / 0.18; row += 1)
        for (let x = -((row * 0.61) % 1.4); x < width; x += 1.4) {
          ctx.save();
          ctx.translate(x, row * 0.18);
          board(1.4, 0.18, tones);
          ctx.restore();
        }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

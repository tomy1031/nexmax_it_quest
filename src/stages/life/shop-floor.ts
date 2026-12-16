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
  const ppm = 64;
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
  const woody = kind === "izakaya";
  const civic = kind === "ward" || kind === "bank";
  const top = -depth / 2 + z;
  if (kind !== "lunch") {
    fill(-width / 2, top, width, depth, woody ? "#3c222188" : "#b9916044");
    const step = woody ? 0.21 : 1;
    for (let row = 0; row < depth / step; row++) {
      const y = top + step * row;
      for (let k = -1; k < width; k++) {
        const x = k - width / 2 + (woody ? (row * 0.337) % 1 : 0);
        if (woody) {
          fill(
            x + 0.006,
            y + 0.006,
            0.99,
            0.197,
            ["#9e583dbb", "#884125a8", "#8f5036cc", "#bf7042b5"][(row * 7 + k + 4) % 4]!,
          );
          for (let i = 0; i < 5; i++)
            fill(x + 0.075 * i, y + 0.035 * i + 0.012, 0.6, 0.009, "#f3ab7739");
        } else {
          fill(x + 0.006, y + 0.006, 0.99, 0.99, kind === "sample" ? "#fff2dd20" : "#ffeed252");
          fill(x, y, 1, 0.012, "#73553844");
          fill(x, y, 0.012, 1, "#73553844");
          if (kind === "sample") {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.PI / 4);
            fill(-0.035, -0.035, 0.07, 0.07, "#704737");
            ctx.restore();
          }
        }
      }
    }
  }
  // カーペットに石目の継ぎ目が乗らないようにする。
  if (civic) {
    const w = kind === "bank" ? 7.35 : 7.65;
    const x = kind === "bank" ? -2 : -1.5;
    ctx.clearRect(x - w / 2, -0.99, w, 3.78);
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
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++) fill(i * 1.29, j * 0.77, 1.21, 0.718, "#ffdf984a");
    ctx.restore();
  }
  if (woody) {
    for (const x of [1.3, 2.45, 3.6, 4.5]) spot(x, -1.86, 0.85, 1.55, "#ffaf476e");
    spot(0.28, 2.3, 2.35, 2.65, "#ffa62655");
  }
  if (kind === "market" || kind === "pharmacy" || kind === "konbini") {
    for (const x of [-3.2, -0.35, 2.6])
      for (const y of [-2.6, 0.1, 2.6]) spot(x, y, 1.4, 1.1, "#fff9d591");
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

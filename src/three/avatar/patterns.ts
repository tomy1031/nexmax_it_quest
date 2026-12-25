import type { Material } from "three";
import type { TopPattern } from "@/lib/store";
import { printMaterial, type Ink } from "@/three/avatar/materials";

/**
 * 上着の もよう（topPattern）。1ます（256×256・上下左右に くり返す・約 10cm）に 2つ目の 色で 描く。
 * ぬらない 所は 服の 色が 見える。描く 回数は ふえない（もようの 所だけ 材質が かわる）。
 */
type Pen = CanvasRenderingContext2D;
const TURN = Math.PI * 2;

/** 端で 切れても つながる ように、まわりの 8ますにも 描く。 */
export function everywhere(
  g: Pen,
  S: number,
  x: number,
  y: number,
  turn: number,
  size: number,
  draw: () => void,
) {
  for (const dx of [-S, 0, S])
    for (const dy of [-S, 0, S]) {
      g.save();
      g.translate(x + dx, y + dy);
      g.rotate(turn);
      g.scale(size, size);
      draw();
      g.restore();
    }
}
/** ふちの 丸い 形を ぬる（同じ 色の 線で かどを 丸める）。 */
const blob = (g: Pen, fat: number, path: () => void) => {
  g.lineJoin = "round";
  g.lineWidth = fat;
  g.beginPath();
  path();
  g.closePath();
  g.stroke();
  g.fill();
};
const ink = (g: Pen, color: string, alpha = 1) => {
  g.fillStyle = g.strokeStyle = color;
  g.globalAlpha = alpha;
};
/** 布目: ななめの 細い 線（織物の 帯の 上だけ うすく）。 */
const weave = (g: Pen, S: number, color: string, alpha: number) => {
  ink(g, color, alpha);
  g.lineWidth = 2;
  g.beginPath();
  for (let i = -S; i < S; i += 8) {
    g.moveTo(i, S);
    g.lineTo(i + S, 0);
  }
  g.stroke();
};

/** たての 細い しま。 */
const stripe: Ink = (g, S, c) => {
  ink(g, c);
  for (let i = 0; i < 4; i += 1) g.fillRect((S * i) / 4 + S * 0.08, 0, S * 0.085, S);
};
/** よこの しま。 */
const border: Ink = (g, S, c) => {
  ink(g, c);
  for (const y of [0, S / 2]) g.fillRect(0, y + S * 0.13, S, S * 0.23);
};
/** ギンガム（重なる 所が こい）。 */
const check: Ink = (g, S, c, base) => {
  ink(g, c, 0.55);
  g.fillRect(0, 0, S / 2, S);
  g.fillRect(0, 0, S, S / 2);
  weave(g, S, base, 0.12);
};
/** タータン: 太い 帯・中の 帯・細い 線の 3段を、たてと よこに。 */
const tartan: Ink = (g, S, c, base) => {
  const bands: [number, number, string, number][] = [
    [0.04, 0.34, c, 0.62],
    [0.125, 0.05, base, 0.75],
    [0.245, 0.05, base, 0.75],
    [0.56, 0.075, c, 0.72],
    [0.77, 0.075, c, 0.72],
    [0.6825, 0.03, "#fff4dc", 0.85],
  ];
  for (const [at, w, color, alpha] of bands) {
    ink(g, color, alpha);
    g.fillRect(at * S, 0, w * S, S);
    g.fillRect(0, at * S, S, w * S);
  }
  weave(g, S, base, 0.16);
};
/** 水玉（ななめに ならぶ）。 */
const dot: Ink = (g, S, c) => {
  ink(g, c);
  for (const [x, y] of [
    [0.25, 0.25],
    [0.75, 0.75],
  ] as const) {
    g.beginPath();
    g.arc(x * S, y * S, S * 0.15, 0, TURN);
    g.fill();
  }
};

/** ちらばる 絵: [横, たて, かたむき, 大きさ]（0〜1）。 */
type Spot = [number, number, number, number];
const scatter = (g: Pen, S: number, spots: Spot[], draw: (i: number) => void) =>
  spots.forEach(([x, y, turn, size], i) =>
    everywhere(g, S, x * S, y * S, turn, size * S, () => draw(i)),
  );

/** 角の 丸い 星（大きさ 1 = 半径）。 */
export const starPath = (g: Pen, R = 0.86, r = 0.44) => {
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * TURN;
    const k = i % 2 ? r : R;
    g.lineTo(Math.sin(a) * k, -Math.cos(a) * k);
  }
};
/** 大小の 星と、小さい 点。 */
const star: Ink = (g, S, c) => {
  ink(g, c);
  scatter(
    g,
    S,
    [
      [0.23, 0.22, 0.15, 0.155],
      [0.74, 0.4, -0.25, 0.115],
      [0.33, 0.72, -0.1, 0.12],
      [0.85, 0.86, 0.3, 0.15],
    ],
    () => blob(g, 0.26, () => starPath(g)),
  );
  scatter(
    g,
    S,
    [
      [0.53, 0.12, 0, 0.026],
      [0.5, 0.52, 0, 0.032],
      [0.07, 0.5, 0, 0.026],
      [0.59, 0.72, 0, 0.026],
      [0.12, 0.92, 0, 0.03],
      [0.93, 0.13, 0, 0.032],
    ],
    () => {
      g.beginPath();
      g.arc(0, 0, 1, 0, TURN);
      g.fill();
    },
  );
};
/** 葉 1まい（根もとが 原点・先が 上）。まん中の すじは 地の 色で ぬく。 */
const leafPath = (g: Pen) => {
  g.moveTo(0, 0);
  g.bezierCurveTo(0.5, -0.24, 0.42, -0.78, 0, -1);
  g.bezierCurveTo(-0.42, -0.78, -0.5, -0.24, 0, 0);
};
const leafOne = (g: Pen, c: string, base: string, alpha = 1) => {
  ink(g, c, alpha);
  blob(g, 0.06, () => leafPath(g));
  ink(g, base, 0.7);
  g.lineCap = "round";
  g.lineWidth = 0.055;
  g.beginPath();
  g.moveTo(0, -0.08);
  g.lineTo(0, -0.74);
  g.stroke();
};
/** 花: 手がきの 6まいの 花びら・ぬいた まん中と、そえた 葉。 */
const flower: Ink = (g, S, c, base) => {
  const petals = (n: number, wob: number) => {
    for (let i = 0; i < n; i += 1) {
      g.save();
      g.rotate((i / n) * TURN + 0.06 * Math.sin(i * 2.7 + wob));
      g.beginPath();
      g.ellipse(0, -0.6, 0.27 + 0.025 * Math.sin(i * 1.9 + wob), 0.4, 0, 0, TURN);
      g.fill();
      g.restore();
    }
  };
  const big: Spot[] = [
    [0.26, 0.27, 0.1, 0.2],
    [0.76, 0.72, 0.5, 0.185],
    [0.77, 0.2, 0.3, 0.115],
    [0.25, 0.78, 0.2, 0.125],
  ];
  // 葉は 花の 下に
  scatter(
    g,
    S,
    [
      [0.34, 0.42, 2.5, 0.15],
      [0.4, 0.36, 1.7, 0.13],
      [0.62, 0.86, -2.4, 0.14],
      [0.6, 0.66, -1.1, 0.13],
      [0.86, 0.29, 2.4, 0.11],
      [0.13, 0.7, -0.9, 0.11],
    ],
    () => leafOne(g, c, base, 0.45),
  );
  scatter(g, S, big, (i) => {
    // 花の まわりを 地の 色で ふちどる（葉と くっつかない）
    ink(g, base);
    g.beginPath();
    g.arc(0, 0, 1.03, 0, TURN);
    g.fill();
    ink(g, c);
    petals(i < 2 ? 7 : 6, i);
    ink(g, base);
    g.beginPath();
    g.arc(0, 0, 0.27, 0, TURN);
    g.fill();
    ink(g, c, 0.75);
    g.beginPath();
    g.arc(0, 0, 0.13, 0, TURN);
    g.fill();
  });
};
/** はっぱ: 曲がった えだに、葉が 左右に ならぶ。 */
const leaf: Ink = (g, S, c, base) => {
  const sprig = (n: number) => {
    ink(g, c);
    g.lineCap = "round";
    g.lineWidth = 0.05;
    g.beginPath();
    g.moveTo(-0.1, 1);
    g.quadraticCurveTo(0.16, 0.1, 0.02, -0.62);
    g.stroke();
    for (let i = 0; i < n; i += 1) {
      const k = i / n;
      const [x, y] = [0.02 + 0.15 * Math.sin(k * 3), 0.62 - k * 1.12];
      for (const s of [-1, 1]) {
        g.save();
        g.translate(x, y);
        g.rotate(s * (1.02 - 0.22 * k));
        g.scale(0.62 - 0.12 * k, 0.62 - 0.12 * k);
        leafOne(g, c, base);
        g.restore();
      }
    }
    g.save();
    g.translate(0.02, -0.5);
    g.scale(0.55, 0.55);
    leafOne(g, c, base);
    g.restore();
  };
  scatter(
    g,
    S,
    [
      [0.27, 0.27, 0.42, 0.275],
      [0.75, 0.74, -0.5, 0.275],
    ],
    () => sprig(3),
  );
  scatter(
    g,
    S,
    [
      [0.8, 0.31, 1, 0.13],
      [0.2, 0.86, -0.9, 0.13],
    ],
    () => leafOne(g, c, base, 0.55),
  );
};
/** ひしがた: こい ひし形と うすい ひし形、細い 線の 交わり。 */
const argyle: Ink = (g, S, c, base) => {
  const diamond = (x: number, alpha: number) => {
    ink(g, c, alpha);
    for (const dx of [0, S])
      for (const dy of [-S / 2, S / 2]) {
        const [cx, cy] = [x + dx - S / 4, x < S / 2 ? S / 2 : S / 2 + dy];
        g.beginPath();
        g.moveTo(cx, cy - S / 2);
        g.lineTo(cx + S / 4, cy);
        g.lineTo(cx, cy + S / 2);
        g.lineTo(cx - S / 4, cy);
        g.fill();
        if (x < S / 2) break;
      }
  };
  diamond(S / 4 + 1e-3, 0.95);
  diamond((S * 3) / 4, 0.38);
  // ひし形の まん中を 通る 細い 線
  ink(g, base === "#ffffff" ? "#f3e2c0" : "#fff3dc", 0.95);
  g.lineWidth = S * 0.016;
  g.setLineDash([S * 0.05, S * 0.0318]);
  g.beginPath();
  for (const x of [-0.25, 0.25, 0.75, 1.25]) {
    g.moveTo((x - 0.5) * S, 0);
    g.lineTo((x + 0.0) * S, S);
    g.moveTo((x + 0.5) * S, 0);
    g.lineTo((x + 0.0) * S, S);
  }
  g.stroke();
  g.setLineDash([]);
};
/** なみ: 丸を かさねた 波（線の 太さが 少し ゆれる）。 */
const wave: Ink = (g, S, c, base) => {
  const R = S / 4;
  for (let row = -2; row <= 10; row += 1)
    for (let i = -1; i <= 3; i += 1) {
      const x = i * 2 * R + (row % 2 ? R : 0);
      const y = (row * R) / 2;
      ink(g, base);
      g.beginPath();
      g.arc(x, y, R * 1.02, 0, TURN);
      g.fill();
      ink(g, c);
      for (const [r, w] of [
        [0.93, 0.13],
        [0.67, 0.11],
        [0.42, 0.1],
        [0.13, 0.2],
      ] as const) {
        // 上が 太く、はしへ 細い 筆の 線
        g.beginPath();
        g.arc(x, y, R * (r + w / 2), 0, TURN);
        g.arc(x, y + R * 0.02, R * (r - w / 2), 0, TURN, true);
        g.fill();
      }
    }
};
/** さくら 1つ（大きさ 1 = 半径）。 */
const sakuraFlower = (g: Pen, c: string, base: string) => {
  for (let i = 0; i < 5; i += 1) {
    g.save();
    g.rotate((i / 5) * TURN);
    ink(g, c);
    blob(g, 0.07, () => {
      g.moveTo(0, -0.1);
      g.bezierCurveTo(0.46, -0.3, 0.42, -0.82, 0.17, -0.95);
      g.lineTo(0, -0.79);
      g.lineTo(-0.17, -0.95);
      g.bezierCurveTo(-0.42, -0.82, -0.46, -0.3, 0, -0.1);
    });
    ink(g, base, 0.85);
    g.lineCap = "round";
    g.lineWidth = 0.035;
    g.beginPath();
    g.moveTo(0, -0.12);
    g.lineTo(0, -0.38);
    g.stroke();
    g.beginPath();
    g.arc(0, -0.4, 0.05, 0, TURN);
    g.fill();
    g.restore();
  }
  // 花びらの さかいを 地の 色で 分ける
  ink(g, base);
  g.lineWidth = 0.035;
  g.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const a = ((i + 0.5) / 5) * TURN;
    g.moveTo(0, 0);
    g.lineTo(Math.sin(a) * 0.62, -Math.cos(a) * 0.62);
  }
  g.stroke();
};
/** さくら: 花が 大小と、ちった 花びら。 */
const sakura: Ink = (g, S, c, base) => {
  scatter(
    g,
    S,
    [
      [0.27, 0.27, 0.2, 0.205],
      [0.77, 0.7, -0.35, 0.19],
      [0.78, 0.19, 0.6, 0.115],
      [0.24, 0.8, -0.1, 0.13],
    ],
    () => sakuraFlower(g, c, base),
  );
  scatter(
    g,
    S,
    [
      [0.53, 0.44, 0.9, 0.085],
      [0.5, 0.9, -0.7, 0.085],
      [0.97, 0.43, 2.2, 0.075],
    ],
    () => {
      ink(g, c, 0.55);
      blob(g, 0.1, () => leafPath(g));
    },
  );
};

/** tile = 1ますの 大きさ（1 = 約 10cm。0.6・0.8・1.2 だと 胴と そでで 大きさが そろう）。 */
export const PATTERNS: Partial<Record<TopPattern, { ink: Ink; tile: number }>> = {
  stripe: { ink: stripe, tile: 0.8 },
  border: { ink: border, tile: 0.8 },
  check: { ink: check, tile: 0.6 },
  tartan: { ink: tartan, tile: 1.2 },
  dot: { ink: dot, tile: 0.6 },
  star: { ink: star, tile: 1.2 },
  flower: { ink: flower, tile: 1.2 },
  leaf: { ink: leaf, tile: 1.2 },
  argyle: { ink: argyle, tile: 0.8 },
  wave: { ink: wave, tile: 1.2 },
  sakura: { ink: sakura, tile: 1.2 },
};
export function patternMaterial(id: TopPattern, color: string, color2: string): Material | null {
  const p = PATTERNS[id];
  return p ? printMaterial(id, p.ink, color, color2, { tile: p.tile }) : null;
}

import { Detail, Surface } from "./surfaces";
import { useCallback } from "react";
import { b, pool, post, terrazzo, type Parts, type PaintFloor } from "./drawing";

type Station = "kyoto" | "tennoji" | "awaza" | "transfer" | "platform";
const sides = [-1, 1];
const bronze = "#865636",
  steel = "#657389",
  silver = "#cdd4d7",
  cream = "#fff0c4";

// 駅の実際の床形状。天王寺の階段一か所は床面を抜き、ホーム端の点字ブロックや乗車列・各路線の色は既存のまま。
const spans: Record<Station, [number, number]> = {
  kyoto: [9, 7],
  tennoji: [15, 8],
  awaza: [8, 8],
  transfer: [3.73, 22],
  platform: [3.73, 22],
};
function stationFloor(ctx: CanvasRenderingContext2D, kind: Station, night: boolean) {
  const [w, d] = spans[kind],
    rail = kind === "platform" || kind === "transfer",
    wood = kind === "kyoto";
  terrazzo(
    ctx,
    w,
    d,
    night ? "#9b99a9" : wood ? "#e5cfc1" : rail ? "#c8bdb4" : "#d8cfc5",
    rail ? 1 : 0.86,
  );
  for (let i = 1.62; i < w; i += 3.3)
    for (const side of sides) {
      const x = side * i;
      for (let z = -d; z < d; z += 3.3) {
        pool(ctx, x, z, 0.94, 3.8, night ? "#ffebbd5c" : "#fff3dd9a");
        pool(ctx, x, z, 0.2, 2.2, "#fffaf574");
      }
    }
  for (const dir of sides) {
    pool(ctx, dir * w, 0, rail ? 0.65 : 1.5, 2 * d, "#3b303967");
    pool(ctx, 0, dir * d, 2 * w, 2, "#604c504c");
  }
  const shade = (x: number, z: number) => pool(ctx, x, z, 1.35, 1.4, "#3b2b338a");
  if (rail) {
    for (const s of sides)
      for (const z of kind === "platform" ? [-18, -10, -2, 10, 18] : [-8, 0, 8]) shade(s * 2.55, z);
  } else if (wood) {
    for (const s of sides) {
      shade(s * 6.6, 2.4);
      pool(ctx, 4.6 * s, -5, 1.65, 1.75, "#30253d81");
      pool(ctx, s * 1.5, -6.5, 1.7, 2.5, "#ffd99dc9");
    }
    ctx.strokeStyle = "#86665186";
    ctx.lineWidth = 0.085;
    ctx.beginPath();
    ctx.arc(-3.6, 0, 3.25, 0, Math.PI * 2);
    ctx.stroke();
    pool(ctx, 2.75, -1.6, 1.3, 0.45, "#3c2c385b");
  } else if (kind === "tennoji") {
    for (const s of sides) {
      shade(s * 9, -2);
      shade(s * 9, 4);
    }
    shade(0, -3);
    pool(ctx, -11.8, -7, 1.2, 2.5, "#ffd996ae");
    pool(ctx, -7.3, -7.9, 3.7, 2.2, "#cc8c4b91");
    ctx.clearRect(-6.42, 4.58, 2.84, 3.42);
  } else {
    shade(-4, 3.2);
    shade(4, 4.6);
    shade(-4, -3.2);
  }
  for (const [cx, z] of gateCenters(kind)) {
    for (let i = -2; i <= 2; i++) pool(ctx, cx + i * 0.95, z, 0.45, 1.7, "#35283d8a");
  }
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

// 既存の読取面と改札扉には触れず、マットなステンレス外装、点検口、側面の細い継ぎ目だけを追加。
function gateSkins(p: Parts, kind: Station) {
  for (const [cx, z] of gateCenters(kind)) {
    for (let i = -2; i <= 2; i++) {
      const x = cx + i * 0.95;
      p.push(
        b(x, 0.075, z, 0.228, 0.14, 1.506, steel),
        b(x, 0.926, z, 0.228, 0.079, 1.509, "#607082"),
      );
      for (const s of sides) {
        p.push(
          b(x, 0.515, z + s * 0.757, 0.218, 0.736, 0.013, "#a3aec0"),
          b(x - 0.061, 0.5, z + s * 0.765, 0.027, 0.68, 0.007, "#dce4df"),
          b(x, 0.73, z + s * 0.767, 0.15, 0.096, 0.01, "#253c52"),
          b(x, 0.73, z + s * 0.773, 0.085, 0.033, 0.009, "#9eebd6"),
        );
      }
    }
  }
}

function hallTrim(p: Parts, kind: Station, low: boolean) {
  const [w, d] = spans[kind];
  const kyoto = kind === "kyoto";
  // 木格子の壁から連続する天井。中央の表示板・運賃表の前には何も置かない。
  const roof = kyoto ? "#a57553" : "#b0abb2";
  p.push(b(0, 3.334, 0, 2 * w, 0.018, 2 * d, roof));
  const step = kyoto ? (low ? 0.36 : 0.22) : 1.4;
  for (let x = -w + 0.18; x < w; x += step)
    p.push(b(x, 3.307, 0, kyoto ? 0.08 : 0.027, 0.052, 2 * d, kyoto ? "#d5a273" : "#888991"));
  for (let z = -d + 0.5; z < d; z += 2.2) {
    if (!kyoto) p.push(b(0, 3.305, z, 2 * w, 0.03, 0.032, "#81868e"));
    for (let x = -w + 1.1; x < w; x += 3.3) {
      p.push(
        b(x, 3.258, z, 0.28, 0.065, 1.62, kyoto ? bronze : steel),
        b(x, 3.219, z, 0.2, 0.018, 1.54, cream),
      );
    }
  }
  if (kyoto) {
    for (let x = -8.7; x < 8.9; x += low ? 0.36 : 0.21) {
      if (Math.abs(Math.abs(x) - 4.6) < 1.38) continue;
      p.push(
        b(x, 1.76, -6.92, 0.094, 3.1, 0.13, bronze),
        b(x - 0.022, 1.7, -6.846, 0.044, 3.04, 0.018, "#e3b17d"),
      );
    }
    for (const [x, w] of [
      [0, 6.3],
      [-7.48, 2.94],
      [7.48, 2.94],
    ] as const) {
      p.push(
        b(x, 0.11, -6.9, w, 0.21, 0.19, "#5b4642"),
        b(x, 0.24, -6.867, w, 0.057, 0.2, cream),
        b(x, 3.13, -6.86, w, 0.11, 0.2, cream),
      );
    }
    for (const s of sides) {
      const x = 4.6 * s;
      p.push(
        b(x, 1.55, -6.93, 2.65, 3.08, 0.07, "#372f38"),
        b(x, 2.21, -4.92, 2.85, 0.19, 0.22, bronze),
      );
      for (const k of sides)
        p.push(
          b(x + k * 1.28, 1.04, -4.83, 0.16, 2.04, 0.08, "#544953"),
          b(x + k * 1.2, 1.24, -5.95, 0.055, 0.06, 2.62, cream, [0.47, 0, 0]),
        );
      for (let i = 0; i < 8; i++)
        p.push(b(x, 0.2 * (i + 1) + 0.01, -4.92 - i * 0.26, 2.36, 0.026, 0.045, "#dbb683"));
    }
  } else if (kind === "awaza") {
    // 改札越しのガラス部分と縁。改札上の看板の外側のみ。
    for (let x = -2.4; x < 3; x += 1.28) {
      const z = -7.92;
      p.push(
        b(x, 1.64, z, 1.26, 3.07, 0.045, "#afcdd2"),
        b(x, 2.27, z + 0.026, 1.21, 0.7, 0.025, "#d3e8e5"),
        b(x - 0.625, 1.65, z + 0.05, 0.048, 3.2, 0.1, steel),
        b(x, 1.03, z + 0.069, 1.28, 0.085, 0.051, "#239576"),
        b(x, 2.88, z + 0.06, 1.2, 0.05, 0.06, cream),
      );
    }
    p.push(
      b(-4.95, 0.3, 0.14, 5.88, 0.55, 0.046, "#8395a2"),
      b(-4.95, 0.79, 0.14, 5.88, 0.46, 0.046, "#a7c7ca"),
      b(-4.95, 1.104, 0, 5.9, 0.035, 0.3, steel),
    );
    for (let x = -7.8; x < -2; x += 1.17) p.push(b(x, 0.57, 0.19, 0.036, 1.08, 0.045, silver));
    for (const x of [2.13, 4.76, 6.62, 7.74])
      p.push(b(x, 1.7, 0.135, 0.033, 3.25, 0.012, "#adb5be"));
    p.push(b(4.94, 0.115, 0.149, 5.85, 0.218, 0.05, steel));
  } else {
    // 天王寺の駅図と券売機は元の位置を保つ。入口と地図横の余白への行灯・格子。
    for (const x of [-11.3, -9.52, -5.57, 5.85]) {
      p.push(b(x, 1.91, -7.96, 1.42, 2.38, 0.04, "#ffe3b6"));
      for (let i = -4; i <= 4; i++)
        p.push(b(x + i * 0.158, 1.9, -7.898, 0.034, 2.43, 0.056, bronze));
      for (const y of [0.69, 1.02, 1.95, 3.08]) p.push(b(x, y, -7.87, 1.47, 0.045, 0.045, bronze));
      p.push(
        b(x, 3.14, -7.78, 1.5, 0.096, 0.35, bronze),
        b(x, 3.08, -7.71, 1.43, 0.038, 0.13, cream),
      );
    }
    for (let i = 0; i < 10; i++) {
      const x = -12 - i * 0.32 - 0.024;
      p.push(b(x, (i + 1) * 0.2 + 0.004, -6.8, 0.04, 0.015, 2.58, steel));
    }
  }
  gateSkins(p, kind);
}

export function RailSetting({
  kind,
  night = false,
  arrival = false,
}: {
  kind: Station;
  night?: boolean;
  arrival?: boolean;
}) {
  const [w, d] = spans[kind];
  const floor = useCallback<PaintFloor>((ctx) => stationFloor(ctx, kind, night), [kind, night]);
  const design = useCallback(
    (low: boolean) => {
      const p: Parts = [];
      if (kind !== "transfer" && kind !== "platform") {
        hallTrim(p, kind, low);
        return p;
      }
      // ホーム幅・駅の色・既存の柱が透ける仕組みはそのまま。柱には飾りを重ねない。
      for (const s of sides) {
        const x = s * (s < 0 && (arrival || kind === "transfer") ? 4.05 : 7.6);
        p.push(
          b(x - s * 0.026, 0.42, 0, 0.047, 0.58, 44, "#838994"),
          b(x - s * 0.055, 0.695, 0, 0.026, 0.045, 44, silver),
          b(x - s * 0.028, 3.23, 0, 0.09, 0.43, 44, "#a4a5ac"),
          b(s * 1.39, 3.459, 0, 0.108, 0.1, 44, steel),
          b(s * 1.29, 3.424, 0, 0.035, 0.03, 44, cream),
        );
        for (let z = -21; z < 22; z += 2.5) {
          p.push(
            b(x - s * 0.1, 3.075, z, 0.29, 0.038, 1.39, cream),
            b(x - s * 0.073, 0.405, z, 0.021, 0.52, 0.046, "#c8d0d4"),
          );
        }
      }
      p.push(b(0, 3.46, 0, 2.59, 0.06, 43.99, night ? "#ffe3b3" : "#fff7e0"));
      for (let z = -21.7; z < 22; z += 1.16) p.push(b(0, 3.416, z, 2.65, 0.043, 0.045, "#8f8d8c"));
      for (const x of [-0.66, 0, 0.66]) p.push(b(x, 3.42, 0, 0.027, 0.025, 44, "#959798"));
      return p;
    },
    [kind, night, arrival],
  );
  return (
    <>
      <Surface y={0.0055} extent={[-w, -d, w, d]} draw={floor} />
      <Detail make={design} />
    </>
  );
}

function carFloor(ctx: CanvasRenderingContext2D) {
  terrazzo(ctx, 1.32, 8, "#91919d", 0);
  for (const s of sides) {
    pool(ctx, s * 0.82, 0, 0.32, 14, "#2f283784");
    for (let z = -6; z <= 6; z += 4) pool(ctx, s * 0.43, z, 0.27, 3.8, "#fff0c995");
  }
}

// つり革の位置・動きと乗降ドアはそのままに、縫い目、荷棚、映り込みを加える。
export function CarFinish({ red, night }: { red: boolean; night: boolean }) {
  const design = useCallback(
    (low: boolean) => {
      const p: Parts = [];
      const seat = red ? "#de5958" : "#279d93",
        seam = red ? "#9a3438" : "#096150";
      for (const side of sides) {
        const x = (u: number) => side * u;
        p.push(
          b(x(0.49), 2.291, 0, 0.247, 0.035, 15.76, "#8f8983"),
          b(x(0.49), 2.262, 0, 0.207, 0.022, 15.76, night ? "#ffdda0" : "#fff8dc"),
        );
        for (let i = 0; i < 15; i++) p.push(b(x(0.49), 2.246, -7 + i, 0.235, 0.018, 0.021, steel));
        for (let i = 0; i < 4; i++) {
          const z = -5.4 + i * 4;
          // 線路側の窓。広告と優先席表示は窓より上。
          p.push(b(x(1.277), 1.45, z, 0.011, 0.742, 2.22, night ? "#162b45" : "#293951"));
          for (const k of sides) {
            p.push(
              b(x(1.259), 1.45, z + k * 1.113, 0.078, 0.83, 0.047, steel),
              b(x(1.239), 1.45 + k * 0.375, z, 0.035, 0.046, 2.24, silver),
            );
            p.push(b(x(1.244), 1.45, z + k * 1.077, 0.045, 0.74, 0.018, "#adc6d5"));
          }
          for (const [dy, dz, len, tint] of [
            [0.21, -0.21, 1.8, "#487b9b"],
            [0.228, -0.13, 0.85, "#92cfef"],
            [-0.125, 0.3, 1.9, "#745a63"],
            [-0.095, 0.5, 1.26, "#d99447"],
            [-0.08, 0.53, 0.76, "#ffe7b6"],
          ] as const)
            p.push(b(x(1.264), 1.45 + dy, z + dz, 0.007, 0.022, len, tint));
          p.push(
            b(x(1.043), 1.844, z, 0.027, 0.026, 2.47, silver),
            b(x(1.176), 1.813, z, 0.267, 0.02, 2.53, "#a5b4bb"),
          );
          for (let j = 0; j < (low ? 5 : 11); j++)
            p.push(b(x(1.158), 1.83, z - 1.2 + j * (low ? 0.6 : 0.24), 0.25, 0.021, 0.019, silver));
          p.push(
            b(x(0.796), 0.192, z, 0.02, 0.326, 2.606, steel),
            b(x(0.779), 0.218, z, 0.02, 0.164, 2.55, "#8992a0"),
            b(x(0.79), 0.393, z, 0.023, 0.117, 2.6, seam),
          );
          for (let j = 0; j < 5; j++) {
            const dz = z + (j - 2) * 0.52;
            p.push(
              b(x(1.014), 0.448, dz, 0.45, 0.031, 0.503, seat),
              b(x(1.209), 0.691, dz, 0.078, 0.445, 0.498, seat, [0, 0, -side * 0.072]),
              b(x(1.201), 0.899, dz, 0.083, 0.035, 0.475, red ? "#f7857f" : "#76bfb2"),
            );
            if (!low)
              p.push(
                b(x(0.774), 0.387, dz, 0.024, 0.097, 0.497, seat),
                b(x(0.79), 0.44, dz, 0.026, 0.049, 0.497, red ? "#fa796d" : "#4bc2ae", [
                  0,
                  0,
                  -side * 0.66,
                ]),
                b(x(1.15), 0.646, dz, 0.031, 0.36, 0.49, seat, [0, 0, -side * 0.089]),
                b(x(1.163), 0.862, dz, 0.043, 0.08, 0.482, red ? "#eb655b" : "#39ac9e", [
                  0,
                  0,
                  -side * 0.41,
                ]),
              );
          }
          for (const k of sides) {
            // 乗降口の側はドアの開閉範囲を空ける
            const dz = z + k * 1.28;
            if (side > 0 && Math.abs(dz - 0.6) < 1.5) continue;
            p.push(
              b(x(1.024), 0.396, dz, 0.456, 0.77, 0.053, silver),
              post(x(0.843), 1.403, dz, 0.021, 1.34, "#adb5bf"),
              post(x(0.843), 1.26, dz, 0.028, 0.046, steel),
            );
          }
        }
      }
      p.push(
        b(0, 0.976, -7.926, 1.04, 1.924, 0.036, steel),
        b(0, 0.965, -7.896, 0.945, 1.86, 0.033, "#c1c8ca"),
        b(0, 1.317, -7.87, 0.75, 0.83, 0.026, "#293c50"),
        b(0, 1.325, -7.846, 0.67, 0.74, 0.024, "#526981"),
        b(0, 1.53, -7.829, 0.57, 0.051, 0.021, cream),
        b(0.373, 0.68, -7.846, 0.055, 0.276, 0.046, steel),
      );
      return p;
    },
    [red, night],
  );
  return (
    <>
      <Detail make={design} />
      <Surface draw={carFloor} extent={[-1.3, -7.9, 1.3, 7.9]} y={0.0015} />
    </>
  );
}

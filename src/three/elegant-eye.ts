import type { Figure } from "@/lib/store";

type Look = "open" | "closed" | "happy" | "surprised" | "thinking";

/**
 * 切れ長の 目（オープニングの 動画の 主人公 2人。tomy さん「目は つぶらじゃない 方が いいかも」2026-12-22）。
 * まつげの 線・二重の 線・ひとみの 色の 変化まで 描く。sx は 顔の 右左（外がわの 向き）、u は 目の はばの 半分。
 */
export function drawElegantEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  u: number,
  sx: number,
  figure: Figure,
  color: string,
  look: Look,
) {
  const f = figure === "f";
  const ink = "#2b1a18";
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx * u, u);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (look === "closed" || look === "happy") {
    const up = look === "happy" ? -1 : 1;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.13;
    ctx.beginPath();
    ctx.moveTo(-0.82, up < 0 ? 0.22 : 0);
    ctx.quadraticCurveTo(0.05, up < 0 ? -0.62 : 0.5, 0.92, up < 0 ? 0.12 : -0.06);
    ctx.stroke();
    if (f) {
      ctx.lineWidth = 0.09;
      ctx.beginPath();
      ctx.moveTo(0.84, up < 0 ? 0.06 : 0);
      ctx.lineTo(1.12, up < 0 ? -0.06 : -0.14);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  const top = (f ? -0.68 : -0.54) * (look === "surprised" ? 1.2 : 1);
  const low = (f ? 0.6 : 0.52) * (look === "surprised" ? 1.12 : 1);
  const outer = f ? -0.14 : -0.06;
  const lid = (d: number) => {
    ctx.moveTo(-0.9, 0.2 - d * 0.25);
    ctx.bezierCurveTo(-0.55, top * 1.02 - d, 0.35, top * 1.35 - d, 0.95, outer - d * 0.4);
  };
  // 白目
  ctx.save();
  ctx.beginPath();
  lid(0);
  ctx.bezierCurveTo(0.62, low * 1.0, -0.4, low * 1.35, -0.9, 0.2);
  ctx.closePath();
  ctx.fillStyle = "#fffaf6";
  ctx.fill();
  ctx.clip();
  // ひとみ
  const ix = look === "thinking" ? 0.12 : 0.02;
  const iy = look === "thinking" ? -0.16 : -0.03;
  const r = look === "surprised" ? 0.4 : 0.47;
  const g = ctx.createLinearGradient(0, iy - r * 1.2, 0, iy + r * 1.2);
  g.addColorStop(0, "#24130f");
  g.addColorStop(0.45, color);
  g.addColorStop(1, "#c98a5c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(ix, iy, r, r * 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#24130f";
  ctx.lineWidth = 0.07;
  ctx.stroke();
  ctx.fillStyle = "#1b0e0b";
  ctx.beginPath();
  ctx.ellipse(ix, iy, r * 0.44, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  // まぶたの 影
  ctx.strokeStyle = "rgba(70,40,50,0.28)";
  ctx.lineWidth = 0.24;
  ctx.beginPath();
  lid(-0.06);
  ctx.stroke();
  // 光（左右の 目で 同じ 向き）
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(ix - sx * 0.17, iy - 0.2, 0.14, 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ix + sx * 0.18, iy + 0.24, 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // 上の まつげの 線（外へ 向かって 太く なる）
  ctx.fillStyle = ink;
  ctx.beginPath();
  lid(0);
  ctx.lineTo(f ? 1.2 : 1.06, outer - (f ? 0.24 : 0.08));
  ctx.bezierCurveTo(0.5, top * 1.42 - 0.12, -0.5, top * 1.12 - 0.12, -0.92, 0.18);
  ctx.closePath();
  ctx.fill();
  if (f) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.065;
    for (const [a, b, c, d] of [
      [0.62, -0.52, 0.86, -0.72],
      [0.84, -0.32, 1.12, -0.48],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.lineTo(c, d);
      ctx.stroke();
    }
  }
  // 二重の 線・下まぶた
  ctx.strokeStyle = "rgba(120,66,52,0.6)";
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-0.62, top * 0.98 - 0.1);
  ctx.bezierCurveTo(-0.2, top * 1.3 - 0.16, 0.4, top * 1.25 - 0.16, 0.86, outer - 0.36);
  ctx.stroke();
  ctx.strokeStyle = "rgba(80,40,34,0.55)";
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(0.92, outer + 0.06);
  ctx.quadraticCurveTo(0.6, low * 0.86, 0.05, low * 0.98);
  ctx.stroke();
  ctx.restore();
}

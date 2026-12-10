/**
 * 避難の 看板の 図記号（地震の そなえ。docs/design/08_ランチと飲み会.md §5-6）。
 * JIS の 案内用図記号（JIS Z 8210）・災害種別避難誘導標識（JIS Z 9098）と 同じ 意味が 分かる 形を、自分の プログラムで 描く
 * （公共の 記号の 考え方: 緑の 地に 白い 形。避難場所 = 広い 所へ 走る 人／避難所 = 家の 中の 家族／
 *  津波避難ビル = 波から ビルの 上へ／非常口 = 戸へ 走る 人）。形は 本物の 図記号を 写して いない。
 * どれも 1辺 s の 正方形の 中に 描く（x, y は 左上）。
 */

export const SIGN_GREEN = "#1f8a4c";
const WHITE = "#ffffff";

/** 走る 人（右向き。dir = -1 で 左向き）。cx, cy は 体の まん中、h は 背の 高さ。 */
export function drawRunner(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  h: number,
  color = WHITE,
  dir = 1,
): void {
  const w = h * 0.11;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(dir, 1);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = w;
  // 頭
  ctx.beginPath();
  ctx.arc(h * 0.16, -h * 0.4, h * 0.1, 0, Math.PI * 2);
  ctx.fill();
  // 体（前に かたむく）
  const neck: [number, number] = [h * 0.09, -h * 0.26];
  const hip: [number, number] = [-h * 0.04, h * 0.06];
  line(ctx, neck, hip);
  // うで（前と うしろ）
  line(ctx, [h * 0.07, -h * 0.2], [h * 0.22, -h * 0.08], [h * 0.32, -h * 0.17]);
  line(ctx, [h * 0.07, -h * 0.2], [-h * 0.1, -h * 0.12], [-h * 0.2, -h * 0.22]);
  // あし（前に 曲げた あしと、うしろに のばした あし）
  line(ctx, hip, [h * 0.14, h * 0.2], [h * 0.12, h * 0.42]);
  line(ctx, hip, [-h * 0.1, h * 0.26], [-h * 0.3, h * 0.36]);
  ctx.restore();
}

/** 立って いる 人（避難所の 家族）。 */
function drawStander(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  h: number,
  color = WHITE,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy - h * 0.38, h * 0.12, 0, Math.PI * 2);
  ctx.fill();
  roundRectPath(ctx, cx - h * 0.15, cy - h * 0.24, h * 0.3, h * 0.42, h * 0.08);
  ctx.fill();
  ctx.fillRect(cx - h * 0.12, cy + h * 0.1, h * 0.1, h * 0.38);
  ctx.fillRect(cx + h * 0.02, cy + h * 0.1, h * 0.1, h * 0.38);
  ctx.restore();
}

function line(ctx: CanvasRenderingContext2D, ...pts: [number, number][]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function greenTile(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.fillStyle = SIGN_GREEN;
  roundRectPath(ctx, x, y, s, s, s * 0.08);
  ctx.fill();
}

/** 避難場所: 広い 所（開いた 輪）の 中へ 走る 人。 */
export function drawHinanBasho(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  greenTile(ctx, x, y, s);
  ctx.save();
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = s * 0.06;
  ctx.lineCap = "round";
  ctx.beginPath();
  // 右下が 開いた 大きい 輪（広場の かこい）
  ctx.arc(x + s * 0.5, y + s * 0.52, s * 0.36, Math.PI * 0.42, Math.PI * 2.05);
  ctx.stroke();
  ctx.restore();
  drawRunner(ctx, x + s * 0.52, y + s * 0.56, s * 0.5, WHITE, -1);
}

/** 避難所: 家の 形の 中に 家族（3人）。 */
export function drawHinanjo(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  greenTile(ctx, x, y, s);
  ctx.save();
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = s * 0.06;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x + s * 0.14, y + s * 0.88);
  ctx.lineTo(x + s * 0.14, y + s * 0.42);
  ctx.lineTo(x + s * 0.5, y + s * 0.14);
  ctx.lineTo(x + s * 0.86, y + s * 0.42);
  ctx.lineTo(x + s * 0.86, y + s * 0.88);
  ctx.stroke();
  ctx.restore();
  drawStander(ctx, x + s * 0.35, y + s * 0.62, s * 0.38);
  drawStander(ctx, x + s * 0.63, y + s * 0.62, s * 0.38);
  drawStander(ctx, x + s * 0.5, y + s * 0.7, s * 0.24);
}

/** 津波避難ビル: 下に 波、右に ビル、ビルの 上へ 階段を 上る 人。 */
export function drawTsunamiBldg(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  greenTile(ctx, x, y, s);
  ctx.save();
  // ビル（白い わく と 階の 線）
  ctx.strokeStyle = WHITE;
  ctx.fillStyle = WHITE;
  ctx.lineWidth = s * 0.045;
  ctx.strokeRect(x + s * 0.56, y + s * 0.16, s * 0.3, s * 0.72);
  for (let i = 1; i < 4; i += 1)
    ctx.fillRect(x + s * 0.56, y + s * (0.16 + i * 0.18), s * 0.3, s * 0.02);
  // 階段（ビルの 左の かべに そって 上へ）
  ctx.lineJoin = "miter";
  ctx.beginPath();
  ctx.moveTo(x + s * 0.18, y + s * 0.62);
  for (let i = 0; i < 4; i += 1) {
    ctx.lineTo(x + s * (0.18 + (i + 1) * 0.09), y + s * (0.62 - i * 0.09));
    ctx.lineTo(x + s * (0.18 + (i + 1) * 0.09), y + s * (0.62 - (i + 1) * 0.09));
  }
  ctx.stroke();
  // 波（下の 2本）
  ctx.lineWidth = s * 0.05;
  ctx.lineCap = "round";
  for (const k of [0.76, 0.88]) {
    ctx.beginPath();
    for (let i = 0; i <= 20; i += 1) {
      const px = x + s * (0.1 + i * 0.022);
      const py = y + s * k + Math.sin(i * 0.9) * s * 0.025;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
  drawRunner(ctx, x + s * 0.38, y + s * 0.33, s * 0.3);
}

/** 非常口: 戸（右）へ 走る 人（左）。 */
export function drawExit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.fillStyle = SIGN_GREEN;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = WHITE;
  // 戸の わく（白）と 中（緑）
  ctx.fillRect(x + w * 0.62, y + h * 0.12, w * 0.3, h * 0.78);
  ctx.fillStyle = SIGN_GREEN;
  ctx.fillRect(x + w * 0.67, y + h * 0.2, w * 0.2, h * 0.7);
  drawRunner(ctx, x + w * 0.38, y + h * 0.55, h * 0.72);
}

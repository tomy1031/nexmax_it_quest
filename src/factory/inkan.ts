import { FONT_FAMILY } from "@/factory/text-canvas";
import { CHOON, inkanCells, type InkanSpec } from "@/lib/inkan";

/** 朱肉の 赤。 */
export const SHU = "#c8281f";

/** 印鑑を 押した あと（赤い まると 名前）を 描く。(cx, cy) は まん中、r は 半径。 */
export function drawInkan(
  ctx: CanvasRenderingContext2D,
  spec: InkanSpec,
  cx: number,
  cy: number,
  r: number,
  o: { alpha?: number; color?: string } = {},
): void {
  const cells = inkanCells(spec);
  const cols = Math.max(...cells.map((c) => c.col)) + 1;
  const rows = Math.max(...cells.map((c) => c.row)) + 1;
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.strokeStyle = ctx.fillStyle = o.color ?? SHU;
  ctx.lineWidth = r * 0.09;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
  ctx.stroke();
  // 字を ならべる 四角（まるの 中に 入る 大きさ。角が まるに 当たらない）
  const diag = r * 1.62;
  const ratio = Math.min(1.7, Math.max(0.59, cols / rows));
  const h = diag / Math.hypot(ratio, 1);
  const w = h * ratio;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const c of cells) {
    // 字の 少ない 列・行は、字を のばして 同じ 長さに そろえる（本物の はんこと 同じ）
    const same = cells.filter((x) => (spec.tate ? x.col === c.col : x.row === c.row)).length;
    const cw = w / (spec.tate ? cols : same);
    const ch = h / (spec.tate ? same : rows);
    const size = Math.max(cw, ch);
    ctx.font = `800 ${size}px ${FONT_FAMILY}`;
    ctx.save();
    ctx.translate(cx - w / 2 + (c.col + 0.5) * cw, cy - h / 2 + (c.row + 0.5) * ch);
    ctx.scale(cw / size, ch / size);
    // 縦の「ー」は たての 線に なる。小さい 字は 右上に よせる
    if (spec.tate && c.ch === CHOON) {
      ctx.rotate(Math.PI / 2);
      ctx.scale(1, -1);
    } else if (spec.tate && /[ァィゥェォッャュョヮ]/.test(c.ch))
      ctx.translate(size * 0.1, -size * 0.12);
    ctx.fillText(c.ch, 0, size * 0.04);
    ctx.restore();
  }
  ctx.restore();
}

import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import type { KurashiDoc } from "@/content/schema";
import { kurashiDocOf } from "@/lib/kurashi";

/**
 * 表・紙の 資料（content/kurashi.json の docs）を 3D の 紙・板・画面に 描く（docs/design/25_生活のステージ2.md §4）。
 * 作業の 画面（KurashiPanel）の 左と 同じ データなので、数字を 直すと 両方が 直る。題は こい 色に 白い 字。
 */
function drawDoc(ctx: CanvasRenderingContext2D, w: number, h: number, doc: KurashiDoc) {
  const lines = doc.rows.length + (doc.head ? 1 : 0) + (doc.note ? 0.8 : 0);
  const titleH = Math.min(h * 0.24, w * 0.13);
  const rowH = Math.min((h - titleH) / lines, w * 0.13);
  const pad = w * 0.03;
  const cols = Math.max(doc.head?.length ?? 0, ...doc.rows.map((r) => r.cells.length));
  const ws = doc.widths ?? Array.from({ length: cols }, () => 1);
  const sum = ws.reduce((a, b) => a + b, 0);
  const xs = ws.map(
    (_, i) => pad + ((w - pad * 2) * ws.slice(0, i).reduce((a, b) => a + b, 0)) / sum,
  );
  ctx.fillStyle = "#fffefa";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = doc.color;
  ctx.fillRect(0, 0, w, titleH);
  /** はばに 入る 大きさで 1行 描く。 */
  const fit = (text: string, x: number, y: number, size: number, max: number, color: string) => {
    const width = measureRuby(ctx, text, { size, color });
    drawRuby(ctx, text, x, y, { size: width > max ? (size * max) / width : size, color });
  };
  fit(doc.title, pad, titleH * 0.8, titleH * 0.5, w - pad * 2, "#ffffff");
  let y = titleH;
  const row = (cells: string[], ink: string) => {
    cells.forEach((c, i) => {
      const x = cells.length === 1 ? pad : xs[i]!;
      const max = cells.length === 1 ? w - pad * 2 : ((w - pad * 2) * ws[i]!) / sum - pad * 0.5;
      fit(c, x, y + rowH * 0.8, rowH * 0.46, max, ink);
    });
    ctx.fillStyle = "#cfd6df";
    ctx.fillRect(pad * 0.5, y + rowH - 1, w - pad, Math.max(1, h * 0.003));
    y += rowH;
  };
  if (doc.head) {
    ctx.fillStyle = "#e9eef5";
    ctx.fillRect(0, y, w, rowH);
    row(doc.head, "#1d3a5f");
  }
  for (const r of doc.rows) row(r.cells, "#22303f");
  if (doc.note) fit(doc.note, pad, y + rowH * 0.62, rowH * 0.34, w - pad * 2, "#4a5563");
}

const docText = (d: KurashiDoc) =>
  [d.title, d.note ?? "", ...(d.head ?? []), ...d.rows.flatMap((r) => r.cells)].join("");

export function DocBoard({
  id,
  width,
  height,
  ppm = 500,
  position,
  rotation,
  emissive = false,
}: {
  id: string;
  width: number;
  height: number;
  ppm?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  emissive?: boolean;
}) {
  const doc = kurashiDocOf(id);
  if (!doc) return null;
  return (
    <CanvasPanel
      width={width}
      height={height}
      ppm={ppm}
      position={position}
      rotation={rotation}
      emissive={emissive}
      fontText={docText(doc)}
      deps={[id]}
      draw={(ctx, w, h) => drawDoc(ctx, w, h, doc)}
    />
  );
}

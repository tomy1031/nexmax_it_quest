import type { SeikatsuSheet } from "@/content/schema";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { yen } from "@/lib/kyuryo";
import { KYURYO_SLIP, KYURYO_SLIP_SIZE } from "@/stages/stage2/kyuryo-shots";

/**
 * 自分の 机の 上に ねかせた 紙（生活の ステージ2。表の 行の 2つ目までを そのまま 書く。docs/design/25_生活のステージ2.md）。
 * 場所は 給与明細と 同じ（アップは kyuryo-slip）。red は 赤い 字の 一言。
 */
export function DeskSheet({
  title,
  sheet,
  band,
  red,
}: {
  title: string;
  sheet: SeikatsuSheet;
  band: string;
  red?: string;
}) {
  const [w0, h0] = KYURYO_SLIP_SIZE;
  return (
    <CanvasPanel
      width={w0}
      height={h0}
      ppm={3000}
      position={[KYURYO_SLIP[0], KYURYO_SLIP[1] + 0.004, KYURYO_SLIP[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
      fontText={title + sheet.rows.map((r) => r.cells.join("")).join("") + (red ?? "")}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = band;
        ctx.fillRect(0, 0, w, h * 0.17);
        drawRuby(ctx, title, w / 2, h * 0.145, {
          size: h * 0.075,
          color: "#ffffff",
          align: "center",
        });
        sheet.rows.forEach((r, i) => {
          const y = h * (0.3 + i * Math.min(0.14, 0.72 / sheet.rows.length));
          drawRuby(ctx, r.cells[0]!, w * 0.04, y, { size: h * 0.052, color: "#24343a" });
          const room = w * (r.yen === undefined ? 0.64 : 0.46);
          const wide = measureRuby(ctx, r.cells[1]!, { size: h * 0.052, color: "#24343a" });
          drawRuby(ctx, r.cells[1]!, w * 0.32, y, {
            size: h * 0.052 * Math.min(1, room / wide),
            color: "#24343a",
          });
          if (r.yen !== undefined)
            drawRuby(ctx, yen(r.yen), w * 0.96, y, {
              size: h * 0.052,
              color: "#24343a",
              align: "right",
            });
          ctx.fillStyle = "#e2e6e9";
          ctx.fillRect(w * 0.03, y + h * 0.022, w * 0.94, h * 0.005);
        });
        if (red)
          drawRuby(ctx, red, w / 2, h * 0.93, {
            size: h * 0.075,
            color: "#c0392b",
            rubyColor: "#c0392b",
            align: "center",
          });
      }}
    />
  );
}

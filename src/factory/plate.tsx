import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby, measureRuby } from "@/factory/text-canvas";

/** こい 色の 板に 白い 字（ふりがなも 白）。はばに 入る 大きさで 描く。 */
export function Plate({
  text,
  w,
  h,
  pos,
  bg,
  yaw = 0,
  tilt = 0,
  ppm,
  doubleSide = false,
}: {
  text: string;
  w: number;
  h: number;
  pos: [number, number, number];
  bg: string;
  yaw?: number;
  /** x の まわりの かたむき（床に 置くときは -π/2）。 */
  tilt?: number;
  ppm?: number;
  doubleSide?: boolean;
}) {
  return (
    <CanvasPanel
      width={w}
      height={h}
      ppm={ppm}
      position={pos}
      rotation={[tilt, yaw, 0]}
      doubleSide={doubleSide}
      fontText={text}
      draw={(ctx, cw, ch) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);
        const color = "#ffffff";
        const base = ch * 0.48;
        const width = measureRuby(ctx, text, { size: base, color });
        const size = Math.min(base, (base * cw * 0.92) / Math.max(1, width));
        drawRuby(ctx, text, cw / 2, ch * 0.52 + size * 0.56, { size, color, align: "center" });
      }}
    />
  );
}

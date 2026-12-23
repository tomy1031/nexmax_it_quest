import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { useListeningStage } from "@/lib/listening/stage-store";

/** はばに 入る 大きさで 1行を 描く（長い 文は 小さく する。はみ出さない）。 */
export function fitRuby(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  max: number,
  o: Parameters<typeof drawRuby>[4],
): void {
  const w = measureRuby(ctx, text, o);
  drawRuby(ctx, text, x, y, { ...o, size: w > max ? (o.size * max) / w : o.size });
}

/** 案内の 人が 話して いるか（「聞く」の 声が 鳴って いる 間）。 */
export function useGuideTalking(): boolean {
  return useListeningStage((s) => s.speaking && s.speaker === "guide");
}

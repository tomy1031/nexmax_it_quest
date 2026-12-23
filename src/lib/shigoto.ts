import chizuJson from "@content/shigoto-chizu.json";
import type { ShigotoChizu, ShigotoTypeId } from "@/content/schema";

/** 会社の かべの「仕事の 地図」（docs/design/24_レクチャーの時間.md §12-2）。画面に よらない 計算だけ。 */
export const SHIGOTO = chizuJson as ShigotoChizu;

/** その ステージの「今の 仕事」の タイプ。null なら 地図は まだ 無い（第5週より 前など）。 */
export function shigotoTypeOf(stageId: string | null): ShigotoTypeId | null {
  return SHIGOTO.stages.find((s) => s.stages.includes(stageId ?? ""))?.type ?? null;
}

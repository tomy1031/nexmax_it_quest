import { STAGE_ORDER } from "@/app/stage-order";
import type { PracticeFile } from "@/lib/listening/practice";
import { t, type UiKey } from "@/lib/t";

/** ステージの 名前（ステージ選択の 札と 同じ）。 */
export function stageLabelOf(f: PracticeFile): string {
  const node = STAGE_ORDER.find((s) => s.save === f.place.stage);
  return node ? t(node.labelKey) : t("listenList.title");
}

/** 種類の 札（あいさつ・説明・放送 など）。 */
export const kindOf = (f: PracticeFile) => t(`listenList.kind.${f.place.kind}` as UiKey);

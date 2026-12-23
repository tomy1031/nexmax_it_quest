import { MONSHIN_FORM, SHINSATSU_FORM } from "@/lib/byoin-form";
import { CARD_REPORT_FORM } from "@/lib/card";
import { KOZA_FORM } from "@/lib/ginko-form";
import type { FormSpec } from "@/lib/paper-form";
import { TENNYU_FORM } from "@/lib/yakusho-form";
import { YUKYU_FORM } from "@/lib/yukyu";

/** 台本の panel "form" の mode → 申込書（src/ui/hud/PaperFormPanel.tsx）。mode が 無い ときは 転入届。 */
export const FORMS: Record<string, FormSpec> = {
  tennyu: TENNYU_FORM,
  koza: KOZA_FORM,
  monshin: MONSHIN_FORM,
  shinsatsu: SHINSATSU_FORM,
  yukyu: YUKYU_FORM,
  "card-report": CARD_REPORT_FORM,
};

export function formOf(mode: string | undefined): FormSpec {
  return FORMS[mode ?? ""] ?? TENNYU_FORM;
}

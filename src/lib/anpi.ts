import { t, type UiKey } from "@/lib/t";

/**
 * Validate a reply for one fictional scene: the player is unhurt and is at the park.
 * This is an exercise check, not a real-world safety assessment.
 */
export type AnpiMiss = "safe" | "unsafe" | "place" | "iru";

export const ANPI_MISS_KEY: Record<AnpiMiss, UiKey> = {
  safe: "anpi.miss.safe",
  unsafe: "anpi.miss.unsafe",
  place: "anpi.miss.place",
  iru: "anpi.miss.iru",
};

const NEGATED_STATUS =
  /(?:無事|ぶじ|大丈夫|だいじょうぶ|元気|げんき)(?:では|じゃ|で)?(?:ありません|なく|ない|なかった)/;
const REPORTS_INJURY =
  /(?:けが|ケガ|怪我)(?:は|が|を|も)?(?:あります|ありました|あり、|ある|した|しました|して(?:います|いる)|しちゃった)/;
// 「無事です いま 公園に います」のように「。」が なくても よい（スマホの 返事）。「無事かどうか」の 聞き返しは 無事の 報告では ない
const SAFE_STATUS =
  /(?:無事|ぶじ|大丈夫|だいじょうぶ|元気|げんき)(?!(?:です|でした|だよ|だ|で)?(?:か|かな|かどう|なの))/;
const NO_INJURY =
  /(?:けが|ケガ|怪我)(?:は|が|を|も)?(?:ありません|ない|なし|しませんでした|して(?:いません|ない))/;

/** Return only the first actionable issue, or null if the exercise reply fits the scene. */
export function anpiMiss(text: string): AnpiMiss | null {
  const s = text.normalize("NFKC").replace(/[^\S\n]/g, "");
  if (NEGATED_STATUS.test(s) || REPORTS_INJURY.test(s)) return "unsafe";
  if (!SAFE_STATUS.test(s) && !NO_INJURY.test(s)) return "safe";
  if (
    !t("anpi.check.place")
      .split("／")
      .some((part) => s.includes(part.trim()))
  )
    return "place";
  if (
    !t("anpi.check.iru")
      .split("／")
      .some((part) => s.includes(part.trim()))
  )
    return "iru";
  return null;
}

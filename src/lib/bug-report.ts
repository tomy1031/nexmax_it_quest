import { t } from "@/lib/t";

type Draft = { where: string; action: string; actual: string; expected: string };

/** 欄の 文の 終わりの「。」や 空白を 取る（まとめた 文で「。。」に ならない ように）。 */
const clean = (s: string) => s.trim().replace(/[。.．\s]+$/u, "");

/** 4つの 欄を、報告の 1つの 文に まとめる。「画面で、した こと。すると、起きた こと。本当は、〜。」 */
export function bugReportLine(draft: Draft, blank = ""): string {
  return t("tester.templateLine", {
    where: clean(draft.where) || blank,
    action: clean(draft.action) || blank,
    actual: clean(draft.actual) || blank,
    expected: clean(draft.expected) || blank,
  });
}

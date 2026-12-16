import type { ClassAnswerRow } from "@/lib/answers-rules";
import { supabaseClient, useAuth } from "@/lib/auth";
import { readPages } from "@/lib/class-answers";
import { fakeProgress } from "@/lib/progress-fake";

/**
 * 半年の 記録の 表が 読む 単語 テストの 点（docs/design/05_先生の画面.md §15）。
 * 点は 答えの 記録に もう ある（`free:wtest:<テストの id>:score`。DB に 足す 物は 無い）。
 * 半年 全部の 答えを 読むと 多いので、置き場「words」の 点の 行だけを 読む。読めなければ null。
 */
export async function fetchTestScores(
  university: string,
  cohort: number,
): Promise<ClassAnswerRow[] | null> {
  const isScore = (r: ClassAnswerRow) =>
    r.item_id.startsWith("free:wtest:") && r.item_id.endsWith(":score");
  const fake = fakeProgress();
  if (fake) return (fake.classAnswers ?? []).filter(isScore);
  if (!useAuth.getState().session) return null;
  try {
    const supabase = await supabaseClient();
    const rows = await readPages(async (a, b) => {
      const { data, error } = await supabase
        .rpc("itquest_class_answers", {
          p_university: university,
          p_cohort: cohort,
          p_stage: "words",
          p_since: null,
        })
        .like("item_id", "free:wtest:%:score")
        .order("id", { ascending: false })
        .range(a, b);
      return error || !Array.isArray(data) ? null : (data as ClassAnswerRow[]);
    });
    return rows ? rows.filter(isScore) : null;
  } catch {
    return null;
  }
}

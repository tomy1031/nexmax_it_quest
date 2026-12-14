import { useMemo, useState } from "react";
import {
  KIND_KEY,
  RESULT_STYLE,
  shownResult,
  stageName,
  stagesWithAnswers,
  whereName,
  type ShownResult,
} from "@/app/admin/labels";
import { AnswersNotice, Card, Picker } from "@/app/admin/parts";
import { AnswerLine } from "@/app/admin/StudentsTab";
import type { AnswersLoad } from "@/app/admin/use-class-data";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import { byNewest, nameOf, toCsv } from "@/lib/class-answers";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const NO_ANSWERS: ClassAnswerRow[] = [];
/** 画面に 出す 数（CSV には しぼった 分が 全部 入る）。 */
const SHOW_MAX = 200;
const ALL = "";

/**
 * 書いた 文・話した 文の タブ（§8）: 学生が 実際に どう 書いて いるか。
 * 書く・話すの 答えを 新しい 順に。ステージ・種類・判定・学生で しぼる。CSV で 持ち出せる。
 */
export function TextsTab({ answers }: { answers: AnswersLoad | null }) {
  const rows = answers?.state === "ok" ? answers.rows : NO_ANSWERS;
  const texts = useMemo(
    () => rows.filter((r) => r.kind === "write" || r.kind === "speak").sort(byNewest),
    [rows],
  );
  const [stage, setStage] = useState(ALL);
  const [kind, setKind] = useState(ALL);
  const [result, setResult] = useState(ALL);
  const [student, setStudent] = useState(ALL);

  const stages = useMemo(() => stagesWithAnswers(texts), [texts]);
  const students = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of texts) if (!m.has(r.profile_id)) m.set(r.profile_id, nameOf(r));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "ja"));
  }, [texts]);

  const shown = useMemo(
    () =>
      texts.filter(
        (r) =>
          (stage === ALL || r.stage_id === stage) &&
          (kind === ALL || r.kind === kind) &&
          (result === ALL || shownResult(r) === result) &&
          (student === ALL || r.profile_id === student),
      ),
    [texts, stage, kind, result, student],
  );

  const download = () => {
    const head = [
      t("admin.csvName"),
      t("admin.csvTime"),
      t("admin.csvStage"),
      t("admin.csvSection"),
      t("admin.csvKind"),
      t("admin.csvItem"),
      t("admin.csvAnswer"),
      t("admin.csvResult"),
      t("admin.csvTry"),
    ];
    const body = shown.map((r) => [
      nameOf(r),
      new Date(r.created_at).toLocaleString("ja-JP", { hour12: false }),
      stageName(r.stage_id),
      whereName(r.stage_id, r.section_id),
      t(KIND_KEY[r.kind]),
      r.label,
      r.answer,
      `${RESULT_STYLE[shownResult(r)].mark} ${t(RESULT_STYLE[shownResult(r)].key)}`,
      r.try,
    ]);
    const blob = new Blob([toCsv([head, ...body])], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, "0");
    a.href = url;
    a.download = `itquest-answers-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const all = { value: ALL, label: t("admin.filterAll") };

  return (
    <Card
      title={t("admin.tabTexts")}
      help={t("admin.textsHelp")}
      testid="admin-texts"
      right={
        texts.length > 0 && (
          <button
            type="button"
            className="btn btn-sky"
            onClick={download}
            disabled={shown.length === 0}
            data-testid="admin-csv"
          >
            <RubyText text={t("admin.csv", { n: shown.length })} />
          </button>
        )
      }
    >
      {answers?.state !== "ok" && <AnswersNotice state={answers ? "error" : "loading"} />}
      {answers?.state === "ok" && texts.length === 0 && <AnswersNotice state="empty" />}
      {texts.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Picker
              label={t("admin.filterStage")}
              value={stage}
              onChange={setStage}
              options={[all, ...stages.map((id) => ({ value: id, label: stageName(id) }))]}
              testid="admin-texts-stage"
            />
            <Picker
              label={t("admin.filterKind")}
              value={kind}
              onChange={setKind}
              options={[
                all,
                { value: "write", label: t(KIND_KEY.write) },
                { value: "speak", label: t(KIND_KEY.speak) },
              ]}
              testid="admin-texts-kind"
            />
            <Picker
              label={t("admin.filterResult")}
              value={result}
              onChange={setResult}
              options={[
                all,
                ...(["ok", "part", "ng", "free"] as ShownResult[]).map((r) => ({
                  value: r,
                  label: `${RESULT_STYLE[r].mark} ${t(RESULT_STYLE[r].key)}`,
                })),
              ]}
              testid="admin-texts-result"
            />
            <Picker
              label={t("admin.filterStudent")}
              value={student}
              onChange={setStudent}
              options={[all, ...students.map(([id, name]) => ({ value: id, label: name }))]}
              testid="admin-texts-student"
            />
          </div>
          {shown.length === 0 ? (
            <p className="cream-box text-cocoa rounded-2xl px-4 py-3 font-bold">
              <RubyText text={t("admin.textsNone")} />
            </p>
          ) : (
            <ul
              className="flex flex-col overflow-hidden rounded-2xl border-2 border-[#e6d4b3] bg-white"
              data-testid="admin-texts-list"
            >
              {shown.slice(0, SHOW_MAX).map((r) => (
                <AnswerLine key={r.id} r={r} showName />
              ))}
            </ul>
          )}
          {shown.length > SHOW_MAX && (
            <p className="text-cocoa text-sm font-bold">
              <RubyText text={t("admin.textsMore", { n: SHOW_MAX })} />
            </p>
          )}
        </>
      )}
    </Card>
  );
}

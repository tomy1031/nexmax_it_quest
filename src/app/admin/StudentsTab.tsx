import { Fragment, useMemo, useState } from "react";
import { shownResult, stageName, timeLabel, whereName, stageShort } from "@/app/admin/labels";
import { AnswersNotice, Card, KindTag, RateBar, ResultMark, StudentText } from "@/app/admin/parts";
import { ADMIN_STAGES } from "@/app/admin/stages";
import type { AnswersLoad, ProgressLoad } from "@/app/admin/use-class-data";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import {
  sortStudents,
  summarizeStudents,
  type StudentSortKey,
  type StudentSummary,
} from "@/lib/class-answers";
import type { ClassRow } from "@/lib/progress-rules";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const NO_ANSWERS: ClassAnswerRow[] = [];
const NO_ROWS: ClassRow[] = [];

const COLUMNS: { key: StudentSortKey | null; label: UiKey; num?: boolean }[] = [
  { key: "name", label: "admin.className" },
  { key: "lastAt", label: "admin.colLast" },
  { key: "cleared", label: "admin.colCleared", num: true },
  { key: null, label: "admin.colWhere" },
  { key: "answers", label: "admin.colAnswers", num: true },
  { key: "firstOkRate", label: "admin.colFirstOk" },
  { key: "outputOkRate", label: "admin.colOutput" },
];

/**
 * 学生の タブ（§8）: だれを 助けるか。見出しを 押すと 並べかえ。名前を 押すと、その 学生の 答えを 時間の 順に 出す。
 */
export function StudentsTab({
  answers,
  progress,
}: {
  answers: AnswersLoad | null;
  progress: ProgressLoad | null;
}) {
  const rows = answers?.state === "ok" ? answers.rows : NO_ANSWERS;
  const prog = progress?.state === "ok" ? progress.rows : NO_ROWS;
  const all = useMemo(() => summarizeStudents(rows, prog, ADMIN_STAGES), [rows, prog]);
  const [sort, setSort] = useState<{ key: StudentSortKey; asc: boolean }>({
    key: "name",
    asc: true,
  });
  const list = useMemo(() => sortStudents(all, sort.key, sort.asc), [all, sort]);
  const [open, setOpen] = useState<string | null>(null);

  const pick = (key: StudentSortKey) =>
    setSort((s) =>
      s.key === key ? { key, asc: !s.asc } : { key, asc: key === "name" || key === "firstOkRate" },
    );

  return (
    <Card title={t("admin.tabStudents")} help={t("admin.studentsHelp")} testid="admin-students">
      {answers?.state !== "ok" && <AnswersNotice state={answers ? "error" : "loading"} />}
      {answers?.state === "ok" && rows.length === 0 && <AnswersNotice state="empty" />}
      {list.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border-2 border-[#e6d4b3] bg-white">
          <table className="w-full border-collapse text-sm" data-testid="admin-students-table">
            <thead>
              <tr className="bg-[#235d6e] text-white">
                {COLUMNS.map((c) => (
                  <th
                    key={c.label}
                    className={`px-2 py-1.5 font-extrabold ${c.num ? "text-right" : "text-left"}`}
                    aria-sort={
                      c.key && sort.key === c.key
                        ? sort.asc
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                  >
                    {c.key ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-lg px-1 py-0.5 text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#f5bf3b]"
                        onClick={() => pick(c.key!)}
                        data-testid={`admin-sort-${c.key}`}
                      >
                        <RubyText text={t(c.label)} />
                        <span aria-hidden className="text-xs">
                          {sort.key === c.key ? (sort.asc ? "▲" : "▼") : "↕"}
                        </span>
                      </button>
                    ) : (
                      <span className="px-1">
                        <RubyText text={t(c.label)} />
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <Fragment key={s.id}>
                  <StudentLine
                    s={s}
                    open={open === s.id}
                    onToggle={() => setOpen((o) => (o === s.id ? null : s.id))}
                  />
                  {open === s.id && (
                    <tr>
                      <td colSpan={COLUMNS.length} className="bg-[#fbf5ea] px-3 py-3">
                        <StudentAnswers s={s} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function StudentLine({
  s,
  open,
  onToggle,
}: {
  s: StudentSummary;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <tr
      className={`cursor-pointer border-t border-[#efe2c8] ${open ? "bg-[#fff3c9]" : "hover:bg-[#fbf5ea]"}`}
      onClick={onToggle}
      data-testid="admin-student-row"
      data-student={s.id}
    >
      <th className="px-2 py-1.5 text-left font-extrabold">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-[#f5bf3b]"
          aria-expanded={open}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          data-testid="admin-student-open"
        >
          <span aria-hidden className="text-xs text-[#1f74c4]">
            {open ? "▼" : "▶"}
          </span>
          <span className="break-all">{s.name}</span>
        </button>
      </th>
      <td className="px-2 py-1.5 font-bold whitespace-nowrap tabular-nums">
        {timeLabel(s.lastAt)}
      </td>
      <td className="px-2 py-1.5 text-right font-extrabold tabular-nums">{s.cleared}</td>
      <td className="max-w-56 px-2 py-1.5 text-xs leading-[2] font-bold">
        {s.current ? (
          <RubyText
            text={t("admin.where", {
              stage: stageShort(s.current.stageId),
              section: whereName(s.current.stageId, s.current.sectionId),
            })}
          />
        ) : (
          <span className="text-cocoa">—</span>
        )}
      </td>
      <td className="px-2 py-1.5 text-right font-extrabold tabular-nums">{s.answers}</td>
      <td className="px-2 py-1.5">
        <RateBar rate={s.firstOkRate} />
      </td>
      <td className="px-2 py-1.5">
        <RateBar rate={s.outputOkRate} />
      </td>
    </tr>
  );
}

/** その 学生の 答え（時間の 順。ステージごとに たたむ）。 */
function StudentAnswers({ s }: { s: StudentSummary }) {
  const groups = useMemo(() => {
    const m = new Map<string, ClassAnswerRow[]>();
    for (const r of s.rows) {
      let l = m.get(r.stage_id);
      if (!l) m.set(r.stage_id, (l = []));
      l.push(r);
    }
    return [...m.entries()];
  }, [s.rows]);

  return (
    <div className="flex flex-col gap-2" data-testid="admin-student-answers">
      <h3 className="font-extrabold">
        <RubyText text={t("admin.studentAnswersTitle", { name: s.name })} />
      </h3>
      {groups.length === 0 ? (
        <p className="text-cocoa font-bold">
          <RubyText text={t("admin.studentNoAnswers")} />
        </p>
      ) : (
        groups.map(([stageId, list], i) => (
          <details
            key={stageId}
            open={i === groups.length - 1}
            className="rounded-xl border-2 border-[#e6d4b3] bg-white"
            data-testid="admin-student-stage"
          >
            <summary className="cursor-pointer px-3 py-1.5 font-extrabold">
              <RubyText
                text={t("admin.stageAnswers", { stage: stageName(stageId), n: list.length })}
              />
            </summary>
            <ul className="flex flex-col">
              {list.map((r) => (
                <AnswerLine key={r.id} r={r} />
              ))}
            </ul>
          </details>
        ))
      )}
    </div>
  );
}

export function AnswerLine({ r, showName }: { r: ClassAnswerRow; showName?: boolean }) {
  return (
    <li
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 border-t border-[#efe2c8] px-3 py-2"
      data-testid="admin-answer"
    >
      <span className="text-cocoa pt-0.5 text-xs font-bold whitespace-nowrap tabular-nums">
        {timeLabel(Date.parse(r.created_at))}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 text-xs">
          {showName && (
            <span className="text-sm font-extrabold">{(r.display_name ?? "").trim() || "?"}</span>
          )}
          <KindTag kind={r.kind} />
          <span className="text-cocoa font-bold">
            <RubyText text={whereName(r.stage_id, r.section_id)} />
          </span>
        </span>
        <span className="text-cocoa text-sm leading-[1.9] font-bold">
          <RubyText text={r.label} />
        </span>
        <StudentText
          text={r.answer}
          className="text-ink block rounded-lg border-l-4 border-[#1f74c4] bg-[#fbf5ea] px-2.5 py-1 text-base font-bold"
        />
      </span>
      <span className="flex w-24 flex-col items-end gap-1">
        <ResultMark result={shownResult(r)} small />
        <span className="text-cocoa text-xs font-bold whitespace-nowrap">
          <RubyText text={t("admin.tryN", { n: r.try })} />
        </span>
        {r.judge === "ai" && (
          <span className="text-cocoa text-xs font-bold whitespace-nowrap">
            <RubyText text={t("admin.judgeAi")} />
          </span>
        )}
        {r.used_en_hint && (
          <span
            className="rounded-full bg-[#5c463a] px-2 pt-1 pb-0.5 text-[11px] leading-snug font-extrabold whitespace-nowrap text-white"
            data-testid="admin-answer-en-hint"
          >
            <RubyText text={t("admin.enHintUsed")} />
          </span>
        )}
      </span>
    </li>
  );
}

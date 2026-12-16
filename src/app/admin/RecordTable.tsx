import { useEffect, useMemo, useState } from "react";
import { StudentFace } from "@/app/admin/StudentFace";
import { useClassPhotos, type ProgressLoad } from "@/app/admin/use-class-data";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import {
  isLow,
  koeCellOf,
  recordColumns,
  recordStudents,
  scoresFromAnswers,
  skitStatusOf,
  type RecordColumn,
  type ScoreCell,
} from "@/lib/hantoshi";
import { fetchTestScores } from "@/lib/hantoshi-data";
import { shiftWeek, SKITS, SUMMARIES, type SkitRecords, type SkitStatus } from "@/lib/homework";
import { loadAllSkitRecords, loadHoliday } from "@/lib/homework-records";
import type { KoeRecord } from "@/lib/koe";
import { loadAllKoeRecords } from "@/lib/koe-records";
import { groupStudents } from "@/lib/progress-rules";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * 半年の 記録の 1枚（「クラスの 進み具合」の 表に 列を 足す。docs/design/05_先生の画面.md §15）。
 * 行＝学生。列＝単語 テスト 1〜23・まとめの テスト・スキットの 発表・声で 言う（評価と 文字）。
 * 先生だけが 見る（学生の 画面には 出さない。点を 学生どうしで 比べる 画面は 作らない）。
 */

const COLUMNS = recordColumns();

const GROUPS: { kind: RecordColumn["kind"]; key: UiKey }[] = [
  { kind: "word", key: "rec.groupWord" },
  { kind: "summary", key: "rec.groupSummary" },
  { kind: "skit", key: "rec.groupSkit" },
  { kind: "koe", key: "rec.groupKoe" },
];

/** スキットと 声で 言うの 札（濃い 地に 白い 字。宿題の タブと 同じ 色）。 */
const MARK: Record<SkitStatus, { mark: string; key: UiKey; bg: string }> = {
  ok: { mark: "○", key: "hw.stOk", bg: "#1f7a4d" },
  again: { mark: "△", key: "hw.stAgain", bg: "#c2720c" },
  todo: { mark: "–", key: "hw.stTodo", bg: "#8b6953" },
};

type Loaded = {
  key: string;
  scores: ClassAnswerRow[] | null;
  skits: Record<string, SkitRecords>;
  koe: Record<string, KoeRecord[]>;
  local: boolean;
};

export function RecordTable({
  load,
  university,
  cohort,
}: {
  load: ProgressLoad | null;
  university: string;
  cohort: number;
}) {
  const classKey = `${university}:${cohort}`;
  const progress = useMemo(
    () =>
      load?.state === "ok" ? groupStudents(load.rows).map(({ id, name }) => ({ id, name })) : [],
    [load],
  );
  const progressIds = progress.map((p) => p.id).join(",");
  const [got, setGot] = useState<Loaded | null>(null);
  const loadKey = `${classKey}:${progressIds}`;

  useEffect(() => {
    if (!load) return;
    let gone = false;
    void (async () => {
      const scores = await fetchTestScores(university, cohort);
      const ids = recordStudents(progress, scores ?? []).map((s) => s.id);
      const [sk, koe] = await Promise.all([
        loadAllSkitRecords(classKey, ids),
        loadAllKoeRecords(classKey, ids),
      ]);
      if (!gone)
        setGot({
          key: loadKey,
          scores,
          skits: sk.bySkit,
          koe: koe.bySet,
          local: sk.where === "local" || koe.where === "local",
        });
    })();
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey, load === null]);

  const data = got?.key === loadKey ? got : null;
  const students = useMemo(
    () => recordStudents(progress, data?.scores ?? []),
    [progress, data?.scores],
  );
  const scores = useMemo(() => scoresFromAnswers(data?.scores ?? []), [data?.scores]);
  const photos = useClassPhotos(students.map((s) => s.id));
  const holiday = loadHoliday(classKey);

  if (!data)
    return (
      <p className="text-cocoa font-bold" role="status" data-testid="admin-rec-loading">
        <RubyText text={t("admin.loading")} />
      </p>
    );

  return (
    <div className="flex flex-col gap-2" data-testid="admin-rec">
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t("rec.help")} />
      </p>
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t("rec.legend")} />
      </p>
      {data.scores === null && (
        <p className="text-sm font-extrabold text-[#c43a4b]" data-testid="admin-rec-score-err">
          <RubyText text={t("rec.scoreErr")} />
        </p>
      )}
      {data.local && (
        <p className="text-sm font-extrabold text-[#b45a0c]" data-testid="admin-rec-local">
          <RubyText text={t("rec.localNote")} />
        </p>
      )}
      {students.length === 0 ? (
        <p className="text-cocoa font-bold" data-testid="admin-rec-empty">
          <RubyText text={t("admin.classEmpty")} />
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border-2 border-[#e6d4b3] bg-white">
          <table className="border-collapse text-sm" data-testid="admin-rec-table">
            <thead>
              <tr className="bg-[#f8efdc]">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-[1] min-w-28 border-b-2 border-[#e6d4b3] bg-[#f8efdc] px-2 py-1.5 text-left font-extrabold"
                >
                  <RubyText text={t("admin.className")} />
                </th>
                {GROUPS.map((g) => (
                  <th
                    key={g.kind}
                    colSpan={COLUMNS.filter((c) => c.kind === g.kind).length}
                    className="border-b border-l-2 border-[#e6d4b3] px-2 py-1 text-left font-extrabold"
                  >
                    <RubyText text={t(g.key)} />
                  </th>
                ))}
              </tr>
              <tr className="bg-[#f8efdc]">
                {COLUMNS.map((c, i) => (
                  <ColumnHead
                    key={i}
                    col={c}
                    first={i === 0 || COLUMNS[i - 1]!.kind !== c.kind}
                    holiday={holiday}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((st) => (
                <tr key={st.id} data-testid="admin-rec-row" data-name={st.name}>
                  <th className="sticky left-0 z-[1] border-t border-[#efe2c8] bg-white px-2 py-1.5 text-left font-extrabold whitespace-nowrap">
                    <span className="flex items-center gap-2">
                      <StudentFace name={st.name} url={photos[st.id]} />
                      {st.name}
                    </span>
                  </th>
                  {COLUMNS.map((c, i) => (
                    <td
                      key={i}
                      className={`border-t border-[#efe2c8] px-1 py-1 text-center align-middle ${i === 0 || COLUMNS[i - 1]!.kind !== c.kind ? "border-l-2 border-l-[#e6d4b3]" : "border-l"}`}
                      data-testid={`admin-rec-cell-${cellId(c)}`}
                    >
                      {c.kind === "word" || c.kind === "summary" ? (
                        <ScoreView cell={c.testId ? scores[st.id]?.[c.testId] : undefined} />
                      ) : c.kind === "skit" ? (
                        <Mark status={skitStatusOf(data.skits, c.id, st.id)} />
                      ) : (
                        <KoeView {...koeCellOf(data.koe, c.id, st.id)} />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const cellId = (c: RecordColumn) =>
  c.kind === "word" ? `w${c.n}` : c.kind === "summary" ? c.testId : `${c.kind}-${c.id}`;

function ColumnHead({
  col,
  first,
  holiday,
}: {
  col: RecordColumn;
  first: boolean;
  holiday: number | null;
}) {
  const edge = first ? "border-l-2" : "border-l";
  const base = `border-b-2 ${edge} border-[#e6d4b3] px-1 py-1 align-bottom font-bold`;
  if (col.kind === "word")
    return (
      <th
        className={`${base} w-10 min-w-10 ${col.testId ? "" : "text-[#a08c7c]"}`}
        data-testid="admin-rec-head-word"
        data-paper={col.testId ? undefined : "1"}
      >
        <span className="block text-base font-extrabold tabular-nums">{col.n}</span>
      </th>
    );
  if (col.kind === "summary") {
    const m = SUMMARIES.find((x) => x.id === col.testId);
    return (
      <th className={`${base} w-14 min-w-14`}>
        <span className="block text-base font-extrabold tabular-nums">{col.n}</span>
        {m && (
          <span className="block text-[11px] leading-snug">
            <RubyText text={t("rec.week", { n: shiftWeek(m.week, holiday) })} />
          </span>
        )}
      </th>
    );
  }
  if (col.kind === "skit") {
    const s = SKITS.find((x) => x.id === col.id);
    return (
      <th className={`${base} w-24 min-w-24`}>
        <span className="block text-[11px] leading-snug">
          <RubyText text={col.title} />
        </span>
        {s && (
          <span className="block text-[11px] leading-snug">
            <RubyText text={t("rec.week", { n: shiftWeek(s.present, holiday) })} />
          </span>
        )}
      </th>
    );
  }
  return (
    <th className={`${base} w-56 min-w-56`}>
      <span className="block text-[11px] leading-snug">
        <RubyText text={col.title} />
      </span>
      <span className="block text-[11px] leading-snug">
        <RubyText text={t("rec.week", { n: shiftWeek(col.week, holiday) })} />
      </span>
    </th>
  );
}

function ScoreView({ cell }: { cell: ScoreCell | undefined }) {
  if (!cell) return <span className="text-[#a08c7c]">—</span>;
  const low = isLow(cell.first);
  return (
    <span
      className="flex flex-col items-center leading-tight"
      title={t("rec.scoreTitle", { first: cell.first, best: cell.best, n: cell.tries })}
      data-score={cell.first}
      data-low={low ? "1" : undefined}
    >
      <span
        className={`text-base font-extrabold tabular-nums ${low ? "text-[#c43a4b] underline decoration-2" : ""}`}
      >
        {cell.first}
      </span>
      {cell.tries > 1 && (
        <span className="text-[10px] font-bold tabular-nums">
          ↻{cell.tries - 1} / {cell.best}
        </span>
      )}
    </span>
  );
}

function Mark({ status }: { status: SkitStatus }) {
  const m = MARK[status];
  return (
    <span
      className="inline-flex items-center gap-0.5 rounded-full px-2 pt-2 pb-0.5 text-xs leading-tight font-extrabold whitespace-nowrap text-white"
      style={{ background: m.bg }}
      data-status={status}
    >
      <span aria-hidden>{m.mark}</span>
      <RubyText text={t(m.key)} />
    </span>
  );
}

function KoeView({ grade, text, done }: { grade: SkitStatus; text: string; done: boolean }) {
  return (
    <div className="flex flex-col items-start gap-1 text-left" data-grade={grade} data-done={done}>
      <Mark status={grade} />
      {text && (
        <span
          className="line-clamp-3 text-xs leading-snug font-bold"
          title={text}
          data-testid="admin-rec-koe-text"
        >
          {text}
        </span>
      )}
    </div>
  );
}

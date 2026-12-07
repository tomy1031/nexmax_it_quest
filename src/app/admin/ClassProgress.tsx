import { useCallback, useEffect, useMemo, useState } from "react";
import { ADMIN_STAGES, sectionTitle } from "@/app/admin/stages";
import { fetchClassProgress } from "@/lib/progress";
import {
  buildClassTable,
  hardWords,
  stuckStudents,
  type Cell,
  type ClassRow,
} from "@/lib/progress-rules";
import { COHORTS, UNIVERSITIES } from "@/lib/school";
import { t } from "@/lib/t";
import { wordById } from "@/lib/words";
import { RubyText } from "@/ui/RubyText";

/** 読み直す 間かく（画面を 出して いる 間だけ）。 */
const RELOAD_MS = 30_000;

type Load =
  { key: string; state: "error" } | { key: string; state: "ok"; rows: ClassRow[]; at: Date };

const NO_ROWS: ClassRow[] = [];

/**
 * クラスの 進み具合（docs/design/05_先生の画面.md §3）。
 * 学校・期生・ステージを 選ぶと、学生 × 場面の 表・止まって いる 人・つまずいた 言葉が 出る。
 */
export function ClassProgress() {
  const [university, setUniversity] = useState<string>(UNIVERSITIES[0]);
  const [cohort, setCohort] = useState<number>(COHORTS[0]);
  const [stageNo, setStageNo] = useState(1);
  const [loaded, setLoaded] = useState<Load | null>(null);
  const key = `${university}:${cohort}`;
  // 学校・期生を かえた 直後は、前の クラスの 表を 出さない（読み終わるまで 何も 出さない）
  const load = loaded?.key === key ? loaded : null;
  const [now, setNow] = useState(() => Date.now());
  const stage = ADMIN_STAGES.find((s) => s.no === stageNo) ?? ADMIN_STAGES[0]!;

  const reload = useCallback(
    () =>
      fetchClassProgress(university, cohort).then((res) => {
        const k = `${university}:${cohort}`;
        setNow(Date.now());
        setLoaded(
          res.ok
            ? { key: k, state: "ok", rows: res.rows, at: new Date() }
            : { key: k, state: "error" },
        );
      }),
    [university, cohort],
  );

  useEffect(() => {
    const first = window.setTimeout(() => void reload(), 0);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, RELOAD_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [reload]);

  const rows = load?.state === "ok" ? load.rows : NO_ROWS;
  const ids = useMemo(() => stage.sections.map((s) => s.id), [stage]);
  const table = useMemo(() => buildClassTable(rows, stage.id, ids), [rows, stage.id, ids]);
  const stuck = useMemo(() => stuckStudents(rows, now), [rows, now]);
  const words = useMemo(() => hardWords(rows, { limit: 10 }), [rows]);

  return (
    <section
      className="glass text-ink flex flex-col gap-4 rounded-[24px] p-5"
      data-testid="admin-class"
    >
      <h2 className="text-xl font-extrabold">
        <RubyText text={t("admin.classTitle")} />
      </h2>
      <p className="text-cocoa font-bold">
        <RubyText text={t("admin.classHelp")} />
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <Picker
          label={t("settings.school")}
          value={university}
          onChange={setUniversity}
          options={UNIVERSITIES.map((u) => ({ value: u, label: u }))}
          testid="admin-class-school"
        />
        <Picker
          label={t("settings.cohort")}
          value={String(cohort)}
          onChange={(v) => setCohort(Number(v))}
          options={COHORTS.map((c) => ({
            value: String(c),
            label: t("settings.cohortN", { n: c }),
          }))}
          testid="admin-class-cohort"
        />
        <Picker
          label={t("admin.classStage")}
          value={String(stageNo)}
          onChange={(v) => setStageNo(Number(v))}
          options={ADMIN_STAGES.map((s) => ({
            value: String(s.no),
            label: t("admin.classStageN", { n: s.no }),
          }))}
          testid="admin-class-stage"
        />
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void reload()}
          data-testid="admin-class-reload"
        >
          <RubyText text={t("admin.classReload")} />
        </button>
        {load?.state === "ok" && (
          <span className="text-cocoa text-sm font-bold" data-testid="admin-class-updated">
            <RubyText
              text={t("admin.classUpdated", {
                time: load.at.toLocaleTimeString("ja-JP", { hour12: false }),
              })}
            />
          </span>
        )}
      </div>

      {load?.state === "error" && (
        <p className="font-extrabold text-[#c43a4b]" data-testid="admin-class-error">
          <RubyText text={t("admin.classErr")} />
        </p>
      )}

      {load?.state === "ok" && table.length === 0 && (
        <p className="text-cocoa font-bold" data-testid="admin-class-empty">
          <RubyText text={t("admin.classEmpty")} />
        </p>
      )}

      {load?.state === "ok" && table.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="cream-box rounded-2xl p-3.5" data-testid="admin-class-stuck">
              <h3 className="mb-1 font-extrabold">
                <RubyText text={t("admin.classStuckTitle")} />
              </h3>
              {stuck.length === 0 ? (
                <p className="text-cocoa font-bold">
                  <RubyText text={t("admin.classStuckNone")} />
                </p>
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {stuck.map((s) => (
                    <li key={s.id} className="font-bold" data-testid="admin-class-stuck-item">
                      <RubyText
                        text={t("admin.classStuckItem", {
                          name: s.name,
                          section: sectionTitle(s.stageId, s.sectionId),
                          min: s.minutes,
                        })}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="cream-box rounded-2xl p-3.5" data-testid="admin-class-words">
              <h3 className="mb-1 font-extrabold">
                <RubyText text={t("admin.classWordsTitle")} />
              </h3>
              {words.length === 0 ? (
                <p className="text-cocoa font-bold">
                  <RubyText text={t("admin.classWordsNone")} />
                </p>
              ) : (
                <ol className="flex flex-col gap-0.5">
                  {words.map((w) => (
                    <li key={w.id} className="font-bold" data-testid="admin-class-word">
                      <RubyText
                        text={t("admin.classWordsItem", {
                          word: wordById(w.id)?.word ?? w.id,
                          n: w.n,
                        })}
                      />
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          <p className="text-cocoa text-sm font-bold">
            <RubyText text={t("admin.classLegend")} />
          </p>
          <div className="overflow-x-auto rounded-2xl border-2 border-[#e6d4b3] bg-white">
            <table className="border-collapse text-sm" data-testid="admin-class-table">
              <thead>
                <tr className="bg-[#f8efdc]">
                  <th className="sticky left-0 z-[1] min-w-28 border-b-2 border-[#e6d4b3] bg-[#f8efdc] px-2 py-1.5 text-left font-extrabold">
                    <RubyText text={t("admin.className")} />
                  </th>
                  {stage.sections.map((s, i) => (
                    <th
                      key={s.id}
                      className="w-24 min-w-24 border-b-2 border-l border-[#e6d4b3] px-1 py-1 align-bottom font-bold"
                      title={s.title}
                    >
                      <span className="block text-base font-extrabold">{i + 1}</span>
                      <span className="block text-[11px] leading-snug">
                        <RubyText text={s.title} />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.map((st) => (
                  <tr key={st.id} data-testid="admin-class-row">
                    <th className="sticky left-0 z-[1] border-t border-[#efe2c8] bg-white px-2 py-1.5 text-left font-extrabold whitespace-nowrap">
                      {st.name}
                    </th>
                    {stage.sections.map((s) => (
                      <CellView key={s.id} cell={st.cells[s.id]!} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function CellView({ cell }: { cell: Cell }) {
  // いま 居る 場面は 明るい 黄色（字は こげ茶のまま 読める）
  const tone = cell.current ? "bg-[#ffe08a] ring-2 ring-[#d99a00] ring-inset" : "";
  return (
    <td
      className={`border-t border-l border-[#efe2c8] px-1 py-1 text-center align-middle ${tone}`}
      data-testid="admin-class-cell"
      data-state={cell.state}
      data-current={cell.current}
    >
      {cell.state !== "none" && (
        <div className="flex flex-col items-center leading-tight">
          <span
            className={`text-lg font-extrabold ${cell.state === "done" ? "text-[#157a4e]" : "text-[#b86a00]"}`}
          >
            {cell.state === "done" ? "✓" : "▶"}
          </span>
          <span className="flex flex-wrap justify-center gap-x-1 text-xs font-bold">
            {cell.hint > 0 && <span>💡{cell.hint}</span>}
            {cell.wrong > 0 && <span className="text-[#c43a4b]">✕{cell.wrong}</span>}
            {cell.checkTotal !== null && (
              <span>
                ★{cell.checkOk ?? 0}/{cell.checkTotal}
              </span>
            )}
          </span>
        </div>
      )}
    </td>
  );
}

function Picker({
  label,
  value,
  onChange,
  options,
  testid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  testid: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-bold">
        <RubyText text={label} />
      </span>
      <select
        className="input py-2"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testid}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

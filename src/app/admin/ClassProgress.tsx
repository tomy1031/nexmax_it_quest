import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminHeading } from "@/app/admin/parts";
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
      className="glass text-ink flex flex-col gap-3.5 rounded-[28px] p-5 sm:p-6"
      data-testid="admin-class"
    >
      <AdminHeading title={t("admin.classTitle")} />
      <p className="text-cocoa leading-[1.9] font-bold">
        <RubyText text={t("admin.classHelp")} />
      </p>

      <div className="cream-box flex flex-wrap items-end gap-3 rounded-[20px] px-4 pt-2 pb-3.5">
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
            label: s.label || s.title,
          }))}
          testid="admin-class-stage"
          wide
        />
        <button
          type="button"
          className="btn btn-teal min-h-12 px-5 text-lg"
          onClick={() => void reload()}
          data-testid="admin-class-reload"
        >
          <RubyText text={t("admin.classReload")} />
        </button>
        {load?.state === "ok" && (
          <span
            className="text-cocoa self-center pt-6 leading-[1.9] font-bold"
            data-testid="admin-class-updated"
          >
            <RubyText
              text={t("admin.classUpdated", {
                time: load.at.toLocaleTimeString("ja-JP", { hour12: false }),
              })}
            />
          </span>
        )}
      </div>

      {load?.state === "error" && (
        <p
          className="bg-coral-soft text-coral-deep rounded-2xl px-4 py-2 text-lg leading-[1.9] font-extrabold"
          data-testid="admin-class-error"
        >
          <RubyText text={t("admin.classErr")} />
        </p>
      )}

      {load?.state === "ok" && table.length === 0 && (
        <p
          className="cream-box text-cocoa rounded-2xl px-4 py-3 text-lg leading-[1.9] font-bold"
          data-testid="admin-class-empty"
        >
          <RubyText text={t("admin.classEmpty")} />
        </p>
      )}

      {load?.state === "ok" && table.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div
              className="bg-amber-soft border-amber-btn/35 rounded-[20px] border-[1.5px] px-4 pt-2 pb-3.5"
              data-testid="admin-class-stuck"
            >
              <h3 className="text-amber-deep mb-1 text-lg leading-[1.9] font-extrabold">
                <RubyText text={t("admin.classStuckTitle")} />
              </h3>
              {stuck.length === 0 ? (
                <p className="text-cocoa leading-[1.9] font-bold">
                  <RubyText text={t("admin.classStuckNone")} />
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {stuck.map((s) => (
                    <li
                      key={s.id}
                      className="bg-paper text-ink border-amber-btn/30 flex min-h-11 items-center gap-2 rounded-2xl border-[1.5px] px-3 leading-[1.9] font-extrabold"
                      data-testid="admin-class-stuck-item"
                    >
                      <span
                        aria-hidden
                        className="bg-amber-btn grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm leading-none font-black text-white"
                      >
                        !
                      </span>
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
            <div
              className="bg-grape-soft border-grape-btn/30 rounded-[20px] border-[1.5px] px-4 pt-2 pb-3.5"
              data-testid="admin-class-words"
            >
              <h3 className="text-grape-deep mb-1 text-lg leading-[1.9] font-extrabold">
                <RubyText text={t("admin.classWordsTitle")} />
              </h3>
              {words.length === 0 ? (
                <p className="text-cocoa leading-[1.9] font-bold">
                  <RubyText text={t("admin.classWordsNone")} />
                </p>
              ) : (
                <ol className="flex flex-wrap gap-1.5">
                  {words.map((w, i) => (
                    <li
                      key={w.id}
                      className="bg-paper text-ink border-grape-btn/25 flex min-h-11 items-center gap-2 rounded-2xl border-[1.5px] py-0.5 pr-3.5 pl-2 leading-[1.9] font-extrabold"
                      data-testid="admin-class-word"
                    >
                      <span
                        aria-hidden
                        className="bg-grape-btn grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm leading-none font-black text-white tabular-nums"
                      >
                        {i + 1}
                      </span>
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

          {/* しるしの 意味（色だけでなく 文字でも 分かる） */}
          <div className="text-cocoa flex flex-wrap items-center gap-x-3 gap-y-1 leading-[1.9] font-bold">
            <span className="pill pill-teal gap-1.5 px-3 py-0.5 text-sm leading-[1.75]">
              <RubyText text={t("admin.classHere")} />
            </span>
            <RubyText text={t("admin.classLegend")} />
          </div>
          <div className="soft-scroll border-line bg-paper overflow-x-auto rounded-[20px] border-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.7)]">
            <table
              className="border-separate border-spacing-0 text-sm"
              data-testid="admin-class-table"
            >
              <thead>
                <tr>
                  <th className="bg-teal-btn sticky left-0 z-[1] min-w-32 rounded-tl-[17px] px-3 py-2 text-left align-bottom text-base font-extrabold text-white">
                    <RubyText text={t("admin.className")} />
                  </th>
                  {stage.sections.map((s, i) => (
                    <th
                      key={s.id}
                      className="bg-teal-btn border-teal-deep/40 w-28 min-w-28 border-l px-1.5 pt-1.5 pb-2 align-top font-bold text-white"
                      title={s.title}
                    >
                      <span className="mx-auto mb-0.5 grid h-7 w-7 place-items-center rounded-full bg-white/20 text-base leading-none font-extrabold tabular-nums">
                        {i + 1}
                      </span>
                      <span className="block text-[13px] leading-[1.7]">
                        <RubyText text={s.title} />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.map((st, r) => (
                  <tr key={st.id} data-testid="admin-class-row">
                    <th
                      className={`border-line sticky left-0 z-[1] h-14 border-t-[1.5px] px-3 text-left text-base font-extrabold whitespace-nowrap ${r % 2 ? "bg-paper-2" : "bg-paper"}`}
                    >
                      {st.name}
                    </th>
                    {stage.sections.map((s) => (
                      <CellView key={s.id} cell={st.cells[s.id]!} odd={r % 2 === 1} />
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

function CellView({ cell, odd }: { cell: Cell; odd: boolean }) {
  // いま 居る 場面は、うすい ティールの 地＋「今 ここ」の 札（色と 文字の 両方で 分かる）
  const tone = cell.current
    ? "bg-teal-soft shadow-[inset_0_0_0_2.5px_var(--color-teal-btn)]"
    : odd
      ? "bg-paper-2"
      : "bg-paper";
  return (
    <td
      className={`border-line h-14 border-t-[1.5px] border-l px-1 py-1.5 text-center align-middle ${tone}`}
      data-testid="admin-class-cell"
      data-state={cell.state}
      data-current={cell.current}
    >
      {cell.state !== "none" && (
        <div className="flex flex-col items-center gap-1 leading-tight">
          {cell.current ? (
            <span className="pill pill-teal gap-1 px-2.5 py-0.5 text-[13px] leading-[1.75] whitespace-nowrap">
              {cell.state === "done" ? "✓" : "▶"}
              <RubyText text={t("admin.classHere")} />
            </span>
          ) : (
            <span
              className={`pill px-3 py-0.5 text-base leading-snug ${cell.state === "done" ? "pill-leaf" : "pill-amber"}`}
            >
              {cell.state === "done" ? "✓" : "▶"}
            </span>
          )}
          {(cell.hint > 0 || cell.wrong > 0 || cell.checkTotal !== null) && (
            <span className="flex flex-wrap justify-center gap-1 text-[13px] font-extrabold tabular-nums">
              {cell.hint > 0 && (
                <span className="bg-amber-soft text-amber-deep rounded-md px-1">💡{cell.hint}</span>
              )}
              {cell.wrong > 0 && (
                <span className="bg-coral-soft text-coral-deep rounded-md px-1">✕{cell.wrong}</span>
              )}
              {cell.checkTotal !== null && (
                <span className="bg-leaf-soft text-leaf-deep rounded-md px-1">
                  ★{cell.checkOk ?? 0}/{cell.checkTotal}
                </span>
              )}
            </span>
          )}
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
  wide,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  testid: string;
  wide?: boolean;
}) {
  return (
    <label className={`flex flex-col ${wide ? "min-w-56 flex-1" : "min-w-32"}`}>
      <span className="leading-[1.9] font-extrabold">
        <RubyText text={label} />
      </span>
      <select
        className="input h-12 py-0 text-lg"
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

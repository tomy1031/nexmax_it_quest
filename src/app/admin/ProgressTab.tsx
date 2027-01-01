import { useMemo, useState } from "react";
import { AdminLoading, Picker } from "@/app/admin/parts";
import { RecordTable } from "@/app/admin/RecordTable";
import { StudentFace } from "@/app/admin/StudentFace";
import { ADMIN_STAGES, sectionTitle } from "@/app/admin/stages";
import { useClassPhotos, type ProgressLoad } from "@/app/admin/use-class-data";
import {
  buildClassTable,
  hardWords,
  latestStage,
  stuckStudents,
  type Cell,
  type ClassRow,
} from "@/lib/progress-rules";
import { t } from "@/lib/t";
import "@/lib/dict";
import { wordById } from "@/lib/words";
import { RubyText } from "@/ui/RubyText";

const NO_ROWS: ClassRow[] = [];
/** ステージの 選ぶ 所の「半年の 記録」の 番号（ステージの 番号と 重ならない）。 */
const RECORD = -1;

/**
 * 進み具合の タブ（docs/design/05_先生の画面.md §3・§8）。
 * 学校・期生は 上の 帯で 選ぶ。読むのは 管理者の 画面（30秒ごと）。ここでは ステージを 選ぶと、
 * 学生 × 場面の 表・止まって いる 人・つまずいた 言葉が 出る。
 */
export function ProgressTab({
  load,
  now,
  university,
  cohort,
}: {
  load: ProgressLoad | null;
  now: number;
  university: string;
  cohort: number;
}) {
  // RECORD = 半年の 記録（§15。ステージの 代わりに 宿題と テストの 列を 出す）
  const [chosen, setChosen] = useState<number | null>(null);
  // はじめは、学生が いちばん 最近 進めた ステージを 開く（読めた ときに 1回だけ 決める。30秒ごとの 更新では 動かさない）
  if (chosen === null && load?.state === "ok") {
    const id = latestStage(load.rows, new Set(ADMIN_STAGES.map((s) => s.id)));
    setChosen((ADMIN_STAGES.find((s) => s.id === id) ?? ADMIN_STAGES[0]!).no);
  }
  const stageNo = chosen ?? ADMIN_STAGES[0]!.no;
  const isRecord = stageNo === RECORD;
  const stage = ADMIN_STAGES.find((s) => s.no === stageNo) ?? ADMIN_STAGES[0]!;

  const rows = load?.state === "ok" ? load.rows : NO_ROWS;
  const ids = useMemo(() => stage.sections.map((s) => s.id), [stage]);
  const table = useMemo(() => buildClassTable(rows, stage.id, ids), [rows, stage.id, ids]);
  const stuck = useMemo(() => stuckStudents(rows, now), [rows, now]);
  const words = useMemo(() => hardWords(rows, { limit: 10 }), [rows]);
  const studentIds = useMemo(() => table.map((st) => st.id), [table]);
  const photos = useClassPhotos(studentIds);

  return (
    <section
      className="glass-rainbow text-ink flex flex-col gap-4 rounded-[26px] p-5"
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
          label={t("admin.classStage")}
          value={String(stageNo)}
          onChange={(v) => setChosen(Number(v))}
          options={[
            ...ADMIN_STAGES.map((s) => ({
              value: String(s.no),
              label: s.label || s.title,
            })),
            { value: String(RECORD), label: t("rec.option") },
          ]}
          testid="admin-class-stage"
        />
      </div>

      {isRecord && <RecordTable load={load} university={university} cohort={cohort} />}

      {!isRecord && !load && <AdminLoading />}

      {!isRecord && load?.state === "error" && (
        <p className="font-extrabold text-[#c43a4b]" data-testid="admin-class-error">
          <RubyText text={t("admin.classErr")} />
        </p>
      )}

      {!isRecord && load?.state === "ok" && table.length === 0 && (
        <p className="text-cocoa font-bold" data-testid="admin-class-empty">
          <RubyText text={t("admin.classEmpty")} />
        </p>
      )}

      {!isRecord && load?.state === "ok" && table.length > 0 && (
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
                      <span className="flex items-center gap-2">
                        <StudentFace name={st.name} url={photos[st.id]} />
                        {st.name}
                      </span>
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

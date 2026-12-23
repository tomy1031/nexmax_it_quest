import { useMemo } from "react";
import {
  BAR_DARK,
  BAR_LIGHT,
  BAR_TRACK,
  stageName,
  stageShort,
  whereName,
} from "@/app/admin/labels";
import { AnswersNotice, Card, KindTag, RateBar, StatTile } from "@/app/admin/parts";
import { ADMIN_STAGES, sectionTitle } from "@/app/admin/stages";
import type { AnswersLoad, ProgressLoad } from "@/app/admin/use-class-data";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import {
  firstTryRate,
  hardItems,
  hardMinStudents,
  stageProgress,
  summarizeItems,
  summarizeStudents,
  type ItemSummary,
} from "@/lib/class-answers";
import { groupStudents, hardWords, stuckStudents, type ClassRow } from "@/lib/progress-rules";
import { t } from "@/lib/t";
import "@/lib/dict";
import { wordById } from "@/lib/words";
import { RubyText } from "@/ui/RubyText";

const NO_ANSWERS: ClassAnswerRow[] = [];
const NO_ROWS: ClassRow[] = [];

/**
 * まとめの タブ（docs/design/05_先生の画面.md §8）: 次の 授業で 何を 取り上げるか。
 * 数の 札 4つ・つまずいた 問題・つまずいた 言葉・止まって いる 人・ステージごとの 進み。
 */
export function SummaryTab({
  answers,
  progress,
  now,
  players,
  onOpenItem,
}: {
  answers: AnswersLoad | null;
  progress: ProgressLoad | null;
  now: number;
  players: number;
  onOpenItem: (item: ItemSummary) => void;
}) {
  const rows = answers?.state === "ok" ? answers.rows : NO_ANSWERS;
  const prog = progress?.state === "ok" ? progress.rows : NO_ROWS;
  const items = useMemo(() => summarizeItems(rows), [rows]);
  const hard = useMemo(() => hardItems(items, players), [items, players]);
  const students = useMemo(() => summarizeStudents(rows, prog, ADMIN_STAGES), [rows, prog]);
  const cleared = students.reduce((n, s) => n + s.cleared, 0);
  const rate = useMemo(() => firstTryRate(rows), [rows]);
  const words = useMemo(() => hardWords(prog, { limit: 10 }), [prog]);
  const stuck = useMemo(() => stuckStudents(prog, now), [prog, now]);
  const stages = useMemo(() => stageProgress(prog, ADMIN_STAGES), [prog]);
  const classSize = groupStudents(prog).length;

  return (
    <div className="flex flex-col gap-5" data-testid="admin-summary">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t("admin.statPlayers")}
          value={String(players)}
          unit={t("admin.unitPeople")}
          note={classSize ? t("admin.statPlayersNote", { n: classSize }) : undefined}
          testid="admin-stat-players"
        />
        <StatTile
          label={t("admin.statCleared")}
          value={String(cleared)}
          unit={t("admin.unitTimes")}
          testid="admin-stat-cleared"
        />
        <StatTile
          label={t("admin.statAnswers")}
          value={rows.length.toLocaleString("ja-JP")}
          unit={t("admin.unitCount")}
          testid="admin-stat-answers"
        />
        <StatTile
          label={t("admin.statFirstOk")}
          value={rate === null ? "—" : String(Math.round(rate * 100))}
          unit={rate === null ? undefined : "%"}
          note={t("admin.statFirstOkNote")}
          testid="admin-stat-firstok"
        />
      </div>

      <Card title={t("admin.nextTitle")} help={t("admin.nextHelp")} testid="admin-next">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-2">
            <h3 className="font-extrabold">
              <RubyText text={t("admin.hardItemsTitle")} />
            </h3>
            {answers?.state !== "ok" ? (
              <AnswersNotice state={answers ? "error" : "loading"} />
            ) : rows.length === 0 ? (
              <AnswersNotice state="empty" />
            ) : hard.length === 0 ? (
              <p className="cream-box text-cocoa rounded-2xl px-4 py-3 font-bold">
                <RubyText text={t("admin.hardItemsNone", { n: hardMinStudents(players) })} />
              </p>
            ) : (
              <ol className="flex flex-col gap-2" data-testid="admin-hard-items">
                {hard.map((it, i) => (
                  <li key={it.key}>
                    <button
                      type="button"
                      className="flex w-full items-start gap-3 rounded-2xl border-2 border-[#e6d4b3] bg-white px-3 py-2.5 text-left transition hover:border-[#1f74c4] focus-visible:outline-3 focus-visible:outline-[#f5bf3b]"
                      onClick={() => onOpenItem(it)}
                      data-testid="admin-hard-item"
                      data-item={it.itemId}
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5e4434] text-sm font-extrabold text-white">
                        {i + 1}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <KindTag kind={it.kind} />
                          <span className="text-cocoa text-xs font-bold">
                            <RubyText
                              text={t("admin.where", {
                                stage: stageShort(it.stageId),
                                section: whereName(it.stageId, it.sectionId),
                              })}
                            />
                          </span>
                        </span>
                        <span className="line-clamp-2 leading-[1.9] font-extrabold">
                          <RubyText text={it.label} />
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1 pt-1">
                        <RateBar rate={it.firstOkRate} />
                        <span className="text-cocoa text-xs font-bold">
                          <RubyText text={t("admin.itemPeople", { n: it.students })} />
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {answers?.state === "ok" && hard.length > 0 && (
              <p className="text-cocoa text-xs font-bold">
                <RubyText text={t("admin.hardItemsNote", { n: hardMinStudents(players) })} />
              </p>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="cream-box rounded-2xl p-3.5" data-testid="admin-summary-words">
              <h3 className="mb-1 font-extrabold">
                <RubyText text={t("admin.classWordsTitle")} />
              </h3>
              {words.length === 0 ? (
                <p className="text-cocoa font-bold">
                  <RubyText text={t("admin.classWordsNone")} />
                </p>
              ) : (
                <ol className="flex flex-wrap gap-1.5">
                  {words.map((w) => (
                    <li
                      key={w.id}
                      className="rounded-full border-2 border-[#e6d4b3] bg-white px-2.5 py-0.5 text-sm font-bold"
                    >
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
            <div className="cream-box rounded-2xl p-3.5" data-testid="admin-summary-stuck">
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
                    <li key={s.id} className="font-bold">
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
          </div>
        </div>
      </Card>

      <Card title={t("admin.stagesTitle")} testid="admin-stages">
        {stages.length === 0 ? (
          <p className="text-cocoa font-bold">
            <RubyText text={t("admin.stagesNone")} />
          </p>
        ) : (
          <>
            <div className="text-cocoa flex flex-wrap gap-4 text-sm font-bold">
              <Legend color={BAR_DARK} label={t("admin.legendDone")} />
              <Legend color={BAR_LIGHT} label={t("admin.legendDoing")} />
            </div>
            <ul className="flex flex-col gap-2.5">
              {stages.map((s) => {
                const total = Math.max(classSize, s.done + s.doing, 1);
                return (
                  <li
                    key={s.stageId}
                    className="grid grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] items-center gap-3"
                    data-testid="admin-stage-bar"
                  >
                    <span className="truncate text-sm font-extrabold" title={stageName(s.stageId)}>
                      <RubyText text={stageName(s.stageId)} />
                    </span>
                    <span
                      className="flex h-4 min-w-0 gap-[2px] overflow-hidden rounded-full"
                      style={{ background: BAR_TRACK }}
                      title={t("admin.stageCount", { done: s.done, doing: s.doing, total })}
                    >
                      {s.done > 0 && (
                        <span
                          className="h-full rounded-full"
                          style={{ width: `${(s.done / total) * 100}%`, background: BAR_DARK }}
                        />
                      )}
                      {s.doing > 0 && (
                        <span
                          className="h-full rounded-full"
                          style={{ width: `${(s.doing / total) * 100}%`, background: BAR_LIGHT }}
                        />
                      )}
                    </span>
                    <span className="text-cocoa text-sm font-bold whitespace-nowrap">
                      <RubyText
                        text={t("admin.stageCount", { done: s.done, doing: s.doing, total })}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-5 rounded-full" style={{ background: color }} aria-hidden />
      <RubyText text={label} />
    </span>
  );
}

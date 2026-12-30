import { useMemo } from "react";
import {
  BAR_DARK,
  BAR_TRACK,
  sectionOrder,
  shownResult,
  stageName,
  stagesWithAnswers,
  whereName,
} from "@/app/admin/labels";
import {
  AnswersNotice,
  Card,
  KindTag,
  Picker,
  RateBar,
  ResultMark,
  StudentText,
} from "@/app/admin/parts";
import type { AnswersLoad } from "@/app/admin/use-class-data";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import { sortItemsBySection, summarizeItems, type ItemSummary } from "@/lib/class-answers";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

const NO_ANSWERS: ClassAnswerRow[] = [];

/** 答えの 分布で 見る 種類（ほかの 書く・話すは 学生ごとの 答えを 見る）。 */
const OPEN_KINDS = new Set(["write", "speak"]);

/**
 * 問題の タブ（§8）: どの 問題が むずかしいか。ステージを 選ぶと、場面の 順に 問題が 並ぶ。
 * 「答えを 見る」で、選ぶ 問題は 答えごとの 人数、書く・話す 問題は 学生ごとの 答えと ○△✕。
 */
export function ItemsTab({
  answers,
  stageId,
  onStage,
  openKey,
  onOpen,
}: {
  answers: AnswersLoad | null;
  stageId: string | null;
  onStage: (id: string) => void;
  openKey: string | null;
  onOpen: (key: string | null) => void;
}) {
  const rows = answers?.state === "ok" ? answers.rows : NO_ANSWERS;
  const stages = useMemo(() => stagesWithAnswers(rows), [rows]);
  const stage = stageId && stages.includes(stageId) ? stageId : (stages[0] ?? null);
  const items = useMemo(() => {
    if (!stage) return [];
    const order = sectionOrder(stage);
    return sortItemsBySection(summarizeItems(rows.filter((r) => r.stage_id === stage)), order);
  }, [rows, stage]);

  // 場面ごとに まとめる（並びは もう 場面の 順）
  const sections: { id: string; items: ItemSummary[] }[] = [];
  for (const it of items) {
    const last = sections[sections.length - 1];
    if (last?.id === it.sectionId) last.items.push(it);
    else sections.push({ id: it.sectionId, items: [it] });
  }

  return (
    <Card title={t("admin.tabItems")} help={t("admin.itemsHelp")} testid="admin-items">
      {answers?.state !== "ok" && <AnswersNotice state={answers ? "error" : "loading"} />}
      {answers?.state === "ok" && rows.length === 0 && <AnswersNotice state="empty" />}
      {stage && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <Picker
              label={t("admin.filterStage")}
              value={stage}
              onChange={onStage}
              options={stages.map((id) => ({ value: id, label: stageName(id) }))}
              testid="admin-items-stage"
            />
          </div>
          <div className="flex flex-col gap-4">
            {sections.map((sec) => (
              <section key={sec.id} className="flex flex-col gap-2">
                <h3 className="border-b-2 border-[#e6d4b3] pb-1 font-extrabold">
                  <RubyText text={whereName(stage, sec.id)} />
                </h3>
                <ul className="flex flex-col gap-2">
                  {sec.items.map((it) => (
                    <ItemLine
                      key={it.key}
                      it={it}
                      open={openKey === it.key}
                      onToggle={() => onOpen(openKey === it.key ? null : it.key)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

function ItemLine({
  it,
  open,
  onToggle,
}: {
  it: ItemSummary;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <li
      className={`overflow-hidden rounded-2xl border-2 bg-white ${open ? "border-[#1f74c4]" : "border-[#e6d4b3]"}`}
      data-testid="admin-item"
      data-item={it.itemId}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-3 py-2.5 md:grid-cols-[minmax(0,1fr)_12rem_10rem_9rem]">
        <span className="flex min-w-0 items-start gap-2">
          <KindTag kind={it.kind} />
          <span className="min-w-0 leading-[1.9] font-extrabold">
            <RubyText text={it.label} />
          </span>
        </span>
        <span className="flex flex-col items-end text-xs font-bold">
          <span className="text-cocoa">
            <RubyText text={t("admin.colFirstOk")} />
          </span>
          <RateBar rate={it.firstOkRate} />
        </span>
        <span className="text-cocoa flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold whitespace-nowrap">
          <RubyText text={t("admin.itemPeople", { n: it.students })} />
          <RubyText text={t("admin.triesAvg", { n: it.avgTries.toFixed(1) })} />
          {it.enHintStudents > 0 && (
            <span
              className="rounded-full bg-[#5c463a] px-2 pt-1 pb-0.5 text-xs leading-snug font-extrabold text-white"
              data-testid="admin-item-en-hint"
            >
              <RubyText text={t("admin.enHintPeople", { n: it.enHintStudents })} />
            </span>
          )}
        </span>
        <button
          type="button"
          className="btn btn-sub justify-self-end px-4 py-1.5 text-sm md:w-full"
          aria-expanded={open}
          onClick={onToggle}
          data-testid="admin-item-open"
        >
          <BtnIcon name="eyes" />
          <RubyText text={open ? t("admin.hideAnswers") : t("admin.showAnswers")} />
        </button>
      </div>
      {open && (
        <div
          className="border-t-2 border-[#efe2c8] bg-[#fbf5ea] px-3 py-3"
          data-testid="admin-item-answers"
        >
          {OPEN_KINDS.has(it.kind) ? <ByStudent it={it} /> : <Distribution it={it} />}
        </div>
      )}
    </li>
  );
}

/** 選ぶ 問題: 答えごとの 人数（正解に 印）。 */
function Distribution({ it }: { it: ItemSummary }) {
  const max = Math.max(1, ...it.answers.map((a) => a.students));
  return (
    <ul className="flex flex-col gap-2">
      {it.answers.map((a) => (
        <li
          key={a.answer}
          className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,14rem)_auto] items-center gap-3"
          data-testid="admin-item-choice"
        >
          <span className="flex min-w-0 items-start gap-2">
            <ResultMark
              result={shownResult({ item_id: it.itemId, result: a.ok ? "ok" : a.result })}
              small
            />
            <StudentText text={a.answer} className="min-w-0 font-bold" />
          </span>
          <span
            className="h-3 overflow-hidden rounded-full"
            style={{ background: BAR_TRACK }}
            aria-hidden
          >
            <span
              className="block h-full rounded-full"
              style={{ width: `${(a.students / max) * 100}%`, background: BAR_DARK }}
            />
          </span>
          <span className="text-sm font-extrabold whitespace-nowrap">
            <RubyText text={t("admin.itemPeople", { n: a.students })} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 書く・話す 問題: 学生ごとの 答えと ○△✕（古い 順）。 */
function ByStudent({ it }: { it: ItemSummary }) {
  return (
    <ul className="flex flex-col gap-2">
      {it.byStudent.map((s) => (
        <li
          key={s.id}
          className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3"
          data-testid="admin-item-student"
        >
          <span className="font-extrabold break-all">{s.name}</span>
          <ol className="flex min-w-0 flex-col gap-1.5">
            {s.rows.map((r) => (
              <li key={r.id} className="flex items-start gap-2">
                <ResultMark result={shownResult(r)} small />
                <StudentText text={r.answer} className="min-w-0 flex-1 font-bold" />
                <span className="text-cocoa shrink-0 text-xs font-bold">
                  <RubyText text={t("admin.tryN", { n: r.try })} />
                </span>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  );
}

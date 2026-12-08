import { useState } from "react";
import type { BugTask } from "@/content/schema";
import { t } from "@/lib/t";
import { myIssueNo, myIssueTitle, OWN_BOARD, useMyIssues } from "@/lib/tickets";
import type { BugReportDraft } from "@/stages/stage2/tester-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/**
 * 自分の 席の パソコン画面（テスター業務）。
 * 画面 いっぱいに 出す（tomy さん 2026-12-08「バグの画面が小さすぎてテストしにくい」）。
 * 初めは テストする Webサイト（iframe。やり直しボタンつき）だけを 全画面で 出し、
 * 「報告書を 書く」を 押すと、右に バグ報告書（4項目）が 出る（サイトは 左に 見えた まま）。
 * 書く 練習なので 選択式に せず、自分の 言葉で 整理する（AGENTS.md 必ず守るルール3）。
 */
export function BugDeskPanel({
  tasks,
  task,
  completedIds,
  requiredCount,
  draft,
  onSelectTask,
  onChangeDraft,
  onSubmitReport,
  onFinishStage,
  onClose,
}: {
  tasks: BugTask[];
  task: BugTask;
  completedIds: string[];
  requiredCount: number;
  draft: BugReportDraft;
  onSelectTask: (id: string) => void;
  onChangeDraft: (next: BugReportDraft) => void;
  onSubmitReport: () => void;
  onFinishStage: () => void;
  onClose: () => void;
}) {
  const [iframeKey, setIframeKey] = useState(0);
  const [showHint, setShowHint] = useState(false);
  // バグ報告書を 出して いるか。初めは 出さない（サイトを 全画面で テストする）
  const [writing, setWriting] = useState(false);

  const filled =
    draft.where.trim().length > 0 &&
    draft.action.trim().length > 0 &&
    draft.actual.trim().length > 0 &&
    draft.expected.trim().length > 0;

  const canFinish = completedIds.length >= requiredCount;

  const update = (field: keyof BugReportDraft, value: string) => {
    onChangeDraft({ ...draft, [field]: value });
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#3b2c23]/45 p-1 sm:p-2"
      data-testid="bug-desk-panel"
    >
      <div className="glass pop text-ink flex h-full w-full flex-col overflow-hidden rounded-[20px] border-[3px] border-[#e6d4b3] bg-[#fffdf7] shadow-2xl">
        {/* パソコンの 上バー（右上の メニュー ボタンと 重ならない ように 右余白を あける） */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#efe2c6] bg-[#235d6e] px-4 py-2 text-white sm:pr-36">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full bg-[#1f9b6c] px-3 py-0.5 text-sm font-extrabold text-white">
              💻 <RubyText text={t("tester.pcTitle")} />
            </span>
            <span
              className="rounded-full bg-[#3b2c23]/55 px-3 py-0.5 text-sm font-extrabold text-white"
              data-testid="tester-progress"
            >
              <RubyText
                text={t("tester.progress", {
                  done: completedIds.length,
                  need: requiredCount,
                })}
              />
            </span>
          </div>
          <div className="flex items-center gap-2">
            {canFinish && (
              <button
                type="button"
                className="btn btn-primary min-h-9 px-4 py-1 text-sm"
                onClick={onFinishStage}
                data-testid="tester-finish-stage"
              >
                <RubyText text={t("tester.finishStage")} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost min-h-9 px-3 py-1 text-sm"
              onClick={onClose}
              data-testid="tester-desk-close"
            >
              <RubyText text={t("tester.backToOffice")} />
            </button>
          </div>
        </header>

        {/* 8画面の 切り替えタブ */}
        <div className="flex gap-1.5 overflow-x-auto border-b-2 border-[#efe2c6] bg-[#fff8ea] px-3 py-1.5">
          {tasks.map((item, idx) => {
            const active = item.id === task.id;
            const done = completedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setShowHint(false);
                  setIframeKey((n) => n + 1);
                  onSelectTask(item.id);
                }}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition sm:text-sm ${
                  active
                    ? "bg-[#1f9b6c] text-white shadow-xs"
                    : done
                      ? "bg-[#2f5d50] text-white opacity-90 hover:opacity-100"
                      : "bg-[#5c463a] text-white opacity-80 hover:opacity-100"
                }`}
                data-testid={`bug-tab-${item.id}`}
              >
                <span>{done ? "✓" : `${idx + 1}.`}</span>
                <RubyText text={item.screen} />
              </button>
            );
          })}
        </div>

        {/* メイン領域: 左=テストする画面、右=バグ報告書 */}
        <div
          className={`grid min-h-0 flex-1 gap-2.5 overflow-y-auto p-2 ${writing ? "lg:grid-cols-[1.6fr_1fr]" : ""}`}
          data-writing={writing}
        >
          {/* 左: テストする Webサイト */}
          <section className="flex min-h-[360px] flex-col gap-2 rounded-2xl border-2 border-[#e6d4b3] bg-white p-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-extrabold">
                  🐞 <RubyText text={task.screen} />
                </h2>
                <p className="text-cocoa text-base leading-relaxed font-bold">
                  <GlossText text={task.about} />
                </p>
                <p className="text-ink/85 mt-0.5 text-base leading-relaxed font-bold">
                  <RubyText text={t("tester.usageLabel")} /> <GlossText text={task.usage} />
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  className="btn btn-sub min-h-9 px-3 py-1 text-xs"
                  onClick={() => setShowHint((v) => !v)}
                  data-testid="bug-hint-btn"
                >
                  💡 <RubyText text={t("tester.hintBtn")} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost min-h-9 px-3 py-1 text-xs"
                  onClick={() => setIframeKey((n) => n + 1)}
                  data-testid="bug-reset-btn"
                >
                  ↺ <RubyText text={t("tester.resetSite")} />
                </button>
                <button
                  type="button"
                  className="btn btn-primary min-h-9 px-4 py-1 text-sm"
                  onClick={() => setWriting((v) => !v)}
                  data-testid="bug-write-toggle"
                >
                  {writing ? "⛶ " : "📝 "}
                  <RubyText text={t(writing ? "tester.siteFull" : "tester.writeReport")} />
                </button>
              </div>
            </div>

            {showHint && (
              <div
                className="rounded-xl border-2 border-[#e6c46a] bg-[#fff8dc] px-3 py-2 text-sm leading-relaxed font-bold"
                data-testid="bug-hint-box"
              >
                <GlossText text={task.hint} />
              </div>
            )}

            <div className="min-h-[260px] flex-1 overflow-hidden rounded-xl border-2 border-[#d5c5a6] bg-white">
              <iframe
                key={`${task.id}-${iframeKey}`}
                src={`${BASE}${task.site}`}
                title={task.screen}
                className="h-full min-h-[260px] w-full border-0 bg-white"
                data-testid="bug-iframe"
              />
            </div>
          </section>

          {/* 右: バグ報告書（報告することを整理する） */}
          <section
            className={`cream-box flex-col gap-1.5 overflow-y-auto rounded-2xl p-3 ${writing ? "flex" : "hidden"}`}
            data-testid="bug-report-form"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold">
                📝 <RubyText text={t("tester.reportTitle")} />
              </h3>
              <span className="rounded-full bg-[#5c463a] px-2.5 py-0.5 text-xs font-extrabold text-white">
                <RubyText text={t("tester.reportSub")} />
              </span>
            </div>

            {/* この 画面の 報告で 大事な こと */}
            <p
              className="rounded-xl bg-[#8f6626] px-3 py-1.5 text-sm leading-relaxed font-extrabold text-white sm:text-base"
              data-testid="bug-report-point"
            >
              🎯 <RubyText text={task.report.point} />
            </p>

            {/* ① どの画面で */}
            <label className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold sm:text-sm">
                  ① <RubyText text={t("tester.fieldWhere")} />
                </span>
                <button
                  type="button"
                  className="rounded-full bg-[#235d6e] px-2.5 py-0.5 text-xs font-extrabold text-white hover:bg-[#1a4a58]"
                  onClick={() => update("where", task.screen)}
                  data-testid="bug-fill-screen"
                >
                  <RubyText text={t("tester.fillScreen")} />
                </button>
              </div>
              <input
                type="text"
                value={draft.where}
                onChange={(e) => update("where", e.target.value)}
                placeholder={task.screen}
                className="rounded-xl border-2 border-[#d9c49d] bg-white px-3 py-1.5 text-sm font-bold text-[#3b2c23] focus:border-[#1f9b6c] focus:outline-none sm:text-base"
                data-testid="bug-input-where"
              />
            </label>

            {/* ② 何をしたか */}
            <label className="flex flex-col gap-0.5">
              <span className="text-xs font-extrabold sm:text-sm">
                ② <RubyText text={t("tester.fieldAction")} />
              </span>
              <input
                type="text"
                value={draft.action}
                onChange={(e) => update("action", e.target.value)}
                placeholder={task.report.action}
                className="rounded-xl border-2 border-[#d9c49d] bg-white px-3 py-1.5 text-sm font-bold text-[#3b2c23] focus:border-[#1f9b6c] focus:outline-none sm:text-base"
                data-testid="bug-input-action"
              />
              <span className="text-cocoa text-xs font-bold sm:text-sm">
                <RubyText text={task.report.action} />
              </span>
            </label>

            {/* ③ どうなったか */}
            <label className="flex flex-col gap-0.5">
              <span className="text-xs font-extrabold sm:text-sm">
                ③ <RubyText text={t("tester.fieldActual")} />
              </span>
              <input
                type="text"
                value={draft.actual}
                onChange={(e) => update("actual", e.target.value)}
                placeholder={task.report.actual}
                className="rounded-xl border-2 border-[#d9c49d] bg-white px-3 py-1.5 text-sm font-bold text-[#3b2c23] focus:border-[#1f9b6c] focus:outline-none sm:text-base"
                data-testid="bug-input-actual"
              />
              <span className="text-cocoa text-xs font-bold sm:text-sm">
                <RubyText text={task.report.actual} />
              </span>
            </label>

            {/* ④ 本当はどうなるか */}
            <label className="flex flex-col gap-0.5">
              <span className="text-xs font-extrabold sm:text-sm">
                ④ <RubyText text={t("tester.fieldExpected")} />
              </span>
              <input
                type="text"
                value={draft.expected}
                onChange={(e) => update("expected", e.target.value)}
                placeholder={task.report.expected}
                className="rounded-xl border-2 border-[#d9c49d] bg-white px-3 py-1.5 text-sm font-bold text-[#3b2c23] focus:border-[#1f9b6c] focus:outline-none sm:text-base"
                data-testid="bug-input-expected"
              />
              <span className="text-cocoa text-xs font-bold sm:text-sm">
                <RubyText text={task.report.expected} />
              </span>
            </label>

            {/* イシューの プレビュー（4つの 欄が、そのまま イシューの 本文に なる。docs/design/09 §2-3） */}
            <IssuePreview task={task} draft={draft} />

            {/* 送る ボタンは、プレビューで 長く なっても 下に はりつけて、いつも 見える 所に 置く（720px の 高さでも） */}
            <div className="sticky -bottom-3 -mx-3 mt-auto -mb-3 flex flex-col gap-1 bg-[#f8efdc]/95 px-3 pt-2 pb-3 backdrop-blur-sm">
              <button
                type="button"
                className="btn btn-primary w-full py-2 text-sm disabled:opacity-50 sm:text-base"
                disabled={!filled}
                onClick={onSubmitReport}
                data-testid="bug-go-report"
              >
                <RubyText text={t("issue.submit")} />
              </button>
              {!filled && (
                <p className="text-cocoa text-center text-xs font-bold">
                  <RubyText text={t("tester.fillAllHelp")} />
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/**
 * GitHub の「New issue」の 形の プレビュー（番号・題・ラベル bug）。本文は 上の 4つの 欄（同じ 文が そのまま 入る）。
 * 欄と ボタンが 1つの 画面に おさまる ように、小さく 出す。本文の 全部は チケットの 画面で 見られる。
 */
function IssuePreview({ task, draft }: { task: BugTask; draft: BugReportDraft }) {
  const issues = useMyIssues((s) => s.issues);
  const start = OWN_BOARD?.goal ?? 1;
  const no = myIssueNo(issues, task.id, start) ?? start + issues.length;
  return (
    <div
      className="shrink-0 overflow-hidden rounded-xl border border-[#d0d7de] bg-white text-[#1f2328]"
      data-testid="issue-preview"
      data-no={no}
    >
      <p className="flex flex-wrap items-center gap-x-2 bg-[#24292f] px-2.5 py-0.5 text-xs leading-[2.2] font-extrabold text-white">
        <span aria-hidden>🐙</span>
        <span>{OWN_BOARD?.repo}</span>
        <span>· New issue</span>
        <span className="ml-auto">
          <RubyText text={t("issue.lead")} />
        </span>
      </p>
      <p className="flex flex-wrap items-center gap-x-2 px-2.5 py-0.5 text-sm leading-[2.2] font-extrabold">
        <RubyText text={myIssueTitle({ screen: task.screen, draft })} />
        <span className="font-bold text-[#57606a]">#{no}</span>
        <span className="rounded-full bg-[#b3261e] px-2 text-xs leading-[1.6] font-extrabold text-white">
          bug
        </span>
      </p>
    </div>
  );
}

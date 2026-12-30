import { Fragment, useEffect, useRef, useState } from "react";
import type { BugTask } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { myIssueNo, myIssueTitle, OWN_BOARD, useMyIssues } from "@/lib/tickets";
import { hintTargetOf, usePlay } from "@/stages/play-store";
import type { BugReportDraft } from "@/stages/stage2/tester-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { testerSiteHtml } from "@/ui/hud/tester-site";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

/**
 * テスト画面（iframe）の 中に 付ける 光（3段の ヒントの 2段目。src/styles/app.css の [data-hint-on] と 同じ 見た目）。
 * テスト画面は 別の ページ なので、親の CSS は 届かない。同じ オリジンの ページに style を 1つ 足す。
 */
const FRAME_GLOW_ID = "nq-hint-glow";
const FRAME_GLOW_CSS = `
@keyframes nq-hint-glow {
  0%, 100% { box-shadow: 0 0 0 3px #f5bf3b, 0 0 0 6px rgb(245 191 59 / 0.25); }
  50% { box-shadow: 0 0 0 3px #f5bf3b, 0 0 14px 8px rgb(245 191 59 / 0.55); }
}
[data-hint-on="1"] { position: relative; z-index: 1; border-radius: 10px; animation: nq-hint-glow 1.3s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  [data-hint-on="1"] { animation: none; box-shadow: 0 0 0 3px #f5bf3b, 0 0 12px 6px rgb(245 191 59 / 0.45); }
}`;

/** テスト画面の 中の lookAt を 光らせる（on の 間だけ。iframe を 読み直しても、あとから 出た 物にも 付ける）。 */
function useFrameGlow(
  frame: React.RefObject<HTMLIFrameElement | null>,
  selector: string,
  on: boolean,
  /** iframe を 作り直した ときに 変わる 値（やり直す・カードを かえる）。 */
  frameKey: string,
) {
  useEffect(() => {
    const el = frame.current;
    if (!el || !on) return;
    let mo: MutationObserver | null = null;
    // 光った 所を 1回だけ 見える 所へ（パソコンの 画面を 下へ、テスト画面の 中も その 所へ）
    let shown = false;
    const apply = () => {
      const doc = el.contentDocument;
      if (!doc?.body) return;
      if (!doc.getElementById(FRAME_GLOW_ID)) {
        const st = doc.createElement("style");
        st.id = FRAME_GLOW_ID;
        st.textContent = FRAME_GLOW_CSS;
        doc.head.appendChild(st);
      }
      doc.querySelectorAll(selector).forEach((x) => {
        if (x.getAttribute("data-hint-on") !== "1") x.setAttribute("data-hint-on", "1");
      });
      const first = doc.querySelector(selector);
      if (first && !shown) {
        shown = true;
        el.scrollIntoView({ block: "nearest", behavior: "smooth" });
        first.scrollIntoView({ block: "center", inline: "nearest" });
      }
      if (!mo) {
        mo = new MutationObserver(apply);
        mo.observe(doc.body, { childList: true, subtree: true });
      }
    };
    const onLoad = () => {
      mo?.disconnect();
      mo = null;
      apply();
    };
    apply();
    el.addEventListener("load", onLoad);
    return () => {
      el.removeEventListener("load", onLoad);
      mo?.disconnect();
      el.contentDocument
        ?.querySelectorAll("[data-hint-on]")
        .forEach((x) => x.removeAttribute("data-hint-on"));
    };
  }, [frame, selector, on, frameKey]);
}

/**
 * 自分の 席の パソコン画面（テスター業務。1日目の 午後の なぞ解き。docs/design/12_1日目の流れ.md §1-5）。
 * 画面 いっぱいに 出す（tomy さん 2026-12-08「バグの画面が小さすぎてテストしにくい」）。
 * - 上の 段は「なぞ」の カード。はじめの requiredCount まいが 今日の なぞ。解くと「解決！」の スタンプ。
 *   今日の なぞを 解くと、残りの カード（おまけ）が 開く（「もっと さがす」）。
 * - 左は なぞの カード（画面の きまり）と テストする Webサイト（iframe）。きまりと 動きを 見くらべて、自分で バグを 見つける。
 *   💡 は 3段の ヒント（1 言葉 → 2 テスト画面の 中の 見る 所が 光る → 3 考え方の 1文）。答えは 出さない。
 * - 「報告書を 書く」を 押すと、右に バグ報告書（4項目）が 出る（サイトは 左に 見えた まま）。
 *   書く 練習なので 選択式に せず、自分の 言葉で 整理する（AGENTS.md 必ず守るルール3）。
 */
export function BugDeskPanel({
  tasks,
  task,
  completedIds,
  requiredCount,
  freshId,
  draft,
  onSelectTask,
  onChangeDraft,
  onSubmitReport,
  onFinishStage,
  onFreshSeen,
  onClose,
}: {
  tasks: BugTask[];
  task: BugTask;
  completedIds: string[];
  requiredCount: number;
  /** いま 解いた ばかりの なぞ（スタンプを ぽんと 押す 動きを 1回だけ 出す）。 */
  freshId?: string | null;
  draft: BugReportDraft;
  onSelectTask: (id: string) => void;
  onChangeDraft: (next: BugReportDraft) => void;
  onSubmitReport: () => void;
  onFinishStage: () => void;
  onFreshSeen?: () => void;
  onClose: () => void;
}) {
  const [iframeKey, setIframeKey] = useState(0);
  // バグ報告書を 出して いるか。初めは 出さない（サイトを 全画面で テストする）
  const [writing, setWriting] = useState(false);
  // スタンプの 動きを 出す なぞ（開いた ときに 1回だけ）
  const [stampId] = useState(() => freshId ?? null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const lookOn = usePlay(hintTargetOf) === task.ladder.look.target;
  useFrameGlow(frameRef, task.lookAt, lookOn, `${task.id}-${iframeKey}`);

  useEffect(() => {
    if (!stampId) return;
    playSfx("ok");
    onFreshSeen?.();
    // 開いた ときに 1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filled =
    draft.where.trim().length > 0 &&
    draft.action.trim().length > 0 &&
    draft.actual.trim().length > 0 &&
    draft.expected.trim().length > 0;

  const solvedToday = tasks
    .slice(0, requiredCount)
    .filter((x) => completedIds.includes(x.id)).length;
  const canFinish = completedIds.length >= requiredCount;
  const solved = completedIds.includes(task.id);
  const taskIdx = tasks.findIndex((x) => x.id === task.id);
  const isBonus = taskIdx >= requiredCount;
  // 今日の なぞを 解くまで、おまけの カードは しまって おく（次に 押す 所を 1つに する）
  const showBonus = canFinish || isBonus;
  const cards = showBonus ? tasks : tasks.slice(0, requiredCount);

  const update = (field: keyof BugReportDraft, value: string) => {
    onChangeDraft({ ...draft, [field]: value });
  };

  return (
    <div
      className="veil pointer-events-auto fixed inset-0 z-20 flex items-center justify-center px-1 pt-[var(--hud-bar)] pb-1 sm:px-2 sm:pb-2"
      data-testid="bug-desk-panel"
    >
      <div className="laptop pop text-ink flex h-full w-full flex-col overflow-hidden">
        {/* パソコンの 上バー */}
        <header className="work-head flex flex-wrap items-center justify-between gap-2 px-5 py-2 text-white">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full bg-[#1f7a55] px-4 pt-2.5 pb-1 text-lg leading-tight font-extrabold text-white">
              <EmojiPic ch="💻" /> <RubyText text={t("tester.pcTitle")} />
            </span>
            <span
              className="flex items-center gap-1.5 rounded-full bg-white/20 px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white"
              data-testid="tester-progress"
              data-done={solvedToday}
            >
              <RubyText
                text={t("tester.progress", {
                  done: solvedToday,
                  need: requiredCount,
                })}
              />
              <span className="flex gap-1" aria-hidden>
                {Array.from({ length: requiredCount }, (_, i) => (
                  <span
                    key={i}
                    className={`h-2.5 w-2.5 rounded-full ${i < solvedToday ? "bg-[#7be0a8]" : "bg-white/30"}`}
                  />
                ))}
              </span>
            </span>
            {canFinish && (
              <span
                className="pop rounded-full bg-[#ffd257] px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-[#3b2c23]"
                data-testid="tester-today-done"
              >
                <EmojiPic ch="🎉" /> <RubyText text={t("tester.todayDone")} />
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {canFinish && (
              <button
                type="button"
                className="btn btn-primary min-h-11 px-5 text-base"
                onClick={onFinishStage}
                data-testid="tester-finish-stage"
              >
                <BtnIcon name="flag" />
                <RubyText text={t("tester.finishStage")} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-sub min-h-11 px-4 text-base"
              onClick={onClose}
              data-testid="tester-desk-close"
            >
              <BtnIcon name="leave" />
              <RubyText text={t("tester.backToOffice")} />
            </button>
          </div>
        </header>

        {/* なぞの カード（今日の 2まい。解くと おまけが 開く）。見つけた バグが ずかんの ように 集まる */}
        <div
          className="flex items-stretch gap-3 overflow-x-auto px-5 pt-3 pb-2"
          data-testid="bug-cards"
        >
          {cards.map((item, idx) => {
            const active = item.id === task.id;
            const done = completedIds.includes(item.id);
            const bonus = idx >= requiredCount;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setIframeKey((n) => n + 1);
                  onSelectTask(item.id);
                }}
                className={`pick-card relative min-h-16 shrink-0 items-center gap-3 py-1.5 pr-4 pl-2 text-left ${done ? "bg-[#cdeedb]!" : ""}`}
                data-on={active ? "true" : undefined}
                data-testid={`bug-tab-${item.id}`}
                data-done={done ? "1" : "0"}
                data-active={active ? "1" : "0"}
              >
                <span
                  className={`grid h-12 w-12 place-items-center rounded-2xl text-3xl ${done ? "bg-white" : "bg-[#fdebc4]"}`}
                  aria-hidden
                >
                  <EmojiText text={item.icon} />
                </span>
                <span className="flex flex-col leading-tight">
                  <span
                    className={`self-start rounded-full px-2.5 pt-1.5 pb-0.5 text-sm font-extrabold text-white ${bonus ? "bg-[#7a56c4]" : "bg-[#1f7a86]"}`}
                  >
                    <RubyText text={bonus ? t("tester.bonus") : t("tester.nazo", { n: idx + 1 })} />
                  </span>
                  <span className="pt-2 text-base font-extrabold">
                    <RubyText text={item.screen} />
                  </span>
                </span>
                {done ? (
                  <span
                    className={`pointer-events-none ml-0.5 inline-block rotate-[-12deg] rounded-full border-[3px] border-[#1f8258] bg-white px-2 pt-1.5 pb-0.5 text-sm leading-tight font-extrabold text-[#1c7a43] ${item.id === stampId ? "bug-stamp" : ""}`}
                    data-testid={`bug-stamp-${item.id}`}
                  >
                    ✓ <RubyText text={t("tester.solved")} />
                  </span>
                ) : (
                  <span className="text-lg font-extrabold text-[#c9b48f]" aria-hidden>
                    ?
                  </span>
                )}
              </button>
            );
          })}
          {!showBonus && tasks.length > requiredCount && (
            <span
              className="flex shrink-0 items-center gap-1 self-center rounded-full bg-[#f3e6cc] px-4 pt-2.5 pb-1 text-sm leading-tight font-extrabold text-[#5c463a]"
              data-testid="bug-more-locked"
            >
              <EmojiPic ch="🔒" />{" "}
              <RubyText text={t("tester.moreNazo", { n: tasks.length - requiredCount })} />
            </span>
          )}
        </div>
        <GlossChips className="px-3 pt-1" texts={cards.map((c) => c.screen)} />

        {/* メイン領域: 左=なぞの カード＋テストする画面、右=バグ報告書 */}
        <div
          className={`grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 pt-2 pb-4 ${writing ? "lg:grid-cols-[1.6fr_1fr]" : ""}`}
          data-writing={writing}
        >
          {/* 左: なぞの カード と テストする Webサイト */}
          <section className="paper-card flex min-h-[360px] flex-col gap-2 px-4 pt-3 pb-4">
            <div
              className="flex flex-wrap items-start justify-between gap-2"
              data-testid="bug-nazo"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#fdebc4] text-4xl"
                  aria-hidden
                >
                  <EmojiText text={task.icon} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="flex flex-wrap items-center gap-2 text-xl font-extrabold">
                    <span
                      className={`rounded-full px-3 pt-2 pb-0.5 text-sm leading-snug font-extrabold text-white ${isBonus ? "bg-[#7a56c4]" : "bg-[#1f7a86]"}`}
                    >
                      <EmojiPic ch="🕵️" />{" "}
                      <RubyText
                        text={isBonus ? t("tester.bonus") : t("tester.nazo", { n: taskIdx + 1 })}
                      />
                    </span>
                    <RubyText text={task.screen} />
                  </h2>
                  {solved ? (
                    <p
                      className="mt-0.5 inline-block rotate-[-3deg] rounded-lg border-[3px] border-[#1f8258] px-2 text-lg font-extrabold text-[#1f883d]"
                      data-testid="bug-nazo-solved"
                    >
                      ✓ <RubyText text={t("tester.solved")} />
                    </p>
                  ) : (
                    <p className="text-ink mt-0.5 text-base leading-relaxed font-extrabold">
                      <EmojiPic ch="🐞" />{" "}
                      <RubyText text={t("tester.nazoLead", { n: task.bugs.length })} />
                      {task.bugs.length > 1 && <RubyText text={t("tester.nazoMany")} />}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  className="btn btn-sub min-h-11 px-4 text-base"
                  onClick={() => setIframeKey((n) => n + 1)}
                  data-testid="bug-reset-btn"
                >
                  <BtnIcon name="again" />↺ <RubyText text={t("tester.resetSite")} />
                </button>
                <button
                  type="button"
                  className="btn btn-primary min-h-11 px-5 text-base"
                  onClick={() => setWriting((v) => !v)}
                  data-testid="bug-write-toggle"
                >
                  <BtnIcon name={writing ? "laptop" : "pencil"} />
                  <RubyText text={t(writing ? "tester.siteFull" : "tester.writeReport")} />
                </button>
              </div>
            </div>

            {/* 画面の きまり（この きまりと 動きが ちがう 所が バグ） */}
            <p
              className="sticky-note mt-1 flex flex-wrap items-start gap-x-2 px-4 pt-3 pb-1.5 text-base leading-relaxed font-bold"
              data-testid="bug-rules"
            >
              <span className="shrink-0 rounded-full bg-[#1f7a86] px-3 pt-2 pb-0.5 text-sm leading-snug font-extrabold text-white">
                <EmojiPic ch="📋" /> <RubyText text={t("tester.rules")} />
              </span>
              <span className="min-w-0 flex-1">
                <GlossText text={task.about} />
              </span>
            </p>

            {/* 3段の ヒント（解いた なぞでは 出さない） */}
            {!solved && <HintLadder key={task.id} ladder={task.ladder} />}

            <div className="paper-card min-h-[260px] flex-1 overflow-hidden rounded-xl">
              <iframe
                ref={frameRef}
                key={`${task.id}-${iframeKey}`}
                srcDoc={testerSiteHtml(task.site)}
                title={task.screen}
                className="h-full min-h-[260px] w-full border-0 bg-white"
                data-testid="bug-iframe"
                data-look={lookOn ? "1" : "0"}
              />
            </div>
          </section>

          {/* 右: バグ報告書（報告することを整理する） */}
          <section
            className={`cream-box flex-col gap-2 overflow-y-auto rounded-[1.6rem] px-4 pt-4 pb-3 ${writing ? "flex" : "hidden"}`}
            data-testid="bug-report-form"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xl font-black text-[#17697a]">
                <EmojiPic ch="📝" /> <RubyText text={t("tester.reportTitle")} />
              </h3>
              <span className="rounded-full bg-[#5c463a] px-3 pt-2 pb-0.5 text-sm leading-snug font-extrabold text-white">
                <RubyText text={t("tester.reportSub")} />
              </span>
            </div>

            {/* この 画面の 報告で 大事な こと */}
            <p
              className="ask-box rounded-[1.6rem] px-4 pt-3 pb-1.5 text-base leading-snug font-extrabold"
              data-testid="bug-report-point"
            >
              <EmojiPic ch="🎯" /> <RubyText text={task.report.point} />
            </p>

            {/* ②③④の つながり（した こと → 見た 結果 → 正しい 結果）と、はじめの 1問の 書き方の 例 */}
            <ReportFlow example={task.report.example} />

            {/* ① どの画面で */}
            <label className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold sm:text-base">
                  ① <RubyText text={t("tester.fieldWhere")} />
                </span>
                <button
                  type="button"
                  className="btn btn-sub px-3 pt-2 pb-0.5 text-sm leading-snug"
                  onClick={() => update("where", task.screen)}
                  data-testid="bug-fill-screen"
                >
                  <BtnIcon name="pencil" />
                  <RubyText text={t("tester.fillScreen")} />
                </button>
              </div>
              <input
                type="text"
                value={draft.where}
                onChange={(e) => update("where", e.target.value)}
                placeholder={task.screen}
                className="input text-sm text-[#3b2c23] sm:text-base"
                data-testid="bug-input-where"
              />
            </label>

            {/* ② 何をしたか */}
            <label className="flex flex-col gap-0.5">
              <span className="text-sm font-extrabold sm:text-base">
                ② <RubyText text={t("tester.fieldAction")} />
              </span>
              <input
                type="text"
                value={draft.action}
                onChange={(e) => update("action", e.target.value)}
                placeholder={task.report.action}
                className="input text-sm text-[#3b2c23] sm:text-base"
                data-testid="bug-input-action"
              />
              <span className="text-cocoa text-sm font-bold">
                <RubyText text={task.report.action} />
              </span>
            </label>

            {/* ③ どうなったか */}
            <label className="flex flex-col gap-0.5">
              <span className="text-sm font-extrabold sm:text-base">
                ③ <RubyText text={t("tester.fieldActual")} />
              </span>
              <input
                type="text"
                value={draft.actual}
                onChange={(e) => update("actual", e.target.value)}
                placeholder={task.report.actual}
                className="input text-sm text-[#3b2c23] sm:text-base"
                data-testid="bug-input-actual"
              />
              <span className="text-cocoa text-sm font-bold">
                <RubyText text={task.report.actual} />
              </span>
            </label>

            {/* ④ 本当はどうなるか */}
            <label className="flex flex-col gap-0.5">
              <span className="text-sm font-extrabold sm:text-base">
                ④ <RubyText text={t("tester.fieldExpected")} />
              </span>
              <input
                type="text"
                value={draft.expected}
                onChange={(e) => update("expected", e.target.value)}
                placeholder={task.report.expected}
                className="input text-sm text-[#3b2c23] sm:text-base"
                data-testid="bug-input-expected"
              />
              <span className="text-cocoa text-sm font-bold">
                <RubyText text={task.report.expected} />
              </span>
            </label>

            {/* イシューの プレビュー（4つの 欄が、そのまま イシューの 本文に なる。docs/design/09 §2-3） */}
            <IssuePreview task={task} draft={draft} />

            {/* 送る ボタンは、プレビューで 長く なっても 下に はりつけて、いつも 見える 所に 置く（720px の 高さでも） */}
            <div className="sticky -bottom-3 -mx-4 mt-auto -mb-3 flex flex-col gap-1 bg-[#fdf3dc] px-4 pt-2 pb-4">
              <button
                type="button"
                className="btn btn-primary min-h-14 w-full text-xl"
                disabled={!filled}
                onClick={onSubmitReport}
                data-testid="bug-go-report"
              >
                <BtnIcon name="send" />
                <RubyText text={t("issue.submit")} />
              </button>
              {!filled && (
                <p className="text-cocoa text-center text-sm font-bold">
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

/** 報告の 3つの つながり。例が ある 画面（はじめの 1問）では、それぞれの 下に 例の 文を 出す。 */
function ReportFlow({ example }: { example?: BugTask["report"]["example"] }) {
  const parts = [
    { no: "②", icon: "👆", label: t("tester.flowAction"), text: example?.action },
    { no: "③", icon: "👀", label: t("tester.flowActual"), text: example?.actual },
    { no: "④", icon: "✅", label: t("tester.flowExpected"), text: example?.expected },
  ];
  return (
    <div
      className="paper-card shrink-0 px-3 py-2"
      data-testid="bug-report-flow"
      data-example={example ? "1" : "0"}
    >
      {example && (
        <p className="text-sm leading-[1.9] font-extrabold text-[#17697a]">
          <RubyText text={t("tester.exampleLead")} />
        </p>
      )}
      <ol className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-1">
        {parts.map((p, i) => (
          <Fragment key={p.no}>
            {i > 0 && (
              <li aria-hidden className="self-center text-lg font-extrabold text-[#17697a]">
                →
              </li>
            )}
            <li className="flex min-w-0 flex-col gap-0.5">
              <span className="rounded-xl bg-[#1f7a86] px-1.5 pt-2 pb-0.5 text-center text-sm leading-snug font-extrabold text-white">
                <span aria-hidden>
                  <EmojiText text={p.icon} />
                </span>{" "}
                {p.no} <RubyText text={p.label} />
              </span>
              {p.text && (
                <span className="text-sm leading-[1.8] font-bold text-[#3b2c23]">
                  <RubyText text={p.text} />
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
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
      className="paper-card text-ink shrink-0 overflow-hidden"
      data-testid="issue-preview"
      data-no={no}
    >
      <p className="flex flex-wrap items-center gap-x-2 bg-[#33454f] px-3 py-0.5 text-sm leading-[2.2] font-extrabold text-white">
        <span aria-hidden>
          <EmojiPic ch="🐙" />
        </span>
        <span>{OWN_BOARD?.repo}</span>
        <span>· New issue</span>
        <span className="ml-auto">
          <RubyText text={t("issue.lead")} />
        </span>
      </p>
      <p className="flex flex-wrap items-center gap-x-2 px-2.5 py-0.5 text-sm leading-[2.2] font-extrabold">
        <RubyText text={myIssueTitle({ screen: task.screen, draft })} />
        <span className="font-bold text-[#6b5a4a]">#{no}</span>
        <span className="rounded-full bg-[#b3261e] px-2 text-sm leading-[1.6] font-extrabold text-white">
          bug
        </span>
      </p>
    </div>
  );
}

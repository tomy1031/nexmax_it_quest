import { useCallback, useEffect, useState } from "react";
import bugTasksJson from "@content/bug-tasks.json";
import tipsJson from "@content/tips.json";
import type { BugTasksFile, Tip } from "@/content/schema";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { myIssueNo, OWN_BOARD, resetMyIssues, saveMyIssue, useMyIssues } from "@/lib/tickets";
import { questEvents } from "@/stages/events";
import { useObjectiveHintClock } from "@/stages/objective-hint-clock";
import { usePlay } from "@/stages/play-store";
import {
  EMPTY_DRAFT,
  initialHendyState,
  initialTester,
  nextHendyStateAfterWait,
  useTester,
  type BugReportDraft,
} from "@/stages/stage2/tester-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";
import { BugDeskPanel } from "@/ui/hud/BugDeskPanel";
import { TesterReportPanel } from "@/ui/hud/TesterReportPanel";
import { EmojiPic } from "@/ui/EmojiPic";

const BUG_DATA = bugTasksJson as unknown as BugTasksFile;
const TIMING_TIP = (tipsJson.tips as Tip[]).find((x) => x.id === "report-timing");
const BASE = import.meta.env.BASE_URL;

/** バグ報告書の 欄と その 名前。 */
const DRAFT_FIELDS: readonly [keyof BugReportDraft, UiKey][] = [
  ["where", "tester.fieldWhere"],
  ["action", "tester.fieldAction"],
  ["actual", "tester.fieldActual"],
  ["expected", "tester.fieldExpected"],
];

type Phase = "to-desk" | "desk" | "timing-tip" | "to-hendy" | "report";

/**
 * テスター業務（ステージ2 第2章。1日目の 午後の バグ探しの なぞ解き）の 3D オフィス進行コントローラ。
 *
 * 流れ:
 * 1. to-desk: 自分の 席（my-desk）へ 歩いて クリック
 * 2. desk: 手元の PC で バグ画面を テストして バグ報告書を 書く
 * 3. timing-tip: 最初の 1回だけ「話しかける タイミング」の 豆知識を 出す
 * 4. to-hendy: 3D オフィスで ヘンディさんの 状態を 見て、電話中・話し中なら「待つ」→ 暗転して 状態切り替え
 *    （2つ目の なぞは、3・4と 声かけを とばして すぐ 報告する）
 * 5. report: ヘンディさんに 話しかける（Gemini Decision 1 → 忙しいなら5分待つ → テンプレート＋Gemini 4 Live）
 */
export function TesterController({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>("to-desk");
  const [taskId, setTaskId] = useState(BUG_DATA.tasks[0]!.id);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, BugReportDraft>>({});
  const [timingTipShown, setTimingTipShown] = useState(false);
  const [moreTip, setMoreTip] = useState(false);
  const [warnKey, setWarnKey] = useState<"tester.warnPhone" | "tester.warnTalking" | null>(null);
  const [fading, setFading] = useState(false);
  // いま 解いた ばかりの なぞ（パソコンを 開いた ときに「解決！」の スタンプを ぽんと 押す）
  const [freshId, setFreshId] = useState<string | null>(null);

  const hendyState = useTester((s) => s.hendyState);
  const myIssues = useMyIssues((s) => s.issues);
  const fadeText = useTester((s) => s.fadeText);

  const task = BUG_DATA.tasks.find((x) => x.id === taskId) ?? BUG_DATA.tasks[0]!;
  const draft = drafts[task.id] ?? EMPTY_DRAFT;
  const completedCount = completedIds.length;
  const madeNo = myIssueNo(myIssues, task.id, OWN_BOARD?.goal ?? 1);

  // マウント中だけ 3D オフィスの テスター状態を 有効に する
  useEffect(() => {
    useTester.setState({ active: true, hendyState: "idle", fadeText: null });
    // 学生が 作る イシューは、テスターの 仕事を 始める ときに 空に する
    resetMyIssues();
    return () => {
      useTester.setState(initialTester);
      usePlay.setState({ objective: null, waitingFor: null, focus: null });
    };
  }, []);

  // 各フェーズに 合わせて 3D の 目標・フォーカス・クリック待ちを 同期
  useEffect(() => {
    if (phase === "to-desk") {
      useTester.setState({ hendyState: "idle" });
      usePlay.setState({
        focus: null,
        waitingFor: "click:my-desk",
        objective: {
          text: t("tester.objDesk"),
          target: "my-desk",
          arrow: true,
          hints: [t("tester.hintDesk")],
          ladder: BUG_DATA.walk.desk.ladder,
          lines: [],
        },
      });
    } else if (phase === "desk") {
      usePlay.setState({ focus: "my-desk", waitingFor: null, objective: null });
    } else if (phase === "timing-tip") {
      usePlay.setState({ focus: null, waitingFor: null, objective: null });
    } else if (phase === "to-hendy") {
      usePlay.setState({
        focus: null,
        waitingFor: "click:hendy",
        objective: {
          text: t("tester.objHendy"),
          target: "hendy",
          arrow: true,
          hints: [t("tester.hintHendy")],
          ladder: BUG_DATA.walk.hendy.ladder,
          lines: [],
        },
      });
    } else if (phase === "report") {
      usePlay.setState({ focus: "hendy", waitingFor: null, objective: null });
    }
  }, [phase]);

  // 3D の 目当ての 3段の ヒント（25・45・70秒で 自動。台本の 目当てと 同じ）。歩く 間だけ 数える
  useObjectiveHintClock(
    phase === "to-desk" || phase === "to-hendy" ? `${phase}:${taskId}` : null,
    3,
  );

  // 3D の クリック合図（click:my-desk / click:hendy）を 受け取る
  useEffect(() => {
    return questEvents.on((name) => {
      if (phase === "to-desk" && name === "click:my-desk") {
        setWarnKey(null);
        setPhase("desk");
      } else if (phase === "to-hendy" && name === "click:hendy") {
        const hs = useTester.getState().hendyState;
        if (hs === "phone") {
          playSfx("ng");
          setWarnKey("tester.warnPhone");
        } else if (hs === "talking") {
          playSfx("ng");
          setWarnKey("tester.warnTalking");
        } else {
          setWarnKey(null);
          setPhase("report");
        }
      }
    });
  }, [phase]);

  // 暗転して ヘンディさんの 状態を 切り替える
  const runFadeWait = useCallback(
    async (label: string) => {
      if (fading) return;
      setFading(true);
      setWarnKey(null);
      useTester.setState({ fadeText: label });
      const fast =
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("fast") === "1";
      await new Promise((r) => window.setTimeout(r, fast ? 60 : 500));
      useTester.setState({ hendyState: nextHendyStateAfterWait() });
      await new Promise((r) => window.setTimeout(r, fast ? 60 : 550));
      useTester.setState({ fadeText: null });
      setFading(false);
    },
    [fading],
  );

  const handleSubmitReport = () => {
    // 報告書の 4つの 欄が、そのまま イシューに なる（docs/design/09_チケットと朝礼.md §2-3）
    saveMyIssue({ task: task.id, screen: task.screen, draft });
    // 先生の 画面へ: 書いた 欄ごとに 1行（判定は あとの 報告で する）
    for (const [field, label] of DRAFT_FIELDS)
      logInput({
        kind: "write",
        itemId: `bug:${task.id}:${field}`,
        label: `${task.screen}：${t(label)}`,
        answer: draft[field],
      });
    const nextState = initialHendyState(completedCount);
    useTester.setState({ hendyState: nextState });
    setWarnKey(null);
    if (!timingTipShown && TIMING_TIP) {
      setTimingTipShown(true);
      setMoreTip(false);
      useGame.getState().seeTip(TIMING_TIP.id);
      playSfx("card");
      setPhase("timing-tip");
    } else if (sameVisit) {
      setPhase("report");
    } else {
      setPhase("to-hendy");
    }
  };

  const markPassedAndPickNext = (finish: boolean) => {
    const nextCompleted = completedIds.includes(task.id)
      ? completedIds
      : [...completedIds, task.id];
    setCompletedIds(nextCompleted);
    setFreshId(task.id);
    if (finish) {
      onDone();
      return;
    }
    const nextTask =
      BUG_DATA.tasks.find((x) => !nextCompleted.includes(x.id)) ?? BUG_DATA.tasks[0]!;
    setTaskId(nextTask.id);
    setPhase("to-desk");
  };

  // 2つ目の なぞ: ヘンディさんは もう 話を 聞いて いる ところ。声かけと 待つ 練習は くり返さない
  const sameVisit = completedCount === 1;

  const canFinishAfterPass =
    (completedIds.includes(task.id) ? completedIds.length : completedIds.length + 1) >=
    BUG_DATA.requiredCount;

  return (
    <>
      {/* 1. デスクへ 行く 案内バー（3D の 席を クリックしても、ボタンでも 開ける） */}
      {phase === "to-desk" && (
        <div
          className="pointer-events-auto absolute right-0 bottom-0 left-0 z-10 flex justify-center p-3"
          data-testid="tester-to-desk-bar"
        >
          <div className="glass-rainbow pop text-ink flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 rounded-[24px] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="rounded-full bg-[#1f9b6c] px-3 py-0.5 text-sm font-extrabold text-white">
                <RubyText
                  text={t("tester.progress", {
                    done: completedCount,
                    need: BUG_DATA.requiredCount,
                  })}
                />
              </span>
              <p className="text-base font-extrabold">
                <RubyText text={t("tester.walkToDesk")} />
              </p>
            </div>
            <div className="flex gap-2">
              {completedCount >= BUG_DATA.requiredCount && (
                <button
                  type="button"
                  className="btn btn-primary min-h-10 px-4 py-1.5 text-sm"
                  onClick={onDone}
                  data-testid="tester-finish-bar"
                >
                  <BtnIcon name="flag" />
                  <RubyText text={t("tester.finishStage")} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-sub min-h-10 px-4 py-1.5 text-sm"
                onClick={() => setPhase("desk")}
                data-testid="tester-open-pc"
              >
                <BtnIcon name="laptop" />
                <RubyText text={t("tester.openPc")} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. 手元の PC（バグ画面＋バグ報告書） */}
      {phase === "desk" && (
        <BugDeskPanel
          tasks={BUG_DATA.tasks}
          task={task}
          completedIds={completedIds}
          requiredCount={BUG_DATA.requiredCount}
          freshId={freshId}
          onFreshSeen={() => setFreshId(null)}
          draft={draft}
          onSelectTask={(id) => setTaskId(id)}
          onChangeDraft={(next) => setDrafts((prev) => ({ ...prev, [task.id]: next }))}
          onSubmitReport={handleSubmitReport}
          onFinishStage={onDone}
          onClose={() => setPhase("to-desk")}
        />
      )}

      {/* 3. タイミングについての 豆知識（最初の 1回だけ） */}
      {phase === "timing-tip" && TIMING_TIP && (
        <div
          className="veil pointer-events-auto fixed inset-0 z-30 grid place-items-center p-4"
          data-testid="tester-timing-tip"
        >
          <div className="glass-rainbow pop text-ink flex w-full max-w-xl flex-col gap-4 rounded-[30px] p-6">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#c97a16] px-3.5 py-1 text-sm font-extrabold text-white shadow-[var(--lift-s)]">
                <EmojiPic ch="💡" /> <RubyText text={t("hud.tip")} />
              </span>
              <span className="text-cocoa text-sm font-extrabold">
                <RubyText text={t("tester.firstTimeOnly")} />
              </span>
            </div>
            <img
              src={`${BASE}${TIMING_TIP.image.replace(/^\//, "")}`}
              alt=""
              className="cream-box mx-auto max-h-44 rounded-[1.4rem] object-contain p-2"
            />
            <h2 className="text-center text-2xl font-extrabold">
              <RubyText text={TIMING_TIP.title} />
            </h2>
            <p className="text-center text-xl leading-[2.2] font-bold">
              <RubyText text={TIMING_TIP.text} />
            </p>
            {TIMING_TIP.more && moreTip && (
              <p className="cream-box rounded-2xl p-3 text-center text-lg leading-[2.1] font-bold">
                <RubyText text={TIMING_TIP.more} />
              </p>
            )}
            <p className="text-cocoa text-center text-sm font-bold">{TIMING_TIP.en}</p>
            <div className="flex justify-center gap-3">
              {TIMING_TIP.more && !moreTip && (
                <button type="button" className="btn btn-sub" onClick={() => setMoreTip(true)}>
                  <BtnIcon name="plus" />
                  <RubyText text={t("hud.more")} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setPhase("to-hendy")}
                data-testid="tester-timing-tip-ok"
              >
                <BtnIcon name="good" />
                <RubyText text={t("hud.ok")} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. ヘンディさんの 状態を 見て 待つ / 話しかけるバー */}
      {phase === "to-hendy" && (
        <div
          className="pointer-events-auto absolute right-0 bottom-0 left-0 z-10 flex justify-center p-3"
          data-testid="tester-timing-bar"
          data-hendy-state={hendyState}
        >
          <div className="glass-rainbow pop text-ink flex w-full max-w-4xl flex-col gap-2.5 rounded-[24px] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  data-hint-target="tester-state"
                  className={`rounded-full px-3.5 py-1 text-sm font-extrabold text-white ${
                    hendyState === "phone"
                      ? "bg-[#1f3b6e]"
                      : hendyState === "talking"
                        ? "bg-[#6e4b3a]"
                        : hendyState === "busy"
                          ? "bg-[#8f5616]"
                          : "bg-[#187a52]"
                  }`}
                >
                  <RubyText
                    text={t(
                      hendyState === "phone"
                        ? "tester.badgePhone"
                        : hendyState === "talking"
                          ? "tester.badgeTalking"
                          : hendyState === "busy"
                            ? "tester.badgeBusy"
                            : "tester.badgeFree",
                    )}
                  />
                </span>
                <p className="text-base font-extrabold sm:text-lg">
                  <RubyText
                    text={t(
                      hendyState === "phone"
                        ? "tester.statePhone"
                        : hendyState === "talking"
                          ? "tester.stateTalking"
                          : hendyState === "busy"
                            ? "tester.stateBusy"
                            : "tester.stateFree",
                    )}
                  />
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(hendyState === "phone" || hendyState === "talking") && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={fading}
                    onClick={() => void runFadeWait(t("tester.waitedShort"))}
                    data-testid="tester-wait-btn"
                  >
                    <BtnIcon name="clock" />
                    <RubyText text={t("tester.waitBtn")} />
                  </button>
                )}
                {(hendyState === "busy" || hendyState === "free") && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setWarnKey(null);
                      setPhase("report");
                    }}
                    data-testid="tester-talk-btn"
                  >
                    <BtnIcon name="chat" />
                    <RubyText text={t("tester.talkBtn")} />
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sub"
                  onClick={() => setPhase("desk")}
                  data-testid="tester-edit-report"
                >
                  <BtnIcon name="laptop" />
                  <RubyText text={t("tester.backToDesk")} />
                </button>
              </div>
            </div>

            {madeNo !== null && (
              <p
                className="self-start rounded-full bg-[#1f8258] px-3.5 py-1 text-sm font-extrabold text-white"
                data-testid="tester-issue-made"
                data-no={madeNo}
              >
                ✔ <RubyText text={t("issue.made", { no: madeNo })} />{" "}
                <span className="rounded-full bg-white/25 px-2">bug</span>
              </p>
            )}

            {warnKey && (
              <div
                className="rounded-xl border-2 border-[#e25868] bg-[#fff0f2] px-3.5 py-2 text-sm font-extrabold text-[#8c1d2b]"
                data-testid="tester-timing-warn"
              >
                <RubyText text={t(warnKey)} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. ヘンディさんへの 報告パネル（Gemini Decision 1 → Gemini 4 Live） */}
      {phase === "report" && (
        <TesterReportPanel
          task={task}
          draft={draft}
          hendyState={hendyState}
          hendyPersona={BUG_DATA.hendyPersona}
          hendyVoice={BUG_DATA.hendyVoice}
          canFinishAfterPass={canFinishAfterPass}
          skipApproach={sameVisit}
          onBusyWait={() => runFadeWait(t("tester.waited5Min"))}
          onPassNext={() => markPassedAndPickNext(false)}
          onPassFinish={() => markPassedAndPickNext(true)}
          onBackToDesk={() => setPhase("desk")}
        />
      )}

      {/* 暗転（待つ 演出） */}
      {fadeText && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 grid place-items-center bg-[#181412] transition-opacity duration-300"
          data-testid="tester-fade"
        >
          <p className="text-center text-2xl font-extrabold text-white sm:text-3xl">
            <EmojiPic ch="⏳" /> <RubyText text={fadeText} />
          </p>
        </div>
      )}
    </>
  );
}

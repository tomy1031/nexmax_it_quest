import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import type { BugTask } from "@/content/schema";
import { SettingsScreen } from "@/app/SettingsScreen";
import { RecorderError, startWavRecorder, type WavRecorder } from "@/lib/ai/audio-recorder";
import {
  DecisionError,
  judgeApproachAudio,
  judgeBugReport,
  type ApproachVerdict,
  type BugCheckId,
  type BugReportJudgeResult,
} from "@/lib/ai/decisions";
import { LiveError, liveAvailable, openLive, type LiveConn, type LiveEvent } from "@/lib/ai/live";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { useSettings } from "@/lib/store";
import { bugReportLine, bugRetryCue } from "@/lib/bug-report";
import { t, type UiKey } from "@/lib/t";
import type { BugReportDraft, HendyState } from "@/stages/stage2/tester-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";
import { TalkPanel } from "@/ui/hud/TalkPanel";
import { TalkPolitePractice } from "@/ui/hud/TalkPolitePractice";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

const BASE = import.meta.env.BASE_URL;

/**
 * 報告が 合格した あとの「見本なしで 話す」（上級。docs/design/09_チケットと朝礼.md §7-7）。
 * ヘンディさんが バグに ついて もう1つ 深く 聞く（いつも 起きますか・ほかの 画面でも 起きますか など）。
 * 会話は 声の 会話の 部品（TalkPanel）と content/talks.json の この id を そのまま 使う。
 */
const DEEP_TALK = "stage2-bug-deep";

type ErrKey = "noKey" | "noMic" | "key" | "model" | "network" | "closed" | "api";

/**
 * ヘンディさんへの 報告パネル（テスター業務）。
 *
 * 1. approach: マイクで、今 話しても よいか 聞く（意味が合えば合格。必要なときだけ丁寧な言い方を練習）。
 *    → Gemini Decision 1（POST /v1beta/decisions）で 音声を 直接・高速に 判定する。
 *    → 意図が伝わらなければ、次に聞くことを一つ案内する。
 *    → 合っていて ヘンディさんが いそがしい（busy）ときは
 *      「今 ちょっと いそがしくて… 5分 待って ください。」→ 待つと 暗転して 必ず 話しかけられる。
 * 2. live-report: ヘンディさんが「大丈夫です。どうしましたか？」と 聞く
 *    → すぐに 報告の テンプレート（バグ報告書つき）を 表示し、その 間に 裏で Gemini 4 Live へ 接続！
 *    → つながったら Gemini 4 Live の マイクで 報告 → ヘンディさんの 返事＋Gemini Decision 1 で 4項目を 高速採点。
 */
export function TesterReportPanel({
  task,
  draft,
  hendyState,
  hendyPersona,
  hendyVoice,
  canFinishAfterPass,
  skipApproach = false,
  onBusyWait,
  onPassNext,
  onPassFinish,
  onBackToDesk,
}: {
  task: BugTask;
  draft: BugReportDraft;
  hendyState: HendyState;
  hendyPersona: string;
  hendyVoice: string;
  canFinishAfterPass: boolean;
  /** 声かけは もう すんで いる（続けて 2つ目を 報告する とき）。すぐ 報告から 始める。 */
  skipApproach?: boolean;
  onBusyWait: () => Promise<void>;
  onPassNext: () => void;
  onPassFinish: () => void;
  onBackToDesk: () => void;
}) {
  const [, navigate] = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);

  // ── 進行の 段階 ──
  const [step, setStep] = useState<"approach" | "approach-ok" | "busy-reply" | "live-report">(
    skipApproach ? "live-report" : "approach",
  );

  // ── Step 1: 声かけ判定（Gemini Decision 1） ──
  const [approachRec, setApproachRec] = useState<"idle" | "recording" | "judging">("idle");
  const [approachErr, setApproachErr] = useState<ErrKey | null>(null);
  const [approachFail, setApproachFail] = useState<Exclude<
    ApproachVerdict,
    "ok" | "ok_plain"
  > | null>(null);
  const recorderRef = useRef<WavRecorder | null>(null);

  // ── Step 2: Live API 報告（Gemini 4 Live）＋ 採点（Gemini Decision 1） ──
  const [liveStatus, setLiveStatus] = useState<"idle" | "connecting" | "live" | "error">("idle");
  const [liveErr, setLiveErr] = useState<ErrKey | null>(null);
  const [livePhase, setLivePhase] = useState<"listen" | "talking" | "judging" | "done">("listen");
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState("");
  const [hendyReply, setHendyReply] = useState(() =>
    t(skipApproach ? "tester.hendyAskNext" : "tester.hendyAsk"),
  );
  const [grade, setGrade] = useState<BugReportJudgeResult | null>(null);
  const [tries, setTries] = useState(0);
  const [showModel, setShowModel] = useState(false);
  /** 見本なしの 会話（上級）を 開いて いる / もう 話した。押さなければ 今までと 同じ。 */
  const [deepOpen, setDeepOpen] = useState(false);
  const [deepDone, setDeepDone] = useState(false);

  const connRef = useRef<LiveConn | null>(null);
  const heardRef = useRef("");
  const replyFreshRef = useRef(true);
  const livePhaseRef = useRef(livePhase);
  livePhaseRef.current = livePhase;
  const judgeTimerRef = useRef<number | null>(null);
  const liveWavRef = useRef<WavRecorder | null>(null);
  const lastWavRef = useRef<string | undefined>(undefined);

  // クリーンアップ
  const closeLive = useCallback(() => {
    if (judgeTimerRef.current) window.clearTimeout(judgeTimerRef.current);
    judgeTimerRef.current = null;
    connRef.current?.close();
    connRef.current = null;
    liveWavRef.current?.cancel();
    liveWavRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      closeLive();
    };
  }, [closeLive]);

  // ── Step 2 の 採点（Gemini Decision 1） ──
  const runBugGrade = useCallback(async () => {
    if (livePhaseRef.current !== "judging") return;
    const spoken = heardRef.current.trim();
    const wav = lastWavRef.current;
    lastWavRef.current = undefined;
    const apiKey = useSettings.getState().geminiKey;
    const result = await judgeBugReport(apiKey, {
      screen: task.screen,
      about: task.about,
      bugs: task.bugs,
      spokenText: spoken,
      writtenReport: draft,
      audioWavBase64: wav,
    });
    setGrade(result);
    // 先生の 画面へ: 声で 言った 報告の 文字（聞きとれた 文だけ。声の 音は 送らない）
    const record = {
      kind: "speak" as const,
      itemId: `tester:${task.id}:report`,
      label: t(result.needsReview ? "tester.gradePending" : "tester.liveMic"),
      answer: spoken,
    };
    if (result.needsReview) {
      logInput(record);
      setLivePhase("listen");
      return;
    }
    logAnswer({
      ...record,
      result: result.passed ? "ok" : "ng",
      ...(result.source === "decision" ? { judge: "ai" as const } : {}),
    });
    if (result.passed) {
      playSfx("ok");
      setLivePhase("done");
    } else {
      playSfx("ng");
      setTries((n) => n + 1);
      setLivePhase("listen");
    }
  }, [task, draft]);

  // ── Step 2 の Live API 接続（テンプレート表示と 同時に 自動で 開始！） ──
  const connectLive = useCallback(async () => {
    closeLive();
    setLiveErr(null);
    setLiveStatus("connecting");
    setLivePhase("listen");

    // 正解と見本は採点側だけに渡す。会話相手に答えを先に言わせない。
    const onEvent = (e: LiveEvent) => {
      switch (e.type) {
        case "heard":
          heardRef.current += e.text;
          setHeard(heardRef.current);
          return;
        case "said":
          if (replyFreshRef.current) {
            replyFreshRef.current = false;
            setHendyReply(e.text);
          } else {
            setHendyReply((prev) => prev + e.text);
          }
          return;
        case "speaking":
          setSpeaking(e.on);
          return;
        case "turn":
          if (livePhaseRef.current === "judging") {
            if (judgeTimerRef.current) window.clearTimeout(judgeTimerRef.current);
            judgeTimerRef.current = window.setTimeout(() => {
              void runBugGrade();
            }, 350);
          }
          return;
        case "closed":
          setLiveErr("closed");
          setLiveStatus("error");
          connRef.current = null;
          return;
      }
    };

    try {
      connRef.current = await openLive({
        apiKey: useSettings.getState().geminiKey,
        system: hendyPersona,
        voice: hendyVoice,
        onEvent,
      });
      setLiveStatus("live");
    } catch (e) {
      setLiveErr(e instanceof LiveError ? e.reason : "network");
      setLiveStatus("error");
    }
  }, [closeLive, hendyPersona, hendyVoice, runBugGrade]);

  // 声かけを とばす ときは、開いた ときに つなぐ
  const openOnMount = useRef(skipApproach);
  useEffect(() => {
    if (!openOnMount.current) return;
    openOnMount.current = false;
    void connectLive();
  }, [connectLive]);

  // ── Step 1: 声かけ録音 開始 / 終了 ──
  const startApproach = useCallback(async () => {
    if (approachRec !== "idle") return;
    const key = useSettings.getState().geminiKey.trim();
    const isFake = Boolean((window as unknown as { __fakeDecision?: unknown }).__fakeDecision);
    if (!key && !isFake) {
      setApproachErr("noKey");
      return;
    }
    setApproachErr(null);
    setApproachFail(null);
    try {
      recorderRef.current = await startWavRecorder();
      setApproachRec("recording");
    } catch (e) {
      setApproachErr(e instanceof RecorderError ? "noMic" : "network");
    }
  }, [approachRec]);

  const continueAfterApproach = useCallback(() => {
    if (hendyState === "busy") {
      setStep("busy-reply");
    } else {
      setHendyReply(t("tester.hendyAsk"));
      setStep("live-report");
      void connectLive();
    }
  }, [hendyState, connectLive]);

  const stopApproach = useCallback(async () => {
    if (approachRec !== "recording" || !recorderRef.current) return;
    const rec = recorderRef.current;
    recorderRef.current = null;
    setApproachRec("judging");
    try {
      const wavBase64 = await rec.stop();
      const result = await judgeApproachAudio(useSettings.getState().geminiKey, wavBase64);
      setApproachRec("idle");
      if (result.ok) {
        playSfx("ok");
        // 元の録音は停止済み。見本を読んでいる間、報告用マイクはまだ開かない。
        if (result.verdict === "ok_plain") setStep("approach-ok");
        else continueAfterApproach();
      } else if (result.verdict === "silent" || result.verdict === "not_asking") {
        playSfx("ng");
        setApproachFail(result.verdict);
      }
    } catch (e) {
      setApproachRec("idle");
      if (e instanceof DecisionError) {
        setApproachErr(e.reason);
      } else {
        setApproachErr("network");
      }
    }
  }, [approachRec, continueAfterApproach]);

  // ── Step 2: Live 報告 開始 / 終了 ──
  const startLiveTalk = useCallback(() => {
    if (liveStatus !== "live" || !connRef.current || livePhaseRef.current !== "listen") return;
    heardRef.current = "";
    setHeard("");
    setGrade(null);
    replyFreshRef.current = true;
    lastWavRef.current = undefined;
    // Live の 聞きとりと 並行して WAV も 録る（失敗しても Live は 止めない）
    void startWavRecorder()
      .then((rec) => {
        liveWavRef.current = rec;
      })
      .catch(() => undefined);
    connRef.current.talkStart();
    setLivePhase("talking");
  }, [liveStatus]);

  const stopLiveTalk = useCallback(() => {
    if (livePhaseRef.current !== "talking" || !connRef.current) return;
    const rec = liveWavRef.current;
    liveWavRef.current = null;
    if (rec) {
      void rec
        .stop()
        .then((b64) => {
          lastWavRef.current = b64;
        })
        .catch(() => undefined);
    }
    connRef.current.talkEnd();
    setLivePhase("judging");
    if (judgeTimerRef.current) window.clearTimeout(judgeTimerRef.current);
    judgeTimerRef.current = window.setTimeout(() => {
      void runBugGrade();
    }, 9000);
  }, [runBugGrade]);

  // スペースキーで 押している 間 話す（Step 1 と Step 2 の 両方で 使える）
  useEffect(() => {
    if (step !== "approach" && step !== "live-report") return;
    const down = (e: KeyboardEvent) => {
      if (e.key !== " " || settingsOpen || deepOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SUMMARY") return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (step === "approach") void startApproach();
      else if (step === "live-report") startLiveTalk();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== " " || settingsOpen || deepOpen) return;
      if ((e.target as HTMLElement | null)?.tagName === "SUMMARY") return;
      e.preventDefault();
      e.stopPropagation();
      if (step === "approach") void stopApproach();
      else if (step === "live-report") stopLiveTalk();
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, [step, settingsOpen, deepOpen, startApproach, stopApproach, startLiveTalk, stopLiveTalk]);

  const activeErr = step === "approach" ? approachErr : liveErr;
  // 見本なしの 会話は、キー（e2e では 作り物の 相手）が ある ときだけ えらべる
  const canDeep = !deepDone && liveAvailable(useSettings.getState().geminiKey);

  // 見本なしの 会話の 間は、声の 会話の 部品だけを 出す（おわったら 合格の 画面に もどる）
  if (deepOpen) {
    return (
      <TalkPanel
        talkId={DEEP_TALK}
        onDone={() => {
          setDeepOpen(false);
          setDeepDone(true);
        }}
      />
    );
  }

  return (
    <>
      <div
        className="pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center p-2 sm:p-4"
        data-testid="tester-report-panel"
        data-step={step}
      >
        <div
          className={`glass-rainbow pop text-ink flex w-full max-w-4xl flex-col gap-3 rounded-[2.2rem] px-5 pt-5 pb-6 sm:px-6 ${step === "approach-ok" ? "pretty-scroll max-h-[var(--panel-h)] overflow-y-auto overscroll-contain [&>*]:shrink-0" : ""}`}
        >
          {/* ヘッダー */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <img
                src={`${BASE}img/people/hendy.webp`}
                alt=""
                className={`h-20 w-20 shrink-0 rounded-full border-4 border-white bg-[#d6eef7] object-cover object-top shadow-[var(--lift-s)] ${speaking ? "ring-4 ring-[#24b878]" : ""}`}
              />
              <div>
                <span className="name-tag inline-flex items-center bg-[#b5522a] px-4 pt-2 pb-0.5 text-lg">
                  <RubyText text={t("speaker.hendy")} />
                </span>
                <p className="text-ink mt-1 text-lg font-extrabold">
                  <EmojiPic ch="🐞" /> <RubyText text={task.screen} />
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sub px-5 text-base"
              onClick={() => {
                closeLive();
                onBackToDesk();
              }}
              data-testid="tester-back-desk"
            >
              <BtnIcon name="laptop" />
              <RubyText text={t("tester.backToDesk")} />
            </button>
          </div>

          {/* ── Step 1: 声かけ（Gemini Decision 1） ── */}
          {step === "approach" && (
            <div className="flex flex-col gap-3" data-testid="tester-approach">
              <div className="rounded-[1.6rem] rounded-tl-sm bg-white px-5 pt-3 pb-3 shadow-[var(--lift-s)]">
                <p className="text-ink text-xl leading-[2] font-extrabold">
                  <RubyText text={t("tester.approachLead")} />
                </p>
                <details className="mt-2">
                  <summary className="btn btn-sub w-fit cursor-pointer px-5 text-base">
                    <BtnIcon name="hint" />
                    <RubyText text={t("talk.hint")} />
                  </summary>
                  <p className="mt-2 text-base leading-[2.1] font-extrabold">
                    <RubyText text={t("tester.approachPhrase1")} />
                  </p>
                </details>
              </div>

              {approachFail && (
                <div className="say-ng text-lg font-extrabold" data-testid="tester-approach-fail">
                  <RubyText
                    text={t(
                      approachFail === "silent"
                        ? "tester.approachFailSilent"
                        : "tester.approachFailWrong",
                    )}
                  />
                </div>
              )}

              {activeErr ? (
                <ErrorBox
                  err={activeErr}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onRetry={() => setApproachErr(null)}
                  onLeave={() => navigate("/stages")}
                />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-cocoa text-base font-bold">
                    <RubyText text={t("talk.micHelp")} />
                  </p>
                  <button
                    type="button"
                    className={`btn min-w-52 ${
                      approachRec === "recording" ? "btn-coral animate-pulse" : "btn-primary"
                    }`}
                    disabled={approachRec === "judging"}
                    onClick={() => {
                      if (approachRec === "recording") void stopApproach();
                      else void startApproach();
                    }}
                    data-testid="tester-approach-mic"
                  >
                    <BtnIcon
                      name={
                        approachRec === "recording"
                          ? "stop"
                          : approachRec === "judging"
                            ? "clock"
                            : "mic"
                      }
                    />

                    <RubyText
                      text={t(
                        approachRec === "recording"
                          ? "talk.talking"
                          : approachRec === "judging"
                            ? "tester.deciding"
                            : "talk.mic",
                      )}
                    />
                  </button>
                </div>
              )}
            </div>
          )}

          {step === "approach-ok" && (
            <div className="flex flex-wrap items-center gap-3" data-testid="tester-approach-ok">
              <p className="font-extrabold text-[#157a4e]" role="status">
                <RubyText text={t("talk.write.ok")} />
              </p>
              <button
                type="button"
                className="btn btn-primary ml-auto text-xl"
                onClick={continueAfterApproach}
                data-testid="tester-approach-next"
              >
                <RubyText text={t("talk.next")} /> <BtnIcon name="next" end />
              </button>
              <TalkPolitePractice model={t("tester.approachPhrase1")} />
            </div>
          )}

          {/* ── Step 1.5: 忙しいときの返事（「今ちょっと忙しくて…5分待ってください」） ── */}
          {step === "busy-reply" && (
            <div className="flex flex-col gap-3" data-testid="tester-busy-reply">
              <div className="rounded-[1.6rem] rounded-tl-sm bg-white px-5 pt-4 pb-2 shadow-[var(--lift-s)]">
                <p className="text-ink text-xl leading-[2.3] font-extrabold sm:text-2xl">
                  <RubyText text={t("tester.hendyBusyReply")} />
                </p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    await onBusyWait();
                    setApproachFail(null);
                    setStep("approach");
                  }}
                  data-testid="tester-busy-wait"
                >
                  <BtnIcon name="clock" />
                  <RubyText text={t("tester.wait5Min")} />
                </button>
              </div>
            </div>
          )}

          {/* ── Step 2: 報告テンプレート表示＋裏で Gemini 4 Live 接続 → マイクで報告 ── */}
          {step === "live-report" && (
            <div className="grid gap-3 md:grid-cols-[1.05fr_1fr]" data-testid="tester-live-report">
              {/* 左: 報告の テンプレート（自分の バグ報告書を 表示） */}
              <div className="sticky-note flex flex-col gap-2 px-5 pt-5 pb-4">
                <p className="text-lg font-extrabold text-[#7a3f10]">
                  <EmojiPic ch="📋" /> <RubyText text={t("tester.templateTitle")} />
                </p>
                <ol className="flex flex-col gap-1.5 text-base leading-relaxed font-extrabold">
                  <TemplateRow label={t("tester.fieldWhere")} value={draft.where} num="①" />
                  <TemplateRow label={t("tester.fieldAction")} value={draft.action} num="②" />
                  <TemplateRow label={t("tester.fieldActual")} value={draft.actual} num="③" />
                  <TemplateRow label={t("tester.fieldExpected")} value={draft.expected} num="④" />
                </ol>
                <div className="rounded-[1.2rem] bg-white/80 px-4 pt-2.5 pb-1.5 text-base leading-[2] font-bold">
                  <RubyText text={bugReportLine(draft)} />
                </div>
              </div>

              {/* 右: ヘンディさんの セリフ・マイク・採点結果 */}
              <div className="flex flex-col gap-2.5">
                <div className="rounded-[1.6rem] rounded-tl-sm bg-white px-5 pt-3 pb-2 shadow-[var(--lift-s)]">
                  <p
                    className="text-ink text-xl leading-[2] font-extrabold"
                    data-testid="tester-hendy-reply"
                  >
                    <RubyText text={hendyReply} />
                  </p>
                </div>

                {heard && (
                  <div className="rounded-[1.2rem] bg-[#d3f0df] px-4 pt-2 pb-1.5 text-base font-bold">
                    <span className="text-cocoa mr-1.5 text-sm font-extrabold">
                      <RubyText text={t("talk.heard")} />:
                    </span>
                    <span data-testid="tester-heard">{heard}</span>
                  </div>
                )}

                {/* 4項目の 採点結果（Gemini Decision 1） */}
                {grade?.needsReview && (
                  <div
                    className="flex flex-col gap-2 rounded-[1.4rem] bg-[#ffeeb8] p-4"
                    role="status"
                    data-testid="tester-grade-pending"
                  >
                    <p className="font-extrabold">
                      <RubyText text={t("tester.gradePending")} />
                    </p>
                    <p className="text-base">
                      <RubyText text={t("tester.gradePendingHelp")} />
                    </p>
                    {livePhase !== "done" && (
                      <button
                        type="button"
                        className="btn btn-sub self-start"
                        data-testid="tester-continue-ungraded"
                        onClick={() => setLivePhase("done")}
                      >
                        <BtnIcon name="play" />
                        <RubyText text={t("tester.continueUngraded")} />
                      </button>
                    )}
                  </div>
                )}
                {grade && !grade.needsReview && (
                  <div
                    className={grade.passed ? "say-ok" : "say-ng"}
                    data-testid="tester-grade"
                    data-passed={grade.passed}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xl font-extrabold">
                        <RubyText
                          text={t(grade.passed ? "tester.gradePass" : "tester.gradeFail", {
                            score: grade.score,
                          })}
                        />
                      </p>
                      <span
                        className={`rounded-full px-4 py-0.5 text-xl font-black text-white ${
                          grade.passed ? "bg-[#1f7a55]" : "bg-[#b03a2e]"
                        }`}
                      >
                        {grade.score}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 text-base font-extrabold">
                      {grade.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-1.5 rounded-xl bg-white/90 px-3 pt-2 pb-1 leading-snug"
                        >
                          <span>
                            <EmojiText
                              text={
                                item.status === "ok" ? "✅" : item.status === "partial" ? "△" : "❌"
                              }
                            />
                          </span>
                          <RubyText text={t(checkLabelKey(item.id))} />
                        </div>
                      ))}
                    </div>
                    {!grade.passed && (
                      <p className="mt-2 text-base font-bold">
                        <RubyText text={bugRetryCue(grade)} />
                      </p>
                    )}
                    {!grade.passed && tries >= 3 && (
                      <div className="mt-2">
                        <button
                          type="button"
                          className="btn btn-sub px-5 text-base"
                          onClick={() => setShowModel((v) => !v)}
                        >
                          <BtnIcon name="eyes" />
                          <RubyText text={t("tester.showModel")} />
                        </button>
                        {showModel && (
                          <p className="mt-1.5 rounded-xl bg-white px-4 pt-2 pb-1.5 text-base leading-relaxed font-bold">
                            <RubyText text={task.bugs[0]!.model} />
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* エラー または 操作ボタン */}
                {liveStatus === "error" && liveErr ? (
                  <ErrorBox
                    err={liveErr}
                    onOpenSettings={() => setSettingsOpen(true)}
                    onRetry={() => void connectLive()}
                    onLeave={() => navigate("/stages")}
                  />
                ) : livePhase === "done" ? (
                  <div className="mt-auto flex flex-wrap justify-end gap-2">
                    {/* 見本なしで 話す（上級。自分で えらぶ。えらばなければ 今までと 同じ） */}
                    {canDeep && (
                      <div
                        className="cream-box flex w-full flex-col gap-1.5 rounded-[1.4rem] p-3.5"
                        data-testid="tester-deep"
                      >
                        <p className="text-cocoa text-base leading-[2] font-bold">
                          <RubyText text={t("tester.deepHelp")} />
                        </p>
                        <button
                          type="button"
                          className="btn btn-sub self-start px-5"
                          onClick={() => {
                            closeLive();
                            setDeepOpen(true);
                          }}
                          data-testid="tester-deep-start"
                        >
                          <BtnIcon name="mic" />
                          <RubyText text={t("talk.deepStart")} />
                        </button>
                      </div>
                    )}
                    {deepDone && (
                      <p
                        className="w-full rounded-full bg-[#b5402a] px-5 pt-3 pb-1.5 text-base leading-snug font-extrabold text-white"
                        data-testid="tester-deep-done"
                      >
                        <span aria-hidden>
                          <EmojiPic ch="🔥" />
                        </span>{" "}
                        <RubyText text={t("talk.deepDone")} />
                      </p>
                    )}
                    <button
                      type="button"
                      className="btn btn-sub"
                      onClick={() => {
                        closeLive();
                        onPassNext();
                      }}
                      data-testid="tester-next-bug"
                    >
                      <BtnIcon name={canFinishAfterPass ? "search" : "next"} />
                      <RubyText
                        text={t(canFinishAfterPass ? "tester.moreBugs" : "tester.nextBug")}
                      />
                    </button>
                    {canFinishAfterPass && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          closeLive();
                          onPassFinish();
                        }}
                        data-testid="tester-pass-finish"
                      >
                        <BtnIcon name="flag" />
                        <RubyText text={t("tester.finishStage")} />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                    {liveStatus === "connecting" ? (
                      <span
                        className="rounded-full bg-[#1f7a86] px-5 pt-3 pb-1.5 text-base leading-snug font-extrabold text-white"
                        data-testid="tester-live-connecting"
                      >
                        <EmojiPic ch="⏳" /> <RubyText text={t("talk.connecting")} />
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={`btn w-full ${
                          livePhase === "talking" ? "btn-coral animate-pulse" : "btn-primary"
                        }`}
                        disabled={liveStatus !== "live" || livePhase === "judging"}
                        onClick={() => {
                          if (livePhase === "talking") stopLiveTalk();
                          else startLiveTalk();
                        }}
                        data-testid="tester-live-mic"
                      >
                        <BtnIcon
                          name={
                            livePhase === "talking"
                              ? "stop"
                              : livePhase === "judging"
                                ? "clock"
                                : "mic"
                          }
                        />

                        <RubyText
                          text={t(
                            livePhase === "talking"
                              ? "talk.talking"
                              : livePhase === "judging"
                                ? "tester.deciding"
                                : "tester.liveMic",
                          )}
                        />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {settingsOpen && (
        <div className="veil fixed inset-0 z-40 overflow-y-auto">
          <SettingsScreen
            onClose={() => {
              setSettingsOpen(false);
              setApproachErr(null);
              if (step === "live-report") void connectLive();
            }}
          />
        </div>
      )}
    </>
  );
}

function checkLabelKey(id: BugCheckId): UiKey {
  switch (id) {
    case "where":
      return "tester.fieldWhere";
    case "action":
      return "tester.fieldAction";
    case "actual":
      return "tester.fieldActual";
    case "expected":
      return "tester.fieldExpected";
  }
}

function TemplateRow({ num, label, value }: { num: string; label: string; value: string }) {
  return (
    <li className="flex items-start gap-1.5">
      <span className="shrink-0 rounded-full bg-[#1f7a86] px-3 pt-1.5 pb-0.5 text-sm leading-snug text-white">
        {num} <RubyText text={label} />
      </span>
      <span className="text-ink min-w-0 flex-1 break-words">{value}</span>
    </li>
  );
}

function ErrorBox({
  err,
  onOpenSettings,
  onRetry,
  onLeave,
}: {
  err: ErrKey;
  onOpenSettings: () => void;
  onRetry: () => void;
  onLeave: () => void;
}) {
  const errKey: UiKey = err === "api" ? "talk.err.model" : (`talk.err.${err}` as UiKey);
  return (
    <div className="say-ng">
      <p className="text-lg font-extrabold">
        <RubyText text={t(errKey)} />
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {(err === "noKey" || err === "key") && (
          <button type="button" className="btn btn-primary px-5 text-base" onClick={onOpenSettings}>
            <BtnIcon name="gear" />
            <RubyText text={t("talk.openSettings")} />
          </button>
        )}
        <button type="button" className="btn btn-sub px-5 text-base" onClick={onRetry}>
          <BtnIcon name="again" />
          <RubyText text={t("talk.retry")} />
        </button>
        <button type="button" className="btn btn-coral px-5 text-base" onClick={onLeave}>
          <BtnIcon name="leave" />
          <RubyText text={t("talk.leave")} />
        </button>
      </div>
    </div>
  );
}

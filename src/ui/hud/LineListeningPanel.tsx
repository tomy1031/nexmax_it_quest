import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import type {
  LinePictureOption,
  ListenAction,
  ListeningFile,
  ListeningLines,
  ListenQuestion,
} from "@/content/schema";
import { SettingsScreen } from "@/app/SettingsScreen";
import { logAnswer, logInput } from "@/lib/answers";
import type { AnswerInput } from "@/lib/answers-rules";
import { fetchListenUnlock } from "@/lib/app-settings";
import { playSfx } from "@/lib/audio";
import { hiddenKeywords, keywordHint, lineStarts, newlyRevealed } from "@/lib/listening/checks";
import { LISTENINGS } from "@/lib/listening/content";
import {
  canOpenQuestions,
  HIT_KINDS,
  hearResult,
  lineFull,
  linePercent,
  nextStep,
  startLine,
  submitWhole,
  toGlobal,
  wholePercent,
  type HeardPiece,
  type ListenStep,
  type WholeProgress,
} from "@/lib/listening/lines";
import { useLineSaves } from "@/lib/listening/lines-store";
import { initialListeningStage, useListeningStage } from "@/lib/listening/stage-store";
import { createLineVoice, type LineVoice } from "@/lib/listening/voice";
import { useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { addTrust, beginTrust } from "@/lib/trust-cup";
import { TRUST_GAIN } from "@/lib/trust-cup-rules";
import { matchesUnlockWord } from "@/lib/unlock-word";
import { viewNow } from "@/lib/viewport";
import type { ListeningState } from "@/lib/listening/checks";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { ClockFace, TrustCup } from "@/ui/TrustCup";
import {
  BADGE_COLOR,
  ClozeLine,
  Dock,
  Feedback,
  IconBtn,
  SPEEDS,
  VoiceError,
  WorkImage,
  type VoiceErr,
} from "@/ui/hud/ListeningPanel";
import { EmojiPic } from "@/ui/EmojiPic";

/** 先生の パスワード（言葉）。この ページを 開いて いる 間だけ 覚える（保存は しない）。 */
let rememberedKey = "";

/** 一覧の くり返しの 速さ（ふつう → 速い）。 */
const PRACTICE_SPEEDS = [
  { rate: 1, key: "listen.speed100" },
  { rate: 1.15, key: "listen.speed115" },
  { rate: 1.3, key: "listen.speed130" },
] as const;
/** 一覧の くり返しの 答えの 置き場（先生の 画面の「聞く 練習の 一覧」）。 */
const PRACTICE_WHERE = { stageId: "listen", sectionId: "practice" };
/** 話す 人の 札の 色。 */
const SPEAKER_COLORS: Record<string, string> = {
  hendy: "#2d6fb0",
  risa: "#a8437a",
  okuda: "#1f7a55",
  kimura: "#8a5a1a",
};
/** 新しく 開いた 字が 光る 時間（ms）。 */
const GLOW_MS = 1100;

type Step = { phase: "intro" } | { phase: "hear" } | ListenStep;
/** 段ごとの「いま する こと」。 */
const OBJECTIVES = {
  intro: "lines.objective",
  hear: "lines.objective",
  question: "lines.objectiveQuestion",
  action: "lines.objectiveAction",
  finish: "lines.objectiveFinish",
} as const satisfies Record<Step["phase"], string>;

/**
 * 全体を 聞いて うめる（docs/design/16_社長の話.md §12）。
 * ① 話を 最初から 最後まで 聞いて、聞こえた 言葉を 書く（全部の 文が 1まいに ならぶ。入れる 所は 1つ）
 * → ② 全体の 50％を こえたら（または 先生の パスワード）、話の 中身の 問題（だれが 何を したか など）
 * → ③ あなたなら どうするか → まとめ。
 * 文ごとに 聞けるのは、50％を こえた あと（100％を めざす とき）と まとめ だけ。
 * 3D の 大きな 画面と 話す 人の 動きは useListeningStage を 読む（ListeningBoard3D）。
 *
 * practice: 「聞く 練習」の 一覧（/listen）で くり返す とき。毎回 はじめから 打つ（前に 打った 言葉は 出さない）。
 * 速さは ふつう → 速い。いちばん 高い ％だけ 端末に 残す。メモは 足さない。
 */
export function LineListeningPanel({
  listeningId,
  onDone,
  practice = false,
}: {
  listeningId: string;
  onDone: () => void;
  practice?: boolean;
}) {
  const file = LISTENINGS[listeningId];
  if (!file?.lines) return null;
  return (
    <WholeRun key={file.id} file={file} lines={file.lines} onDone={onDone} practice={practice} />
  );
}

function WholeRun({
  file,
  lines,
  onDone,
  practice,
}: {
  file: ListeningFile;
  lines: ListeningLines;
  onDone: () => void;
  practice: boolean;
}) {
  const [, navigate] = useLocation();
  const total = file.script.length;
  const texts = useMemo(() => file.script.map((l) => l.text), [file]);
  const starts = useMemo(() => lineStarts(texts), [texts]);
  const saves = useLineSaves.getState();
  const [whole, setWhole] = useState<WholeProgress>(() =>
    practice ? {} : (saves.whole[file.id] ?? {}),
  );
  const [inputs, setInputs] = useState<string[][]>(() =>
    texts.map((_, i) => (practice ? [] : (saves.inputs[`${file.id}#${i}`] ?? []))),
  );
  const [states, setStates] = useState<ListeningState[]>(() =>
    texts.map((_, i) => startLine(file, i, inputs[i])),
  );
  const [pieces, setPieces] = useState<HeardPiece[]>([]);
  const [glow, setGlow] = useState<ReadonlySet<number>>(new Set());
  const [step, setStep] = useState<Step>({ phase: "intro" });
  /** いま 読んで いる（つぎに 読む）文。 */
  const [cur, setCur] = useState(0);
  /** 答えたあとに 見せる、答えの ある 文。 */
  const [evidence, setEvidence] = useState<number | null>(null);
  const speeds = practice ? PRACTICE_SPEEDS : SPEEDS;
  const [rate, setRate] = useState<number>(practice ? 1 : 0.85);
  const [playing, setPlaying] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [voiceErr, setVoiceErr] = useState<VoiceErr | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceKey, setVoiceKey] = useState(0);
  const voiceRef = useRef<LineVoice | null>(null);
  const runRef = useRef(0);
  const last = useRef({ from: 0, continuous: true });

  const phase = step.phase;
  const percent = wholePercent(states);
  const open = canOpenQuestions(percent, lines.unlockRate, Boolean(whole.unlocked));

  const patchWhole = useCallback(
    (p: Partial<WholeProgress>) => {
      setWhole((w) => ({ ...w, ...p }));
      if (!practice) {
        useLineSaves.getState().patchWhole(file.id, p);
        return;
      }
      // 一覧の くり返し: いちばん 高い ％だけ 残す（ステージの つづきの 場所は 変えない）
      if ((p.best ?? 0) > (useLineSaves.getState().whole[file.id]?.best ?? 0))
        useLineSaves.getState().patchWhole(file.id, { best: p.best });
    },
    [file.id, practice],
  );
  /** 記録の 置き場（一覧の くり返しは ステージの 外）。 */
  const log = useCallback(
    (a: AnswerInput) => logAnswer(practice ? { ...a, where: PRACTICE_WHERE } : a),
    [practice],
  );
  /** コップ（入社式の 信頼）が ある 練習だけ、水を 入れる。 */
  const cup = lines.cupAt !== undefined && !practice;
  const trust = useCallback(
    (key: string, amount: number) => {
      if (!cup) return;
      beginTrust();
      addTrust(key, amount);
    },
    [cup],
  );

  // ── 3D と 分ける 様子 ──
  const setStage = useListeningStage.setState;
  useEffect(() => {
    setStage({ ...initialListeningStage, id: file.id, phase: "intro" });
    return () => {
      setStage(initialListeningStage);
      usePlay.setState({ objective: null });
    };
  }, [file.id, setStage]);
  // 「いま する こと」は、段が 変わる たびに 書きかえる
  useEffect(() => {
    usePlay.setState({
      objective: { text: t(OBJECTIVES[phase]), arrow: false, hints: [], lines: [] },
    });
  }, [phase]);
  useEffect(
    () =>
      setStage({
        revealed: toGlobal(
          states.map((s) => s.revealed),
          starts,
        ),
      }),
    [states, starts, setStage],
  );
  useEffect(() => {
    const at = evidence ?? cur;
    setStage({
      phase: phase === "intro" ? "intro" : "listen",
      line: at,
      speaker: file.script[at]?.speaker ?? null,
      // 問題に 答えたら その 文を、まとめでは どの 文も 全部 見せる
      showAll: evidence !== null || phase === "finish",
    });
  }, [phase, cur, evidence, file, setStage]);

  // ── 声 ──
  useEffect(() => {
    const voices = Object.fromEntries(file.participants.map((p) => [p.id, p.voice]));
    const v = createLineVoice({
      lines: file.script,
      voices,
      apiKey: useSettings.getState().geminiKey,
      onState: (s) => {
        if (s.status === "preparing") setPreparing(true);
        if (s.status === "playing") {
          setPreparing(false);
          setStage({ speaking: true });
        }
        if (s.status === "ended" || s.status === "error") {
          setPreparing(false);
          setStage({ speaking: false });
        }
      },
    });
    voiceRef.current = v;
    return () => {
      runRef.current += 1;
      v.dispose();
      voiceRef.current = null;
    };
  }, [file, setStage, voiceKey]);
  useEffect(() => voiceRef.current?.setRate(rate), [rate]);

  const stop = useCallback(() => {
    runRef.current += 1;
    voiceRef.current?.stop();
    setPlaying(false);
    setPreparing(false);
    setStage({ speaking: false });
  }, [setStage]);

  /** from の 文から 鳴らす（continuous なら 最後まで つづけて。1文だけの ときは、つぎの 場所を 動かさない）。 */
  const play = useCallback(
    async (from: number, continuous = true) => {
      const v = voiceRef.current;
      if (!v) return;
      stop();
      const run = runRef.current;
      last.current = { from, continuous };
      setVoiceErr(null);
      setPlaying(true);
      try {
        for (let i = from; i < total; i += 1) {
          setCur(i);
          // 「信頼 ゼロから スタート」の 文で、空の コップを 出す
          if (cup && i >= lines.cupAt!) beginTrust();
          if (i + 1 < total) v.prefetch(i + 1);
          await v.play(i, rate);
          if (run !== runRef.current) return;
          if (!continuous) break;
          if (i === total - 1) setCur(0);
        }
      } catch (e) {
        if (run !== runRef.current) return;
        const reason = (e as { reason?: VoiceErr }).reason;
        if (reason) setVoiceErr(reason);
      }
      if (run === runRef.current) {
        setPlaying(false);
        setStage({ speaking: false });
      }
    },
    [rate, stop, total, setStage, cup, lines.cupAt],
  );

  // ── ① 書いた 言葉を 入れる ──
  /** この 回に 書いた 言葉（はずれも そのまま。先生の 画面に 送る。保存は しない）。 */
  const written = useRef<string[]>([]);
  /** 先生の 画面に 送る 答え: 全体の ％ | 文ごとの ％ | 書いた 言葉。 */
  const report = useCallback(
    (list: readonly ListeningState[], saved: readonly string[][]) =>
      `${wholePercent(list)}% | ${list.map(linePercent).join(" ")} | ${(written.current.length ? written.current : saved.flat()).join(" / ")}`,
    [],
  );
  const submit = useCallback(
    (value: string): boolean => {
      const raw = value.trim();
      if (!raw) return false;
      written.current = [...written.current, raw].slice(-60);
      const r = submitWhole(states, raw);
      setPieces(r.pieces);
      const hits = Object.keys(r.accepted).map(Number);
      if (hits.length === 0) return false;
      setStates(r.states);
      const list = inputs.map((x, i) => (r.accepted[i] ? [...x, ...r.accepted[i]!] : x));
      setInputs(list);
      const opened = hits.flatMap((i) =>
        newlyRevealed(states[i]!, r.states[i]!).map((p) => starts[i]! + p),
      );
      if (!practice) for (const i of hits) useLineSaves.getState().setInputs(file.id, i, list[i]!);
      if (opened.length) {
        setStage({ flash: { positions: opened, at: performance.now() } });
        setGlow(new Set(opened));
      }
      let filled = false;
      for (const i of hits) {
        const pct = linePercent(r.states[i]!);
        if (pct > (useLineSaves.getState().progress[file.id]?.[i]?.best ?? 0))
          useLineSaves.getState().patch(file.id, i, { best: pct });
        // 1文が 100％に なった: コップに 少し 多く 入る
        if (lineFull(r.states[i]!) && !lineFull(states[i]!)) {
          filled = true;
          trust(`lines:${file.id}:${i}:full`, TRUST_GAIN.full);
        }
      }
      const pct = wholePercent(r.states);
      if (pct > (whole.best ?? 0)) patchWhole({ best: pct });
      if (pct === 100 && percent < 100)
        log({
          kind: "listen",
          itemId: `listen:${file.id}:all`,
          label: file.title,
          answer: report(r.states, list),
          result: "ok",
        });
      if (filled) playSfx("cheer");
      else if (opened.length) playSfx("ok");
      return true;
    },
    [
      states,
      inputs,
      starts,
      file,
      practice,
      whole.best,
      percent,
      patchWhole,
      trust,
      log,
      report,
      setStage,
    ],
  );
  useEffect(() => {
    if (glow.size === 0) return;
    const id = window.setTimeout(() => setGlow(new Set()), GLOW_MS);
    return () => window.clearTimeout(id);
  }, [glow]);

  /** ①から 問題へ（％を 先生の 画面に 送る）。 */
  const toQuestions = () => {
    stop();
    if (percent < 100)
      log({
        kind: "listen",
        itemId: `listen:${file.id}:all`,
        label: file.title,
        answer: report(states, inputs),
        result: hearResult(percent, lines.unlockRate),
      });
    setStep(nextStep(lines, whole));
  };

  const unlock = useCallback(() => {
    patchWhole({ unlocked: true });
    logInput({
      kind: "task",
      itemId: `listen:${file.id}:unlock`,
      label: t("lines.unlockLabel"),
      answer: file.title,
      ...(practice ? { where: PRACTICE_WHERE } : {}),
    });
  }, [patchWhole, file, practice]);

  const answered = (
    kind: "question" | "action",
    at: number,
    label: string,
    text: string,
    ok: boolean,
  ) => {
    const key = kind === "question" ? "questions" : "actions";
    log({
      kind: "choice",
      itemId: `listen:${file.id}:${kind}:${at}`,
      label,
      answer: text,
      result: ok ? "ok" : "ng",
    });
    if (whole[key]?.[at] === undefined) {
      patchWhole({ [key]: { ...whole[key], [at]: ok ? "ok" : "ng" } });
      if (ok)
        trust(
          `lines:${file.id}:${kind}:${at}`,
          kind === "question" ? TRUST_GAIN.picture : TRUST_GAIN.action,
        );
    }
    playSfx(ok ? "ok" : "pi");
  };
  const goNext = () => {
    stop();
    setEvidence(null);
    setCur(0);
    setStep(nextStep(lines, whole));
  };

  const finish = useCallback(() => {
    stop();
    const list = usePlay.getState().memos;
    if (!practice && !list.some((m) => m.id === file.memo.id))
      usePlay.setState({ memos: [...list, { ...file.memo }] });
    playSfx("pi");
    onDone();
  }, [file, stop, onDone, practice]);

  const voiceError = voiceErr && (
    <VoiceError
      reason={voiceErr}
      browserVoice={voiceRef.current?.hasBrowserVoice() ?? false}
      onSettings={() => setSettingsOpen(true)}
      onRetry={() => void play(last.current.from, last.current.continuous)}
      onBrowser={() => {
        voiceRef.current?.useBrowserVoice(true);
        void play(last.current.from, last.current.continuous);
      }}
      onLeave={() => navigate("/stages")}
    />
  );
  const settings = settingsOpen && (
    <div className="pointer-events-auto fixed inset-0 z-40">
      <SettingsScreen
        onClose={() => {
          setSettingsOpen(false);
          stop();
          setVoiceKey((k) => k + 1);
          setVoiceErr(null);
        }}
      />
    </div>
  );

  if (step.phase === "intro") {
    const resume = inputs.some((x) => x.length > 0);
    return (
      <Dock>
        <div
          className="glass-rainbow pop text-ink phone:max-h-[var(--panel-h)] phone:overflow-y-auto phone:px-5 low:gap-1 low:pt-3 low:pb-3 mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-[2.2rem] px-7 pt-6 pb-6"
          data-testid="lines-intro"
        >
          <Title file={file} />
          <div className="cream-box rounded-2xl px-4 py-3">
            <p className="mb-1 inline-flex items-center gap-1 rounded-full bg-[#a8620c] px-4 pt-3 pb-2.5 text-base leading-tight font-extrabold text-white">
              <span aria-hidden>
                <EmojiPic ch="👂" />
              </span>
              <RubyText text={t("listen.focus")} />
            </p>
            <p className="low:leading-[1.8] text-xl leading-[2.2] font-extrabold">
              <GlossText text={file.focus} />
            </p>
          </div>
          {/* 横の スマホは、せつめいの 右に ボタン（字に かぶらない） */}
          <div className="low:flex low:items-end low:gap-2 contents">
            <ol className="text-cocoa low:min-w-0 low:flex-1 flex flex-col gap-0.5 text-lg leading-[2.1] font-bold">
              <li>
                <StepChip n={1} /> <RubyText text={t("lines.introStep1")} />
              </li>
              {lines.questions.length > 0 && (
                <li>
                  <StepChip n={2} />{" "}
                  <RubyText text={t("lines.introStep2", { n: lines.unlockRate })} />
                </li>
              )}
              {lines.actions.length > 0 && (
                <li>
                  <StepChip n={lines.questions.length > 0 ? 3 : 2} />{" "}
                  <RubyText text={t("lines.introStep3")} />
                </li>
              )}
            </ol>
            <div className="phone:sticky phone:z-10 tall:-bottom-6 tall:-mb-6 tall:bg-[var(--paper)] tall:pt-1 tall:pb-6 low:bottom-0 low:shrink-0 flex justify-end">
              <button
                type="button"
                className="btn btn-primary min-h-14 px-8 text-xl"
                onClick={() => {
                  const next = nextStep(lines, whole);
                  // 問題の とちゅうで やめた 人は、その 問題から（まだなら 聞く 所から）
                  const started = Object.keys({ ...whole.questions, ...whole.actions }).length > 0;
                  setStep(started && next.phase !== "finish" ? next : { phase: "hear" });
                  if (!started || next.phase === "finish") void play(0);
                }}
                data-testid="lines-start"
              >
                <BtnIcon name="play" />
                <RubyText text={t(resume ? "listen.resume" : "listen.start")} />
              </button>
            </div>
          </div>
        </div>
      </Dock>
    );
  }

  if (step.phase === "finish") {
    return (
      <>
        <Dock>
          <section
            className="glass-rainbow pop text-ink low:h-[min(var(--panel-h),310px)] low:min-h-0 low:overflow-y-auto flex h-[50vh] max-h-[380px] min-h-[310px] w-full max-w-5xl flex-col gap-2 rounded-[2rem] px-5 py-3"
            data-testid="lines-finish"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Title file={file} />
              <span className="text-xl font-extrabold whitespace-nowrap text-[#157a4e]">
                <RubyText text={t("lines.finishTitle")} /> {percent}%
              </span>
              <span className="ml-auto flex items-center gap-1 text-lg">
                {lines.questions.map((_, i) => (
                  <Mark key={`q${i}`} v={whole.questions?.[i]} />
                ))}
                {lines.actions.map((_, i) => (
                  <Mark key={`a${i}`} v={whole.actions?.[i]} />
                ))}
              </span>
            </div>
            {voiceError}
            <ol className="cream-box flex min-h-14 flex-1 flex-col overflow-y-auto rounded-2xl px-2 py-1">
              {file.script.map((l, i) => {
                const pct = linePercent(states[i]!);
                return (
                  <li key={i}>
                    <div
                      className={`flex items-center gap-2 rounded-xl px-1 ${playing && cur === i ? "bg-[#dff3e6]" : ""}`}
                    >
                      <button
                        type="button"
                        className="btn btn-sub h-8 w-12 shrink-0 p-0 text-sm"
                        onClick={() => void play(i, false)}
                        aria-label={t("lines.hearLine", { n: i + 1 })}
                        data-testid={`lines-sum-${i}`}
                      >
                        {i + 1} ▶
                      </button>
                      <Speaker file={file} id={l.speaker} />
                      <span className="text-ink min-w-0 flex-1 text-base leading-[2.2] font-extrabold">
                        <GlossText text={l.text} />
                      </span>
                      <span
                        className={`w-12 shrink-0 text-right text-sm font-extrabold ${pct >= 100 ? "text-[#157a4e]" : "text-cocoa"}`}
                      >
                        {pct}%
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-cocoa text-sm font-bold max-md:hidden">
                <RubyText text={t("lines.finishHelp")} />
              </span>
              {percent < 100 && (
                <button
                  type="button"
                  className="btn btn-sub ml-auto min-h-12 px-4"
                  onClick={() => {
                    setStep({ phase: "hear" });
                    void play(0);
                  }}
                  data-testid="lines-aim"
                >
                  <BtnIcon name="medal" />
                  <RubyText text={t("lines.aim100")} />
                </button>
              )}
              <button
                type="button"
                className={`btn btn-primary min-h-12 shrink-0 px-6 text-lg whitespace-nowrap ${percent < 100 ? "" : "ml-auto"}`}
                onClick={finish}
                data-testid="lines-finish-close"
              >
                <BtnIcon name="flag" />
                <RubyText text={t("lines.finish")} />
              </button>
            </div>
          </section>
        </Dock>
        {settings}
      </>
    );
  }

  if (step.phase !== "hear") {
    return (
      <>
        <Dock>
          <section
            className="glass-rainbow pop text-ink low:h-[min(var(--panel-h),320px)] low:min-h-0 low:overflow-y-auto flex h-[50vh] max-h-[390px] min-h-[320px] w-full max-w-5xl flex-col gap-1.5 rounded-[2rem] px-5 py-3 max-md:h-auto max-md:max-h-[70dvh] max-md:overflow-y-auto"
            data-testid={`lines-stage-${step.phase}`}
            data-at={step.at}
          >
            <div className="flex flex-wrap items-center gap-2">
              <StageTabs
                phase={step.phase}
                hasQuestion={lines.questions.length > 0}
                hasAction={lines.actions.length > 0}
              />
              <span className="text-cocoa text-sm font-extrabold" data-testid="lines-question-no">
                {t("lines.step", {
                  n: step.at + 1,
                  total: (step.phase === "question" ? lines.questions : lines.actions).length,
                })}
              </span>
              <button
                type="button"
                className="btn btn-sub ml-auto min-h-10 px-3 py-1 text-sm"
                onClick={() => (playing ? stop() : void play(0))}
                data-testid="lines-hear-all"
              >
                <BtnIcon name={playing ? "stop" : "speaker"} />
                <RubyText text={t(playing ? "listen.stop" : "lines.hearAll")} />
              </button>
            </div>
            {voiceError}
            {step.phase === "question" ? (
              <QuestionStep
                key={step.at}
                question={lines.questions[step.at]!}
                text={texts[lines.questions[step.at]!.line]!}
                onHear={() => void play(lines.questions[step.at]!.line, false)}
                onAnswer={(ok, pick) => {
                  const q = lines.questions[step.at]!;
                  answered("question", step.at, q.question, pick.label, ok);
                  stop();
                  setEvidence(q.line);
                }}
                onNext={goNext}
              />
            ) : (
              <ActionStep
                key={step.at}
                action={lines.actions[step.at]!}
                onAnswer={(ok, text) =>
                  answered("action", step.at, lines.actions[step.at]!.question, text, ok)
                }
                onNext={goNext}
              />
            )}
          </section>
        </Dock>
        {settings}
      </>
    );
  }

  const done = nextStep(lines, whole).phase === "finish";
  return (
    <>
      <Dock>
        {/* せまい 画面では たてに 積む（上に 聞く・打つ 所、下に 話の 文） */}
        {/* 声が 作れない ときは エラーの 箱の 分だけ 高くする（下の ボタンが 外に 出ないように） */}
        <div
          className={`low:flex-row low:gap-2 low:overflow-visible low:max-h-none tall:max-md:h-[max(min(76dvh,calc(var(--panel-h)-7rem)),min(16rem,var(--panel-h)))] tall:max-md:max-h-none tall:max-md:min-h-0 flex w-full gap-3 max-md:h-auto max-md:max-h-[72dvh] max-md:flex-col max-md:overflow-y-auto ${voiceError ? "low:h-[var(--panel-h)] low:min-h-0 h-[56vh] min-h-[330px]" : "low:h-[min(var(--panel-h),320px)] low:min-h-0 h-[50vh] max-h-[390px] min-h-[310px]"}`}
        >
          <section
            className="glass-rainbow pop text-ink low:w-[42%] low:shrink low:overflow-y-auto low:max-sm:w-1/2 low:gap-1 low:px-3 low:py-1.5 relative flex w-[38%] min-w-0 flex-col gap-1.5 overflow-visible rounded-[2rem] px-4 py-2.5 max-md:w-full max-md:shrink-0"
            data-testid="lines-memo"
          >
            <div className="flex flex-wrap items-center gap-2">
              {/* 縦の スマホは、下の 話の 文を 多く 見せる（題は 上の「いま する こと」と 始めの カードに ある） */}
              <div className="tall:max-md:hidden">
                <Title file={file} />
              </div>
              {preparing && (
                <span className="text-cocoa ml-auto animate-pulse text-sm font-extrabold">
                  <RubyText text={t("listen.preparing")} />
                </span>
              )}
            </div>
            {voiceError ?? (
              <>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="btn btn-primary min-h-11 flex-1 px-3 py-1"
                    onClick={() => (playing ? stop() : void play(cur))}
                    data-testid="lines-play"
                  >
                    <BtnIcon name={playing ? "stop" : "speaker"} />
                    <RubyText
                      text={t(
                        playing ? "listen.stop" : cur > 0 ? "lines.resumePlay" : "lines.play",
                      )}
                    />
                  </button>
                  <IconBtn
                    label={t("lines.back")}
                    onClick={() => void play(Math.max(0, cur - 1))}
                    testId="lines-back"
                  >
                    ⏪
                  </IconBtn>
                  <IconBtn
                    label={t("listen.restart")}
                    onClick={() => void play(0)}
                    testId="lines-restart"
                  >
                    ⏮
                  </IconBtn>
                </div>
                <div
                  className="phone:flex-wrap flex items-center gap-1"
                  role="group"
                  aria-label={t("listen.speed")}
                >
                  <span className="text-cocoa low:hidden pt-1.5 text-sm leading-tight font-extrabold">
                    <RubyText text={t("listen.speed")} />
                  </span>
                  <div className="seg flex-nowrap">
                    {speeds.map((s) => (
                      <button
                        key={s.rate}
                        type="button"
                        className="min-h-8! px-2! text-sm!"
                        aria-pressed={rate === s.rate}
                        onClick={() => setRate(s.rate)}
                      >
                        <RubyText text={t(s.key)} />
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            <HearBox
              states={states}
              pieces={pieces}
              percent={percent}
              unlockRate={lines.unlockRate}
              unlocked={open}
              minLength={file.check.minLength}
              submit={submit}
              onUnlock={unlock}
            />
          </section>
          <section
            className="glass-rainbow pop text-ink low:h-auto low:min-h-0 low:flex-1 low:px-3 tall:max-md:h-auto tall:max-md:min-h-[200px] tall:max-md:flex-1 flex min-w-0 flex-1 flex-col gap-1.5 rounded-[2rem] px-4 py-2.5 max-md:h-[36dvh] max-md:min-h-[220px] max-md:flex-none"
            data-testid="lines-stage-hear"
          >
            <div className="flex flex-wrap items-center gap-2">
              <StageTabs
                phase="hear"
                hasQuestion={lines.questions.length > 0}
                hasAction={lines.actions.length > 0}
              />
              <Challenge lines={lines} />
            </div>
            <Script
              file={file}
              states={states}
              starts={starts}
              glow={glow}
              cur={cur}
              playing={playing}
              onPick={open ? (i) => void play(i, false) : undefined}
            />
            <div className="flex items-center gap-2">
              <span className="text-cocoa low:max-md:invisible low:max-md:h-0 tall:max-md:text-xs tall:max-md:leading-[1.7] min-w-0 flex-1 text-sm leading-[2] font-bold">
                <RubyText
                  text={open ? t("lines.openHelp") : t("lines.lockedHelp", { n: lines.unlockRate })}
                />
              </span>
              <button
                type="button"
                className={`btn btn-primary min-h-11 px-4 py-1 ${open ? "shine" : ""}`}
                disabled={!open}
                onClick={toQuestions}
                data-testid="lines-to-questions"
              >
                <BtnIcon name={done ? "flag" : "next"} />
                <RubyText text={t(done ? "lines.toFinish" : "lines.toQuestions")} />
              </button>
            </div>
          </section>
        </div>
      </Dock>
      {settings}
    </>
  );
}

function Title({ file }: { file: ListeningFile }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span aria-hidden className="text-xl">
        <EmojiPic ch="🎧" />
      </span>
      <h3 className="min-w-0 text-lg leading-snug font-extrabold">
        <RubyText text={file.title} />
      </h3>
    </div>
  );
}

/** 話す 人の 札（1人で 話す ときは 出さない）。 */
function Speaker({ file, id }: { file: ListeningFile; id: string }) {
  if (file.participants.length < 2) return null;
  return (
    <span
      className="w-[6.2rem] shrink-0 rounded-full px-1 pt-2.5 pb-1 text-center text-sm leading-tight font-extrabold whitespace-nowrap text-white"
      style={{ background: SPEAKER_COLORS[id] ?? "#6e5648" }}
    >
      <RubyText text={file.participants.find((p) => p.id === id)?.name ?? id} />
    </span>
  );
}

/** 話の 全部の 文（虫食い）。読んで いる 文に 色が 付き、見える 所へ 動く。 */
function Script({
  file,
  states,
  starts,
  glow,
  cur,
  playing,
  onPick,
}: {
  file: ListeningFile;
  states: readonly ListeningState[];
  starts: readonly number[];
  glow: ReadonlySet<number>;
  cur: number;
  playing: boolean;
  /** 文ごとに 聞ける とき（50％を こえた あと）。 */
  onPick?: (i: number) => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!playing) return;
    const list = listRef.current;
    const row = list?.children[cur] as HTMLElement | undefined;
    if (!list || !row) return;
    // 読んで いる 文が、いつも まん中に 近い 所に 見える ように する（ページの ほかの 所は 動かさない）
    list.scrollTo({
      top: row.offsetTop - list.offsetTop - (list.clientHeight - row.clientHeight) / 2,
      behavior: "smooth",
    });
  }, [cur, playing]);
  return (
    <ol
      ref={listRef}
      className="cream-box relative flex min-h-0 flex-1 flex-col overflow-y-auto rounded-2xl px-1 py-1"
      data-testid="lines-script"
    >
      {file.script.map((l, i) => {
        const s = states[i]!;
        const now = playing && i === cur;
        const local = new Set([...glow].map((p) => p - starts[i]!));
        return (
          <li
            key={i}
            className={`flex items-center gap-2 rounded-xl px-1.5 ${now ? "bg-[#dff3e6]" : ""}`}
            data-testid={`lines-row-${i}`}
            data-percent={linePercent(s)}
            data-now={now ? "true" : undefined}
          >
            {onPick ? (
              <button
                type="button"
                className="btn btn-sub h-7 w-11 shrink-0 p-0 text-sm"
                onClick={() => onPick(i)}
                aria-label={t("lines.hearLine", { n: i + 1 })}
                data-testid={`lines-line-${i}`}
              >
                {i + 1} ▶
              </button>
            ) : (
              <span className="text-cocoa w-5 shrink-0 text-center text-sm font-extrabold">
                {i + 1}
              </span>
            )}
            <Speaker file={file} id={l.speaker} />
            <span className="text-cocoa min-w-0 flex-1 text-[1.15rem] leading-[2.2] font-extrabold whitespace-pre-wrap max-md:text-base">
              <ClozeLine text={l.text} start={0} revealed={s.revealed} glow={local} />
            </span>
            {lineFull(s) && (
              <span className="shrink-0 text-sm" aria-hidden>
                ✨
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function StepChip({ n }: { n: 1 | 2 | 3 }) {
  const color = n === 1 ? "bg-[#2468a8]" : n === 2 ? "bg-[#7b5bc9]" : "bg-[#17704a]";
  return (
    <span
      className={`inline-grid h-7 w-7 place-items-center rounded-full text-base font-extrabold text-white ${color}`}
    >
      {n}
    </span>
  );
}

/** ①②③ の どこに いるか（いまの 段だけ 色を こく）。 */
function StageTabs({
  phase,
  hasQuestion,
  hasAction,
}: {
  phase: "hear" | "question" | "action";
  hasQuestion: boolean;
  hasAction: boolean;
}) {
  const keys: { phase: typeof phase; key: UiKey }[] = [
    { phase: "hear", key: "lines.stage1" },
    ...(hasQuestion ? [{ phase: "question" as const, key: "lines.stage2" as UiKey }] : []),
    ...(hasAction ? [{ phase: "action" as const, key: "lines.stage3" as UiKey }] : []),
  ];
  const tabs = keys.map((x, i) => ({ n: i + 1, key: x.key }));
  const at = keys.findIndex((x) => x.phase === phase) + 1;
  return (
    <div className="tall:gap-1 flex items-center gap-1.5">
      {tabs.map((x, k) => (
        <span key={x.n} className="tall:gap-1 flex items-center gap-1.5">
          {k > 0 && (
            <span className="text-cocoa tall:text-[0.6rem] text-sm" aria-hidden>
              ▶
            </span>
          )}
          <span
            className={`tall:text-xs flex items-center gap-1 rounded-full px-3 pt-1.5 pb-1 text-sm leading-snug font-extrabold whitespace-nowrap max-sm:px-2 ${at === x.n ? "bg-[#1f7a86] text-white" : at > x.n ? "bg-[#dff3e6] text-[#157a4e]" : "bg-[#f3e7cf] text-[#76614f]"}`}
            data-active={at === x.n ? "true" : undefined}
          >
            {at > x.n ? "✓" : x.n}{" "}
            {/* 小さい スマホでは、いまの 段だけ 名前を 出す（ほかは 番号） */}
            <span className={at === x.n ? "" : "low:max-md:hidden narrow:hidden"}>
              <RubyText text={t(x.key)} />
            </span>
          </span>
        </span>
      ))}
    </div>
  );
}

/** ① 聞いて 書く 所（入れる 所・結果・全体の ％の 棒・ヒント・先生の パスワード）。 */
function HearBox({
  states,
  pieces,
  percent,
  unlockRate,
  unlocked,
  minLength,
  submit,
  onUnlock,
}: {
  states: readonly ListeningState[];
  pieces: readonly HeardPiece[];
  percent: number;
  unlockRate: number;
  /** もう 問題に 進める（パスワードは 要らない）。 */
  unlocked: boolean;
  minLength: number;
  submit: (v: string) => boolean;
  onUnlock: () => void;
}) {
  const [value, setValue] = useState("");
  const [shake, setShake] = useState(0);
  const [paste, setPaste] = useState(false);
  const [hint, setHint] = useState<{ line: number; word: string; level: 1 | 2 } | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const send = () => {
    if (!value.trim()) return;
    if (!submit(value)) setShake((n) => n + 1);
    setValue("");
  };
  // 外れて ゆれた あとも、すぐ つづけて 打てる ように する（key が 変わって 作り直される ため）
  useEffect(() => {
    if (shake) input.current?.focus();
  }, [shake]);

  const hiddenIn = (i: number) => hiddenKeywords(states[i]!);
  const pressHint = () => {
    if (hint && hint.level === 1 && hiddenIn(hint.line).includes(hint.word)) {
      setHint({ ...hint, level: 2 });
      return;
    }
    const line = states.findIndex((_, i) => hiddenIn(i).length > 0);
    setHint(line < 0 ? null : { line, word: hiddenIn(line)[0]!, level: 1 });
  };
  const hintText = (() => {
    if (!hint || !hiddenIn(hint.line).includes(hint.word)) return null;
    const h = keywordHint(states[hint.line]!, hint.word, hint.level);
    return `${hint.line + 1}. ${
      hint.level === 1
        ? t("listen.hint1", { masked: h.masked, n: h.count })
        : t("listen.hint2", { reading: h.reading })
    }`;
  })();
  const one = pieces.length === 1 ? pieces[0]! : null;

  return (
    <>
      <form
        className="relative flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          key={shake}
          ref={input}
          className={`input min-w-0 flex-1 py-2 ${shake ? "nudge" : ""}`}
          value={value}
          onChange={(e) => {
            setPaste(false);
            setValue(e.target.value);
          }}
          onPaste={(e) => {
            e.preventDefault();
            setPaste(true);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setPaste(true);
          }}
          autoComplete="off"
          spellCheck={false}
          placeholder={t("lines.placeholder")}
          aria-label={t("lines.placeholder")}
          data-testid="lines-input"
        />
        <button type="submit" className="btn btn-primary px-4 py-2" data-testid="lines-submit">
          <BtnIcon name="good" />
          <RubyText text={t("listen.submit")} />
        </button>
      </form>
      <div
        className="low:min-h-[2.6rem] max-h-[4.4rem] min-h-[1.9rem] overflow-y-auto text-sm font-bold"
        data-testid="lines-result"
        aria-live="polite"
      >
        {paste ? (
          <p className="text-[#b03a48]">
            <RubyText text={t("listen.paste")} />
          </p>
        ) : one ? (
          <p className="flex flex-wrap items-center gap-x-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-sm font-extrabold text-white ${BADGE_COLOR[one.kind]}`}
              data-kind={one.kind}
            >
              <RubyText text={t(`listen.badge.${one.kind}` as UiKey)} />
            </span>
            <span className="text-ink">{one.text}</span>
            {one.kind === "tooShort" && (
              <span className="text-cocoa w-full text-sm">
                <RubyText text={t("listen.why.tooShort", { n: minLength })} />
              </span>
            )}
          </p>
        ) : pieces.length > 1 ? (
          <p className="flex flex-wrap items-center gap-1">
            {pieces.map((p, i) => {
              const ok = HIT_KINDS.has(p.kind) || p.kind === "repeat";
              return (
                <span
                  key={i}
                  className={`rounded-full px-2 py-0.5 text-sm font-extrabold text-white ${ok ? "bg-[#17704a]" : "bg-[#6e5648]"}`}
                  data-kind={p.kind}
                >
                  {ok ? "✓" : "×"} {p.text}
                </span>
              );
            })}
          </p>
        ) : (
          <p className="text-cocoa phone:text-xs phone:leading-[1.7] text-sm leading-[2]">
            <RubyText text={t("lines.inputHelp")} />
          </p>
        )}
      </div>
      <div className="low:mt-0 mt-1.5 flex items-center gap-2 text-sm font-extrabold">
        <span className="whitespace-nowrap">
          <RubyText text={t("lines.percent")} />{" "}
          <span data-testid="lines-percent" data-value={percent}>
            {percent}%
          </span>
        </span>
        <div
          className="relative h-4 flex-1 overflow-visible rounded-full bg-[#ecdfc4]"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${percent >= 100 ? "bg-[#f0b429]" : percent > unlockRate ? "bg-[#1f9b6c]" : "bg-[#2d9ae8]"}`}
            style={{ width: `${Math.min(100, percent)}%` }}
          />
          <span
            className="absolute -top-3 text-sm"
            style={{ left: `calc(${unlockRate}% - 0.4rem)` }}
            aria-hidden
          >
            <EmojiPic ch="🚩" />
          </span>
          <span className="absolute -top-3 -right-1.5 text-sm" aria-hidden>
            <EmojiPic ch="★" />
          </span>
        </div>
      </div>
      <div className="low:flex-nowrap low:gap-1 mt-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-sub low:px-3 low:text-sm min-h-11 px-4 text-base max-sm:px-3 max-sm:text-sm"
          onClick={pressHint}
          data-testid="lines-hint"
        >
          <BtnIcon name="hint" />
          <RubyText text={t("listen.hint")} />
        </button>
        {hintText ? (
          <span className="text-ink min-w-0 flex-1 text-base font-extrabold">{hintText}</span>
        ) : (
          <span className="flex-1" />
        )}
        {!unlocked && (
          <button
            type="button"
            className="btn btn-sub low:px-3 low:text-sm min-h-11 px-4 text-base max-sm:px-3 max-sm:text-sm"
            onClick={() => setKeyOpen((v) => !v)}
            aria-expanded={keyOpen}
            data-testid="lines-key-open"
          >
            <BtnIcon name="key" />
            <RubyText text={t("lines.key")} />
          </button>
        )}
      </div>
      {keyOpen && !unlocked && <KeyBox onOk={onUnlock} />}
    </>
  );
}

/** 先生の パスワードを 入れる 所。 */
function KeyBox({ onOk }: { onOk: () => void }) {
  const [word, setWord] = useState(rememberedKey);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<"wrong" | "none" | null>(null);
  const [shake, setShake] = useState(0);
  const check = async () => {
    if (!word.trim() || busy) return;
    setBusy(true);
    const saved = await fetchListenUnlock();
    setBusy(false);
    if (!saved) {
      setMsg("none");
      return;
    }
    if (await matchesUnlockWord(word, saved)) {
      rememberedKey = word;
      playSfx("ok");
      onOk();
      return;
    }
    setMsg("wrong");
    setShake((n) => n + 1);
  };
  return (
    <form
      className="pop cream-box absolute right-3 bottom-14 left-3 z-10 flex flex-col gap-1 rounded-[1.6rem] p-3 shadow-[var(--lift-s)]"
      onSubmit={(e) => {
        e.preventDefault();
        void check();
      }}
      data-testid="lines-key"
    >
      <div className="flex gap-2">
        <input
          key={shake}
          className={`input min-w-0 flex-1 py-1.5 ${shake ? "nudge" : ""}`}
          value={word}
          onChange={(e) => {
            setMsg(null);
            setWord(e.target.value);
          }}
          autoComplete="off"
          spellCheck={false}
          placeholder={t("lines.keyPlaceholder")}
          aria-label={t("lines.keyPlaceholder")}
          data-testid="lines-key-input"
        />
        <button
          type="submit"
          className="btn btn-primary px-3 py-1.5 text-sm"
          disabled={busy}
          data-testid="lines-key-submit"
        >
          <BtnIcon name="key" />
          <RubyText text={t("lines.keyOpen")} />
        </button>
      </div>
      {msg && (
        <p className="text-sm font-extrabold text-[#b03a48]" data-testid="lines-key-msg">
          <RubyText text={t(msg === "wrong" ? "lines.keyWrong" : "lines.keyNone")} />
        </p>
      )}
    </form>
  );
}

/** チャレンジの 言葉（N5 を こえる。「信頼」）。押すと 英語と コップの 絵。 */
function Challenge({ lines }: { lines: ListeningLines }) {
  const [openWord, setOpenWord] = useState<string | null>(null);
  if (lines.challenge.length === 0) return null;
  return (
    <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5">
      <span className="text-cocoa text-sm font-extrabold max-xl:hidden">
        <RubyText text={t("lines.challenge")} />
      </span>
      {lines.challenge.map((c) => (
        <button
          type="button"
          key={c.word}
          className="flex items-center gap-1 rounded-full bg-[#ffe08a] px-3 pt-2 pb-1 text-sm leading-snug font-extrabold text-[#6a430a]"
          onClick={() => setOpenWord((w) => (w === c.word ? null : c.word))}
          aria-expanded={openWord === c.word}
          data-testid="lines-challenge"
        >
          <EmojiPic ch="💡" />
          {openWord === c.word ? (
            <span className="flex items-center gap-1" data-testid="lines-challenge-open">
              <RubyText text={c.word} /> = {c.en}
              {lines.cupAt !== undefined && <TrustCup level={0} size={22} />}
            </span>
          ) : (
            <span>{c.en}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** スマホ: 答えた あと、答えの 所まで わくを 送る（下の「つぎへ」に かくれないように）。はじめは いちばん 上。 */
function useAnswerInView(answered: boolean, selector: string) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = root.current?.closest("section");
    if (!box || !viewNow().phone) return;
    const el = answered ? root.current?.querySelector(selector) : null;
    const top = el
      ? box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 12
      : 0;
    box.scrollTo?.({ top, behavior: answered ? "smooth" : "auto" });
  }, [answered, selector]);
  return root;
}

/** ② 話の 中身の 問題。3まいの 絵から えらぶ。答えたら、答えの ある 文を 見せて もう 一度 聞ける。 */
function QuestionStep({
  question,
  text,
  onHear,
  onAnswer,
  onNext,
}: {
  question: ListenQuestion;
  /** 答えの ある 文。 */
  text: string;
  onHear: () => void;
  onAnswer: (ok: boolean, pick: LinePictureOption) => void;
  onNext: () => void;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const root = useAnswerInView(pick !== null, '[data-testid="lines-answer-text"]');
  const answer = question.picture.answer;
  const ok = pick === answer;
  // 絵文字の 絵は、下に 言葉も 出す（絵だけでは 仕事の ちがいが 分かりにくい）
  const emoji = question.picture.options.some((o) => o.icons);
  return (
    <div ref={root} className="tall:max-md:flex-none flex min-h-0 flex-1 flex-col gap-1.5">
      <h4 className="text-xl leading-[2.1] font-extrabold" data-testid="lines-question">
        <GlossText text={question.question} />
      </h4>
      <div className="tall:max-md:min-h-[9.5rem] tall:max-md:shrink-0 grid min-h-[104px] flex-1 grid-cols-3 gap-2">
        {question.picture.options.map((o) => {
          const right = o.id === answer;
          const chosen = pick === o.id;
          return (
            <button
              type="button"
              key={o.id}
              disabled={pick !== null}
              onClick={() => {
                setPick(o.id);
                onAnswer(right, o);
              }}
              className={`pick-card relative flex! min-h-0! flex-col items-center justify-center overflow-hidden p-1 ${pick === null ? "" : right ? "bg-[#cdeedb]!" : chosen ? "bg-[#ffdcd5]!" : "opacity-50"}`}
              aria-label={o.label}
              data-testid={`lines-picture-${o.id}`}
              data-correct={right ? "true" : undefined}
            >
              <span className="flex min-h-0 flex-1 items-center justify-center">
                <Picture option={o} />
              </span>
              {(emoji || pick !== null) && (
                <span className="text-ink text-sm leading-[1.9] font-extrabold">
                  <RubyText text={o.label} />
                </span>
              )}
              {pick !== null && right && (
                <span className="absolute top-1 right-1 rounded-full bg-[#17704a] px-2 text-sm font-extrabold text-white">
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>
      {pick !== null && (
        <>
          <div
            className="cream-box flex items-center gap-2 rounded-xl px-3 pt-1"
            data-testid="lines-answer-text"
          >
            <button
              type="button"
              className="btn btn-sub h-9 w-9 shrink-0 p-0 text-sm"
              onClick={onHear}
              aria-label={t("lines.hearThis")}
              data-testid="lines-hear-answer"
            >
              ▶
            </button>
            <p className="text-ink text-lg leading-[2.1] font-extrabold">
              <GlossText text={text} />
            </p>
          </div>
          <div className="phone:sticky phone:-bottom-3 phone:z-10 phone:-mb-3 phone:bg-[var(--paper)] phone:pt-1 phone:pb-3 flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Feedback ok={ok} text={ok ? t("lines.pictureOk") : t("lines.pictureNg")} />
            </div>
            <button
              type="button"
              className="btn btn-primary min-h-11 px-4 py-1"
              onClick={onNext}
              data-testid="lines-next"
            >
              <RubyText text={t("lines.next")} /> <BtnIcon name="next" end />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * 絵の 1まい。本物の 絵（image）→ 仮の 絵（draft）→ 画面で 描く 絵（cup・clock・icons）の 順に 出す。
 * 本物の 絵の ファイルを 置けば、そのまま 替わる（docs/codex/社長の話の絵.md）。
 */
function Picture({ option }: { option: LinePictureOption }) {
  const chain = [option.image, option.draft].filter((x): x is string => Boolean(x));
  const [failed, setFailed] = useState(0);
  const drawn = Boolean(option.cup || option.clock || option.icons);
  const src = chain[failed];
  if (src) {
    // 最後の 1まいで、描く 絵も 無い ときは WorkImage が ネクマックスの 絵に 替える
    if (failed === chain.length - 1 && !drawn)
      return <WorkImage src={src} className="h-full w-full" />;
    return (
      <img
        key={src}
        src={`${import.meta.env.BASE_URL}${src.replace(/^\//, "")}`}
        alt=""
        className="h-full w-full object-contain"
        onError={() => setFailed((n) => n + 1)}
      />
    );
  }
  if (option.cup) {
    return (
      <span className="flex items-center gap-1">
        {option.cup.map((lv, k) => (
          <span key={k} className="flex items-center gap-1">
            {k > 0 && (
              <span className="text-cocoa text-xl font-extrabold" aria-hidden>
                →
              </span>
            )}
            <TrustCup
              level={lv}
              size={option.cup!.length > 2 ? 52 : option.cup!.length > 1 ? 70 : 110}
            />
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center justify-center gap-1">
      {option.clock && <ClockFace time={option.clock} size={100} />}
      {option.icons?.map((ic, k) => (
        <span
          key={k}
          className={option.clock ? "text-5xl" : option.icons!.length > 3 ? "text-3xl" : "text-5xl"}
          aria-hidden
        >
          {ic}
        </span>
      ))}
    </span>
  );
}

/** ③ 行動で 答える。 */
function ActionStep({
  action,
  onAnswer,
  onNext,
}: {
  action: ListenAction;
  onAnswer: (ok: boolean, text: string) => void;
  onNext: () => void;
}) {
  const [pick, setPick] = useState<number | null>(null);
  const root = useAnswerInView(pick !== null, "[data-correct]");
  const ok = pick !== null && Boolean(action.options[pick]?.correct);
  return (
    <div ref={root} className="flex min-h-0 flex-1 flex-col gap-1.5">
      <h4 className="text-lg leading-[2.2] font-extrabold" data-testid="lines-action-question">
        <RubyText text={action.question} />
      </h4>
      <div className="phone:flex-none flex min-h-0 flex-1 flex-col justify-center gap-1.5">
        {action.options.map((o, k) => {
          const right = Boolean(o.correct);
          return (
            <button
              type="button"
              key={k}
              disabled={pick !== null}
              onClick={() => {
                setPick(k);
                onAnswer(right, o.text);
              }}
              className={`pick-card min-h-0! shrink-0 items-center px-5 pt-2.5 pb-1 text-left text-lg leading-snug font-extrabold ${pick === null ? "" : right ? "bg-[#cdeedb]!" : pick === k ? "bg-[#ffdcd5]!" : "opacity-50"}`}
              data-testid={`lines-action-${k}`}
              data-correct={right ? "true" : undefined}
            >
              {pick !== null && right ? "✓ " : ""}
              <RubyText text={o.text} />
            </button>
          );
        })}
      </div>
      <GlossChips texts={action.options.map((o) => o.text)} ask={action.question} />
      {pick !== null && (
        <div className="phone:sticky phone:-bottom-3 phone:z-10 phone:-mb-3 phone:bg-[var(--paper)] phone:pt-1 phone:pb-3 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Feedback ok={ok} text={ok ? action.ok : action.ng} />
          </div>
          <button
            type="button"
            className="btn btn-primary min-h-11 px-4 py-1"
            onClick={onNext}
            data-testid="lines-next"
          >
            <RubyText text={t("lines.next")} /> <BtnIcon name="next" end />
          </button>
        </div>
      )}
    </div>
  );
}

function Mark({ v }: { v: "ok" | "ng" | undefined }) {
  return (
    <span
      className={`w-5 shrink-0 text-center ${v === "ok" ? "text-[#157a4e]" : v === "ng" ? "text-[#c43a4b]" : "text-[#b9a58c]"}`}
    >
      {v === "ok" ? "○" : v === "ng" ? "×" : "－"}
    </span>
  );
}

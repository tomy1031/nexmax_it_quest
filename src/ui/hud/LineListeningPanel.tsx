import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import type { LinePictureOption, ListeningFile, ListeningLines } from "@/content/schema";
import { SettingsScreen } from "@/app/SettingsScreen";
import { logAnswer, logInput } from "@/lib/answers";
import type { AnswerInput } from "@/lib/answers-rules";
import { fetchListenUnlock } from "@/lib/app-settings";
import { playSfx } from "@/lib/audio";
import { hiddenKeywords, keywordHint, lineStarts, newlyRevealed } from "@/lib/listening/checks";
import { LISTENINGS } from "@/lib/listening/content";
import {
  canOpenPicture,
  HIT_KINDS,
  hearResult,
  lineDone,
  lineFull,
  linePercent,
  nextLine,
  startLine,
  submitHeard,
  toGlobal,
  type LineProgress,
} from "@/lib/listening/lines";
import { useLineSaves } from "@/lib/listening/lines-store";
import { initialListeningStage, useListeningStage } from "@/lib/listening/stage-store";
import { createLineVoice, type LineVoice } from "@/lib/listening/voice";
import { useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { addTrust, beginTrust } from "@/lib/trust-cup";
import { TRUST_GAIN } from "@/lib/trust-cup-rules";
import { matchesUnlockWord } from "@/lib/unlock-word";
import type { ListeningState } from "@/lib/listening/checks";
import { usePlay } from "@/stages/play-store";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { ClockFace, TrustCup } from "@/ui/TrustCup";
import {
  BADGE_COLOR,
  ClozeLine,
  Dock,
  Feedback,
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

type Phase = "intro" | "hear" | "picture" | "action" | "done" | "finish";

/**
 * 1文ずつ 3段階で 聞く（docs/design/16_社長の話.md。入社式の 社長の 話）。
 * ① 聞こえた 言葉を 書く（％）→ ② 50％を こえたら（または 先生の パスワード）同じ 文を 聞いて 絵を えらぶ
 * → ③ 意味の ある 文だけ 行動を えらぶ → 次の 文へ（同じ 文で 100％を めざしても よい）。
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
    <LinesRun key={file.id} file={file} lines={file.lines} onDone={onDone} practice={practice} />
  );
}

function LinesRun({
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
  const [progress, setProgress] = useState<Record<number, LineProgress>>(() =>
    practice ? {} : (saves.progress[file.id] ?? {}),
  );
  const [inputs, setInputs] = useState<string[][]>(() =>
    texts.map((_, i) => (practice ? [] : (saves.inputs[`${file.id}#${i}`] ?? []))),
  );
  const [states, setStates] = useState<ListeningState[]>(() =>
    texts.map((_, i) =>
      startLine(file, i, practice ? [] : (saves.inputs[`${file.id}#${i}`] ?? [])),
    ),
  );
  const [cur, setCur] = useState(() => Math.min(nextLine(lines, progress), total - 1));
  const [phase, setPhase] = useState<Phase>("intro");
  const speeds = practice ? PRACTICE_SPEEDS : SPEEDS;
  const [rate, setRate] = useState<number>(practice ? 1 : 0.85);
  const [playing, setPlaying] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [voiceErr, setVoiceErr] = useState<VoiceErr | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceKey, setVoiceKey] = useState(0);
  const voiceRef = useRef<LineVoice | null>(null);
  const runRef = useRef(0);

  const state = states[cur]!;
  const percent = linePercent(state);
  const work = lines.works[cur]!;
  const prog = progress[cur];

  const patch = useCallback(
    (i: number, p: Partial<LineProgress>) => {
      setProgress((all) => ({ ...all, [i]: { ...all[i], ...p } }));
      if (!practice) {
        useLineSaves.getState().patch(file.id, i, p);
        return;
      }
      // 一覧の くり返し: いちばん 高い ％だけ 残す（ステージの つづきの 場所は 変えない）
      const saved = useLineSaves.getState().progress[file.id]?.[i]?.best ?? 0;
      if ((p.best ?? 0) > saved) useLineSaves.getState().patch(file.id, i, { best: p.best });
    },
    [file.id, practice],
  );
  /** 記録の 置き場（一覧の くり返しは ステージの 外）。 */
  const log = useCallback(
    (a: AnswerInput) => logAnswer(practice ? { ...a, where: PRACTICE_WHERE } : a),
    [practice],
  );
  /** コップ（入社式の 信頼）が ある 練習だけ、水を 入れる。 */
  const trust = useCallback(
    (key: string, amount: number) => {
      if (lines.cupAt !== undefined && !practice) addTrust(key, amount);
    },
    [lines.cupAt, practice],
  );

  // ── 3D と 分ける 様子 ──
  const setStage = useListeningStage.setState;
  useEffect(() => {
    setStage({ ...initialListeningStage, id: file.id, phase: "intro" });
    usePlay.setState({
      objective: { text: t("lines.objective"), arrow: false, hints: [], lines: [] },
    });
    return () => {
      setStage(initialListeningStage);
      usePlay.setState({ objective: null });
    };
  }, [file.id, setStage]);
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
  useEffect(
    () =>
      setStage({
        phase: phase === "intro" ? "intro" : "listen",
        line: cur,
        speaker: file.script[cur]?.speaker ?? null,
        // 絵か 行動に 答えたら、その 文を 全部 見せる（答えあわせ）
        showAll: phase === "action" || phase === "done" || phase === "finish",
      }),
    [phase, cur, file, setStage],
  );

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

  const play = useCallback(
    async (i: number) => {
      const v = voiceRef.current;
      if (!v) return;
      stop();
      const run = runRef.current;
      setVoiceErr(null);
      setPlaying(true);
      if (i + 1 < total) v.prefetch(i + 1);
      try {
        await v.play(i, rate);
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
    [rate, stop, total, setStage],
  );

  /** その 文の ①から 始める（はじめて なら 声を 1回 流す）。 */
  const enterHear = useCallback(
    (i: number) => {
      setCur(i);
      setPhase("hear");
      // 「信頼 ゼロから スタート」の 文で、空の コップを 出す
      if (!practice && lines.cupAt !== undefined && i >= lines.cupAt) beginTrust();
      void play(i);
    },
    [lines.cupAt, play, practice],
  );

  // ── ① 書いた 文を 入れる ──
  /** この 回に 書いた 文（はずれも そのまま。先生の 画面に 送る。保存は しない）。 */
  const written = useRef<Map<number, string[]>>(new Map());
  const writtenOf = useCallback(
    (i: number, extra: string[] = []) => {
      const list = written.current.get(i);
      return (list?.length ? list : [...inputs[i]!, ...extra]).join(" / ");
    },
    [inputs],
  );
  const submit = useCallback(
    (value: string) => {
      const raw = value.trim();
      if (raw) written.current.set(cur, [...(written.current.get(cur) ?? []), raw].slice(-40));
      const before = states[cur]!;
      const { state: next, entries, accepted } = submitHeard(before, value);
      if (next === before) return { hit: false, entries };
      const opened = newlyRevealed(before, next);
      setStates((all) => all.map((s, i) => (i === cur ? next : s)));
      if (accepted.length) {
        const list = [...inputs[cur]!, ...accepted];
        setInputs((all) => all.map((x, i) => (i === cur ? list : x)));
        if (!practice) useLineSaves.getState().setInputs(file.id, cur, list);
      }
      if (opened.length) {
        setStage({
          flash: { positions: opened.map((p) => starts[cur]! + p), at: performance.now() },
        });
      }
      const pct = linePercent(next);
      if (pct > (progress[cur]?.best ?? 0)) patch(cur, { best: pct });
      // 100％に なった: コップに 少し 多く 入る
      if (lineFull(next) && !lineFull(before)) {
        playSfx("cheer");
        trust(`lines:${file.id}:${cur}:full`, TRUST_GAIN.full);
        log({
          kind: "listen",
          itemId: `listen:${file.id}:line:${cur}`,
          label: texts[cur]!,
          answer: `100% | ${writtenOf(cur, accepted)}`,
          result: "ok",
        });
      } else if (opened.length) playSfx("ok");
      const hit = entries.some((e) => HIT_KINDS.has(e.kind));
      return { hit, entries };
    },
    [
      states,
      cur,
      inputs,
      file.id,
      starts,
      progress,
      patch,
      texts,
      setStage,
      writtenOf,
      practice,
      log,
      trust,
    ],
  );

  /** ①から ②へ（％を 先生の 画面に 送る）。 */
  const toPicture = useCallback(() => {
    if (!lineFull(state)) {
      log({
        kind: "listen",
        itemId: `listen:${file.id}:line:${cur}`,
        label: texts[cur]!,
        answer: `${percent}% | ${writtenOf(cur)}`,
        result: hearResult(percent, lines.unlockRate),
      });
    }
    setPhase("picture");
    void play(cur);
  }, [state, file.id, cur, texts, percent, writtenOf, lines.unlockRate, play, log]);

  const unlock = useCallback(() => {
    patch(cur, { unlocked: true });
    logInput({
      kind: "task",
      itemId: `listen:${file.id}:unlock:${cur}`,
      label: t("lines.unlockLabel"),
      answer: texts[cur]!,
      ...(practice ? { where: PRACTICE_WHERE } : {}),
    });
  }, [patch, cur, file.id, texts, practice]);

  const afterPicture = () => (work.action ? setPhase("action") : setPhase("done"));
  const goNext = () => {
    stop();
    if (cur + 1 >= total) setPhase("finish");
    else enterHear(cur + 1);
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
      onRetry={() => void play(cur)}
      onBrowser={() => {
        voiceRef.current?.useBrowserVoice(true);
        void play(cur);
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

  if (phase === "intro") {
    const resume = Object.keys(progress).length > 0;
    return (
      <Dock>
        <div
          className="glass-rainbow pop text-ink mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-[2.2rem] px-7 pt-6 pb-6"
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
            <p className="text-xl leading-[2.2] font-extrabold">
              <RubyText text={file.focus} />
            </p>
          </div>
          <ol className="text-cocoa flex flex-col gap-0.5 text-lg leading-[2.1] font-bold">
            <li>
              <StepChip n={1} /> <RubyText text={t("lines.introStep1")} />
            </li>
            <li>
              <StepChip n={2} /> <RubyText text={t("lines.introStep2", { n: lines.unlockRate })} />
            </li>
            {lines.works.some((w) => w.action) && (
              <li>
                <StepChip n={3} /> <RubyText text={t("lines.introStep3")} />
              </li>
            )}
          </ol>
          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn-primary min-h-14 px-8 text-xl"
              onClick={() => enterHear(Math.min(nextLine(lines, progress), total - 1))}
              data-testid="lines-start"
            >
              ▶ <RubyText text={t(resume ? "listen.resume" : "listen.start")} />
            </button>
          </div>
        </div>
      </Dock>
    );
  }

  if (phase === "finish") {
    return (
      <Dock>
        <section
          className="glass-rainbow pop text-ink flex h-[46vh] max-h-[340px] min-h-[300px] w-full max-w-5xl flex-col gap-2 rounded-[2rem] px-5 py-3"
          data-testid="lines-finish"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Title file={file} />
            <span className="text-xl font-extrabold whitespace-nowrap text-[#157a4e]">
              <RubyText text={t("lines.finishTitle")} />
            </span>
          </div>
          <div className="cream-box grid min-h-14 flex-1 grid-cols-1 gap-x-4 gap-y-0.5 overflow-y-auto rounded-2xl px-3 py-2 text-sm font-extrabold sm:grid-cols-2">
            {texts.map((text, i) => {
              const p = progress[i];
              const pct = linePercent(states[i]!);
              return (
                <button
                  type="button"
                  key={i}
                  className="flex items-center gap-2 rounded-xl px-1 text-left hover:bg-[#f6ebd5]"
                  onClick={() => enterHear(i)}
                  data-testid={`lines-sum-${i}`}
                >
                  <span className="text-cocoa w-5 shrink-0">{i + 1}</span>
                  <span className={`w-12 shrink-0 ${pct >= 100 ? "text-[#157a4e]" : ""}`}>
                    {pct}%
                  </span>
                  <Mark v={p?.picture} />
                  {lines.works[i]?.action && <Mark v={p?.action} />}
                  <span className="text-cocoa min-w-0 flex-1 truncate leading-[2.1]">
                    <RubyText text={text} />
                  </span>
                </button>
              );
            })}
          </div>
          <GlossChips texts={texts} />
          <div className="flex items-center gap-3">
            <span className="text-cocoa text-sm font-bold">
              <RubyText text={t("lines.finishHelp")} />
            </span>
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-14 shrink-0 px-8 text-xl whitespace-nowrap"
              onClick={finish}
              data-testid="lines-finish-close"
            >
              <RubyText text={t("lines.finish")} /> ▶
            </button>
          </div>
        </section>
      </Dock>
    );
  }

  const open = canOpenPicture(percent, lines.unlockRate, Boolean(prog?.unlocked));
  const done = lineDone(lines, cur, prog);
  const aimKey: UiKey =
    lines.cupAt === undefined || practice ? "lines.aimHelpPlain" : "lines.aimHelp";
  return (
    <>
      <Dock>
        {/* せまい 画面では たてに 積む（上に 虫食いの 文、下に 打つ 所） */}
        {/* 声が 作れない ときは エラーの 箱の 分だけ 高くする（下の ボタンが 外に 出ないように） */}
        <div
          className={`flex w-full gap-3 max-md:h-auto max-md:max-h-[64dvh] max-md:flex-col-reverse max-md:justify-end max-md:overflow-y-auto ${voiceError ? "min-h-[300px]" : "h-[46vh] max-h-[340px] min-h-[300px]"}`}
        >
          <section
            className="glass-rainbow pop text-ink relative flex w-[42%] min-w-0 flex-col gap-1.5 overflow-visible rounded-[2rem] px-4 py-2.5 max-md:w-full max-md:shrink-0"
            data-testid="lines-memo"
          >
            <div className="flex items-center gap-2">
              <Title file={file} />
              {preparing && (
                <span className="text-cocoa ml-auto animate-pulse text-sm font-extrabold">
                  <RubyText text={t("listen.preparing")} />
                </span>
              )}
            </div>
            <Dots
              total={total}
              cur={cur}
              progress={progress}
              lines={lines}
              free={practice}
              onPick={(i) => enterHear(i)}
            />
            {voiceError ?? (
              // せまい 画面では、速さの 札を 次の 段に 出す（右に はみ出さない ように）
              <div className="flex items-center gap-1.5 max-sm:flex-wrap">
                <button
                  type="button"
                  className="btn btn-primary min-h-11 shrink-0 px-4 text-base whitespace-nowrap"
                  onClick={() => (playing ? stop() : void play(cur))}
                  data-testid="lines-play"
                >
                  {playing ? "■" : "▶"}{" "}
                  <RubyText text={t(playing ? "listen.stop" : "lines.play")} />
                </button>
                <div
                  className="ml-auto flex flex-col items-end gap-0.5 max-sm:ml-0 max-sm:flex-row max-sm:items-center max-sm:gap-1.5"
                  role="group"
                  aria-label={t("listen.speed")}
                >
                  <span className="text-cocoa pt-1 text-sm leading-tight font-extrabold">
                    <RubyText text={t("listen.speed")} />
                  </span>
                  <div className="flex gap-1">
                    {speeds.map((s) => (
                      <button
                        key={s.rate}
                        type="button"
                        className={`rounded-full px-3 pt-2 pb-0.5 text-sm font-extrabold whitespace-nowrap text-white max-sm:px-2 ${rate === s.rate ? "bg-[#1f7a55]" : "bg-[#8a7462]"}`}
                        aria-pressed={rate === s.rate}
                        onClick={() => setRate(s.rate)}
                      >
                        <RubyText text={t(s.key)} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {phase === "hear" ? (
              <HearBox
                key={cur}
                state={state}
                percent={percent}
                unlockRate={lines.unlockRate}
                unlocked={Boolean(prog?.unlocked)}
                minLength={file.check.minLength}
                submit={submit}
                onUnlock={unlock}
              />
            ) : (
              <p className="text-cocoa mt-1 text-base leading-[2.1] font-bold">
                <RubyText
                  text={t(
                    phase === "picture"
                      ? "lines.pictureLead"
                      : phase === "action"
                        ? "lines.actionLead"
                        : "lines.doneLead",
                  )}
                />
              </p>
            )}
          </section>
          <section
            className="glass-rainbow pop text-ink flex min-w-0 flex-1 flex-col gap-1.5 rounded-[2rem] px-4 py-2.5 max-md:min-h-[190px] max-md:flex-none"
            data-testid={`lines-stage-${phase}`}
          >
            <StageTabs phase={phase} hasAction={Boolean(work.action)} />
            {phase === "hear" && (
              <>
                <div className="cream-box flex min-h-0 flex-1 flex-col justify-center rounded-2xl px-4 py-2">
                  <p
                    className={`text-cocoa text-[1.6rem] leading-[2.1] font-extrabold [overflow-wrap:anywhere] break-keep whitespace-pre-wrap max-md:text-xl ${clozeSize(texts[cur]!)}`}
                    data-testid="lines-cloze"
                  >
                    <ClozeLine
                      text={texts[cur]!}
                      start={0}
                      revealed={state.revealed}
                      glow={new Set()}
                    />
                  </p>
                  <Challenge text={texts[cur]!} lines={lines} />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-cocoa min-w-0 flex-1 text-sm leading-[2] font-bold">
                    <RubyText
                      text={
                        done
                          ? t(aimKey)
                          : open
                            ? t("lines.openHelp")
                            : t("lines.lockedHelp", { n: lines.unlockRate })
                      }
                    />
                  </span>
                  {done ? (
                    <button
                      type="button"
                      className="btn btn-primary min-h-11 px-4 py-1"
                      onClick={goNext}
                      data-testid="lines-next-line"
                    >
                      <RubyText text={t(cur + 1 >= total ? "lines.toFinish" : "lines.nextLine")} />{" "}
                      ▶
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`btn btn-primary min-h-11 px-4 py-1 ${open ? "shine" : ""}`}
                      disabled={!open}
                      onClick={toPicture}
                      data-testid="lines-to-picture"
                    >
                      <EmojiPic ch="🖼" /> <RubyText text={t("lines.toPicture")} /> ▶
                    </button>
                  )}
                </div>
              </>
            )}
            {phase === "picture" && (
              <PictureStep
                key={cur}
                text={texts[cur]!}
                work={work}
                onAnswer={(ok, pick) => {
                  log({
                    kind: "choice",
                    itemId: `listen:${file.id}:picture:${cur}`,
                    label: t("lines.pictureLabel", { text: texts[cur]! }),
                    answer: pick.label,
                    result: ok ? "ok" : "ng",
                  });
                  if (prog?.picture === undefined) {
                    patch(cur, { picture: ok ? "ok" : "ng" });
                    if (ok) trust(`lines:${file.id}:${cur}:picture`, TRUST_GAIN.picture);
                  }
                  playSfx(ok ? "ok" : "pi");
                }}
                onNext={afterPicture}
              />
            )}
            {phase === "action" && work.action && (
              <ActionStep
                key={cur}
                action={work.action}
                onAnswer={(ok, text) => {
                  log({
                    kind: "choice",
                    itemId: `listen:${file.id}:action:${cur}`,
                    label: work.action!.question,
                    answer: text,
                    result: ok ? "ok" : "ng",
                  });
                  if (prog?.action === undefined) {
                    patch(cur, { action: ok ? "ok" : "ng" });
                    if (ok) trust(`lines:${file.id}:${cur}:action`, TRUST_GAIN.action);
                  }
                  playSfx(ok ? "ok" : "pi");
                }}
                onNext={() => setPhase("done")}
              />
            )}
            {phase === "done" && (
              <div className="flex min-h-0 flex-1 flex-col gap-2" data-testid="lines-done">
                <div className="cream-box flex flex-1 flex-col justify-center rounded-2xl px-4 py-2">
                  <p className="text-xl font-extrabold text-[#157a4e]">
                    ✓ <RubyText text={t("lines.doneTitle")} />
                  </p>
                  <p className="text-ink text-xl leading-[2.3] font-extrabold">
                    <GlossText text={texts[cur]!} />
                  </p>
                  <p className="text-cocoa text-sm leading-[2] font-bold">
                    {lineFull(state) ? (
                      <span className="font-extrabold text-[#157a4e]" data-testid="lines-full">
                        <EmojiPic ch="★" /> 100%
                      </span>
                    ) : (
                      <RubyText text={t(aimKey)} />
                    )}
                  </p>
                </div>
                <div className="flex items-center justify-end gap-2">
                  {!lineFull(state) && (
                    <button
                      type="button"
                      className="btn btn-sky min-h-11 px-4 py-1"
                      onClick={() => enterHear(cur)}
                      data-testid="lines-aim"
                    >
                      <EmojiPic ch="★" /> <RubyText text={t("lines.aim100")} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary min-h-11 px-5 py-1"
                    onClick={goNext}
                    data-testid="lines-next-line"
                  >
                    <RubyText text={t(cur + 1 >= total ? "lines.toFinish" : "lines.nextLine")} /> ▶
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </Dock>
      {settings}
    </>
  );
}

function Title({ file }: { file: ListeningFile }) {
  return (
    <div className="flex items-center gap-2">
      <span className="rounded-full bg-[#c2562a] px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold whitespace-nowrap text-white">
        <span aria-hidden>
          <EmojiPic ch="🎧" />
        </span>{" "}
        <RubyText text={t("listen.memo")} />
      </span>
      <h3 className="text-xl font-extrabold whitespace-nowrap">
        <RubyText text={file.title} />
      </h3>
    </div>
  );
}

function StepChip({ n }: { n: 1 | 2 | 3 }) {
  const color = n === 1 ? "bg-[#2d9ae8]" : n === 2 ? "bg-[#7b5bc9]" : "bg-[#1f9b6c]";
  return (
    <span
      className={`inline-grid h-7 w-7 place-items-center rounded-full text-base font-extrabold text-white ${color}`}
    >
      {n}
    </span>
  );
}

/** ①②③ の どこに いるか（いまの 段だけ 色を こく）。 */
function StageTabs({ phase, hasAction }: { phase: Phase; hasAction: boolean }) {
  const at = phase === "hear" ? 1 : phase === "picture" ? 2 : phase === "action" ? 3 : 4;
  const tabs: { n: 1 | 2 | 3; key: UiKey }[] = [
    { n: 1, key: "lines.stage1" },
    { n: 2, key: "lines.stage2" },
    ...(hasAction ? [{ n: 3 as const, key: "lines.stage3" as UiKey }] : []),
  ];
  return (
    <div className="flex items-center gap-1.5">
      {tabs.map((x, k) => (
        <span key={x.n} className="flex items-center gap-1.5">
          {k > 0 && (
            <span className="text-cocoa text-sm" aria-hidden>
              ▶
            </span>
          )}
          <span
            className={`flex items-center gap-1 rounded-full px-3 pt-2 pb-0.5 text-sm leading-snug font-extrabold ${at === x.n ? "bg-[#1f7a86] text-white" : at > x.n ? "bg-[#dff3e6] text-[#157a4e]" : "bg-[#f3e7cf] text-[#8a7462]"}`}
            data-active={at === x.n ? "true" : undefined}
          >
            {at > x.n ? "✓" : x.n} <RubyText text={t(x.key)} />
          </span>
        </span>
      ))}
    </div>
  );
}

/** 12の 文の 丸（終わった 文は 押すと もどれる）。 */
function Dots({
  total,
  cur,
  progress,
  lines,
  free,
  onPick,
}: {
  total: number;
  cur: number;
  progress: Record<number, LineProgress>;
  lines: ListeningLines;
  /** 一覧の くり返し: どの 文からでも 始められる。 */
  free: boolean;
  onPick: (i: number) => void;
}) {
  const reach = nextLine(lines, progress);
  return (
    <div className="flex flex-wrap items-center gap-1" data-testid="lines-dots">
      <span className="text-cocoa mr-1 text-sm font-extrabold">
        {t("lines.step", { n: cur + 1, total })}
      </span>
      {Array.from({ length: total }, (_, i) => {
        const done = lineDone(lines, i, progress[i]);
        const can = free || done || i <= reach;
        return (
          <button
            type="button"
            key={i}
            disabled={!can || i === cur}
            onClick={() => onPick(i)}
            className={`h-4 w-4 rounded-full border-2 ${i === cur ? "border-[#47352b] bg-[#f5bf3b]" : done ? "border-[#18825a] bg-[#1f9b6c]" : "border-[#d9c29a] bg-[#fff3dc]"}`}
            aria-label={t("lines.step", { n: i + 1, total })}
            aria-current={i === cur ? "step" : undefined}
            data-testid={`lines-dot-${i}`}
          />
        );
      })}
    </div>
  );
}

/** ① 聞いて 書く 所（入れる 所・結果・％の 棒・ヒント・先生の パスワード）。 */
function HearBox({
  state,
  percent,
  unlockRate,
  unlocked,
  minLength,
  submit,
  onUnlock,
}: {
  state: ListeningState;
  percent: number;
  unlockRate: number;
  unlocked: boolean;
  minLength: number;
  submit: (v: string) => { hit: boolean; entries: { kind: string }[] };
  onUnlock: () => void;
}) {
  const [value, setValue] = useState("");
  const [shake, setShake] = useState(0);
  const [paste, setPaste] = useState(false);
  const [hint, setHint] = useState<{ word: string; level: 1 | 2 } | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const latest = state.log[0];

  const send = () => {
    const v = value.trim();
    if (!v) return;
    const r = submit(v);
    if (!r.hit && r.entries.length) setShake((n) => n + 1);
    setValue("");
  };
  const pressHint = () => {
    const hidden = hiddenKeywords(state);
    if (hint && hint.level === 1 && hidden.includes(hint.word)) {
      setHint({ word: hint.word, level: 2 });
      return;
    }
    const word = hidden[0];
    setHint(word ? { word, level: 1 } : null);
  };
  const hintText = (() => {
    if (!hint || !hiddenKeywords(state).includes(hint.word)) return null;
    const h = keywordHint(state, hint.word, hint.level);
    return hint.level === 1
      ? t("listen.hint1", { masked: h.masked, n: h.count })
      : t("listen.hint2", { reading: h.reading });
  })();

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
          <RubyText text={t("listen.submit")} />
        </button>
      </form>
      <div
        className="min-h-[1.9rem] text-sm font-bold"
        data-testid="lines-result"
        aria-live="polite"
      >
        {paste ? (
          <p className="text-[#b03a48]">
            <RubyText text={t("listen.paste")} />
          </p>
        ) : latest ? (
          <p className="flex flex-wrap items-center gap-x-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-sm font-extrabold text-white ${BADGE_COLOR[latest.kind]}`}
              data-kind={latest.kind}
            >
              <RubyText text={t(`listen.badge.${latest.kind}` as UiKey)} />
            </span>
            <span className="text-ink">{latest.input}</span>
            {latest.kind === "tooShort" && (
              <span className="text-cocoa w-full text-sm">
                <RubyText text={t("listen.why.tooShort", { n: minLength })} />
              </span>
            )}
          </p>
        ) : (
          <p className="text-cocoa text-sm leading-[2]">
            <RubyText text={t("lines.inputHelp")} />
          </p>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm font-extrabold">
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
            <EmojiPic ch="🖼" />
          </span>
          <span className="absolute -top-3 -right-1.5 text-sm" aria-hidden>
            <EmojiPic ch="★" />
          </span>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-sub min-h-11 px-4 text-base"
          onClick={pressHint}
          data-testid="lines-hint"
        >
          <EmojiPic ch="💡" /> <RubyText text={t("listen.hint")} />
        </button>
        {hintText ? (
          <span className="text-ink min-w-0 flex-1 text-base font-extrabold">{hintText}</span>
        ) : (
          <span className="flex-1" />
        )}
        {!unlocked && (
          <button
            type="button"
            className="btn btn-ghost min-h-11 px-4 text-base"
            onClick={() => setKeyOpen((v) => !v)}
            aria-expanded={keyOpen}
            data-testid="lines-key-open"
          >
            <EmojiPic ch="🔑" /> <RubyText text={t("lines.key")} />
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

/** 虫食いの 文の 字の 大きさ（PC。短い 文は 大きく、長い 文も 箱の 中に 2行で 入る 大きさ）。 */
const clozeSize = (text: string) =>
  text.length <= 14
    ? "lg:text-[2.8rem] lg:leading-[1.9]"
    : text.length <= 17
      ? "lg:text-[2.4rem] lg:leading-[1.9]"
      : "lg:text-[2.1rem] lg:leading-[2]";

/** チャレンジの 言葉（N5 を こえる。「信頼」）。押すと 英語と コップの 絵。 */
function Challenge({ text, lines }: { text: string; lines: ListeningLines }) {
  const [openWord, setOpenWord] = useState<string | null>(null);
  const words = lines.challenge.filter((c) => text.includes(c.word));
  if (words.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      {words.map((c) => (
        <button
          type="button"
          key={c.word}
          className="flex items-center gap-1 rounded-full bg-[#ffe08a] px-4 pt-2 pb-1 text-sm leading-snug font-extrabold text-[#6a430a]"
          onClick={() => setOpenWord((w) => (w === c.word ? null : c.word))}
          data-testid="lines-challenge"
        >
          <EmojiPic ch="💡" /> <RubyText text={t("lines.challenge")} />
          {openWord === c.word && (
            <span className="flex items-center gap-1" data-testid="lines-challenge-open">
              ：<RubyText text={c.word} /> = {c.en}
              {lines.cupAt !== undefined && <TrustCup level={0} size={26} />}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** ② 絵で 意味を 選ぶ。まちがえたら「不正解」と、正しい 絵と 文を 見せる。 */
function PictureStep({
  text,
  work,
  onAnswer,
  onNext,
}: {
  text: string;
  work: ListeningLines["works"][number];
  onAnswer: (ok: boolean, pick: LinePictureOption) => void;
  onNext: () => void;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const answer = work.picture.answer;
  const ok = pick === answer;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
      <h4 className="text-lg font-extrabold">
        <RubyText text={t("lines.pictureTitle")} />
      </h4>
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-2">
        {work.picture.options.map((o) => {
          const right = o.id === answer;
          const chosen = pick === o.id;
          return (
            <button
              type="button"
              key={o.id}
              disabled={pick !== null}
              onClick={() => {
                setPick(o.id);
                onAnswer(o.id === answer, o);
              }}
              className={`pick-card relative min-h-0! items-center justify-center overflow-hidden p-1 ${pick === null ? "" : right ? "bg-[#cdeedb]!" : chosen ? "bg-[#ffdcd5]!" : "opacity-50"}`}
              aria-label={o.label}
              data-testid={`lines-picture-${o.id}`}
              data-correct={right ? "true" : undefined}
            >
              <Picture option={o} />
              {pick !== null && right && (
                <span className="absolute top-1 right-1 rounded-full bg-[#23a86b] px-2 text-sm font-extrabold text-white">
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>
      {pick !== null && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Feedback ok={ok} text={ok ? t("lines.pictureOk") : t("lines.pictureNg")} />
          </div>
          <button
            type="button"
            className="btn btn-primary min-h-11 px-4 py-1"
            onClick={onNext}
            data-testid="lines-next"
          >
            <RubyText text={t("lines.next")} /> ▶
          </button>
        </div>
      )}
      {pick !== null && !ok && (
        <p
          className="cream-box text-ink rounded-xl px-3 text-lg leading-[2.2] font-extrabold"
          data-testid="lines-answer-text"
        >
          <GlossText text={text} />
        </p>
      )}
    </div>
  );
}

/** 絵の 1まい（絵・コップ・時計・絵文字）。 */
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
  action: NonNullable<ListeningLines["works"][number]["action"]>;
  onAnswer: (ok: boolean, text: string) => void;
  onNext: () => void;
}) {
  const [pick, setPick] = useState<number | null>(null);
  const ok = pick !== null && Boolean(action.options[pick]?.correct);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
      <h4 className="text-lg leading-[2.2] font-extrabold" data-testid="lines-action-question">
        <RubyText text={action.question} />
      </h4>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-1.5">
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
              className={`pick-card px-5 pt-3 pb-1.5 text-left text-lg leading-snug font-extrabold ${pick === null ? "" : right ? "bg-[#cdeedb]!" : pick === k ? "bg-[#ffdcd5]!" : "opacity-50"}`}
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
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Feedback ok={ok} text={ok ? action.ok : action.ng} />
          </div>
          <button
            type="button"
            className="btn btn-primary min-h-11 px-4 py-1"
            onClick={onNext}
            data-testid="lines-next"
          >
            <RubyText text={t("lines.next")} /> ▶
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

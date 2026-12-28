import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import talksJson from "@content/talks.json";
import type { Talk, TalkStep } from "@/content/schema";
import { SettingsScreen } from "@/app/SettingsScreen";
import { liveAvailable, openLive, LiveError, type LiveConn, type LiveEvent } from "@/lib/ai/live";
import { useAppSettings } from "@/lib/app-settings";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { targetsDialogueAudioControl } from "@/lib/dialogue-audio";
import { useGame, useSettings } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { fillFoodCheck } from "@/lib/foods";
import { FURIGANA } from "@/lib/furigana-index";
import {
  hasSpeechTranscript,
  conflictsWithTask,
  requestsReplay,
  lacksTalkDetail,
  isTalkPattern,
  talkRetryCue,
  TALK_STUCK_AFTER,
} from "@/lib/talk-feedback";
import { looksJapanese, repeatOk, writtenGroups, writtenOk } from "@/lib/voice-check";
import { matchedReply, sesReplyCue, talkReply } from "@/lib/ses-replies";
import { setYoyakuVar } from "@/lib/yoyaku-store";
import { judgeWorkplaceReply, politePracticeModel } from "@/lib/workplace-replies";
import { pickTalk, talkQuestionPicker } from "@/lib/talk-pick";
import { followPrompt, matchFollow, rankFollows } from "@/lib/talk-deep";
import {
  firstKeiken,
  genbaLines,
  keikenTexts,
  sheetForReading,
  useSkillSheet,
} from "@/lib/skillsheet";
import { usePlay } from "@/stages/play-store";
import { SkillSheetPaper } from "@/ui/hud/SkillSheetPanel";
import { speakText } from "@/lib/speak-text";
import { RubyText } from "@/ui/RubyText";
import { TalkWrite } from "@/ui/hud/TalkWrite";
import { TalkPolitePractice } from "@/ui/hud/TalkPolitePractice";
import { SpeakButton } from "@/ui/SpeakButton";
import { EmojiPic } from "@/ui/EmojiPic";

const TALKS = (talksJson as unknown as { talks: Talk[] }).talks;
const BASE = import.meta.env.BASE_URL;

/**
 * 学生が 書いた 報告の 文（repeat の written）。合格した 3文の 報告が 無い ときは null（台本の say を 見本に する）。
 * 朝礼の 報告を 声で 言う（docs/design/09_チケットと朝礼.md §3-2）。
 */
function writtenLine(step: TalkStep | undefined): string | null {
  if (!step || step.kind !== "repeat" || !step.written) return null;
  const r = useGame.getState().wrapReports[step.written.report];
  if (!r || r.mode !== "three") return null;
  return r.text.split("\n")[step.written.line]?.trim() || null;
}

type Status = "idle" | "connecting" | "live" | "error" | "done";
/** listen: 学生の 番 / talking: マイクが 開いている / judging: 聞きとり中 / partner: 相手が 質問・しめくくりを 言っている */
type Phase = "listen" | "talking" | "judging" | "partner";
type ErrKey = "noKey" | "noMic" | "key" | "model" | "network" | "closed";

/**
 * 声で 話す 練習（第2章）。相手は Gemini Live（使う人の キー）。
 * tomy さん 2026-11-23「スペースを押す間、またはマイククリックしてもう一度クリックするまで」
 *
 * - 決まった セリフ（repeat）: 聞きとった 文字に 大事な ことばが 入っていれば 合格。入っていなければ「不正解」ではなく、
 *   何が 大事かを 1つ 伝えて もう一度（必ず守るルール1: 次に する ことを 1つ 添える）。
 * - 質問（answer）: 相手の 質問に 自分の ことばで 答える（選択式に しない。ルール3）。日本語で 答えていれば 次へ。
 *   聞き返しは 同じ 質問を もう 一度。答えの 見本は 自分で ヒントを 開いた ときなどに 出す。
 * 質問は 台本（content/talks.json）の 文を 相手に「そのまま 言って」と 頼み、画面には 台本の 文を 出す（ふりがなが 付く）。
 *
 * 声が 使えない とき（キーが 無い・マイクが 使えない・つながらない）は、同じ 会話を「書いて 答える」形で 進められる
 * （typed。選択式に しない。見かたは 声と 同じ）。同じ 所で 3回 うまく いかなかった ときは、お手本を 見せて
 * 「書いて 答える」か「つぎへ」を 出す（行き止まりを 作らない。docs/design/12_1日目の流れ.md §7-3）。
 */
export function TalkPanel({
  talkId,
  onDone,
  judge: judgeStep,
  onStep,
}: {
  talkId: string;
  onDone: () => void;
  /** 学生の 企画シートで 答えが 変わる 会話（社内コンペの 発表）の 見かた。undefined なら 台本の check で 見る。 */
  judge?: (index: number, text: string) => boolean | undefined;
  /** 今の 所が 変わった（3D の スライドを 送る）。 */
  onStep?: (index: number) => void;
}) {
  // 先輩の 質問が 毎回 変わる 会話は、開いた ときに 1つ 選ぶ（開いて いる 間は 変えない）
  const talk = useMemo(() => {
    const found = TALKS.find((x) => x.id === talkId);
    if (!found) return undefined;
    const picked = pickTalk(found, talkQuestionPicker());
    // 見本なしの 形が 別の データ（deepOf）に ある ときは、それを 使う
    const deep = picked.deep ?? TALKS.find((x) => x.deepOf === talkId && x.deep)?.deep;
    return deep ? { ...picked, deep } : picked;
  }, [talkId]);
  const [, navigate] = useLocation();
  const profile = useGame((s) => s.profile);
  const teacher = useAppSettings((s) => s.teacherName);
  // 台本の 変数（メニューで 決めた 料理の %food% など）も 使える
  const playVars = usePlay((x) => x.vars);
  const vars = { ...playVars, name: profile.name, nickname: profile.nickname, teacher };
  const varsRef = useRef(vars);
  varsRef.current = vars;

  const [status, setStatus] = useState<Status>("idle");
  const [err, setErr] = useState<ErrKey | null>(null);
  const [phase, setPhase] = useState<Phase>("listen");
  const [stepIndex, setStepIndex] = useState(0);
  useEffect(() => onStep?.(stepIndex), [stepIndex, onStep]);
  const [heard, setHeard] = useState("");
  /** 相手の ことば（新しい ものが 下。画面には 2つまで 出す）。 */
  const [partnerLines, setPartnerLines] = useState<string[]>([]);
  const [result, setResult] = useState<
    "ok" | "practice" | "retry" | "detail" | "replay" | "unclear" | "recognition" | null
  >(null);
  const [speaking, setSpeaking] = useState(false);
  const [practiceModel, setPracticeModel] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /**
   * 見本なしの 会話（上級。docs/design/09_チケットと朝礼.md §7）。学生が「見本なしで 話す」を 押した とき、
   * または 見本なしを えらんだ 人だけの 場面（deepFirst）。つながらない ときは 見本の ある 形に もどる。
   */
  const [deep, setDeep] = useState(() => Boolean(talk?.deep && talk.deepFirst));
  /** 見本なしの 何往復目か（0 = はじめの 質問）。 */
  const [deepRound, setDeepRound] = useState(0);
  /** 見本なしから 見本の ある 形に もどった（つながらなかった・切れた）。 */
  const [fellBack, setFellBack] = useState(false);
  /** 先輩が 次の 質問を 選んで 言って いる（マイクは 待つ）。 */
  const [choosingNow, setChoosingNow] = useState(false);
  /** 書いて 答える 形（声の 代わり）。 */
  const [typed, setTyped] = useState(false);
  const typedRef = useRef(false);
  const [typedText, setTypedText] = useState("");
  /** 今の 所で うまく いかなかった 回数（次の 所へ 進むと 0 に もどる）。 */
  const [fails, setFails] = useState(0);
  const [recognitionFails, setRecognitionFails] = useState(0);
  /** あと 1つだけ 足りない ときの 文（talk.cues。無ければ いつもの retry）。 */
  const [cue, setCue] = useState<string | null>(null);
  /** さいごに 合格した 答え（学生の 質問への 答え talk.replies を 選ぶ）。 */
  const passedRef = useRef("");

  const conn = useRef<LiveConn | null>(null);
  const heardRef = useRef("");
  const phaseRef = useRef<Phase>("listen");
  const stepRef = useRef(0);
  /** 相手の 返事を 字幕に 出すか（質問・しめくくりは 台本の 文を 出すので、文字起こしは 使わない）。 */
  const freeReply = useRef(false);
  /** 相手の 返事の 1つめの かけらか（新しい 行に する）。 */
  const replyFresh = useRef(true);
  const judgeTimer = useRef<number | null>(null);
  const closingRef = useRef(false);
  // しめくくりの 1文を 相手が 言って いる 間は、もう 答えない ので マイクを 押せなく する
  const [closing, setClosing] = useState(false);
  const deepRef = useRef(deep);
  deepRef.current = deep;
  const deepRoundRef = useRef(0);
  /** 見本なしで 学生が 答えた 文（先輩の 次の 質問を 選ぶ ため）。 */
  const deepAnswers = useRef<string[]>([]);
  /** 先輩が もう 聞いた 候補の 番号。 */
  const deepAsked = useRef<Set<number>>(new Set());
  /** 先輩が 今 選んで いる 候補（並べた 順）。選んで いない ときは null。 */
  const choosing = useRef<number[] | null>(null);
  /** 先輩が 選んで 言った 文字（候補と くらべる）。 */
  const choiceSaid = useRef("");
  /** 今 聞いて いる 質問の 文（聞きとれなかった ときに もう一度 言う）。 */
  const deepAsk = useRef("");
  /** 今 聞いて いる 質問の 答えの 見本（3回 うまく いかなかった ときだけ 出す）。 */
  const [deepModel, setDeepModel] = useState("");

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const close = useCallback(() => {
    conn.current?.close();
    conn.current = null;
  }, []);
  useEffect(() => close, [close]);
  // 「つぎへ」を待つ間に復唱しても、元の会話のマイクに入らないようにする。
  useEffect(() => {
    if (status === "done" && !speaking && practiceModel) close();
  }, [status, speaking, practiceModel, close]);

  /** 台本の 文を 相手に そのまま 言ってもらう（質問・しめくくり）。 */
  const partnerSays = useCallback((text: string, english: string) => {
    const line = fill(text, varsRef.current);
    // しめくくりは 台本の 次の セリフと 同じ ことが ある（同じ 文を 2回 見せない。say の skipIfSpoken）
    if (closingRef.current) usePlay.setState((s) => ({ vars: { ...s.vars, spokenClosing: line } }));
    freeReply.current = false;
    setPartnerLines((ls) => [...ls, line].slice(-2));
    // 書いて 答える 形: 相手の 声は 待たない（文は 画面に 出る。「聞く」ボタンで 聞ける）
    if (typedRef.current) {
      setPhaseBoth("listen");
      if (closingRef.current) setStatus("done");
      return;
    }
    setPhaseBoth("partner");
    conn.current?.prompt(`${english} 「${speakText(line)}」`);
  }, []);

  /** 見本なしの 会話の i 往復目へ（0 = はじめの 質問。more を こえたら しめくくり）。 */
  const goDeep = useCallback(
    (i: number) => {
      const d = talk?.deep;
      if (!d) return;
      setHint(false);
      setFails(0);
      setRecognitionFails(0);
      setHeard("");
      heardRef.current = "";
      if (i > d.more) {
        closingRef.current = true;
        setClosing(true);
        partnerSays(d.closing, "Now say exactly this sentence to the new employee, then stop:");
        return;
      }
      deepRoundRef.current = i;
      setDeepRound(i);
      if (i === 0) {
        deepAsk.current = d.open;
        setDeepModel(d.model ?? "");
        partnerSays(
          d.open,
          "Now ask the new employee exactly this, in Japanese, then stop and wait:",
        );
        return;
      }
      // 答えに 合う 順に 並べた 候補から、相手に 1つ 選んで もらう
      const order = rankFollows(d.follows, deepAnswers.current, deepAsked.current).slice(0, 3);
      const lines = order.map((n) => fill(d.follows[n]!.ask, varsRef.current));
      choosing.current = order;
      setChoosingNow(true);
      choiceSaid.current = "";
      freeReply.current = false;
      setPhaseBoth("partner");
      conn.current?.prompt(followPrompt(lines));
    },
    [talk, partnerSays],
  );

  /** 先輩が 言い おわった 質問を、候補の 文（ふりがな 付き）に して 出す。 */
  const settleChoice = useCallback(() => {
    const d = talk?.deep;
    const order = choosing.current;
    choosing.current = null;
    setChoosingNow(false);
    if (!d || !order || order.length === 0) return;
    const lines = order.map((n) => fill(d.follows[n]!.ask, varsRef.current));
    const hit = matchFollow(choiceSaid.current, lines, FURIGANA);
    // どれにも 近くない ときは、いちばん 合う 候補を 出して、もう一度 その 文を 言って もらう
    const k = hit >= 0 ? hit : 0;
    deepAsked.current.add(order[k]!);
    deepAsk.current = lines[k]!;
    setDeepModel(d.follows[order[k]!]!.model ?? "");
    setPartnerLines((ls) => [...ls, lines[k]!].slice(-2));
    if (hit < 0) {
      conn.current?.prompt(
        `Now ask the new employee exactly this, in Japanese, then stop and wait: 「${lines[k]!}」`,
      );
      return;
    }
    setPhaseBoth("listen");
  }, [talk]);

  const goStep = useCallback(
    (i: number) => {
      if (!talk) return;
      if (deepRef.current) {
        goDeep(i);
        return;
      }
      setHint(false);
      setFails(0);
      setRecognitionFails(0);
      setTypedText("");
      setHeard("");
      heardRef.current = "";
      if (i >= talk.steps.length) {
        const last = talkReply(talk, passedRef.current);
        // この 返事に なった ことを、あとの 台本の ために 覚える
        const set = matchedReply(talk, passedRef.current)?.set;
        if (set) setYoyakuVar(set);
        if (last) {
          closingRef.current = true;
          setClosing(true);
          partnerSays(last, "Now say exactly this sentence to the new employee, then stop:");
        } else {
          setStatus("done");
        }
        return;
      }
      stepRef.current = i;
      setStepIndex(i);
      const step = talk.steps[i]!;
      if (step.kind === "answer") {
        const q = step.lead ? `${step.lead} ${step.ask}` : step.ask;
        partnerSays(q, "Now ask the new employee exactly this, in Japanese, then stop and wait:");
      } else if (step.lead) {
        // 言う 前の 一言（「では、報告を どうぞ。」）。言い おわったら 学生の 番
        partnerSays(
          step.lead,
          "Now say exactly this sentence to the new employee, then stop and wait:",
        );
      } else {
        setPhaseBoth("listen");
      }
    },
    [talk, partnerSays, goDeep],
  );

  /** 1回の 発言を 見る（相手の 返事が おわった あと）。 */
  const judge = useCallback(() => {
    if (!talk || phaseRef.current !== "judging") return;
    const said = heardRef.current;
    if (!typedRef.current && !hasSpeechTranscript(said)) {
      setRecognitionFails((n) => n + 1);
      setResult("recognition");
      setPhaseBoth("listen");
      return;
    }
    setRecognitionFails(0);
    /** 先生の 画面へ: 1回 言うごとに 1行（見本・質問の 文 = label、聞きとった 文字 = answer）。 */
    const activeStep = talk.steps[stepRef.current];
    const practiceOnly = deepRef.current
      ? deepRoundRef.current > 0 || !talk.deep?.check
      : activeStep?.kind === "answer" && !activeStep.check;
    const record = (key: string, label: string, ok: boolean) => {
      const answer = {
        kind: typedRef.current ? ("write" as const) : ("speak" as const),
        itemId: `talk:${talk.id}:${key}`,
        label,
        answer: said,
      };
      // 日本語らしさだけで内容を採点しない。先生にも「判定なし」で渡す。
      if (practiceOnly) logInput(answer);
      else logAnswer({ ...answer, result: ok ? "ok" : "ng" });
    };
    /** うまく いかなかった（回数を 数える。3回で お手本と ほかの 道を 出す）。 */
    const failed = (r: "retry" | "unclear") => {
      setFails((n) => n + 1);
      setResult(r);
    };
    const question = deepRef.current
      ? deepAsk.current
      : activeStep?.kind === "answer"
        ? activeStep.ask
        : "";
    // 聞き返しは正答・誤答のどちらにも数えず、同じ質問にとどまる。
    if (question && requestsReplay(said)) {
      setResult("replay");
      if (typedRef.current) {
        setTypedText("");
        setPhaseBoth("listen");
      } else {
        partnerSays(question, "Repeat this exact question slowly, then wait:");
      }
      return;
    }
    const index = deepRef.current ? deepRoundRef.current : stepRef.current;
    const exactVerdict = deepRef.current
      ? undefined
      : (judgeStep?.(index, said) ??
        judgeWorkplaceReply(
          talk.id,
          index,
          said,
          varsRef.current.name,
          false,
          varsRef.current.nickname,
        ));
    setCue(
      deepRef.current
        ? null
        : sesReplyCue(talk, index, said, [varsRef.current.name, varsRef.current.nickname]),
    );
    if (
      lacksTalkDetail(talk.id, index, said, deepRef.current, question) ||
      (!deepRef.current && exactVerdict !== true && conflictsWithTask(talk.id, index, said))
    ) {
      record(
        deepRef.current ? `deep${index}` : String(index),
        fill(question || (activeStep?.kind === "repeat" ? activeStep.say : ""), varsRef.current),
        false,
      );
      setFails((n) => n + 1);
      setResult("detail");
      setPhaseBoth("listen");
      return;
    }
    if (deepRef.current && talk.deep) {
      const d = talk.deep;
      const round = deepRoundRef.current;
      // はじめの 答え: 大事な ことばが 入って いるか（朝礼なら「昨日」「今日」）
      if (round === 0 && d.check) {
        if (!repeatOk(said, fillFoodCheck(d.check, varsRef.current), d.need ?? d.check.length)) {
          record(`deep${round}`, deepAsk.current, false);
          failed("retry");
          setPhaseBoth("listen");
          return;
        }
      } else if (!looksJapanese(said)) {
        record(`deep${round}`, deepAsk.current, false);
        failed("unclear");
        partnerSays(
          deepAsk.current,
          "The answer was not clear. Kindly ask the same question again, slowly:",
        );
        return;
      }
      record(`deep${round}`, deepAsk.current, true);
      setResult(practiceOnly ? "practice" : "ok");
      if (!practiceOnly) playSfx("ok");
      deepAnswers.current.push(said);
      goDeep(round + 1);
      return;
    }
    const step = talk.steps[stepRef.current]!;
    const acceptWithPractice = () => {
      setPracticeModel(politePracticeModel(talk, stepRef.current, said, varsRef.current.name));
      setResult("ok");
      playSfx("ok");
      passedRef.current = said;
      goStep(stepRef.current + 1);
    };
    if (step.kind === "repeat") {
      const groups = fillFoodCheck(step.check, varsRef.current);
      const own = writtenLine(step);
      // 自分で 書いた 文が 見本の ときは、check は「必ず 入る ことば」。書いた 文の ことばは 半分で よい
      const ok =
        exactVerdict ??
        (own
          ? writtenOk(said, writtenGroups(own, FURIGANA), groups)
          : repeatOk(said, groups, Math.min(step.need, groups.length)));
      record(`${stepRef.current}`, fill(own ?? step.say, varsRef.current), Boolean(ok));
      if (ok) {
        acceptWithPractice();
      } else {
        failed("retry");
        setPhaseBoth("listen");
      }
      return;
    }
    // 言葉が 入っているかを 見る 質問（ヘンディさんの お話の あとの「大切な ことは 何でしたか」）
    if (step.check) {
      const checked =
        exactVerdict ?? repeatOk(said, fillFoodCheck(step.check, varsRef.current), step.need ?? 1);
      record(`${stepRef.current}`, fill(step.ask, varsRef.current), checked);
      if (checked) {
        acceptWithPractice();
      } else {
        failed("retry");
        setPhaseBoth("listen");
      }
      return;
    }
    // 決まった ことばは 無いが、答えに なって いるかは 場面の 見かたで 分かる 質問（給料の 使い道など）
    if (exactVerdict !== undefined) {
      record(`${stepRef.current}`, fill(step.ask, varsRef.current), exactVerdict);
      if (exactVerdict) acceptWithPractice();
      else {
        failed("retry");
        setPhaseBoth("listen");
      }
      return;
    }
    const japanese = looksJapanese(said);
    record(`${stepRef.current}`, fill(step.ask, varsRef.current), japanese);
    if (japanese) {
      // 判定しない 質問の 答えも、返事（talk.replies）を えらぶ ために 覚える
      passedRef.current = said;
      setResult("practice");
      goStep(stepRef.current + 1);
    } else if (typedRef.current) {
      failed("unclear");
      setPhaseBoth("listen");
    } else {
      failed("unclear");
      partnerSays(
        fill(step.ask, varsRef.current),
        "The answer was not clear. Kindly ask the same question again, slowly:",
      );
    }
  }, [talk, goStep, goDeep, partnerSays, judgeStep]);

  /** 見本なしの 会話が できない（つながらない・切れた）→ 今までの 見本の ある 形に もどる。 */
  const fallBack = useCallback(() => {
    conn.current?.close();
    conn.current = null;
    choosing.current = null;
    setChoosingNow(false);
    deepRef.current = false;
    setDeep(false);
    setFellBack(true);
    setErr(null);
    stepRef.current = 0;
    setStepIndex(0);
    setPartnerLines([]);
    setResult(null);
    phaseRef.current = "listen";
    setPhase("listen");
    setStatus("idle");
  }, []);

  const onEvent = useCallback(
    (e: LiveEvent) => {
      switch (e.type) {
        case "heard":
          heardRef.current += e.text;
          setHeard(heardRef.current);
          return;
        case "said":
          if (choosing.current) {
            choiceSaid.current += e.text;
            return;
          }
          if (!freeReply.current) return;
          if (replyFresh.current) {
            replyFresh.current = false;
            setPartnerLines((ls) => [...ls, e.text].slice(-2));
          } else {
            setPartnerLines((ls) => [...ls.slice(0, -1), (ls[ls.length - 1] ?? "") + e.text]);
          }
          return;
        case "speaking":
          setSpeaking(e.on);
          return;
        case "turn":
          if (phaseRef.current === "judging") {
            // 聞きとった 文字が 返事より あとに 届くことが あるので、少し 待ってから 見る
            if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
            judgeTimer.current = window.setTimeout(judge, 500);
          } else if (phaseRef.current === "partner") {
            if (choosing.current) settleChoice();
            else if (closingRef.current) setStatus("done");
            else setPhaseBoth("listen");
          }
          return;
        case "closed":
          conn.current = null;
          // 見本なしの 会話が 切れた ときは、見本の ある 形で はじめから
          if (deepRef.current) {
            fallBack();
            return;
          }
          setErr("closed");
          setStatus("error");
          return;
      }
    },
    [judge, settleChoice, fallBack],
  );

  const connect = useCallback(
    async (wantDeep: boolean = deepRef.current) => {
      if (!talk) return;
      const useDeep = wantDeep && Boolean(talk.deep);
      deepRef.current = useDeep;
      setDeep(useDeep);
      setErr(null);
      setPracticeModel(null);
      setStatus("connecting");
      try {
        conn.current = await openLive({
          apiKey: useSettings.getState().geminiKey,
          system: fill(useDeep && talk.deep ? talk.deep.persona : talk.persona, varsRef.current),
          voice: talk.voice,
          onEvent,
        });
        setStatus("live");
        closingRef.current = false;
        setClosing(false);
        if (useDeep) {
          deepAnswers.current = [];
          deepAsked.current = new Set();
          goStep(0);
        } else {
          goStep(stepRef.current);
        }
      } catch (e) {
        if (useDeep) {
          fallBack();
          return;
        }
        setErr(e instanceof LiveError ? e.reason : "network");
        setStatus("error");
      }
    },
    [talk, onEvent, goStep, fallBack],
  );

  /**
   * 書いて 答える 形に する（声の 代わり。今の 所から 続ける）。見本なしの 会話からは、見本の ある 形の はじめに もどる。
   */
  const startTyped = () => {
    if (!talk) return;
    conn.current?.close();
    conn.current = null;
    if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
    choosing.current = null;
    setChoosingNow(false);
    const fromDeep = deepRef.current;
    const keepTurn = !fromDeep && status === "live" && !closingRef.current;
    const draft = keepTurn && hasSpeechTranscript(heardRef.current) ? heardRef.current : "";
    if (fromDeep) {
      deepRef.current = false;
      setDeep(false);
      stepRef.current = 0;
    }
    typedRef.current = true;
    setTyped(true);
    setErr(null);
    setSpeaking(false);
    setRecognitionFails(0);
    setStatus("live");
    if (keepTurn) {
      setTypedText(draft);
      if (result === "recognition" || result === "unclear") setResult(null);
      setPhaseBoth("listen");
    } else {
      closingRef.current = false;
      setClosing(false);
      setResult(null);
      setPartnerLines([]);
      goStep(stepRef.current);
    }
  };

  /** 書いた 文を 見る（見かたは 声と 同じ）。 */
  const submitTyped = () => {
    if (!typedRef.current || phaseRef.current !== "listen") return;
    heardRef.current = typedText;
    setResult(null);
    phaseRef.current = "judging";
    judge();
    // 合格で 次の 所へ 進んだ ときは goStep が "listen" に もどして いる。ここでは 表示の phase を 合わせる
    setPhase(phaseRef.current);
  };

  /** 3回 うまく いかなかった ときの「つぎへ」: 今の 所を とばして 進む。 */
  const skipStep = () => {
    setResult(null);
    setPracticeModel(null);
    if (deepRef.current) goDeep(deepRoundRef.current + 1);
    else goStep(stepRef.current + 1);
  };

  // 見本なしで 話しおわったら、この あとの 見本なしの 場面（台本の ifVar "deep"）も 出す
  useEffect(() => {
    if (status === "done" && deep && !talk?.deep?.light)
      usePlay.setState((s) => ({ vars: { ...s.vars, deep: "1" } }));
  }, [status, deep, talk]);

  const talkStart = useCallback(() => {
    if (status !== "live" || !conn.current || typedRef.current) return;
    if (phaseRef.current !== "listen" && phaseRef.current !== "partner") return;
    // 先輩が 次の 質問を 選んで いる 間は 待つ（質問を 聞いてから 答える）
    if (choosing.current) return;
    // 相手が 質問を 言っている とちゅうでも、話しはじめたら 相手の 声は 止める
    heardRef.current = "";
    setHeard("");
    setResult(null);
    freeReply.current = true;
    replyFresh.current = true;
    conn.current.talkStart();
    setPhaseBoth("talking");
  }, [status]);

  const talkEnd = useCallback(() => {
    if (phaseRef.current !== "talking" || !conn.current) return;
    conn.current.talkEnd();
    setPhaseBoth("judging");
    // 返事が 来ないときも 止まらないように
    if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
    judgeTimer.current = window.setTimeout(judge, 9000);
  }, [judge]);

  // スペースを 押している 間だけ 話す。会話を終えた画面ではキーを奪わない。
  useEffect(() => {
    if (status !== "live" || typed) return;
    const down = (e: KeyboardEvent) => {
      if (e.key !== " " || settingsOpen || targetsDialogueAudioControl(e.target)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) talkStart();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== " " || settingsOpen) return;
      if (targetsDialogueAudioControl(e.target) && phaseRef.current !== "talking") return;
      e.preventDefault();
      e.stopPropagation();
      talkEnd();
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, [talkStart, talkEnd, settingsOpen, status, typed]);

  useEffect(
    () => () => {
      if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
    },
    [],
  );

  // キーが 無い ときは 出さない 会話（optional）は、すぐ 先へ 進む（書く 形だけで 進める）。
  // 「書いて 伝える」形（write）が ある 会話は、代わりに それを 出す（選択式に しない。必ず守るルール3）
  const skip = Boolean(talk?.optional) && !liveAvailable(useSettings.getState().geminiKey);
  const writeInstead = skip && Boolean(talk?.write);
  const skipped = useRef(false);
  useEffect(() => {
    if (!skip || writeInstead || skipped.current) return;
    skipped.current = true;
    // 声の 代わりに 書いて 答える 台本（panel の ifVar "nolive"。病院の 診察）が 読む 印
    usePlay.setState((s) => ({ vars: { ...s.vars, nolive: "1" } }));
    onDone();
  }, [skip, writeInstead, onDone]);

  if (talk && writeInstead) return <TalkWrite talk={talk} onDone={onDone} />;
  if (!talk || skip) return null;
  const step: TalkStep | undefined = talk.steps[stepIndex];
  const own = writtenLine(step);
  const face =
    talk.partner === "hendy" || talk.partner === "yamamoto" || talk.partner === "matsui"
      ? `${BASE}img/people/${talk.partner}.webp`
      : null;
  const errKey: UiKey | null = err ? (`talk.err.${err}` as UiKey) : null;
  const d = talk.deep;
  // 見本なしの 会話を えらべるか（キーが 無い ときは 今までの 形だけ）
  const hasLive = liveAvailable(useSettings.getState().geminiKey);
  const canDeep = Boolean(d) && hasLive;
  const retryText = deep ? (deepRound === 0 ? d?.retry : undefined) : step?.retry;
  // 見本（ヒント）: 自分の スキルシートの 経験から 作る 質問が ある（docs/design/12 §8）
  const hintText =
    step?.kind === "answer"
      ? step.hintFrom === "skillsheet-exp"
        ? (firstKeiken(useSkillSheet.getState().sheet) ?? step.hint)
        : step.hint
      : "";
  // 同じ 所で 3回 うまく いかなかった（学生の 番の ときだけ 出す）
  const stuck = status === "live" && phase === "listen" && fails >= TALK_STUCK_AFTER;
  const recordingStuck =
    status === "live" && phase === "listen" && recognitionFails >= TALK_STUCK_AFTER;
  // お手本: 言う 文（repeat）か、答え方の 見本（answer）。見本なしの 会話は、データに ある ときだけ
  const modelText = deep
    ? fill(deepModel, vars)
    : step?.kind === "repeat"
      ? (own ?? fill(step.say, vars))
      : fill(hintText, vars);
  const showPattern = Boolean(talk.asking) && isTalkPattern(modelText);
  const retryCue = talkRetryCue(fill(cue ?? retryText ?? "", vars), modelText, typed);
  // 質問する 練習（irai）は、聞き方の 型を はじめから 見せる
  const asking = Boolean(talk.asking);

  return (
    <div
      className="phone:p-2 pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center p-3 sm:p-5"
      data-cover
      data-testid="talk-panel"
    >
      {/* 面接の 練習と 面接: 会話の 横に 自分の スキルシート（docs/design/12 §6） */}
      {talk.sheet && <TalkSheet />}
      <div
        className={`glass-rainbow pop text-ink phone:px-3.5 low:gap-1.5 low:pt-3 low:pb-3 relative flex w-full max-w-4xl flex-col gap-3 rounded-[2.2rem] px-5 pt-5 pb-5 sm:px-7 ${status === "done" && practiceModel ? "pretty-scroll max-h-[var(--panel-h)] overflow-y-auto overscroll-contain [&>*]:shrink-0" : "phone:max-h-[var(--panel-h)] phone:overflow-y-auto phone:overscroll-contain phone:[&>*]:shrink-0 overflow-visible"}`}
      >
        <img
          src={`${BASE}img/ui/cloud-sakura.webp`}
          alt=""
          className="phone:hidden pointer-events-none absolute -top-7 -right-3 h-14 w-auto drop-shadow-[var(--lift-s)]"
        />
        {/* 相手 */}
        {/* 縦の スマホでは、顔と 名前の 下に、ふきだしを 全部の はばで 出す（1行に 入る 字を ふやす） */}
        <div className="tall:max-sm:grid tall:max-sm:grid-cols-[auto_1fr] tall:max-sm:items-center tall:max-sm:gap-y-1 flex items-start gap-3">
          {face ? (
            <img
              src={face}
              alt=""
              className="phone:h-16 phone:w-16 phone:rounded-[1.2rem] h-24 w-24 shrink-0 rounded-[1.8rem] border-4 border-white bg-[#fdebc4] object-cover object-top shadow-[var(--lift-s)]"
            />
          ) : null}
          <div className="tall:max-sm:contents min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
              <span className="name-tag bg-[#c65a2b] pt-3 pb-1">
                <RubyText text={t(`speaker.${talk.partner}` as UiKey)} />
              </span>
              {speaking && (
                <span className="animate-pulse text-[#157a4e]">
                  <RubyText text={t("talk.partnerSpeaking")} />
                </span>
              )}
            </p>
            <div className="tall:max-sm:col-span-2 flex items-start justify-between gap-2">
              <div
                className={`flex min-w-0 flex-1 flex-col ${partnerLines.length > 0 ? "phone:px-3.5 mt-1 rounded-[1.6rem] rounded-tl-sm bg-white px-5 pt-2 shadow-[var(--lift-s)]" : "min-h-2"}`}
                data-testid="talk-partner"
              >
                {partnerLines.map((line, i) => (
                  <p
                    key={`${partnerLines.length}-${i}`}
                    className={
                      i === partnerLines.length - 1
                        ? "text-ink text-xl leading-[2.1] font-extrabold max-[374px]:text-lg max-[374px]:leading-[1.95] sm:text-2xl"
                        : "text-cocoa text-base leading-[2.1] font-bold"
                    }
                  >
                    <RubyText text={line} />
                  </p>
                ))}
              </div>
              {partnerLines.length > 0 && !speaking && (
                <SpeakButton
                  text={partnerLines[partnerLines.length - 1] ?? ""}
                  who={talk.partner}
                  variant="icon"
                  testid="talk-partner-speak"
                />
              )}
            </div>
          </div>
        </div>

        {/* すること（見本なし） */}
        {status === "live" && deep && d && (
          <div
            className="cream-box phone:px-3 phone:pt-3 phone:pb-3 rounded-[1.6rem] px-5 pt-4 pb-4"
            data-testid="talk-deep"
          >
            <div className="flex flex-wrap items-center gap-2">
              <p className="inline-flex items-center gap-2 rounded-full bg-[#b8452c] px-3.5 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
                <span aria-hidden>
                  <EmojiPic ch="🔥" />
                </span>
                <RubyText text={t("talk.deepBadge")} />
                <span data-testid="talk-deep-round">
                  {Math.min(deepRound + 1, d.more + 1)}/{d.more + 1}
                </span>
              </p>
              <p className="text-cocoa text-base font-bold">
                <RubyText text={deepRound === 0 ? t("talk.deepOpen") : t("talk.deepFollow")} />
              </p>
            </div>
            {deepRound === 0 && d.points && (
              <div
                className="mt-2 flex flex-wrap items-center gap-2"
                data-testid="talk-deep-points"
              >
                <span className="text-cocoa text-sm font-extrabold">
                  <RubyText text={t("talk.deepPoints")} />
                </span>
                {d.points.map((pt) => (
                  <span
                    key={pt}
                    className="paper-card rounded-full px-3 py-0.5 text-base font-bold"
                  >
                    <RubyText text={pt} />
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* すること */}
        {status === "live" && !deep && step && (
          <div className="cream-box phone:px-3 phone:pt-3 phone:pb-3 rounded-[1.6rem] px-5 pt-4 pb-4">
            {step.kind === "repeat" ? (
              <>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="inline-flex rounded-full bg-[#a8620c] px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
                    <RubyText text={typed ? t("talk.typed.say") : t("talk.say")} />
                  </p>
                  <SpeakButton
                    text={own ?? fill(step.say, vars)}
                    who="me"
                    variant="icon"
                    testid="talk-model-speak"
                  />
                </div>
                <p
                  className="text-ink text-2xl leading-[2.1] font-black"
                  data-testid="talk-line"
                  data-own={own ? "true" : "false"}
                >
                  <RubyText text={own ?? fill(step.say, vars)} />
                </p>
                {own && (
                  <p className="text-cocoa text-sm font-bold" data-testid="talk-own">
                    <RubyText text={t("talk.ownLine")} />
                  </p>
                )}
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <p className="inline-flex items-center gap-2 rounded-full bg-[#a8620c] px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white max-[374px]:px-3 max-[374px]:text-sm">
                  <RubyText
                    text={
                      typed
                        ? t(asking ? "talk.write.askBadge" : "talk.typed.start")
                        : t(asking ? "talk.ask" : "talk.answer")
                    }
                  />
                  <span>
                    {talk.steps.slice(0, stepIndex + 1).filter((s) => s.kind === "answer").length}/
                    {talk.steps.filter((s) => s.kind === "answer").length}
                  </span>
                </p>
                {showPattern ? (
                  <p className="text-ink text-lg font-bold" data-testid="talk-pattern">
                    <RubyText text={`${t("talk.pattern")} ${fill(hintText, vars)}`} />
                  </p>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost min-h-11 px-4 text-base max-[374px]:px-3 max-[374px]:text-sm"
                    onClick={() => setHint((h) => !h)}
                    data-testid="talk-hint"
                    aria-expanded={hint}
                  >
                    <RubyText text={t("talk.hint")} />
                  </button>
                )}
                {hint && !showPattern && (
                  <p className="text-ink w-full text-lg font-bold">
                    <RubyText text={`${t("talk.hintLead")} ${fill(hintText, vars)}`} />
                  </p>
                )}
                {hint &&
                  step.moreHints?.map((h) => (
                    <p key={h} className="text-ink w-full text-lg font-bold">
                      <RubyText text={fill(h, vars)} />
                    </p>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* 聞きとった ことば・見かた */}
        {status === "live" && (heard || result) && (
          <div className="flex flex-col gap-1" data-testid="talk-heard">
            {heard && !typed && (
              <p className="text-ink text-lg font-bold">
                <span className="mr-2 inline-flex rounded-full bg-[#6e5648] px-3.5 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
                  <RubyText text={t("talk.heard")} />
                </span>
                <RubyText text={heard} />
              </p>
            )}
            {result === "practice" && phase !== "judging" && (
              <p className="text-cocoa text-sm font-bold" data-testid="talk-practice">
                <RubyText text={t("talk.feedback.practice")} />
              </p>
            )}
            {result === "ok" && phase !== "judging" && (
              <p className="say-ok text-lg" data-testid="talk-ok">
                <RubyText text={t("talk.ok")} />
              </p>
            )}
            {(result === "replay" || result === "detail") && (
              <p
                id="talk-feedback"
                role="status"
                className="rounded-2xl bg-[#ffeeb8] px-4 pt-3 pb-1.5 text-lg leading-snug font-extrabold text-[#7a3f10]"
                data-testid={result === "replay" ? "talk-replay" : "talk-retry"}
              >
                <RubyText
                  text={
                    result === "replay"
                      ? t("talk.feedback.repeat")
                      : talk.id === "hendy" && stepIndex === 1
                        ? t("talk.feedback.nickname")
                        : retryCue || t("talk.feedback.detail")
                  }
                />
              </p>
            )}
            {result === "retry" && (
              <p
                id="talk-feedback"
                role="status"
                className="rounded-2xl bg-[#ffeeb8] px-4 pt-3 pb-1.5 text-lg leading-snug font-extrabold text-[#7a3f10]"
                data-testid="talk-retry"
              >
                <RubyText
                  text={
                    retryCue || t(typed ? "talk.feedback.reviseText" : "talk.feedback.reviseVoice")
                  }
                />
              </p>
            )}
            {result === "recognition" && (
              <div className="flex flex-wrap items-center gap-2">
                <p
                  role="status"
                  className="rounded-2xl bg-[#ffeeb8] px-4 pt-3 pb-1.5 text-lg leading-snug font-extrabold text-[#7a3f10]"
                  data-testid="talk-recognition"
                >
                  <RubyText text={t("talk.feedback.recognition")} />
                </p>
                {!recordingStuck && !stuck && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={startTyped}
                    data-testid="talk-recognition-write"
                  >
                    <PenIcon /> <RubyText text={t("talk.typed.start")} />
                  </button>
                )}
              </div>
            )}
            {result === "unclear" && (
              <p
                id="talk-feedback"
                role="status"
                className="rounded-2xl bg-[#ffeeb8] px-4 pt-3 pb-1.5 text-lg leading-snug font-extrabold text-[#7a3f10]"
                data-testid="talk-retry"
              >
                <RubyText text={typed ? t("talk.typed.unclear") : t("talk.unclear")} />
              </p>
            )}
          </div>
        )}

        {/* 3回 うまく いかなかった: 結果を はっきり 書き、お手本と 次に する こと（書く）を 出す。行き止まりに しない */}
        {(stuck || recordingStuck) && (
          <div
            className="cream-box flex flex-col gap-2 rounded-[1.6rem] px-5 pt-4 pb-4"
            data-testid="talk-stuck"
          >
            <p className="rounded-2xl bg-[#ffeeb8] px-4 pt-3 pb-1.5 text-lg leading-snug font-extrabold text-[#7a3f10]">
              <RubyText
                text={
                  recordingStuck && !stuck
                    ? t("talk.feedback.recognitionStuck")
                    : t(typed ? "talk.stuck.typed" : "talk.stuck.voice")
                }
              />
            </p>
            {stuck && modelText && (
              <p className="text-ink text-lg font-bold" data-testid="talk-stuck-model">
                <RubyText text={`${t("talk.stuck.model")} ${modelText}`} />
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {!typed && (
                <button
                  type="button"
                  className="btn btn-primary min-h-14 px-7 text-xl"
                  onClick={startTyped}
                  data-testid="talk-stuck-write"
                >
                  <PenIcon /> <RubyText text={t("talk.typed.start")} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                onClick={skipStep}
                data-testid="talk-stuck-skip"
              >
                <RubyText text={t("talk.stuck.skip")} /> ▶
              </button>
            </div>
          </div>
        )}

        {/* ボタン */}
        <div className="flex flex-wrap items-center gap-3">
          {status === "idle" && (
            <>
              {fellBack && (
                <p
                  className="w-full text-base font-extrabold text-[#b45a0c]"
                  data-testid="talk-fallback"
                >
                  <RubyText text={t("talk.deepFallback")} />
                </p>
              )}
              {/* キーが 無い ときは、書いて 答える 道を 先に 出す（声は 設定で キーを 入れてから） */}
              {hasLive && talk.either && (
                <button
                  type="button"
                  className="btn btn-primary min-h-14 px-7 text-xl"
                  onClick={() => void connect(false)}
                  data-testid="talk-start"
                >
                  <MicIcon /> <RubyText text={t("talk.start")} />
                </button>
              )}
              {(!hasLive || talk.either) && (
                <button
                  type="button"
                  className="btn btn-primary min-h-14 px-7 text-xl"
                  onClick={startTyped}
                  data-testid="talk-typed-start"
                >
                  <PenIcon /> <RubyText text={t("talk.typed.start")} />
                </button>
              )}
              {!(hasLive && talk.either) && (
                <button
                  type="button"
                  className={hasLive ? "btn btn-primary" : "btn btn-ghost"}
                  onClick={() => void connect(deep && canDeep)}
                  data-testid="talk-start"
                >
                  <MicIcon />{" "}
                  <RubyText text={deep && canDeep ? t("talk.deepStart") : t("talk.start")} />
                </button>
              )}
              {/* 見本なしで 話す（上級。自分で えらぶ。えらばなければ 今までと 同じ） */}
              {canDeep && !deep && !fellBack && (
                <button
                  type="button"
                  className="btn btn-coral min-h-14 px-6 text-lg"
                  onClick={() => void connect(true)}
                  data-testid="talk-deep-start"
                >
                  <span aria-hidden>
                    <EmojiPic ch="🔥" />
                  </span>{" "}
                  <RubyText text={t("talk.deepStart")} />
                </button>
              )}
              <span className="text-cocoa text-sm font-bold">
                <RubyText
                  text={
                    !hasLive
                      ? t("talk.typed.noKey")
                      : talk.either
                        ? t("talk.typed.either")
                        : canDeep && !fellBack
                          ? t("talk.deepHelp")
                          : t("talk.startHelp")
                  }
                />
              </span>
            </>
          )}
          {status === "connecting" && (
            <p className="text-cocoa animate-pulse font-extrabold">
              <RubyText text={t("talk.connecting")} />
            </p>
          )}
          {status === "live" && typed && (
            <div className="flex w-full flex-col gap-2" data-testid="talk-typed">
              <span className="text-cocoa text-sm font-bold">
                <RubyText
                  text={
                    step?.kind === "repeat"
                      ? t("talk.typed.sayHelp")
                      : t(asking ? "talk.feedback.writeQuestion" : "talk.typed.answerHelp")
                  }
                />
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  lang="ja"
                  value={typedText}
                  onChange={(e) => setTypedText(e.target.value)}
                  aria-describedby={
                    result === "retry" ||
                    result === "unclear" ||
                    result === "replay" ||
                    result === "detail"
                      ? "talk-feedback"
                      : undefined
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing && typedText.trim())
                      submitTyped();
                  }}
                  className="input min-h-14 min-w-0 flex-1 basis-full text-xl sm:basis-0"
                  data-testid="talk-typed-input"
                  aria-label={t(asking ? "talk.write.askBadge" : "talk.typed.start")}
                />
                <button
                  type="button"
                  className="btn btn-primary min-h-14 px-7 text-xl"
                  disabled={!typedText.trim()}
                  onClick={submitTyped}
                  data-testid="talk-typed-check"
                >
                  <RubyText text={t(asking ? "talk.feedback.sendQuestion" : "talk.typed.check")} />
                </button>
              </div>
            </div>
          )}
          {status === "live" && !typed && (
            <>
              <button
                type="button"
                className={`flex min-h-18 min-w-56 cursor-pointer items-center justify-center gap-3 rounded-full px-8 text-2xl font-black text-white transition-transform hover:scale-[1.03] ${
                  phase === "talking"
                    ? "animate-pulse bg-[#c9405a] shadow-[0_5px_0_#8f2838]"
                    : phase === "judging"
                      ? "bg-[#6e5648]"
                      : "bg-[#1f7a55] shadow-[0_5px_0_#13523a]"
                }`}
                disabled={phase === "judging" || choosingNow || closing}
                onClick={() => (phase === "talking" ? talkEnd() : talkStart())}
                data-testid="talk-mic"
              >
                <MicIcon />
                <RubyText
                  text={
                    phase === "talking"
                      ? t("talk.talking")
                      : phase === "judging"
                        ? t("talk.judging")
                        : t("talk.mic")
                  }
                />
              </button>
              <span className="text-cocoa max-w-md text-sm font-bold">
                <RubyText text={t("talk.micHelp")} />
              </span>
            </>
          )}
          {status === "error" && errKey && (
            <div className="flex w-full flex-col gap-2" data-testid="talk-error">
              <p className="say-ng text-lg">
                <RubyText text={t(errKey)} />
              </p>
              <div className="flex flex-wrap gap-2">
                {/* 声が 使えない ときも 止まらない: 同じ 会話を 書いて 答える */}
                <button
                  type="button"
                  className="btn btn-primary min-h-14 px-7 text-xl"
                  onClick={startTyped}
                  data-testid="talk-error-write"
                >
                  <PenIcon /> <RubyText text={t("talk.typed.start")} />
                </button>
                {(err === "noKey" || err === "key") && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setSettingsOpen(true)}
                  >
                    <RubyText text={t("talk.openSettings")} />
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void connect()}
                  data-testid="talk-reconnect"
                >
                  <RubyText text={t("talk.retry")} />
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => navigate("/stages")}>
                  <RubyText text={t("talk.leave")} />
                </button>
              </div>
            </div>
          )}
          {status === "done" && (
            <>
              <p className="say-ok text-lg" data-testid="talk-done" role="status">
                <RubyText text={t(practiceModel ? "talk.write.ok" : "talk.done")} />
                {result === "practice" && <RubyText text={t("talk.feedback.practice")} />}
              </p>
              <button
                type="button"
                className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
                // 相手が まだ 話している 間は 待つ（とちゅうで 声を 切らない）
                disabled={speaking}
                onClick={() => {
                  close();
                  onDone();
                }}
                data-testid="talk-next"
              >
                <RubyText text={t("talk.next")} /> ▶
              </button>
              {practiceModel && !speaking && !deep && <TalkPolitePractice model={practiceModel} />}
            </>
          )}
        </div>
      </div>
      {settingsOpen && (
        <div className="fixed inset-0 z-40">
          <SettingsScreen
            onClose={() => {
              setSettingsOpen(false);
              void connect();
            }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * 会話の 横に 出す 自分の スキルシート（小さい 紙。書いて いない ときは 仮の 中身）。
 * 1280×720 で 全部が 入る 大きさ（小さい 字・せまい すき間）。それでも 入らない ときは、枠の 中で スクロールし、枠は 画面の 中に 収める。
 */
function TalkSheet() {
  const saved = useSkillSheet((s) => s.sheet);
  const nickname = useGame((s) => s.profile.nickname);
  const sheet = sheetForReading(saved);
  return (
    <div
      className="pretty-scroll low:max-h-[var(--panel-h)] mr-3 hidden max-h-[calc(100dvh-2.5rem)] w-80 shrink-0 self-end overflow-y-auto rounded-[18px] md:block"
      data-testid="talk-sheet"
    >
      <SkillSheetPaper
        sheet={sheet}
        owner={t("sheet.mineOwner", { name: nickname || t("talk.you") })}
        face
        compact
        keikenLines={keikenTexts(sheet)}
        genba={genbaLines(sheet)}
      />
    </div>
  );
}

function PenIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M4 20l1-4L16 5l3 3L8 19l-4 1z" strokeLinejoin="round" />
      <path d="M14 7l3 3" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
    </svg>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { SettingsScreen } from "@/app/SettingsScreen";
import { openLive, LiveError, type LiveConn, type LiveEvent } from "@/lib/ai/live";
import { logAnswer } from "@/lib/answers";
import type { AnswerResult } from "@/lib/answers-rules";
import { playSfx } from "@/lib/audio";
import { targetsDialogueAudioControl } from "@/lib/dialogue-audio";
import {
  advCard,
  advFeedback,
  advReplyText,
  applyAdvTurn,
  applyTurn,
  askedCount,
  cardById,
  currentMember,
  deepNote,
  feedbackText,
  halfCards,
  initMeeting,
  judgeAdv,
  judgeAimai,
  judgeQuestion,
  judgeReply,
  meetingContent,
  memoText,
  minutesLeft,
  missedCards,
  replyLines,
  replyText,
  slotsLeft,
  stars,
  useMeetingNotes,
  type Judgement,
  type MeetingFile,
  type TeamMeetingState,
  type TurnResult,
} from "@/lib/meeting";
import { speakJa, stopSpeak } from "@/lib/speak";
import { useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { hasSpeechTranscript, requestsReplay } from "@/lib/talk-feedback";
import { createTeamSync } from "@/lib/team/sync";
import { ensureTeam, teamKey } from "@/lib/team/store";
import { useYoukenMemo } from "@/lib/youken";
import { usePlay } from "@/stages/play-store";
import { useBoard } from "@/stages/stage2/board-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

const BASE = import.meta.env.BASE_URL;

/**
 * 質問の 時間（ステージ2。docs/design/03_ステージ2.md §4）。中身は content/meetings/<mode>.json。
 * コツ → 「これは いい 聞き方ですか」など 5問（読む 確認なので えらぶ 形）→ 質問（自分の 声・書く 代わり。えらぶ 形に しない。ルール3）→ 結果。
 *
 * - お客さまの 声は Gemini Live（使う人の キー。声は content の client.voice）。事実は persona に ある。
 * - 見かたは 端末の 中で 決める（src/lib/meeting。AI には 決めさせない）。会話に 出す お客さまの 文は content の 文（ふりがなが 付く）。
 * - 3D は ホワイトボードと 山本社長が 上に 見える 向き（台本の focus: board）。この 画面は 下に カードを 2つ 出す。
 * - チームの 状態は 1回ごとに 端末へ、おわりに DB へ（src/lib/team/sync.ts）。
 *
 * 上級（content の adv が ある とき。03_ステージ2.md §9）:
 * - 文の 型・お手本・「ヒント」を 出さない。カードは 1回目の 答え → 同じ 人が 深掘り → 開く（src/lib/meeting/adv.ts）。
 * - 山本社長の 答えは 端末が 決めた 文が 正。Gemini Live の 山本社長は 学生の 声には「はい。」だけ 返し、
 *   答えは「この 文を そのまま 言って」と たのんで 同じ 声（Kore）で 読む（AI に 答えを 作らせない）。
 *
 * 答えの 記録（logAnswer。docs/design/05_先生の画面.md §7）: コツの 読む 確認・質問・深掘りを 1回に 1回 送る。
 */

type Phase = "tips" | "quiz" | "rounds" | "result";
type Status = "idle" | "connecting" | "live" | "error";
type Mic = "listen" | "talking" | "judging" | "partner";
type ErrKey = "noKey" | "noMic" | "key" | "model" | "network" | "closed";

interface LogLine {
  who: "client" | "member" | "note";
  name?: string;
  /** 答えた 人（となりの 人が 答えた 時。無ければ お客さまの 担当）。 */
  by?: string;
  text: string;
  result?: TurnResult;
  /** ひとことの 絵（無ければ result の 絵）。 */
  icon?: string;
}

/** 上級の 半分の カードの 印（🌫️ あいまい → 確かめる ／ 💬 理由を 聞く）。 */
const HALF_ICON = { confirm: "🌫️", reason: "💬" } as const;

const RESULT_ICON: Record<TurnResult, string> = {
  new: "✨",
  bonus: "⭐",
  known: "🗒️",
  unclear: "✏️",
  offTopic: "🧭",
  undecided: "⏳",
};
const RESULT_COLOR: Record<TurnResult, string> = {
  new: "text-[#157a4e]",
  bonus: "text-[#a8620c]",
  known: "text-[#6e5648]",
  unclear: "text-[#b45a0c]",
  offTopic: "text-[#b45a0c]",
  undecided: "text-[#4d5fa8]",
};

/** お客さまの 名前（content の client.id。山本社長・森本さん など）。 */
const speakerName = (id: string) => t(`speaker.${id}` as UiKey);
const clientName = (m: MeetingFile) => speakerName(m.client.id);

/** 質問の 答えの 記録の 判定（新しい・ボーナス・相談中 → ok ／ あと ひとこと → part ／ もう 聞いた・関係ない → ng）。 */
function questionResult(r: TurnResult): AnswerResult {
  if (r === "new" || r === "bonus" || r === "undecided") return "ok";
  if (r === "unclear") return "part";
  return "ng";
}

export function MeetingPanel({ meetingId, onDone }: { meetingId: string; onDone: () => void }) {
  const m = useMemo(() => meetingContent(meetingId), [meetingId]);
  if (!m) return null;
  return <Meeting m={m} onDone={onDone} />;
}

function Meeting({ m, onDone }: { m: MeetingFile; onDone: () => void }) {
  const [, navigate] = useLocation();
  const team = useMemo(() => ensureTeam(), []);
  const members = useMemo(() => team.map((x) => ({ id: x.id, name: x.name })), [team]);
  const stageId = usePlay((s) => s.stageId) || "stage3";
  const key = `${teamKey(stageId, team)}:${m.id}`;
  const sync = useMemo(() => createTeamSync<TeamMeetingState>(stageId, team), [stageId, team]);

  const [phase, setPhase] = useState<Phase>("tips");
  const [state, setState] = useState<TeamMeetingState>(() => initMeeting(m.id, members));
  const stateRef = useRef(state);
  stateRef.current = state;
  const [log, setLog] = useState<LogLine[]>([]);

  // 前の つづき（同じ チームで おわって いない ミーティング）が あれば、質問から 始める
  useEffect(() => {
    let alive = true;
    void sync.load(key).then((saved) => {
      if (!alive || !saved || saved.done || saved.meetingId !== m.id || saved.log.length === 0)
        return;
      setState(saved);
      setLog(rebuildLog(m, saved));
      setPhase("rounds");
    });
    return () => {
      alive = false;
    };
  }, [sync, key, m]);

  // ホワイトボード（3D）に 開いた カードと えらべるかを 伝える
  useEffect(() => {
    useBoard.setState({
      opened: Object.keys(state.opened),
      half: state.half ?? [],
      meetingId: m.id,
    });
  }, [state.opened, state.half, m.id]);
  const following = Boolean(state.follow);
  useEffect(() => {
    const live = phase === "rounds" && !state.done;
    useBoard.setState({
      // 上級で 深掘りを 待って いる 間は、ほかの カードを 選ばない（同じ 人が 続けて 言う）
      pickable: live && !following,
      turnId: live ? (state.members[state.turn % state.members.length]?.id ?? null) : null,
    });
  }, [phase, state.done, state.turn, state.members, following]);
  // 上級の 議事録の 横に 出す メモ（開いた カード・半分の カード・相談中の こと）
  useEffect(() => {
    if (!m.adv) return;
    useMeetingNotes.setState({
      meetingId: m.id,
      opened: Object.keys(state.opened),
      half: state.half ?? [],
      undecided: state.undecided,
    });
  }, [m, state.opened, state.half, state.undecided]);
  useEffect(
    () => () => useBoard.setState({ pickable: false, selected: null, talking: null, turnId: null }),
    [],
  );

  const finish = () => {
    const memo = memoText(stateRef.current, m);
    // 先輩が 聞いて くれた 分も、議事録の 横の メモに 出す
    if (m.helper)
      useMeetingNotes.setState({
        meetingId: m.id,
        opened: [
          ...new Set([...Object.keys(stateRef.current.opened), ...m.cards.map((c) => c.id)]),
        ],
        half: [],
        undecided: stateRef.current.undecided,
      });
    usePlay.setState((s) => ({ vars: { ...s.vars, heard: memo || t("meet.memoNone") } }));
    sync.save(key, stateRef.current, true);
    onDone();
  };

  return (
    <>
      {phase === "tips" && (
        <Tips m={m} onNext={() => setPhase(m.lesson.examples.length > 0 ? "quiz" : "rounds")} />
      )}
      {phase === "quiz" && <Quiz m={m} onNext={() => setPhase("rounds")} />}
      {phase === "rounds" && (
        <Rounds
          m={m}
          state={state}
          log={log}
          onTurn={(next, lines) => {
            setState(next);
            setLog((l) => [...l, ...lines]);
            sync.save(key, next, next.done);
          }}
          onOpening={(line) => setLog((l) => (l.length === 0 ? [line] : l))}
          onResult={() => setPhase("result")}
          onLeave={() => navigate("/stages")}
        />
      )}
      {phase === "result" && (
        <Result
          m={m}
          state={state}
          onAgain={() => {
            const fresh = initMeeting(m.id, members);
            setState(fresh);
            setLog([]);
            sync.save(key, fresh, false);
            setPhase("rounds");
          }}
          onNext={finish}
        />
      )}
    </>
  );
}

/** 保存から 会話の 記録を 作りなおす（つづきから 始めた とき）。 */
function rebuildLog(m: MeetingFile, s: TeamMeetingState): LogLine[] {
  const name = (id: string) => s.members.find((x) => x.id === id)?.name ?? "";
  const out: LogLine[] = [{ who: "client", text: m.opening }];
  for (const l of s.log) {
    out.push({ who: "member", name: name(l.by), text: l.q });
    const said = replyLines(m, l, l.q, l.a);
    for (const x of said.lines) out.push({ who: "client", ...x });
    if (m.adv) {
      const j: Judgement = {
        result: l.result,
        cardId: l.cardId,
        deep: Boolean(l.deep),
        step: l.adv,
      };
      for (const text of advFeedback(m, j))
        out.push({ who: "note", text, result: noteResult(j), icon: noteIcon(m, j) });
    } else {
      const j: Judgement = {
        result: l.result,
        cardId: l.cardId,
        deep: false,
        ...(l.aimai ? { aimai: true } : {}),
      };
      out.push({
        who: "note",
        text: l.aimai ? feedbackText(m, j) : m.feedback[l.result],
        result: noteResult(j),
        icon: noteIcon(m, j),
      });
      if (said.praise) out.push({ who: "note", text: said.praise, result: "new" });
    }
  }
  return out;
}

/** 上級の 1回目の 答えの あとの ひとことの 絵（半分の 印）。 */
function noteIcon(m: MeetingFile, j: Judgement): string | undefined {
  if (j.aimai) return HALF_ICON.confirm;
  const kind = advCard(m, j.cardId)?.kind;
  return j.step === "first" && kind ? HALF_ICON[kind] : undefined;
}

/** 会話の ひとことの 色と 絵（上級の 1回目の 答えは「⏳ 相談中」と 同じ 青、深掘りが 外れたら「✏️」）。 */
function noteResult(j: Judgement): TurnResult {
  if (j.step === "first" || j.aimai) return "undecided";
  if (j.step === "followMiss" || j.step === "handoff") return "unclear";
  return j.result === "pending" ? "unclear" : j.result;
}

// ── コツ ─────────────────────────────────────────────

function Dock({ children, testId }: { children: React.ReactNode; testId: string }) {
  return (
    <div
      className="pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center p-3 sm:p-4"
      data-testid={testId}
    >
      {children}
    </div>
  );
}

function Tips({ m, onNext }: { m: MeetingFile; onNext: () => void }) {
  return (
    <Dock testId="meeting-tips">
      <div className="glass-rainbow pop text-ink flex w-full max-w-5xl flex-col gap-3 rounded-[2.2rem] px-5 pt-5 pb-5 sm:px-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#a8620c] px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
            <RubyText text={m.lesson.title} />
          </span>
          <p className="text-lg leading-[2.1] font-extrabold">
            <RubyText text={m.lesson.lead} />
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {m.lesson.tips.map((tip) => (
            <div
              key={tip.id}
              className="cream-box flex items-start gap-3 rounded-[1.6rem] px-5 pt-4 pb-3"
            >
              <span className="text-4xl leading-none">
                <EmojiText text={tip.icon} />
              </span>
              <div>
                <p className="text-lg font-extrabold">
                  <RubyText text={tip.title} />
                </p>
                <p className="text-cocoa text-base leading-[2] font-bold">
                  <RubyText text={tip.text} />
                </p>
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary self-end text-xl"
          onClick={onNext}
          data-testid="meeting-lesson-go"
        >
          <BtnIcon name="play" />
          <RubyText
            text={
              m.adv
                ? t("meet.advLessonGo")
                : t("meet.lessonGo", { toi: m.lesson.prompt.replace(/。$/, "") })
            }
          />
        </button>
      </div>
    </Dock>
  );
}

function Quiz({ m, onNext }: { m: MeetingFile; onNext: () => void }) {
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const ex = m.lesson.examples[i]!;
  const tip = m.lesson.tips.find((x) => x.id === ex.tip);
  const last = i === m.lesson.examples.length - 1;
  const ok = answer !== null && answer === ex.good;
  // 上級の 例は 新人の 返事（山本社長の 文の あと）。ボタンも「いい 返事」に する
  const goodKey: UiKey = m.adv ? "meet.advGood" : "meet.good";
  const badKey: UiKey = m.adv ? "meet.advBad" : "meet.bad";
  const pick = (good: boolean) => {
    setAnswer(good);
    playSfx(good === ex.good ? "ok" : "card");
    logAnswer({
      kind: "choice",
      itemId: `meeting:${m.id}:lesson:${ex.id}`,
      label: ex.text,
      answer: t(good ? goodKey : badKey),
      result: good === ex.good ? "ok" : "ng",
    });
  };
  return (
    <Dock testId="meeting-quiz">
      <div className="glass-rainbow pop text-ink flex w-full max-w-4xl flex-col gap-3 rounded-[2.2rem] px-5 pt-5 pb-5 sm:px-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#a8620c] px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
            <RubyText text={m.lesson.prompt} />
          </span>
          <span className="text-cocoa text-sm font-extrabold">
            {t("meet.quizCount", { n: i + 1, total: m.lesson.examples.length })}
          </span>
        </div>
        {ex.before && (
          <div className="flex items-center gap-3 px-1" data-testid="meeting-quiz-before">
            <span className="shrink-0 rounded-full bg-[#2f6b4f] px-3.5 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
              <RubyText text={clientName(m)} />
            </span>
            <p className="text-xl leading-[2.2] font-bold">
              <RubyText text={`「${ex.before}」`} />
            </p>
          </div>
        )}
        <div className="cream-box flex items-center gap-3 rounded-2xl p-3">
          <span
            className={`shrink-0 rounded-full px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white ${ex.who === "hendy" ? "bg-[#c2562a]" : "bg-[#6e5648]"}`}
          >
            <RubyText text={t(`speaker.${ex.who}` as UiKey)} />
          </span>
          <p className="text-2xl leading-[2.2] font-extrabold" data-testid="meeting-quiz-text">
            <RubyText text={`「${ex.text}」`} />
          </p>
        </div>
        {answer === null ? (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-primary min-h-14 px-6 text-xl"
              onClick={() => pick(true)}
              data-testid="meeting-quiz-good"
            >
              <RubyText text={t(goodKey)} />
            </button>
            <button
              type="button"
              className="btn btn-sub min-h-14 px-6 text-xl"
              onClick={() => pick(false)}
              data-testid="meeting-quiz-bad"
            >
              <RubyText text={t(badKey)} />
            </button>
          </div>
        ) : (
          <div
            className="flex flex-wrap items-center gap-3"
            data-testid="meeting-quiz-verdict"
            data-ok={ok}
          >
            <span
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-2xl font-black text-white ${ok ? "bg-[#1f8a5c]" : "bg-[#c9405a]"}`}
            >
              {ok ? "○" : "×"}
            </span>
            <p className={`min-w-0 flex-1 text-lg leading-relaxed ${ok ? "say-ok" : "say-ng"}`}>
              {/* 正解・不正解は 学生の 答えで 決める（文は「よい 質問か」の 理由） */}
              <RubyText text={t(ok ? "hud.correct" : "hud.wrong")} />
              {" — "}
              <RubyText text={ex.reason.replace(/^(正解[！。]?|不正解。)\s*/, "")} />
            </p>
            {tip && (
              <span className="cream-box flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-extrabold">
                <EmojiText text={tip.icon} /> <RubyText text={t("meet.tipLabel")} />:{" "}
                <RubyText text={tip.title} />
              </span>
            )}
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
              onClick={() => {
                if (last) onNext();
                else {
                  setI(i + 1);
                  setAnswer(null);
                }
              }}
              data-testid="meeting-quiz-next"
            >
              <RubyText text={t(last ? "meet.toQuestions" : "meet.quizNext")} />{" "}
              <BtnIcon name="next" end />
            </button>
          </div>
        )}
      </div>
    </Dock>
  );
}

// ── 質問 ─────────────────────────────────────────────

function Rounds({
  m,
  state,
  log,
  onTurn,
  onOpening,
  onResult,
  onLeave,
}: {
  m: MeetingFile;
  state: TeamMeetingState;
  log: LogLine[];
  onTurn: (next: TeamMeetingState, lines: LogLine[]) => void;
  onOpening: (line: LogLine) => void;
  onResult: () => void;
  onLeave: () => void;
}) {
  const selected = useBoard((s) => s.selected);
  const [status, setStatus] = useState<Status>("idle");
  const [err, setErr] = useState<ErrKey | null>(null);
  const [mic, setMic] = useState<Mic>("listen");
  const [heard, setHeard] = useState("");
  const [typed, setTyped] = useState(false);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const lastClient = useRef(m.opening);
  lastClient.current = [...log].reverse().find((line) => line.who === "client")?.text ?? m.opening;
  // ヒントの 段（えらんだ カードが かわったら はじめから）
  const [hintFor, setHintFor] = useState<{ card: string | null; n: number }>({
    card: null,
    n: 0,
  });
  const hint = hintFor.card === selected ? hintFor.n : 0;
  const [speaking, setSpeaking] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [last, setLast] = useState<{ j: Judgement; fb: string; deep: string | null } | null>(null);

  const conn = useRef<LiveConn | null>(null);
  const micRef = useRef<Mic>("listen");
  const heardRef = useRef("");
  const replyRef = useRef("");
  const judgeTimer = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const logEnd = useRef<HTMLDivElement>(null);

  const setMicBoth = (x: Mic) => {
    micRef.current = x;
    setMic(x);
  };

  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: "end" });
  }, [log.length]);

  const close = useCallback(() => {
    conn.current?.close();
    conn.current = null;
  }, []);
  useEffect(() => close, [close]);
  useEffect(() => stopSpeak, []);
  useEffect(
    () => () => {
      if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
    },
    [],
  );

  /** 1回の 質問を 見る（お客さまの 返事が おわった あと）。 */
  const judge = useCallback(
    (kind: "speak" | "write" = "speak") => {
      if (micRef.current !== "judging") return;
      const s = stateRef.current;
      const q = heardRef.current.trim();
      // 認識失敗・聞き返しは質問の回数にも上級のやり直しにも含めない。
      if (!hasSpeechTranscript(q) || requestsReplay(q)) {
        setNotice(hasSpeechTranscript(q) ? lastClient.current : t("talk.feedback.recognition"));
        setMicBoth("listen");
        useBoard.setState({ talking: null });
        if (kind === "write") setDraft("");
        return;
      }
      setNotice(null);
      const opened = Object.keys(s.opened);
      const selectedNow = useBoard.getState().selected;
      const who = currentMember(s);
      const lines: LogLine[] = [{ who: "member", name: who.name, text: q || "…" }];
      let j: Judgement;
      let a: string;
      let next: TeamMeetingState;
      let fb: string;
      let deep: string | null = null;
      /** となりの 人（沢田部長）が 答える 文。 */
      let other: { by: string; text: string } | undefined;
      if (m.adv) {
        // 上級: 答えは 端末が 決める（お客さまの 返事では 決めない）
        j = judgeAdv(m, q, {
          selected: selectedNow,
          opened,
          half: s.half ?? [],
          follow: s.follow ?? null,
        });
        a = advReplyText(m, j);
        next = applyAdvTurn(s, m, { q, a, j });
        const notes = advFeedback(m, j);
        fb = notes.join(" ");
        if (a) lines.push({ who: "client", text: a });
        for (const text of notes)
          lines.push({ who: "note", text, result: noteResult(j), icon: noteIcon(m, j) });
      } else {
        j = judgeQuestion(m, q, { selected: selectedNow, opened });
        if (j.result === "pending") {
          // 文字なら端末の教材だけで判断する。返事が無いときの曖昧さを「関係ない質問」と断定しない。
          j =
            kind === "write" || !hasSpeechTranscript(replyRef.current)
              ? { result: "unclear", deep: j.deep }
              : { ...judgeReply(m, replyRef.current, { opened }), deep: j.deep };
        }
        j = judgeAimai(m, j, q, {
          selected: selectedNow,
          opened,
          log: s.log,
          said: kind === "speak" ? replyRef.current : "",
        });
        a = replyText(m, j);
        next = applyTurn(s, m, { q, a, j });
        fb = feedbackText(m, j);
        deep = deepNote(m, j);
        const said = replyLines(m, j, q, a);
        for (const x of said.lines) lines.push({ who: "client", ...x });
        other = said.lines.find((x) => x.by !== m.client.id);
        lines.push({
          who: "note",
          text: fb,
          result: noteResult(j),
          icon: noteIcon(m, j),
        });
        if (said.praise) lines.push({ who: "note", text: said.praise, result: "new" });
        if (deep) lines.push({ who: "note", text: deep, result: "new" });
      }
      const result = j.result === "pending" ? "unclear" : j.result;

      // 答えの 記録（1回の 答えに 1回）。深掘りは 1回目の 答えに 対する 返事として 別に 数える
      const followed = Boolean(
        m.adv && s.follow && s.follow.cardId === j.cardId && j.step !== "first",
      );
      if (followed) {
        logAnswer({
          kind,
          itemId: `meeting:${m.id}:follow:${j.cardId}`,
          label: advCard(m, j.cardId)?.first ?? "",
          answer: q,
          result: j.step === "opened" ? "ok" : "ng",
        });
      } else {
        const card = j.cardId ? cardById(m, j.cardId) : undefined;
        logAnswer({
          kind,
          itemId: `meeting:${m.id}:q:${card?.id ?? "free"}`,
          label: card?.label ?? t("meet.topicNone"),
          answer: q,
          result: questionResult(j.aimai ? "new" : result),
        });
      }

      if (
        kind === "write" &&
        (result !== "unclear" || j.aimai || next.turn !== s.turn || j.step === "handoff")
      )
        setDraft("");
      setLast({ j, fb, deep });
      if (result === "new" || result === "bonus") playSfx("ok");
      if (m.adv && next.follow) {
        // 深掘りを 待つ 間は、その カードを 選んだ ままに する
        useBoard.setState({ selected: next.follow.cardId });
      } else if (j.aimai) {
        // あいまいな 答えを 確かめる 間も、その カードを 選んだ ままに する
        useBoard.setState({ selected: j.cardId ?? null });
      } else if (result !== "unclear" || j.step === "handoff") {
        useBoard.setState({ selected: null });
      }
      useBoard.setState({ talking: null });
      if (m.adv && a && conn.current) {
        // 山本社長が 決まった 文を 声で 言う（言い おわると マイクが もどる）
        setMicBoth("partner");
        conn.current.prompt(
          `Now say exactly this sentence to the new employees, then stop and wait: 「${a}」`,
        );
      } else {
        setMicBoth("listen");
        // となりの 人の 答えは、その 人の 声で 読む（会話の 声は 担当の 人 1人だけなので）
        if (other && kind === "speak") {
          useBoard.setState({ talking: other.by });
          speakJa(other.text, {
            who: other.by,
            onEnd: () => useBoard.setState({ talking: null }),
          });
        }
      }
      onTurn(next, lines);
    },
    [m, onTurn],
  );

  const onEvent = useCallback(
    (e: LiveEvent) => {
      switch (e.type) {
        case "heard":
          heardRef.current += e.text;
          setHeard(heardRef.current);
          return;
        case "said":
          replyRef.current += e.text;
          return;
        case "speaking":
          setSpeaking(e.on);
          useBoard.setState({ talking: e.on ? m.client.id : null });
          return;
        case "turn":
          if (micRef.current === "judging") {
            // 聞きとった 文字が 返事より あとに 届く ことが あるので、少し 待ってから 見る
            if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
            judgeTimer.current = window.setTimeout(judge, 500);
          } else if (micRef.current === "partner") {
            setMicBoth("listen");
          }
          return;
        case "closed":
          if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
          setMicBoth("listen");
          setSpeaking(false);
          useBoard.setState({ talking: null });
          setErr("closed");
          setStatus("error");
          conn.current = null;
          return;
      }
    },
    [judge, m.client.id],
  );

  const connect = useCallback(async () => {
    setErr(null);
    setStatus("connecting");
    try {
      conn.current = await openLive({
        apiKey: useSettings.getState().geminiKey,
        system: m.persona,
        voice: m.client.voice,
        onEvent,
      });
      setStatus("live");
      // はじめの ひとこと（「では、聞きたい ことから どうぞ。」）
      onOpening({ who: "client", text: m.opening });
      setMicBoth("partner");
      conn.current.prompt(
        `The meeting starts now. Say exactly this sentence to the new employees, then stop and wait: 「${m.opening}」`,
      );
    } catch (e) {
      setErr(e instanceof LiveError ? e.reason : "network");
      setStatus("error");
    }
  }, [m, onEvent, onOpening]);

  function startWriting() {
    if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
    close();
    useBoard.setState({ talking: null });
    setMicBoth("listen");
    setErr(null);
    setNotice(null);
    setSpeaking(false);
    setTyped(true);
    setStatus("live");
    onOpening({ who: "client", text: m.opening });
  }

  function submitWriting() {
    if (!typed || state.done || !hasSpeechTranscript(draft)) return;
    heardRef.current = draft;
    replyRef.current = "";
    setMicBoth("judging");
    judge("write");
  }

  const talkStart = useCallback(() => {
    if (status !== "live" || !conn.current || stateRef.current.done) return;
    if (micRef.current !== "listen" && micRef.current !== "partner") return;
    stopSpeak();
    heardRef.current = "";
    replyRef.current = "";
    setHeard("");
    setLast(null);
    setNotice(null);
    conn.current.talkStart();
    setMicBoth("talking");
    useBoard.setState({ talking: currentMember(stateRef.current).id });
  }, [status]);

  const talkEnd = useCallback(() => {
    if (micRef.current !== "talking" || !conn.current) return;
    conn.current.talkEnd();
    setMicBoth("judging");
    useBoard.setState({ talking: null });
    // 返事が 来ない ときも 止まらない ように
    if (judgeTimer.current) window.clearTimeout(judgeTimer.current);
    judgeTimer.current = window.setTimeout(judge, 9000);
  }, [judge]);

  // スペースを 押して いる 間だけ 話す（TalkPanel と 同じ）
  useEffect(() => {
    if (typed) return;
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
      if (targetsDialogueAudioControl(e.target) && micRef.current !== "talking") return;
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
  }, [talkStart, talkEnd, settingsOpen, typed]);

  const who = currentMember(state);
  const card = selected ? cardById(m, selected) : undefined;
  const errKey: UiKey | null = err ? (`talk.err.${err}` as UiKey) : null;
  const left = slotsLeft(state, m);
  const turnResult = last ? (last.j.result === "pending" ? "unclear" : last.j.result) : null;
  const adv = Boolean(m.adv);
  const follow = state.follow ?? null;
  const half = state.half ?? [];
  // 上級: いま 次に する こと（1回目の 答えの あと・深掘りが 外れた あと）。1文で 出す
  const advice =
    adv && last && last.j.step && (follow || last.j.step === "handoff" || last.j.step === "opened")
      ? advFeedback(m, last.j)
      : [];

  return (
    <>
      {/* のこりの 回数（上の まん中） */}
      <div className="phone:top-[var(--hud-bar,3.6rem)] low:left-2 low:top-1.5 low:translate-x-0 pointer-events-none absolute top-3 left-1/2 z-20 -translate-x-1/2">
        <div
          className={`glass pop phone:whitespace-nowrap phone:px-3 phone:text-base flex items-center gap-2 rounded-full px-4 py-1.5 text-lg font-extrabold ${left <= 3 ? "text-[#b4323f]" : "text-ink"}`}
          data-testid="meeting-meter"
        >
          <RubyText text={t("meet.meter", { n: left, min: minutesLeft(state, m) })} />
          <span className="phone:hidden flex gap-0.5" aria-hidden>
            {Array.from({ length: m.slots }, (_, i) => (
              <span
                key={i}
                className={`inline-block h-2.5 w-2.5 rounded-full ${i < left ? "bg-[#1f9b6c]" : "bg-[#d8cbb6]"}`}
              />
            ))}
          </span>
        </div>
      </div>

      <div
        className="tall:max-md:flex-col-reverse tall:max-md:items-stretch tall:max-md:gap-2 low:gap-2 low:p-2 pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center gap-3 p-3"
        data-testid="meeting-panel"
        data-cover
      >
        {/* 左: 質問する 人 */}
        <div className="glass-rainbow pop text-ink tall:max-md:max-h-[min(44dvh,calc(var(--panel-h)-11rem))] tall:max-md:w-full tall:max-md:max-w-none tall:max-md:rounded-[1.6rem] tall:max-md:px-4 tall:max-md:pt-3 tall:max-md:pb-3 low:max-h-[min(var(--panel-h),300px)] low:w-1/2 flex max-h-[78dvh] w-[40%] max-w-[520px] min-w-0 flex-col gap-2 overflow-y-auto rounded-[2rem] px-5 pt-4 pb-4 [&>*]:shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full bg-[#1f7a55] px-3.5 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white"
              data-testid="meeting-turn"
            >
              <RubyText text={t("meet.turn", { name: who.name })} />
            </span>
            {state.members.length > 1 &&
              state.members.map((x, i) => (
                <span
                  key={x.id}
                  className={`rounded-full px-3 pt-2.5 pb-1 text-sm leading-tight font-extrabold ${i === state.turn ? "bg-[#c2562a] text-white" : "bg-[#efe2c6] text-[#5c463a]"}`}
                >
                  {x.name}
                  {i === state.turn ? " ●" : ""}
                </span>
              ))}
          </div>

          {/* 準備で 書いた「聞く こと」（受託の 要件定義。docs/design/19_案件の構成.md §19） */}
          {m.helper?.memo && <MemoStrip m={m} />}

          {/* 聞く こと（ホワイトボードと 同じ 札） */}
          <div className="flex flex-wrap items-center gap-2" data-testid="meeting-topic">
            <span className="text-cocoa text-sm font-extrabold">
              <RubyText text={t(follow ? "meet.followTopic" : "meet.topic")} />:
            </span>
            {follow ? (
              <span className="text-lg font-extrabold" data-testid="meeting-follow">
                <EmojiText text={cardById(m, follow.cardId)?.icon ?? ""} />{" "}
                <RubyText text={cardById(m, follow.cardId)?.label ?? ""} />{" "}
                <EmojiText text={HALF_ICON[advCard(m, follow.cardId)?.kind ?? "confirm"]} />
              </span>
            ) : card ? (
              <>
                <span className="text-lg font-extrabold">
                  <EmojiText text={card.icon} /> <RubyText text={card.label} />
                </span>
                <button
                  type="button"
                  className="btn btn-sub px-3.5 pt-2.5 pb-1 text-base leading-tight"
                  onClick={() => useBoard.setState({ selected: null })}
                >
                  <BtnIcon name="again" />
                  <RubyText text={t("meet.change")} />
                </button>
              </>
            ) : (
              <span className="text-cocoa text-base font-bold">
                <RubyText text={t("meet.topicNone")} />
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {m.cards.map((c) => {
              const open = Boolean(state.opened[c.id]);
              const halfKind = !open && half.includes(c.id) ? advCard(m, c.id)?.kind : undefined;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={open || Boolean(follow)}
                  title={c.label}
                  onClick={() => useBoard.setState({ selected: selected === c.id ? null : c.id })}
                  className={`relative grid h-10 w-10 place-items-center rounded-xl border-2 text-xl ${open ? "border-[#16704a] bg-[#1f8a5c]" : selected === c.id ? "border-[#e08a1e] bg-[#fff3c4]" : halfKind ? "border-[#6d7fc4] bg-[#e6ecfb]" : "border-[#e2cfae] bg-[#fff8ea] hover:bg-[#fff1d0]"} disabled:cursor-default`}
                  data-testid={`meeting-card-${c.id}`}
                  data-half={halfKind ?? ""}
                >
                  <EmojiText text={open ? "✓" : c.icon} />
                  {halfKind && (
                    <span className="absolute -top-2 -right-2 text-base leading-none" aria-hidden>
                      <EmojiText text={HALF_ICON[halfKind]} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* 上級: 次に する こと（1文）。文の 型・お手本・ヒントは 出さない */}
          {adv && (
            <div
              className="flex min-h-11 items-start gap-2 rounded-2xl bg-[#e6ecfb] px-3 py-1.5 text-base leading-[1.9] font-extrabold text-[#33437f]"
              data-testid="meeting-advice"
              data-step={last?.j.step ?? ""}
            >
              {advice.length > 0 ? (
                <RubyText text={advice.join(" ")} />
              ) : (
                <span className="text-cocoa">
                  <RubyText text={t("meet.advPick")} />
                </span>
              )}
            </div>
          )}

          {/* ヒント（押した 分だけ 出る。点は へらさない） */}
          {!adv && (
            <div className="flex flex-wrap items-start gap-2">
              <button
                type="button"
                className="btn btn-sub min-h-11 shrink-0 px-4 text-base"
                onClick={() => setHintFor({ card: selected, n: Math.min(3, hint + 1) })}
                disabled={!card || hint >= 3}
                data-testid="meeting-hint"
              >
                <BtnIcon name="hint" />
                <RubyText text={t("meet.hint")} /> {card ? `${hint}/3` : ""}
              </button>
              <div
                className="min-w-0 flex-1 text-base leading-[1.9] font-bold"
                data-testid="meeting-hint-text"
              >
                {!card && (
                  <span className="text-cocoa">
                    <RubyText text={t("meet.hintNoCard")} />
                  </span>
                )}
                {card && hint >= 1 && (
                  <p>
                    <EmojiText text={card.icon} /> <RubyText text={card.label} />{" "}
                    <span className="text-cocoa/80 text-sm">({card.en})</span>
                  </p>
                )}
                {card && hint >= 2 && card.frame && (
                  <p>
                    <RubyText text={`${t("meet.hintFrame")} ${card.frame}`} />
                  </p>
                )}
                {card && hint >= 3 && card.example && (
                  <p className="text-[#157a4e]">
                    <RubyText text={`${t("meet.hintExample")} ${card.example}`} />
                  </p>
                )}
              </div>
            </div>
          )}

          {/* マイク */}
          <div className="flex flex-wrap items-center gap-2">
            {status === "idle" && (
              <button
                type="button"
                className="btn btn-primary min-h-14 px-7 text-xl"
                onClick={() => void connect()}
                data-testid="meeting-start"
              >
                <BtnIcon name="mic" />
                <RubyText text={t("talk.start")} />
              </button>
            )}
            {status === "connecting" && (
              <p className="text-cocoa animate-pulse font-extrabold">
                <RubyText text={t("talk.connecting")} />
              </p>
            )}
            {notice && (
              <p role="status" className="w-full text-base font-bold" data-testid="meeting-notice">
                <RubyText text={notice} />
              </p>
            )}
            {status === "live" && !state.done && typed && (
              <div className="flex w-full flex-wrap gap-2">
                <label htmlFor="meeting-question" className="text-sm font-bold">
                  <RubyText text={t("talk.feedback.writeQuestion")} />
                </label>
                <textarea
                  id="meeting-question"
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="input w-full text-base"
                  data-testid="meeting-question"
                />
                <button
                  className="btn btn-primary min-h-14 px-7 text-xl"
                  type="button"
                  disabled={!hasSpeechTranscript(draft)}
                  onClick={submitWriting}
                  data-testid="meeting-send"
                >
                  <BtnIcon name="chat" />
                  <RubyText text={t("talk.feedback.sendQuestion")} />
                </button>
              </div>
            )}
            {status === "live" && !state.done && !typed && (
              <button
                type="button"
                className={`btn min-h-16 min-w-48 gap-2 px-7 text-xl ${mic === "talking" ? "btn-coral animate-pulse" : "btn-primary"}`}
                disabled={mic === "judging"}
                onClick={() => (mic === "talking" ? talkEnd() : talkStart())}
                data-testid="meeting-mic"
                data-mic={mic}
              >
                <BtnIcon name={mic === "talking" ? "stop" : mic === "judging" ? "clock" : "mic"} />
                <RubyText
                  text={
                    mic === "talking"
                      ? t("talk.talking")
                      : mic === "judging"
                        ? t("talk.judging")
                        : t("talk.mic")
                  }
                />
              </button>
            )}
            {!state.done &&
              !typed &&
              (status === "idle" ||
                status === "error" ||
                (status === "live" && mic === "listen" && !speaking)) && (
                <button
                  type="button"
                  className="btn btn-sub"
                  data-testid="meeting-typed-start"
                  onClick={startWriting}
                >
                  <BtnIcon name="pencil" />
                  <RubyText text={t("talk.write.askBadge")} />
                </button>
              )}
            {status === "live" && state.done && (
              <button
                type="button"
                className="btn btn-primary min-h-14 px-7 text-xl"
                disabled={speaking}
                onClick={() => {
                  close();
                  onResult();
                }}
                data-testid="meeting-show-result"
              >
                <BtnIcon name="eyes" />
                <RubyText text={t("meet.showResult")} />
              </button>
            )}
            {status === "live" && mic === "talking" && heard && (
              <span className="text-cocoa text-sm font-bold">
                <RubyText text={heard} />
              </span>
            )}
            {status === "error" && errKey && (
              <div className="flex w-full flex-col gap-2" data-testid="meeting-error">
                <p className="say-ng text-lg">
                  <RubyText text={t(errKey)} />
                </p>
                <div className="flex flex-wrap gap-2">
                  {(err === "noKey" || err === "key") && (
                    <button
                      type="button"
                      className="btn btn-primary min-h-14 px-7 text-xl"
                      onClick={() => setSettingsOpen(true)}
                    >
                      <BtnIcon name="gear" />
                      <RubyText text={t("talk.openSettings")} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary min-h-14 px-7 text-xl"
                    onClick={() => void connect()}
                  >
                    <BtnIcon name="again" />
                    <RubyText text={t("talk.retry")} />
                  </button>
                  <button type="button" className="btn btn-coral" onClick={onLeave}>
                    <BtnIcon name="leave" />
                    <RubyText text={t("talk.leave")} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 右: 会話 */}
        <div className="glass-rainbow pop text-ink tall:max-md:w-full tall:max-md:max-w-none tall:max-md:rounded-[1.6rem] tall:max-md:px-4 tall:max-md:pt-3 tall:max-md:pb-2 low:max-h-[min(var(--panel-h),300px)] low:w-1/2 flex w-[58%] max-w-[740px] min-w-0 flex-col gap-1.5 rounded-[2rem] px-5 pt-4 pb-4">
          <div className="flex items-center gap-2">
            <img
              src={`${BASE}img/people/${m.client.id}.webp`}
              alt=""
              className="h-12 w-12 rounded-2xl border-2 border-white bg-[#fdebc4] object-cover object-top shadow-[var(--lift-s)]"
              onError={(e) => (e.currentTarget.style.display = "none")}
            />
            <span className="rounded-full bg-[#2f6b4f] px-3.5 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
              <RubyText text={clientName(m)} />
            </span>
            <span className="text-cocoa text-sm font-extrabold">
              <RubyText text={t("meet.log")} />
            </span>
            {speaking && (
              <span className="animate-pulse text-sm font-extrabold text-[#157a4e]">
                <RubyText text={t("talk.partnerSpeaking")} />
              </span>
            )}
          </div>
          <div
            className="tall:max-md:max-h-[16dvh] tall:max-md:min-h-[3.5rem] low:max-h-none low:min-h-0 low:flex-1 flex max-h-[min(30vh,230px)] min-h-[120px] flex-col gap-0.5 overflow-y-auto overscroll-contain pr-1"
            data-testid="meeting-log"
          >
            {log.map((l, i) =>
              l.who === "note" ? (
                <p
                  key={i}
                  className={`text-base leading-[2] font-extrabold ${RESULT_COLOR[l.result ?? "new"]}`}
                  data-testid="meeting-feedback"
                  data-result={l.result}
                >
                  {l.icon ?? RESULT_ICON[l.result ?? "new"]} <RubyText text={l.text} />
                </p>
              ) : (
                <p key={i} className="text-lg leading-[2.1] font-bold">
                  <span
                    className={`mr-1.5 inline-flex rounded-full px-2.5 pt-1.5 pb-0.5 text-sm leading-snug font-extrabold text-white ${l.who === "client" ? "bg-[#2f6b4f]" : "bg-[#c2562a]"}`}
                  >
                    {l.who === "client" ? (
                      <RubyText text={l.by ? speakerName(l.by) : clientName(m)} />
                    ) : (
                      l.name
                    )}
                  </span>
                  <RubyText text={l.text} />
                </p>
              ),
            )}
            <div ref={logEnd} />
          </div>
          {turnResult && last && (
            <span
              className="sr-only"
              data-testid="meeting-last"
              data-result={turnResult}
              data-step={last.j.step ?? ""}
              data-card={last.j.cardId ?? ""}
            >
              {last.fb}
            </span>
          )}
        </div>
      </div>

      {settingsOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40">
          <SettingsScreen
            onClose={() => {
              setSettingsOpen(false);
              void connect();
            }}
          />
        </div>
      )}
    </>
  );
}

// ── 結果 ─────────────────────────────────────────────

function Result({
  m,
  state,
  onAgain,
  onNext,
}: {
  m: MeetingFile;
  state: TeamMeetingState;
  onAgain: () => void;
  onNext: () => void;
}) {
  const n = stars(state, m);
  const missed = missedCards(state, m);
  const openedMust = m.cards.filter((c) => state.opened[c.id]);
  const bonus = m.bonus.filter((c) => state.opened[c.id]);
  const undecided = m.undecided.filter((u) => state.undecided.includes(u.id));
  const counts = askedCount(state);
  // 上級: 半分の カード（まだ はっきり して いない こと）と、まだ 聞いて いない カード（次の 会議で 聞く こと）
  const adv = m.adv;
  const halves = adv ? halfCards(state, m) : [];
  // 聞けなかった カードを 先輩が 聞いて くれる ミーティング（受託の 要件定義）
  const helper = m.helper;
  const unasked = adv ? missed.filter((c) => !halves.some((h) => h.id === c.id)) : [];
  return (
    <div className="veil pointer-events-auto absolute inset-0 z-20 grid place-items-center overflow-y-auto px-3 pt-[var(--hud-bar)] pb-3">
      <div
        className="glass-rainbow pop text-ink flex max-h-[min(94vh,var(--panel-h))] w-full max-w-4xl flex-col gap-3 overflow-y-auto rounded-[2.2rem] px-7 pt-6 pb-6"
        data-testid="meeting-result"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-extrabold">
            <RubyText text={t("meet.result")} />
          </h2>
          <span className="text-3xl tracking-wider" data-testid="meeting-stars" data-stars={n}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={i < n ? "text-[#f0b429]" : "text-[#d8cbb6]"}>
                <EmojiPic ch="★" />
              </span>
            ))}
          </span>
          <span className="rounded-full bg-[#1f8a5c] px-3.5 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
            <RubyText text={t("meet.opened", { n: openedMust.length, total: m.cards.length })} />
          </span>
        </div>
        <p className="text-lg leading-[2.1] font-extrabold">
          <RubyText text={missed.length === 0 ? m.result.allFound : m.result.someLeft} />
        </p>

        <div className="grid gap-3 md:grid-cols-2">
          <section className="cream-box flex flex-col gap-1.5 rounded-[1.6rem] px-5 pt-4 pb-3">
            {openedMust.map((c) => (
              <p key={c.id} className="text-base leading-[1.9] font-bold">
                <EmojiPic ch="✅" /> <EmojiText text={c.icon} />{" "}
                <RubyText text={`${c.label}: ${c.short}`} />
              </p>
            ))}
            {bonus.length > 0 && (
              <>
                <p className="mt-1 text-sm font-extrabold text-[#a8620c]">
                  <EmojiPic ch="⭐" /> <RubyText text={t("meet.bonus")} />
                </p>
                {bonus.map((c) => (
                  <p key={c.id} className="text-base leading-[1.9] font-bold">
                    <EmojiText text={c.icon} /> <RubyText text={`${c.label}: ${c.short}`} />
                  </p>
                ))}
              </>
            )}
          </section>
          <section className="flex flex-col gap-3">
            {adv && halves.length > 0 && (
              <div
                className="cream-box flex flex-col gap-1.5 rounded-[1.6rem] px-5 pt-4 pb-3"
                data-testid="meeting-half"
                data-half={halves.map((c) => c.id).join(",")}
              >
                <p className="text-sm font-extrabold text-[#33437f]">
                  <RubyText text={adv.halfTitle} />
                </p>
                {halves.map((c) => (
                  <p key={c.id} className="text-base leading-[1.9] font-bold">
                    {HALF_ICON[adv.cards[c.id]!.kind]} <EmojiText text={c.icon} />{" "}
                    <RubyText text={c.label} />
                    {" — "}
                    <span className="text-[#33437f]">
                      <RubyText text={`「${adv.cards[c.id]!.first}」`} />
                    </span>
                  </p>
                ))}
              </div>
            )}
            {helper && missed.length > 0 && (
              <div
                className="cream-box flex flex-col gap-1.5 rounded-[1.6rem] px-5 pt-4 pb-3"
                data-testid="meeting-helped"
                data-missed={missed.map((c) => c.id).join(",")}
              >
                <p className="text-sm font-extrabold text-[#a8620c]">
                  <RubyText
                    text={t("meet.helperTitle", { who: t(`speaker.${helper.who}` as UiKey) })}
                  />
                </p>
                <p className="text-base leading-[1.9] font-bold">
                  <RubyText text={helper.text} />
                </p>
                {missed.map((c) => (
                  <p key={c.id} className="text-base leading-[1.9] font-bold">
                    <EmojiText text={c.icon} /> <RubyText text={`「${c.example ?? c.label}」`} />
                    <span className="block text-[#157a4e]">
                      → <RubyText text={c.secret} />
                    </span>
                  </p>
                ))}
              </div>
            )}
            {!adv && !helper && missed.length > 0 && (
              <div
                className="cream-box flex flex-col gap-1.5 rounded-[1.6rem] px-5 pt-4 pb-3"
                data-testid="meeting-missed"
                data-missed={missed.map((c) => c.id).join(",")}
              >
                <p className="text-sm font-extrabold text-[#b4323f]">
                  <RubyText text={t("meet.missed")} />
                </p>
                {missed.map((c) => (
                  <p key={c.id} className="text-base leading-[1.9] font-bold">
                    <EmojiText text={c.icon} /> <RubyText text={c.label} />{" "}
                    <span className="text-[#157a4e]">
                      → <RubyText text={`${t("meet.tryThis")} 「${c.example}」`} />
                    </span>
                  </p>
                ))}
              </div>
            )}
            {(undecided.length > 0 || unasked.length > 0) && (
              <div
                className="cream-box flex flex-col gap-1 rounded-[1.6rem] px-5 pt-4 pb-3"
                data-testid="meeting-next-meeting"
              >
                <p className="text-sm font-extrabold text-[#4d5fa8]">
                  <EmojiPic ch="⏳" /> <RubyText text={t("meet.nextMeeting")} />
                </p>
                <p className="text-base font-bold">
                  {[...undecided, ...unasked].map((u) => (
                    <span key={u.id} className="mr-3 inline-block">
                      <EmojiText text={u.icon} /> <RubyText text={u.label} />
                    </span>
                  ))}
                </p>
              </div>
            )}
            <div className="cream-box flex flex-col gap-1 rounded-[1.6rem] px-5 pt-4 pb-3">
              <p className="text-cocoa text-sm font-extrabold">
                <RubyText text={t("meet.who")} />
              </p>
              <div className="flex flex-wrap gap-2">
                {state.members.map((x) => (
                  <span key={x.id} className="tag px-3.5 pt-2.5 pb-1 text-base leading-tight">
                    {x.name} <RubyText text={t("meet.times", { n: counts[x.id] ?? 0 })} />
                  </span>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* 聞けた ことが 多いと 画面より 長く なる。「つぎへ」は いつも 下に 見せる */}
        <div className="sticky -bottom-6 z-10 -mx-7 -mb-6 flex flex-wrap justify-end gap-2 bg-[linear-gradient(transparent,var(--paper)_0.9rem)] px-7 pt-4 pb-5">
          <button
            type="button"
            className="btn btn-sub"
            onClick={onAgain}
            data-testid="meeting-again"
          >
            <BtnIcon name="again" />
            <RubyText text={t("meet.again")} />
          </button>
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            onClick={onNext}
            data-testid="meeting-next"
          >
            <RubyText text={t("meet.next")} /> <BtnIcon name="next" end />
          </button>
        </div>
      </div>
    </div>
  );
}

/** 準備で 書いた 質問（youken の 前半の 保存）。押すと 開く。無ければ 出さない。 */
function MemoStrip({ m }: { m: MeetingFile }) {
  const memo = useYoukenMemo();
  // 練習で 分けた「だれに 聞くか」（docs/design/24_レクチャーの時間.md §11）
  const lines = [
    ...Object.entries(memo.shitsumon).map(([id, text]) => ({
      text,
      to: m.others ? (cardById(m, id)?.by ?? m.client.id) : null,
    })),
    { text: memo.keisanAsk, to: null },
  ].filter((x) => x.text.trim());
  if (lines.length === 0) return null;
  return (
    <details open className="cream-box rounded-[1.4rem] px-3 py-1" data-testid="meeting-memo">
      <summary className="cursor-pointer text-sm leading-[1.9] font-extrabold">
        <EmojiPic ch="📝" /> <RubyText text={t("marine.kikukoto")} />
      </summary>
      <div className="max-h-28 overflow-y-auto">
        {lines.map((l, i) => (
          <p key={i} className="text-sm leading-[1.9] font-bold">
            {t("marine.dot")}
            {l.to && (
              <span
                className={`mr-1 rounded-full px-2 text-sm font-extrabold text-white ${l.to === m.client.id ? "bg-[#2f7a52]" : "bg-[#3a64a0]"}`}
                data-testid={`meeting-memo-to-${l.to}`}
              >
                <RubyText text={speakerName(l.to)} />
              </span>
            )}
            <RubyText text={l.text} />
          </p>
        ))}
      </div>
    </details>
  );
}

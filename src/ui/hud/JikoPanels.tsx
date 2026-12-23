import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { useAuth } from "@/lib/auth";
import {
  cardsLine,
  fetchJikoLive,
  JIKO,
  PREP_CARDS_ITEM,
  PREP_ITEM,
  PREP_MODE_ITEM,
  useJikoPrep,
} from "@/lib/jiko/data";
import {
  buildIntro,
  emptyPrep,
  isReleased,
  listenQuiz,
  questionLines,
  type JikoLive,
  type JikoPrep,
} from "@/lib/jiko/rules";
import { FAKE_PROFILE_ID, fakeProgress } from "@/lib/progress-fake";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { JikoCardImage } from "@/ui/jiko/JikoCardImage";
import { JikoPrepForm } from "@/ui/jiko/JikoPrepForm";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { openNippo } from "@/lib/class-nippo";

/**
 * 入社式の 自己紹介の 学生の 画面（docs/design/17_自己紹介.md）。
 * - JikoPrepPanel（台本の panel "jiko-prep"）: 準備。終わると 答えの 記録に 送る（先生の 画面の ヒント・記録に 出る）。
 * - JikoListenPanel（panel "jiko-listen"）: 自己紹介タイムを 聞く。今 話して いる 人と 問題を 1つ。
 *   先生が「次へ 進む」を 押すと 自動で 進む（数秒ごとに 聞きに 行く）。「先に 進む」でも 進める（学習を 止めない）。
 */

export function JikoPrepPanel({ onDone }: { onDone: () => void }) {
  const saved = useJikoPrep((s) => s.prep);
  const nickname = useGame((s) => s.profile.nickname);
  // 名前は はじめから 入れて おく（書きかえて よい）
  const initial = useMemo<JikoPrep>(() => {
    if (Object.keys(saved.answers).length + Object.keys(saved.free).length > 0) return saved;
    // はじめは「自分で 書く」（tomy さん 2026-12-15「デフォは自由入力で」）
    const p = emptyPrep("free");
    if (nickname.trim()) p.answers = { name: { a: nickname.trim() } };
    return p;
    // 開いた ときに 1回だけ 決める
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <JikoPrepForm
      initial={initial}
      onChange={(p) => useJikoPrep.getState().setPrep(p)}
      onDone={(p) => {
        useJikoPrep.getState().setPrep(p);
        useJikoPrep.getState().finish();
        sendPrep(p);
        onDone();
      }}
    />
  );
}

/** 準備の 答えを 答えの 記録に 送る（正解の ない 入力。先生の 画面では「判定なし」）。 */
function sendPrep(p: JikoPrep): void {
  const lines = questionLines(JIKO, p);
  JIKO.questions.forEach((q, i) => {
    logInput({ kind: "write", itemId: PREP_ITEM(q.id), label: q.ask, answer: lines[i] ?? "" });
  });
  logInput({
    kind: "write",
    itemId: PREP_ITEM("all"),
    label: t("jiko.prepTitle"),
    answer: buildIntro(JIKO, p).join(" "),
  });
  logInput({
    kind: "choice",
    itemId: PREP_MODE_ITEM,
    label: t("jiko.prepTitle"),
    answer: t(p.mode === "free" ? "jiko.modeFree" : "jiko.modeTemplate"),
  });
  const cards = cardsLine(p);
  if (cards)
    logInput({ kind: "choice", itemId: PREP_CARDS_ITEM, label: t("jiko.cardHelp"), answer: cards });
}

/** 学生の 端末が 先生の 端末に 聞きに 行く 間（ミリ秒）。 */
export const LISTEN_POLL_MS = 4000;

function myId(): string | null {
  if (fakeProgress()) return FAKE_PROFILE_ID;
  return useAuth.getState().session?.user.id ?? null;
}

/** 先生の 端末で 開く 自己紹介タイム（管理者の 画面と 同じ 物。大きいので 開く ときに 読む）。 */
const JikoTimeInStory = lazy(() =>
  import("@/app/admin/JikoTime").then((m) => ({ default: m.JikoTimeInStory })),
);

/**
 * 台本の panel "jiko-listen"。学生の 端末は 聞く 画面。先生（管理者）の 端末では、その 場で 自己紹介タイムを 開く
 * （tomy さん 2026-12-15「自己紹介はストーリーの中で行うことです」。docs/design/17_自己紹介.md §3-1）。
 * 先生が「次へ 進む」を 押すと、先生の ストーリーも 続きへ 進む。
 */
export function JikoListenPanel({ onDone }: { onDone: () => void }) {
  const isAdmin = useAuth((s) => s.isAdmin);
  const [timeOpen, setTimeOpen] = useState(true);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  if (isAdmin && timeOpen)
    return (
      <Suspense
        fallback={
          <div className="grid w-full place-items-center p-4">
            <LoadingMeter />
          </div>
        }
      >
        <JikoTimeInStory onReleased={finish} onClose={() => setTimeOpen(false)} />
      </Suspense>
    );
  return <JikoListen onDone={finish} onOpenTime={isAdmin ? () => setTimeOpen(true) : undefined} />;
}

function JikoListen({ onDone, onOpenTime }: { onDone: () => void; onOpenTime?: () => void }) {
  const [live, setLive] = useState<JikoLive | null>(null);
  const [state, setState] = useState<"wait" | "ok" | "missing" | "offline">("wait");
  const [released, setReleased] = useState(false);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  useEffect(() => {
    let stop = false;
    let id = 0;
    const tick = async () => {
      const got = await fetchJikoLive();
      if (stop) return;
      if (!got.ok) {
        setState(got.reason === "missing" ? "missing" : "offline");
        return;
      }
      setState("ok");
      setLive(got.live);
      if (isReleased(got.live, Date.now())) {
        setReleased(true);
        playSfx("ok");
        window.clearInterval(id);
        window.setTimeout(() => {
          if (stop) return;
          finish();
          // 先生の「次へ 進む」は、全員の 画面を 日報に 進める（授業の 資料。docs/design/05_先生の画面.md §12）
          openNippo("teacher");
        }, 1600);
      }
    };
    void tick();
    id = window.setInterval(() => void tick(), LISTEN_POLL_MS);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const me = myId();
  // 見本（先生）の ときは id が 無く、名前だけ 来る
  const speaking = live?.speakerName ? (live.speakerId ?? `sample:${live.speakerName}`) : null;

  return (
    <div className="pointer-events-auto absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-[#3b2c23]/40 px-3 pt-[var(--hud-bar)] pb-3">
      <div
        className="pop text-ink flex max-h-[min(92vh,var(--panel-h))] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border-[3px] border-[#e6d4b3] bg-[#fffdf8] shadow-2xl"
        data-testid="jiko-listen"
        data-state={released ? "released" : state}
      >
        <header className="flex items-center gap-3 bg-[#d9772b] px-5 py-2.5 text-white">
          <span aria-hidden className="text-2xl">
            🎤
          </span>
          <span className="text-xl font-extrabold">
            <RubyText text={t("jiko.timeTitle")} />
          </span>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 sm:p-5">
          {onOpenTime && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#fff1dc] px-4 py-3">
              <span className="flex-1 text-base font-extrabold">
                <RubyText text={t("jiko.listenTeacher")} />
              </span>
              <button
                type="button"
                className="btn btn-primary px-5 py-2"
                onClick={onOpenTime}
                data-testid="jiko-listen-open-time"
              >
                <RubyText text={t("jiko.open")} />
              </button>
            </div>
          )}
          {released ? (
            <p
              className="pop rounded-2xl bg-[#eefaf3] px-4 py-6 text-center text-2xl font-extrabold text-[#1f7a4d]"
              data-testid="jiko-listen-released"
            >
              <RubyText text={t("jiko.listenReleased")} />
            </p>
          ) : speaking && speaking === me ? (
            <div
              className="flex flex-col items-center gap-2 rounded-3xl bg-[#fff1dc] px-4 py-6 text-center"
              data-testid="jiko-listen-me"
            >
              <span className="bob text-6xl" aria-hidden>
                🙋
              </span>
              <p className="text-2xl font-extrabold">
                <RubyText text={t("jiko.listenMe")} />
              </p>
            </div>
          ) : speaking && live ? (
            <Speaker key={speaking} live={live} />
          ) : (
            <div
              className="flex flex-col items-center gap-3 py-4 text-center"
              data-testid="jiko-listen-wait"
            >
              <span className="bob text-6xl" aria-hidden>
                👀
              </span>
              <p className="text-xl font-extrabold">
                <RubyText text={t(state === "ok" ? "jiko.listenWait" : "jiko.listenLook")} />
              </p>
            </div>
          )}
        </div>
        <footer className="flex flex-wrap items-center gap-2 border-t-2 border-[#f0e2c8] bg-[#fff8ec] px-4 py-3">
          <span className="text-cocoa flex-1 text-sm font-bold">
            <RubyText text={t("jiko.listenSkipHelp")} />
          </span>
          <button
            type="button"
            className="btn btn-sub px-5 py-2"
            onClick={finish}
            data-testid="jiko-listen-skip"
          >
            <RubyText text={t("jiko.listenSkip")} />
          </button>
        </footer>
      </div>
    </div>
  );
}

/** 今 話して いる 人と、聞いて 答える 問題（絵を 3枚から 選ぶ。カードが 無い 人は 聞こえた 言葉を 書く）。 */
function Speaker({ live }: { live: JikoLive }) {
  const quiz = useMemo(() => listenQuiz(live, JIKO.cards), [live]);
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const question = quiz ? JIKO.listen[quiz.kind] : JIKO.listen.write;
  const correct = quiz?.options.find((o) => o.id === quiz.correct);

  const pick = (id: string) => {
    if (!quiz || picked) return;
    const ok = id === quiz.correct;
    setPicked(id);
    playSfx(ok ? "ok" : "ng");
    logAnswer({
      kind: "choice",
      itemId: `jiko:listen:${quiz.kind}`,
      label: question,
      answer: `${live.speakerName}: ${quiz.options.find((o) => o.id === id)?.word ?? id}`,
      result: ok ? "ok" : "ng",
    });
  };

  return (
    <div className="flex flex-col gap-3" data-testid="jiko-listen-speaker">
      <p className="flex flex-wrap items-center justify-center gap-2 text-center text-2xl font-extrabold">
        <span aria-hidden>🎤</span>
        <RubyText text={t("jiko.listenNow", { name: live.speakerName })} />
      </p>
      <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-white px-4 py-2 text-lg font-extrabold shadow-sm">
        <RubyText text={question} />
        <SpeakButton text={question} variant="icon" />
      </p>
      {quiz ? (
        <>
          <div className="grid grid-cols-3 gap-3">
            {quiz.options.map((o) => {
              const isPicked = picked === o.id;
              const isRight = picked !== null && o.id === quiz.correct;
              return (
                <button
                  key={o.id}
                  type="button"
                  disabled={picked !== null}
                  className={`flex flex-col items-center gap-1 rounded-3xl border-[3px] bg-white p-2 transition ${isRight ? "border-[#2f9e6e] bg-[#eefaf3]" : isPicked ? "border-[#b03a2e]" : "border-[#efe3cc] hover:border-[#f0b77a]"}`}
                  onClick={() => pick(o.id)}
                  data-testid={`jiko-listen-option-${o.id}`}
                  {...(o.id === quiz.correct ? { "data-correct": "" } : {})}
                >
                  <JikoCardImage card={o} size={112} />
                  <span className="text-lg font-extrabold">
                    <RubyText text={o.word} />
                  </span>
                </button>
              );
            })}
          </div>
          <GlossChips className="justify-center" texts={quiz.options.map((o) => o.word)} />
          {picked && (
            <p
              className="rounded-xl bg-white px-3 py-2 text-lg font-extrabold"
              style={{ color: picked === quiz.correct ? "#1f7a4d" : "#b03a2e" }}
              data-testid={picked === quiz.correct ? "jiko-listen-ok" : "jiko-listen-ng"}
            >
              <RubyText
                text={
                  picked === quiz.correct
                    ? t("jiko.listenOk")
                    : t("jiko.listenNg", { word: correct?.word ?? "" })
                }
              />
            </p>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <input
            className="input text-lg"
            value={text}
            disabled={sent}
            onChange={(e) => setText(e.target.value)}
            data-testid="jiko-listen-input"
          />
          <button
            type="button"
            className="btn btn-primary self-end px-5 py-2"
            disabled={sent || !text.trim()}
            onClick={() => {
              setSent(true);
              playSfx("ok");
              logInput({
                kind: "write",
                itemId: "jiko:listen:write",
                label: question,
                answer: `${live.speakerName}: ${text.trim()}`,
              });
            }}
            data-testid="jiko-listen-send"
          >
            <RubyText text={t(sent ? "jiko.listenSent" : "jiko.listenSend")} />
          </button>
        </div>
      )}
    </div>
  );
}

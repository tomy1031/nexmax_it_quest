import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { WordEntry } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { FURIGANA } from "@/lib/furigana-index";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { kanaOf } from "@/lib/text/furigana";
import {
  asReading,
  buildDailyQuiz,
  buildQuiz,
  buildWeeklyQuiz,
  dateKey,
  retryFor,
} from "@/lib/word-quiz";
import { WORDS, wordById } from "@/lib/words";
import { RubyText } from "@/ui/RubyText";
import { WordHints, WordPicture } from "@/ui/hud/WordCard";
import { IconCheck, IconClose } from "@/ui/icons";

/** book ことばノートの テスト／daily 今日の 5問／weekly 1週間に 1回の 大きい テスト。 */
export type QuizMode = "book" | "daily" | "weekly";

/** 聞く 問題で 読み上げる（読みの データの かなで。無ければ ことばの まま）。 */
function sayWord(word: WordEntry) {
  speakJa(kanaOf(word.word, FURIGANA) || word.word);
}

/**
 * ことば テスト（docs/design/04_ことばと読む補助.md §10）。
 * - book: ことばノートから 開く。「知らない」と ★が まだの ものから 多くて 10問。
 * - daily: ステージ選択の「今日の ことば 5問」。1〜2問は 音を 聞いて 選ぶ 問題。大きい テストで まちがえた ことばが 先に 入る。
 * - weekly: 1週間に 1回の 大きい テスト（多くて 20問）。結果は「16 / 20」と、まちがえた ことばの 一覧。
 * 絵を 選ぶ 問題と、ことばを 選ぶ 問題が まざる。正解すると ★が 付く。まちがえた ことばは、さいごに 絵つきで 見直す。
 * 聞く 問題は、声が 出せない 端末や 音を 消して いる ときは、読む 問題に 置きかえる。
 */
export function WordQuiz({ onClose, mode = "book" }: { onClose: () => void; mode?: QuizMode }) {
  const [round, setRound] = useState(0);
  return (
    <QuizRound key={round} mode={mode} onClose={onClose} onAgain={() => setRound((n) => n + 1)} />
  );
}

function QuizRound({
  onClose,
  onAgain,
  mode,
}: {
  onClose: () => void;
  onAgain: () => void;
  mode: QuizMode;
}) {
  const daily = mode === "daily";
  const weekly = mode === "weekly";
  // 開いた ときの ことばノートで 1度だけ 作る（とちゅうで ★が 付いても 問題は 変えない）
  const questions = useMemo(() => {
    const g = useGame.getState();
    if (mode === "daily") {
      const today = dateKey();
      return buildDailyQuiz(g.words, WORDS, today, retryFor(g.retry, today));
    }
    if (mode === "weekly") return buildWeeklyQuiz(g.words, WORDS);
    return buildQuiz(g.words, WORDS);
  }, [mode]);
  // 聞く 問題は、声が 出せて 音が 出る ときだけ（それ以外は 読む 問題に する）
  const canSpeak = useCanSpeak();
  const sound = useSettings((s) => s.sound);
  const voiceOk = canSpeak && sound;
  const [openMissed, setOpenMissed] = useState<string | null>(null);
  // 今日の 5問は、さいごまで 答えたら 記録する（つづけた 日数が のびる）
  const dailyStreak = useGame((g) => g.daily?.streak ?? 0);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [okCount, setOkCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const total = questions.length;
  const raw = questions[index];
  const q = raw && !voiceOk ? asReading(raw) : raw;
  const listenWord = q?.type === "listen" ? wordById(q.id) : undefined;

  // 聞く 問題が 出たら、1回 読み上げる
  useEffect(() => {
    if (listenWord) sayWord(listenWord);
  }, [listenWord, index]);

  if (!q) {
    const allOk = okCount === total;
    const missedWord = openMissed ? wordById(openMissed) : undefined;
    if (missedWord) {
      return (
        <div
          className="pop mx-auto flex w-full max-w-lg flex-col gap-3"
          data-testid="word-quiz-missed-card"
          data-word={missedWord.id}
        >
          <WordHints word={missedWord} ok={useGame.getState().words[missedWord.id]?.ok} />
          <div className="flex justify-center">
            <button
              type="button"
              className="btn btn-sub min-w-40 py-3 text-xl"
              onClick={() => setOpenMissed(null)}
              data-testid="word-quiz-missed-back"
            >
              <RubyText text={t("hud.close")} />
            </button>
          </div>
        </div>
      );
    }
    return (
      <div
        className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 pb-2 text-center"
        data-testid="word-quiz-result"
        data-mode={mode}
        data-ok={okCount}
        data-total={total}
      >
        <img
          src={`${import.meta.env.BASE_URL}img/nexmax/${allOk ? "cheer" : "guide"}.webp`}
          alt=""
          className="bob h-20 w-20"
        />
        {weekly && (
          <span className="pill pill-amber px-4 py-1 text-base">
            🏆 <RubyText text={t("weekly.title")} />
          </span>
        )}
        <p className="text-4xl font-extrabold" data-testid="word-quiz-score">
          <RubyText text={t("check.result", { ok: okCount, total })} />
        </p>
        <p className="text-xl leading-loose font-bold">
          <RubyText text={t(allOk ? "check.allOk" : "quiz.reviewLead")} />
        </p>
        {daily && dailyStreak > 0 && (
          <p className="pill pill-leaf px-5 py-2 text-xl" data-testid="daily-streak">
            <RubyText text={t("daily.streak", { n: dailyStreak })} />
          </p>
        )}
        {weekly && missed.length > 0 && (
          <p
            className="border-teal-btn/40 bg-teal-soft text-teal-deep rounded-2xl border-2 px-4 py-2 text-base leading-loose font-extrabold"
            data-testid="weekly-retry-note"
          >
            <RubyText text={t("weekly.retry")} />
          </p>
        )}
        {missed.length > 0 && (
          <p className="text-cocoa text-base font-bold">
            <RubyText text={t("wquiz.tapMissed")} />
          </p>
        )}
        {missed.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-2.5" data-testid="word-quiz-missed">
            {missed.map((id) => {
              const w = wordById(id);
              if (!w) return null;
              return (
                <li key={id}>
                  <button
                    type="button"
                    className="btn btn-teal min-h-14 min-w-36 gap-2 py-1 pr-5 pl-1.5 text-[22px] break-keep"
                    onClick={() => setOpenMissed(id)}
                    data-testid={`word-quiz-missed-${id}`}
                  >
                    <WordPicture word={w} size="sm" />
                    <span className="leading-[1.9] font-extrabold break-keep">
                      <RubyText text={w.word} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {mode === "book" && (
            <button
              type="button"
              className="btn btn-primary min-h-14 min-w-40 py-2 text-xl"
              onClick={onAgain}
              data-testid="word-quiz-again"
            >
              <RubyText text={t("quiz.again")} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-sub min-h-14 min-w-40 py-2 text-xl"
            onClick={onClose}
            data-testid="word-quiz-close"
          >
            <RubyText text={t(mode === "book" ? "quiz.back" : "daily.back")} />
          </button>
        </div>
      </div>
    );
  }

  const word = wordById(q.id);
  const answered = picked !== null;
  const ok = picked === q.id;

  const choose = (id: string) => {
    if (answered) return;
    setPicked(id);
    if (id === q.id) {
      setOkCount((n) => n + 1);
      setStreak((n) => n + 1);
      useGame.getState().passWord(q.id);
      playSfx("ok");
    } else {
      setStreak(0);
      setMissed((m) => [...m, q.id]);
      useGame.getState().noteWord(q.id);
      playSfx("ng");
    }
  };

  const next = () => {
    setPicked(null);
    // 今日の 5問・大きい テストは、さいごの 問題まで 答えたら 記録する
    if (daily && index + 1 >= total) useGame.getState().finishDaily();
    if (weekly && index + 1 >= total) useGame.getState().finishWeekly(okCount, total, missed);
    setIndex((i) => i + 1);
  };

  // 答えたあと: 正しい ものは 緑、まちがえて 選んだ ものは 赤
  const stateOf = (id: string) =>
    !answered ? "" : id === q.id ? "answer" : id === picked ? "wrong" : "rest";

  return (
    <div
      className="mx-auto flex w-full max-w-xl flex-col gap-3"
      data-testid="word-quiz"
      data-mode={mode}
      data-type={q.type}
      data-show={q.show}
      data-answer={q.id}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`pill px-3.5 py-1 text-base ${weekly ? "pill-amber" : "pill-teal"}`}>
          {weekly && "🏆 "}
          <RubyText text={t(daily ? "daily.title" : weekly ? "weekly.title" : "wquiz.title")} />
        </span>
        {streak >= 2 && (
          <span
            className="pill pill-amber pop px-3.5 py-1 text-base"
            data-testid="word-quiz-streak"
          >
            🔥 <RubyText text={t("quiz.streak", { n: streak })} />
          </span>
        )}
        <span className="text-cocoa flex items-center gap-1.5 text-lg font-extrabold">
          <RubyText text={t("check.countLabel")} />
          <span className="tabular-nums" data-testid="word-quiz-count">
            {t("check.count", { n: index + 1, total })}
          </span>
        </span>
      </div>

      {q.type === "picture" || q.show === "picture" ? (
        <>
          {q.type === "listen" && word ? (
            <ListenPrompt word={word} ask="wlisten.askPicture" reveal={answered} />
          ) : (
            <>
              <p className="text-center text-xl font-extrabold">
                <RubyText text={t("quiz.askPicture")} />
              </p>
              <p className="text-center text-5xl leading-[1.8] font-extrabold break-keep">
                <RubyText text={word?.word ?? ""} />
              </p>
            </>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {q.options.map((id) => {
              const w = wordById(id);
              const state = stateOf(id);
              // 答えたあと: 正しい 絵は みどりの ふち＋✓、まちがえて 選んだ 絵は コーラルの ふち＋×（色だけに たよらない）
              const ring =
                state === "answer"
                  ? "border-leaf-btn ring-4 ring-leaf-btn/35 shadow-[0_3px_0_var(--color-leaf-deep)]"
                  : state === "wrong"
                    ? "border-coral-btn ring-4 ring-coral-btn/35 shadow-[0_3px_0_var(--color-coral-deep)]"
                    : state === "rest"
                      ? "border-line opacity-55 shadow-[0_3px_0_var(--color-line-2)]"
                      : "border-line shadow-[0_3px_0_var(--color-line-2)] hover:-translate-y-0.5 hover:shadow-[0_5px_0_var(--color-line-2)]";
              return (
                <button
                  key={id}
                  type="button"
                  className={`bg-paper relative overflow-hidden rounded-[20px] border-4 transition ${ring}`}
                  onClick={() => choose(id)}
                  aria-disabled={answered}
                  data-testid={`word-quiz-option-${id}`}
                  data-state={state}
                >
                  {w?.img && (
                    <img
                      src={`${import.meta.env.BASE_URL}img/words/${w.img}`}
                      alt=""
                      className="aspect-square w-full object-cover"
                    />
                  )}
                  {state === "answer" && (
                    <span className="stamp bg-leaf-btn absolute top-1.5 right-1.5 grid h-10 w-10 place-items-center rounded-full border-2 border-white text-white shadow-[0_2px_0_var(--color-leaf-deep)]">
                      <IconCheck className="h-6 w-6" />
                    </span>
                  )}
                  {state === "wrong" && (
                    <span className="stamp bg-coral-btn absolute top-1.5 right-1.5 grid h-10 w-10 place-items-center rounded-full border-2 border-white text-white shadow-[0_2px_0_var(--color-coral-deep)]">
                      <IconClose className="h-5 w-5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {q.type === "listen" && word ? (
            <ListenPrompt word={word} ask="wlisten.askWord" reveal={answered} />
          ) : (
            <>
              <p className="text-center text-xl font-extrabold">
                <RubyText text={t("check.ask")} />
              </p>
              <div className="cream-box flex items-center gap-4 rounded-3xl px-4 py-2.5">
                {word && <WordPicture word={word} size="md" />}
                <p className="text-[22px] leading-[1.9] font-extrabold">
                  <RubyText text={word?.easy ?? ""} />
                </p>
              </div>
            </>
          )}
          <div className="flex flex-col gap-2">
            {q.options.map((id) => {
              const w = wordById(id);
              const state = stateOf(id);
              const color = optionColor(state);
              return (
                <button
                  key={id}
                  type="button"
                  className={`btn ${color} min-h-14 justify-between py-0.5 text-2xl`}
                  onClick={() => choose(id)}
                  aria-disabled={answered}
                  data-testid={`word-quiz-option-${id}`}
                  data-state={state}
                >
                  <span className="flex-1 text-center leading-[1.8] break-keep">
                    <RubyText text={w?.word ?? id} />
                  </span>
                  {state === "answer" && <IconCheck className="stamp h-7 w-7 shrink-0" />}
                  {state === "wrong" && <IconClose className="stamp h-6 w-6 shrink-0" />}
                </button>
              );
            })}
          </div>
        </>
      )}

      {answered && (
        <Verdict
          ok={ok}
          detail={ok ? t("check.okNext") : t("quiz.wrongNext", { word: word?.word ?? "" })}
          testid="word-quiz-verdict"
          next={
            <button
              type="button"
              className="btn btn-primary min-h-14 min-w-44 px-8 text-xl"
              onClick={next}
              data-testid="word-quiz-next"
            >
              <RubyText text={t("hud.next")} /> <span className="next-nudge">▶</span>
            </button>
          }
        />
      )}
    </div>
  );
}

/** 選ぶ ボタンの 色（答える 前は ココア。答えた あとは 正しい 物が みどり、まちがえて 選んだ 物が コーラル）。 */
function optionColor(state: string): string {
  if (state === "answer") return "btn-primary";
  if (state === "wrong") return "btn-coral";
  if (state === "rest") return "btn-ghost opacity-70";
  return "btn-ghost";
}

/**
 * 正解・不正解の 判定（ことば チェック・ことば テスト・今日の ことば・今週の テストで 同じ 物）。
 * いちばん 強く 見せる: みどり／コーラルの 地に 白い 字の 大きい 札（✓・× は stamp で ぽんと 出る）。
 * そのすぐ下に 正しい 答え（または ★が ついた こと）を 1つ、その下に つぎの 行動の ボタンを 1つ。
 */
export function Verdict({
  ok,
  detail,
  testid,
  next,
}: {
  ok: boolean;
  detail: string;
  testid: string;
  next: ReactNode;
}) {
  return (
    <div
      className={`pop bg-paper flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[24px] border-[3px] px-4 py-3 ${ok ? "border-leaf-btn" : "border-coral-btn"}`}
      data-testid={testid}
      data-ok={ok}
    >
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span
          className={`flex items-center gap-2.5 rounded-full border-2 py-1 pr-6 pl-1.5 text-[26px] font-extrabold text-white ${ok ? "border-leaf-deep bg-leaf-btn shadow-[0_3px_0_var(--color-leaf-deep)]" : "border-coral-deep bg-coral-btn shadow-[0_3px_0_var(--color-coral-deep)]"}`}
        >
          <span
            className={`stamp grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white ${ok ? "text-leaf-btn" : "text-coral-btn"}`}
            aria-hidden
          >
            {ok ? <IconCheck className="h-7 w-7" /> : <IconClose className="h-6 w-6" />}
          </span>
          <RubyText text={t(ok ? "hud.correct" : "hud.wrong")} />
        </span>
        <p className="text-ink text-xl leading-[1.9] font-extrabold">
          <RubyText text={detail} />
        </p>
      </div>
      {next}
    </div>
  );
}

/** 聞く 問題の 上の 所（大きい「もう 一度 聞く」の ボタン。何度でも 聞ける）。 */
function ListenPrompt({
  word,
  ask,
  reveal,
}: {
  word: WordEntry;
  ask: "wlisten.askPicture" | "wlisten.askWord";
  /** 答えた あとは、聞いた ことばを 字で 見せる。 */
  reveal: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <p className="text-center text-lg font-extrabold">
        <RubyText text={t(ask)} />
      </p>
      <button
        type="button"
        className="btn btn-sky min-h-16 gap-3 rounded-full px-8 text-2xl"
        onClick={() => sayWord(word)}
        data-testid="word-quiz-listen"
      >
        <span aria-hidden className="text-3xl">
          🔊
        </span>
        <RubyText text={t("wlisten.play")} />
      </button>
      {reveal && (
        <p className="pop text-4xl leading-[1.8] font-extrabold" data-testid="word-quiz-heard">
          <RubyText text={word.word} />
        </p>
      )}
    </div>
  );
}

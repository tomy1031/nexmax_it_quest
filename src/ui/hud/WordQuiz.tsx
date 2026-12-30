import { useEffect, useMemo, useState } from "react";
import type { WordEntry } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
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
import { quizWords, wordById } from "@/lib/words";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossOff } from "@/ui/GlossOff";
import { EmojiPic } from "@/ui/EmojiPic";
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
    <GlossOff>
      <QuizRound key={round} mode={mode} onClose={onClose} onAgain={() => setRound((n) => n + 1)} />
    </GlossOff>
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
    const all = quizWords(g.words);
    if (mode === "daily") {
      const today = dateKey();
      return buildDailyQuiz(g.words, all, today, retryFor(g.retry, today));
    }
    if (mode === "weekly") return buildWeeklyQuiz(g.words, all);
    return buildQuiz(g.words, all);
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
          className="pop mx-auto flex w-full max-w-4xl flex-col gap-4"
          data-testid="word-quiz-missed-card"
          data-word={missedWord.id}
        >
          <WordHints word={missedWord} ok={useGame.getState().words[missedWord.id]?.ok} />
          <div className="flex justify-center">
            <button
              type="button"
              className="btn btn-coral min-w-40 py-3 text-xl"
              onClick={() => setOpenMissed(null)}
              data-testid="word-quiz-missed-back"
            >
              <BtnIcon name="close" />
              <RubyText text={t("hud.close")} />
            </button>
          </div>
        </div>
      );
    }
    return (
      <div
        className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 text-center"
        data-testid="word-quiz-result"
        data-mode={mode}
        data-ok={okCount}
        data-total={total}
      >
        <img
          src={`${import.meta.env.BASE_URL}img/nexmax/${allOk ? "cheer" : "guide"}.webp`}
          alt=""
          className="bob h-32 w-32"
        />
        {weekly && (
          <span className="tag tag-amber px-5 text-base">
            <EmojiPic ch="🏆" /> <RubyText text={t("weekly.title")} />
          </span>
        )}
        <p className="text-5xl font-black" data-testid="word-quiz-score">
          <RubyText text={t("check.result", { ok: okCount, total })} />
        </p>
        <p className="text-xl leading-loose font-bold">
          <RubyText text={t(allOk ? "check.allOk" : "quiz.reviewLead")} />
        </p>
        {daily && dailyStreak > 0 && (
          <p
            className="bg-leaf rounded-full px-5 py-2 text-xl font-extrabold text-white"
            data-testid="daily-streak"
          >
            <RubyText text={t("daily.streak", { n: dailyStreak })} />
          </p>
        )}
        {weekly && missed.length > 0 && (
          <p
            className="rounded-[1.1rem] bg-[#d6eef0] px-5 pt-2.5 pb-1 text-lg leading-loose font-extrabold text-[#1a5560]"
            data-testid="weekly-retry-note"
          >
            <RubyText text={t("weekly.retry")} />
          </p>
        )}
        {missed.length > 0 && (
          <p className="text-cocoa text-sm font-bold">
            <RubyText text={t("wquiz.tapMissed")} />
          </p>
        )}
        {missed.length > 0 && (
          <ul
            className={`flex flex-wrap justify-center ${weekly ? "gap-2" : "gap-3"}`}
            data-testid="word-quiz-missed"
          >
            {missed.map((id) => {
              const w = wordById(id);
              if (!w) return null;
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={
                      weekly
                        ? "pick-card items-center gap-2 py-1.5 pr-4 pl-1.5"
                        : "pick-card w-44 flex-col items-center gap-1 rounded-[var(--r-box)] px-3 py-3"
                    }
                    onClick={() => setOpenMissed(id)}
                    data-testid={`word-quiz-missed-${id}`}
                  >
                    <WordPicture word={w} size={weekly ? "sm" : "md"} />
                    <span
                      className={`leading-loose font-extrabold ${weekly ? "text-xl" : "text-2xl"}`}
                    >
                      <RubyText text={w.word} />
                    </span>
                    {!weekly && (
                      <span lang="en" className="text-cocoa text-sm font-bold">
                        {w.en}
                      </span>
                    )}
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
              className="btn btn-primary min-w-40 py-3 text-xl"
              onClick={onAgain}
              data-testid="word-quiz-again"
            >
              <BtnIcon name="again" />
              <RubyText text={t("quiz.again")} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-sub min-w-40 py-3 text-xl"
            onClick={onClose}
            data-testid="word-quiz-close"
          >
            <BtnIcon name={mode === "book" ? "back" : "close"} />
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
    // 先生の 画面へ: 答えた ことばを 1回 記録する。ステージの 外（選択画面・メニュー）で 開くので 置き場を 書く
    logAnswer({
      kind: "word",
      itemId: `word:${q.id}`,
      label: word?.word ?? q.id,
      answer: wordById(id)?.word ?? id,
      result: id === q.id ? "ok" : "ng",
      where: { stageId: "words", sectionId: mode === "book" ? "quiz" : mode },
    });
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
      className="mx-auto flex w-full max-w-4xl flex-col gap-3.5 px-1 pt-1 pb-3"
      data-testid="word-quiz"
      data-mode={mode}
      data-type={q.type}
      data-show={q.show}
      data-answer={q.id}
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-2xl leading-relaxed font-black">
            <EmojiPic ch={weekly ? "🏆" : "🎯"} className="text-4xl" />
            <span className="pt-1.5">
              <RubyText text={t(daily ? "daily.title" : weekly ? "weekly.title" : "wquiz.title")} />
            </span>
          </span>
          <div className="flex items-center gap-2">
            {streak >= 2 && (
              <span className="tag tag-amber pop px-4 text-base" data-testid="word-quiz-streak">
                <EmojiPic ch="🔥" /> <RubyText text={t("quiz.streak", { n: streak })} />
              </span>
            )}
          </div>
          <span className="text-ink inline-flex items-center gap-1 rounded-full bg-[#fff0bd] px-4 py-1 text-lg font-extrabold">
            <span aria-hidden>
              <EmojiPic ch="✨" />
            </span>
            <span data-testid="word-quiz-count">{t("check.count", { n: index + 1, total })}</span>
          </span>
        </div>
        {/* 進み具合の ミント・レインボーバー */}
        <div className="h-4 w-full overflow-hidden rounded-full bg-[#f3e8d0] p-[3px]" aria-hidden>
          <div
            className="h-full rounded-full bg-[#2f9b6e] transition-all duration-300"
            style={{
              width: `${Math.round(((index + (answered ? 1 : 0)) / Math.max(1, total)) * 100)}%`,
            }}
          />
        </div>
      </div>

      {q.type === "picture" || q.show === "picture" ? (
        <>
          {q.type === "listen" && word ? (
            <ListenPrompt word={word} ask="wlisten.askPicture" reveal={answered} />
          ) : (
            <>
              <p className="text-center text-lg font-extrabold">
                <RubyText text={t("quiz.askPicture")} />
              </p>
              <p className="text-center text-6xl leading-[1.7] font-black">
                <RubyText text={word?.word ?? ""} />
              </p>
            </>
          )}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {q.options.map((id) => {
              const w = wordById(id);
              const state = stateOf(id);
              const ring =
                state === "answer"
                  ? "border-[#23a86b] outline-4 outline-[#23a86b]"
                  : state === "wrong"
                    ? "border-[#d94f61] outline-4 outline-[#d94f61]"
                    : state === "rest"
                      ? "border-white opacity-60"
                      : "border-white hover:-translate-y-1 hover:border-[#ffd873] focus-visible:border-[#ffd873]";
              return (
                <button
                  key={id}
                  type="button"
                  className={`relative overflow-hidden rounded-[var(--r-card)] border-[6px] bg-white shadow-[0_4px_0_#e2d3b4,0_8px_18px_rgb(84_66_130/0.12)] transition ${ring}`}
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
                    <span className="absolute top-1 right-1 grid h-9 w-9 place-items-center rounded-full bg-[#1f9b6c] text-white">
                      <IconCheck className="h-6 w-6" />
                    </span>
                  )}
                  {state === "wrong" && (
                    <span className="absolute top-1 right-1 grid h-9 w-9 place-items-center rounded-full bg-[#d94f61] text-white">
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
              <p className="text-center text-lg font-extrabold">
                <RubyText text={t("check.ask")} />
              </p>
              <div className="cream-box mx-auto flex w-full max-w-3xl items-center gap-5 rounded-[var(--r-card)] px-5 py-4 [&>img]:size-36">
                {word && <WordPicture word={word} size="md" />}
                <p className="text-2xl leading-loose font-extrabold">
                  <RubyText text={word?.easy ?? ""} />
                </p>
              </div>
            </>
          )}
          <div
            className={`grid grid-cols-1 gap-3 ${q.options.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
          >
            {q.options.map((id) => {
              const w = wordById(id);
              const state = stateOf(id);
              const color =
                state === "answer"
                  ? "btn border-[#18825a] bg-[#1f9b6c] text-white shadow-[0_4px_0_#136848]"
                  : state === "wrong"
                    ? "btn border-[#b83a4b] bg-[#d94f61] text-white shadow-[0_4px_0_#9c2f3e]"
                    : state === "rest"
                      ? "opt opacity-70"
                      : "opt";
              return (
                <button
                  key={id}
                  type="button"
                  className={`${color} justify-between px-5 pt-3 pb-2.5 text-2xl`}
                  onClick={() => choose(id)}
                  aria-disabled={answered}
                  data-testid={`word-quiz-option-${id}`}
                  data-state={state}
                >
                  <span className="flex-1 text-center leading-snug">
                    <RubyText text={w?.word ?? id} />
                  </span>
                  {state === "answer" && <IconCheck className="h-6 w-6 shrink-0" />}
                  {state === "wrong" && <IconClose className="h-5 w-5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </>
      )}

      {answered && (
        <div
          className={`pop flex items-center gap-3 px-5 py-2.5 ${ok ? "say-ok" : "say-ng"}`}
          data-testid="word-quiz-verdict"
          data-ok={ok}
        >
          <span
            className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-white ${ok ? "bg-[#1f9b6c]" : "bg-[#d94f61]"}`}
          >
            {ok ? <IconCheck className="h-7 w-7" /> : <IconClose className="h-6 w-6" />}
          </span>
          <span className="flex flex-1 flex-col">
            <span className="text-lg font-extrabold">
              <RubyText text={t(ok ? "hud.correct" : "hud.wrong")} />
            </span>
            <span className="text-base leading-loose font-bold">
              <RubyText
                text={ok ? t("check.okNext") : t("quiz.wrongNext", { word: word?.word ?? "" })}
              />
            </span>
          </span>
          <button
            type="button"
            className="btn btn-primary min-w-32 py-2 text-xl"
            onClick={next}
            data-testid="word-quiz-next"
          >
            <RubyText text={t("hud.next")} /> <BtnIcon name="next" end />
          </button>
        </div>
      )}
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
        className="btn btn-sub min-h-16 gap-3 rounded-full px-8 text-2xl"
        onClick={() => sayWord(word)}
        data-testid="word-quiz-listen"
      >
        <BtnIcon name="speaker" />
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

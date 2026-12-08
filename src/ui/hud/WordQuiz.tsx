import { useMemo, useState } from "react";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { buildDailyQuiz, buildQuiz, dateKey } from "@/lib/word-quiz";
import { WORDS, wordById } from "@/lib/words";
import { RubyText } from "@/ui/RubyText";
import { WordPicture } from "@/ui/hud/WordCard";
import { IconCheck, IconClose } from "@/ui/icons";

/**
 * ことば テスト（ことばノートから 開く。docs/design/07_好奇心と日本の生活.md の 4）。
 * ことばノートの ことばを、「知らない」と ★が まだの ものから 多くて 10問 出す。
 * 絵を 選ぶ 問題と、ことばを 選ぶ 問題が まざる。正解すると ★が 付く。まちがえた ことばは、さいごに 絵つきで 見直す。
 */
export function WordQuiz({ onClose, daily = false }: { onClose: () => void; daily?: boolean }) {
  const [round, setRound] = useState(0);
  return (
    <QuizRound key={round} daily={daily} onClose={onClose} onAgain={() => setRound((n) => n + 1)} />
  );
}

function QuizRound({
  onClose,
  onAgain,
  daily,
}: {
  onClose: () => void;
  onAgain: () => void;
  daily: boolean;
}) {
  // 開いた ときの ことばノートで 1度だけ 作る（とちゅうで ★が 付いても 問題は 変えない）
  const questions = useMemo(
    () =>
      daily
        ? buildDailyQuiz(useGame.getState().words, WORDS, dateKey())
        : buildQuiz(useGame.getState().words, WORDS),
    [daily],
  );
  // 今日の 5問は、さいごまで 答えたら 記録する（つづけた 日数が のびる）
  const dailyStreak = useGame((g) => g.daily?.streak ?? 0);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [okCount, setOkCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const total = questions.length;
  const q = questions[index];

  if (!q) {
    const allOk = okCount === total;
    return (
      <div
        className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 text-center"
        data-testid="word-quiz-result"
      >
        <img
          src={`${import.meta.env.BASE_URL}img/nexmax/${allOk ? "cheer" : "guide"}.webp`}
          alt=""
          className="bob h-24 w-24"
        />
        <p className="text-4xl font-extrabold">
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
        {missed.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-3" data-testid="word-quiz-missed">
            {missed.map((id) => {
              const w = wordById(id);
              if (!w) return null;
              return (
                <li
                  key={id}
                  className="cream-box flex w-40 flex-col items-center gap-1 rounded-3xl px-3 py-3"
                >
                  <WordPicture word={w} size="md" />
                  <span className="text-2xl leading-loose font-extrabold">
                    <RubyText text={w.word} />
                  </span>
                  <span lang="en" className="text-cocoa text-sm font-bold">
                    {w.en}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {!daily && (
            <button
              type="button"
              className="btn btn-primary min-w-40 py-3 text-xl"
              onClick={onAgain}
              data-testid="word-quiz-again"
            >
              <RubyText text={t("quiz.again")} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-sub min-w-40 py-3 text-xl"
            onClick={onClose}
            data-testid="word-quiz-close"
          >
            <RubyText text={t(daily ? "daily.back" : "quiz.back")} />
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
    // 今日の 5問は、さいごの 問題まで 答えたら 記録する
    if (daily && index + 1 >= total) useGame.getState().finishDaily();
    setIndex((i) => i + 1);
  };

  // 答えたあと: 正しい ものは 緑、まちがえて 選んだ ものは 赤
  const stateOf = (id: string) =>
    !answered ? "" : id === q.id ? "answer" : id === picked ? "wrong" : "rest";

  return (
    <div
      className="mx-auto flex w-full max-w-xl flex-col gap-3"
      data-testid="word-quiz"
      data-type={q.type}
      data-answer={q.id}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[#1f9b6c] px-3 py-1 text-sm font-extrabold text-white shadow-xs">
          <RubyText text={t("quiz.title")} />
        </span>
        {streak >= 2 && (
          <span
            className="pop rounded-full bg-[#b06d12] px-3 py-1 text-sm font-extrabold text-white"
            data-testid="word-quiz-streak"
          >
            🔥 <RubyText text={t("quiz.streak", { n: streak })} />
          </span>
        )}
        <span className="text-cocoa text-sm font-extrabold" data-testid="word-quiz-count">
          {t("check.count", { n: index + 1, total })}
        </span>
      </div>

      {q.type === "picture" ? (
        <>
          <p className="text-center text-lg font-extrabold">
            <RubyText text={t("quiz.askPicture")} />
          </p>
          <p className="text-center text-5xl leading-[1.8] font-extrabold">
            <RubyText text={word?.word ?? ""} />
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {q.options.map((id) => {
              const w = wordById(id);
              const state = stateOf(id);
              const ring =
                state === "answer"
                  ? "border-[#1f9b6c] ring-4 ring-[#1f9b6c]"
                  : state === "wrong"
                    ? "border-[#d94f61] ring-4 ring-[#d94f61]"
                    : state === "rest"
                      ? "border-[#e6d4b3] opacity-60"
                      : "border-[#e6d4b3] hover:-translate-y-0.5 hover:shadow-md";
              return (
                <button
                  key={id}
                  type="button"
                  className={`relative overflow-hidden rounded-2xl border-4 bg-white transition ${ring}`}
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
          <p className="text-center text-lg font-extrabold">
            <RubyText text={t("check.ask")} />
          </p>
          <div className="cream-box flex items-center gap-4 rounded-3xl px-4 py-3">
            {word && <WordPicture word={word} size="md" />}
            <p className="text-xl leading-loose font-extrabold">
              <RubyText text={word?.easy ?? ""} />
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {q.options.map((id) => {
              const w = wordById(id);
              const state = stateOf(id);
              const color =
                state === "answer"
                  ? "border-[#18825a] bg-[#1f9b6c] text-white shadow-[0_4px_0_#136848]"
                  : state === "wrong"
                    ? "border-[#b83a4b] bg-[#d94f61] text-white shadow-[0_4px_0_#9c2f3e]"
                    : state === "rest"
                      ? "btn-ghost opacity-80"
                      : "btn-ghost";
              return (
                <button
                  key={id}
                  type="button"
                  className={`btn ${color} justify-between py-1.5 text-2xl`}
                  onClick={() => choose(id)}
                  aria-disabled={answered}
                  data-testid={`word-quiz-option-${id}`}
                  data-state={state}
                >
                  <span className="flex-1 text-center leading-loose">
                    <RubyText text={w?.word ?? id} />
                  </span>
                  {state === "answer" && <IconCheck className="h-7 w-7 shrink-0" />}
                  {state === "wrong" && <IconClose className="h-6 w-6 shrink-0" />}
                </button>
              );
            })}
          </div>
        </>
      )}

      {answered && (
        <div
          className={`pop flex items-center gap-3 rounded-[22px] border-4 px-4 py-2 ${ok ? "border-[#23a86b] bg-[#ecfdf3] text-[#115235]" : "border-[#e25868] bg-[#fff2f2] text-[#7a1e28]"}`}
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
            <RubyText text={t("hud.next")} /> ▶
          </button>
        </div>
      )}
    </div>
  );
}

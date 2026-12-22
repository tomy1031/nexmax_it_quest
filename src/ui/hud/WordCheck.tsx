import { useMemo, useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { reportWordCheck } from "@/lib/progress";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { buildOptions } from "@/lib/word-check";
import { WORDS, wordById } from "@/lib/words";
import { playActions, usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { WordPicture } from "@/ui/hud/WordCard";
import { IconCheck, IconClose } from "@/ui/icons";

/**
 * 場面の 終わりの「ことば チェック」（docs/design/04_ことばと読む補助.md §5）。
 * やさしい 日本語と 絵を 見て、合う ことばを 3つから 選ぶ（読む 確認なので 選択式で よい）。
 *
 * 聞く ことば（場面の ことば ＋ 前の 場面の ★が まだの ことば 1つ）は runner が 決めて
 * usePlay().wordCheck に id だけ 入れる。選ぶ もの（ちがう もの 2つ）は ここで、開いた ときに 1度だけ 作る
 * （ことば ぜんぶ＝content/words.json から。src/lib/word-check.ts の buildOptions）。
 */
export function WordCheck() {
  const ids = usePlay((s) => s.wordCheck);
  const sectionId = usePlay((s) => s.sectionId);
  if (!ids || ids.length === 0) return null;
  return (
    <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-[#3b2c23]/45 px-2 pt-[var(--hud-bar)] pb-2 sm:px-4 sm:pb-4">
      <CheckCard key={`${sectionId}:${ids.join(",")}`} ids={ids} />
    </div>
  );
}

function CheckCard({ ids }: { ids: string[] }) {
  const questions = useMemo(
    () => ids.map((id) => ({ id, options: buildOptions(id, WORDS) })),
    [ids],
  );
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [okCount, setOkCount] = useState(0);
  const [showEnHint, setShowEnHint] = useState(false);
  const [usedEnHint, setUsedEnHint] = useState(false);
  const total = questions.length;
  const q = questions[index];

  if (!q) {
    const allOk = okCount === total;
    return (
      <div
        className="glass-rainbow pop text-ink flex w-full max-w-xl flex-col items-center gap-4 rounded-[30px] p-6 text-center"
        data-testid="word-check-result"
      >
        <h3 className="text-xl font-extrabold">
          <RubyText text={t("check.title")} />
        </h3>
        <p className="text-4xl font-extrabold">
          <RubyText text={t("check.result", { ok: okCount, total })} />
        </p>
        <p className="text-xl leading-loose font-bold">
          <RubyText text={t(allOk ? "check.allOk" : "check.again")} />
        </p>
        <button
          type="button"
          className="btn btn-primary min-w-48 py-3 text-xl"
          onClick={() => playActions.closeWords()}
          data-testid="word-check-done"
        >
          <RubyText text={t("hud.next")} /> ▶
        </button>
      </div>
    );
  }

  const word = wordById(q.id);
  const selectedWord = picked ? wordById(picked) : undefined;
  const answered = picked !== null;
  const ok = picked === q.id;

  const choose = (id: string) => {
    if (answered) return;
    setPicked(id);
    // 先生の 画面へ: 答えた ことばと、英語ヒントを 見たかを 1回 記録する
    logAnswer({
      kind: "word",
      itemId: `word:${q.id}`,
      label: word?.word ?? q.id,
      answer: wordById(id)?.word ?? id,
      result: id === q.id ? "ok" : "ng",
      usedEnHint,
    });
    if (id === q.id) {
      setOkCount((n) => n + 1);
      useGame.getState().passWord(q.id);
      playSfx("ok");
    } else {
      useGame.getState().noteWord(q.id);
      playSfx("ng");
    }
  };

  const next = () => {
    // さいごの 問題の あと: 結果を 先生の 画面へ 知らせる（src/lib/progress.ts）
    if (index + 1 === total) reportWordCheck(okCount, total);
    setPicked(null);
    setShowEnHint(false);
    setUsedEnHint(false);
    setIndex((i) => i + 1);
  };

  const toggleEnHint = () => {
    setShowEnHint((prev) => {
      const nextVal = !prev;
      if (nextVal) setUsedEnHint(true);
      return nextVal;
    });
  };

  return (
    <div
      className="glass-rainbow pop text-ink flex max-h-full w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-[30px] px-3 py-4 sm:px-6 sm:py-5"
      data-testid="word-check"
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-[linear-gradient(180deg,#30c286,#1c9565)] px-3.5 py-1 text-sm font-extrabold text-white shadow-xs">
            <RubyText text={t("check.title")} />
          </span>
          <div className="flex items-center gap-2">
            {word?.en && (
              <button
                type="button"
                className="btn btn-sub rounded-full px-3 pt-2.5 pb-1 text-xs leading-snug"
                onClick={toggleEnHint}
                aria-expanded={showEnHint}
                data-testid="word-check-en-hint"
              >
                <span aria-hidden="true">💡 </span>
                <RubyText text={t(showEnHint ? "check.enHintHide" : "check.enHint")} />
              </button>
            )}
            <span
              className="text-ink rounded-full bg-[#f4e8d2] px-3 py-0.5 text-sm font-extrabold"
              data-testid="word-check-count"
            >
              {t("check.count", { n: index + 1, total })}
            </span>
          </div>
        </div>
        <div
          className="h-2.5 w-full overflow-hidden rounded-full border border-[#e3d1b2] bg-[#f7efe0]"
          aria-hidden
        >
          <div
            className="h-full rounded-full bg-[linear-gradient(90deg,#36c78d,#39a8f0,#c88cf5)] transition-all duration-300"
            style={{
              width: `${Math.round(((index + (answered ? 1 : 0)) / Math.max(1, total)) * 100)}%`,
            }}
          />
        </div>
      </div>
      <p className="text-center text-lg font-extrabold">
        <RubyText text={t("check.ask")} />
      </p>
      <div className="cream-box flex items-center gap-4 rounded-3xl px-4 py-3">
        {word && <WordPicture word={word} size="md" />}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="text-xl leading-loose font-extrabold" data-testid="word-check-easy">
            <RubyText text={word?.easy ?? ""} />
          </p>
          {showEnHint && word?.en && (
            <p
              lang="en"
              className="w-fit rounded-full bg-[#5c463a] px-3 py-0.5 text-sm font-extrabold text-white"
              data-testid="word-check-en-text"
            >
              {word.en}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {q.options.map((id) => {
          const w = wordById(id);
          const isAnswer = id === q.id;
          const isPicked = id === picked;
          // 答えたあと: 正しい ものは 緑、まちがえて 選んだ ものは 赤（どちらも 白い 字）
          const color = !answered
            ? "btn-ghost"
            : isAnswer
              ? "border-[#18825a] bg-[#1f9b6c] text-white shadow-[0_4px_0_#136848]"
              : isPicked
                ? "border-[#b83a4b] bg-[#d94f61] text-white shadow-[0_4px_0_#9c2f3e]"
                : "btn-ghost opacity-80";
          return (
            <button
              key={id}
              type="button"
              className={`btn ${color} justify-between py-1.5 text-2xl`}
              onClick={() => choose(id)}
              aria-disabled={answered}
              data-testid={`word-check-option-${id}`}
              data-state={answered ? (isAnswer ? "answer" : isPicked ? "wrong" : "") : ""}
            >
              <span className="flex-1 text-center leading-loose">
                <RubyText text={w?.word ?? id} />
              </span>
              {answered && isAnswer && <IconCheck className="h-7 w-7 shrink-0" />}
              {answered && isPicked && !isAnswer && <IconClose className="h-6 w-6 shrink-0" />}
            </button>
          );
        })}
      </div>
      {answered && (
        <div
          className={`pop flex items-center gap-3 rounded-[22px] border-4 px-4 py-2 ${ok ? "border-[#23a86b] bg-[#ecfdf3] text-[#115235]" : "border-[#e25868] bg-[#fff2f2] text-[#7a1e28]"}`}
          role="status"
          data-testid="word-check-verdict"
          data-ok={ok}
        >
          <span
            className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-white ${ok ? "bg-[#1f9b6c]" : "bg-[#d94f61]"}`}
          >
            {ok ? <IconCheck className="h-7 w-7" /> : <IconClose className="h-6 w-6" />}
          </span>
          <span className="flex flex-col">
            <span className="text-lg font-extrabold">
              <RubyText text={t(ok ? "hud.correct" : "hud.wrong")} />
            </span>
            <span className="text-base leading-loose font-bold">
              <RubyText
                text={ok ? t("check.okNext") : t("check.wrongNext", { word: word?.word ?? "" })}
              />
            </span>
          </span>
        </div>
      )}
      {answered && !ok && selectedWord && word && (
        <details className="cream-box rounded-2xl px-2 py-2 text-base leading-loose font-bold sm:px-4">
          <summary className="cursor-pointer" data-testid="word-check-compare">
            <RubyText text={t("check.compare")} />
          </summary>
          <dl className="mt-2 grid gap-2 sm:grid-cols-2" data-testid="word-check-comparison">
            <div className="min-w-0 rounded-xl bg-[#fff2f2] p-2">
              <dt className="flex flex-wrap items-baseline gap-x-1">
                <RubyText text={t("check.selectedWord")} className="whitespace-nowrap" />
                <RubyText text={"「" + selectedWord.word + "」"} className="font-extrabold" />
              </dt>
              <dd>
                <RubyText text={selectedWord.easy} />
              </dd>
            </div>
            <div className="min-w-0 rounded-xl bg-[#ecfdf3] p-2">
              <dt className="flex flex-wrap items-baseline gap-x-1">
                <RubyText text={t("check.correctWord")} className="whitespace-nowrap" />
                <RubyText text={"「" + word.word + "」"} className="font-extrabold" />
              </dt>
              <dd>
                <RubyText text={word.easy} />
              </dd>
            </div>
          </dl>
        </details>
      )}
      {answered && (
        <div className="flex justify-end">
          <button
            type="button"
            className="btn btn-primary min-w-40 py-2 text-xl"
            onClick={next}
            data-testid="word-check-next"
          >
            <RubyText text={t("hud.next")} /> ▶
          </button>
        </div>
      )}
    </div>
  );
}

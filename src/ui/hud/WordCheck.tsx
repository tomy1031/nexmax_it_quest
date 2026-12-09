import { useMemo, useState } from "react";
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
import { Verdict } from "@/ui/hud/WordQuiz";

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
    <div className="scrim fade-in pointer-events-auto absolute inset-0 grid place-items-center p-4">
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
  const total = questions.length;
  const q = questions[index];

  if (!q) {
    const allOk = okCount === total;
    return (
      <div
        className="glass pop text-ink flex w-full max-w-xl flex-col items-center gap-4 rounded-[28px] p-6 text-center"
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
          className="btn btn-primary min-h-14 min-w-48 py-3 text-xl"
          onClick={() => playActions.closeWords()}
          data-testid="word-check-done"
        >
          <RubyText text={t("hud.next")} /> ▶
        </button>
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
    setIndex((i) => i + 1);
  };

  return (
    <div
      className="glass pop text-ink flex max-h-full w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-[28px] px-6 py-5"
      data-testid="word-check"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="pill pill-teal px-3.5 py-1 text-base">
          <RubyText text={t("check.title")} />
        </span>
        <span className="text-cocoa flex items-center gap-1.5 text-lg font-extrabold">
          <RubyText text={t("check.countLabel")} />
          <span className="tabular-nums" data-testid="word-check-count">
            {t("check.count", { n: index + 1, total })}
          </span>
        </span>
      </div>
      <p className="text-center text-xl font-extrabold">
        <RubyText text={t("check.ask")} />
      </p>
      <div className="cream-box flex items-center gap-4 rounded-3xl px-4 py-3">
        {word && <WordPicture word={word} size="md" />}
        <p className="text-[22px] leading-loose font-extrabold" data-testid="word-check-easy">
          <RubyText text={word?.easy ?? ""} />
        </p>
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
              ? "btn-primary"
              : isPicked
                ? "btn-coral"
                : "btn-ghost opacity-70";
          return (
            <button
              key={id}
              type="button"
              className={`btn ${color} min-h-14 justify-between py-0.5 text-2xl`}
              onClick={() => choose(id)}
              aria-disabled={answered}
              data-testid={`word-check-option-${id}`}
              data-state={answered ? (isAnswer ? "answer" : isPicked ? "wrong" : "") : ""}
            >
              <span className="flex-1 text-center leading-[1.8] break-keep">
                <RubyText text={w?.word ?? id} />
              </span>
              {answered && isAnswer && <IconCheck className="stamp h-7 w-7 shrink-0" />}
              {answered && isPicked && !isAnswer && (
                <IconClose className="stamp h-6 w-6 shrink-0" />
              )}
            </button>
          );
        })}
      </div>
      {answered && (
        <Verdict
          ok={ok}
          detail={ok ? t("check.okNext") : t("check.wrongNext", { word: word?.word ?? "" })}
          testid="word-check-verdict"
          next={
            <button
              type="button"
              className="btn btn-primary min-h-14 min-w-44 px-8 text-xl"
              onClick={next}
              data-testid="word-check-next"
            >
              <RubyText text={t("hud.next")} /> <span className="next-nudge">▶</span>
            </button>
          }
        />
      )}
    </div>
  );
}

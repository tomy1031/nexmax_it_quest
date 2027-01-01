import { lazy, Suspense, useState } from "react";
import { logAnswer } from "@/lib/answers";
import { JUNBI } from "@/lib/junbi/data";
import { resultOf, type GameResult, type GameStats } from "@/lib/junbi/game";
import { useJunbi } from "@/lib/junbi/store";
import { speechAudible } from "@/lib/speak";
import { t, type UiKey } from "@/lib/t";
import { EmojiPic } from "@/ui/EmojiPic";
import { GlossText } from "@/ui/GlossText";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { RubyText } from "@/ui/RubyText";
import { RomajiMemo } from "@/ui/junbi/parts";

const GamePlay = lazy(() => import("@/ui/junbi/GamePlay"));

/** 先生の 画面に 出す 1行（答えの 記録）。 */
const resultLine = (r: GameResult) =>
  t("junbi.resultLog", {
    grade: r.grade,
    acc: r.accuracy,
    speed: r.speed,
    ok: r.meaningOk,
    all: r.meaningAll,
    combo: r.maxCombo,
    score: r.score,
  });

/**
 * IT 用語の シューティング（§6）。会社の 練習の ページを 開いた 形（何も インストールしない）。
 * さいごまで 行かなくても・やめても、成績を 出して 先へ 進める。何度でも 遊べて、一番 よい 記録が 残る。
 */
export function GamePanel({ onDone }: { onDone: () => void }) {
  const [play, setPlay] = useState<null | { listenOnly: boolean; n: number }>(null);
  const [result, setResult] = useState<{ r: GameResult; listenOnly: boolean } | null>(null);
  const [memo, setMemo] = useState(false);
  const save = useJunbi((s) => s.save);
  const best = useJunbi((s) => s.best);
  const voice = speechAudible();

  const start = (listenOnly: boolean) => {
    setResult(null);
    setPlay((p) => ({ listenOnly, n: (p?.n ?? 0) + 1 }));
  };
  const end = (stats: GameStats) => {
    const r = resultOf(stats);
    const listenOnly = play?.listenOnly ?? false;
    save(r, listenOnly);
    logAnswer({
      kind: "task",
      itemId: listenOnly ? "free:junbi:listen" : "free:junbi:game",
      label: t(listenOnly ? "junbi.logListen" : "junbi.logGame"),
      answer: resultLine(r),
      result: "ok",
    });
    setResult({ r, listenOnly });
    setPlay(null);
  };

  if (play)
    return (
      <Suspense
        fallback={
          <div className="absolute inset-0 z-20 grid place-items-center bg-[#23265c]">
            <LoadingMeter />
          </div>
        }
      >
        <GamePlay key={play.n} listenOnly={play.listenOnly} onEnd={end} />
      </Suspense>
    );

  return (
    <div className="pointer-events-auto absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-[radial-gradient(circle_at_50%_20%,#6a5fc0,#3a3a86_45%,#23265c)] px-3 pt-[var(--hud-bar)] pb-3">
      {result ? (
        <Result
          {...result}
          onAgain={() => start(result.listenOnly)}
          onListen={voice && !result.listenOnly ? () => start(true) : undefined}
          onDone={onDone}
        />
      ) : (
        <div
          className="laptop pop text-ink flex max-h-[var(--panel-h)] w-full max-w-3xl flex-col overflow-hidden"
          data-testid="junbi-game-start"
        >
          {/* 社内の ページ（ブラウザの 上の 帯） */}
          <div className="flex items-center gap-2 bg-[#e6ece9] px-4 py-2">
            <span aria-hidden className="flex gap-1.5">
              {["#e58a7d", "#eec25f", "#7cc49a"].map((c) => (
                <span key={c} className="h-3 w-3 rounded-full" style={{ background: c }} />
              ))}
            </span>
            <span className="text-cocoa min-w-0 flex-1 truncate rounded-full bg-white px-4 pt-1.5 pb-1 text-sm font-bold">
              <RubyText text={t("junbi.pageName")} />
            </span>
          </div>
          <div className="pretty-scroll phone:gap-2.5 phone:pt-2 phone:px-3.5 phone:pb-3 flex min-h-0 flex-col items-center gap-4 overflow-y-auto px-5 pt-4 pb-5">
            <div className="text-center">
              <p className="phone:text-2xl text-3xl leading-[1.7] font-black text-[#3a3a86]">
                <RubyText text={t("junbi.gameTitle")} />
              </p>
              <p className="text-base leading-[1.9] font-bold">
                <GlossText text={t("junbi.gameLead")} />
              </p>
            </div>
            <ol className="grid w-full gap-2 sm:grid-cols-3">
              {(["junbi.how1", "junbi.how2", "junbi.how3"] as const).map((k, i) => (
                <li
                  key={k}
                  className="tall:phone:flex tall:phone:items-center tall:phone:gap-3 tall:phone:text-left phone:pt-1.5 phone:pb-1 phone:px-3 phone:leading-[1.75] rounded-[1.1rem] bg-[#eeecfb] px-4 pt-3 pb-2 text-center text-base leading-[1.9] font-bold"
                >
                  <EmojiPic ch={["⌨️", "💡", "🛡️"][i]!} className="text-3xl" />
                  <span className="block">
                    <GlossText text={t(k)} />
                  </span>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                className="btn btn-primary px-10 text-2xl"
                onClick={() => start(false)}
                data-testid="junbi-game-go"
              >
                <RubyText text={t("junbi.gameGo")} />
              </button>
              {voice && (
                <button
                  type="button"
                  className="btn btn-sub px-6"
                  onClick={() => start(true)}
                  data-testid="junbi-game-listen"
                >
                  <EmojiPic ch="🔊" /> <RubyText text={t("junbi.gameListen")} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-sub px-5"
                onClick={() => setMemo(true)}
                data-testid="junbi-memo-open"
              >
                <RubyText text={t("junbi.memo")} />
              </button>
            </div>
            {voice && (
              <p className="text-cocoa text-center text-sm leading-[1.8] font-bold">
                <RubyText text={t("junbi.listenHow")} />
              </p>
            )}
            <button
              type="button"
              className="btn btn-sub min-h-11 px-5 text-sm"
              onClick={onDone}
              data-testid="junbi-game-skip"
            >
              <RubyText text={t(best ? "junbi.gameFinish" : "junbi.gameLater")} />
            </button>
          </div>
          {memo && <RomajiMemo onClose={() => setMemo(false)} />}
        </div>
      )}
    </div>
  );
}

const GRADE_LOOK = {
  S: "bg-[linear-gradient(160deg,#ffe38a,#f2b632)] text-[#5a3b00]",
  A: "bg-[linear-gradient(160deg,#bff3e6,#5cc9b3)] text-[#0d4a43]",
  B: "bg-[linear-gradient(160deg,#cfe6ff,#8dbdf0)] text-[#1d436b]",
  C: "bg-[linear-gradient(160deg,#e9e2ff,#bfb0ef)] text-[#3d2f78]",
} as const;

function Result({
  r,
  listenOnly,
  onAgain,
  onListen,
  onDone,
}: {
  r: GameResult;
  listenOnly: boolean;
  onAgain: () => void;
  onListen?: () => void;
  onDone: () => void;
}) {
  const best = useJunbi((s) => (listenOnly ? s.listen : s.best));
  const mine = { who: "me", score: r.score };
  const board = [...JUNBI.game.records, mine].sort((a, b) => b.score - a.score);
  // つぎに 抜ける 記録
  const above = [...JUNBI.game.records]
    .filter((x) => x.score > r.score)
    .sort((a, b) => a.score - b.score)[0];
  const rows: [UiKey, string][] = [
    ["junbi.accuracy", `${r.accuracy}%`],
    ["junbi.speed", t("junbi.speedValue", { n: r.speed })],
    ["junbi.meaning", `${r.meaningOk} / ${r.meaningAll}`],
    ["junbi.combo", String(r.maxCombo)],
  ];
  return (
    <div
      className="pop text-ink pretty-scroll flex max-h-[var(--panel-h)] w-full max-w-3xl flex-col items-center gap-3 overflow-y-auto rounded-[var(--r-card)] bg-[#fffdf6] px-5 pt-4 pb-5 shadow-[var(--lift)]"
      data-testid="junbi-result"
      data-grade={r.grade}
      data-score={r.score}
      data-cleared={r.cleared}
    >
      <p className="text-center text-2xl leading-[1.7] font-black">
        <RubyText text={t(r.cleared ? "junbi.cleared" : "junbi.notCleared")} />
      </p>
      <div className="grid w-full gap-4 sm:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center gap-1.5">
          <span
            className={`low:h-20 low:w-20 low:text-5xl grid h-28 w-28 place-items-center rounded-full border-[6px] border-white text-7xl font-black shadow-[var(--lift)] ${GRADE_LOOK[r.grade]}`}
          >
            {r.grade}
          </span>
          <span className="text-2xl font-black">
            <RubyText text={t("junbi.points", { n: r.score.toLocaleString("en-US") })} />
          </span>
          {best && best.score > r.score && (
            <span className="text-cocoa text-sm font-bold">
              <RubyText text={t("junbi.best", { n: best.score.toLocaleString("en-US") })} />
            </span>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-2">
          {rows.map(([k, v]) => (
            <div key={k} className="rounded-[1rem] bg-[#f1ebdf] px-3 pt-2 pb-1.5 text-center">
              <dt className="text-cocoa text-sm font-extrabold">
                <RubyText text={t(k)} />
              </dt>
              <dd className="text-2xl font-black">
                <RubyText text={v} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {!listenOnly && (
        <ol className="grid w-full gap-1" data-testid="junbi-board">
          {board.map((x, i) => (
            <li
              key={x.who}
              className={`flex items-center gap-3 rounded-[0.8rem] px-4 pt-1.5 pb-1 font-bold ${x.who === "me" ? "bg-[#ffeab0] text-lg" : "bg-[#eef3f8]"}`}
            >
              <span className="w-6 text-center font-black">{i + 1}</span>
              <span className="flex-1">
                <RubyText text={t(x.who === "me" ? "talk.you" : (`speaker.${x.who}` as UiKey))} />
              </span>
              <span className="font-black">{x.score.toLocaleString("en-US")}</span>
            </li>
          ))}
        </ol>
      )}
      {!listenOnly && (
        <p className="text-center text-base leading-[1.9] font-bold">
          <RubyText
            text={
              above
                ? t("junbi.above", {
                    n: (above.score - r.score).toLocaleString("en-US"),
                    who: t(`speaker.${above.who}` as UiKey),
                  })
                : t("junbi.top")
            }
          />
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          className="btn btn-primary px-8"
          onClick={onDone}
          data-testid="junbi-result-done"
        >
          <RubyText text={t("junbi.toCert")} />
        </button>
        <button
          type="button"
          className="btn btn-sub px-6"
          onClick={onAgain}
          data-testid="junbi-result-again"
        >
          <RubyText text={t("junbi.again")} />
        </button>
        {onListen && (
          <button
            type="button"
            className="btn btn-sub px-6"
            onClick={onListen}
            data-testid="junbi-result-listen"
          >
            <EmojiPic ch="🔊" /> <RubyText text={t("junbi.gameListen")} />
          </button>
        )}
      </div>
    </div>
  );
}

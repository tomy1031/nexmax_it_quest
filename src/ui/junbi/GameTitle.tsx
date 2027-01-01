import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { JUNBI } from "@/lib/junbi/data";
import { GameSound } from "@/lib/junbi/sound";
import { useJunbi } from "@/lib/junbi/store";
import { t, type UiKey } from "@/lib/t";
import { EmojiPic } from "@/ui/EmojiPic";
import { GlossOff } from "@/ui/GlossOff";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { useKeys } from "@/ui/junbi/keys";
import { RomajiMemo } from "@/ui/junbi/parts";

const TitleSky = lazy(() => import("@/ui/junbi/TitleSky"));

/** 船が 飛んで いく 時間。 */
const LAUNCH_MS = 850;
/** 前の 画面の Enter で 始まって しまわない ように、少し 待つ。 */
const ENTER_WAIT_MS = 1200;

/**
 * シューティングの はじめの 画面（docs/design/36_パソコンの準備.md §7）。
 * うしろで 船が 飛び、題が 1字ずつ 飛んで くる。スタートで 船が 奥へ 出発して、そのまま ゲームに 入る。
 */
export function GameTitle({
  voice,
  onStart,
  onSkip,
}: {
  voice: boolean;
  onStart: (listenOnly: boolean) => void;
  onSkip: () => void;
}) {
  const [memo, setMemo] = useState(false);
  const [go, setGo] = useState(false);
  const best = useJunbi((s) => s.best);
  const sound = useRef<GameSound | null>(null);
  const openedAt = useRef(0);
  const timer = useRef(0);

  useEffect(() => {
    openedAt.current = performance.now();
    // ゲームの 本体を 先に 取って おく（出発の あと 待たない）
    void import("@/ui/junbi/GamePlay").catch(() => undefined);
    const s = new GameSound();
    sound.current = s;
    s.play();
    return () => {
      window.clearTimeout(timer.current);
      s.dispose();
    };
  }, []);

  const start = (listenOnly: boolean) => {
    if (go) return;
    setGo(true);
    sound.current?.pause();
    sound.current?.launch();
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    timer.current = window.setTimeout(() => onStart(listenOnly), calm ? 150 : LAUNCH_MS);
  };
  useKeys((k) => {
    if (k === "enter" && performance.now() - openedAt.current > ENTER_WAIT_MS) start(false);
  }, !memo);

  const [small, ...rest] = t("junbi.gameTitle").split(" ");
  const top = [...JUNBI.game.records].sort((a, b) => b.score - a.score)[0]!;
  const num = (n: number) => n.toLocaleString("en-US");

  return (
    <div
      className="st-screen pointer-events-auto absolute inset-0 z-20 overflow-hidden text-white"
      data-go={go || undefined}
      data-testid="junbi-game-start"
    >
      <Suspense fallback={null}>
        <TitleSky go={go} />
      </Suspense>
      <div aria-hidden className="st-shade absolute inset-0" />

      <div className="st-body pretty-scroll absolute inset-x-0 bottom-0 overflow-y-auto">
        <div className="st-main">
          <span className="st-page">
            <RubyText text={t("junbi.pageName")} />
          </span>
          <h2 className="st-logo">
            <span className="st-logo-small">
              <GlossOff>
                <RubyText text={small!} />
              </GlossOff>
            </span>
            <span className="st-logo-big">
              {[...rest.join(" ")].map((c, i) => (
                <span
                  key={i}
                  className="st-char"
                  data-c={c}
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  <i style={{ animationDelay: `${1200 + i * 90}ms` }}>{c}</i>
                </span>
              ))}
            </span>
            <span aria-hidden className="st-beam" />
          </h2>
          <p className="st-sub">
            <GlossText text={t("junbi.gameTitleSub")} />
          </p>

          <div className="st-menu">
            <button
              type="button"
              className="btn btn-primary st-go"
              onClick={() => start(false)}
              data-testid="junbi-game-go"
            >
              <RubyText text={t("junbi.gameGo")} />
            </button>
            <p className="st-enter">
              <RubyText text={t("junbi.gameEnter")} />
            </p>
            <div className="st-more">
              {voice && (
                <button
                  type="button"
                  className="btn btn-sub min-h-11 px-5"
                  onClick={() => start(true)}
                  data-testid="junbi-game-listen"
                >
                  <EmojiPic ch="🔊" /> <RubyText text={t("junbi.gameListen")} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-sub min-h-11 px-5"
                onClick={() => setMemo(true)}
                data-testid="junbi-memo-open"
              >
                <RubyText text={t("junbi.memo")} />
              </button>
              <button
                type="button"
                className="btn btn-sub min-h-11 px-5"
                onClick={onSkip}
                data-testid="junbi-game-skip"
              >
                <RubyText text={t(best ? "junbi.gameFinish" : "junbi.gameLater")} />
              </button>
            </div>
          </div>
        </div>

        <div className="st-score">
          <EmojiPic ch="🏆" className="text-2xl" />
          <span>
            <RubyText
              text={t("junbi.gameTop", {
                who: t(`speaker.${top.who}` as UiKey),
                n: num(top.score),
              })}
            />
          </span>
          {best && (
            <span className="text-[#ffe38a]">
              <RubyText text={t("junbi.gameMine", { n: num(best.score) })} />
            </span>
          )}
        </div>

        <div className="st-how">
          <ol>
            {(["junbi.how1", "junbi.how2", "junbi.how3"] as const).map((k, i) => (
              <li key={k}>
                <EmojiPic ch={["⌨️", "💡", "🛡️"][i]!} className="text-3xl" />
                <span>
                  <GlossText text={t(k)} />
                </span>
              </li>
            ))}
          </ol>
          {voice && (
            <p>
              <RubyText text={t("junbi.listenHow")} />
            </p>
          )}
        </div>
      </div>
      {memo && <RomajiMemo onClose={() => setMemo(false)} />}
    </div>
  );
}

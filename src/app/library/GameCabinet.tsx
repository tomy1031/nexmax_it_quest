import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GameHostContext, type GameHost } from "@/app/library/game-host";
import type { LibraryGame } from "@/app/library/games";
import { useKuukiDone } from "@/lib/library-kuuki";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { IconCheck } from "@/ui/icons";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { RubyText } from "@/ui/RubyText";

export type CabinetPhase = "closed" | "opening" | "open" | "closing";

/** やめる ボタンの テストの 名前（ゲームだけの 画面の「もどる」と 同じ。e2e が 同じ 名前で 押せる）。 */
const QUIT_TEST_ID: Record<string, string> = {
  "kuuki-yomi": "kuuki-back",
  "waterfall-quest": "library-quest-back",
};

/** ゲームごとの わくの 色。 */
const SKIN: Record<string, { marquee: string; frame: string; glow: string }> = {
  "kuuki-yomi": {
    marquee: "linear-gradient(90deg, #d93a3a, #ff6f61 55%, #ff8a7a)",
    frame: "linear-gradient(180deg, #fff7f4, #f3dcd6)",
    glow: "rgba(255, 120, 120, 0.55)",
  },
  "waterfall-quest": {
    marquee: "linear-gradient(180deg, #24358a, #0d1440)",
    frame: "linear-gradient(180deg, #33449a, #1b2560)",
    glow: "rgba(120, 170, 255, 0.6)",
  },
};

/**
 * ゲーム機の わく（docs/design/11_ネクストメイクライブラリ.md §9「ゲームの中のゲーム」）。
 * カメラが ゲーム機の 画面に 寄った あと、その 上に 重ねて 出す。上に 光る 看板（ゲームの 名前）、
 * まん中に 画面（角の まるい ブラウン管の ふち・光）、下に 操作の 台（やめる・Esc・ヒント）。
 * まわりは うすく 暗くした 3D の 図書館が 見えるので、ゲーム機の 前に 立って いる 感じに なる。
 *
 * 大きさ（1280×720 で）: 上下 12px・左右 64px あけ、看板 46px・台 52px・ふち 12px → 画面は 約 1128×574。
 * クエストは わくの 中の 高さで 場面の 絵を 低く して 4択まで 入る（WaterfallQuest.tsx）。
 * せまい 画面（幅 760px 未満・高さ 560px 未満）は ほぼ 全部を 画面に し、わくを 細く する。
 */
export function GameCabinet({
  game,
  phase,
  onQuit,
}: {
  game: LibraryGame;
  phase: CabinetPhase;
  onQuit: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [confirm, setConfirm] = useState(false);
  const skin = SKIN[game.id] ?? SKIN["kuuki-yomi"]!;
  const Screen = game.screen;
  const host = useMemo<GameHost>(() => ({ exit: onQuit }), [onQuit]);
  const kuukiDone = useKuukiDone();

  /** 遊んで いる とちゅうか（クエストの 場面の 画面・空気読みの 場面の 画面）。 */
  const inRound = useCallback((): boolean => {
    const root = box.current;
    if (!root) return false;
    if (root.querySelector('[data-quest="play"]') && !root.querySelector('[data-quest="result"]'))
      return true;
    const frame = root.querySelector("iframe");
    try {
      return Boolean(frame?.contentDocument?.querySelector("#scr-play.on"));
    } catch {
      return false;
    }
  }, []);

  // Esc で やめる（遊んで いる とちゅうなら たしかめる）。iframe の 中の Esc は KuukiYomi が 送って くる
  useEffect(() => {
    if (phase !== "open") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // クエストの「しらべる」など、ゲームの 中の 小さい 窓が 開いて いる ときは ゲームに まかせる
      if (box.current?.querySelector('[data-quest="modal"]')) return;
      e.preventDefault();
      if (confirm) setConfirm(false);
      else if (inRound()) setConfirm(true);
      else onQuit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, confirm, inRound, onQuit]);

  // わくが 出たら キーボードを ゲームへ
  useEffect(() => {
    if (phase !== "open") return;
    const id = window.setTimeout(() => {
      const root = box.current;
      if (!root || root.contains(document.activeElement)) return;
      const target =
        root.querySelector<HTMLElement>("iframe") ??
        root.querySelector<HTMLElement>("button, select, [tabindex]");
      target?.focus();
    }, 60);
    return () => window.clearTimeout(id);
  }, [phase]);

  const visible = phase === "open";

  return (
    <div
      className={`gc-root ${visible ? "gc-in" : ""}`}
      data-testid="game-cabinet"
      data-game={game.id}
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-label={t(game.title)}
    >
      <style>{CABINET_CSS}</style>
      <div className="gc-dim" />
      <div className="gc-bezel" style={{ background: skin.frame }}>
        <div className="gc-marquee" style={{ background: skin.marquee }}>
          <span className="gc-lights" aria-hidden />
          <h2 className="gc-title">
            <RubyText text={t(game.title)} />
          </h2>
          <span className="gc-lights" aria-hidden />
        </div>
        <div
          className="gc-screen"
          style={{ boxShadow: `0 0 28px ${skin.glow}, inset 0 0 0 3px #0b0b12` }}
        >
          <div className="gc-game" ref={box}>
            {visible && (
              <GameHostContext.Provider value={host}>
                <Suspense
                  fallback={
                    <div className="grid h-full place-items-center px-4">
                      <LoadingMeter />
                    </div>
                  }
                >
                  <Screen />
                </Suspense>
              </GameHostContext.Provider>
            )}
          </div>
          <div className="gc-crt" aria-hidden />
          {confirm && (
            <div className="gc-confirm" data-testid="cabinet-confirm">
              <div className="glass-rainbow pop flex flex-col items-center gap-4 rounded-[28px] px-8 py-6">
                <p className="text-ink text-lg font-extrabold">
                  <RubyText text={t("library.cabinet.confirm")} />
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    className="btn btn-coral"
                    onClick={onQuit}
                    data-testid="cabinet-confirm-quit"
                  >
                    <BtnIcon name="close" />
                    <RubyText text={t("library.cabinet.quit")} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setConfirm(false)}
                    data-testid="cabinet-confirm-stay"
                  >
                    <BtnIcon name="play" />
                    <RubyText text={t("library.cabinet.stay")} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="gc-panel">
          <button
            type="button"
            className="gc-quit"
            onClick={onQuit}
            data-testid={QUIT_TEST_ID[game.id] ?? "cabinet-quit"}
          >
            <RubyText text={t("library.cabinet.quit")} />
          </button>
          <span className="gc-esc">
            <kbd>Esc</kbd>
          </span>
          <span className="gc-stick" aria-hidden>
            <i />
          </span>
          <span className="gc-buttons" aria-hidden>
            <i style={{ background: "#ff6464" }} />
            <i style={{ background: "#ffd84a" }} />
            <i style={{ background: "#74e886" }} />
          </span>
          <span className="gc-info">
            {game.id === "kuuki-yomi" && kuukiDone && (
              <span className="gc-badge" data-testid="kuuki-done">
                <IconCheck className="h-4 w-4" />
                <RubyText text={t("library.kuuki.done")} />
              </span>
            )}
            {game.id === "kuuki-yomi" && (
              <span className="gc-hint">
                <RubyText text={t("library.kuuki.hint")} />
              </span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

/** わくの 形（1280×720 で ゲームの 画面を 広く とる。せまい 画面は 細い わく）。 */
const CABINET_CSS = `
.gc-root { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; }
.gc-dim { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(24, 18, 46, 0.25) 40%, rgba(24, 18, 46, 0.62) 100%); opacity: 0; transition: opacity 260ms ease; }
.gc-in .gc-dim { opacity: 1; }
.gc-bezel {
  position: relative; display: flex; flex-direction: column;
  width: min(1180px, calc(100vw - 128px)); height: calc(100vh - 24px); height: calc(100dvh - 24px);
  padding: 0 12px; border-radius: 26px 26px 18px 18px;
  box-shadow: 0 18px 50px rgba(20, 10, 40, 0.45), inset 0 0 0 3px rgba(255,255,255,0.35);
  opacity: 0; transform: scale(0.94); transition: opacity 220ms ease, transform 260ms cubic-bezier(.2,.9,.3,1.2);
}
.gc-in .gc-bezel { opacity: 1; transform: none; }
.gc-marquee { flex: none; height: 46px; margin: 0 -12px 10px; border-radius: 26px 26px 10px 10px; display: flex; align-items: center; justify-content: center; gap: 18px; box-shadow: 0 0 18px rgba(255,255,255,0.35), inset 0 -3px 0 rgba(0,0,0,0.2); }
.gc-title { margin: 0; color: #fff; font-weight: 900; font-size: 1.15rem; letter-spacing: .06em; text-shadow: 0 2px 0 rgba(0,0,0,0.25); white-space: nowrap; padding-top: 4px; }
.gc-lights { width: 64px; height: 10px; background: radial-gradient(circle, #fff 0 3px, transparent 4px) 0 0 / 16px 10px repeat-x; opacity: .9; animation: gc-blink 1.2s steps(2) infinite; }
@keyframes gc-blink { 50% { opacity: .35; } }
.gc-screen { position: relative; flex: 1; min-height: 0; border-radius: 22px; background: #0b0b12; padding: 6px; }
.gc-game { position: relative; height: 100%; border-radius: 16px; overflow: hidden; background: #fff; }
.gc-crt { pointer-events: none; position: absolute; inset: 6px; border-radius: 16px; box-shadow: inset 0 0 40px rgba(0,0,0,0.35); background: repeating-linear-gradient(180deg, rgba(0,0,0,0.035) 0 1px, transparent 1px 3px); }
.gc-confirm { position: absolute; inset: 6px; border-radius: 16px; display: grid; place-items: center; background: rgba(20, 16, 40, 0.45); }
.gc-panel { flex: none; height: 52px; margin: 8px -12px 0; padding: 0 16px; border-radius: 10px 10px 18px 18px; background: linear-gradient(180deg, #3b3550, #262236); display: flex; align-items: center; gap: 14px; color: #fff; }
.gc-quit { display: inline-flex; align-items: center; gap: 6px; padding: 8px 18px 6px; border-radius: 999px; background: #ff6464; color: #fff; font-weight: 900; font-size: .95rem; box-shadow: 0 4px 0 #b83c3c; cursor: pointer; }
.gc-quit:active { transform: translateY(2px); box-shadow: 0 2px 0 #b83c3c; }
.gc-quit:focus-visible { outline: 3px solid #7ff6ff; outline-offset: 2px; }
.gc-esc kbd { font: 800 .75rem ui-monospace, monospace; padding: 3px 7px; border-radius: 6px; background: #4c4566; box-shadow: 0 2px 0 #1a1726; color: #fff; }
.gc-stick { width: 34px; height: 34px; border-radius: 50%; background: #1d1a2a; display: grid; place-items: center; }
.gc-stick i { width: 18px; height: 18px; border-radius: 50%; background: #ff6464; box-shadow: 0 3px 0 #a33; }
.gc-buttons { display: flex; gap: 8px; }
.gc-buttons i { width: 18px; height: 18px; border-radius: 50%; box-shadow: 0 3px 0 rgba(0,0,0,0.35); }
.gc-info { margin-left: auto; display: flex; align-items: center; gap: 10px; min-width: 0; }
.gc-hint { font-size: .8rem; font-weight: 800; opacity: .92; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-top: 4px; }
.gc-badge { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; background: #2f8f5b; padding: 5px 12px 3px; font-size: .8rem; font-weight: 900; white-space: nowrap; }
@media (max-width: 760px), (max-height: 560px) {
  .gc-bezel { width: 100vw; height: 100vh; height: 100dvh; padding: 0 4px; border-radius: 0; }
  .gc-marquee { height: 34px; margin: 0 -4px 4px; border-radius: 0 0 10px 10px; }
  .gc-title { font-size: .95rem; }
  .gc-lights, .gc-stick, .gc-buttons, .gc-esc { display: none; }
  .gc-screen { border-radius: 12px; padding: 3px; }
  .gc-game, .gc-crt { border-radius: 10px; }
  .gc-crt, .gc-confirm { inset: 3px; }
  .gc-panel { height: 44px; margin: 4px -4px 0; border-radius: 10px 10px 0 0; }
  .gc-hint { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .gc-bezel, .gc-dim { transition: none; }
  .gc-lights { animation: none; }
}
`;

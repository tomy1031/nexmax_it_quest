import { useEffect, useRef, useState } from "react";
import { useExitGame, useGameHost } from "@/app/library/game-host";
import { GameLoginGate } from "@/app/library/LoginGate";
import { BASE_URL } from "@/lib/env";
import { GATE_ASK_TYPE, GATE_OPEN_TYPE } from "@/lib/library-gate";
import { isKuukiDoneMessage, markKuukiDone, useKuukiDone } from "@/lib/library-kuuki";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { IconCheck } from "@/ui/icons";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/** academy から 写した ゲーム（scripts/sync_kuuki_yomi.mjs）。相対の 道なので、置き場の 頭（BASE_URL）の 下で 開ける。 */
const GAME_URL = `${BASE_URL}tools/kuuki-yomi/index.html`;

/**
 * 空気読み〜IT業界編〜（docs/design/11_ネクストメイクライブラリ.md §ゲーム: 空気読み）。
 * ゲームの 中身は academy と 同じ ものを そのまま 出す（画面・文は 変えない）。
 * ゲームだけの 画面では 上に もどる ボタンの 帯、のこりは ぜんぶ ゲーム。
 * 3D の 図書館の ゲーム機の 中（GameCabinet）では 帯を 出さない（やめる・ヒント・クリアの 印は ゲーム機の ボタンの 帯）。
 * ログインして いない 人には ゲームを 読みこまない（GameLoginGate。§9）。
 */
export default function KuukiYomi() {
  return (
    <GameLoginGate>
      <KuukiGame />
    </GameLoginGate>
  );
}

function KuukiGame() {
  const exit = useExitGame();
  const inCabinet = Boolean(useGameHost());
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const done = useKuukiDone();

  // 50の 場面を ぜんぶ 遊んだ 合図（ゲームの nexmax-bridge.js）。同じ 置き場の この iframe からだけ 受ける。
  // ゲームの 見張り（nexmax-gate.js）が「開いて いい？」と 聞いたら、ここまで 来た（見張りを 通った）ので OPEN を 返す
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const win = frame.current?.contentWindow;
      if (
        win &&
        event.source === win &&
        event.origin === window.location.origin &&
        (event.data as { type?: unknown } | null)?.type === GATE_ASK_TYPE
      ) {
        win.postMessage({ type: GATE_OPEN_TYPE }, window.location.origin);
        return;
      }
      const ok = isKuukiDoneMessage(event, {
        origin: window.location.origin,
        source: win,
      });
      if (!ok) return;
      markKuukiDone();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // 読みこみが 長い ときは「もう 一度」を 出す
  useEffect(() => {
    if (loaded) return;
    const id = window.setTimeout(() => setSlow(true), 10000);
    return () => window.clearTimeout(id);
  }, [loaded, reloadKey]);

  const onLoad = () => {
    // 先に 空の ページ（about:blank）の 読みおわりが 来る ことが ある。ゲームの ページを 読みおえた ときだけ 進める
    const doc = frame.current?.contentDocument;
    if (doc && (doc.URL === "about:blank" || doc.readyState !== "complete")) return;
    setLoaded(true);
    setSlow(false);
    // 見張りへの OPEN（聞かれる 前に 読みおえた ときの 念の ため）
    frame.current?.contentWindow?.postMessage({ type: GATE_OPEN_TYPE }, window.location.origin);
    // ゲーム機の 中では、ゲームの 中の Esc を ゲーム機（GameCabinet の「やめる」）へ わたす。
    // ゲームの 辞書（.dict）が 開いて いる ときの Esc は ゲームが 辞書を 閉じるのに 使うので わたさない
    const win = frame.current?.contentWindow;
    if (inCabinet && win) {
      win.addEventListener(
        "keydown",
        (e) => {
          if (e.key !== "Escape" || win.document.querySelector(".dict")) return;
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        },
        true,
      );
    }
    // キーボード（Enter・スペース）が すぐ ゲームに 届く ように
    const focusGame = () => {
      if (!frame.current || document.activeElement === frame.current) return;
      frame.current.focus();
      frame.current.contentWindow?.focus();
    };
    focusGame();
    // ゲーム機の わくが 出る とちゅう（3D の 図書館）だと フォーカスが 外れる ことが あるので もう 一度
    window.setTimeout(focusGame, 300);
  };

  return (
    <div className="flex h-full flex-col bg-white" data-testid="kuuki-yomi">
      {!inCabinet && (
        <header className="glass-rainbow relative z-10 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-none px-3 py-2">
          <button
            type="button"
            className="btn btn-sub px-3.5 py-1.5 text-sm"
            onClick={exit}
            data-testid="kuuki-back"
          >
            <span aria-hidden>←</span>
            <BtnIcon name="back" /> <RubyText text={t("library.kuuki.back")} />
          </button>
          <h1 className="text-ink text-lg font-extrabold sm:text-xl">
            <span aria-hidden>
              <EmojiPic ch="🎮" />{" "}
            </span>
            <RubyText text={t("library.kuuki.title")} />
          </h1>
          {done && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-[#2f8f5b] px-3 pt-1.5 pb-1 text-xs font-extrabold text-white shadow sm:text-sm"
              data-testid="kuuki-done"
            >
              <IconCheck className="h-4 w-4" />
              <RubyText text={t("library.kuuki.done")} />
            </span>
          )}
          <p className="text-ink/80 ml-auto hidden text-xs font-bold md:block">
            <RubyText text={t("library.kuuki.hint")} />
          </p>
        </header>
      )}

      <div className="relative min-h-0 flex-1">
        <iframe
          key={reloadKey}
          ref={frame}
          src={GAME_URL}
          title={t("library.kuuki.title")}
          className="absolute inset-0 h-full w-full border-0 bg-white"
          allow="fullscreen"
          onLoad={onLoad}
          data-testid="kuuki-frame"
        />
        {!loaded && (
          <div
            className="bg-pastel-page/95 absolute inset-0 grid place-items-center"
            data-testid="kuuki-loading"
          >
            <div className="glass-rainbow pop flex w-full max-w-sm flex-col items-center gap-4 rounded-[34px] px-5 py-6">
              <img src={`${BASE_URL}img/nexmax/hello.webp`} alt="" className="bob h-28 w-28" />
              <p className="text-ink text-xl font-extrabold">
                <RubyText text={t("library.kuuki.loading")} />
              </p>
              <LoadingMeter />
              {slow && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setSlow(false);
                    setReloadKey((n) => n + 1);
                  }}
                >
                  <BtnIcon name="again" /> <RubyText text={t("library.kuuki.retry")} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { BASE_URL } from "@/lib/env";
import { isKuukiDoneMessage, kuukiDone, markKuukiDone } from "@/lib/library-kuuki";
import { t } from "@/lib/t";
import { IconCheck } from "@/ui/icons";
import { RubyText } from "@/ui/RubyText";

/** academy から 写した ゲーム（scripts/sync_kuuki_yomi.mjs）。相対の 道なので、置き場の 頭（BASE_URL）の 下で 開ける。 */
const GAME_URL = `${BASE_URL}tools/kuuki-yomi/index.html`;

/**
 * 空気読み〜IT業界編〜（docs/design/11_ネクストメイクライブラリ.md §ゲーム: 空気読み）。
 * ゲームの 中身は academy と 同じ ものを そのまま 出す（画面・文は 変えない）。
 * 上に もどる ボタンの 帯、のこりは ぜんぶ ゲーム。
 */
export default function KuukiYomi() {
  const [, navigate] = useLocation();
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [done, setDone] = useState(kuukiDone);

  // 50の 場面を ぜんぶ 遊んだ 合図（ゲームの nexmax-bridge.js）。同じ 置き場の この iframe からだけ 受ける
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const ok = isKuukiDoneMessage(event, {
        origin: window.location.origin,
        source: frame.current?.contentWindow,
      });
      if (!ok) return;
      markKuukiDone();
      setDone(true);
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
    // キーボード（Enter・スペース）が すぐ ゲームに 届く ように
    frame.current?.focus();
    frame.current?.contentWindow?.focus();
  };

  return (
    <div className="flex h-full flex-col bg-white" data-testid="kuuki-yomi">
      <header className="glass-rainbow relative z-10 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-none px-3 py-2">
        <button
          type="button"
          className="btn btn-ghost px-3.5 py-1.5 text-sm"
          onClick={() => navigate("/library")}
          data-testid="kuuki-back"
        >
          <span aria-hidden>←</span>
          <RubyText text={t("library.kuuki.back")} />
        </button>
        <h1 className="text-ink text-lg font-extrabold sm:text-xl">
          <span aria-hidden>🎮 </span>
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
            <div className="glass-rainbow pop flex flex-col items-center gap-4 rounded-[34px] px-10 py-8">
              <img src={`${BASE_URL}img/nexmax/hello.webp`} alt="" className="bob h-28 w-28" />
              <p className="text-ink text-xl font-extrabold">
                <RubyText text={t("library.kuuki.loading")} />
              </p>
              {slow && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setSlow(false);
                    setReloadKey((n) => n + 1);
                  }}
                >
                  <RubyText text={t("library.kuuki.retry")} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

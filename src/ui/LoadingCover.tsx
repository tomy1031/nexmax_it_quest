import { useProgress } from "@react-three/drei";
import { useEffect, useState } from "react";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/**
 * 3D の読みこみ中の おおい（Codex の UI の相談 1「何も表示されない時間をなくす」）。
 * 読みこみが 0.2 秒より長いときだけ出す。10 秒より長いときは「もう一度」を出す。
 * クリームの 地に、ネクマックスが ゆれて、下に「読み込み中」と 進み具合（灰色・紺の 幕に しない）。
 */
export function LoadingCover() {
  const { active, progress } = useProgress();
  const [shown, setShown] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) {
      const id = window.setTimeout(() => {
        setShown(false);
        setSlow(false);
      }, 200);
      return () => window.clearTimeout(id);
    }
    const a = window.setTimeout(() => setShown(true), 200);
    const b = window.setTimeout(() => setSlow(true), 10000);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [active]);
  if (!shown) return null;
  const pct = Math.round(progress);
  return (
    <div
      className={`bg-paper absolute inset-0 z-30 grid place-items-center overflow-hidden transition-opacity duration-200 ${active ? "opacity-100" : "opacity-0"}`}
      data-testid="loading-cover"
    >
      <LoadingBlobs />
      <div className="pop relative flex flex-col items-center gap-2">
        <LoadingMascot />
        <p className="text-ink text-2xl leading-[1.9] font-extrabold">
          <RubyText text={t("loading")} />
        </p>
        <div className="flex items-center gap-3">
          <div
            className="border-line bg-paper-3 h-5 w-[280px] overflow-hidden rounded-full border-2 shadow-[inset_0_2px_3px_rgb(var(--shadow-rgb)/0.1)]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <div
              className="bg-leaf-btn h-full rounded-full shadow-[inset_0_2px_0_rgb(255_255_255/0.35)] transition-[width] duration-200"
              style={{ width: `${Math.max(6, pct)}%` }}
            />
          </div>
          <span className="text-cocoa w-12 text-lg font-extrabold tabular-nums">{pct}%</span>
        </div>
        {slow && (
          <button
            type="button"
            className="btn btn-primary mt-3 min-h-12 px-6 text-lg"
            onClick={() => window.location.reload()}
          >
            <RubyText text={t("loading.retry")} />
          </button>
        )}
      </div>
    </div>
  );
}

/** 読みこみ中の 地の 飾り（桜色・若葉色の 丸い ぼかし）。 */
function LoadingBlobs() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="bg-sakura/40 absolute -top-24 -left-24 h-96 w-96 rounded-full blur-3xl" />
      <span className="bg-leaf/15 absolute -right-28 -bottom-28 h-[26rem] w-[26rem] rounded-full blur-3xl" />
      <span className="bg-sun/20 absolute top-1/3 -right-20 h-64 w-64 rounded-full blur-3xl" />
    </div>
  );
}

/** ゆれる ネクマックス（今ある絵）。うしろに 空色の まる、足もとに やわらかい かげ。 */
function LoadingMascot() {
  return (
    <div className="relative grid h-44 w-44 place-items-center">
      <span
        aria-hidden
        className="bg-sky-soft absolute inset-2 rounded-full border-4 border-white shadow-[0_6px_14px_rgb(var(--shadow-rgb)/0.12)]"
      />
      <img
        src={`${BASE}img/nexmax/hello.webp`}
        alt=""
        className="bob relative h-40 w-40 drop-shadow-[0_6px_8px_rgba(74,52,38,0.16)]"
        draggable={false}
      />
    </div>
  );
}

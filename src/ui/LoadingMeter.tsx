import { useEffect, useState } from "react";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { loadingPlace } from "@/ui/loading-place";
import { RubyText } from "@/ui/RubyText";

type MeterProps = { progress?: number };

/** 全体の量が分からない間は、0% や 100% で止めず、短い帯を行き来させる。 */
export function LoadingMeter({ progress }: MeterProps) {
  const value = progress !== undefined && progress > 0 && progress < 100 ? progress : undefined;
  return (
    <span
      role="progressbar"
      aria-label={t("loading.scene")}
      aria-valuenow={value}
      data-testid="loading-meter"
      className="block h-4 w-full max-w-72 shrink-0 overflow-hidden rounded-full border-2 border-white bg-[#dfe9dc]"
    >
      <span
        className="loading-fill block h-full rounded-full bg-[#2a9f70]"
        style={value === undefined ? undefined : { width: `${value}%` }}
      />
    </span>
  );
}

/** 画面を使えるまま、切り替えと素材の読み込みを知らせる。 */
export function LoadingStrip({ progress }: MeterProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-1 z-[100] mx-auto w-[min(78vw,17rem)] rounded-full bg-[#fffaeb] p-1 shadow-[var(--lift-s)]">
      <LoadingMeter progress={progress} />
    </div>
  );
}

/**
 * ページ、本人確認、最初の 3D 表示で共通。待ち時間を足さず、準備でき次第外す。
 * ゴーグルの 窓の 中に、行き先の 景色を 見せる（絵は 届いた ときに 出る だけ。絵を 待たない）。
 */
export function LoadingScreen({ progress }: MeterProps) {
  const [slow, setSlow] = useState(false);
  const [place] = useState(loadingPlace);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 10000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="vr-loading-screen" data-testid="loading-cover">
      <div className="ui-pattern absolute inset-0 overflow-hidden" aria-hidden />
      <div className="vr-loading-frame">
        <div className="vr-loading-window" aria-hidden="true">
          <img src={`${import.meta.env.BASE_URL}img/ui/loading/${place}.webp`} alt="" />
        </div>
        <div className="vr-loading-visor" data-testid="loading-visor" aria-hidden="true" />
        <div className="vr-loading-hud">
          <p className="vr-loading-caption">
            <RubyText text={t("loading.scene")} />
          </p>
          <LoadingMeter progress={progress} />
        </div>
        {slow && (
          <button
            type="button"
            className="vr-loading-retry btn btn-primary"
            onClick={() => window.location.reload()}
          >
            <BtnIcon name="again" />
            <RubyText text={t("loading.retry")} />
          </button>
        )}
      </div>
    </div>
  );
}

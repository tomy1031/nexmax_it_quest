import { useEffect, useState } from "react";
import { BASE_URL } from "@/lib/env";
import { t } from "@/lib/t";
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
      className="block h-3.5 w-full max-w-72 shrink-0 overflow-hidden rounded-full border border-[#bfd4cf] bg-[#e5eeeb] shadow-inner"
    >
      <span
        className="loading-fill block h-full rounded-full bg-[linear-gradient(90deg,#149d74,#1686c2,#9163c7)]"
        style={value === undefined ? undefined : { width: `${value}%` }}
      />
    </span>
  );
}

/** 画面を使えるまま、切り替えと素材の読み込みを知らせる。 */
export function LoadingStrip({ progress }: MeterProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-1 z-[100] mx-auto w-[min(78vw,17rem)] rounded-full bg-white/95 p-1 shadow-md">
      <LoadingMeter progress={progress} />
    </div>
  );
}

/** ページ、本人確認、最初の 3D 表示で共通。待ち時間を足さず、準備でき次第外す。 */
export function LoadingScreen({ progress }: MeterProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 10000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div
      className="bg-pastel-page fixed inset-0 z-[100] grid place-items-center overflow-auto p-4"
      data-testid="loading-cover"
    >
      <div className="glass-rainbow flex w-full max-w-[364px] flex-col items-center gap-4 rounded-[34px] px-6 py-6">
        <img
          src={`${BASE_URL}img/nexmax/hello.webp`}
          alt=""
          className="bob size-[min(28vh,8rem)]"
        />
        <p className="text-ink text-center text-xl font-extrabold">
          <RubyText text={t("loading.scene")} />
        </p>
        <LoadingMeter progress={progress} />
        {slow && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            <RubyText text={t("loading.retry")} />
          </button>
        )}
      </div>
    </div>
  );
}

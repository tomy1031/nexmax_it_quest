import { answerQualityAsk, useQualityAsk } from "@/lib/quality-start";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay, type PlayState } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/** セリフ・問題・カードが 出て いる 間は、画質の カードを 出さない（終わってから 出す）。 */
function busy(p: PlayState): boolean {
  return Boolean(
    p.line ||
    p.choice ||
    p.tip ||
    p.panel ||
    p.verdict ||
    p.dream ||
    p.chapterBanner ||
    p.wordPreview ||
    p.wordCheck ||
    p.wordCard ||
    p.why ||
    p.lock,
  );
}

/**
 * 「動きが おそいですか」の 小さい カード（docs/design/12_日本の3D素材.md「画質の切りかえ」）。
 * 遊んで いる 間に おそい 状態が 続いた とき（src/three/FpsWatch.tsx）、1回だけ 出す。
 * はい＝軽い 画質に する／いいえ＝この まま。どちらも あとで 設定で 変えられる。
 */
export function QualityCard() {
  const slow = useQualityAsk((s) => s.slow);
  const chosen = useSettings((s) => Boolean(s.qualityChosen));
  const normal = useSettings((s) => s.quality === "normal");
  const hidden = usePlay(busy);
  if (!slow || chosen || !normal || hidden) return null;
  return (
    <div
      className="glass-rainbow pop pointer-events-auto absolute right-4 bottom-8 z-20 flex w-[min(340px,calc(100%-2rem))] flex-col items-center gap-2 rounded-[var(--r-card)] px-5 pt-3 pb-4 text-center"
      role="dialog"
      aria-labelledby="quality-ask-title"
      data-testid="quality-ask"
    >
      <p className="text-3xl leading-none" aria-hidden="true">
        🐢 → 🐇
      </p>
      <h3 id="quality-ask-title" className="text-ink text-lg leading-snug font-extrabold">
        <RubyText text={t("quality.askTitle")} />
      </h3>
      <p className="text-ink text-base leading-[2] font-bold">
        <RubyText text={t("quality.askText")} />
      </p>
      <p className="text-cocoa/80 text-xs font-bold" lang="en">
        <RubyText text={t("quality.askEn")} />
      </p>
      <div className="flex gap-2.5 pt-1">
        <button
          type="button"
          className="btn btn-primary px-5 pt-2.5 pb-1.5 text-sm"
          onClick={() => answerQualityAsk(true)}
          data-testid="quality-ask-yes"
        >
          <BtnIcon name="rocket" />
          <RubyText text={t("quality.askYes")} />
        </button>
        <button
          type="button"
          className="btn btn-coral px-5 pt-2.5 pb-1.5 text-sm"
          onClick={() => answerQualityAsk(false)}
          data-testid="quality-ask-no"
        >
          <RubyText text={t("quality.askNo")} />
        </button>
      </div>
    </div>
  );
}

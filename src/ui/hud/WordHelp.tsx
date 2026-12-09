import { useEffect, useState } from "react";
import { findGloss } from "@/lib/gloss";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";

/**
 * 「点線の ことばは、押すと ヒントが 出ます。」の 案内（はじめて 1回だけ）。
 * セリフに 押せる ことばが はじめて 出た とき、セリフの 上に 出す。
 * ことばの カードを 開くか、セリフが 3つ 進むと 消え、もう 出さない。
 */
export function WordHelp() {
  const seen = useSettings((s) => s.wordHelpSeen ?? false);
  const line = usePlay((s) => s.line);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (seen) return;
    // 案内を 出してから 見た セリフの 数（0 は まだ 出して いない）
    let count = 0;
    const finish = () => {
      setActive(false);
      useSettings.getState().setSettings({ wordHelpSeen: true });
    };
    return usePlay.subscribe((s, prev) => {
      if (count > 0 && s.wordCard) return finish();
      if (!s.line || s.line === prev.line) return;
      if (count === 0) {
        if (findGloss(s.line.text).length === 0) return;
        count = 1;
        setActive(true);
      } else if (++count > 3) finish();
    });
  }, [seen]);

  if (seen || !active || !line) return null;
  return (
    <div className="pointer-events-none absolute bottom-[12rem] left-1/2 z-[15] -translate-x-1/2 sm:bottom-[13rem]">
      <p
        className="pop border-amber-deep bg-amber-btn relative rounded-full border-2 px-5 py-2 text-lg font-extrabold whitespace-nowrap text-white shadow-[inset_0_2px_0_rgb(255_255_255/0.25),0_4px_0_rgb(138_87_10/0.9),0_10px_18px_rgb(92_62_38/0.22)]"
        data-testid="word-help"
      >
        <span className="mr-1.5" aria-hidden>
          👆
        </span>
        <RubyText text={t("word.tapHelp")} />
        <span
          className="border-amber-deep bg-amber-btn absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2"
          aria-hidden
        />
      </p>
    </div>
  );
}

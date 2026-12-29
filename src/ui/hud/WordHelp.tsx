import { useEffect, useState } from "react";
import { findGloss } from "@/lib/gloss";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { useView } from "@/lib/viewport";
import { usePlay } from "@/stages/play-store";
import { EmojiPic } from "@/ui/EmojiPic";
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

  // スマホでは パネルや 選択肢が 画面を ほとんど 使うので、うしろに 半分 見えない ように しまう
  const { phone } = useView();
  const busy = usePlay((s) => Boolean(s.panel || s.choice || s.wordPreview || s.lock || s.tip));

  if (seen || !active || !line || (phone && busy)) return null;
  return (
    <div className="phone:inset-x-3 phone:flex phone:translate-x-0 phone:justify-center low:bottom-[9.25rem] tall:bottom-[17rem] pointer-events-none absolute bottom-[16rem] left-1/2 z-[15] -translate-x-1/2 sm:bottom-[14.5rem]">
      <p
        className="pop phone:text-[0.95rem] relative rounded-3xl bg-[#a8620c] px-5 pt-3.5 pb-2 text-lg leading-snug font-extrabold text-white shadow-lg"
        data-testid="word-help"
      >
        <span className="mr-1.5" aria-hidden>
          <EmojiPic ch="👉" />
        </span>
        <RubyText text={t("word.tapHelp")} />
        <span
          className="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 rounded-sm bg-[#a8620c]"
          aria-hidden
        />
      </p>
    </div>
  );
}

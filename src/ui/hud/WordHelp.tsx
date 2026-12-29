import { useEffect, useState } from "react";
import { findGloss } from "@/lib/gloss";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { useView, viewNow } from "@/lib/viewport";
import { usePlay } from "@/stages/play-store";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/** ほかの 物が 画面を 使って いる 間。 */
const busyWith = (s: ReturnType<typeof usePlay.getState>): boolean =>
  Boolean(s.panel || s.choice || s.wordPreview || s.lock || s.tip);

/**
 * 「点線の ことばは、押すと 絵と 意味が 出ます。」の 案内。はじめての 1回だけ（tomy さん 2026-12-28）。
 * 押せる ことばが ある セリフに はじめて なった とき、その セリフの 間だけ 出す。
 * 出した 時に「もう 見た」と 覚えるので、つぎの セリフ・つぎの ステージ・開き直した あとは 出ない。
 * ステージを 終わった ことが ある 人には、はじめから 出さない。
 * 「今日の ことば」の 予告で カードを 押したのは 数えない（セリフの 点線を まだ 見て いない）。
 */
export function WordHelp() {
  const line = usePlay((s) => s.line);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const seen = () => useSettings.getState().wordHelpSeen ?? false;
    const done = () => {
      setActive(false);
      if (!seen()) useSettings.getState().setSettings({ wordHelpSeen: true });
    };
    if (Object.values(useGame.getState().stages).some((x) => x.cleared)) done();
    if (seen()) return;
    return usePlay.subscribe((s, prev) => {
      if (s.line && s.wordCard && !prev.wordCard) return done();
      if (s.line === prev.line) return;
      if (seen()) return setActive(false);
      if (!s.line || findGloss(s.line.text).length === 0 || (viewNow().phone && busyWith(s)))
        return;
      done();
      setActive(true);
    });
  }, []);

  // スマホでは パネルや 選択肢が 画面を ほとんど 使うので、うしろに 半分 見えない ように しまう
  const { phone } = useView();
  const busy = usePlay(busyWith);

  if (!active || !line || (phone && busy)) return null;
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

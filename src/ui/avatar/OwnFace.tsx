import { useEffect, useState } from "react";
import { useGame } from "@/lib/store";
import { GameIcon } from "@/ui/GameIcon";

/**
 * ボタンに 小さく 出す、いまの 自分の 顔。着がえた 自分が、閉じた あとも 見える。
 * 画面が 落ち着いてから 1回だけ 写す（それまでと、写せない ときは ふつうの 絵）。
 */
export function OwnFace() {
  const avatar = useGame((s) => s.avatar);
  const [face, setFace] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const id = window.setTimeout(() => {
      import("@/three/portrait")
        .then((m) => m.avatarPortrait(avatar))
        .then((url) => alive && setFace(url))
        .catch(() => undefined);
    }, 1200);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [avatar]);
  if (!face) return <GameIcon name="avatar" className="h-5 w-5 translate-y-[1px]" />;
  return (
    <img
      src={face}
      alt=""
      aria-hidden
      className="-my-1.5 -ml-1 h-8 w-8 rounded-full bg-[#dff3fb] object-cover shadow-[0_0_0_2px_#fff]"
    />
  );
}

import { useState } from "react";
import { isCalm } from "@/ui/ui-skin";

/**
 * 場面が 変わる ときの 丸い 窓（見た目は app.css の .iris。transform だけ・押す ことは 止めない）。
 * 画質「かるい」・動きを 減らす 設定では 出さない。
 */
export function Iris() {
  const [show, setShow] = useState(() => !isCalm());
  if (!show) return null;
  return <div className="iris" onAnimationEnd={() => setShow(false)} aria-hidden />;
}

import { useProgress } from "@react-three/drei";
import { useState } from "react";
import { Iris } from "@/ui/Iris";
import { LoadingScreen, LoadingStrip } from "@/ui/LoadingMeter";

/**
 * 3D の最初の描画までは全面表示。あとから届く小物などは操作をふさがない。
 * 描けたら、丸い 窓が 開いて 場面が 見える（Iris。待ち時間は 足さない）。
 */
export function LoadingCover({ pending }: { pending: boolean }) {
  const { active, progress } = useProgress();
  // 待って いた 回数。待ちが おわる たびに 丸い 窓を 1回 開く
  const [wait, setWait] = useState({ pending, n: pending ? 1 : 0 });
  if (wait.pending !== pending) setWait({ pending, n: wait.n + (pending ? 1 : 0) });
  if (pending) return <LoadingScreen progress={active ? progress : undefined} />;
  return (
    <>
      {wait.n > 0 && <Iris key={wait.n} />}
      {active && <LoadingStrip progress={progress} />}
    </>
  );
}

import { useProgress } from "@react-three/drei";
import { LoadingScreen, LoadingStrip } from "@/ui/LoadingMeter";

/** 3D の最初の描画までは全面表示。あとから届く小物などは操作をふさがない。 */
export function LoadingCover({ pending }: { pending: boolean }) {
  const { active, progress } = useProgress();
  if (pending) return <LoadingScreen progress={active ? progress : undefined} />;
  return active ? <LoadingStrip progress={progress} /> : null;
}

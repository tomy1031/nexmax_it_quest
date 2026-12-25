import { useEffect, useRef, type ReactNode } from "react";
import { useMiseruStage } from "@/lib/miseru-store";

/** 上の ボタンの 段（読み上げ・メニュー）の 高さ。3D の 人の 顔が ここに かからない ように する。 */
const TOP_BAR = 58;
/** 左下の「じっさいの 駅や 町と…」の 段。 */
const FOOT = 28;

/**
 * 3D の スクリーンと 顔を 見ながら 使う パネル。横に 長い 画面では 右の 列、縦に 長い 画面では 下に 出す。
 * 空いて いる 所を 3D に 伝えて、カメラが そこに スクリーンと 顔を 入れる（stages/stage2/miseru-camera.ts）。
 */
export function Dock({
  mode,
  children,
  testid = "miseru",
}: {
  mode: string;
  children: ReactNode;
  testid?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const measure = () => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const side = box.left > w * 0.2;
      useMiseruStage.setState({
        free: {
          left: 0,
          right: side ? box.left / w : 1,
          top: Math.min(0.3, TOP_BAR / h),
          bottom: side ? 1 - FOOT / h : Math.max(0.3, box.top / h),
        },
      });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(ref.current!);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return (
    <div
      ref={ref}
      className="pointer-events-auto fixed right-0 bottom-0 left-0 z-20 h-[48dvh] p-1.5 sm:top-[var(--hud-bar)] sm:left-auto sm:h-auto sm:w-[clamp(330px,37vw,480px)] sm:p-2.5"
      data-testid={testid}
      data-mode={mode}
    >
      <div className="glass-rainbow pop text-ink flex h-full flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-[2rem] px-4 pt-3.5 pb-4 [&>*]:shrink-0">
        {children}
      </div>
    </div>
  );
}

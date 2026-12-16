import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";

/**
 * Canvas 作成時はまだ空で、素材がキャッシュにあれば通信の開始・終了も起きない。
 * 描く対象と同じ Suspense の内側で、最初の描画を終えた次のフレームにだけ知らせる。
 */
export function FirstFrame({ onReady }: { onReady: () => void }) {
  const frame = useRef<number | null>(null);
  useFrame(() => {
    if (frame.current === null) frame.current = window.requestAnimationFrame(onReady);
  });
  useLayoutEffect(
    () => () => {
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
      frame.current = null;
    },
    [],
  );
  return null;
}

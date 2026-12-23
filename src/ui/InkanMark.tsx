import { useEffect, useRef } from "react";
import { drawInkan } from "@/factory/inkan";
import { ensureFont } from "@/factory/text-canvas";
import type { InkanSpec } from "@/lib/inkan";
import { t } from "@/lib/t";

/** 印鑑を 押した あと（赤い まると 名前）。size は 画面の 大きさ（px）。 */
export function InkanMark({
  spec,
  size,
  alpha = 1,
  className = "",
  testid = "inkan-mark",
}: {
  spec: InkanSpec;
  size: number;
  alpha?: number;
  className?: string;
  testid?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { text, tate } = spec;
  useEffect(() => {
    let alive = true;
    const draw = () => {
      const ctx = ref.current?.getContext("2d");
      if (!alive || !ctx) return;
      const px = ctx.canvas.width;
      ctx.clearRect(0, 0, px, px);
      if (text) drawInkan(ctx, { text, tate }, px / 2, px / 2, px / 2, { alpha });
    };
    draw();
    void ensureFont(text).then(draw);
    return () => {
      alive = false;
    };
  }, [text, tate, alpha, size]);
  return (
    <canvas
      ref={ref}
      width={size * 2}
      height={size * 2}
      style={{ width: size, height: size }}
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={t("inkan.markLabel", { name: text })}
      data-testid={testid}
      data-text={text}
      data-dir={tate ? "tate" : "yoko"}
    />
  );
}

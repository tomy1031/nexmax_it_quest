import { useEffect, useRef } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { ensureFont } from "@/factory/text-canvas";
import type { MiseruPage, MiseruSection } from "@/content/schema";
import { sectionLabel } from "@/lib/miseru";
import { useSettings } from "@/lib/store";
import {
  drawScreen,
  drawSection,
  pageFontText,
  SCREEN_H,
  SCREEN_W,
  SECTION_H,
  SECTION_W,
  sectionAt,
  type PageImages,
} from "@/ui/miseru/page-draw";
import { usePageImages } from "@/ui/miseru/use-page-images";

/** 画面（HTML）に 出す ページの 1つの 所。3D の スクリーンと 同じ 描き方。 */
export function MiseruSectionView({
  page,
  section,
  images,
  className = "",
}: {
  page: MiseruPage;
  section: MiseruSection;
  images: PageImages;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const furigana = useSettings((s) => s.furigana);
  useEffect(() => {
    let alive = true;
    const paint = () => {
      const c = ref.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      ctx.setTransform(c.width / SECTION_W, 0, 0, c.height / SECTION_H, 0, 0);
      drawSection(ctx, page, section, images);
    };
    paint();
    void ensureFont(pageFontText(page)).then(() => alive && paint());
    return () => {
      alive = false;
    };
  }, [page, section, images, furigana]);
  return (
    <canvas
      ref={ref}
      width={1400}
      height={700}
      role="img"
      aria-label={sectionLabel(section)}
      className={`block h-auto w-full ${className}`}
    />
  );
}

/** 3D の 板に 出す ページ（会議室の スクリーン・会社の かべの 画面）。 */
export function MiseruScreen3D({
  page,
  view,
  mark,
  width,
  position,
  onPick,
}: {
  page: MiseruPage;
  view: MiseruSection;
  mark?: MiseruSection | null;
  width: number;
  position?: [number, number, number];
  onPick?: (section: MiseruSection) => void;
}) {
  const images = usePageImages();
  const height = (width * SCREEN_H) / SCREEN_W;
  return (
    <CanvasPanel
      width={width}
      height={height}
      ppm={1500 / width}
      emissive
      position={position}
      deps={[page, view, mark, images]}
      fontText={pageFontText(page)}
      draw={(ctx, w, h) => drawScreen(ctx, w, h, page, images, { view, mark })}
      onPick={
        onPick
          ? (x, y) =>
              onPick(sectionAt(x, y, 1500, Math.round((1500 * SCREEN_H) / SCREEN_W), page, view))
          : undefined
      }
    />
  );
}

import { useEffect, useState } from "react";
import { loadPageImages, type PageImages } from "@/ui/miseru/page-draw";

const NONE: PageImages = new Map();

/** ページの 写真（読めたら 描きなおす。読めなくても 字は 出る）。 */
export function usePageImages(): PageImages {
  const [images, setImages] = useState(NONE);
  useEffect(() => {
    let alive = true;
    void loadPageImages().then((got) => alive && setImages(got));
    return () => {
      alive = false;
    };
  }, []);
  return images;
}

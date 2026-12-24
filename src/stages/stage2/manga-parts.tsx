import { usePlay } from "@/stages/play-store";
import { MangaBook, useMangaFx } from "@/stages/manga-book";
import { DeskRisa } from "@/stages/stage2/keihi-parts";
import { MANGA_BOOK, MANGA_RISA } from "@/stages/stage2/manga-shots";

/** 先輩が 貸して くれる まんが（オフィス）。りささんが 自分の 席の 横に 来て、机に 本を 置く。 */
export function OfficeManga() {
  const manga = useMangaFx();
  const sectionId = usePlay((s) => s.sectionId);
  if (!manga) return null;
  return (
    <group key={sectionId}>
      <DeskRisa at={MANGA_RISA} />
      <MangaBook manga={manga} at={MANGA_BOOK} />
    </group>
  );
}

import { Suspense, useMemo } from "react";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby } from "@/factory/text-canvas";
import { ContactShadow } from "@/factory/wood-texture";
import type { MiseruPage, MiseruSection } from "@/content/schema";
import { MISERU } from "@/lib/miseru";
import { myWallPage, useMiseru, useMiseruStage } from "@/lib/miseru-store";
import { sceneDay } from "@/lib/season";
import { DEFAULT_AVATAR, useGame, type AvatarConfig } from "@/lib/store";
import { usePlay } from "@/stages/play-store";
import { useHintSpots } from "@/stages/stage2/miseru-state";
import {
  MINE_AT,
  OKUDA_AT,
  OKUDA_PAGE_AT,
  PANEL_H,
  PANEL_TITLE,
  PANEL_W,
  useMiseruWallCamera,
} from "@/stages/stage2/miseru-wall";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import type { V3 } from "@/three/layout";
import { drawSection, pageFontText, SECTION_W } from "@/ui/miseru/page-draw";
import { usePageImages } from "@/ui/miseru/use-page-images";

/** 会社の ふだんの 奥田さん。 */
export const OKUDA: AvatarConfig = {
  ...DEFAULT_AVATAR,
  ...(charactersJson.characters as unknown as { id: string; look: AvatarConfig }[]).find(
    (c) => c.id === "okuda",
  )!.look,
  bag: false,
};

/** かべの 1まい: 上に だれの ページか、下に ページの 1つの 所。 */
function PagePanel({
  at,
  title,
  page,
  view,
  mark = false,
  scale = 1,
}: {
  at: V3;
  title: string;
  page: MiseruPage;
  view: MiseruSection;
  mark?: boolean;
  scale?: number;
}) {
  const images = usePageImages();
  const w = PANEL_W * scale;
  const h = PANEL_H * scale;
  return (
    <group position={at}>
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[w + 0.06, h + 0.06, 0.05]} />
        <meshStandardMaterial color="#2a3138" />
      </mesh>
      <CanvasPanel
        width={w}
        height={h}
        ppm={1200 / w}
        emissive
        position={[0, 0, 0.002]}
        deps={[page, view, mark, images, title]}
        fontText={title + pageFontText(page)}
        draw={(ctx, W, H) => {
          const band = (H * PANEL_TITLE) / PANEL_H;
          ctx.fillStyle = "#1d3b30";
          ctx.fillRect(0, 0, W, band);
          drawRuby(ctx, title, W * 0.02, band * 0.85, { size: band * 0.46, color: "#ffffff" });
          ctx.save();
          ctx.translate(0, band);
          ctx.scale(W / SECTION_W, W / SECTION_W);
          drawSection(ctx, page, view, images);
          ctx.restore();
          if (mark) {
            ctx.strokeStyle = "#f0a020";
            ctx.lineWidth = H * 0.022;
            ctx.strokeRect(H * 0.011, band + H * 0.011, W - H * 0.022, H - band - H * 0.022);
          }
        }}
      />
    </group>
  );
}

const SPOTS: Record<string, V3> = {
  "miseru-mine": [MINE_AT[0] - PANEL_W / 2 + 0.12, MINE_AT[1] + 0.2, MINE_AT[2] + 0.2],
  "miseru-okuda": [
    OKUDA_PAGE_AT[0] - PANEL_W / 2 + 0.12,
    OKUDA_PAGE_AT[1] + 0.2,
    OKUDA_PAGE_AT[2] + 0.2,
  ],
};

/** 第3章: 同じ メモから できた 2つの ページと、奥田さん。 */
export function MiseruWall() {
  const nickname = useGame((s) => s.profile.nickname);
  const page = useMiseru((s) => s.page);
  const picked = useMiseruStage((s) => s.picked);
  const asked = useMiseruStage((s) => s.asked);
  const talking = useMiseruStage((s) => s.talking === "okuda");
  const line = usePlay((s) => s.line);
  const waiting = usePlay((s) => s.waitingFor === "click:okuda");
  const okudaPage = useMemo(() => MISERU.okuda.page as MiseruPage, []);
  useMiseruWallCamera();
  useHintSpots(SPOTS);
  const [x, , z] = OKUDA_AT.pos;
  return (
    <>
      <PagePanel
        at={MINE_AT}
        title={MISERU.ui.mine.replace("%name%", nickname)}
        page={page}
        view={picked}
        mark={asked === picked}
      />
      <PagePanel at={OKUDA_PAGE_AT} title={MISERU.ui.okuda} page={okudaPage} view={picked} />
      <Interactable id="okuda" approach={[x, z + 0.95]} marker={[x, 1.65, z]} disabled={!waiting}>
        <group position={OKUDA_AT.pos} rotation={[0, OKUDA_AT.yaw, 0]}>
          <ContactShadow position={[0, 0]} size={[0.82, 0.54]} opacity={0.52} />
          <Suspense fallback={null}>
            <Chibi
              config={OKUDA}
              motion={talking || line?.who === "okuda" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
        </group>
      </Interactable>
    </>
  );
}

/** この 日より あとの 会社の かべに 出す、自分の Aobaの ページ（最後まで 終えた 学生だけ）。 */
const SHOWN_AFTER = "06-22";
export function MiseruKeepsake() {
  const wall = useMiseru(myWallPage);
  if (!wall || sceneDay() <= SHOWN_AFTER) return null;
  return (
    <PagePanel
      at={[-4.7, 2.42, -4.9]}
      title={MISERU.ui.wallTitle}
      page={wall}
      view="top"
      scale={0.6}
    />
  );
}

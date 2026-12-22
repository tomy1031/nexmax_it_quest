import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { ShotDef } from "@/app/shots";
import { DEFAULT_AVATAR } from "@/lib/store";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import { faceAtlasReady, type AvatarLook } from "@/three/face-parts";

/**
 * アバターを 確かめる 撮影台（開発用）。URL の items に 見た目を 並べて、好きな 角度で まとめて 見る。
 * /factory?shot=avatar-check&items=[{"p":{"hairStyle":"bob"},"yaw":0.8,"expr":"happy"}]&cols=6&view=face
 * 顔・髪・ぼうし・めがねを 直した ときは、ここで 正面・斜め・横・後ろを 見て、はだの 突き抜けと すきまを 確かめる。
 *
 * 着がえの 画面の カードの 絵（public/img/avatar/）も、この 撮影台で 作る（npm run shots:avatar）。
 */
export interface AvatarCheckItem {
  p: Partial<AvatarLook>;
  yaw?: number;
  expr?: Expression;
  motion?: ChibiMotion;
}

const VIEWS = {
  /** 顔だけ・全身・くつ。cell は 1人分の はばと 高さ（m）。y は まん中の 高さ。 */
  face: { w: 0.78, h: 0.8, y: 0.9 },
  full: { w: 0.86, h: 1.42, y: 0.6 },
  feet: { w: 0.4, h: 0.4, y: 0.14 },
} as const;

const query = () => new URLSearchParams(typeof location === "undefined" ? "" : location.search);

/** あかりは 着がえの 画面（AvatarPanel）と 同じに する。 */
export function StudioLights() {
  return (
    <>
      <hemisphereLight args={["#fffaff", "#ffdfcc", 1.38]} />
      <directionalLight position={[-3, 3.8, 3.8]} intensity={2.05} color="#fffcf5" />
      <directionalLight position={[3, 1.6, -2.4]} intensity={1.15} color="#e8f8ff" />
    </>
  );
}

/** 顔の 絵が そろって 数こま 描いたら、写して よい 合図（window.__avatarReady）を 出す。 */
function ReadySoon() {
  const n = useRef(0);
  useFrame(() => {
    if (faceAtlasReady()) n.current += 1;
    if (n.current === 5) (window as unknown as { __avatarReady?: boolean }).__avatarReady = true;
  });
  return null;
}

function CheckGrid() {
  const q = query();
  const items = JSON.parse(q.get("items") ?? "[{}]") as AvatarCheckItem[];
  // cell=はば,高さ,まん中の 高さ（m）で、好きな 所を 切りとれる（scripts/avatar_thumbs.mjs が 使う）
  const cell = q.get("cell")?.split(",").map(Number);
  const v = cell
    ? { w: cell[0]!, h: cell[1]!, y: cell[2]! }
    : (VIEWS[(q.get("view") as keyof typeof VIEWS) ?? "face"] ?? VIEWS.face);
  const cols = Number(q.get("cols") ?? 6);
  const rows = Math.ceil(items.length / cols);
  return (
    <>
      <StudioLights />
      <ReadySoon />
      {items.map((it, i) => (
        <group
          key={i}
          position={[
            ((i % cols) - (cols - 1) / 2) * v.w,
            ((rows - 1) / 2 - Math.floor(i / cols)) * v.h - v.y,
            0,
          ]}
          rotation={[0, it.yaw ?? 0, 0]}
        >
          <Chibi
            config={{ ...DEFAULT_AVATAR, outfit: "casual", ...it.p }}
            expression={it.expr}
            motion={it.motion}
            phase={-100}
            shadow={q.get("shadow") === "1"}
          />
        </group>
      ))}
    </>
  );
}

export const AVATAR_SHOTS: Record<string, ShotDef> = {
  "avatar-check": {
    // 1ます 1ます を 正面から 見た 形に 近づける ため、遠くから 細い 画角で 撮る（画角は zoom で 変える）
    camera: { pos: [0, 0, 24], look: [0, 0, 0], fov: Number(query().get("fov") ?? 8) },
    bg: query().get("bg") === "none" ? undefined : (query().get("bg") ?? "#bfe3f7"),
    scene: () => <CheckGrid />,
  },
};

import { useTexture } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { SRGBColorSpace } from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { ListeningBoard3D } from "@/factory/ListeningBoard3D";
import { useListeningStage } from "@/lib/listening/stage-store";
import { LISTEN_SPOTS, listenBoard } from "@/stages/listen-spots";
import { useLayout } from "@/three/layout";

const BASE = import.meta.env.BASE_URL;
/** 板の 横 ÷ 高さ。 */
const ASPECT = 2.1;

/**
 * 聞く 練習の 板（3D）。大きな 画面の 無い 場面（駅・店・病院・机の 前 など）で、いまの 文の 虫食いを
 * 場面の 中に 立てる（必ず守るルール10）。置き場は src/stages/listen-spots.ts。
 * 3D に いない 人（社長の ビデオ・留守番電話・放送）は、板の 左に 顔の 絵か しるしを 出す。
 */
export function ListeningStand() {
  const id = useListeningStage((s) => s.id);
  const speaking = useListeningStage((s) => s.speaking);
  const shots = useLayout((s) => s.shots);
  const at = useMemo(() => (id ? listenBoard(id, shots) : null), [id, shots]);
  if (!id || !at) return null;
  const h = at.height;
  const w = h * ASPECT;
  const pad = h * 0.05;
  const face = LISTEN_SPOTS[id]?.face;
  const faceW = h * 0.62;
  return (
    <group position={at.pos} rotation={[0, at.yaw, 0]}>
      <mesh position={[0, 0, -h * 0.05]}>
        <boxGeometry args={[w + pad * 2, h + pad * 2, h * 0.08]} />
        <meshBasicMaterial color="#2a2f38" />
      </mesh>
      <ListeningBoard3D width={w} height={h} />
      {/* 床まで の 足（立て看板の 形） */}
      <mesh position={[0, -(h / 2 + (at.pos[1] - h / 2) / 2), -h * 0.06]}>
        <boxGeometry args={[h * 0.06, Math.max(0.01, at.pos[1] - h / 2), h * 0.05]} />
        <meshBasicMaterial color="#2a2f38" />
      </mesh>
      {face && (
        <group position={[-(w / 2 + pad * 2 + faceW / 2), h / 2 - faceW / 2, 0]}>
          <mesh position={[0, 0, -h * 0.05]}>
            <boxGeometry args={[faceW + pad, faceW + pad, h * 0.08]} />
            <meshBasicMaterial color={speaking ? "#e07a3e" : "#2a2f38"} />
          </mesh>
          <CanvasPanel
            width={faceW}
            height={faceW}
            ppm={400}
            emissive
            deps={[id]}
            draw={(ctx, cw, ch) => {
              ctx.fillStyle = "#fff6e3";
              ctx.fillRect(0, 0, cw, ch);
              if ("icon" in face) {
                ctx.font = `${ch * 0.62}px sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(face.icon, cw / 2, ch * 0.54);
              }
            }}
          />
          {"image" in face && <FaceImage src={`${BASE}${face.image}`} size={faceW} />}
        </group>
      )}
    </group>
  );
}

/** 人の 絵（上半身の 絵の 上の 方＝顔を 出す）。 */
function FaceImage({ src, size }: { src: string; size: number }) {
  const texture = useTexture(src);
  const view = useMemo(() => {
    const t = texture.clone();
    const img = t.image as { width: number; height: number };
    const k = Math.min(1, img.width / img.height);
    t.repeat.set(1, k);
    t.offset.set(0, 1 - k);
    t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [texture]);
  useEffect(() => () => view.dispose(), [view]);
  return (
    <mesh position={[0, 0, 0.004]}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={view} transparent toneMapped={false} />
    </mesh>
  );
}

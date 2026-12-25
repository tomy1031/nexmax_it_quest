import { RenderTexture } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { UCHIAWASE } from "@/lib/yoyaku";
import { mine, useYoyaku, useZoom, type ZoomFace, type ZoomWho } from "@/lib/yoyaku-store";
import { useMiseruStage } from "@/lib/miseru-store";
import { lookOf } from "@/stages/stage2/compe-parts";
import { fitShot } from "@/stages/stage2/miseru-camera";
import {
  lineFree,
  MISERU_BOARD_H,
  MISERU_BOARD_POS,
  MISERU_BOARD_W,
  SCREEN,
  useHintSpots,
} from "@/stages/stage2/miseru-state";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import { useLayout } from "@/three/layout";
import { drawPage, PAGE_FONT, PAGE_H, PAGE_W, pageScreen, spotAt } from "@/ui/yoyaku/page-draw";

/**
 * 会議室A の スクリーンに 出る Zoomの 画面（docs/design/28_予約のページ.md §4。ステージ aoba-uchiawase・aoba-kokai）。
 * 左 = 山本社長（本社）と 小川店長（青山の 店）の 顔。右 = 予約の ページ。
 * 質問して いる 間は、ページの 空いて いる 所を 3D でも 押せる（画面の ボタンと 同じ）。
 */

const W = MISERU_BOARD_W;
const H = MISERU_BOARD_H;
const GAP = 0.03;
const PAGE_PW = ((H - GAP * 2) * PAGE_W) / PAGE_H;
const TILE_W = W - PAGE_PW - GAP * 3;
const TILE_H = (H - GAP * 3) / 2;
const NAME_H = 0.2;
const PAGE_X = W / 2 - GAP - PAGE_PW / 2;
const TILE_X = -W / 2 + GAP + TILE_W / 2;
const TILE_Y: Record<ZoomWho, number> = {
  yamamoto: (TILE_H + GAP) / 2,
  ogawa: -(TILE_H + GAP) / 2,
};
const WHO: readonly ZoomWho[] = ["yamamoto", "ogawa"];

const LOOKS = {
  yamamoto: { ...lookOf("yamamoto"), bag: false, bagStyle: "none" as const },
  ogawa: { ...lookOf("ogawa"), bag: false, bagStyle: "none" as const },
};
const BACK: Record<ZoomWho, string> = { yamamoto: "#cfe0ec", ogawa: "#dfe9cf" };

const EXPR: Record<ZoomFace, { expr: Expression; roll: number; pitch: number }> = {
  normal: { expr: "normal", roll: 0, pitch: 0 },
  thinking: { expr: "thinking", roll: 0.16, pitch: 0 },
  happy: { expr: "happy", roll: 0, pitch: 0 },
  surprised: { expr: "surprised", roll: 0, pitch: -0.1 },
  troubled: { expr: "troubled", roll: -0.12, pitch: 0.06 },
};

/** 顔の タイルの 中（スクリーンとは 別の 小さい 部屋）。 */
function Face({ who, talking }: { who: ZoomWho; talking: boolean }) {
  const face = useZoom((s) => s.face[who]);
  const nod = useZoom((s) => s.nod[who]);
  const seen = useRef(nod);
  const until = useRef(0);
  const [nodding, setNodding] = useState(false);
  useFrame(({ clock }) => {
    if (seen.current !== nod) {
      seen.current = nod;
      until.current = clock.elapsedTime + 1.3;
      setNodding(true);
    } else if (nodding && clock.elapsedTime > until.current) setNodding(false);
  });
  const f = EXPR[face];
  return (
    <>
      <color attach="background" args={[BACK[who]]} />
      <ambientLight intensity={1.7} />
      <directionalLight position={[1.2, 2.4, 3]} intensity={1.7} />
      {who === "ogawa" ? (
        // 店の たな（抹茶の 缶）
        <group position={[0, 1.18, -0.9]}>
          <mesh>
            <boxGeometry args={[3, 0.05, 0.2]} />
            <meshStandardMaterial color="#a9794b" />
          </mesh>
          {[-0.95, -0.7, 0.7, 0.95].map((x) => (
            <mesh key={x} position={[x, 0.14, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 0.22, 14]} />
              <meshStandardMaterial color="#4f7d3f" />
            </mesh>
          ))}
        </group>
      ) : (
        // 本社の 窓
        <mesh position={[0.75, 1.05, -0.9]}>
          <planeGeometry args={[0.7, 0.8]} />
          <meshBasicMaterial color="#f3fbff" />
        </mesh>
      )}
      <Suspense fallback={null}>
        <Chibi
          config={LOOKS[who]}
          motion={nodding ? "agree" : talking ? "talking" : "idle"}
          expression={f.expr}
          gaze={{ yaw: 0, pitch: f.pitch, roll: f.roll }}
        />
      </Suspense>
    </>
  );
}

/** タイルの 中の カメラ（顔と 肩を 写す）。 */
const faceCamera = () => {
  const c = new THREE.PerspectiveCamera(26, TILE_W / (TILE_H - NAME_H), 0.1, 20);
  c.position.set(0, 1.0, 2.35);
  c.lookAt(0, 0.93, 0);
  return c;
};

function Tile({ who }: { who: ZoomWho }) {
  const line = usePlay((s) => s.line?.who === who);
  const talk = useZoom((s) => s.talking === who);
  const talking = line || talk;
  const [camera] = useState(faceCamera);
  const where = UCHIAWASE.people.find((p) => p.id === who)!.where;
  const name = `${t(`speaker.${who}`)}  ${where}`;
  const faceH = TILE_H - NAME_H;
  return (
    <group position={[TILE_X, TILE_Y[who], 0]}>
      {/* 話して いる 人の わくは 緑（色だけでは なく、名前の 前に 🔊 も 出す） */}
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[TILE_W + 0.024, TILE_H + 0.024]} />
        <meshBasicMaterial color={talking ? "#3ddc84" : "#30363f"} toneMapped={false} />
      </mesh>
      <mesh position={[0, NAME_H / 2, 0.006]}>
        <planeGeometry args={[TILE_W, faceH]} />
        <meshBasicMaterial toneMapped={false}>
          <RenderTexture attach="map" width={400} height={Math.round((400 * faceH) / TILE_W)}>
            <CameraOf camera={camera} />
            <Face who={who} talking={talking} />
          </RenderTexture>
        </meshBasicMaterial>
      </mesh>
      <CanvasPanel
        width={TILE_W}
        height={NAME_H}
        ppm={520}
        position={[0, -faceH / 2, 0.006]}
        emissive
        fontText={name}
        deps={[talking]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#20252c";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, `${talking ? "🔊 " : ""}${name}`, w / 2, h - 24, {
            size: 38,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** RenderTexture の 中の いつもの カメラに する。 */
function CameraOf({ camera }: { camera: THREE.PerspectiveCamera }) {
  const set = useThree((s) => s.set);
  useEffect(() => set({ camera }), [camera, set]);
  return null;
}

const SPOTS: Record<string, [number, number, number]> = {
  "uchiawase-page": [MISERU_BOARD_POS[0] + PAGE_X, MISERU_BOARD_POS[1] + 0.3, -3.3],
  "uchiawase-kao": [MISERU_BOARD_POS[0] + TILE_X, MISERU_BOARD_POS[1] + H / 2 - 0.1, -3.3],
};

/** スクリーンだけを、画面の 空いて いる 所に 大きく 写す（focus "uchiawase"）。 */
function useZoomCamera(): void {
  const size = useThree((s) => s.size);
  const open = usePlay((s) => s.panel?.id === "uchiawase" || s.panel?.id === "kokai");
  const dock = useMiseruStage((s) => s.free);
  useEffect(() => {
    const shot = fitShot({
      points: SCREEN,
      yaw: 0,
      pitch: -0.04,
      aspect: size.width / Math.max(1, size.height),
      free: open ? dock : lineFree(size.width, size.height),
      room: { minX: -3.8, maxX: 3.8, minZ: -3.25, maxZ: 3.3, maxY: 2.8 },
    });
    useLayout.setState((s) => ({ shots: { ...s.shots, uchiawase: shot } }));
  }, [size.width, size.height, open, dock]);
}

export function ZoomScreen() {
  useZoomCamera();
  useHintSpots(SPOTS);
  const save = useYoyaku();
  const open = useZoom((s) => s.open);
  const done = usePlay((s) => s.stageId === "aoba-kokai");
  const sumaho = useZoom((s) => s.sumaho);
  const screen = pageScreen(mine(save), { open, done, sumaho });
  return (
    <group position={MISERU_BOARD_POS}>
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[W + 0.1, H + 0.1, 0.04]} />
        <meshStandardMaterial color="#15181d" />
      </mesh>
      {WHO.map((who) => (
        <Tile key={who} who={who} />
      ))}
      <CanvasPanel
        width={PAGE_PW}
        height={H - GAP * 2}
        ppm={PAGE_W / PAGE_PW}
        position={[PAGE_X, 0, 0.006]}
        emissive
        fontText={PAGE_FONT}
        deps={[JSON.stringify(screen)]}
        draw={(ctx) => drawPage(ctx, screen)}
        onPick={
          open
            ? (x, y) => {
                const spot = spotAt(x, y, screen);
                if (spot) useZoom.setState({ pick: { spot } });
              }
            : undefined
        }
      />
    </group>
  );
}

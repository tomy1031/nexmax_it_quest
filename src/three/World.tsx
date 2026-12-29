import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useState } from "react";
import * as THREE from "three";
import { useSettings } from "@/lib/store";
import { dprRange } from "@/lib/viewport";
import { freezes3D, usePlay } from "@/stages/play-store";
import { Stage1Scene } from "@/stages/stage1/scenes";
import { isStage2Scene } from "@/stages/stage2/scene-ids";
import { Stage2Scene } from "@/stages/stage2/scenes";
import { isLifeScene } from "@/stages/life/scene-ids";
import { LifeScene } from "@/stages/life/scenes";
import { isSesScene } from "@/stages/ses/scene-ids";
import { SesScene } from "@/stages/ses/scenes";
import { isIdoScene } from "@/stages/ido/scene-ids";
import { IdoScene } from "@/stages/ido/scenes";
import { FirstFrame } from "@/three/FirstFrame";
import { isJutaScene } from "@/stages/juta/scene-ids";
import { JutaScene } from "@/stages/juta/scenes";
import { CameraRig } from "@/three/CameraRig";
import { ListeningStand } from "@/three/ListeningStand";
import { FpsWatch } from "@/three/FpsWatch";
import { ClickRing, Companion, HintMarker, ObjectiveMarker } from "@/three/helpers";
import { Player } from "@/three/Player";
import { SceneLook } from "@/three/SceneLook";
import { SceneShadows } from "@/three/SceneShadows";
import { coverMyFace } from "@/three/my-face";
import { cameraRest } from "@/three/player";

/** パネルが 開いてから、カメラが 止まらなくても うしろの 3D を 止める までの 時間。 */
const FREEZE_MAX_MS = 8000;

/**
 * 3D の画面（1つの Canvas を使い回し、場面だけを入れかえる）。
 * 光の色調補正はかけない（polyfork の色は補正なしで作られている。補正をかけると暗くにごる）。
 * 「かるい」設定では解像度を下げる。
 */
export function World({
  pendingFrame,
  onReady,
}: {
  pendingFrame: string | null;
  onReady: (key: string) => void;
}) {
  const scene = usePlay((s) => s.scene);
  useEffect(() => {
    coverMyFace(pendingFrame !== null);
    return () => coverMyFace(false);
  }, [pendingFrame]);
  const sceneKey = usePlay((s) => s.sceneKey);
  const quality = useSettings((s) => s.quality);
  // 暗い 幕の パネル・「この 場面の ことば」・豆知識の カードの 間は、うしろの 3D を 毎こま 描かない（止まった 絵の まま。play-store の freezes3D）。
  // 開いて すぐは カメラが アップへ 動いて いる ので、止まる まで（cameraRest。長くても FREEZE_MAX_MS）は 描く
  const covered = usePlay(freezes3D);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!covered) return;
    const start = performance.now();
    const id = window.setInterval(() => {
      if (cameraRest.settled || performance.now() - start > FREEZE_MAX_MS) setSettled(true);
    }, 250);
    return () => {
      window.clearInterval(id);
      setSettled(false);
    };
  }, [covered]);
  const frozen = covered && settled;

  return (
    <Canvas
      className="!absolute inset-0"
      frameloop={frozen ? "demand" : "always"}
      dpr={dprRange(quality, window.innerWidth, window.innerHeight)}
      // 指で なぞると 見回せる（ブラウザの 画面の 動きに とられない）
      style={{ touchAction: "none" }}
      // かげは SceneShadows が 決めた ときだけ 描く（画質「軽い」では 出さない）
      shadows={quality === "low" ? false : "percentage"}
      gl={{
        antialias: quality !== "low",
        toneMapping: THREE.NoToneMapping,
        preserveDrawingBuffer: true,
      }}
      camera={{ fov: 55, near: 0.05, far: 300, position: [0, 2, 5] }}
      data-testid="world"
    >
      <Suspense fallback={null}>
        {scene &&
          (isLifeScene(scene) ? (
            <LifeScene key={sceneKey} id={scene} />
          ) : isStage2Scene(scene) ? (
            <Stage2Scene key={sceneKey} id={scene} />
          ) : isSesScene(scene) ? (
            <SesScene key={sceneKey} id={scene} />
          ) : isIdoScene(scene) ? (
            <IdoScene key={sceneKey} id={scene} />
          ) : isJutaScene(scene) ? (
            <JutaScene key={sceneKey} id={scene} />
          ) : (
            <Stage1Scene key={sceneKey} id={scene} />
          ))}
        <SceneShadows key={`shadow-${sceneKey}`} />
        <SceneLook key={`look-${sceneKey}`} />
        <Player />
        <Suspense fallback={null}>
          <ListeningStand />
        </Suspense>
        <Companion />
        {pendingFrame && <FirstFrame key={pendingFrame} onReady={() => onReady(pendingFrame)} />}
      </Suspense>
      <ObjectiveMarker />
      <HintMarker />
      <ClickRing />
      <CameraRig />
      <FpsWatch />
    </Canvas>
  );
}

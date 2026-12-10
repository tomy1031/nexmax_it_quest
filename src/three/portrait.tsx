import { createRoot, extend, useThree } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import * as THREE from "three";
import type { AvatarConfig } from "@/lib/store";
import { Chibi } from "@/three/Chibi";
import { faceAtlasReady, loadFaceAtlas } from "@/three/face-parts";
import { paintPhotoFace } from "@/three/photo-face";

/**
 * アバターの 顔の 絵（2D の アイコン用。チャットの 自分の アイコン・修了証・設定の 見本）。
 * 3D の ちびキャラを 見えない キャンバスで 1回だけ 写して PNG に する（髪・ぼうし・めがねも そのまま）。
 * 同じ 見た目は 1回だけ 作り、写したら 3D の 道具（WebGL）は すぐ すてる。
 */

// <Canvas> を 使わずに 写すので、three の 部品（<mesh> など）を 自分で 登録する
extend(THREE as unknown as Parameters<typeof extend>[0]);

const SIZE = 256;
const cache = new Map<string, Promise<string>>();
/** 写すのは 1つずつ（WebGL を 同時に たくさん 作らない）。 */
let queue: Promise<unknown> = Promise.resolve();

/**
 * photo を 渡すと「写真の 顔」の ちびキャラを 写す（設定の 見本で、3D で どう 見えるかを 見せる）。
 * photo は 端末の 中の 写真の URL（blob:）。絵は この 端末の 中だけで 使う。
 */
export function avatarPortrait(cfg: AvatarConfig, photo?: string | null): Promise<string> {
  // 身長で 顔の 大きさが 変わらない ように、写す ときは 同じ 身長に する
  const look: AvatarConfig = { ...cfg, height: 168 };
  const key = JSON.stringify(look) + (photo ?? "");
  const hit = cache.get(key);
  if (hit) return hit;
  const job = queue.then(() => shoot(look, photo ?? null));
  queue = job.catch(() => undefined);
  cache.set(key, job);
  job.catch(() => cache.delete(key));
  return job;
}

async function shoot(cfg: AvatarConfig, photo: string | null): Promise<string> {
  await loadFaceAtlas().catch(() => undefined);
  let photoTex: THREE.Texture | null = null;
  if (photo) {
    const img = new Image();
    img.src = photo;
    await img.decode();
    photoTex = new THREE.CanvasTexture(
      paintPhotoFace(img, img.naturalWidth, img.naturalHeight, 512),
    );
    photoTex.colorSpace = THREE.SRGBColorSpace;
  }
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const root = createRoot(canvas);
  try {
    await root.configure({
      gl: { alpha: true, antialias: true, preserveDrawingBuffer: true },
      flat: true,
      frameloop: "never",
      dpr: 1,
      size: { width: SIZE, height: SIZE, top: 0, left: 0 },
      camera: { fov: 30, position: [0, 0.98, 1.42], near: 0.05, far: 10 },
    });
    return await new Promise<string>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("portrait timeout")), 20000);
      root.render(
        <>
          <hemisphereLight args={["#fffdf7", "#ffe4d4", 1.7]} />
          <directionalLight position={[1.6, 3, 3.4]} intensity={1.35} color="#fffcf5" />
          <directionalLight position={[-2.4, 2.2, -1.8]} intensity={0.5} color="#ffd6e6" />
          <Suspense fallback={null}>
            <Chibi config={cfg} photoFace={photoTex} probe={false} />
            <Snap
              onShot={(url) => {
                window.clearTimeout(timer);
                resolve(url);
              }}
            />
          </Suspense>
        </>,
      );
    });
  } finally {
    root.unmount();
    photoTex?.dispose();
  }
}

/** Chibi が 読みこめたら（Suspense が とけたら）1枚 写す。 */
function Snap({ onShot }: { onShot: (url: string) => void }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let alive = true;
    // 顔の パーツの 絵が そろってから（そろうと 顔の 絵が かき直される）
    const go = () => {
      if (!alive) return;
      if (!faceAtlasReady()) {
        window.setTimeout(go, 50);
        return;
      }
      camera.lookAt(new THREE.Vector3(0, 0.9, 0));
      camera.updateMatrixWorld();
      gl.render(scene, camera);
      onShot(gl.domElement.toDataURL("image/png"));
    };
    // 1こま 待つ（部品が 置かれてから）
    const id = window.requestAnimationFrame(go);
    return () => {
      alive = false;
      window.cancelAnimationFrame(id);
    };
  }, [gl, scene, camera, onShot]);
  return null;
}

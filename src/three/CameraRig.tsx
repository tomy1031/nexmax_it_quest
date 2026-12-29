import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { usePlay } from "@/stages/play-store";
import { listenShot } from "@/stages/listen-spots";
import { fitShot, liftBy, tallLens } from "@/three/fit-shot";
import { frameTime } from "@/three/frame-time";
import { useLayout } from "@/three/layout";
import { useGame } from "@/lib/store";
import { viewNow } from "@/lib/viewport";
import {
  endMyFace,
  faceLookOffset,
  findFaceShot,
  MY_FACE_FOV,
  myFace,
  myFaceOn,
} from "@/three/my-face";
import { cameraAim, cameraRest, cameraShake, cameraSnap, player } from "@/three/player";

/** カメラの左右の向き（キーで歩くときの向きにも使う）。 */
export const cameraYaw = { value: 0 };

/** 開発・テスト用: いまのカメラ（3D の位置を画面の位置に直すのに使う）。 */
export const liveCamera = { current: null as THREE.Camera | null };

/**
 * カメラ。ふだんは自分の後ろから追う。台本の focus（アップ）では決まった位置へ寄る。
 * ドラッグで向きを変えられ、変えた向きはそのまま保つ（勝手に元へ戻さない。tomy さん 2026-11-22）。
 * 歩いても、カメラの向きは勝手に回さない。向きを戻すのは、場面が変わって自分を置きなおしたときだけ。
 */
export function CameraRig() {
  const { camera, gl, scene, size } = useThree();
  const focus = usePlay((s) => s.focus);
  const look = useRef(new THREE.Vector3(0, 1.4, 0));
  const drag = useRef({ active: false, x: 0, y: 0, yawOffset: 0, pitch: 0 });
  const baseYaw = useRef(0);
  const turnKeys = useRef(new Set<string>());

  useEffect(() => {
    const el = gl.domElement;
    const down = (e: PointerEvent) => {
      endMyFace();
      drag.current.active = true;
      drag.current.x = e.clientX;
      drag.current.y = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!drag.current.active) return;
      const dx = e.clientX - drag.current.x;
      const dy = e.clientY - drag.current.y;
      drag.current.x = e.clientX;
      drag.current.y = e.clientY;
      // 決まったカメラ（家・電車の中）は少し見回せるだけ。追うカメラはぐるりと回せる
      const fixed = useLayout.getState().camera.mode === "fixed";
      const next = drag.current.yawOffset - dx * 0.006;
      drag.current.yawOffset = fixed ? THREE.MathUtils.clamp(next, -1.6, 1.6) : next;
      drag.current.pitch = THREE.MathUtils.clamp(drag.current.pitch + dy * 0.003, -0.25, 0.45);
    };
    const up = () => {
      drag.current.active = false;
    };
    // Q・E キーでもカメラを回せる（十字キーと WASD は歩くだけ。tomy さん 2026-11-22）
    const keyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const k = e.key.toLowerCase();
      if (k === "q" || k === "e") turnKeys.current.add(k);
    };
    const keyUp = (e: KeyboardEvent) => turnKeys.current.delete(e.key.toLowerCase());
    const blur = () => turnKeys.current.clear();
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", blur);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", blur);
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [gl]);

  const desired = useRef(new THREE.Vector3());
  /** 前の フレームで 足した ゆれ（次の フレームの はじめに もどす）。 */
  const shakeOff = useRef(new THREE.Vector3());
  const desiredLook = useRef(new THREE.Vector3());
  /** スマホで、下の 箱に かくれない ように 絵を 上へ ずらす 長さ（px）。to は 0.25秒ごとに 測る。 */
  const lift = useRef({ now: 0, to: 0, at: 0 });
  /** 前の フレームで 自分の 顔を 見せて いたか（切りかわる ときは なめらかに 動かさない）。 */
  const wasFace = useRef(false);

  const lastDt = useRef(0);

  useFrame(({ clock }, rawDt) => {
    const dt = frameTime(rawDt, lastDt.current);
    lastDt.current = rawDt;
    const layout = useLayout.getState();
    const cam = camera as THREE.PerspectiveCamera;
    camera.position.sub(shakeOff.current);
    shakeOff.current.set(0, 0, 0);
    liveCamera.current = camera;
    // 場面から「この向きを見せて」と頼まれたとき（例: 横断歩道を渡ったら、正面のメトロの入口）
    if (cameraAim.yaw !== null) {
      baseYaw.current = cameraAim.yaw + Math.PI;
      drag.current.yawOffset = 0;
      drag.current.pitch = 0;
      cameraAim.yaw = null;
    }
    // Q で左へ、E で右へ回す（ドラッグと同じ向き）
    const turn = (turnKeys.current.has("q") ? 1 : 0) - (turnKeys.current.has("e") ? 1 : 0);
    if (turn) {
      const next = drag.current.yawOffset + turn * dt * 1.8;
      drag.current.yawOffset =
        layout.camera.mode === "fixed" ? THREE.MathUtils.clamp(next, -1.6, 1.6) : next;
    }
    let fov = 55;
    // たてに 長い 画面で 左右を 広く 見せる（横長の 画面では fov も back も 変わらない）
    const follow = tallLens(fov, cam.aspect, 70, 1.3);
    const found = focus ? (layout.shots[focus] ?? listenShot(focus, layout.shots)) : undefined;
    const shot = found && fitShot(found, cam.aspect);
    if (shot) {
      desired.current.set(...shot.pos);
      desiredLook.current.set(...shot.look);
      fov = shot.fov ?? 45;
      // 横はばに 合わせた カメラ（fit・tall）を 持つ アップは そのまま
      if (!found.fit && !found.tall && !found.exact) {
        const lens = tallLens(fov, cam.aspect, 62, 1.12);
        fov = lens.fov;
        desired.current.sub(desiredLook.current).multiplyScalar(lens.back);
        desired.current.add(desiredLook.current);
      }
    } else if (layout.camera.mode === "fixed") {
      desired.current.set(...layout.camera.shot.pos);
      desiredLook.current.set(...layout.camera.shot.look);
      fov = tallLens(layout.camera.shot.fov ?? 55, cam.aspect, 74, 1).fov;
      // 決まったカメラでも、ドラッグで少し見回せる（はなしても、その向きのまま）
      const off = desiredLook.current.clone().sub(desired.current);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), drag.current.yawOffset * 0.5);
      desiredLook.current.copy(desired.current).add(off);
    } else {
      const yaw = baseYaw.current + drag.current.yawOffset;
      // キーで歩く向き: 上キー＝カメラから はなれる向き（yaw + π だと 外で上下左右が逆になっていた。tomy さん 2026-11-23）
      cameraYaw.value = yaw;
      const dist = (layout.camera.distance ?? 4.2) * follow.back;
      const height = (layout.camera.height ?? 2.4) + drag.current.pitch * 3;
      fov = follow.fov;
      desired.current.set(
        player.pos.x + Math.sin(yaw) * dist,
        player.pos.y + height,
        player.pos.z + Math.cos(yaw) * dist,
      );
      desiredLook.current.set(player.pos.x, player.pos.y + 0.95, player.pos.z);
    }
    if (layout.bounds) {
      const b = layout.bounds;
      desired.current.x = THREE.MathUtils.clamp(desired.current.x, b.minX, b.maxX);
      desired.current.z = THREE.MathUtils.clamp(desired.current.z, b.minZ, b.maxZ);
      desired.current.y = Math.min(desired.current.y, b.maxY);
      if (!shot && layout.camera.mode === "follow") {
        // 壁際でカメラがプレイヤーに近づいたときは、視線の先の建物・ピン（神社など）が隠れないよう注視点を前方・やや上へ伸ばす
        const yaw = baseYaw.current + drag.current.yawOffset;
        const dist = layout.camera.distance ?? 4.2;
        const actualDist = Math.hypot(
          desired.current.x - player.pos.x,
          desired.current.z - player.pos.z,
        );
        const squeeze = THREE.MathUtils.clamp(1 - actualDist / Math.max(0.5, dist), 0, 1);
        if (squeeze > 0.08) {
          const forward = squeeze * 5.2;
          desiredLook.current.set(
            player.pos.x - Math.sin(yaw) * forward,
            player.pos.y + 0.95 + squeeze * 1.45,
            player.pos.z - Math.cos(yaw) * forward,
          );
        }
      }
    }
    // 自分の 顔を 見せる 短い 時間（src/three/my-face.ts）。場面を 置きなおした こまは 位置が 決まってから
    let face = !cameraSnap.pending && myFaceOn() && !myFace.covered;
    if (face && !myFace.shot) {
      myFace.shot = findFaceShot(scene, camera, useGame.getState().avatar.height);
      if (!myFace.shot) {
        endMyFace();
        face = false;
      }
    }
    if (face && myFace.shot) {
      desired.current.copy(myFace.shot.pos);
      desiredLook.current.copy(myFace.shot.head);
      // スマホでは 正解の 札も 下に 出るので、セリフの ときと 同じに 顔を 上へ
      const play = usePlay.getState();
      desiredLook.current.y += faceLookOffset(
        play.line !== null || (viewNow().phone && play.verdict !== null),
      );
      fov = tallLens(MY_FACE_FOV, cam.aspect, 58, 1).fov;
    }
    if (face !== wasFace.current && !cameraSnap.pending) {
      camera.position.copy(desired.current);
      look.current.copy(desiredLook.current);
      cam.fov = fov;
    }
    wasFace.current = face;
    if (cameraSnap.pending) {
      // 場面が変わって自分を置きなおしたときだけ、見回した向きを戻す
      drag.current.yawOffset = 0;
      drag.current.pitch = 0;
      camera.position.copy(desired.current);
      look.current.copy(desiredLook.current);
      if (!shot && layout.camera.mode === "follow") {
        baseYaw.current = layout.camera.yaw ?? player.yaw + Math.PI;
        const yaw = baseYaw.current;
        const dist = (layout.camera.distance ?? 4.2) * follow.back;
        camera.position.set(
          player.pos.x + Math.sin(yaw) * dist,
          layout.camera.height ?? 2.4,
          player.pos.z + Math.cos(yaw) * dist,
        );
        if (layout.bounds) {
          const b = layout.bounds;
          camera.position.x = THREE.MathUtils.clamp(camera.position.x, b.minX, b.maxX);
          camera.position.z = THREE.MathUtils.clamp(camera.position.z, b.minZ, b.maxZ);
          camera.position.y = Math.min(camera.position.y, b.maxY);
        }
      }
      cameraSnap.pending = false;
    } else {
      const k = 1 - Math.exp(-dt * (shot ? 4.5 : 4.5));
      camera.position.lerp(desired.current, k);
      look.current.lerp(desiredLook.current, k);
    }
    // 地震の ゆれ（小さく。いくつかの 速さの sin を 足して、決まった 形に 見えない ように）
    if (cameraShake.amp > 0) {
      const tt = clock.elapsedTime;
      const a = cameraShake.amp;
      shakeOff.current.set(
        (Math.sin(tt * 21) + Math.sin(tt * 13.7 + 1) * 0.6) * a * 0.6,
        Math.sin(tt * 27 + 2) * a * 0.25,
        (Math.sin(tt * 17 + 0.5) + Math.sin(tt * 11.3 + 2) * 0.5) * a * 0.5,
      );
      camera.position.add(shakeOff.current);
    }
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
    const up = lift.current;
    if (clock.elapsedTime - up.at > 0.25 || clock.elapsedTime < up.at) {
      up.at = clock.elapsedTime;
      const view = viewNow();
      const box = view.phone ? document.querySelector<HTMLElement>("[data-cover]") : null;
      // 横の スマホの 選択肢は、読む 看板が 箱の 上に 全部 出る ように、上の はしまで 使う
      const top = view.shape === "low" && box?.dataset.testid === "choice" ? 12 : 48;
      up.to =
        box && !face && !found?.exact
          ? liftBy(size.height, size.height - box.getBoundingClientRect().top, top)
          : 0;
    }
    if (up.now !== up.to) {
      up.now += (up.to - up.now) * Math.min(1, dt * 6);
      if (Math.abs(up.to - up.now) < 0.5) up.now = up.to;
      if (up.now === 0) cam.clearViewOffset();
      else cam.setViewOffset(size.width, size.height, 0, up.now, size.width, size.height);
    }
    cam.updateProjectionMatrix();
    cameraRest.settled =
      camera.position.distanceTo(desired.current) < 0.03 &&
      look.current.distanceTo(desiredLook.current) < 0.03 &&
      Math.abs(fov - cam.fov) < 0.2;
    camera.lookAt(look.current);
  });

  return null;
}

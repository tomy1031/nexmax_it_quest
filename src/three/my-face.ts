import * as THREE from "three";
import { HEAD, type Expression } from "@/three/chibi";
import { useLayout } from "@/three/layout";
import { player } from "@/three/player";
import { usePlay } from "@/stages/play-store";

/**
 * 自分の 顔を 正面から 見せる 短い 時間（ふだんは いつも 後ろ姿なので。tomy さん 2026-12-22）。
 * 章の 始め・正解した とき・台本の face（show）で 使う。
 *
 * - 台本は 待たない。「つぎへ」・歩く・画面を 押す・パネルが 開く、の どれでも すぐ 終わる。
 * - カメラは 回りこまず、ぱっと 切りかわる（体の 中を 通らない・酔わない）。
 * - 顔は 画面の 下の 方に 置く（章の 札と 正解の 札は 上に 出るので、字を かくさない）。セリフが 出て いる ときは 上の 方。
 * - 前に かべや 人が いて 顔が 見えない ときは、何も しない。
 * - テスト（fast）と、動きを へらす 設定の 人には 出さない（表情だけ 変わる）。
 */
export interface FaceShot {
  pos: THREE.Vector3;
  head: THREE.Vector3;
}
export const MY_FACE_FOV = 40;
const DISTANCE = 1.75;
/** 見る 所を 頭から 上下に ずらす 長さ（m）。上を 見ると 顔は 画面の 下に、下を 見ると 上に 来る。 */
export const faceLookOffset = (talking: boolean) => (talking ? -0.24 : 0.3);

export const myFace = {
  /** 見せ終わる 時刻（performance.now）。0 なら 出して いない。 */
  until: 0,
  shot: null as FaceShot | null,
  ms: 0,
  /** 「よみこんで います」の 画面が 出て いる（その 間は 時間を 数えない）。 */
  covered: false,
};

/** 読みこみの 画面が 出た・消えた（World）。消えてから 決めた 時間だけ 見せる。 */
export function coverMyFace(covered: boolean): void {
  myFace.covered = covered;
  if (!covered && myFace.until > 0) myFace.until = performance.now() + myFace.ms;
}

/** 顔を 見せて いる 間の 場面の 様子（変わったら 終わる）。 */
const sceneOf = () => {
  const s = usePlay.getState();
  return [s.panel, s.choice, s.tip, s.wordPreview, s.wordCheck, s.focus, s.sceneKey, s.verdict];
};
let started: unknown[] = [];

export function endMyFace(): void {
  myFace.until = 0;
  myFace.shot = null;
}

/** いま 見せて いるか（場面が 変わったら 終わらせる）。 */
export function myFaceOn(now = performance.now()): boolean {
  if (myFace.until === 0) return false;
  const same = sceneOf().every((v, i) => v === started[i]);
  if ((myFace.covered || now < myFace.until) && same && !player.moving) return true;
  endMyFace();
  return false;
}

/**
 * 顔を 見せる。force は 台本が はっきり たのんだ とき（アップの 間でも 見せる）。
 * 表情は 見せて いる 間だけ 変わる。
 */
export function showMyFace(
  expr: Expression,
  ms: number,
  opts: { force?: boolean; still?: boolean } = {},
) {
  const face = { expr };
  usePlay.setState({ face });
  const calm = () => {
    if (usePlay.getState().face !== face) return;
    // まだ 見せて いる（読みこみの 後から 数えた）ときは、終わる まで その 表情
    if (myFaceOn()) window.setTimeout(calm, 300);
    else usePlay.setState({ face: null });
  };
  window.setTimeout(calm, ms + 20);
  const s = usePlay.getState();
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  const { camera, showPlayer } = useLayout.getState();
  if (opts.still || reduce || !showPlayer || player.pose?.kind === "sleep" || player.scale !== 1)
    return;
  if (s.panel || s.choice || s.tip) return;
  if (!opts.force && (s.focus || camera.mode === "fixed" || player.pose)) return;
  started = sceneOf();
  myFace.shot = null;
  myFace.ms = ms;
  myFace.until = performance.now() + ms;
}

const ray = new THREE.Raycaster();

/** 見える 物か（クリックを 受ける だけの とうめいな 箱は 数えない）。 */
function solid(o: THREE.Object3D | null): boolean {
  const mat = (o as THREE.Mesh | null)?.material as THREE.Material | undefined;
  if (!mat || Array.isArray(mat)) return Array.isArray(mat);
  if (!mat.visible || (mat.transparent && mat.opacity < 0.25)) return false;
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** 正面（少し ななめ）から 顔が 見える 位置を さがす。どこも ふさがって いれば null。 */
export function findFaceShot(
  scene: THREE.Object3D,
  camera: THREE.Camera,
  height: number,
): FaceShot | null {
  const at = player.pose?.pos ?? [player.pos.x, player.pos.y, player.pos.z];
  const yaw = player.pose?.yaw ?? player.yaw;
  // 席では 少し 上から（机の 上の 物で 顔が かくれない）
  const rise = player.pose ? 0.42 : 0.04;
  const drop = player.pose && player.floor ? 0.16 : 0;
  const head = new THREE.Vector3(at[0], at[1] + ((HEAD.y - 0.018) * height) / 168 - drop, at[2]);
  const bounds = useLayout.getState().bounds;
  ray.camera = camera;
  for (const side of [0.35, -0.35, 0.75, -0.75, 1.1, -1.1]) {
    const dir = new THREE.Vector3(Math.sin(yaw + side), rise, Math.cos(yaw + side)).normalize();
    const pos = head.clone().addScaledVector(dir, DISTANCE);
    if (
      bounds &&
      (pos.x < bounds.minX || pos.x > bounds.maxX || pos.z < bounds.minZ || pos.z > bounds.maxZ)
    )
      continue;
    // 自分の 頭と ぼうしの 外から、カメラまでの 間に 物が 無いか
    ray.set(head.clone().addScaledVector(dir, 0.5), dir);
    ray.far = DISTANCE - 0.3;
    if (ray.intersectObject(scene, true).some((h) => solid(h.object))) continue;
    return { pos, head };
  }
  return null;
}

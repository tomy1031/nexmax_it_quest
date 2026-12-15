import * as THREE from "three";
import { clampToWalk, findPath, useLayout } from "@/three/layout";

/**
 * 自分（プレイヤー）の位置と行き先。毎フレーム変わるので React の状態には入れない。
 * クリックした所へ歩く・クリックした物の前まで歩いてから合図を出す、をここで受け持つ。
 */
export const player = {
  pos: new THREE.Vector3(),
  yaw: 0,
  target: null as THREE.Vector3 | null,
  /** 家具を よけるための、とちゅうの地点（target のあとに順に行く）。 */
  path: [] as THREE.Vector3[],
  onArrive: null as (() => void) | null,
  moving: false,
  /** 場面の切りかえ・アップの間は歩かない。 */
  frozen: false,
  /** ふつうと ちがう姿勢（ベッドで寝ている・席に すわっている）。null なら立っている。 */
  pose: null as null | { kind: "sleep" | "sit"; pos: [number, number, number]; yaw: number },
  /**
   * 座敷（床）に 座る 形。null なら いす。席に すわって いる ときだけ 使う。場面が 決める
   * （飲み会の 上級の 座敷。docs/design/08_ランチと飲み会.md §3-5）。
   */
  floor: null as null | "seiza" | "kuzusu",
  /** くつを ぬいで いる（くつしたの 足。座敷で げた箱に くつを 入れて から 出すまで）。 */
  socks: false,
  /**
   * 体を 小さく まるめる 大きさ（1 = ふつう）。机の 下に 入る とき
   * （地震の そなえ。docs/design/08_ランチと飲み会.md §5-6）。場面が 1 に もどす。
   */
  scale: 1,
  /** みじかい 動き（おじぎ）。until（performance.now の ミリ秒）まで する。 */
  emote: null as null | { kind: "bow" | "raise" | "clap"; until: number },
};

export function walkTo(x: number, z: number, onArrive?: () => void): void {
  if (player.frozen) return;
  const { walk, blocks } = useLayout.getState();
  const [cx, cz] = clampToWalk(x, z, walk);
  const route = findPath([player.pos.x, player.pos.z], [cx, cz], walk, blocks) ?? [[cx, cz]];
  const pts = route.map(([px, pz]) => new THREE.Vector3(px, 0, pz));
  player.target = pts.shift() ?? null;
  player.path = pts;
  player.onArrive = onArrive ?? null;
}

/**
 * カメラを、ある向き（自分の後ろから見る向き）へ合わせてほしいとき（場面の側から頼む）。
 * yaw は「自分が向く向き」。CameraRig が次のフレームで受け取り、なめらかに回りこむ。
 */
export const cameraAim = { yaw: null as number | null };

/**
 * カメラの 小さな ゆれ（地震の 場面。docs/design/08_ランチと飲み会.md §5-6）。amp は メートル（0 で ゆれない）。
 * 酔わない ように 小さく、場面の 側が 0 に もどす。3D を 軽く して いる 人・動きを へらす 設定の 人は 場面が 0 に する。
 */
export const cameraShake = { amp: 0 };

/** 自分を置きなおしたとき、カメラもすぐ後ろへ移す（なめらかに追いかけない）。 */
export const cameraSnap = { pending: true };

/**
 * カメラが 止まって いるか（行きたい 位置と 向きに ほぼ 着いた）。暗い 幕の パネルの 間に
 * うしろの 3D を 止める とき、寄る 途中の 絵で 止めない ために 見る（World）。
 */
export const cameraRest = { settled: false };

export function placePlayer(x: number, z: number, yaw = 0): void {
  player.pose = null;
  player.pos.set(x, 0, z);
  player.yaw = yaw;
  player.target = null;
  player.path = [];
  player.onArrive = null;
  player.moving = false;
  cameraSnap.pending = true;
}

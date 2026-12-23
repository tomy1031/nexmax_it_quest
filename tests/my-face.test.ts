import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { initialPlay, usePlay } from "../src/stages/play-store";
import { emptyLayout, useLayout } from "../src/three/layout";
import {
  coverMyFace,
  endMyFace,
  findFaceShot,
  myFace,
  myFaceOn,
  showMyFace,
} from "../src/three/my-face";
import { player } from "../src/three/player";

/** 自分の 顔を 見せる 短い 時間が、読む 物と 操作の じゃまを しない こと。 */
describe("自分の 顔を 見せる", () => {
  let reduce = false;
  beforeEach(() => {
    vi.useFakeTimers();
    reduce = false;
    vi.stubGlobal("window", {
      setTimeout: globalThis.setTimeout,
      matchMedia: () => ({ matches: reduce }),
    });
    usePlay.setState(initialPlay);
    useLayout.setState(emptyLayout);
    player.pose = null;
    player.moving = false;
    player.pos.set(0, 0, 0);
    player.yaw = 0;
    endMyFace();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("見せて いる 間だけ 表情が 変わり、時間が 来たら もどる", () => {
    showMyFace("happy", 1000);
    expect(myFaceOn()).toBe(true);
    expect(usePlay.getState().face?.expr).toBe("happy");
    vi.advanceTimersByTime(1030);
    expect(usePlay.getState().face).toBeNull();
  });

  it("読みこみの 画面が 出て いる 間は 時間を 数えず、消えてから 見せる", () => {
    coverMyFace(true);
    showMyFace("happy", 1000);
    vi.advanceTimersByTime(5000);
    expect(myFaceOn()).toBe(true);
    coverMyFace(false);
    vi.advanceTimersByTime(900);
    expect(myFaceOn()).toBe(true);
    expect(usePlay.getState().face?.expr).toBe("happy");
    vi.advanceTimersByTime(500);
    expect(myFaceOn()).toBe(false);
    expect(usePlay.getState().face).toBeNull();
  });

  it("パネル・選ぶ 問題・アップが 出たら すぐ 終わる。歩いても 終わる", () => {
    for (const patch of [
      { panel: { id: "talk" as const } },
      { choice: { prompt: "", options: [] } },
      { focus: "board" },
      { wordPreview: ["shojo"] },
    ]) {
      usePlay.setState(initialPlay);
      showMyFace("happy", 1000);
      expect(myFaceOn()).toBe(true);
      usePlay.setState(patch);
      expect(myFaceOn()).toBe(false);
    }
    usePlay.setState(initialPlay);
    showMyFace("happy", 1000);
    player.moving = true;
    expect(myFaceOn()).toBe(false);
  });

  it("正解の 札を「つぎへ」で 閉じたら 終わる", () => {
    usePlay.setState({ verdict: { ok: true, text: "正解。" } });
    showMyFace("happy", 1000);
    expect(myFaceOn()).toBe(true);
    usePlay.setState({ verdict: null });
    expect(myFaceOn()).toBe(false);
  });

  it("動きを へらす 設定・テスト（still）・アップの 間は、カメラを 動かさない", () => {
    showMyFace("happy", 1000, { still: true });
    expect(myFaceOn()).toBe(false);
    reduce = true;
    showMyFace("happy", 1000);
    expect(myFaceOn()).toBe(false);
    reduce = false;
    usePlay.setState({ focus: "board" });
    showMyFace("happy", 1000);
    expect(myFaceOn()).toBe(false);
    // 台本が はっきり たのんだ ときは、アップの 間でも 見せる
    showMyFace("tasty", 1000, { force: true });
    expect(myFaceOn()).toBe(true);
    expect(myFace.shot).toBeNull();
  });

  it("前に 物が あれば 別の 角度を さがし、かこまれて いたら 見せない", () => {
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera();
    const free = findFaceShot(scene, cam, 168)!;
    expect(free.pos.z).toBeGreaterThan(1.2);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3, 0.3), new THREE.MeshBasicMaterial());
    post.position.set(free.pos.x * 0.6, 1, free.pos.z * 0.6);
    scene.add(post);
    scene.updateMatrixWorld(true);
    const other = findFaceShot(scene, cam, 168)!;
    expect(other.pos.x).toBeLessThan(0);
    // クリックを 受ける とうめいな 箱は、じゃまに 数えない
    post.material.visible = false;
    expect(findFaceShot(scene, cam, 168)!.pos.x).toBeCloseTo(free.pos.x, 5);
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 4, 24, 1, true),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    );
    scene.add(wall);
    scene.updateMatrixWorld(true);
    expect(findFaceShot(scene, cam, 168)).toBeNull();
  });
});

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { AvatarConfig } from "@/lib/store";
import { useGLTF } from "@react-three/drei";
import { faceTexture, type Expression } from "@/three/chibi";
import { AVATAR_URL, DRACO_URL, pickParts, socksColorOf, softMaterial } from "@/three/avatar-parts";
import { AvatarBodyExtras, AvatarHeadExtras } from "@/three/avatar-extras";
import { isDevTools } from "@/lib/env";
import { PHOTO_SHAPE, SQUIRCLE } from "@/three/photo-face";

/** 頭の半径（tools/blender/build_avatar.py の R と同じ）。 */
const HEAD_R = 0.29;

export type ChibiMotion =
  | "idle"
  | "walk"
  | "run"
  | "sitting"
  /** いすに 座った まま 右手を あげる（食堂で 店員を 呼ぶ）。 */
  | "sit-raise"
  | "talking"
  | "agree"
  | "bow"
  | "surprised"
  | "sleep"
  /** いすに 座った まま、下を 向いて 寝て いる（夜の 電車）。 */
  | "sit-sleep"
  | "phone"
  | "wave"
  | "cheer"
  | "twirl"
  | "writing"
  | "calling"
  | "raise"
  | "point"
  /** 神社で 手を たたく（両手を 胸の 前で 2回 合わせる）。 */
  | "clap";

/**
 * 床（座布団）に 座る 形（docs/design/08_ランチと飲み会.md §3-5）。
 * seiza: 正座（ひざを 前に、すねを 下に 折って、かかとの 上に おしり）。
 * kuzusu: 足を くずした 形（足を 前に のばして 少し 開く）。
 * どちらも、Chibi の 原点を「おしりを のせる 面」（座布団の 上）に 置く。腕と頭は motion の まま。
 */
export type FloorSit = "seiza" | "kuzusu";

/** 足の 見た目（毎フレーム 読む。自分は Player が 書きかえる）。 */
export interface ChibiFeet {
  floor: FloorSit | null;
  /** くつを ぬいで いる（くつしたの 足）。 */
  socks: boolean;
}

/** 床に 座った ときの 股の 高さ（座る 面から。体の 大きさ 1 の とき）。 */
const FLOOR_HIP: Record<FloorSit, number> = { seiza: 0.15, kuzusu: 0.06 };
/** 正座の すね（座る 面に のせる。ひざは 股から 0.25 前）。 */
const SHIN_Y = 0.052;
const KNEE_Z = 0.25;
/** 足首（足の 部品の 回す 中心。股からの 長さ）。 */
const ANKLE = 0.25;

/** 手に持つ物（まわりの人の くらしの様子）。notebook は左手に小さいノート・右手にペン（writing の動きと使う）。 */
export type ChibiHolding = "phone" | "briefcase" | "coffee" | "notebook";

/** 動きの中で、腕を止めておく角度（持つ物の向きを、この角度から逆に計算する）。 */
const POSE = {
  /** writing: 左手でノートを胸の前に持つ。 */
  writeL: { z: -0.15, x: -1.1 },
  /** calling: 右手でスマホを耳（ほっぺの横）に当てる。 */
  callR: { z: -2.3, x: 0.45 },
};

/**
 * ちびキャラ（自分・主要キャラ・まわりの人）。骨を使わず、体・頭・腕・足の部品を回して動かす。
 * motionRef を渡すと、毎フレームそこから動きを読む（歩く・止まるを React を通さずに切りかえる）。
 */
export function Chibi({
  config,
  motion = "idle",
  motionRef,
  phase = 0,
  holding,
  expression = "normal",
  hopTrigger = 0,
  seated = false,
  floor = null,
  socks = false,
  feetRef,
  photoFace,
  probe = true,
}: {
  config: AvatarConfig;
  motion?: ChibiMotion;
  motionRef?: React.RefObject<ChibiMotion>;
  phase?: number;
  holding?: ChibiHolding;
  /** 表情（セリフや場面に合わせて変える）。 */
  expression?: Expression;
  /** 値が増えるたびに、着がえた時の ぴょんっと よろこぶ動きをする。 */
  hopTrigger?: number;
  /** すわっている（足だけ いすに すわった形にする。腕と頭は motion のまま）。 */
  seated?: boolean;
  /** 床（座布団）に 座る 形。seated より 強い。 */
  floor?: FloorSit | null;
  /** くつを ぬいで いる（くつしたの 足。座敷）。 */
  socks?: boolean;
  /** 足の 見た目を 毎フレーム ここから 読む（floor・socks より 強い）。 */
  feetRef?: React.RefObject<ChibiFeet>;
  /**
   * 写真の 顔（自分だけ。src/three/photo-face.ts）。絵が あれば 顔の 前に まるく 貼り、アバターの 目と 口は かくす。
   * 自分の ちびキャラは null（アバターの 顔）か 絵を 渡す。ほかの 人は 渡さない。
   */
  photoFace?: THREE.Texture | null;
  /** テストの 道具（window.__face）に 顔の 様子を 書く（2D の 顔の 絵を 写す ときは 書かない）。 */
  probe?: boolean;
}) {
  const key = JSON.stringify(config);
  // ブレンダーで作った部品（public/models/avatar/avatar.glb）から、設定に合うものを選ぶ
  const gltf = useGLTF(AVATAR_URL, DRACO_URL);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const parts = useMemo(() => pickParts(gltf.scene, config), [gltf, key]);
  const J = parts.joints;
  const headGeo = getHeadGeo(Boolean(photoFace));
  // くつしたの 足・正座の すね（座敷で だけ 見せる。形は 今の 足と サンダルの 足の 部品を 使い回す）
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const feet = useMemo(() => makeFeet(gltf.scene, parts, config), [gltf, parts, key]);

  const faceOpen = useMemo(() => faceTexture(config, true, expression), [config, expression]);
  const faceClosed = useMemo(
    () => faceTexture(config, false, expression === "happy" ? "happy" : "normal"),
    [config, expression],
  );
  const faceMat = useMemo(
    () =>
      new THREE.MeshToonMaterial({
        map: faceOpen,
        gradientMap: (softMaterial("#ffffff") as THREE.MeshToonMaterial).gradientMap,
      }),
    [faceOpen],
  );
  useEffect(() => () => faceMat.dispose(), [faceMat]);
  // 写真の 顔: 頭は はだの 色だけに して、前に 写真の まる を 貼る
  const skinMat = useMemo(
    () =>
      photoFace
        ? new THREE.MeshToonMaterial({
            color: config.skin,
            gradientMap: (softMaterial("#ffffff") as THREE.MeshToonMaterial).gradientMap,
          })
        : null,
    [photoFace, config.skin],
  );
  useEffect(() => () => skinMat?.dispose(), [skinMat]);
  const photoMat = useMemo(
    () =>
      photoFace
        ? new THREE.MeshToonMaterial({
            map: photoFace,
            transparent: true,
            alphaTest: 0.02,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
            gradientMap: (softMaterial("#ffffff") as THREE.MeshToonMaterial).gradientMap,
          })
        : null,
    [photoFace],
  );
  useEffect(() => () => photoMat?.dispose(), [photoMat]);
  // 写真の 顔の ときは、写真の 前に かかる 髪（前髪・顔の 横の 毛）を けずる。顔はめパネルの 穴と 同じ
  useLayoutEffect(() => {
    for (const m of parts.head) {
      if (!m.name.startsWith("hair_")) continue;
      const base =
        (m.userData.baseMat as THREE.Material | undefined) ?? (m.material as THREE.Material);
      m.userData.baseMat = base;
      m.material = photoMat ? photoHoleMaterial(base, m.position) : base;
    }
  }, [parts, photoMat]);
  // テストの 道具: 自分の 3D の 顔が 写真か アバターか（e2e/face-mode.spec.ts）
  useEffect(() => {
    if (!isDevTools || !probe || photoFace === undefined) return;
    const w = window as unknown as { __face?: Record<string, unknown> };
    w.__face = { ...w.__face, three: photoMat ? "photo" : "avatar" };
  }, [photoFace, photoMat, probe]);

  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const shins = useRef<THREE.Group>(null);
  const still = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const stride = useRef(0);
  const blink = useRef({ next: 2 + phase * 3, until: 0 });
  const t0 = useRef(phase * 10);
  const hop = useRef({ last: hopTrigger, t: 1 });

  useFrame((s, dt) => {
    const m = motionRef?.current ?? motion;
    const tt = s.clock.elapsedTime + t0.current;
    const b = body.current;
    const h = head.current;
    if (!b || !h || !armL.current || !armR.current || !legL.current || !legR.current) return;
    if (hopTrigger !== hop.current.last) {
      hop.current.last = hopTrigger;
      hop.current.t = 0;
    }
    if (hop.current.t < 1) {
      hop.current.t = Math.min(1, hop.current.t + dt * 2.8);
    }
    const hopArc = hop.current.t < 1 ? Math.sin(hop.current.t * Math.PI) : 0;

    const k = 1 - Math.exp(-14 * Math.min(dt, 0.12));
    const lerp = (o: THREE.Object3D, axis: "x" | "y" | "z", v: number) => {
      o.rotation[axis] += (v - o.rotation[axis]) * k;
    };
    let bodyY = 0;
    let rootY = 0;
    let bodyYaw = 0;
    let headYaw = 0;
    let bodyPitch = 0;
    let headPitch = 0;
    let headRoll = Math.sin(tt * 1.3) * 0.03;
    let aL = 0.08;
    let aR = -0.08;
    let aLx = 0;
    let aRx = 0;
    let lLx = 0;
    let lRx = 0;
    let rootSpin = 0;
    switch (m) {
      case "walk":
      case "run": {
        const f = m === "run" ? 13 : 9;
        // 歩く→走るの切り替えでも踏み出した足の位相を保つ。
        stride.current = (stride.current + Math.min(dt, 0.1) * f) % (Math.PI * 2);
        const sw = Math.sin(stride.current);
        const amp = m === "run" ? 0.9 : 0.6;
        lLx = sw * amp;
        lRx = -sw * amp;
        aLx = -sw * amp * 1.1;
        aRx = sw * amp * 1.1;
        const lift = Math.cos(stride.current);
        rootY = lift * lift * (m === "run" ? 0.042 : 0.019);
        bodyPitch = m === "run" ? 0.15 : 0.045;
        bodyYaw = sw * (m === "run" ? 0.15 : 0.1);
        headYaw = -bodyYaw * 0.74;
        headPitch = -bodyPitch * 0.72;
        headRoll = lift * 0.028;
        break;
      }
      case "sitting":
        lLx = -1.45;
        lRx = -1.45;
        aLx = -0.5;
        aRx = -0.5;
        break;
      case "sit-sleep":
        lLx = -1.45;
        lRx = -1.45;
        aLx = -0.35;
        aRx = -0.35;
        headPitch = 0.38;
        headRoll = 0.14 + Math.sin(tt * 0.8) * 0.03;
        bodyY = Math.sin(tt * 1.2) * 0.004;
        break;
      case "sit-raise":
        lLx = -1.45;
        lRx = -1.45;
        aLx = -0.5;
        aR = -2.35 + Math.sin(tt * 3) * 0.05;
        aRx = -0.45;
        headPitch = -0.08;
        break;
      case "talking":
        headPitch = 0.085 * Math.sin(tt * 5.6) * (0.55 + 0.45 * Math.sin(tt * 1.6));
        headYaw = Math.sin(tt * 1.7) * 0.065;
        aRx = -0.43 - 0.47 * Math.max(0, Math.sin(tt * 3.2));
        aLx = -0.14 - 0.27 * Math.max(0, -Math.sin(tt * 3.2));
        aR = -0.3;
        bodyY = Math.sin(tt * 2) * 0.008;
        break;
      case "agree":
        headPitch = Math.max(0, Math.sin(tt * 5)) * 0.25;
        break;
      case "bow":
        bodyPitch = 0.55;
        headPitch = 0.15;
        aL = 0.05;
        aR = -0.05;
        break;
      case "phone":
        // スマホを見る: 右手を胸の前に上げ、下を向く
        aRx = -1.25;
        aR = 0.25;
        aLx = -0.35;
        headPitch = 0.28;
        bodyY = Math.sin(tt * 2.2) * 0.006;
        break;
      case "sleep":
        // 寝ている: 手と足をまっすぐ、ゆっくり息をする
        aL = 0.08;
        aR = -0.08;
        bodyY = Math.sin(tt * 1.2) * 0.006;
        headRoll = 0.15;
        break;
      case "surprised":
        rootY = Math.max(0, Math.sin(tt * 9)) * 0.055;
        aL = 0.9;
        aR = -0.9;
        aLx = -0.4;
        aRx = -0.4;
        headPitch = -0.12;
        break;
      case "wave":
        // 元気に 手をふる
        aR = -2.25 + Math.sin(tt * 8.5) * 0.35;
        aRx = -0.35;
        aL = 0.15;
        headRoll = -0.08 + Math.sin(tt * 4.2) * 0.04;
        rootY = Math.abs(Math.sin(tt * 4.2)) * 0.015;
        break;
      case "cheer":
        // うれしくて ぴょんぴょん ばんざい（全身で 跳ねて 胴と足が 離れないようにする）
        rootY = Math.abs(Math.sin(tt * 6.5)) * 0.075;
        aL = 2.35 + Math.sin(tt * 6.5) * 0.2;
        aR = -2.35 - Math.sin(tt * 6.5) * 0.2;
        headPitch = -0.08;
        headRoll = Math.sin(tt * 6.5) * 0.09;
        lLx = Math.sin(tt * 6.5) * 0.2;
        lRx = -Math.sin(tt * 6.5) * 0.2;
        break;
      case "twirl":
        // くるっと 1回転して 服を 見せる
        rootSpin = tt * 2.2;
        aL = 0.65;
        aR = -0.65;
        rootY = Math.abs(Math.sin(tt * 4.4)) * 0.025;
        break;
      case "writing":
        // メモを取る: 左手でノートを持ち、右手のペンを小さく動かす。頭は少し下
        aL = POSE.writeL.z;
        aLx = POSE.writeL.x;
        aR = 0.35 + Math.sin(tt * 13) * 0.05;
        aRx = -1.0 + Math.sin(tt * 9) * 0.06;
        headPitch = 0.12;
        break;
      case "calling":
        // 電話をかける: 右手のスマホを耳に当て、頭を少し そちらへ かたむける
        aR = POSE.callR.z;
        aRx = POSE.callR.x;
        aL = 0.12;
        headRoll = -0.1;
        bodyY = Math.sin(tt * 2.2) * 0.006;
        break;
      case "raise":
        // 質問する: 右手を 上げる（腕が短いので、頭に かくれないよう 横に 開いて 少し前へ）
        aR = -2.35 + Math.sin(tt * 3) * 0.05;
        aRx = -0.45;
        aL = 0.1;
        headPitch = -0.08;
        headRoll = -0.06;
        break;
      case "clap": {
        // 両手を 胸の 前へ 出し、ぱんぱんと 合わせる（beat が 0 の とき 手が 合わさる）
        const beat = Math.abs(Math.sin(tt * Math.PI * 1.4));
        aLx = -1.25;
        aRx = -1.25;
        aL = -0.18 + beat * 0.45;
        aR = 0.18 - beat * 0.45;
        headPitch = 0.08;
        break;
      }
      case "point":
        // 少し前に かがんで、右手で前の物（画面など）を指す
        bodyPitch = 0.22;
        headPitch = -0.12;
        aRx = -1.25;
        aR = 0.2;
        aL = 0.1;
        break;
      default:
        bodyY = Math.sin(tt * 2.2) * 0.006;
        aL = 0.08 + Math.sin(tt * 2.2) * 0.03;
        aR = -0.08 - Math.sin(tt * 2.2) * 0.03;
    }

    if (m === "idle" && !still && !holding && !seated) {
      const breath = Math.sin(tt * 2.2);
      const glance = Math.pow(Math.max(0, Math.sin(tt * 0.98)), 3);
      headYaw = 0.16 * glance * Math.sin(tt * 0.48);
      bodyYaw = 0.036 * Math.sin(tt * 1.1);
      headPitch = 0.021 * breath - 0.048 * glance;
      headRoll += glance * 0.032;
    }
    if (still && m === "idle") {
      bodyY = headRoll = 0;
      aL = 0.08;
      aR = -0.08;
    }
    if (seated) {
      lLx = -1.45;
      lRx = -1.45;
    }
    // 床に 座る（正座・くずした 形）。体を 下げて、おしりを 座る 面に のせる
    const fs = feetRef?.current ?? { floor, socks };
    let lLz = 0;
    let lRz = 0;
    let hipDrop = 0;
    if (fs.floor === "seiza") {
      lLx = -Math.PI / 2;
      lRx = -Math.PI / 2;
      hipDrop = FLOOR_HIP.seiza - J.hipL.y;
    } else if (fs.floor === "kuzusu") {
      // 足を 前に のばして 少し 開く（足の 先は 座布団の 前の たたみに つく）
      lLx = -1.4;
      lRx = -1.4;
      lLz = 0.2;
      lRz = -0.2;
      hipDrop = FLOOR_HIP.kuzusu - J.hipL.y;
    }
    const seiza = fs.floor === "seiza";
    for (const m of feet.shoes) m.visible = !fs.socks && !seiza;
    for (const m of feet.socks) m.visible = fs.socks && !seiza;
    if (shins.current) shins.current.visible = seiza;

    if (hopArc > 0) {
      rootY += hopArc * 0.09;
      aL += hopArc * 0.45;
      aR -= hopArc * 0.45;
    }

    if (root.current) {
      // root の 位置は 親の 座標（大きさを かける 前）なので、体の 大きさを かける
      const want = rootY + hipDrop * root.current.scale.y;
      root.current.position.y += (want - root.current.position.y) * k;
      if (m === "twirl") root.current.rotation.y = rootSpin;
      else root.current.rotation.y += (0 - root.current.rotation.y) * k;
    }

    const baseY = J.hipL.y;
    b.position.y += (baseY + bodyY - b.position.y) * k;
    lerp(b, "x", bodyPitch);
    lerp(b, "y", bodyYaw);
    lerp(h, "y", headYaw);
    lerp(h, "x", headPitch);
    lerp(h, "z", headRoll);
    lerp(armL.current, "z", aL);
    lerp(armR.current, "z", aR);
    lerp(armL.current, "x", aLx);
    lerp(armR.current, "x", aRx);
    lerp(legL.current, "x", lLx);
    lerp(legR.current, "x", lRx);
    lerp(legL.current, "z", lLz);
    lerp(legR.current, "z", lRz);

    // まばたき
    const bl = blink.current;
    if (tt > bl.next) {
      bl.until = tt + 0.12;
      bl.next = tt + 2.5 + ((tt * 7.3) % 3);
    }
    const want = m === "sleep" || m === "sit-sleep" || tt < bl.until ? faceClosed : faceOpen;
    if (!photoMat && faceMat.map !== want) {
      faceMat.map = want;
      // 両方とも同じ種類のテクスチャなので、材質の再コンパイルは不要。
    }
  });

  const scale = (config.height ?? 168) / 168;
  const hipY = J.hipL.y;
  // 肩を 少し 内がわへ寄せて、胴と腕の すきまを 無くす（やわらかい どう森ふうの ライン）
  const shoulderL: [number, number, number] = [J.shoulderL.x * 0.84, J.shoulderL.y, J.shoulderL.z];
  const shoulderR: [number, number, number] = [J.shoulderR.x * 0.84, J.shoulderR.y, J.shoulderR.z];
  const meshes = (list: THREE.Mesh[]) => list.map((m) => <primitive key={m.name} object={m} />);

  return (
    <group ref={root} scale={scale}>
      {/* 腰を中心に曲げる（おじぎ）ため、体は腰の高さに置き、中身を下げる */}
      <group ref={body} position={[0, hipY, 0]}>
        <group position={[0, -hipY, 0]}>
          {meshes(parts.body)}
          <AvatarBodyExtras config={config} />
          <group
            ref={head}
            position={[
              J.head.x,
              J.head.y + (config.outfit === "kigurumi" || photoFace ? 0 : -0.009),
              J.head.z,
            ]}
            scale={
              photoFace ? 1 : config.outfit === "kigurumi" ? [0.915, 1, 0.965] : [0.85, 0.9, 0.84]
            }
          >
            <mesh geometry={headGeo} material={skinMat ?? faceMat} />
            {photoMat && <mesh geometry={getPhotoFaceGeo()} material={photoMat} />}
            {meshes(parts.head)}
            <AvatarHeadExtras config={config} />
          </group>
          <group ref={armL} position={shoulderL}>
            {meshes(parts.armL)}
            {holding === "notebook" && <Notebook />}
          </group>
          <group ref={armR} position={shoulderR}>
            {meshes(parts.armR)}
            {holding && <Held kind={holding} calling={motion === "calling"} />}
          </group>
        </group>
      </group>
      <group ref={legL} position={J.hipL.toArray()}>
        {meshes(parts.legL)}
        <primitive object={feet.socks[0]} />
      </group>
      <group ref={legR} position={J.hipR.toArray()}>
        {meshes(parts.legR)}
        <primitive object={feet.socks[1]} />
      </group>
      {/* 正座の すね（股の 下に 折る）。座る 面が 原点に なる ように、体を 下げた 分を もどす */}
      <group ref={shins} visible={false} position={[0, J.hipL.y - FLOOR_HIP.seiza, 0]}>
        {feet.shins.map((sh, i) => (
          <group
            key={i}
            position={[i === 0 ? J.hipL.x : J.hipR.x, SHIN_Y, KNEE_Z]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <primitive object={sh.leg} />
            {/* 足の 甲を 下に、足の うらを 上に して、つま先を 後ろへ */}
            <group position={[0, -ANKLE, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <group position={[0, ANKLE, 0]}>
                <primitive object={sh.foot} />
              </group>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}

/** くつ・くつ底・サンダルの 足（くつを ぬいだら かくす 部品）。 */
const SHOE_PART = /^(shoe|white_sneakerSole|dark_sandalSole|skin_foot)/;

/**
 * くつを ぬいだ 足と、正座の すねの 部品を 作る（形は 共有。メッシュだけ 新しく 作る）。
 * くつしたは、サンダルの 下の 足（skin_foot）の 形を 少し 大きく して、くつしたの 色で ぬる。
 */
function makeFeet(
  scene: THREE.Object3D,
  parts: ReturnType<typeof pickParts>,
  cfg: AvatarConfig,
): {
  shoes: THREE.Mesh[];
  socks: [THREE.Mesh, THREE.Mesh];
  shins: { leg: THREE.Object3D; foot: THREE.Mesh }[];
} {
  const sockMat = softMaterial(socksColorOf(cfg), false, undefined, "cloth");
  const sideOf = (side: "L" | "R") => {
    const geo = (scene.getObjectByName(`skin_foot_${side}`) as THREE.Mesh | undefined)?.geometry;
    const sock = new THREE.Mesh(geo ?? new THREE.BufferGeometry(), sockMat);
    sock.scale.set(1.12, 1.1, 1.06);
    sock.visible = false;
    const list = side === "L" ? parts.legL : parts.legR;
    const legMesh = list.find((m) => m.name === `leg_${side}`);
    const leg = legMesh ? new THREE.Mesh(legMesh.geometry, legMesh.material) : new THREE.Group();
    // 正座で 見える 足の うら（正座は くつを ぬいだ 座敷だけなので、くつしたの 色）
    const foot = new THREE.Mesh(sock.geometry, sockMat);
    foot.scale.copy(sock.scale);
    return { sock, shin: { leg, foot }, shoes: list.filter((m) => SHOE_PART.test(m.name)) };
  };
  const l = sideOf("L");
  const r = sideOf("R");
  return { shoes: [...l.shoes, ...r.shoes], socks: [l.sock, r.sock], shins: [l.shin, r.shin] };
}

// 額は髪に合わせたまま、頬からあごまで曲率をゆっくり変える。
let roundHead: THREE.BufferGeometry | undefined;
let photoHead: THREE.BufferGeometry | undefined;
function getHeadGeo(photo: boolean): THREE.BufferGeometry {
  if (photo) return (photoHead ??= deformHead(new THREE.SphereGeometry(HEAD_R, 48, 32)));
  if (roundHead) return roundHead;
  const g = new THREE.SphereGeometry(HEAD_R, 64, 40);
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / HEAD_R;
    const y = pos.getY(i) / HEAD_R;
    const z = pos.getZ(i) / HEAD_R;
    const lower = THREE.MathUtils.smoothstep(-y, 0, 1);
    // 耳の後ろで短髪の内面を頭が突き抜けないよう、後頭部を襟足に向かって絞る。
    // 正面と耳の付け根、写真の投影面には触れない。
    const nape =
      THREE.MathUtils.smoothstep(-z, 0.12, 0.5) *
      THREE.MathUtils.smoothstep(-y, -0.04, 0.29) *
      (1 - THREE.MathUtils.smoothstep(-y, 0.38, 0.78));
    const px =
      x *
      1.08 *
      (1 - 0.08 * nape - 0.088 * lower - 0.046 * THREE.MathUtils.smoothstep(-y, 0.52, 1));
    const py = y * 0.95 * (1 - 0.047 * lower) + 0.045 * lower * x * x;
    // 下あごの中心を少し前へ。口の下からあご先に丸みを残し、首側へ折り返す。
    const jaw = THREE.MathUtils.smoothstep(-y, 0.22, 1);
    const chin = jaw * (1 - 0.78 * x * x);
    const pz =
      z * (1 - 0.08 * nape) +
      0.276 * chin +
      // 目の中央からこめかみまで曲率を緩め、斜めからも奥の瞳に幅を残す。
      0.31 *
        x *
        x *
        THREE.MathUtils.smoothstep(z, 0.3, 0.73) *
        (1 - lower) *
        (1 - THREE.MathUtils.smoothstep(y, 0.06, 0.42));
    pos.setXYZ(i, HEAD_R * px, HEAD_R * py, HEAD_R * pz);
    // 正面は平面投影に近づける。左右の目・口角を球の経線に引きずらせない。
    const front = THREE.MathUtils.smoothstep(z, 0.24, 0.68);
    uv.setXY(
      i,
      THREE.MathUtils.lerp(uv.getX(i), 0.25 + px / 6.18, front),
      THREE.MathUtils.lerp(uv.getY(i), 0.5 + py / 2.93, front),
    );
  }
  g.computeVertexNormals();
  roundHead = g;
  return g;
}

/** 写真用の球を 顔の ラインに 合わせて 曲げる（頭と 写真の 顔で 同じ 形を 使う）。 */
function deformHead(g: THREE.BufferGeometry, grow = 1): THREE.BufferGeometry {
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const v = y / HEAD_R; // -1（あご）〜 1（頭の上）
    // ほっぺ: 目の高さより下を 横に広げる（いちばん広いのは v=-0.35 あたり）
    const cheek = Math.exp(-(((v + 0.35) / 0.38) ** 2));
    const front = Math.max(0, z / HEAD_R); // 顔の前の方だけ
    const wx = 1.08 * (1 + 0.075 * cheek);
    const wz = 1 + 0.05 * cheek * front;
    // あご: 下を少し平らに（まるいまま）
    const ny = v < -0.55 ? y * (1 - 0.1 * ((-v - 0.55) / 0.45) ** 1.5) : y;
    p.setXYZ(i, x * wx * grow, ny * 0.95 * grow, z * wz * grow);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * 写真の 顔を 貼る 面（頭の 前の 半分を 少しだけ ふくらませた 皮）。
 * 絵は 正面から まっすぐ 投げる 形で 貼る（UV = 前から 見た x・y）。形の 外は すきとおる（src/three/photo-face.ts の PHOTO_SHAPE）。
 */
let sharedPhotoGeo: THREE.BufferGeometry | null = null;
const photoHoleCache = new Map<THREE.Material, THREE.Material>();
/**
 * 髪の 材質の うち、写真の 顔の 形（PHOTO_SHAPE）の 前に ある 所を 描かない もの。
 * offset は 髪の 部品の 位置（頭の 中心から 見た 位置に なおす 分）。髪の 部品は 全部 同じ 位置なので、材質ごとに 1つ 作って 使い回す。
 */
function photoHoleMaterial(base: THREE.Material, offset: THREE.Vector3): THREE.Material {
  const hit = photoHoleCache.get(base);
  if (hit) return hit;
  const m = base.clone();
  const baseCompile = base.onBeforeCompile.bind(base);
  const baseKey = base.customProgramCacheKey.bind(base);
  // 白い ふちの 内がわ（paintPhotoFace の ふちと 合わせる）
  const hx = PHOTO_SHAPE.rx * HEAD_R * 0.98;
  const hy = PHOTO_SHAPE.ry * HEAD_R * 0.98;
  const cy = PHOTO_SHAPE.y * HEAD_R;
  const f = (n: number) => n.toFixed(5);
  m.onBeforeCompile = (shader, renderer) => {
    baseCompile(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vPhotoHole;\nvoid main() {")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vPhotoHole = transformed + vec3(${f(offset.x)}, ${f(offset.y)}, ${f(offset.z)});`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "void main() {",
      `varying vec3 vPhotoHole;
      void main() {
        if (vPhotoHole.z > 0.0) {
          vec2 q = abs(vec2(vPhotoHole.x / ${f(hx)}, (vPhotoHole.y - ${f(cy)}) / ${f(hy)}));
          if (pow(q.x, ${f(SQUIRCLE)}) + pow(q.y, ${f(SQUIRCLE)}) < 1.0) discard;
        }`,
    );
  };
  m.customProgramCacheKey = () => `${baseKey()}-photohole`;
  photoHoleCache.set(base, m);
  return m;
}

function getPhotoFaceGeo(): THREE.BufferGeometry {
  if (sharedPhotoGeo) return sharedPhotoGeo;
  // 前の 半分（z > 0）だけ。three の 球は phi = 0〜π で z が + に なる
  const g = deformHead(new THREE.SphereGeometry(HEAD_R, 48, 32, 0, Math.PI), 1.012);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const cy = PHOTO_SHAPE.y * HEAD_R;
  const w = PHOTO_SHAPE.rx * HEAD_R * 2;
  const h = PHOTO_SHAPE.ry * HEAD_R * 2;
  for (let i = 0; i < p.count; i += 1) {
    uv.setXY(i, 0.5 + p.getX(i) / w, 0.5 + (p.getY(i) - cy) / h);
  }
  uv.needsUpdate = true;
  sharedPhotoGeo = g;
  return g;
}

const heldGeo = {
  phone: new THREE.BoxGeometry(0.07, 0.012, 0.13),
  screen: new THREE.PlaneGeometry(0.058, 0.11),
  case: new THREE.BoxGeometry(0.2, 0.15, 0.05),
  handle: new THREE.TorusGeometry(0.03, 0.007, 6, 12, Math.PI),
  cup: new THREE.CylinderGeometry(0.03, 0.024, 0.08, 14),
  lid: new THREE.CylinderGeometry(0.032, 0.032, 0.012, 14),
};
const heldMat = {
  dark: new THREE.MeshToonMaterial({ color: "#23262d" }),
  screen: new THREE.MeshBasicMaterial({ color: "#8fd6ff" }),
  leather: new THREE.MeshToonMaterial({ color: "#3a2a20" }),
  cup: new THREE.MeshToonMaterial({ color: "#f4efe6" }),
  sleeve: new THREE.MeshToonMaterial({ color: "#8a5a36" }),
  cover: new THREE.MeshToonMaterial({ color: "#f29b8f" }),
  paper: new THREE.MeshToonMaterial({ color: "#fffdf6" }),
  line: new THREE.MeshToonMaterial({ color: "#9fb4d8" }),
  pen: new THREE.MeshToonMaterial({ color: "#3f6fc4" }),
  phoneCase: new THREE.MeshToonMaterial({ color: "#6fa8dc" }),
};
const noteGeo = {
  cover: new THREE.BoxGeometry(0.17, 0.008, 0.12),
  page: new THREE.BoxGeometry(0.078, 0.006, 0.11),
  line: new THREE.BoxGeometry(0.06, 0.002, 0.006),
  pen: new THREE.CylinderGeometry(0.007, 0.004, 0.11, 8),
};

/**
 * 腕の回転を打ち消す入れもの（中身は 体の向きのまま置ける）。arm は肩の回転（z・x）。
 * 手の位置（肩から 約0.2m 下）に置く。
 */
function Upright({ arm, children }: { arm: { z: number; x: number }; children: React.ReactNode }) {
  return (
    <group position={[0, -0.2, 0]}>
      <group rotation={[-arm.x, 0, -arm.z, "ZYX"]}>{children}</group>
    </group>
  );
}

/** 左手に持つ 開いた小さいノート（ページに 書いた線）。 */
function Notebook() {
  return (
    <Upright arm={POSE.writeL}>
      <group position={[-0.075, 0.015, 0.03]} rotation={[0.55, 0, 0]}>
        <mesh geometry={noteGeo.cover} material={heldMat.cover} />
        {[-1, 1].map((sx) => (
          <group key={sx} position={[sx * 0.041, 0.006, 0]}>
            <mesh geometry={noteGeo.page} material={heldMat.paper} />
            {[-0.03, -0.01, 0.01, 0.03].map((z) => (
              <mesh
                key={z}
                geometry={noteGeo.line}
                material={heldMat.line}
                position={[0, 0.004, z]}
                scale={[sx < 0 || z < 0.02 ? 1 : 0.5, 1, 1]}
              />
            ))}
          </group>
        ))}
      </group>
    </Upright>
  );
}

/** 右手に持つ物（手の位置は、肩から 約0.19m 下）。 */
function Held({ kind, calling }: { kind: ChibiHolding; calling: boolean }) {
  if (kind === "notebook")
    // 右手のペン（先を ノートの方へ 向ける）
    return (
      <group position={[0, -0.2, 0.02]} rotation={[0.9, 0, 0.3]}>
        <mesh geometry={noteGeo.pen} material={heldMat.pen} />
      </group>
    );
  if (kind === "phone" && calling)
    // 耳に当てたスマホ（たてに持ち、画面を ほっぺに向ける）
    return (
      <Upright arm={POSE.callR}>
        <group position={[0.02, 0.05, 0.04]} rotation={[-Math.PI / 2, 0, 0]}>
          <group rotation={[0, 0, Math.PI / 2]} scale={1.25}>
            <mesh geometry={heldGeo.phone} material={heldMat.phoneCase} />
          </group>
        </group>
      </Upright>
    );
  if (kind === "phone")
    return (
      <group position={[0, -0.2, 0.06]} rotation={[0.5, 0, 0]}>
        <mesh geometry={heldGeo.phone} material={heldMat.dark} />
        <mesh
          geometry={heldGeo.screen}
          material={heldMat.screen}
          position={[0, 0.007, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>
    );
  if (kind === "briefcase")
    return (
      <group position={[0, -0.3, 0.01]}>
        <mesh geometry={heldGeo.case} material={heldMat.leather} rotation={[0, Math.PI / 2, 0]} />
        <mesh
          geometry={heldGeo.handle}
          material={heldMat.dark}
          position={[0, 0.075, 0]}
          rotation={[0, Math.PI / 2, 0]}
        />
      </group>
    );
  return (
    <group position={[0, -0.21, 0.05]}>
      <mesh geometry={heldGeo.cup} material={heldMat.cup} />
      <mesh geometry={heldGeo.cup} material={heldMat.sleeve} scale={[1.04, 0.45, 1.04]} />
      <mesh geometry={heldGeo.lid} material={heldMat.dark} position={[0, 0.045, 0]} />
    </group>
  );
}

useGLTF.preload(AVATAR_URL, DRACO_URL);

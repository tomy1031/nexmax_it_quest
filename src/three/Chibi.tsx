import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { faceTexture, type Expression } from "@/three/chibi";
import { buildAvatar, type Layer } from "@/three/avatar/build";
import { FUWA } from "@/three/avatar/fuwa";
import { SEIZA_HIP } from "@/three/avatar/body";
import { ARM_OUT, ARM_SIZE, HEAD_SIZE, JOINT, TORSO_SIZE, type Detail } from "@/three/avatar/form";
import { HEAD_RAW, avatarHeadGeometry, wornFaceShape } from "@/three/avatar/head";
import { gradientOf, keepHue } from "@/three/avatar/materials";
import {
  FOOT_SHADOW_Y,
  footShadowGeo,
  footShadowMaterial,
  footShadowSize,
} from "@/three/foot-shadow";
import { isDevTools } from "@/lib/env";
import { useSettings, type AvatarConfig } from "@/lib/store";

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

/** 体の 割合。head = 頭の 大きさ・leg = 足の 長さ・arm = 腕の 長さ・wide = 胴と 腕の 太さ（1 = 今までの 形）。 */
export interface ChibiBuild {
  head: number;
  leg: number;
  arm: number;
  wide: number;
}
/** 場面の かげ（SceneShadows）に 入れない。動くたびに 描き直さない ため、足もとの かげ だけに する。 */
const NO_SHADOW = { noShadow: true, person: true };
/** 頭を 小さく した とき、首が あかない ように 下げる 長さ（頭の 半径）。 */
const HEAD_DROP = 0.24;
const J = {
  head: new THREE.Vector3(...JOINT.head),
  shoulderL: new THREE.Vector3(...JOINT.shoulder),
  shoulderR: new THREE.Vector3(-JOINT.shoulder[0], JOINT.shoulder[1], JOINT.shoulder[2]),
  hipL: new THREE.Vector3(...JOINT.hip),
  hipR: new THREE.Vector3(-JOINT.hip[0], JOINT.hip[1], JOINT.hip[2]),
};
const NORMAL_BUILD: ChibiBuild = FUWA
  ? { head: 1.17, leg: 0.7, arm: 0.8, wide: 0.82 }
  : { head: 1, leg: 1, arm: 1, wide: 1 };

/** 足の 見た目（毎フレーム 読む。自分は Player が 書きかえる）。 */
export interface ChibiFeet {
  floor: FloorSit | null;
  /** くつを ぬいで いる（くつしたの 足）。 */
  socks: boolean;
}

/** 床に 座った ときの 股の 高さ（座る 面から。体の 大きさ 1 の とき）。 */
const FLOOR_HIP: Record<FloorSit, number> = { seiza: SEIZA_HIP, kuzusu: 0.06 };
/** 手に持つ物（まわりの人の くらしの様子）。notebook は左手に小さいノート・右手にペン（writing の動きと使う）。 */
export type ChibiHolding = "phone" | "briefcase" | "coffee" | "notebook";

/** 立って いる ときの 腕の 開き（体に くっつけず、少し「ハ」の字）。 */
const REST = 0.2;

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
interface ChibiProps {
  config: AvatarConfig;
  /**
   * 形の くわしさ。close = 着がえの 画面・会話の 顔の 大写し・顔写真、far = 通行人・小さく 写る 人。
   * 書かなければ normal（場面の 中の 人）。
   */
  detail?: Detail;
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
  /** テストの 道具（window.__face）に 自分の 3D の 顔の 様子を 書く（自分の ちびキャラだけ true）。 */
  probe?: boolean;
  /** 胸の 前に 下げる 物（入館証など）。体と いっしょに 動く（おじぎで 前に かたむく）。 */
  chest?: React.ReactNode;
  /** 頭と 足の 長さの 割合（オープニングの 動画の 大人の 姿だけ）。アプリの 中では いつも 今までの 形。 */
  build?: ChibiBuild;
  /** 足もとの かげ（場面が 自分で かげを 置いて いる ときや、絵を 撮る ときは false）。 */
  shadow?: boolean;
  /** 顔を 向ける 所（いまの 動きに 足す。yaw は ＋ で 自分の 左・pitch は − で 上・roll は かしげる）。 */
  gaze?: { yaw: number; pitch: number; roll?: number };
  /** まばたきを 止める（顔の 写真を 撮る 間）。 */
  noBlink?: boolean;
}
/** 画質「かるい」では 1段 下げる。 */
const LOWER: Record<Detail, Detail> = { close: "normal", normal: "far", far: "far" };

export function Chibi({
  config,
  detail: wanted = "normal",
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
  probe = false,
  chest,
  build = NORMAL_BUILD,
  shadow = true,
  gaze,
  noBlink = false,
}: ChibiProps) {
  const low = useSettings((s) => s.quality === "low");
  const detail = low ? LOWER[wanted] : wanted;
  const key = JSON.stringify(config);
  const built = useMemo(
    () => buildAvatar(config, detail, build.leg),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, detail, build.leg],
  );
  const at = (joint: Layer["on"]) => built.layers.filter((l) => l.on === joint);
  // 座った とき・くつを ぬいだ ときに 形を 入れかえる mesh（key = 関節|材質）
  const swap = useRef(new Map<string, THREE.Mesh>());
  const yukata = config.outfit === "yukata";
  const shape = wornFaceShape(config);
  const headGeo = avatarHeadGeometry(shape, detail);

  const faceOpen = useMemo(() => faceTexture(config, true, expression), [config, expression]);
  const faceClosed = useMemo(() => faceTexture(config, false, expression), [config, expression]);
  /** 話す ときの 口を 開けた 絵（はじめて 話す ときに 1回だけ 作る。of = どの 顔の 分か）。 */
  const faceTalk = useRef<{ of: THREE.Texture; tex: THREE.Texture } | null>(null);
  const faceMat = useMemo(() => {
    const m = new THREE.MeshToonMaterial({
      map: faceOpen,
      vertexColors: headGeo.hasAttribute("color"),
      gradientMap: gradientOf("skin"),
    });
    keepHue(m);
    return m;
  }, [faceOpen, headGeo]);
  useEffect(() => () => faceMat.dispose(), [faceMat]);
  // テストの 道具: 自分の 3D の 顔は いつも アバターの 顔（写真は 貼らない。tomy さん 2026-12-15。e2e/face-mode.spec.ts）
  useEffect(() => {
    if (!isDevTools || !probe) return;
    const w = window as unknown as { __face?: Record<string, unknown> };
    w.__face = { ...w.__face, three: faceMat.map ? "avatar" : "none", shape };
  }, [faceMat, probe, shape]);

  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const still = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const stride = useRef(0);
  const ground = useRef<THREE.Mesh>(null);
  /** 前の こまの 足もとの 高さと、階段を 上り下り して いる 度合い（0〜1）。 */
  const climb = useRef({ y: Number.NaN, k: 0 });
  const blink = useRef({ next: 2 + phase * 3, until: -Infinity });
  const lips = useRef({ next: 0, open: false });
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
    let aL = REST;
    let aR = -REST;
    let aLx = 0;
    let aRx = 0;
    let lLx = 0;
    let lRx = 0;
    let rootSpin = 0;
    /** 体の 左右の かたむきと、のびちぢみ（＋で たてに のびる）。 */
    let bodyRoll = 0;
    let stretch = 0;
    switch (m) {
      case "walk":
      case "run": {
        const f = m === "run" ? 13 : 9;
        // 歩く→走るの切り替えでも踏み出した足の位相を保つ。
        stride.current = (stride.current + Math.min(dt, 0.1) * f) % (Math.PI * 2);
        const sw = Math.sin(stride.current);
        const amp = m === "run" ? 0.95 : 0.68;
        // 浴衣は 下の 布が せまいので、足は 小さく 出す
        const step = yukata ? 0.24 : amp;
        lLx = sw * step;
        lRx = -sw * step;
        aLx = -sw * amp * 1.1;
        aRx = sw * amp * 1.1;
        const lift = Math.cos(stride.current);
        // 足が そろう ときに ぴょこんと 上がり、つく ときに 少し しずむ
        rootY = lift * lift * (m === "run" ? 0.05 : 0.03);
        stretch = (lift * lift - 0.5) * (m === "run" ? 0.05 : 0.034);
        bodyRoll = lift * (m === "run" ? 0.03 : 0.045);
        aL = 0.3 + 0.08 * lift * lift;
        aR = -aL;
        bodyPitch = m === "run" ? 0.15 : 0.045;
        bodyYaw = sw * (m === "run" ? 0.15 : 0.1);
        headYaw = -bodyYaw * 0.74;
        headPitch = -bodyPitch * 0.72;
        headRoll = -bodyRoll * 0.35;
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
        aR = -0.36;
        bodyY = Math.sin(tt * 2) * 0.008;
        stretch = Math.sin(tt * 5.6) * 0.012;
        bodyRoll = Math.sin(tt * 1.7) * 0.018;
        break;
      case "agree":
        headPitch = Math.max(0, Math.sin(tt * 5)) * 0.25;
        stretch = -Math.max(0, Math.sin(tt * 5)) * 0.022;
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
        aR = -1.98 + Math.sin(tt * 8.5) * 0.3;
        aRx = -0.35;
        aL = 0.15;
        headRoll = -0.08 + Math.sin(tt * 4.2) * 0.04;
        rootY = Math.abs(Math.sin(tt * 4.2)) * 0.022;
        stretch = (Math.abs(Math.sin(tt * 4.2)) - 0.5) * 0.03;
        bodyRoll = Math.sin(tt * 4.2) * 0.03;
        break;
      case "cheer":
        // うれしくて ぴょんぴょん ばんざい（全身で 跳ねて 胴と足が 離れないようにする）
        rootY = Math.abs(Math.sin(tt * 6.5)) * 0.085;
        stretch = (Math.abs(Math.sin(tt * 6.5)) - 0.45) * 0.08;
        aL = 2.02 + Math.sin(tt * 6.5) * 0.2;
        aR = -2.02 - Math.sin(tt * 6.5) * 0.2;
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
        aL = REST + Math.sin(tt * 2.2) * 0.03;
        aR = -REST - Math.sin(tt * 2.2) * 0.03;
    }

    if (m === "idle" && !still && !holding && !seated) {
      const breath = Math.sin(tt * 2.2);
      const glance = Math.pow(Math.max(0, Math.sin(tt * 0.98)), 3);
      headYaw = 0.16 * glance * Math.sin(tt * 0.48);
      bodyYaw = 0.036 * Math.sin(tt * 1.1);
      // 息を する・体の 重さを 左右に うつす
      stretch = 0.011 * breath;
      bodyRoll = 0.014 * Math.sin(tt * 0.9);
      headPitch = 0.021 * breath - 0.048 * glance;
      headRoll += glance * 0.032;
    }
    if (still && m === "idle") {
      bodyY = headRoll = 0;
      aL = REST;
      aR = -REST;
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
    const seiza = fs.floor === "seiza";
    if (seiza) {
      // 足は 折った 形に 入れかえる（回さない）
      lLx = 0;
      lRx = 0;
      hipDrop = FLOOR_HIP.seiza - J.hipL.y;
    } else if (fs.floor === "kuzusu") {
      // 足を 前に のばして 少し 開く（足の 先は 座布団の 前の たたみに つく）
      lLx = -1.4;
      lRx = -1.4;
      lLz = 0.2;
      lRz = -0.2;
      hipDrop = FLOOR_HIP.kuzusu - J.hipL.y;
    }

    if (hopArc > 0) {
      rootY += hopArc * 0.09;
      aL += hopArc * 0.6;
      aR -= hopArc * 0.6;
      stretch += Math.sin(hop.current.t * Math.PI * 3) * 0.07 * (1.1 - hop.current.t);
    }
    if (still) stretch = bodyRoll = 0;

    if (root.current) {
      // root の 位置は 親の 座標（大きさを かける 前）なので、体の 大きさを かける
      const want = rootY + hipDrop * root.current.scale.y;
      root.current.position.y += (want - root.current.position.y) * k;
      if (m === "twirl") root.current.rotation.y = rootSpin;
      else root.current.rotation.y += (0 - root.current.rotation.y) * k;
    }

    const sh = ground.current;
    if (sh && root.current) {
      const y = sh.parent?.matrixWorld.elements[13] ?? 0;
      const moved = Math.abs(y - climb.current.y) > 0.0015;
      climb.current.y = y;
      climb.current.k = moved ? 1 : Math.max(0, climb.current.k - dt * 4);
      const [w, d] = footShadowSize({
        resting: seated || !!fs.floor || m.startsWith("sit") || m === "sleep",
        up: root.current.position.y,
        climbing: climb.current.k > 0,
        scale: root.current.scale.y,
      });
      sh.visible = w > 0;
      if (w > 0) sh.scale.set(w, 1, d);
    }

    const baseY = J.hipL.y * build.leg;
    b.position.y += (baseY + bodyY - b.position.y) * k;
    lerp(b, "x", bodyPitch);
    lerp(b, "y", bodyYaw);
    lerp(b, "z", bodyRoll);
    const tall = b.scale.y + (1 + stretch - b.scale.y) * k;
    b.scale.set(2 - tall, tall, 2 - tall);
    lerp(h, "y", headYaw + (gaze?.yaw ?? 0));
    lerp(h, "x", headPitch + (gaze?.pitch ?? 0));
    lerp(h, "z", headRoll + (gaze?.roll ?? 0));
    lerp(armL.current, "z", aL);
    lerp(armR.current, "z", aR);
    lerp(armL.current, "x", aLx);
    lerp(armR.current, "x", aRx);
    lerp(legL.current, "x", lLx);
    lerp(legR.current, "x", lRx);
    lerp(legL.current, "z", lLz);
    lerp(legR.current, "z", lRz);
    for (const l of built.layers) {
      const mesh = swap.current.get(l.key);
      if (!mesh) continue;
      // 足が 前へ 上がったら、スカートも ひざの 上へ 折る
      const sat = l.sit && lLx < -1 && lRx < -1 ? l.sit : l.geo;
      const want = seiza ? (l.seiza?.() ?? l.geo) : fs.socks && l.socks ? l.socks() : sat;
      if (mesh.geometry !== want) mesh.geometry = want;
    }

    // まばたき
    const bl = blink.current;
    if (tt > bl.next) {
      bl.until = tt + 0.12;
      bl.next = tt + 2.5 + ((tt * 7.3) % 3);
    }
    // おじぎで 前に かたむいて いる 間は 目を とじる（下から 見上げて にらむ 顔に しない）
    const bowed = m === "bow" && b.rotation.x > 0.3;
    const shut = m === "sleep" || m === "sit-sleep" || bowed;
    // 話して いる 間は、口を 開けた 絵と ふつうの 絵を 0.12〜0.18秒ごとに 入れかえる（ときどき 息つぎ）
    const lip = lips.current;
    if (m !== "talking" || low || still) lip.open = false;
    else {
      if (faceTalk.current?.of !== faceOpen)
        faceTalk.current = { of: faceOpen, tex: faceTexture(config, true, expression, true) };
      if (tt > lip.next) {
        const roll = (tt * 7.3) % 1;
        lip.open = !lip.open;
        lip.next = tt + 0.12 + 0.06 * roll + (!lip.open && roll > 0.86 ? 0.35 : 0);
      }
    }
    const awake = lip.open ? faceTalk.current!.tex : faceOpen;
    // どれも 同じ 種類の 絵なので、材質は 作り直さない
    const want = shut || (tt < bl.until && !noBlink) ? faceClosed : awake;
    if (faceMat.map !== want) faceMat.map = want;
  });

  const scale = (config.height ?? 168) / 168;
  const hipY = J.hipL.y;
  const onTorsoY = (y: number) => hipY + (y - hipY) * TORSO_SIZE;
  const shoulderL: [number, number, number] = [
    J.shoulderL.x * build.wide,
    onTorsoY(J.shoulderL.y),
    J.shoulderL.z,
  ];
  const shoulderR: [number, number, number] = [
    J.shoulderR.x * build.wide,
    onTorsoY(J.shoulderR.y),
    J.shoulderR.z,
  ];
  const meshes = (joint: Layer["on"]) =>
    at(joint).map((l) => (
      <mesh
        key={l.key}
        ref={(m) => {
          if (m && (l.sit || l.seiza)) swap.current.set(l.key, m);
          else swap.current.delete(l.key);
        }}
        geometry={l.geo}
        material={l.mat}
      />
    ));

  return (
    <>
      {shadow && (
        <mesh
          ref={ground}
          geometry={footShadowGeo}
          material={footShadowMaterial()}
          position={[0, FOOT_SHADOW_Y, 0.02]}
          scale={[0.6, 1, 0.45]}
          raycast={() => null}
          renderOrder={1}
        />
      )}
      <group ref={root} scale={scale} userData={NO_SHADOW}>
        {/* 腰を中心に曲げる（おじぎ）ため、体は腰の高さに置き、中身を下げる */}
        <group ref={body} position={[0, hipY * build.leg, 0]}>
          <group position={[0, -hipY, 0]}>
            <group
              position={[0, hipY * (1 - TORSO_SIZE), 0]}
              scale={[build.wide, TORSO_SIZE, build.wide]}
            >
              {meshes("body")}
              {chest}
            </group>
            <group
              ref={head}
              position={[
                J.head.x,
                J.head.y - (1 - build.head) * HEAD_DROP * (FUWA ? 0.45 : 1),
                J.head.z,
              ]}
              scale={build.head * HEAD_SIZE}
            >
              <mesh geometry={headGeo} material={faceMat} scale={1 / HEAD_RAW} />
              {meshes("head")}
            </group>
            <group
              ref={armL}
              position={shoulderL}
              scale={[build.wide, build.arm * ARM_SIZE, build.wide]}
            >
              {meshes("armL")}
              <group rotation={[0, 0, ARM_OUT]}>{holding === "notebook" && <Notebook />}</group>
            </group>
            <group
              ref={armR}
              position={shoulderR}
              scale={[build.wide, build.arm * ARM_SIZE, build.wide]}
            >
              {meshes("armR")}
              <group rotation={[0, 0, -ARM_OUT]}>
                {holding && <Held kind={holding} calling={motion === "calling"} />}
              </group>
            </group>
          </group>
        </group>
        <group
          ref={legL}
          position={[J.hipL.x * build.wide, hipY * build.leg, J.hipL.z]}
          scale={[1, build.leg, 1]}
        >
          {meshes("legL")}
        </group>
        <group
          ref={legR}
          position={[J.hipR.x * build.wide, J.hipR.y * build.leg, J.hipR.z]}
          scale={[1, build.leg, 1]}
        >
          {meshes("legR")}
        </group>
      </group>
    </>
  );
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
    <group position={[0, -0.21, 0]}>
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

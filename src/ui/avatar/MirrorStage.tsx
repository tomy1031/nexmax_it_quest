import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { ContactShadow } from "@/factory/wood-texture";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { buildAvatar } from "@/three/avatar/build";
import { HEAD_SIZE, type Detail } from "@/three/avatar/form";
import type { Expression } from "@/three/chibi";
import type { AvatarLook } from "@/three/face-parts";
import { FirstFrame } from "@/three/FirstFrame";
import { BACKDROPS, type BackdropId, type Show, type Spin } from "@/ui/avatar/mirror";
import {
  BODY,
  ROOM,
  STAND,
  cameraFor,
  isFull,
  roomShift,
  type ViewId,
} from "@/ui/avatar/stage-view";

/**
 * 会社の 更衣室の 大きい 鏡の 前（着がえの 画面の 左）。
 * 部屋は 絵 1まい・人と 台だけ 3D（1つ）。カメラが 寄ると、絵も 同じ だけ 大きく なる。
 * still（画質「かるい」・動きを 減らす 設定）では、変えた ときだけ 描いて、動かさない。
 */

const BASE = import.meta.env.BASE_URL;

/** マウスの ある 方（−1〜1）と、最後に 動いた 時。 */
const mouse = { x: 0, y: 0, at: -1e9 };
/** 顔を 向ける 所（Chibi が 毎こま 読む）。 */
const gaze = { yaw: 0, pitch: 0 };

const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function MirrorStage({
  look,
  view,
  facing,
  spin,
  pose,
  expression,
  backdrop,
  show,
  still,
  low,
  ready,
  onReady,
}: {
  look: AvatarLook;
  view: ViewId;
  /** 向き（0＝前・π＝後ろ）。押すたびに 新しい 物を わたすと、手で 回した 分も もどる。 */
  facing: { angle: number };
  spin: RefObject<Spin>;
  pose: ChibiMotion;
  expression: Expression;
  backdrop: BackdropId;
  /** 着がえた 合図（tick が ふえる たびに 1回 動く）。 */
  show: { tick: number; kind: Show };
  still: boolean;
  low: boolean;
  ready: boolean;
  onReady: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const bg = BACKDROPS[backdrop];
  /** 弱い PC で 下げた 絵の 細かさ（下げて いない ときは null）。 */
  const [soft, setSoft] = useState<number | null>(null);
  // 動きを 止めて いても、自分で 選んだ ポーズは 見せる
  const moving = !still || (low && pose !== "idle");

  useEffect(() => {
    if (still) return;
    const onMove = (e: PointerEvent) => {
      const r = box.current?.getBoundingClientRect();
      if (!r || e.pointerType === "touch") return;
      mouse.x = THREE.MathUtils.clamp((e.clientX - r.left - r.width / 2) / r.width, -1, 1);
      mouse.y = THREE.MathUtils.clamp((e.clientY - r.top - r.height * 0.4) / r.height, -1, 1);
      mouse.at = performance.now();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      mouse.at = -1e9;
      gaze.yaw = gaze.pitch = 0;
    };
  }, [still]);

  return (
    <div ref={box} className="av-stage-box">
      <div ref={room} className="av-room" aria-hidden>
        <div
          className="av-glass"
          style={{
            left: `${ROOM.glass.left}%`,
            top: `${ROOM.glass.top}%`,
            width: `${ROOM.glass.width}%`,
            height: `${ROOM.glass.height}%`,
            background: bg.css,
          }}
        />
        <img src={`${BASE}img/ui/changing-room.webp`} alt="" draggable={false} />
      </div>
      <Canvas
        className="av-canvas"
        camera={{ fov: ROOM.fov, position: [0, ROOM.eye, ROOM.dist], near: 0.3, far: 12 }}
        dpr={low ? [0.75, 1] : (soft ?? [1, 1.5])}
        gl={{ antialias: true, toneMapping: THREE.NoToneMapping, alpha: true }}
        frameloop={moving ? "always" : "demand"}
      >
        <hemisphereLight args={["#fffaff", "#ffdfcc", 1.38]} />
        <directionalLight position={[-3, 3.8, 3.8]} intensity={2.05} color="#fffcf5" />
        <directionalLight position={[3, 1.6, -2.4]} intensity={1.15} color={bg.rim} />
        <Suspense fallback={null}>
          <group position={[0, STAND.height, 0]}>
            <Turntable facing={facing} spin={spin} show={show} still={still}>
              <Chibi
                detail="close"
                shadow={false}
                config={look}
                motion={pose}
                expression={expression}
                hopTrigger={still ? 0 : show.tick}
                gaze={gaze}
              />
            </Turntable>
          </group>
          {!ready && <FirstFrame onReady={onReady} />}
        </Suspense>
        {!still && <Sparkles tick={show.tick} near={!isFull(view)} />}
        <Stand ring={bg.ring} />
        <FocusCamera
          view={view}
          look={look}
          detail={low ? "normal" : "close"}
          room={room}
          still={still}
        />
        {moving && ready && soft === null && <Lighten onSlow={setSoft} />}
        <Redraw on={!moving} deps={[look, view, facing, pose, expression, backdrop, ready]} />
      </Canvas>
    </div>
  );
}

/** 0 → 半分（後ろ）で ゆっくり → 1。 */
const back = (t: number) => t + Math.sin(t * Math.PI * 4) / (Math.PI * 4);

/** 人を のせて 回す 台。手で 回すと いきおいが 少し 残り、服を 選ぶと くるっと 回って 見せる（1秒より 短い）。 */
function Turntable({
  children,
  facing,
  spin,
  show,
  still,
}: {
  children: React.ReactNode;
  facing: { angle: number };
  spin: RefObject<Spin>;
  show: { tick: number; kind: Show };
  still: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const s = useRef({ facing, tick: show.tick, t: 1, from: 0, extra: 0, base: 0 });
  useFrame(({ clock }, delta) => {
    const g = ref.current;
    if (!g) return;
    const dt = Math.min(delta, 0.1);
    const [me, hand] = [s.current, spin.current];
    if (me.facing !== facing) {
      me.facing = facing;
      hand.offset = hand.speed = 0;
      me.base = facing.angle + near(me.base - facing.angle);
    }
    if (me.tick !== show.tick) {
      // とちゅうで 次を 選んでも、いまの 向きから つづける
      me.tick = show.tick;
      me.from = show.kind === "turn" ? near(me.extra) : 0;
      me.t = still ? 1 : 0;
    }
    if (!hand.on) {
      hand.offset += hand.speed * dt;
      hand.speed *= Math.exp(-3.4 * dt);
    }
    if (me.t < 1) {
      me.t = Math.min(1, me.t + dt / (show.kind === "peek" ? 1.5 : 0.72));
      const e = 1 - (1 - me.t) ** 3;
      if (show.kind === "turn") me.extra = me.from + (Math.PI * 2 - me.from) * e;
      // しっぽや せなかの もようが 見える 所で 少し 止まって から、前に もどる
      else if (show.kind === "peek") me.extra = Math.PI * 2 * back(me.t);
      else if (show.kind === "sway")
        me.extra = Math.sin(me.t * Math.PI * 2) * 0.62 * (1 - me.t * 0.4);
      else me.extra = 0;
    } else me.extra = 0;
    const sway = still || hand.on ? 0 : Math.sin(clock.elapsedTime * 0.7) * 0.1;
    const want = facing.angle + hand.offset + sway;
    me.base += (want - me.base) * (still ? 1 : 1 - Math.exp(-(hand.on ? 22 : 9) * dt));
    g.rotation.y = me.base + me.extra;

    // マウスの 方を ちらっと 見る（止まると 1.4秒で 前を 向く。後ろを 向いて いる ときは 見ない）
    const see = !still && performance.now() - mouse.at < 1400 ? Math.max(0, Math.cos(me.base)) : 0;
    const k = 1 - Math.exp(-6 * dt);
    gaze.yaw += (near(mouse.x * 0.36 - near(me.base)) * see * 0.8 - gaze.yaw) * k;
    gaze.pitch += (mouse.y * 0.22 * see - gaze.pitch) * k;
  });
  return <group ref={ref}>{children}</group>;
}

/** 頭と 頭の 上の 物の いちばん 高い 所（身長 168cm の ときの m）。 */
function topOf(look: AvatarLook, detail: Detail): number {
  let top = 0;
  for (const { on, geo } of buildAvatar(look, detail).layers) {
    if (on !== "head") continue;
    if (!geo.boundingBox) geo.computeBoundingBox();
    top = Math.max(top, geo.boundingBox!.max.y);
  }
  return BODY.head + top * HEAD_SIZE;
}

/** 種類を 選ぶと、顔・頭・体・足へ なめらかに 寄る。後ろの 部屋の 絵も いっしょに 動かす。 */
function FocusCamera({
  view,
  look,
  detail,
  room,
  still,
}: {
  view: ViewId;
  look: AvatarLook;
  /** いま 描いて いる 人と 同じ くわしさ（形を 作り直さない）。 */
  detail: Detail;
  room: RefObject<HTMLDivElement | null>;
  still: boolean;
}) {
  const { camera, size } = useThree();
  const now = useRef({ y: ROOM.look, eye: ROOM.eye, dist: ROOM.dist, drawn: "" });
  const at = useMemo(() => new THREE.Vector3(), []);
  const top = useMemo(() => topOf(look, detail), [look, detail]);
  useFrame((_, dt) => {
    const c = now.current;
    const want = cameraFor(view, look.height, size, top);
    const k = still ? 1 : 1 - Math.exp(-7 * Math.min(dt, 0.1));
    c.y += (want.y - c.y) * k;
    c.eye += (want.eye - c.eye) * k;
    c.dist += (want.dist - c.dist) * k;
    camera.position.set(0, c.eye, c.dist);
    camera.lookAt(at.set(0, c.y, 0));
    const { scale, y } = roomShift(c, size.height);
    const css = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    if (room.current && css !== c.drawn) {
      room.current.style.transform = css;
      c.drawn = css;
    }
  });
  return null;
}

/** とても 弱い PC（1秒に 27まい より 少ない）では、絵の 細かさを 少し 下げて、なめらかさを 守る（1回だけ）。 */
function Lighten({ onSlow }: { onSlow: (dpr: number) => void }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const seen = useRef({ frames: 0, time: 0 });
  useFrame((_, dt) => {
    const s = seen.current;
    s.frames += 1;
    // はじめの 15まいは、絵を 読む ための 引っかかりなので 数えない
    if (s.frames <= 15 || s.frames > 45) return;
    s.time += Math.min(dt, 0.1);
    if (s.frames === 45 && s.time / 30 > 1 / 27) onSlow(dpr * 0.8);
  });
  return null;
}

/** 止めて いる とき（frameloop="demand"）、変えた あとの 少しの 間だけ 描く。 */
function Redraw({ on, deps }: { on: boolean; deps: unknown[] }) {
  const invalidate = useThree((s) => s.invalidate);
  const left = useRef(0);
  useEffect(() => {
    if (!on) return;
    left.current = 40;
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ...deps]);
  useFrame(() => {
    if (on && left.current > 0) {
      left.current -= 1;
      invalidate();
    }
  });
  return null;
}

/** 鏡の 前の まるい 台（かどの 丸い 木の 台に、色の 輪）。 */
function Stand({ ring }: { ring: string }) {
  const { height: h, radius: r } = STAND;
  const geo = useMemo(() => {
    const p: THREE.Vector2[] = [new THREE.Vector2(0.001, h)];
    const c = 0.03;
    for (let i = 0; i <= 6; i += 1) {
      const a = (i / 6) * (Math.PI / 2);
      p.push(new THREE.Vector2(r - c + Math.sin(a) * c, h - c + Math.cos(a) * c));
    }
    p.push(new THREE.Vector2(r, 0));
    // 下から 上へ 回すと、面が 外を 向く
    return {
      base: new THREE.LatheGeometry(p.reverse(), 56),
      ring: new THREE.TorusGeometry(r * 0.86, 0.011, 8, 56),
    };
  }, [h, r]);
  useEffect(
    () => () => {
      geo.base.dispose();
      geo.ring.dispose();
    },
    [geo],
  );
  return (
    <>
      <mesh geometry={geo.base}>
        <meshLambertMaterial color="#ffeccb" />
      </mesh>
      <mesh
        geometry={geo.ring}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, h, 0]}
        scale={[1, 1, 0.5]}
      >
        <meshLambertMaterial color={ring} />
      </mesh>
      <ContactShadow position={[0, 0.02]} size={[0.62, 0.46]} opacity={0.42} y={h + 0.003} />
      <ContactShadow position={[0.05, 0.05]} size={[1.34, 1.2]} opacity={0.34} y={0.002} />
    </>
  );
}

const SPARKLE_COLORS = ["#ffd84d", "#ff9ec4", "#6cd9f5", "#8be8b4", "#fff0a0"];

/** 着がえた ときに ふわっと 広がる 小さい 星（1回で 描く）。 */
function Sparkles({ tick, near: close }: { tick: number; near: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const state = useRef({ tick, t: 1 });
  const [star, specs] = useMemo(() => {
    const s = new THREE.Shape();
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      const k = i % 2 ? 0.36 : 1;
      s[i ? "lineTo" : "moveTo"](Math.sin(a) * k, Math.cos(a) * k);
    }
    return [
      new THREE.ShapeGeometry(s),
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 + 0.2;
        return { x: Math.cos(a), y: Math.sin(a), size: 0.75 + (i % 3) * 0.3, turn: i % 2 ? 1 : -1 };
      }),
    ];
  }, []);
  useEffect(() => () => star.dispose(), [star]);
  useEffect(() => {
    const color = new THREE.Color();
    specs.forEach((_, i) =>
      mesh.current?.setColorAt(i, color.set(SPARKLE_COLORS[i % SPARKLE_COLORS.length]!)),
    );
  }, [specs]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const st = state.current;
    if (tick !== st.tick) {
      st.tick = tick;
      st.t = 0;
    }
    m.visible = st.t < 1;
    if (!m.visible) return;
    st.t = Math.min(1, st.t + Math.min(dt, 0.1) * 1.5);
    const e = 1 - (1 - st.t) ** 2;
    const [cy, r, size] = close ? [0.95, 0.36, 0.036] : [0.72, 0.56, 0.05];
    specs.forEach((sp, i) => {
      o.position.set(sp.x * r * (0.62 + e * 0.5), cy + sp.y * r * (0.7 + e * 0.5), 0.3);
      o.rotation.z = sp.turn * st.t * 1.4;
      o.scale.setScalar(Math.max(0.0001, Math.sin(st.t * Math.PI) * size * sp.size));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[star, undefined, 12]} visible={false} frustumCulled={false}>
      <meshBasicMaterial toneMapped={false} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

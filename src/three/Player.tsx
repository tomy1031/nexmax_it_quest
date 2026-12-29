import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import * as THREE from "three";
import { useGame } from "@/lib/store";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { useWornAvatar } from "@/stages/wear";
import { Chibi, type ChibiFeet, type ChibiMotion } from "@/three/Chibi";
import { frameTime, stepsOf } from "@/three/frame-time";
import { insideWalk, useLayout } from "@/three/layout";
import { placePlayer, player, walkTo } from "@/three/player";
import { cameraYaw } from "@/three/CameraRig";
import { fireInteractable, interactables } from "@/three/Interactable";
import type { Expression } from "@/three/chibi";
import { expressionOf } from "@/three/expression";
import { isSesScene } from "@/stages/ses/scene-ids";
import { NYUKANSHO, NyukanshoBroken, NyukanshoNeck, usePassLost } from "@/stages/ses/nyukansho";

const SPEED = 2.1; // m/s（実際の歩く速さの 1.5 倍くらい。操作と操作の間の歩きを短くする）

/** 自分。クリックした所へ歩く。WASD・矢印キーでも歩ける。近づくと reach:<地点> を出す。 */
export function Player() {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<ChibiMotion>("idle");
  const feet = useRef<ChibiFeet>({ floor: null, socks: false });
  // 台本の wear（スーツの 日・仕事の 日 など）は、この ステージの 間だけ 着る
  const avatar = useWornAvatar();
  const spawn = usePlay((s) => s.spawn);
  const sceneKey = usePlay((s) => s.sceneKey);
  const showPlayer = useLayout((s) => s.showPlayer);
  // お客さまの 会社の 入館証（持って いて、お客さまの ビルの 場面に いる 間だけ 首に かける。docs/design/13_はじめての日.md V3）
  const scene = usePlay((s) => s.scene);
  const hasPass = useGame((s) => s.inventory.includes(NYUKANSHO));
  const passName = useGame((s) => s.profile.nickname.trim() || s.profile.name.trim());
  const wearPass = hasPass && scene !== null && isSesScene(scene);
  // 入館証を なくして いる 間（カードが ない！。docs/design/19_案件の構成.md §13）は、ひもと 開いた 金具だけ
  const lostFlag = usePassLost((s) => s.lost);
  const playStage = usePlay((s) => s.stageId);
  const passLost = lostFlag && playStage === "card";
  // 自分のセリフに合わせた表情（びっくり・考える・にこにこ）。判定で「不正解」のときは困った顔。台本の face が あれば それ
  const line = usePlay((s) => s.line);
  const verdict = usePlay((s) => s.verdict);
  const face = usePlay((s) => s.face);
  const expression: Expression = verdict
    ? verdict.ok
      ? "happy"
      : "troubled"
    : face
      ? face.expr
      : line?.who === "me"
        ? expressionOf(line.text)
        : "normal";
  const keys = useRef(new Set<string>());
  const inside = useRef(new Set<string>());
  /** 十字キーで 物の前に入って 合図を出した物（出たら また出せる）。 */
  const touched = useRef<string | null>(null);

  // はじめに立つ所
  useEffect(() => {
    const place = () => {
      const a = useLayout.getState().anchors[spawn];
      if (a) placePlayer(a.pos[0], a.pos[2], a.yaw ?? 0);
      inside.current.clear();
    };
    place();
    return useLayout.subscribe((s, prev) => {
      if (s.anchors !== prev.anchors) place();
    });
  }, [spawn, sceneKey]);

  // 台本の goto: 名前のある地点まで 歩く（エレベーターに 乗る など）
  useEffect(
    () =>
      questEvents.on((name) => {
        if (!name.startsWith("goto:")) return;
        const a = useLayout.getState().anchors[name.slice(5)];
        if (!a) return;
        player.pose = null;
        walkTo(a.pos[0], a.pos[2], () => {
          if (a.yaw !== undefined) player.yaw = a.yaw;
        });
      }),
    [],
  );

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      keys.current.add(e.key.toLowerCase());
      // Enter・スペース: 近くの物を押す（セリフ・問題が出ている間は「つぎへ」なので、ここでは何もしない）
      if ((e.key === "Enter" || e.key === " ") && tag !== "BUTTON") {
        const p = usePlay.getState();
        if (p.line || p.panel || p.choice || p.tip || p.verdict || p.dream) return;
        const want = p.waitingFor?.startsWith("click:") ? p.waitingFor.slice(6) : null;
        const near = (a?: [number, number]) =>
          a ? Math.hypot(player.pos.x - a[0], player.pos.z - a[1]) : 0;
        const w = want ? interactables.get(want) : undefined;
        // アップ（focus）や 座って いる・寝て いる（pose）の 間は 歩けないので、はなれていても 押せる（Interactable と 同じ）
        if (
          want &&
          w &&
          !w.disabled &&
          (!w.approach || p.focus || player.pose || near(w.approach) < 1.6)
        ) {
          e.preventDefault();
          fireInteractable(want);
          return;
        }
        let best: string | null = null;
        let bd = 1.2;
        for (const [id, it] of interactables) {
          if (it.disabled || !it.approach) continue;
          const d = near(it.approach);
          if (d < bd) {
            bd = d;
            best = id;
          }
        }
        if (best) {
          e.preventDefault();
          fireInteractable(best);
        }
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const tmp = useRef(new THREE.Vector3());
  const lastDt = useRef(0);

  /** dt 秒だけ 歩く（1歩）。歩いたら true。 */
  const walkStep = (dt: number): boolean => {
    const { walk, triggers, blocks } = useLayout.getState();
    const play = usePlay.getState();
    const blocked =
      player.frozen ||
      Boolean(player.pose) ||
      Boolean(play.line || play.panel || play.choice || play.tip || play.focus);

    // キーで歩く（カメラの向きに合わせる）
    const k = keys.current;
    let kx = 0;
    let kz = 0;
    if (k.has("w") || k.has("arrowup")) kz -= 1;
    if (k.has("s") || k.has("arrowdown")) kz += 1;
    if (k.has("a") || k.has("arrowleft")) kx -= 1;
    if (k.has("d") || k.has("arrowright")) kx += 1;
    let moving = false;
    if (!blocked && (kx || kz)) {
      player.target = null;
      player.path = [];
      player.onArrive = null;
      const yaw = cameraYaw.value;
      const dir = tmp.current
        .set(kx, 0, kz)
        .normalize()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const nx = player.pos.x + dir.x * SPEED * dt;
      const nz = player.pos.z + dir.z * SPEED * dt;
      if (insideWalk(nx, nz, walk, blocks)) {
        player.pos.x = nx;
        player.pos.z = nz;
      } else if (insideWalk(nx, player.pos.z, walk, blocks)) player.pos.x = nx;
      else if (insideWalk(player.pos.x, nz, walk, blocks)) player.pos.z = nz;
      player.yaw = Math.atan2(dir.x, dir.z);
      moving = true;
    } else if (!blocked && player.target) {
      const d = tmp.current.copy(player.target).sub(player.pos).setY(0);
      const dist = d.length();
      if (dist < 0.06 && player.path.length) {
        // とちゅうの地点に着いた。次の地点へ
        player.target = player.path.shift()!;
        moving = true;
      } else if (dist < 0.06) {
        player.target = null;
        const cb = player.onArrive;
        player.onArrive = null;
        cb?.();
      } else {
        const step = Math.min(dist, SPEED * dt);
        d.normalize();
        const nx = player.pos.x + d.x * step;
        const nz = player.pos.z + d.z * step;
        // 道は家具を よけて作ってあるので、ここでは 歩ける四角だけを見る（角で止まらないように）
        if (insideWalk(nx, nz, walk)) {
          player.pos.x = nx;
          player.pos.z = nz;
          const want = Math.atan2(d.x, d.z);
          let diff = want - player.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          player.yaw += diff * Math.min(1, dt * 10);
          moving = true;
        } else {
          player.target = null;
          player.path = [];
          player.onArrive = null;
        }
      }
    }
    // 十字キーで、待っている物の前に入ったら、そのまま押したことにする（ドア・階段・券売機など）
    if (!blocked && (kx !== 0 || kz !== 0)) {
      const want = play.waitingFor?.startsWith("click:") ? play.waitingFor.slice(6) : null;
      const it = want ? interactables.get(want) : undefined;
      if (want && it?.approach && !it.disabled) {
        const d = Math.hypot(player.pos.x - it.approach[0], player.pos.z - it.approach[1]);
        if (d < 0.45 && touched.current !== want) {
          touched.current = want;
          fireInteractable(want);
        } else if (d > 0.8 && touched.current === want) touched.current = null;
      }
    }
    // 近づいたら reach:<id>（座って いる・寝て いる 間は 見ない）
    if (!player.pose)
      for (const tr of triggers) {
        const inZone = Math.hypot(player.pos.x - tr.x, player.pos.z - tr.z) < tr.r;
        if (inZone && !inside.current.has(tr.id)) {
          inside.current.add(tr.id);
          questEvents.emit(`reach:${tr.id}`);
        } else if (!inZone) inside.current.delete(tr.id);
      }
    return moving;
  };

  useFrame((_, rawDt) => {
    const g = group.current;
    if (!g) return;
    if (g.scale.x !== player.scale) g.scale.setScalar(player.scale);
    const { count, dt } = stepsOf(frameTime(rawDt, lastDt.current));
    lastDt.current = rawDt;
    let moving = false;
    for (let i = 0; i < count; i += 1) moving = walkStep(dt);
    player.moving = moving;
    // くつを ぬいだ 足・床に 座る 形（座敷）
    feet.current.socks = player.socks;
    feet.current.floor = player.pose?.kind === "sit" ? player.floor : null;
    if (player.pose?.kind === "sit") {
      // 席に すわっている（いすの 上。足を 前に）
      // 座った まま 手を あげる（店員を 呼ぶ）
      const raising = player.emote?.kind === "raise" && performance.now() < player.emote.until;
      if (player.emote && !raising) player.emote = null;
      motion.current = raising ? "sit-raise" : "sitting";
      g.position.set(...player.pose.pos);
      g.rotation.set(0, player.pose.yaw, 0);
      return;
    }
    if (player.pose?.kind === "sleep") {
      // ベッドで あおむけに寝ている（頭は yaw の向き。顔は上）
      motion.current = "sleep";
      g.position.set(...player.pose.pos);
      g.rotation.set(-Math.PI / 2, player.pose.yaw, 0, "YXZ");
      return;
    }
    const bowing = !moving && player.emote && performance.now() < player.emote.until;
    if (player.emote && !bowing) player.emote = null;
    motion.current = moving
      ? "walk"
      : bowing
        ? player.emote?.kind === "raise"
          ? "raise"
          : player.emote?.kind === "clap"
            ? "clap"
            : "bow"
        : "idle";
    g.position.copy(player.pos);
    g.rotation.set(0, player.yaw, 0);
  });

  return (
    <group ref={group} visible={showPlayer}>
      <Suspense fallback={null}>
        <Chibi
          config={avatar}
          motionRef={motion}
          feetRef={feet}
          expression={expression}
          probe
          chest={
            wearPass ? (
              passLost ? (
                <NyukanshoBroken config={avatar} />
              ) : (
                <NyukanshoNeck config={avatar} name={passName} />
              )
            ) : undefined
          }
        />
      </Suspense>
    </group>
  );
}

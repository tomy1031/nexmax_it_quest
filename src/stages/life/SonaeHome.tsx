import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx, questEvents } from "@/stages/events";
import { shakeAmp } from "@/stages/life/bosai-state";
import {
  allFound,
  allMat,
  applySonaeFx,
  BOTTLES,
  initialSonae,
  waterEvent,
  waterL,
  type Kagu,
  type SonaeState,
} from "@/stages/life/sonae-state";
import { usePlay } from "@/stages/play-store";
import { tansuDoors } from "@/stages/stage1/home-finishes";
import { Interactable } from "@/three/Interactable";
import type { Layout, V3 } from "@/three/layout";
import { cameraShake, player } from "@/three/player";

/**
 * 家での そなえ（地震の ステージ「bosai」の s05-ie。docs/design/08_ランチと飲み会.md §5-6）。
 * ステージ1の 家（HomeScene）で、たんす・テレビ・電子レンジを この 部品が 出す（ゆれると 倒れる・止めると 倒れない）。
 * 様子の 変わり方は sonae-state.ts。進むのに 要る 字（水の 量）は 箱の 前に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: sonae／アップ: sonae-heya（部屋の 全体）・sonae-mizu（水の 箱）
 *   押せる 物: closet・tv・renji・bed・sofa・bou・mat・mizu・hako・tabemono・light・slipper（closet と door は HomeScene）
 *   合図: sonae-found（3つ 見つけた）・sonae-mat（2つに 入れた）・sonae-mizu-ok／few（箱を 押した）
 *   演出（fx）: sonae-state.ts の SONAE_FX
 */
export const SONAE_ANCHORS: Layout["anchors"] = {
  sonae: { pos: [-0.35, 0, -0.75], yaw: 0 },
};
export const SONAE_SHOTS: Layout["shots"] = {
  "sonae-heya": { pos: [-0.35, 4.3, 4.5], look: [-0.75, 0.55, -0.6], fov: 50 },
  "sonae-mizu": { pos: [-0.35, 1.75, 2.35], look: [-0.38, 0.3, 0.55], fov: 44 },
};

const TABLE_Y = 0.285;
/** 倒れる 物の 支点（前の 下の はし）と、倒れた ときの 向き・ずれ。 */
const TANSU_X = -2.6;
const TANSU_H = 2.1;
const CEIL = 2.5;
const LIGHT_BED: V3 = [-1.33, 0.52, -2.42];
const SLIPPER_BED: V3 = [-1.45, 0.02, -0.95];
const HAKO: V3 = [0.02, 0, -0.05];

const reduced = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** 見えない 当たり（押しやすい 大きさ）。 */
function Hit({ pos, size }: { pos: V3; size: V3 }) {
  return (
    <mesh position={pos}>
      <boxGeometry args={size} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

export function SonaeHome() {
  const [st, setSt] = useState<SonaeState>(initialSonae);
  useEffect(() => onFx((id) => setSt((s) => applySonaeFx(s, id))), []);
  const waiting = usePlay((s) => s.waitingFor);

  // 順番が 決まって いない ものは、そろったら 台本に 知らせる
  useEffect(() => {
    if (waiting === "sonae-found" && allFound(st)) questEvents.emit("sonae-found");
    if (waiting === "sonae-mat" && allMat(st)) questEvents.emit("sonae-mat");
  }, [waiting, st]);
  // 箱を 押した とき: 3日分 あるかを 見る（台本が 次の 合図を 待てる ように、少し あとで 出す）
  const ref = useRef(st);
  ref.current = st;
  useEffect(() => {
    let timer = 0;
    const off = questEvents.on((name) => {
      if (name !== "click:hako") return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => questEvents.emit(waterEvent(ref.current)), 60);
    });
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, []);

  // ゆれ（カメラ）。「軽い」と「動きを へらす」の 人は ゆらさない
  const quality = useSettings((s) => s.quality);
  const calm = useMemo(() => reduced(), []);
  const amp = shakeAmp({ quality, reducedMotion: calm });
  useFrame((_, dt) => {
    const want = st.yure ? amp : 0;
    cameraShake.amp += (want - cameraShake.amp) * Math.min(1, dt * (st.yure ? 3 : 1.6));
    if (cameraShake.amp < 0.0005 && !st.yure) cameraShake.amp = 0;
  });
  useEffect(
    () => () => {
      cameraShake.amp = 0;
    },
    [],
  );

  const on = (...ids: string[]) => ids.some((id) => waiting === `click:${id}`);
  const searching = waiting === "sonae-found";
  const matting = waiting === "sonae-mat";
  const water = waiting === "sonae-mizu-ok";
  const choosing = on("bed");

  return (
    <>
      <Tansu st={st} calm={calm} />
      <Terebi st={st} calm={calm} />
      <Renji st={st} calm={calm} />
      <Marks st={st} />

      {/* 押せる 所（たんす と 玄関の ドアは HomeScene に ある） */}
      <Interactable
        id="tv"
        approach={[-0.1, 0.15]}
        marker={[0.36, 1.35, 0.9]}
        disabled={!(searching || matting || on("closet"))}
      >
        <Hit pos={[0.36, 0.78, 0.9]} size={[0.3, 0.8, 1.05]} />
      </Interactable>
      <Interactable
        id="renji"
        approach={[1.15, -1.6]}
        marker={[0.92, 2.05, -2.35]}
        disabled={!(searching || matting || on("closet"))}
      >
        <Hit pos={[0.92, 1.66, -2.4]} size={[0.5, 0.42, 0.55]} />
      </Interactable>
      <Interactable
        id="bed"
        approach={[-1.4, -1.1]}
        marker={[-2.3, 1.0, -1.2]}
        disabled={!(searching || choosing)}
      >
        <Hit pos={[-2.45, 0.45, -1.6]} size={[1.5, 0.8, 2.2]} />
      </Interactable>
      <Interactable
        id="sofa"
        approach={[-0.75, 0.05]}
        marker={[-1.3, 1.0, 0.9]}
        disabled={!searching}
      >
        <Hit pos={[-1.3, 0.35, 0.9]} size={[0.75, 0.7, 1.45]} />
      </Interactable>

      <Dogu st={st} waiting={waiting} />
      <Water st={st} active={water} food={on("tabemono")} />
      <Night st={st} waiting={waiting} />
    </>
  );
}

/** 0（立って いる）〜1（倒れた）へ 動かす。倒れる ときは だんだん 速く。 */
function useFall(fallen: boolean, delay: number, calm: boolean) {
  const v = useRef({ k: 0, speed: 0, wait: 0 });
  return (dt: number): number => {
    const s = v.current;
    const step = Math.min(dt, 0.05);
    if (!fallen) {
      s.wait = 0;
      s.speed = 0;
      s.k = calm ? 0 : Math.max(0, s.k - step * 1.6);
      return s.k;
    }
    s.wait += step;
    if (calm) s.k = 1;
    else if (s.wait > delay && s.k < 1) {
      s.speed += step * 3.4;
      s.k = Math.min(1, s.k + s.speed * step);
    }
    return s.k;
  };
}

/** ゆれて いる 間の 小さい かたむき（止めて いない 物は 大きく、止めた 物は ほとんど 動かない）。 */
const tilt = (st: SonaeState, id: Kagu, time: number, calm: boolean) =>
  st.yure && !calm ? Math.sin(time * 13) * (st.matAt.includes(id) ? 0.004 : 0.045) : 0;

function Tansu({ st, calm }: { st: SonaeState; calm: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const fall = useFall(st.fallen, 0, calm);
  useFrame(({ clock }, dt) => {
    // 前（+x）へ。ソファに もたれる 角度で 止まる
    if (ref.current)
      ref.current.rotation.z =
        -fall(dt) * 1.24 - Math.max(0, tilt(st, "closet", clock.elapsedTime, calm));
  });
  const poles = useMemo(
    () =>
      merge([
        ...[-0.36, 0.36].flatMap((z) => [
          cyl(0.028, CEIL - TANSU_H, "#4f86c6", { pos: [-3.02, (CEIL + TANSU_H) / 2, z] }),
          cyl(0.045, 0.14, "#f4f7fb", { pos: [-3.02, TANSU_H + 0.16, z] }),
          box(0.17, 0.03, 0.17, "#2f5f93", { pos: [-3.02, TANSU_H + 0.015, z] }),
          box(0.17, 0.03, 0.17, "#2f5f93", { pos: [-3.02, CEIL - 0.015, z] }),
        ]),
        // 前の 下の マット
        box(0.1, 0.03, 0.95, "#36b0a0", { pos: [TANSU_X + 0.02, 0.016, 0] }),
      ]),
    [],
  );
  const doors = useMemo(() => merge(tansuDoors(0.012)), []);
  useEffect(
    () => () => {
      poles.dispose();
      doors.dispose();
    },
    [poles, doors],
  );
  return (
    <>
      <group ref={ref} position={[TANSU_X, 0, 0]}>
        <Prop url="home/wardrobe" position={[-0.3, 0, 0]} rotationY={Math.PI / 2} />
        <mesh geometry={doors} material={FLAT} raycast={() => null} />
      </group>
      {st.bou === "done" && (
        <>
          <mesh geometry={poles} material={FLAT} raycast={() => null} />
          {/* 天井の 一部（つっぱり棒が 何を 押して いるか 分かる ように。すき通る 板） */}
          <mesh position={[-2.8, CEIL + 0.02, 0]} raycast={() => null}>
            <boxGeometry args={[0.85, 0.04, 1.3]} />
            <meshStandardMaterial color="#ffffff" transparent opacity={0.38} depthWrite={false} />
          </mesh>
        </>
      )}
    </>
  );
}

function Mat({ pos, size }: { pos: V3; size: V3 }) {
  return (
    <mesh position={pos} raycast={() => null}>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#36b0a0" roughness={0.5} />
    </mesh>
  );
}

function Terebi({ st, calm }: { st: SonaeState; calm: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const fall = useFall(st.fallen, 0.25, calm);
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = fall(dt);
    // 台から 前（-x）へ 落ちて、テーブルに もたれる
    g.position.set(0.32 - k * 0.12, 0.4 - k * 0.2, 0.9);
    g.rotation.z = k * 1.3 + Math.max(0, tilt(st, "tv", clock.elapsedTime, calm));
  });
  return (
    <>
      <group ref={ref} position={[0.32, 0.4, 0.9]}>
        <Prop url="home/tv" position={[0.1, 0, 0]} rotationY={-Math.PI / 2} scale={0.85} />
      </group>
      {st.matAt.includes("tv") && <Mat pos={[0.36, 0.412, 0.9]} size={[0.26, 0.03, 0.62]} />}
    </>
  );
}

function Renji({ st, calm }: { st: SonaeState; calm: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const fall = useFall(st.fallen, 0.15, calm);
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = fall(dt);
    // 冷蔵庫の 上から 前（+x）の ろうかへ
    g.position.set(0.92 + k * 0.42, 1.52 - k * k * 1.5, -2.4 + k * 0.72);
    g.rotation.set(0, k * 0.6, -k * 1.9 + tilt(st, "renji", clock.elapsedTime, calm));
  });
  return (
    <>
      <group ref={ref} position={[0.92, 1.52, -2.4]}>
        <Prop url="home/microwave" position={[0, 0, 0]} rotationY={Math.PI / 2} scale={0.8} />
      </group>
      {st.matAt.includes("renji") && <Mat pos={[0.95, 1.53, -2.4]} size={[0.34, 0.03, 0.46]} />}
    </>
  );
}

/** 見つけた 物の 上の「！」（赤い 丸に 白い 字）。 */
const MARK_AT: Record<Kagu, V3> = {
  closet: [-2.45, 2.05, 0.1],
  tv: [0.2, 1.3, 0.95],
  renji: [1.15, 2.1, -2.2],
};
function Marks({ st }: { st: SonaeState }) {
  return (
    <>
      {(st.fallen ? [] : st.found).map((k) => (
        <CanvasPanel
          key={k}
          width={0.34}
          height={0.34}
          ppm={360}
          position={MARK_AT[k]}
          rotation={[-0.6, 0, 0]}
          transparent
          emissive
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#d0452f";
            ctx.beginPath();
            ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.font = `900 ${h * 0.74}px ${FONT_FAMILY}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("!", w / 2, h * 0.54);
          }}
        />
      ))}
    </>
  );
}

/** 家具を 止める 道具（テーブルの 上 → 手に 持つ）。 */
function Dogu({ st, waiting }: { st: SonaeState; waiting: string | null }) {
  const bou = useMemo(
    () =>
      merge(
        [-0.09, 0.05].flatMap((x) => [
          cyl(0.022, 0.5, "#4f86c6", { pos: [x, 0.05, 0], rot: [Math.PI / 2, 0, 0] }),
          box(0.1, 0.1, 0.02, "#2f5f93", { pos: [x, 0.05, 0.26] }),
          box(0.1, 0.1, 0.02, "#2f5f93", { pos: [x, 0.05, -0.26] }),
        ]),
      ),
    [],
  );
  const mats = useMemo(
    () =>
      merge(
        [0, 1, 2].map((i) =>
          box(0.2, 0.02, 0.2, i % 2 ? "#5cc7b8" : "#36b0a0", {
            pos: [0, 0.012 + i * 0.024, 0],
            rot: [0, i * 0.2, 0],
          }),
        ),
      ),
    [],
  );
  useEffect(
    () => () => {
      bou.dispose();
      mats.dispose();
    },
    [bou, mats],
  );
  const picking = waiting === "click:bou" || waiting === "click:mat";
  return (
    <>
      {st.bou === "table" && (
        <Interactable
          id="bou"
          approach={[-0.4, 0.15]}
          marker={[-0.36, 0.72, 0.72]}
          disabled={!picking}
        >
          <mesh geometry={bou} material={FLAT} position={[-0.35, TABLE_Y, 0.76]} />
          <Hit pos={[-0.35, TABLE_Y + 0.08, 0.76]} size={[0.44, 0.24, 0.56]} />
        </Interactable>
      )}
      {st.mat === "table" && (
        <Interactable
          id="mat"
          approach={[-0.4, 0.15]}
          marker={[-0.36, 0.72, 1.18]}
          disabled={!picking}
        >
          <mesh geometry={mats} material={FLAT} position={[-0.35, TABLE_Y, 1.18]} />
          <Hit pos={[-0.35, TABLE_Y + 0.06, 1.18]} size={[0.44, 0.2, 0.26]} />
        </Interactable>
      )}
      {st.bou === "hand" && <Held geometry={bou} />}
      {st.mat === "hand" && !allMat(st) && <Held geometry={mats} />}
    </>
  );
}

/** 手に 持った 物（自分の 前に ついて くる）。 */
function Held({ geometry }: { geometry: THREE.BufferGeometry }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    g.position.set(
      player.pos.x + Math.sin(player.yaw) * 0.32,
      0.72,
      player.pos.z + Math.cos(player.yaw) * 0.32,
    );
    g.rotation.y = player.yaw + Math.PI / 2;
  });
  return <mesh ref={ref} geometry={geometry} material={FLAT} raycast={() => null} />;
}

/** 2リットルの 水の ボトル（ふたは 青）。原点は 底の まん中。 */
const bottleGeometry = () =>
  merge([
    block(0.1, 0.24, 0.1, "#bfe6f7"),
    block(0.102, 0.09, 0.102, "#3f8fd0", { pos: [0, 0.08, 0] }),
    cyl(0.028, 0.05, "#bfe6f7", { pos: [0, 0.265, 0] }),
    cyl(0.03, 0.025, "#2f5f93", { pos: [0, 0.3, 0] }),
  ]);

/** 水の ボトル（テーブル → 箱）と 食べ物。箱の 前に 今の 量（3D の 字）。 */
function Water({ st, active, food }: { st: SonaeState; active: boolean; food: boolean }) {
  const bottle = useMemo(() => bottleGeometry(), []);
  const hako = useMemo(
    () =>
      merge([
        box(0.62, 0.02, 0.4, "#d9a86c", { pos: [0, 0.012, 0] }),
        box(0.62, 0.26, 0.02, "#deb583", { pos: [0, 0.13, 0.19] }),
        box(0.62, 0.26, 0.02, "#cf9d63", { pos: [0, 0.13, -0.19] }),
        box(0.02, 0.26, 0.38, "#d5a56d", { pos: [-0.3, 0.13, 0] }),
        box(0.02, 0.26, 0.38, "#d5a56d", { pos: [0.3, 0.13, 0] }),
      ]),
    [],
  );
  const foods = useMemo(
    () =>
      merge([
        // かんづめ 2つ・カップめん・パックの ごはん
        cyl(0.05, 0.07, "#d9584a", { pos: [-0.1, 0.035, 0.03] }),
        cyl(0.05, 0.012, "#dfe5ea", { pos: [-0.1, 0.076, 0.03] }),
        cyl(0.05, 0.07, "#e8b13c", { pos: [-0.1, 0.035, -0.08] }),
        cyl(0.05, 0.012, "#dfe5ea", { pos: [-0.1, 0.076, -0.08] }),
        cyl(0.055, 0.11, "#f7f3ea", { pos: [0.02, 0.055, 0] }),
        cyl(0.057, 0.035, "#4d9a5f", { pos: [0.02, 0.06, 0] }),
        box(0.14, 0.05, 0.12, "#ffffff", { pos: [0.14, 0.026, 0] }),
        box(0.142, 0.012, 0.07, "#e07a48", { pos: [0.14, 0.052, 0] }),
      ]),
    [],
  );
  useEffect(
    () => () => {
      bottle.dispose();
      hako.dispose();
      foods.dispose();
    },
    [bottle, hako, foods],
  );
  const name = t("bosai.hako");
  const litre = t("bosai.litre", { n: waterL(st) });
  if (!st.hako) return null;
  return (
    <>
      <Interactable
        id="mizu"
        approach={[-0.4, 0.15]}
        marker={[-0.36, 0.82, 0.72]}
        disabled={!active || st.bottles >= BOTTLES}
      >
        {Array.from({ length: BOTTLES - st.bottles }, (_, i) => (
          <mesh
            key={i}
            geometry={bottle}
            material={FLAT}
            position={[-0.45 + (i % 2) * 0.17, TABLE_Y, 0.56 + Math.floor(i / 2) * 0.15]}
          />
        ))}
        <Hit pos={[-0.36, TABLE_Y + 0.17, 0.71]} size={[0.42, 0.36, 0.48]} />
      </Interactable>
      <Interactable
        id="hako"
        approach={[-0.4, 0.15]}
        marker={[HAKO[0], 0.72, HAKO[2]]}
        disabled={!active}
      >
        <mesh geometry={hako} material={FLAT} position={HAKO} />
        <Hit pos={[HAKO[0], 0.2, HAKO[2]]} size={[0.68, 0.42, 0.46]} />
      </Interactable>
      {Array.from({ length: st.bottles }, (_, i) => (
        <mesh
          key={i}
          geometry={bottle}
          material={FLAT}
          position={[
            HAKO[0] - 0.21 + (i % 3) * 0.13,
            0.03,
            HAKO[2] - 0.09 + Math.floor(i / 3) * 0.16,
          ]}
          raycast={() => null}
        />
      ))}
      <CanvasPanel
        width={0.6}
        height={0.24}
        ppm={800}
        position={[HAKO[0], 0.19, HAKO[2] + 0.204]}
        fontText={name + litre}
        deps={[litre]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#235d6e";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, name, w / 2, h * 0.42, {
            size: h * 0.2,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
          drawRuby(ctx, litre, w / 2, h * 0.86, {
            size: h * 0.32,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
        }}
      />
      {st.tabemono ? (
        <mesh
          geometry={foods}
          material={FLAT}
          position={[HAKO[0] + 0.19, 0.2, HAKO[2]]}
          rotation={[0, Math.PI / 2, 0]}
          raycast={() => null}
        />
      ) : (
        <Interactable
          id="tabemono"
          approach={[-0.4, 0.15]}
          marker={[-0.36, 0.72, 1.18]}
          disabled={!food}
        >
          <mesh geometry={foods} material={FLAT} position={[-0.36, TABLE_Y, 1.17]} />
          <Hit pos={[-0.35, TABLE_Y + 0.08, 1.17]} size={[0.46, 0.22, 0.26]} />
        </Interactable>
      )}
    </>
  );
}

/** スリッパ・懐中電灯（テーブル → ベッドの そば）と、夜の ゆれの あとの 割れた ガラス。 */
function Night({ st, waiting }: { st: SonaeState; waiting: string | null }) {
  const slipper = useMemo(
    () =>
      merge(
        [-0.075, 0.075].flatMap((x) => [
          box(0.11, 0.025, 0.26, "#e8a0b0", { pos: [x, 0.013, 0] }),
          box(0.115, 0.05, 0.12, "#c9566f", { pos: [x, 0.045, 0.06] }),
        ]),
      ),
    [],
  );
  const light = useMemo(
    () =>
      merge([
        cyl(0.028, 0.17, "#e0803a", { pos: [0, 0.035, -0.02], rot: [Math.PI / 2, 0, 0] }),
        cyl(0.045, 0.05, "#3c4a5a", { pos: [0, 0.035, 0.09], rot: [Math.PI / 2, 0, 0] }),
        cyl(0.038, 0.01, "#fff6c9", { pos: [0, 0.035, 0.118], rot: [Math.PI / 2, 0, 0] }),
      ]),
    [],
  );
  const glass = useMemo(() => {
    const p: THREE.BufferGeometry[] = [
      // 落ちた 写真の わく
      box(0.42, 0.03, 0.32, "#a9764a", { pos: [-0.95, 0.03, -0.62], rot: [0, 0.4, 0.05] }),
      box(0.34, 0.034, 0.24, "#dfeef5", { pos: [-0.95, 0.032, -0.62], rot: [0, 0.4, 0.05] }),
    ];
    for (let i = 0; i < 16; i += 1)
      p.push(
        box(0.05 + (i % 3) * 0.02, 0.008, 0.035 + (i % 4) * 0.012, "#d9f3ff", {
          pos: [-1.2 + ((i * 37) % 60) / 100, 0.012, -0.95 + ((i * 23) % 62) / 100],
          rot: [0, i * 1.3, 0.1],
        }),
      );
    return merge(p);
  }, []);
  useEffect(
    () => () => {
      slipper.dispose();
      light.dispose();
      glass.dispose();
    },
    [slipper, light, glass],
  );
  const lamp = useRef<THREE.PointLight>(null);
  useFrame(() => {
    lamp.current?.position.set(
      player.pos.x + Math.sin(player.yaw) * 0.6,
      1.1,
      player.pos.z + Math.cos(player.yaw) * 0.6,
    );
  });
  const bed = st.yoru === "bed";
  const lp: V3 = bed ? LIGHT_BED : [-0.42, TABLE_Y, 0.72];
  const sp: V3 = bed ? SLIPPER_BED : [-0.35, TABLE_Y, 1.08];
  return (
    <>
      {st.yoru !== "none" && !st.light && (
        <Interactable
          id="light"
          approach={[-1.4, -1.95]}
          marker={[lp[0], lp[1] + 0.35, lp[2]]}
          disabled={waiting !== "click:light"}
        >
          <mesh geometry={light} material={FLAT} position={lp} rotation={[0, 0.5, 0]} />
          <Hit pos={[lp[0], lp[1] + 0.06, lp[2]]} size={[0.3, 0.26, 0.34]} />
        </Interactable>
      )}
      {st.yoru !== "none" && !st.slipper && (
        <Interactable
          id="slipper"
          approach={[-1.35, -1.25]}
          marker={[sp[0], sp[1] + 0.4, sp[2]]}
          disabled={waiting !== "click:slipper"}
        >
          <mesh geometry={slipper} material={FLAT} position={sp} rotation={[0, bed ? 1.4 : 0, 0]} />
          <Hit pos={[sp[0], sp[1] + 0.06, sp[2]]} size={[0.42, 0.24, 0.42]} />
        </Interactable>
      )}
      {st.garasu && <mesh geometry={glass} material={FLAT} raycast={() => null} />}
      {st.light && (
        <>
          <pointLight
            ref={lamp}
            intensity={7}
            distance={4.6}
            color="#fff0c4"
            userData={{ moves: true }}
          />
          <Held geometry={light} />
        </>
      )}
    </>
  );
}

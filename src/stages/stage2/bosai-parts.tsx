import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawExit, SIGN_GREEN } from "@/factory/bosai-signs";
import { box, cyl, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  applyBosaiFx,
  BOSAI_DONE_AT,
  initialBosai,
  shakeAmp,
  type BosaiState,
  type PhoneScreen,
} from "@/stages/life/bosai-state";
import { usePlay } from "@/stages/play-store";
import {
  BOSAI_ELEVATOR_X,
  BOSAI_EXIT_X,
  BOSAI_HENDY_DESK,
  BOSAI_HENDY_UNDER,
  BOSAI_MY_DESK,
  BOSAI_PHONE,
  BOSAI_POSTER,
  BOSAI_STOVE,
  BOSAI_UNDER,
} from "@/stages/stage2/bosai-shots";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { cameraShake, placePlayer, player } from "@/three/player";
import { WhySpot } from "@/three/WhySpot";

/**
 * 地震の そなえ（ステージ id "bosai"。docs/design/08_ランチと飲み会.md §5-6）だけで オフィスに 足す 物。
 * 机の 上の スマホ（緊急地震速報。音が 出て いる ことを 画面と 輪で 見せる）・机の 下に 入る 所・ゆれ（カメラ）・
 * 落ちた 書類・ストーブ・非常口の ドアと 階段・エレベーターの 注意・避難訓練の はり紙・
 * ヘンディさんと 社員（ゆれの 間は 机の 下で 低く なる。正しい 見本）。
 * 進むのに 要る 字（緊急地震速報・非常口・エレベーターの 注意）は 3D の 中に 置く。クリックは どれも Interactable。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };
const WHITE = "#ffffff";

/** 座って いる 社員 2人（OfficeFloorScene と 同じ 席）。ゆれの 間は 机の 下へ。 */
const COWORKERS = [
  { x: -4.2, i: 4 },
  { x: 0.2, i: 7 },
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** 机の 下で 体を 小さく まるめる（頭が 机の 板より 下に 入る 大きさ）。 */
const UNDER_SCALE = 0.66;

export function BosaiParts() {
  const [st, setSt] = useState<BosaiState>(() =>
    (BOSAI_DONE_AT[usePlay.getState().sectionId] ?? []).reduce(applyBosaiFx, initialBosai()),
  );
  useEffect(() => onFx((id) => setSt((s) => applyBosaiFx(s, id))), []);

  // 机の 下に 入る（低く 座る）・立つ。場面を 出る ときは もどす
  useEffect(
    () =>
      onFx((id) => {
        if (id === "under") {
          player.target = null;
          player.path = [];
          player.floor = "seiza";
          player.scale = UNDER_SCALE;
          player.pose = { kind: "sit", pos: BOSAI_UNDER, yaw: 0 };
        }
        if (id === "stand") {
          player.floor = null;
          player.scale = 1;
          player.pose = null;
          placePlayer(BOSAI_MY_DESK[0], 1.95, Math.PI);
        }
      }),
    [],
  );
  useEffect(
    () => () => {
      player.floor = null;
      player.scale = 1;
      cameraShake.amp = 0;
    },
    [],
  );

  // ゆれ（カメラ）。3D を 軽く して いる 人・動きを へらす 設定の 人は ゆらさない（ゆれ なしでも 進む）
  const quality = useSettings((s) => s.quality);
  const amp = useMemo(
    () =>
      shakeAmp({
        quality,
        reducedMotion:
          typeof window !== "undefined" &&
          Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
      }),
    [quality],
  );
  useFrame((_, dt) => {
    const want = st.shaking ? amp : 0;
    // 急に 始まらず、急に 止まらない（酔わない ように）
    cameraShake.amp += (want - cameraShake.amp) * Math.min(1, dt * (st.shaking ? 3 : 1.6));
    if (cameraShake.amp < 0.0005 && !st.shaking) cameraShake.amp = 0;
  });

  const line = usePlay((s) => s.line);
  const sectionId = usePlay((s) => s.sectionId);
  const deskOn = useWaiting("desk-under");
  const stoveOn = useWaiting("stove");
  const doorOn = useWaiting("kaidan-door");
  const stairsOn = useWaiting("kaidan");

  return (
    <>
      {/* 机の 上の スマホ */}
      <DeskPhone screen={st.phone} ringing={st.phone === "eew" && !st.fallen} />
      {st.phone !== "off" && (
        <WhySpot
          why="eew"
          position={[BOSAI_PHONE[0], BOSAI_PHONE[1] + 0.12, BOSAI_PHONE[2]]}
          size={[0.2, 0.26, 0.14]}
          markerUp={0.08}
        />
      )}

      {/* 机の 下に 入る（自分の 机。いすに 座った まま 押せる） */}
      <Interactable
        id="desk-under"
        marker={[BOSAI_MY_DESK[0], 1.2, BOSAI_MY_DESK[1] + 0.3]}
        disabled={!deskOn}
      >
        <mesh position={[BOSAI_MY_DESK[0], 0.5, BOSAI_MY_DESK[1] + 0.1]}>
          <boxGeometry args={[1.4, 1.0, 0.9]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* ヘンディさん（ゆれの 間は 自分の 机の 下で 低く なる） */}
      <Suspense fallback={null}>
        {st.under ? (
          <group position={BOSAI_HENDY_UNDER} scale={UNDER_SCALE}>
            <Chibi config={HENDY} motion="sitting" floor="seiza" expression="thinking" />
          </group>
        ) : (
          <group
            position={[BOSAI_HENDY_DESK[0], 0, 1.6]}
            rotation={[0, sectionId === "s02-ato" ? 0.9 : 0.25, 0]}
          >
            <Chibi
              config={HENDY}
              motion={line?.who === "hendy" ? "talking" : "idle"}
              expression="normal"
            />
          </group>
        )}
        {COWORKERS.map((c) =>
          st.under ? (
            <group
              key={c.x}
              position={[c.x, 0, -0.42]}
              rotation={[0, Math.PI, 0]}
              scale={UNDER_SCALE}
            >
              <Chibi
                detail="far"
                config={{ ...npcLook(c.i, "suit"), bag: false }}
                motion="sitting"
                floor="seiza"
              />
            </group>
          ) : (
            <group key={c.x} position={[c.x, 0, -1.25]}>
              <Chibi
                detail="far"
                config={{ ...npcLook(c.i, "suit"), bag: false }}
                motion="sitting"
                phase={c.i * 0.2}
              />
            </group>
          ),
        )}
      </Suspense>

      {/* ゆれで 落ちた 書類と ファイル */}
      {st.fallen && <Fallen />}

      {/* ストーブ（ソファの 横） */}
      <Interactable
        id="stove"
        approach={[BOSAI_STOVE[0], BOSAI_STOVE[2] - 0.75]}
        marker={[BOSAI_STOVE[0], 0.95, BOSAI_STOVE[2]]}
        disabled={!stoveOn}
      >
        <Stove on={st.stoveOn} />
      </Interactable>

      {/* 非常口（手前の かべ・右の すみ）と 階段 */}
      <ExitDoor open={st.doorOpen} />
      <Interactable
        id="kaidan-door"
        approach={[BOSAI_EXIT_X, 4.1]}
        marker={[BOSAI_EXIT_X, 2.2, 4.75]}
        disabled={!doorOn}
      >
        <mesh position={[BOSAI_EXIT_X, 1.05, 4.8]}>
          <boxGeometry args={[1.0, 2.1, 0.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <Interactable
        id="kaidan"
        approach={[BOSAI_EXIT_X, 4.1]}
        marker={[BOSAI_EXIT_X, 1.9, 4.6]}
        disabled={!stairsOn}
      >
        <mesh position={[BOSAI_EXIT_X, 1.05, 4.78]}>
          <boxGeometry args={[1.0, 2.1, 0.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* エレベーター（地震の あとは 使わない。押すと「不正解」） */}
      <Interactable
        id="elevator"
        approach={[BOSAI_ELEVATOR_X, 4.1]}
        marker={[BOSAI_ELEVATOR_X, 2.45, 4.75]}
        disabled={!stairsOn}
      >
        <mesh position={[BOSAI_ELEVATOR_X, 1.1, 4.8]}>
          <boxGeometry args={[1.3, 2.2, 0.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <ElevatorNote />
      <WhySpot
        why="elevator"
        position={[BOSAI_ELEVATOR_X + 0.98, 1.55, 4.84]}
        size={[0.5, 0.5, 0.1]}
        markerUp={0.1}
      />

      {/* 避難訓練の はり紙（右の かべ） */}
      <DrillPoster />
      <WhySpot
        why="kunren"
        position={[BOSAI_POSTER[0] - 0.04, BOSAI_POSTER[1], BOSAI_POSTER[2]]}
        size={[0.1, 0.62, 0.46]}
        markerUp={0.1}
      />
    </>
  );
}

/** 机の 上に 立てた スマホ。緊急地震速報の 間は 画面が 光り、まわりに 音の 輪が 広がる（音が 出て いる ことが 3D でも 分かる）。 */
function DeskPhone({ screen, ringing }: { screen: PhoneScreen; ringing: boolean }) {
  const stand = useMemo(
    () =>
      merge([
        box(0.1, 0.012, 0.08, "#c9ccd3", { pos: [0, 0.006, 0] }),
        box(0.012, 0.09, 0.012, "#c9ccd3", { pos: [0, 0.05, -0.03], rot: [-0.35, 0, 0] }),
        box(0.13, 0.235, 0.012, "#2f3440", { pos: [0, 0.135, -0.005], rot: [-0.2, 0, 0] }),
      ]),
    [],
  );
  useEffect(() => () => stand.dispose(), [stand]);
  return (
    <group position={BOSAI_PHONE}>
      <mesh geometry={stand} material={FLAT} raycast={() => null} />
      {screen !== "off" && (
        <group position={[0, 0.135, 0.003]} rotation={[-0.2, 0, 0]}>
          <PhoneScreenPanel screen={screen} width={0.115} height={0.215} />
        </group>
      )}
      {ringing && <SoundRings />}
    </group>
  );
}

/** スマホの 画面（こい 地に 白い 字）。オフィスの 机と 公園の 手に 持つ スマホで 使う。 */
export function PhoneScreenPanel({
  screen,
  width,
  height,
}: {
  screen: PhoneScreen;
  width: number;
  height: number;
}) {
  const eew = screen === "eew";
  const title = t(eew ? "bosai.phone.title" : "bosai.phone.anpiTitle");
  const body = t(eew ? "bosai.phone.body" : "bosai.phone.anpiBody");
  const body2 = eew ? t("bosai.phone.body2") : "";
  const time = t("bosai.phone.time");
  return (
    <CanvasPanel
      key={screen}
      width={width}
      height={height}
      ppm={2600}
      emissive
      fontText={title + body + body2}
      draw={(ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, eew ? "#5a2230" : "#24524a");
        g.addColorStop(1, eew ? "#3a2440" : "#2b3f5c");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = WHITE;
        ctx.font = `800 ${h * 0.07}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.fillText(time, w / 2, h * 0.09);
        // 通知の 帯（タイトル）
        ctx.fillStyle = eew ? "#c8414f" : SIGN_GREEN;
        ctx.fillRect(w * 0.05, h * 0.16, w * 0.9, h * 0.15);
        drawRuby(ctx, title, w / 2, h * 0.28, {
          size: h * (eew ? 0.055 : 0.07),
          color: WHITE,
          align: "center",
        });
        // ベルと 音の 線（音が 鳴って いる 印）
        const bx = w / 2;
        const by = h * 0.47;
        ctx.fillStyle = WHITE;
        ctx.beginPath();
        ctx.arc(bx, by, w * 0.1, Math.PI, 0);
        ctx.lineTo(bx + w * 0.13, by + h * 0.05);
        ctx.lineTo(bx - w * 0.13, by + h * 0.05);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx, by + h * 0.065, w * 0.035, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = w * 0.025;
        ctx.lineCap = "round";
        for (const r of [0.2, 0.28]) {
          for (const side of [-1, 1]) {
            ctx.beginPath();
            const a0 = side > 0 ? -0.5 : Math.PI - 0.5;
            ctx.arc(bx, by + h * 0.01, w * r, a0, a0 + 1);
            ctx.stroke();
          }
        }
        // 画面の はばに 入る 大きさ（字の 数で 小さく する）
        const bodySize = Math.min(h * 0.06, (w * 0.9) / [...body.replace(/ /g, "")].length);
        drawRuby(ctx, body, w / 2, h * 0.7, { size: bodySize, color: WHITE, align: "center" });
        if (body2) {
          // 画面の はばに 入る ように 2行に 分ける（はじめの ことば ／ のこり）
          const [first, ...rest] = body2.split(" ");
          drawRuby(ctx, first!, w / 2, h * 0.82, {
            size: h * 0.045,
            color: WHITE,
            align: "center",
          });
          drawRuby(ctx, rest.join(" "), w / 2, h * 0.93, {
            size: h * 0.045,
            color: WHITE,
            align: "center",
          });
        }
      }}
    />
  );
}

/** スマホから 広がる 音の 輪（3つ。順に 大きく なって うすく なる）。 */
export function SoundRings({ y = 0.14, scale = 1 }: { y?: number; scale?: number }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const geo = useMemo(() => new THREE.TorusGeometry(0.1, 0.006, 6, 32), []);
  const mats = useMemo(
    () =>
      [0, 1, 2].map(
        () =>
          new THREE.MeshBasicMaterial({
            color: "#ffd36b",
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          }),
      ),
    [],
  );
  useEffect(
    () => () => {
      geo.dispose();
      mats.forEach((m) => m.dispose());
    },
    [geo, mats],
  );
  useFrame(({ clock }) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const k = (clock.elapsedTime * 0.8 + i / 3) % 1;
      m.scale.setScalar((0.8 + k * 1.6) * scale);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
    });
  });
  return (
    <group position={[0, y, 0.01]}>
      {mats.map((m, i) => (
        <mesh
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          geometry={geo}
          material={m}
          raycast={() => null}
        />
      ))}
    </group>
  );
}

/** ゆれで 落ちた 書類（床に ちらばった 紙）と、たおれた ファイル。 */
function Fallen() {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const spots: [number, number, number][] = [
      [-3.9, 1.05, 0.3],
      [-3.4, 1.3, -0.6],
      [-2.2, 1.1, 1.2],
      [0.6, 1.2, 0.5],
      [1.3, 1.5, -0.4],
      [2.6, 1.15, 1.6],
      [-4.8, -3.7, 0.9],
      [-4.3, -3.9, -0.3],
      [-0.8, 1.6, 2.3],
    ];
    spots.forEach(([x, z, r], i) =>
      parts.push(
        box(0.21, 0.004, 0.297, i % 3 === 0 ? "#fff8e6" : "#ffffff", {
          pos: [x, 0.006 + i * 0.0006, z],
          rot: [0, r, 0],
        }),
      ),
    );
    // 床に たおれた ファイル（たなの 前）
    parts.push(box(0.32, 0.06, 0.25, "#4f86c6", { pos: [-5.1, 0.03, -3.95], rot: [0, 0.4, 0] }));
    parts.push(box(0.32, 0.06, 0.25, "#e2a33b", { pos: [-4.6, 0.03, -3.75], rot: [0, -0.3, 0] }));
    parts.push(cyl(0.04, 0.1, "#f4f0e6", { pos: [1.15, 0.04, 0.95], rot: [0, 0, Math.PI / 2] }));
    return merge(parts);
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** 電気ストーブ（ついて いる 間は 赤く 光る）。 */
function Stove({ on }: { on: boolean }) {
  const body = useMemo(
    () =>
      merge([
        box(0.46, 0.62, 0.22, "#f1ece2", { pos: [0, 0.36, 0] }),
        box(0.5, 0.05, 0.3, "#d9d2c4", { pos: [0, 0.025, 0] }),
        box(0.38, 0.4, 0.02, "#6b6f78", { pos: [0, 0.38, 0.11] }),
        box(0.06, 0.06, 0.02, "#d9d2c4", { pos: [0.17, 0.62, 0.115] }),
      ]),
    [],
  );
  const glow = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ff7a3a",
        emissive: "#ff5a1f",
        emissiveIntensity: 1.6,
        toneMapped: false,
      }),
    [],
  );
  const off = useMemo(() => new THREE.MeshStandardMaterial({ color: "#8a8f99" }), []);
  useEffect(
    () => () => {
      body.dispose();
      glow.dispose();
      off.dispose();
    },
    [body, glow, off],
  );
  return (
    <group position={BOSAI_STOVE} rotation={[0, Math.PI, 0]}>
      <mesh geometry={body} material={FLAT} />
      {[0.28, 0.38, 0.48].map((y) => (
        <mesh key={y} position={[0, y, 0.125]} material={on ? glow : off} raycast={() => null}>
          <boxGeometry args={[0.32, 0.025, 0.02]} />
        </mesh>
      ))}
      {on && <pointLight position={[0, 0.4, 0.4]} color="#ff8a4a" intensity={0.6} distance={1.6} />}
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[0.6, 0.8, 0.5]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** 非常口の ドア（開くと、おくに 下りる 階段が 見える）と、上の 緑の 図記号。 */
function ExitDoor({ open }: { open: boolean }) {
  const hinge = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = hinge.current;
    if (!g) return;
    const want = open ? -1.45 : 0;
    g.rotation.y += (want - g.rotation.y) * 0.08;
  });
  const exit = t("bosai.exit");
  const z = 4.885;
  return (
    <group>
      {/* ドアの わく */}
      <mesh position={[BOSAI_EXIT_X, 1.07, z + 0.005]} raycast={() => null}>
        <boxGeometry args={[1.06, 2.16, 0.04]} />
        <meshStandardMaterial color="#9aa1ab" metalness={0.3} roughness={0.5} />
      </mesh>
      {/* おくの 階段（開いた 所に 見える 絵。下りる 段と 手すり） */}
      <CanvasPanel
        width={0.92}
        height={2.06}
        ppm={240}
        position={[BOSAI_EXIT_X, 1.05, z - 0.02]}
        rotation={[0, Math.PI, 0]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#dfe3e6";
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 9; i += 1) {
            const y = h * (0.55 + i * 0.05);
            ctx.fillStyle = i % 2 ? "#b9c0c7" : "#c9cfd5";
            ctx.fillRect(w * (0.05 + i * 0.03), y, w * 0.9 - i * w * 0.03, h * 0.05);
          }
          ctx.strokeStyle = "#5f8f6f";
          ctx.lineWidth = w * 0.04;
          ctx.beginPath();
          ctx.moveTo(w * 0.1, h * 0.4);
          ctx.lineTo(w * 0.6, h * 0.95);
          ctx.stroke();
          ctx.fillStyle = "#2f9a5a";
          ctx.fillRect(w * 0.3, h * 0.08, w * 0.4, h * 0.08);
        }}
      />
      {/* ドア（ちょうつがいは 右。開くと 部屋の 方へ 回る） */}
      <group ref={hinge} position={[BOSAI_EXIT_X + 0.46, 0, z - 0.03]}>
        <mesh position={[-0.46, 1.03, 0]}>
          <boxGeometry args={[0.92, 2.06, 0.05]} />
          <meshStandardMaterial color="#c9d2d6" metalness={0.25} roughness={0.5} />
        </mesh>
        <mesh position={[-0.82, 1.0, -0.05]}>
          <boxGeometry args={[0.05, 0.22, 0.05]} />
          <meshStandardMaterial color="#e0c27a" metalness={0.5} roughness={0.3} />
        </mesh>
      </group>
      {/* 上の 緑の 図記号（非常口）と 字 */}
      <CanvasPanel
        width={0.72}
        height={0.3}
        ppm={500}
        emissive
        position={[BOSAI_EXIT_X, 2.4, z - 0.03]}
        rotation={[0, Math.PI, 0]}
        fontText={exit}
        draw={(ctx, w, h) => {
          drawExit(ctx, 0, 0, h * 1.25, h);
          ctx.fillStyle = SIGN_GREEN;
          ctx.fillRect(h * 1.25, 0, w - h * 1.25, h);
          drawRuby(ctx, exit, h * 1.25 + (w - h * 1.25) / 2, h * 0.8, {
            size: h * 0.36,
            color: WHITE,
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** エレベーターの 横の 注意（地震・火事の ときは 使わないで ください）。 */
function ElevatorNote() {
  const note = t("bosai.elevatorNote");
  return (
    <CanvasPanel
      width={0.5}
      height={0.5}
      ppm={600}
      position={[BOSAI_ELEVATOR_X + 0.98, 1.55, 4.875]}
      rotation={[0, Math.PI, 0]}
      fontText={note}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#b8323f";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = w * 0.03;
        ctx.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
        // ✕ の ついた エレベーター（箱と 上下の 三角）
        ctx.fillStyle = WHITE;
        ctx.fillRect(w * 0.36, h * 0.12, w * 0.28, h * 0.34);
        ctx.fillStyle = "#b8323f";
        ctx.fillRect(w * 0.4, h * 0.16, w * 0.09, h * 0.26);
        ctx.fillRect(w * 0.51, h * 0.16, w * 0.09, h * 0.26);
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = w * 0.035;
        ctx.beginPath();
        ctx.moveTo(w * 0.28, h * 0.1);
        ctx.lineTo(w * 0.72, h * 0.48);
        ctx.moveTo(w * 0.72, h * 0.1);
        ctx.lineTo(w * 0.28, h * 0.48);
        ctx.stroke();
        const [a, b] = splitNote(note);
        drawRuby(ctx, a, w / 2, h * 0.7, { size: h * 0.085, color: WHITE, align: "center" });
        drawRuby(ctx, b, w / 2, h * 0.88, { size: h * 0.085, color: WHITE, align: "center" });
      }}
    />
  );
}

/** 「地震・火事の ときは」「使わないで ください」の 2行に 分ける（最後の 空白の 前で 2つ）。 */
function splitNote(s: string): [string, string] {
  const words = s.split(" ");
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(" "), words.slice(half).join(" ")];
}

/** 避難訓練の はり紙（右の かべ。3つの 動き）。 */
function DrillPoster() {
  const title = t("bosai.poster.title");
  const lines = [t("bosai.poster.l1"), t("bosai.poster.l2"), t("bosai.poster.l3")];
  return (
    <CanvasPanel
      width={0.46}
      height={0.62}
      ppm={560}
      position={BOSAI_POSTER}
      rotation={[0, -Math.PI / 2, 0]}
      fontText={title + lines.join("")}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffdf4";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#e0723a";
        ctx.fillRect(0, 0, w, h * 0.2);
        drawRuby(ctx, title, w / 2, h * 0.16, { size: h * 0.075, color: WHITE, align: "center" });
        lines.forEach((l, i) => {
          const y = h * (0.36 + i * 0.21);
          ctx.fillStyle = ["#2d6aa3", "#2f7d5b", "#9a6a12"][i]!;
          ctx.beginPath();
          ctx.arc(w * 0.14, y - h * 0.025, h * 0.045, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = WHITE;
          ctx.font = `800 ${h * 0.05}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.fillText(String(i + 1), w * 0.14, y - h * 0.008);
          drawRuby(ctx, l, w * 0.25, y, { size: h * 0.058, color: "#3b2c23" });
        });
      }}
    />
  );
}

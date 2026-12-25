import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { DEFAULT_AVATAR, type AvatarConfig, useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { applyYubinFx, initialYubin, type YubinState } from "@/stages/life/yubin-state";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { placePlayer } from "@/three/player";
import {
  CARD_POS,
  CARRIER,
  ENV_CARRIER,
  ENV_HELD,
  ME_AT,
  MONITOR,
} from "@/stages/life/yubin-parts";

/**
 * 不在票と 再配達の ステージの 後半（次の 日の 夜。自分の 部屋。docs/design/08_ランチと飲み会.md §5-7）。
 * ステージ1の 家（HomeScene）に yubin を わたすと、ここの 物が 足される（インターホン・配達の 人・封筒・キャッシュカード）。
 *
 * 台本との 約束:
 *   地点: living（部屋の まん中）
 *   アップ: intercom・genkan-yubin・card
 *   押せる 物: intercom・door（HomeScene の 玄関の ドア）・envelope
 *   演出（fx）: ring・intercom-on・intercom-off・open-door・receive・close-door・open-envelope
 */

/** 配達の 人（名前の 無い 人）。こい 紺の 上着と ぼうし（実在の 会社の 色・しるしは 使わない）。 */
const CARRIER_LOOK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "jacket",
  figure: "m",
  hair: "#3b2a24",
  hairStyle: "twoblock",
  height: 172,
  eyes: "softRound",
  coat: "#2f4f7f",
  pants: "#39424e",
  hat: "cap",
  hatColor: "#2f4f7f",
  bag: true,
  eyebrow: "strong",
  mouth: "open",
  bagStyle: "messenger",
  bagColor: "#6b4a30",
} as AvatarConfig;

const WHITE = "#ffffff";

export function YubinHomeExtras() {
  const [st, setSt] = useState<YubinState>(initialYubin);
  useEffect(
    () =>
      onFx((id) => {
        setSt((s) => applyYubinFx(s, id));
        // ドアを 開けたら、1歩 下がって ろうかに 立つ（配達の 人が 玄関に 入る）
        if (id === "open-door") placePlayer(ME_AT[0], ME_AT[1], Math.PI / 2);
      }),
    [],
  );
  const waiting = usePlay((s) => s.waitingFor);
  const line = usePlay((s) => s.line);

  return (
    <>
      <Interactable
        id="intercom"
        approach={[1.4, -1.85]}
        marker={[MONITOR[0], MONITOR[1] + 0.25, MONITOR[2] + 0.05]}
        disabled={waiting !== "click:intercom"}
      >
        <Monitor mode={st.monitor} />
      </Interactable>

      {/* ドアの 外（夜の ろうか）。開いて いる 間だけ */}
      {st.door === "open" && (
        <mesh position={[3.13, 1.0, 1.4]} rotation={[0, -Math.PI / 2, 0]} raycast={() => null}>
          <planeGeometry args={[0.9, 2.0]} />
          <meshBasicMaterial color="#5a6b8f" />
        </mesh>
      )}
      {st.door === "open" && (
        <group position={CARRIER} rotation={[0, -Math.PI / 2, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={CARRIER_LOOK}
              motion={line?.who === "haitatsu" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
        </group>
      )}
      {st.envelope !== "open" && (st.door === "open" || st.envelope === "held") && (
        <Envelope st={st} clickable={waiting === "click:envelope"} />
      )}
      {st.envelope === "open" && <CashCard />}
    </>
  );
}

/** インターホンの 親機（こい 地の 画面。鳴る と 青く 光り、話す と 配達の 人が うつる）。 */
function Monitor({ mode }: { mode: YubinState["monitor"] }) {
  const [blink, setBlink] = useState(true);
  useEffect(() => {
    if (mode !== "ring") return;
    const timer = window.setInterval(() => setBlink((b) => !b), 450);
    return () => window.clearInterval(timer);
  }, [mode]);
  const frame = useMemo(
    () =>
      merge([
        box(0.34, 0.24, 0.04, "#f3f1ec", { pos: [0, 0, 0.02] }),
        box(0.06, 0.024, 0.012, "#9fd3f2", { pos: [0.1, -0.095, 0.045] }),
        box(0.06, 0.024, 0.012, "#f2b0a3", { pos: [-0.1, -0.095, 0.045] }),
      ]),
    [],
  );
  useEffect(() => () => frame.dispose(), [frame]);
  const call = t("yubin.intercom.call");
  const talk = t("yubin.intercom.talk");
  return (
    <group position={MONITOR}>
      <mesh geometry={frame} material={FLAT} />
      <CanvasPanel
        width={0.22}
        height={0.15}
        ppm={1600}
        position={[0, 0.015, 0.042]}
        emissive
        deps={[mode, blink]}
        fontText={call + talk}
        draw={(ctx, w, h) => {
          if (mode === "off") {
            ctx.fillStyle = "#26303a";
            ctx.fillRect(0, 0, w, h);
            return;
          }
          // 玄関の 前の カメラの 絵（夜の ろうかと 配達の 人。字は こい 地に 白）
          const g = ctx.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, "#4a6286");
          g.addColorStop(1, "#7a8fb0");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#f6e7b0";
          ctx.beginPath();
          ctx.arc(w * 0.82, h * 0.2, h * 0.07, 0, Math.PI * 2);
          ctx.fill();
          // 人（ぼうし・顔・上着・封筒）
          ctx.fillStyle = "#2f4f7f";
          ctx.fillRect(w * 0.36, h * 0.62, w * 0.28, h * 0.38);
          ctx.fillStyle = "#f4d2b6";
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.47, h * 0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#2f4f7f";
          ctx.fillRect(w * 0.4, h * 0.27, w * 0.2, h * 0.09);
          ctx.fillRect(w * 0.5, h * 0.33, w * 0.13, h * 0.04);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(w * 0.43, h * 0.72, w * 0.16, h * 0.12);
          // 上の 帯（呼び出し／通話）
          ctx.fillStyle = mode === "ring" && blink ? "#d9534f" : "#1f6f4a";
          ctx.fillRect(0, 0, w, h * 0.2);
          drawRuby(ctx, mode === "ring" ? call : talk, w / 2, h * 0.17, {
            size: h * 0.11,
            color: WHITE,
            rubyColor: WHITE,
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** 書留の 封筒（白。窓の 所に 名前）。 */
function Envelope({ st, clickable }: { st: YubinState; clickable: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const target = useMemo(
    () => new THREE.Vector3(...(st.envelope === "held" ? ENV_HELD : ENV_CARRIER)),
    [st.envelope],
  );
  const first = useRef(true);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    if (first.current) {
      g.position.copy(target);
      first.current = false;
    }
    g.position.lerp(target, 0.12);
    g.rotation.y = st.envelope === "held" ? Math.sin(clock.elapsedTime * 1.5) * 0.15 : 0;
  });
  const kind = t("yubin.slip.kindValue");
  return (
    <Interactable
      id="envelope"
      marker={[ENV_HELD[0], ENV_HELD[1] + 0.3, ENV_HELD[2]]}
      disabled={!clickable}
    >
      <group ref={ref}>
        <mesh>
          <boxGeometry args={[0.3, 0.2, 0.012]} />
          <meshStandardMaterial color="#fbfbf7" />
        </mesh>
        <CanvasPanel
          width={0.28}
          height={0.18}
          ppm={900}
          position={[0, 0, 0.007]}
          fontText={kind}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fbfbf7";
            ctx.fillRect(0, 0, w, h);
            // 「簡易書留」の 赤い 帯（ふちどり）
            ctx.strokeStyle = "#c0392b";
            ctx.lineWidth = h * 0.03;
            ctx.strokeRect(w * 0.05, h * 0.08, w * 0.4, h * 0.25);
            drawRuby(ctx, kind, w * 0.25, h * 0.28, {
              size: h * 0.12,
              color: "#c0392b",
              align: "center",
            });
            // 窓（あて名）
            ctx.fillStyle = "#e9eef3";
            ctx.fillRect(w * 0.12, h * 0.48, w * 0.6, h * 0.34);
          }}
        />
        {/* 押しやすい 大きさ */}
        <mesh>
          <boxGeometry args={[0.42, 0.34, 0.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </Interactable>
  );
}

/** 封筒から 出た キャッシュカード（銀行の 名前と、自分の 名前。区役所・銀行で 書いた 名前は 保存 しないので プロフィールの 名前）。 */
function CashCard() {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    g.position.y = CARD_POS[1] + Math.sin(clock.elapsedTime * 2) * 0.008;
    g.rotation.y = Math.sin(clock.elapsedTime * 0.8) * 0.12;
  });
  return (
    <group ref={ref} position={CARD_POS}>
      <CashFace width={0.34} height={0.215} emissive />
    </group>
  );
}

/** キャッシュカードの 面（作り物の 銀行）。郵便局の 窓口（HonninParts.tsx）でも 使う。 */
export function CashFace({
  width,
  height,
  emissive = false,
  position,
}: {
  width: number;
  height: number;
  emissive?: boolean;
  position?: [number, number, number];
}) {
  const name = useGame((s) => s.profile.name) || t("yubin.slip.youName");
  const bank = t("ginko.sign");
  const title = t("yubin.card.title");
  return (
    <CanvasPanel
      width={width}
      height={height}
      ppm={1400}
      emissive={emissive}
      position={position}
      deps={[name]}
      fontText={bank + title + name}
      draw={(ctx, w, h) => {
        // 緑の カード（銀行の 看板と 同じ 色。こい 地に 白い 字）
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#2f7d5b");
        g.addColorStop(1, "#5bb489");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, bank, w * 0.06, h * 0.24, {
          size: h * 0.12,
          color: WHITE,
          rubyColor: WHITE,
        });
        drawRuby(ctx, title, w * 0.94, h * 0.24, {
          size: h * 0.08,
          color: WHITE,
          rubyColor: WHITE,
          align: "right",
        });
        // IC チップ
        ctx.fillStyle = "#e8c66a";
        ctx.fillRect(w * 0.08, h * 0.38, w * 0.14, h * 0.2);
        ctx.strokeStyle = "#b8963a";
        ctx.lineWidth = 2;
        ctx.strokeRect(w * 0.08, h * 0.38, w * 0.14, h * 0.2);
        // 名前（長い ときは 小さく）
        const base = h * 0.1;
        const wide = measureRuby(ctx, name, { size: base, color: WHITE });
        const fit = wide > w * 0.84 ? (base * w * 0.84) / wide : base;
        drawRuby(ctx, name, w * 0.08, h * 0.88, { size: fit, color: WHITE, rubyColor: WHITE });
      }}
    />
  );
}

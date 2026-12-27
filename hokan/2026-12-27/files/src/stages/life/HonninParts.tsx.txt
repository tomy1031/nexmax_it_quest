import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT } from "@/factory/kit";
import { IcocaCard } from "@/factory/small-parts";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { CardBack } from "@/stages/life/KuyakushoScene";
import { cardStandGeometry } from "@/stages/life/kuyakusho-parts";
import { PO_COUNTER_Y } from "@/stages/life/yubinkyoku-parts";
import { CashFace } from "@/stages/life/YubinHome";
import { applyHonninFx, initialHonnin } from "@/stages/life/yubin-state";
import { usePlay } from "@/stages/play-store";
import { Interactable } from "@/three/Interactable";
import type { Layout, V3 } from "@/three/layout";

/**
 * 本人限定受取（不在票の ステージの s05。docs/design/08_ランチと飲み会.md §5-7）。
 * 郵便局の 中（YubinkyokuScene。国際郵便と 同じ 部屋）に、お知らせの 紙・カード 3まい・封筒を 足す。
 * 進むのに 要る 字（だれが 受け取れるか・要る 物・カードの 名前）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   アップ: honnin-kami（お知らせの 紙を 右に）・honnin-cards・honnin-ura
 *   押せる 物: madoguchi-1〜3・card-zairyu・card-cash・card-teiki・card-ura
 *   演出（fx）: yubin-state.ts の applyHonninFx
 */
const WHITE = "#ffffff";
const INK = "#26364d";
const NAVY = "#2f4f7f";

const KAMI: V3 = [1.0, 1.5, 0.1];
const KAMI_W = 0.74;
const KAMI_H = 0.84;
/** カード（台の 上に 立てる。左から キャッシュカード・在留カード・定期券）。 */
const CARD_X = { cash: -1.24, zairyu: -0.84, teiki: -0.44 };
const CARD_Z = -2.08;
const CARD_W = 0.32;
const CARD_H = 0.2;
const mid: V3 = [CARD_X.zairyu, PO_COUNTER_Y, CARD_Z];

export const HONNIN_SHOTS: Layout["shots"] = {
  // 紙を 右に、窓口を 左に。下は セリフと 選ぶ 箱が 出るので、紙は 画面の 上に よせる
  "honnin-kami": {
    pos: [KAMI[0] - 0.55, KAMI[1] - 0.16, KAMI[2] + 1.75],
    look: [KAMI[0] - 0.55, KAMI[1] - 0.16, KAMI[2]],
    fov: 46,
  },
  "honnin-cards": {
    pos: [mid[0], mid[1] + 0.42, mid[2] + 1.05],
    look: [mid[0], mid[1] + 0.13, mid[2]],
    fov: 42,
  },
  "honnin-ura": {
    pos: [mid[0], mid[1] + 0.2, mid[2] + 0.5],
    look: [mid[0], mid[1] + 0.06, mid[2]],
    fov: 42,
  },
};

export function HonninParts() {
  const [st, setSt] = useState(initialHonnin);
  useEffect(() => onFx((id) => setSt((s) => applyHonninFx(s, id))), []);
  const waiting = usePlay((s) => s.waitingFor);
  const pick = waiting === "click:card-zairyu";
  const stand = useMemo(() => cardStandGeometry(CARD_W, CARD_H), []);
  useEffect(() => () => stand.dispose(), [stand]);
  const kami = useRef<THREE.Group>(null);
  const card = useRef<THREE.Group>(null);
  const env = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const e = clock.elapsedTime;
    if (kami.current) kami.current.position.y = KAMI[1] + Math.sin(e * 1.6) * 0.008;
    if (env.current) env.current.position.y = mid[1] + 0.2 + Math.sin(e * 1.6) * 0.008;
    if (card.current)
      card.current.rotation.y = THREE.MathUtils.lerp(
        card.current.rotation.y,
        st.cards === "ura" ? Math.PI : 0,
        0.14,
      );
  });
  return (
    <>
      <Youi />
      {st.paper && (
        <group ref={kami} position={KAMI}>
          <Kami />
        </group>
      )}
      {st.cards === "choose" &&
        (["cash", "teiki"] as const).map((id) => (
          <Interactable
            key={id}
            id={`card-${id}`}
            marker={[CARD_X[id], mid[1] + 0.3, CARD_Z]}
            disabled={!pick}
          >
            <group position={[CARD_X[id], PO_COUNTER_Y, CARD_Z]}>
              <mesh geometry={stand} material={FLAT} />
              {id === "cash" ? (
                <CashFace width={CARD_W} height={CARD_H} position={[0, CARD_H / 2, 0.004]} />
              ) : (
                <group position={[0, CARD_H / 2 + 0.012, 0.004]} scale={CARD_W / 0.3424}>
                  <IcocaCard position={[0, 0, 0]} />
                </group>
              )}
            </group>
          </Interactable>
        ))}
      {st.cards !== "none" && (
        <Interactable
          id={st.cards === "choose" ? "card-zairyu" : "card-ura"}
          marker={[CARD_X.zairyu, mid[1] + 0.3, CARD_Z]}
          disabled={!pick && waiting !== "click:card-ura"}
        >
          <group ref={card} position={mid}>
            <mesh geometry={stand} material={FLAT} />
            <ZairyuFront />
            <group position={[0, 0, -0.018]} rotation={[0, Math.PI, 0]}>
              <CardBack written />
            </group>
          </group>
        </Interactable>
      )}
      {st.envelope && (
        <group ref={env} position={[mid[0], mid[1] + 0.2, mid[2] + 0.1]}>
          <Envelope />
        </group>
      )}
    </>
  );
}

/** 入らない ときは 字を 小さく する。 */
function fit(ctx: CanvasRenderingContext2D, text: string, size: number, room: number): number {
  const w = measureRuby(ctx, text, { size, color: INK });
  return w > room ? (size * room) / w : size;
}

/** 「到着通知書」（本人限定受取の お知らせ。作り物の 見た目。実在の 会社の しるしは 描かない）。 */
function Kami() {
  const name = useGame((s) => s.profile.name) || t("yubin.slip.youName");
  const title = t("honnin.title");
  const rows = [
    [t("yubin.slip.to"), `${name} ${t("yubin.slip.sama")}`],
    [t("yubin.slip.from"), t("honnin.from")],
    [t("yubin.slip.kind"), t("honnin.kind")],
    [t("honnin.who"), t("honnin.whoValue")],
    [t("honnin.where"), t("honnin.whereValue")],
    [t("honnin.need"), t("honnin.needValue")],
  ] as const;
  const back = t("honnin.kigen");
  return (
    <CanvasPanel
      width={KAMI_W}
      height={KAMI_H}
      ppm={1050}
      emissive
      deps={[name]}
      fontText={title + back + rows.flat().join("")}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffdf6";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, w, h * 0.13);
        drawRuby(ctx, title, w / 2, h * 0.108, {
          size: h * 0.06,
          color: WHITE,
          rubyColor: WHITE,
          align: "center",
        });
        const L = w * 0.05;
        const R = w * 0.95;
        rows.forEach(([label, value], i) => {
          const y = h * (0.235 + i * 0.118);
          if (i === 3) {
            ctx.fillStyle = "#fde3df";
            ctx.fillRect(L - w * 0.02, y - h * 0.076, R - L + w * 0.04, h * 0.1);
          }
          const lo = { size: h * 0.032, color: "#4a5b78" };
          drawRuby(ctx, label, L, y, lo);
          drawRuby(ctx, value, R, y, {
            size: fit(ctx, value, h * 0.044, R - L - measureRuby(ctx, label, lo) - w * 0.04),
            color: i === 3 ? "#b03a2e" : INK,
            align: "right",
          });
          ctx.fillStyle = "#d5deea";
          ctx.fillRect(L, y + h * 0.026, R - L, h * 0.003);
        });
        drawRuby(ctx, back, w / 2, h * 0.955, {
          size: fit(ctx, back, h * 0.032, w * 0.92),
          color: "#b03a2e",
          align: "center",
        });
      }}
    />
  );
}

/** 在留カードの 表（作り物。本物の 模様・ロゴ・番号は 描かない）。 */
function ZairyuFront() {
  const name = useGame((s) => s.profile.name) || t("yubin.slip.youName");
  const title = t("honnin.zairyu");
  const nameL = t("honnin.name");
  return (
    <CanvasPanel
      width={CARD_W}
      height={CARD_H}
      ppm={2400}
      position={[0, CARD_H / 2, 0.004]}
      deps={[name]}
      fontText={title + nameL + name}
      draw={(ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#e6f1fa");
        g.addColorStop(1, "#d9ecdf");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, w, h * 0.25);
        drawRuby(ctx, title, w * 0.05, h * 0.21, {
          size: h * 0.12,
          color: WHITE,
          rubyColor: WHITE,
        });
        drawRuby(ctx, nameL, w * 0.05, h * 0.44, { size: h * 0.07, color: "#4a5b78" });
        drawRuby(ctx, name, w * 0.05, h * 0.6, {
          size: fit(ctx, name, h * 0.1, w * 0.58),
          color: INK,
        });
        ctx.fillStyle = "#b9cbdc";
        for (let i = 0; i < 3; i += 1)
          ctx.fillRect(w * 0.05, h * (0.7 + i * 0.09), w * (0.52 - i * 0.08), h * 0.03);
        // 写真（顔の 形だけ）
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(w * 0.7, h * 0.32, w * 0.25, h * 0.58);
        ctx.fillStyle = "#8aa3bd";
        ctx.beginPath();
        ctx.arc(w * 0.825, h * 0.53, h * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(w * 0.825, h * 0.9, w * 0.1, h * 0.2, 0, Math.PI, Math.PI * 2);
        ctx.fill();
      }}
    />
  );
}

/** 受け取った 封筒（カード会社から）。 */
function Envelope() {
  const from = t("honnin.from");
  const kind = t("honnin.kind");
  return (
    <>
      <mesh position={[0, 0, -0.008]} raycast={() => null}>
        <boxGeometry args={[0.46, 0.28, 0.012]} />
        <meshStandardMaterial color="#f7f4ea" />
      </mesh>
      <CanvasPanel
        width={0.45}
        height={0.27}
        ppm={1500}
        fontText={from + kind}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffdf6";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#b03a2e";
          ctx.fillRect(w * 0.05, h * 0.09, w * 0.52, h * 0.24);
          drawRuby(ctx, kind, w * 0.31, h * 0.28, {
            size: h * 0.12,
            color: WHITE,
            rubyColor: WHITE,
            align: "center",
          });
          drawRuby(ctx, from, w * 0.94, h * 0.88, { size: h * 0.12, color: INK, align: "right" });
          ctx.strokeStyle = "#cbbf9f";
          ctx.lineWidth = h * 0.012;
          ctx.strokeRect(0, 0, w, h);
        }}
      />
    </>
  );
}

/** 「受け取る とき 要る 物」の 掲示（左の かべ。国際郵便の ねだんの 表の 代わり）。 */
function Youi() {
  const title = t("honnin.poster");
  const rows = [
    ["📄", t("honnin.poster1")],
    ["🪪", t("honnin.poster2")],
    ["✍️", t("honnin.poster3")],
  ] as const;
  return (
    <CanvasPanel
      width={1.7}
      height={1.0}
      ppm={460}
      position={[-4.48, 1.75, -0.9]}
      rotation={[0, Math.PI / 2, 0]}
      fontText={title + rows.map((r) => r[1]).join("")}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffdf6";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, w, h * 0.24);
        drawRuby(ctx, title, w / 2, h * 0.19, {
          size: h * 0.11,
          color: WHITE,
          rubyColor: WHITE,
          align: "center",
        });
        rows.forEach(([icon, text], i) => {
          const y = h * (0.44 + i * 0.23);
          ctx.font = `${h * 0.13}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "alphabetic";
          ctx.fillText(icon, w * 0.12, y);
          drawRuby(ctx, text, w * 0.24, y, { size: h * 0.1, color: INK });
        });
      }}
    />
  );
}

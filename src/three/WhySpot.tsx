import { Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { AR_RUBY, drawRuby } from "@/factory/text-canvas";
import { t, type UiKey } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { playActions, usePlay } from "@/stages/play-store";
import { Interactable, type MarkerTone } from "@/three/Interactable";
import type { V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 店の 中に かくした「日本の なぜ？」の 印（docs/design/07_好奇心と日本の生活.md §6）。
 * 物（おしぼり・のれん・赤ちょうちん など）の そばの むらさきの 印を 押すと、カードが 出て、ずかんに 集まる。
 * 台本は 待たない（進むのに 要らない。見つけた 人だけの 楽しみ）。セリフや 画面が 出て いる 間は 押せない。
 * クリックは Interactable（VR では コントローラーの 光線に 置きかえる）。
 */
export function WhySpot({
  why,
  position,
  size = [0.4, 0.4, 0.4],
  markerUp = 0.12,
  tone = "why",
  near = BASHO_NEAR,
}: {
  /** content/whys.json の id。 */
  why: string;
  /** 物の まん中（世界の 座標）。 */
  position: V3;
  /** 押せる 広さ（横・たて・おく行き）。 */
  size?: V3;
  /** 印を、押せる 箱の 上から どれだけ 上に 出すか。 */
  markerUp?: number;
  /** 印の 形と 色。why = むらさきの 印（日本の なぜ？）／basho = 桃色の ピン（町の 場所。id は basho- で 始まる）。 */
  tone?: Extract<MarkerTone, "why" | "basho">;
  /**
   * basho だけ: ピンと 札を 出す 近さ（自分から 物までの 横の きょり。m）。遠くの ピンが 関係 ない 所に
   * うかんで 見えない ように、近づいた ときだけ 出す（tomy さん 2026-12-16「横断歩道の 向こう側や 関係ない 所に…」）。
   */
  near?: number;
}) {
  const id = `why-${why}`;
  const basho = tone === "basho";
  const busy = usePlay((s) =>
    Boolean(s.line || s.panel || s.choice || s.verdict || s.tip || s.wordCard || s.why),
  );
  useEffect(
    () =>
      questEvents.on((name) => {
        if (name === `click:${id}`) playActions.openWhy(why);
      }),
    [id, why],
  );
  // 町の 場所: 近い ときだけ ピンと 札を 出す（出たり 消えたり しない ように、1m の 余裕を もつ）
  const [close, setClose] = useState(!basho);
  useFrame(() => {
    if (!basho) return;
    const d = Math.hypot(player.pos.x - position[0], player.pos.z - position[2]);
    if (!close && d < near) setClose(true);
    else if (close && d > near + 1) setClose(false);
  });
  useEffect(() => {
    if (!basho || !close) return;
    visibleBashoTags.add(why);
    return () => void visibleBashoTags.delete(why);
  }, [basho, close, why]);
  return (
    <Interactable
      id={id}
      marker={[position[0], position[1] + size[1] / 2 + markerUp, position[2]]}
      tone={tone}
      disabled={busy || !close}
      keepMarker={basho && close}
    >
      <mesh position={position}>
        <boxGeometry args={size} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {basho && close && (
        <BashoTag
          why={why}
          position={[position[0], position[1] + size[1] / 2 + markerUp + 0.78, position[2]]}
        />
      )}
    </Interactable>
  );
}

/** 町の 場所の ピンと 札を 出す 近さ（m）。歩く 道から 建物が 分かる くらいの きょり。 */
const BASHO_NEAR = 24;

/** いま 出て いる 札（場所の id）。テストで 札が 出た ことを 確かめる（window.__quest.bashoTags）。 */
export const visibleBashoTags = new Set<string>();

/**
 * 町の 場所の ピンの 上の 札（「神社」「交番」など。ふりがなは 読み方の データから）。
 * tomy さん 2026-12-16「変な 地図みたいな 📍 … 何を 指して いるのか わからない」で 足した。
 * いつも こちらを 向く（Billboard）。押すと ピンと 同じ（Interactable の 中に 置く）。
 */
function BashoTag({ why, position }: { why: string; position: V3 }) {
  const name = t(`basho.pin.${why}` as UiKey) ?? t("why.unknown");
  const width = 0.62 + [...name].length * 0.34;
  return (
    <Billboard position={position}>
      <CanvasPanel
        width={width}
        height={0.62}
        ppm={260}
        emissive
        transparent
        fontText={name}
        deps={[name]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#c4467e";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = h * 0.08;
          ctx.beginPath();
          ctx.roundRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9, h * 0.45);
          ctx.fill();
          ctx.stroke();
          drawRuby(ctx, name, w / 2, h * 0.8, {
            size: h * 0.46,
            color: "#ffffff",
            rubyColor: AR_RUBY,
            align: "center",
          });
        }}
      />
    </Billboard>
  );
}

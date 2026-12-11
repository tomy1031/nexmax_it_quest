import { useEffect } from "react";
import { questEvents } from "@/stages/events";
import { playActions, usePlay } from "@/stages/play-store";
import { Interactable, type MarkerTone } from "@/three/Interactable";
import type { V3 } from "@/three/layout";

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
}) {
  const id = `why-${why}`;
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
  return (
    <Interactable
      id={id}
      marker={[position[0], position[1] + size[1] / 2 + markerUp, position[2]]}
      tone={tone}
      disabled={busy}
    >
      <mesh position={position}>
        <boxGeometry args={size} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </Interactable>
  );
}

import { useEffect } from "react";
import { questEvents } from "@/stages/events";
import { playActions, usePlay } from "@/stages/play-store";
import { Interactable } from "@/three/Interactable";
import type { V3 } from "@/three/layout";

/**
 * 3D の 中の 看板・メニューの 字に 重ねる「ことばの 印」（docs/design/04_ことばと読む補助.md §3）。
 * 押すと、セリフの 中の 言葉と 同じ ことばの カードが 出て、ことばノートに 入る（町と 店が 辞書に なる）。
 * 台本は 待たない（進むのに 要らない。見つけた 人だけが 押す）。セリフや 画面が 出て いる 間は 押せない。
 * クリックは Interactable（VR では コントローラーの 光線に 置きかえる）。
 */
export function WordSpot({
  word,
  position,
  size,
  rotationY = 0,
  markerUp = 0.1,
  marker,
}: {
  /** content/words.json の id。 */
  word: string;
  /** 看板の 字の まん中（世界の 座標）。 */
  position: V3;
  /** 押せる 広さ（看板の 横・たて）。 */
  size: [number, number];
  rotationY?: number;
  /** 印を、看板の 上の はしから どれだけ 上に 出すか。 */
  markerUp?: number;
  /** 印の 場所を 自分で 決める とき（看板の 横に 出す など）。 */
  marker?: V3;
}) {
  const id = `word-${word}`;
  // 押せる 間だけ 印を 出す（セリフ・画面が 出て いる 間は、クリックが「つぎへ」に なるので 押せない）
  const busy = usePlay((s) =>
    Boolean(s.line || s.panel || s.choice || s.verdict || s.tip || s.why),
  );
  useEffect(
    () =>
      questEvents.on((name) => {
        if (name === `click:${id}`) playActions.openWord(word);
      }),
    [id, word],
  );
  return (
    <Interactable
      id={id}
      marker={marker ?? [position[0], position[1] + size[1] / 2 + markerUp, position[2]]}
      tone="word"
      disabled={busy}
    >
      <mesh position={position} rotation={[0, rotationY, 0]}>
        <boxGeometry args={[size[0], size[1], 0.06]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </Interactable>
  );
}

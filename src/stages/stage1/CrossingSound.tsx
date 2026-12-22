import { useEffect, useRef } from "react";
import type { CarLight, PedLight } from "@/factory/street-parts";
import { createCrossingPlayer, crossingSounds, type CrossingPlayer } from "@/lib/street-sound";
import { player } from "@/three/player";

/** 横断歩道の 音を 鳴らす（絵は 出さない）。信号の 色と、自分の 位置だけで 決まる。 */
export function CrossingSound({
  ped,
  car,
  waiting,
}: {
  ped: PedLight;
  car: CarLight;
  waiting: boolean;
}) {
  const sounds = useRef(crossingSounds(ped, car, waiting));
  const ref = useRef<CrossingPlayer | null>(null);

  useEffect(() => {
    const p = createCrossingPlayer();
    ref.current = p;
    if (!p) return;
    const tick = () => p.update(sounds.current, player.pos.x);
    tick();
    const timer = window.setInterval(tick, 200);
    return () => {
      window.clearInterval(timer);
      p.dispose();
      ref.current = null;
    };
  }, []);

  useEffect(() => {
    sounds.current = crossingSounds(ped, car, waiting);
    ref.current?.update(sounds.current, player.pos.x);
  }, [ped, car, waiting]);

  useEffect(() => {
    if (waiting) ref.current?.press();
  }, [waiting]);

  return null;
}

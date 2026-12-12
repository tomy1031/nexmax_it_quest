import { useEffect, useState } from "react";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";

/** ヘンディさんが 折り返しの 電話を かけて いるか（台本の fx "hendy-call" から）。 */
export function useHendyCalling(): boolean {
  const stageId = usePlay((s) => s.stageId);
  const [calling, setCalling] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "hendy-call") setCalling(true);
      }),
    [],
  );
  return (stageId === "denwa" || stageId === "denwa-adv" || stageId === "toritsugi") && calling;
}

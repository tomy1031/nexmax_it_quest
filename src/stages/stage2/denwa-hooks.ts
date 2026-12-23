import { useEffect, useState } from "react";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";

/** ヘンディさんが 折り返しの 電話を かけて いるか（台本の fx "hendy-call" から）。 */
export function useHendyCalling(): boolean {
  const stageId = usePlay((s) => s.stageId);
  const sectionId = usePlay((s) => s.sectionId);
  const [calling, setCalling] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "hendy-call") setCalling(true);
      }),
    [],
  );
  // 上級の 次の 日（s04）は、もう 電話を して いない
  if (sectionId === "s04-orikaeshi") return false;
  return (stageId === "denwa" || stageId === "denwa-adv" || stageId === "toritsugi") && calling;
}

import { useEffect } from "react";
import { objectiveHintLevel } from "@/lib/hint-ladder";
import { usePlay } from "@/stages/play-store";

/**
 * 台本（runner）の 外で 3D の 目当てを 出す 所（TesterController など）の ヒントの 時計。
 * key が 変わる たびに 0 から 数え、25・45・70秒で hintLevel を 1段ずつ 上げる（runner と 同じ 決まり。
 * docs/design/12_1日目の流れ.md §3-1）。key が null の 間は 数えない。
 */
export function useObjectiveHintClock(key: string | null, count: number): void {
  useEffect(() => {
    usePlay.setState({ hintLevel: 0 });
    if (key === null || count === 0) return;
    const fast = new URLSearchParams(window.location.search).get("fast") === "1";
    const started = Date.now();
    const id = window.setInterval(() => {
      const level = objectiveHintLevel((Date.now() - started) / 1000, count, fast);
      if (level > usePlay.getState().hintLevel) usePlay.setState({ hintLevel: level });
    }, 500);
    return () => window.clearInterval(id);
  }, [key, count]);
}

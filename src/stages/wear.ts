import { useMemo } from "react";
import type { Beat, Section, StageFile } from "@/content/schema";
import { plazaLook, wornLook, type Wear } from "@/lib/outfit";
import { useGame, type AvatarConfig } from "@/lib/store";
import { usePlay } from "@/stages/play-store";

/** いま ステージの 中で 着て いる 見た目（保存した アバター ＋ 台本の wear）。 */
export function wornNow(): AvatarConfig {
  return wornLook(useGame.getState().avatar, usePlay.getState().wear);
}

export function useWornAvatar(): AvatarConfig {
  const saved = useGame((s) => s.avatar);
  const wear = usePlay((s) => s.wear);
  // 図書館など ステージの 外では、広場と 同じ 服（はじめの 寝巻きで 歩かない）
  const outside = usePlay((s) => s.stageId === "");
  return useMemo(
    () => (outside && !wear ? plazaLook(saved) : wornLook(saved, wear)),
    [saved, wear, outside],
  );
}

/** 学生が 自分で 着がえた。次の wear までは 選んだ 服で 歩く（着がえたのに 変わらない、を なくす）。 */
export function changeClothes(): void {
  if (usePlay.getState().wear) usePlay.setState({ wear: null });
}

/** 学生が 服を 選ぶ 画面（入社式の 日の 着がえ）。 */
export function isDressBeat(b: Beat): boolean {
  return b.t === "panel" && b.id === "avatar" && (b.mode === "suit" || b.mode === "today");
}

/** 場面に 入った ときに もう 着て いる 服（はじめの 会話や 画面より 前の wear）。 */
export function entryWear(section: Section): Wear | null {
  for (const b of section.beats) {
    if (b.t === "wear") return { outfit: b.outfit, style: b.style, color: b.color };
    if (b.t === "say" || b.t === "panel" || b.t === "wait" || b.t === "objective") return null;
  }
  return null;
}

/**
 * 途中の 場面（index）から 始めた ときの 服。前の 場面の 終わりに 着て いた 服に する。
 * 着がえの 画面の あとなら 自分で 選んだ 服。ただし 寝巻きの ままなら スーツ（駅で 寝巻きに ならないように）。
 */
export function wearAt(stage: StageFile, index: number, saved: AvatarConfig): Wear | null {
  let wear: Wear | null = null;
  let dressed = false;
  for (const s of stage.sections.slice(0, index))
    for (const b of s.beats) {
      if (b.t === "wear") wear = { outfit: b.outfit, style: b.style, color: b.color };
      if (isDressBeat(b)) {
        wear = null;
        dressed = true;
      }
    }
  if (dressed && !wear && saved.outfit === "pajama") return { outfit: "suit" };
  return wear;
}

import { createContext, useContext } from "react";
import { useLocation } from "wouter";

/**
 * ゲームを どこで 出して いるか（docs/design/11_ネクストメイクライブラリ.md §9）。
 * - 無い（null）: ゲームだけの 画面（2D・「かるい」画面・3D が 動かない とき）。上の 帯に「もどる」が 出る。
 * - ある: 3D の 図書館の ゲーム機の わくの 中（GameCabinet）。帯は 出さず、やめるのは ゲーム機の ボタン。
 */
export interface GameHost {
  /** ゲームを やめる（ゲーム機から はなれる）。 */
  exit: () => void;
}

export const GameHostContext = createContext<GameHost | null>(null);

export function useGameHost(): GameHost | null {
  return useContext(GameHostContext);
}

/** ゲームを やめる ときの 動き（ゲーム機の 中なら ゲーム機から はなれる、ゲームだけの 画面なら ライブラリへ）。 */
export function useExitGame(): () => void {
  const host = useGameHost();
  const [, navigate] = useLocation();
  return host ? host.exit : () => navigate("/library");
}

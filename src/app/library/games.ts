import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { UiKey } from "@/lib/t";

/**
 * ライブラリの ゲームコーナーの 一覧（docs/design/11_ネクストメイクライブラリ.md §4）。
 * ゲームを 足す ときは ここに 1行 足す。画面は /library/game/<id> で 開く。
 */
export interface LibraryGame {
  id: string;
  icon: string;
  title: UiKey;
  desc: UiKey;
  screen: LazyExoticComponent<ComponentType>;
}

export const LIBRARY_GAMES: readonly LibraryGame[] = [
  {
    id: "kuuki-yomi",
    icon: "🎮",
    title: "library.kuuki.title",
    desc: "library.kuuki.desc",
    screen: lazy(() => import("@/app/library/games/KuukiYomi")),
  },
  {
    id: "waterfall-quest",
    icon: "⚔️",
    title: "library.quest.title",
    desc: "library.quest.desc",
    screen: lazy(() => import("@/app/library/games/WaterfallQuest")),
  },
];

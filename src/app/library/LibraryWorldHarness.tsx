import { useState } from "react";
import { useSearch } from "wouter";
import LibraryWorld from "@/app/library/LibraryWorld";

declare global {
  interface Window {
    /** 開発の 道具: 3D の 図書館が 行こうと した 道（テストが 見る）。 */
    __libraryNav?: string[];
  }
}

/**
 * 開発・テスト用: 3D の 図書館を ほかの 画面へ 行かずに 動かす（/factory?world=library&game=<id>）。
 * まんが・読みもの・町へ 行く 代わりに、行こうと した 道を window.__libraryNav に 残す。
 * App.tsx に 図書館の 道を つないだら（L1 の あと）、e2e は 本物の /library で 動かす。
 */
export default function LibraryWorldHarness() {
  const params = new URLSearchParams(useSearch());
  const [game, setGame] = useState<string | null>(params.get("game"));
  return (
    <div className="h-full w-full" data-testid="library-world-harness">
      <LibraryWorld
        game={game}
        onGameChange={setGame}
        go={(path) => {
          window.__libraryNav = [...(window.__libraryNav ?? []), path];
        }}
      />
    </div>
  );
}

import { lazy, Suspense, useState } from "react";
import { useLocation } from "wouter";
import { LIBRARY_GAMES } from "@/app/library/games";
import { gamePath, LIBRARY_PATH } from "@/app/library/paths";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";

const LibraryWorld = lazy(() => import("@/app/library/LibraryWorld"));
/** 2D の たなの 画面（L1）。「かるい」画面と 3D が 動かない ときの ライブラリ。 */
const LibraryShelves = lazy(() => import("@/app/library/LibraryScreen"));

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

function Loading() {
  return (
    <div className="grid h-full place-items-center">
      <p className="text-ink animate-pulse text-lg font-bold">{t("loading")}</p>
    </div>
  );
}

/** 3D の 図書館を 出すか（「かるい」画面・WebGL が 無い ときは 2D）。 */
export function useLibrary3d(): boolean {
  const quality = useSettings((s) => s.quality);
  const [gl] = useState(webglOk);
  return quality !== "low" && gl;
}

/**
 * ライブラリの 入口（/library と /library/game/:id。docs/design/11_ネクストメイクライブラリ.md §9）。
 * - ふだん: 3D の 図書館。game が あれば その ゲーム機に 寄った ところから。ゲーム機を 押す・やめると URL が 変わる。
 * - 「かるい」画面・3D が 動かない: 2D の たなの 画面。ゲームは ゲームだけの 画面（どちらも ゲームコーナーは ログインの 見張りつき）。
 *
 * 2つの 道で 同じ 部品の まま（作り直さない）に する ため、道は 1つの Route で 受ける（App.tsx）。
 */
export default function LibraryHome({ game }: { game: string | null }) {
  const [, navigate] = useLocation();
  const use3d = useLibrary3d();
  if (!use3d) {
    if (game) return <GameOnly id={game} />;
    return (
      <Suspense fallback={<Loading />}>
        <LibraryShelves />
      </Suspense>
    );
  }
  return (
    <Suspense fallback={<Loading />}>
      <LibraryWorld
        game={game}
        onGameChange={(g) => navigate(g ? gamePath(g) : LIBRARY_PATH)}
        go={navigate}
      />
    </Suspense>
  );
}

/** ゲームだけの 画面（2D）。一覧に 無い id は ライブラリの 入口へ。 */
export function GameOnly({ id }: { id: string }) {
  const found = LIBRARY_GAMES.find((g) => g.id === id);
  if (!found) {
    return (
      <Suspense fallback={<Loading />}>
        <LibraryShelves />
      </Suspense>
    );
  }
  const Screen = found.screen;
  return (
    <Suspense fallback={<Loading />}>
      <Screen />
    </Suspense>
  );
}

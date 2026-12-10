import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { gamePath, LIBRARY_PATH } from "@/app/library/paths";
import { rememberLibraryBack } from "@/lib/library";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";

const LibraryWorld = lazy(() => import("@/app/library/LibraryWorld"));
/** 2D の たなの 画面（L1）。「かるい」画面と 3D が 動かない ときの ライブラリ。 */
const LibraryShelves = lazy(() => import("@/app/library/LibraryScreen"));
const LibraryGameScreen = lazy(() =>
  import("@/app/library/LibraryScreen").then((m) => ({ default: m.LibraryGameScreen })),
);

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

/**
 * ライブラリの 入口（/library と /library/game/:id。docs/design/11_ネクストメイクライブラリ.md §9）。
 * - ふだん: 3D の 図書館。game が あれば その ゲーム機に 寄った ところから。ゲーム機を 押す・やめると URL が 変わる。
 * - 「かるい」画面・3D が 動かない: 2D の たなの 画面（LibraryScreen）。ゲームは ゲームだけの 画面
 *   （どちらも ゲームコーナーは ログインの 見張りつき。見張りは ゲームの 部品の 中）。
 *
 * 2つの 道で 同じ 部品の まま（3D を 作り直さない）に する ため、App.tsx は 道を 1つの Route で 受ける。
 */
export default function LibraryHome({ game }: { game: string | null }) {
  const [, navigate] = useLocation();
  const search = useSearch();
  const quality = useSettings((s) => s.quality);
  const [gl] = useState(webglOk);
  // 入口（タイトル・ステージ選択）から ?from= で 来たら、出口の 行き先に 覚える
  useEffect(() => {
    rememberLibraryBack(new URLSearchParams(search).get("from"));
  }, [search]);

  if (quality === "low" || !gl) {
    return (
      <Suspense fallback={<Loading />}>
        {game ? <LibraryGameScreen id={game} /> : <LibraryShelves />}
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

import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GameCabinet, type CabinetPhase } from "@/app/library/GameCabinet";
import { LIBRARY_GAMES } from "@/app/library/games";
import {
  articlePath,
  LIBRARY_EXIT_PATH,
  LIBRARY_SHELVES_PATH,
  mangaPath,
} from "@/app/library/paths";
import { MANGA_BOOKS, READING_BOOKS } from "@/app/library/world/catalog";
import { BLOCKS, cabinetShot, cabinetStand, SPAWN, WALK } from "@/app/library/world/layout";
import { CABINETS, LIB_IDS, LibraryRoom } from "@/app/library/world/LibraryRoom";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { initialPlay, usePlay } from "@/stages/play-store";
import { CameraRig } from "@/three/CameraRig";
import { ClickRing } from "@/three/helpers";
import { emptyLayout, useLayout } from "@/three/layout";
import { placePlayer, player } from "@/three/player";
import { Player } from "@/three/Player";
import { IconBook, IconExit } from "@/ui/icons";
import { LoadingCover } from "@/ui/LoadingCover";
import { RubyText } from "@/ui/RubyText";

/** ゲーム機の アップの 名前（layout の shots）。 */
const shotId = (game: string) => `lib-cab-${game}`;
/** カメラが 画面に 寄りきるまで（わくを 出すまで）。 */
const ZOOM_MS = 650;
/** わくが 消えるまで。 */
const FADE_MS = 200;
/** 本を 引き出してから 開くまで。 */
const PULL_MS = 560;

/**
 * 3D の ネクストメイク ライブラリ（docs/design/11_ネクストメイクライブラリ.md §9）。
 * ステージと 同じ しくみ（Player・CameraRig・Interactable・useLayout）で 図書館を 歩く。
 * - 本（表紙）を 押す → その 前まで 歩く → 本を 引き出す → まんが・読みものの 画面へ
 * - ゲーム機を 押す → その 前まで 歩く → カメラが 画面に 寄る → ゲーム機の わくの 中で ゲームが 動く（GameCabinet）
 * - 案内の 板 → 2D の たなの 一覧／出口の ドア → 町
 *
 * どの ゲーム機で 遊んで いるかは 外から もらう（game）。URL（/library/game/:id）と つなぐのは 呼ぶ 側。
 * game が 最初から ある（URL を 直に 開いた）ときは、ゲーム機の 前に 立って 寄った ところから 始める。
 */
export default function LibraryWorld({
  game,
  onGameChange,
  go,
}: {
  /** ゲーム機の 中で 遊んで いる ゲーム（games.ts の id）。null なら 図書館を 歩いて いる。 */
  game: string | null;
  /** ゲーム機を 押した（id）・やめた（null）。 */
  onGameChange: (game: string | null) => void;
  /** ほかの 画面へ 行く（まんが・読みもの・2D の 一覧・町）。 */
  go: (path: string) => void;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const known = game && CABINETS.some((c) => c.game === game) ? game : null;
  const [phase, setPhase] = useState<CabinetPhase>(known ? "opening" : "closed");
  const [shown, setShown] = useState<string | null>(known);
  const [pulling, setPulling] = useState<string | null>(null);
  const first = useRef(true);

  // 地図（歩ける 所・立つ 所・ゲーム機の アップ）と、ステージの 画面の 状態を 図書館の ものに する
  useLayoutEffect(() => {
    const startCab = known ? CABINETS.find((c) => c.game === known) : undefined;
    const start = startCab ? cabinetStand(startCab.x) : ([SPAWN[0], SPAWN[2]] as [number, number]);
    useLayout.setState(
      {
        ...emptyLayout,
        anchors: { start: { pos: [start[0], 0, start[1]], yaw: Math.PI } },
        walk: WALK,
        blocks: BLOCKS,
        shots: Object.fromEntries(CABINETS.map((c) => [shotId(c.game), cabinetShot(c.x)])),
        camera: { mode: "follow", distance: 3.7, height: 2.35, yaw: 0 },
        bounds: { minX: -5.75, maxX: 5.75, minZ: -4.55, maxZ: 4.4, maxY: 3.0 },
        showPlayer: true,
        targets: {},
      },
      true,
    );
    usePlay.setState({
      ...initialPlay,
      spawn: "start",
      sceneKey: usePlay.getState().sceneKey + 1,
      focus: known ? shotId(known) : null,
    });
    player.frozen = false;
    return () => {
      usePlay.setState({ ...initialPlay, sceneKey: usePlay.getState().sceneKey + 1 });
      useLayout.setState(emptyLayout, true);
      player.frozen = false;
    };
    // 図書館に 入った ときだけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ゲーム機に 寄る・はなれる（外から game が 変わる）。わくの 出し入れは 描く ときに 決める
  const [prevKnown, setPrevKnown] = useState(known);
  if (known !== prevKnown) {
    setPrevKnown(known);
    if (known) {
      setShown(known);
      setPhase("opening");
    } else if (shown) setPhase("closing");
  }
  useEffect(() => {
    const timers: number[] = [];
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    if (known) {
      const cab = CABINETS.find((c) => c.game === known)!;
      const [sx, sz] = cabinetStand(cab.x);
      // ゲーム機の 前に いない とき（URL を 直に 開いた・ブラウザの「進む」）は、前に 立たせる
      if (Math.hypot(player.pos.x - sx, player.pos.z - sz) > 0.6) placePlayer(sx, sz, Math.PI);
      player.yaw = Math.PI;
      player.target = null;
      player.path = [];
      usePlay.setState({ focus: shotId(known) });
      later(first.current ? 250 : ZOOM_MS, () => setPhase("open"));
    } else if (!first.current) {
      later(FADE_MS, () => {
        setPhase("closed");
        setShown(null);
        usePlay.setState({ focus: null });
      });
    }
    first.current = false;
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [known]);

  // 押した 物（Interactable の click:<id>。歩いて 着いてから 来る）
  const goRef = useRef(go);
  goRef.current = go;
  const changeRef = useRef(onGameChange);
  changeRef.current = onGameChange;
  useEffect(() => {
    const books = [
      ...MANGA_BOOKS.map((b) => ({ id: b.id, path: mangaPath(b.id) })),
      ...READING_BOOKS.map((b) => ({ id: b.id, path: articlePath(b.id) })),
    ];
    let pullTimer = 0;
    const off = questEvents.on((name) => {
      if (!name.startsWith("click:lib-")) return;
      const id = name.slice(6);
      const cab = CABINETS.find((c) => LIB_IDS.cabinet(c.game) === id);
      if (cab) {
        if (usePlay.getState().focus) return;
        changeRef.current(cab.game);
        return;
      }
      const book = books.find((b) => LIB_IDS.book(b.id) === id);
      if (book) {
        if (pullTimer) return;
        player.yaw = Math.PI;
        setPulling(book.id);
        pullTimer = window.setTimeout(() => {
          pullTimer = 0;
          setPulling(null);
          goRef.current(book.path);
        }, PULL_MS);
        return;
      }
      if (id === LIB_IDS.board) goRef.current(LIBRARY_SHELVES_PATH);
      if (id === LIB_IDS.exit) goRef.current(LIBRARY_EXIT_PATH);
    });
    return () => {
      off();
      window.clearTimeout(pullTimer);
    };
  }, []);

  const libGame = shown ? LIBRARY_GAMES.find((g) => g.id === shown) : undefined;
  const walking = phase === "closed";

  return (
    <main className="relative h-full w-full overflow-hidden" data-testid="library-world">
      <Canvas
        className="!absolute inset-0"
        dpr={low ? [0.75, 1] : [1, 1.5]}
        gl={{ antialias: !low, toneMapping: THREE.NoToneMapping, preserveDrawingBuffer: true }}
        camera={{ fov: 55, near: 0.05, far: 120, position: [0, 2.4, 6] }}
        data-testid="library-canvas"
      >
        <Suspense fallback={null}>
          <LibraryRoom pulling={pulling} activeGame={shown} low={low} />
          <Player />
        </Suspense>
        <ClickRing />
        <CameraRig />
      </Canvas>
      <LoadingCover />

      {/* 上の 帯（場所の 名前・2D の 一覧・町に もどる） */}
      {walking && (
        <>
          <div className="pointer-events-none absolute top-3 left-3 z-10 max-w-[min(30rem,60vw)]">
            <div className="glass-rainbow rounded-[24px] px-5 pt-3 pb-2.5">
              <h1 className="text-ink text-lg font-black sm:text-xl">
                <RubyText text={t("library.title")} />
              </h1>
              <p className="text-ink/80 mt-0.5 text-sm font-bold">
                <RubyText text={t("library.world.hint")} />
              </p>
            </div>
          </div>
          <div className="absolute top-3 right-3 z-10 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className="btn btn-ghost px-4 py-2 text-sm"
              onClick={() => go(LIBRARY_SHELVES_PATH)}
              data-testid="library-world-list"
            >
              <IconBook className="h-5 w-5" />
              <RubyText text={t("library.world.list")} />
            </button>
            <button
              type="button"
              className="btn btn-primary px-4 py-2 text-sm"
              onClick={() => go(LIBRARY_EXIT_PATH)}
              data-testid="library-world-exit"
            >
              <IconExit className="h-5 w-5" />
              <RubyText text={t("library.world.exit")} />
            </button>
          </div>
        </>
      )}

      {libGame && phase !== "closed" && (
        <GameCabinet game={libGame} phase={phase} onQuit={() => onGameChange(null)} />
      )}
    </main>
  );
}

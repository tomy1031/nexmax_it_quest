import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GameCabinet, type CabinetPhase } from "@/app/library/GameCabinet";
import { LIBRARY_GAMES } from "@/app/library/games";
import { articlePath, LIBRARY_SHELVES_PATH, mangaPath } from "@/app/library/paths";
import { MANGA_BOOKS, READING_BOOKS } from "@/app/library/world/catalog";
import {
  BLOCKS,
  cabinetShot,
  cabinetStand,
  COVER,
  COVER_SHELF_Y,
  SCREEN,
  SCREEN_Z,
  SHELF_FRONT_Z,
  SPAWN,
  WALK,
} from "@/app/library/world/layout";
import { CABINETS, LIB_IDS, LibraryRoom } from "@/app/library/world/LibraryRoom";
import { DOT_CSS } from "@/app/library/world/textures";
import { isDevTools } from "@/lib/env";
import { libraryBack, useLibrary } from "@/lib/library";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { initialPlay, usePlay } from "@/stages/play-store";
import { CameraRig, liveCamera } from "@/three/CameraRig";
import { ClickRing } from "@/three/helpers";
import { emptyLayout, useLayout } from "@/three/layout";
import { placePlayer, player } from "@/three/player";
import { Player } from "@/three/Player";
import { IconBook, IconExit } from "@/ui/icons";
import { FirstFrame } from "@/three/FirstFrame";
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
  const [ready, setReady] = useState(false);
  const low = useSettings((s) => s.quality) === "low";
  const known = game && CABINETS.some((c) => c.game === game) ? game : null;
  // 寄り 終わった ゲーム機。はなれる ときは わくを 消す まで 残す
  const [opened, setOpened] = useState<string | null>(null);
  const shown = known ?? opened;
  const phase: CabinetPhase = known
    ? opened === known
      ? "open"
      : "opening"
    : opened
      ? "closing"
      : "closed";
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
        bounds: { minX: -5.75, maxX: 5.75, minZ: -4.55, maxZ: 7.5, maxY: 3.0 },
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

  // ゲーム機に 寄る・はなれる（外から game が 変わる）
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
      // 「遊んだ」の しるし（2D の たなの ゲームコーナーと 同じ 記録）
      useLibrary.getState().markDone(`game:${known}`);
      // 寄った カメラの 前に 自分の 頭が 入るので、寄る とちゅうで 消す
      later(first.current ? 0 : 280, () => useLayout.setState({ showPlayer: false }));
      later(first.current ? 250 : ZOOM_MS, () => setOpened(known));
    } else if (!first.current) {
      later(FADE_MS, () => {
        setOpened(null);
        useLayout.setState({ showPlayer: true });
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
      if (id === LIB_IDS.exit) goRef.current(libraryBack());
    });
    return () => {
      off();
      window.clearTimeout(pullTimer);
    };
  }, []);

  // テストと 開発の 道具: 3D の 位置 → 画面の 位置（ゲーム機の 画面・本の 表紙を 本当に クリックする ため）
  useEffect(() => {
    if (!isDevTools) return;
    const w = window as unknown as Record<string, unknown>;
    const project = (x: number, y: number, z: number) => {
      const cam = liveCamera.current;
      const el = document.querySelector("[data-testid=library-canvas] canvas");
      if (!cam || !el) return null;
      const v = new THREE.Vector3(x, y, z).project(cam);
      const r = el.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    w.__library = {
      player,
      play: () => usePlay.getState(),
      cabinet: (game: string) => {
        const c = CABINETS.find((k) => k.game === game);
        return c ? project(c.x, SCREEN.y, SCREEN_Z + 0.02) : null;
      },
      book: (id: string) => {
        const p = useLayout.getState().targets[LIB_IDS.book(id)];
        return p ? project(p[0], COVER_SHELF_Y + COVER.h * 0.45, SHELF_FRONT_Z - 0.1) : null;
      },
    };
    return () => {
      delete w.__library;
    };
  }, []);

  const libGame = shown ? LIBRARY_GAMES.find((g) => g.id === shown) : undefined;
  const walking = phase === "closed";

  return (
    <main
      className="relative h-full w-full overflow-hidden"
      data-testid="library-world"
      data-phase={phase}
      data-game={shown ?? ""}
      data-known={known ?? ""}
    >
      {/* クエストの ドットの 字（ゲーム機の 画面の 絵に 使う。ゲームの 画面と 同じ ファイル） */}
      <link rel="stylesheet" href={DOT_CSS} precedence="default" />
      <Canvas
        className="!absolute inset-0"
        // ゲーム機の わくが 開いて いる 間は、うしろの 図書館を 毎こま 描かない（止まった 絵の まま）。
        // 遅い PC では 3D と ゲームが 取り合って ゲームが 重く なる（CI の 空気読みの テストが 落ちた 原因）
        frameloop={phase === "open" ? "demand" : "always"}
        dpr={low ? [0.75, 1] : [1, 1.5]}
        gl={{ antialias: !low, toneMapping: THREE.NoToneMapping, preserveDrawingBuffer: true }}
        camera={{ fov: 55, near: 0.05, far: 120, position: [0, 2.4, 6] }}
        data-testid="library-canvas"
      >
        <Suspense fallback={null}>
          <LibraryRoom pulling={pulling} activeGame={shown} low={low} />
          <Player />
          {!ready && <FirstFrame onReady={() => setReady(true)} />}
        </Suspense>
        <ClickRing />
        <CameraRig />
      </Canvas>
      <LoadingCover pending={!ready} />

      {/* 上の 帯（場所の 名前・2D の 一覧・町に もどる） */}
      {walking && (
        // 縦の スマホでは、題の 下に ボタンを 置く（横に ならべると 重なる）
        <div className="tall:flex-col pointer-events-none absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-2">
          <div className="tall:max-w-none tall:w-full max-w-[min(30rem,60vw)]">
            <div className="glass-rainbow rounded-[var(--r-box)] px-5 pt-3 pb-2">
              <h1 className="text-ink text-xl leading-relaxed font-black sm:text-2xl">
                <RubyText text={t("library.title")} />
              </h1>
              <p className="text-ink/80 mt-0.5 text-sm font-bold">
                <RubyText text={t("library.world.hint")} />
              </p>
            </div>
          </div>
          <div className="tall:self-end pointer-events-auto flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className="btn btn-sub px-4 py-2 text-base"
              onClick={() => go(LIBRARY_SHELVES_PATH)}
              data-testid="library-world-list"
            >
              <IconBook className="h-5 w-5" />
              <RubyText text={t("library.world.list")} />
            </button>
            <button
              type="button"
              className="btn btn-primary px-4 py-2 text-base"
              onClick={() => go(libraryBack())}
              data-testid="library-world-exit"
            >
              <IconExit className="h-5 w-5" />
              <RubyText text={t("library.world.exit")} />
            </button>
          </div>
        </div>
      )}

      {libGame && phase !== "closed" && (
        <GameCabinet game={libGame} phase={phase} onQuit={() => onGameChange(null)} />
      )}
    </main>
  );
}

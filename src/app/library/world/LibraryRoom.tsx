import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { FLAT } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { plankFloor } from "@/factory/room-finish";
import { ContactShadow, SunbeamPatch, WallAoStrip } from "@/factory/wood-texture";
import { BASE_URL } from "@/lib/env";
import { useLibrary } from "@/lib/library";
import { useKuukiDone } from "@/lib/library-kuuki";
import { t } from "@/lib/t";
import { useView } from "@/lib/viewport";
import { Interactable } from "@/three/Interactable";
import { Lights, WalkSurface } from "@/three/helpers";
import { MANGA_BOOKS, READING_BOOKS, type ShelfBook } from "@/app/library/world/catalog";
import {
  BACK_Z,
  BOARD_POS,
  BOARD_STAND,
  BOARD_YAW,
  CABINET,
  CABINET_FRONT_Z,
  CABINET_XS,
  CORNER,
  COVER,
  COVER_SHELF_Y,
  COVER_XS,
  DOOR,
  DOOR_STAND,
  MANGA_SHELF_X,
  READING_SHELF_X,
  ROOM,
  SCREEN,
  SCREEN_Z,
  SHELF,
  SHELF_FRONT_Z,
  SOFA_POS,
  TABLE_POS,
  cabinetStand,
  coverStand,
} from "@/app/library/world/layout";
import {
  TALL_FRONT_Z,
  cabinetGeometry,
  ceilingGeometry,
  doorGeometry,
  easelGeometry,
  readingTableGeometry,
  roomGeometry,
  shelfGeometry,
  standGeometry,
} from "@/app/library/world/parts";
import { questRecord, type QuestRecord } from "@/app/library/world/records";
import {
  drawBoard,
  drawCover,
  drawKuukiAttract,
  drawMarquee,
  drawNeonSign,
  drawPlate,
  drawQuestAttract,
  drawWoodSign,
  useDrawnTexture,
} from "@/app/library/world/textures";

/** 押せる 物の id（LibraryWorld が click:<id> を 聞く）。 */
export const LIB_IDS = {
  cabinet: (game: string) => `lib-cab-${game}`,
  book: (id: string) => `lib-book-${id}`,
  board: "lib-board",
  exit: "lib-exit",
} as const;

/** ゲーム機の 並び（ゲームの id → 置く 所・色）。games.ts の id と 同じ。 */
export const CABINETS = [
  {
    game: "kuuki-yomi",
    kind: "kuuki" as const,
    x: CABINET_XS.kuuki,
    title: "library.kuuki.title" as const,
    body: "#ffffff",
    trim: "#e84a5f",
    buttons: ["#ffcf5a", "#7fd4ff", "#9be38e"],
  },
  {
    game: "waterfall-quest",
    kind: "quest" as const,
    x: CABINET_XS.quest,
    title: "library.quest.title" as const,
    body: "#2b3a7a",
    trim: "#ffd84a",
    buttons: ["#ff6464", "#74e886", "#8ccdff"],
  },
];

/**
 * 3D の 図書館（docs/design/11_ネクストメイクライブラリ.md §9）。部屋・本だな・ゲーム機・看板・案内の 板・出口。
 * 押せる 物は ぜんぶ Interactable（VR の レーザーにも そのまま 使える）。進むのに 要る 字（たなの 名前・ゲームの 名前）は 3D の 中に 書く。
 */
export function LibraryRoom({
  pulling,
  activeGame,
  low,
}: {
  /** いま 引き出して いる 本（id）。 */
  pulling: string | null;
  /** ゲーム機の 中で 遊んで いる ゲーム（その ゲーム機の 印を 消す）。 */
  activeGame: string | null;
  low: boolean;
}) {
  const room = useMemo(() => roomGeometry(), []);
  const door = useMemo(() => doorGeometry(), []);
  const mangaShelf = useMemo(() => shelfGeometry(7, "#e2697f"), []);
  const readingShelf = useMemo(() => shelfGeometry(31, "#3a7cc7"), []);
  const table = useMemo(() => readingTableGeometry(), []);
  const easel = useMemo(() => easelGeometry(), []);
  const tall = useView().shape === "tall";
  useEffect(
    () => () => {
      for (const g of [room, door, mangaShelf, readingShelf, table, easel]) g.dispose();
    },
    [room, door, mangaShelf, readingShelf, table, easel],
  );

  return (
    <group>
      <color attach="background" args={["#fbe9d7"]} />
      <Lights preset="room" />
      <pointLight position={[-2.4, 2.6, -2.6]} intensity={3.2} distance={6} color="#fff0d6" />
      <pointLight position={[3.8, 2.4, -2.6]} intensity={4.2} distance={5.5} color="#ffd6f4" />
      <pointLight position={[3.8, 1.2, -1.8]} intensity={1.6} distance={3.5} color="#a9f2ff" />

      {/* 床（細い はちみつ色の 板）・ゲームコーナーの じゅうたん */}
      <PlankFloor low={low} />
      {tall && <TallRoom />}
      <CornerCarpet />
      <WalkSurface size={[12, 10]} center={[0, -0.25]} />
      <mesh geometry={room} material={FLAT} raycast={() => null} />
      <WallAoStrip position={[0, BACK_Z]} length={12} />
      <SunbeamPatch position={[-4.6, -1.3]} size={[2.6, 2.2]} rotationY={0.35} />
      <WindowView />

      {/* 本だな（まんが・読みもの） */}
      <group position={[MANGA_SHELF_X, 0, BACK_Z]}>
        <mesh geometry={mangaShelf} material={FLAT} raycast={() => null} />
      </group>
      <group position={[READING_SHELF_X, 0, BACK_Z]}>
        <mesh geometry={readingShelf} material={FLAT} raycast={() => null} />
      </group>
      <WoodSign x={MANGA_SHELF_X} text={t("library.world.sign.manga")} accent="#ffb3c7" />
      <WoodSign x={READING_SHELF_X} text={t("library.world.sign.reading")} accent="#a6e3ff" />
      {MANGA_BOOKS.map((b, i) => (
        <Cover
          key={b.id}
          book={b}
          kind="manga"
          x={MANGA_SHELF_X + COVER_XS[i]!}
          stand={coverStand(MANGA_SHELF_X, COVER_XS[i]!)}
          pulling={pulling === b.id}
        />
      ))}
      {READING_BOOKS.map((b, i) => (
        <Cover
          key={b.id}
          book={b}
          kind="reading"
          x={READING_SHELF_X + COVER_XS[i]!}
          stand={coverStand(READING_SHELF_X, COVER_XS[i]!)}
          pulling={pulling === b.id}
        />
      ))}

      {/* ゲームコーナー */}
      <NeonSign />
      {CABINETS.map((c) => (
        <Cabinet key={c.game} spec={c} active={activeGame === c.game} low={low} />
      ))}

      {/* 案内の 板（2D の たなの 一覧を 開く） */}
      <InfoBoard easel={easel} />

      {/* 出口 */}
      <ExitDoor door={door} />

      {/* 読む 机・ソファ・植木（polyfork の 家具。今 ある もの） */}
      <group position={TABLE_POS}>
        <mesh geometry={table} material={FLAT} raycast={() => null} />
      </group>
      <ContactShadow position={[TABLE_POS[0], TABLE_POS[2]]} size={[2.6, 1.4]} />
      <Suspense fallback={null}>
        <Prop url="home/rug" position={[TABLE_POS[0], 0.004, TABLE_POS[2]]} scale={1.15} />
        <Prop url="home/sofa" position={SOFA_POS} rotationY={-Math.PI / 2} />
        <Prop url="home/table-lamp" position={[5.55, 0, -0.1]} />
        <Prop url="home/plant" position={[5.55, 0, -1.0]} />
        <Prop url="cafe/olive-tree" position={[-5.55, 0, 4.0]} />
        <Prop
          url="home/cushion"
          position={[SOFA_POS[0] - 0.15, 0.45, SOFA_POS[2] - 0.5]}
          rotationY={-1.2}
        />
        <Prop url="cafe/hanging-plant" position={[-5.7, 2.7, -1.4]} />
        <Prop url="station/wall-clock" position={[1.0, 0.35, BACK_Z + 0.02]} />
        <Prop url="home/wall-art" position={[5.88, 1.55, 1.0]} rotationY={-Math.PI / 2} />
      </Suspense>
    </group>
  );
}

/** たなの 上の 木の 看板。 */
function WoodSign({ x, text, accent }: { x: number; text: string; accent: string }) {
  const tex = useDrawnTexture(720, 200, (ctx, w, h) => drawWoodSign(ctx, w, h, text, accent), {
    fontText: text,
    deps: [text, accent],
  });
  return (
    <mesh position={[x, SHELF.h + 0.42, BACK_Z + 0.03]} raycast={() => null}>
      <planeGeometry args={[1.62, 0.45]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} />
    </mesh>
  );
}

/** ゲームコーナーの ネオンの 看板と パステル虹の のれん。 */
function NeonSign() {
  const text = t("library.world.sign.games");
  const sub = t("library.world.gameSub");
  const tex = useDrawnTexture(
    900,
    270,
    (ctx, w, h, [frame]) => drawNeonSign(ctx, w, h, text, sub, frame ?? null),
    {
      fontText: text + sub,
      images: [`${BASE_URL}img/ui/lib-game-sign.webp`],
      deps: [text, sub],
    },
  );
  const norenTex = useDrawnTexture(
    520,
    350,
    (ctx, w, h, [art]) => {
      if (art) ctx.drawImage(art, 0, 0, w, h);
    },
    { images: [`${BASE_URL}img/ui/lib-game-noren.webp`] },
  );
  const x = (CABINET_XS.kuuki + CABINET_XS.quest) / 2;
  return (
    <group>
      <mesh position={[x, CABINET.h + 0.48, BACK_Z + 0.03]} raycast={() => null}>
        <planeGeometry args={[2.2, 0.66]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
      <mesh
        position={[ROOM.maxX - 0.14, 1.95, -2.2]}
        rotation={[0, -Math.PI / 2, 0]}
        raycast={() => null}
      >
        <planeGeometry args={[1.5, 1.0]} />
        <meshBasicMaterial map={norenTex} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

/** 床の 板（1まいの 絵。天井の 明かりが やわらかく うつる）。 */
const paintFloor = plankFloor([ROOM.minX, ROOM.minZ, ROOM.maxX, ROOM.maxZ], {
  tones: ["#ecc48e", "#e9bf88", "#eec996", "#e6bb84"],
  wide: 0.17,
  lamps: [
    [-3.6, -2.4],
    [0.4, -1.6],
    [3.6, 1.4],
    [-0.6, 2.2],
  ],
});

function PlankFloor({ low }: { low: boolean }) {
  const W = ROOM.maxX - ROOM.minX;
  const D = ROOM.maxZ - ROOM.minZ;
  const k = low ? 84 : 140;
  const tex = useDrawnTexture(W * k, D * k, (ctx) => {
    ctx.save();
    ctx.scale(k, k);
    ctx.translate(-ROOM.minX, -ROOM.minZ);
    paintFloor(ctx);
    ctx.restore();
  });
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0, (ROOM.minZ + ROOM.maxZ) / 2]}
      raycast={() => null}
    >
      <planeGeometry args={[W, D]} />
      <meshStandardMaterial map={tex} roughness={0.7} />
    </mesh>
  );
}

/** 手前に つづく 床。明かりは うつさない（カメラの 足もと）。 */
const paintFront = plankFloor([ROOM.minX, ROOM.maxZ, ROOM.maxX, TALL_FRONT_Z], {
  tones: ["#ecc48e", "#e9bf88", "#eec996", "#e6bb84"],
  wide: 0.17,
  lamps: [],
});

/**
 * 縦の スマホだけの 天井と 手前の 床。カメラが うしろに 下がり、上下も 広く 見えるので、
 * これが 無いと かべの 上と 床の 手前が 何も ない 色に なる。
 */
function TallRoom() {
  const ceiling = useMemo(() => ceilingGeometry(), []);
  useEffect(() => () => ceiling.dispose(), [ceiling]);
  const W = ROOM.maxX - ROOM.minX;
  const D = TALL_FRONT_Z - ROOM.maxZ;
  const k = 84;
  const tex = useDrawnTexture(W * k, D * k, (ctx) => {
    ctx.save();
    ctx.scale(k, k);
    ctx.translate(-ROOM.minX, -ROOM.maxZ);
    paintFront(ctx);
    ctx.restore();
  });
  return (
    <>
      <mesh geometry={ceiling} material={FLAT} raycast={() => null} />
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, (ROOM.maxZ + TALL_FRONT_Z) / 2]}
        raycast={() => null}
      >
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={tex} roughness={0.7} />
      </mesh>
    </>
  );
}

/** ゲームコーナーの じゅうたん（紺に 星と 四角の もよう）。 */
function CornerCarpet() {
  const tex = useDrawnTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#6c5fb0";
    ctx.fillRect(0, 0, w, h);
    const colors = ["#ff9fd8", "#7ff6ff", "#ffe27a", "#9be38e"];
    for (let i = 0; i < 70; i += 1) {
      const x = (i * 137) % w;
      const y = (i * 251) % h;
      ctx.fillStyle = colors[i % colors.length]!;
      if (i % 3 === 0) {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(x, y, 12, 12);
    }
    ctx.strokeStyle = "#ffd6f4";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
  });
  const w = CORNER.maxX - CORNER.minX;
  const d = CORNER.maxZ - CORNER.minZ;
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[(CORNER.minX + CORNER.maxX) / 2, 0.006, (CORNER.minZ + CORNER.maxZ) / 2]}
      raycast={() => null}
    >
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial map={tex} roughness={0.95} />
    </mesh>
  );
}

/** 窓の 外（町の 昼。左の かべの 窓の 向こう）。 */
function WindowView() {
  const tex = useDrawnTexture(
    640,
    506,
    (ctx, w, h, [art]) => {
      ctx.fillStyle = "#bfe6fb";
      ctx.fillRect(0, 0, w, h);
      if (art) ctx.drawImage(art, 60, 0, 890, 704, 0, 0, w, h);
    },
    { images: [`${BASE_URL}img/tex/art/home-window-day.webp`] },
  );
  return (
    <mesh
      position={[ROOM.minX - 0.05, 1.7, -1.4]}
      rotation={[0, Math.PI / 2, 0]}
      raycast={() => null}
    >
      <planeGeometry args={[1.9, 1.5]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

/** 表紙を 見せて 立てた 本。押すと 手前に 引き出してから 開く。 */
function Cover({
  book,
  kind,
  x,
  stand,
  pulling,
}: {
  book: ShelfBook;
  kind: "manga" | "reading";
  x: number;
  stand: [number, number];
  pulling: boolean;
}) {
  const title = t(book.label);
  const read = useLibrary((s) =>
    Boolean(s.done[`${kind === "manga" ? "manga" : "article"}:${book.id}`]),
  );
  const readLabel = read ? t("library.read") : null;
  // 表紙の 絵（nanobanana 3 で 作成。public/library/covers/<id>.webp）
  const coverUrl = `${BASE_URL}library/covers/${book.id}.webp`;
  const tex = useDrawnTexture(
    360,
    490,
    (ctx, w, h, [art]) => drawCover(ctx, w, h, title, book.color, kind, readLabel, art ?? null),
    { fontText: title + (readLabel ?? ""), images: [coverUrl], deps: [title, readLabel] },
  );
  const holder = useMemo(() => standGeometry(), []);
  useEffect(() => () => holder.dispose(), [holder]);
  const ref = useRef<THREE.Group>(null);
  const pull = useRef(0);
  const baseZ = SHELF_FRONT_Z - 0.17;
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    pull.current = THREE.MathUtils.damp(pull.current, pulling ? 1 : 0, 9, dt);
    const p = pull.current;
    g.position.z = baseZ + p * 0.32;
    g.position.y = COVER_SHELF_Y + p * 0.12;
    g.rotation.x = -0.12 + p * 0.12;
    g.rotation.y = p * 0.25;
  });
  return (
    <Interactable
      id={LIB_IDS.book(book.id)}
      approach={stand}
      marker={[x, COVER_SHELF_Y + COVER.h + 0.12, SHELF_FRONT_Z]}
    >
      <group position={[x, 0, 0]}>
        <group ref={ref} position={[0, COVER_SHELF_Y, baseZ]} rotation={[-0.12, 0, 0]}>
          <mesh position={[0, COVER.h / 2, 0]}>
            <planeGeometry args={[COVER.w, COVER.h]} />
            <meshStandardMaterial map={tex} roughness={0.6} />
          </mesh>
          {/* 本の 厚み（うしろ） */}
          <mesh position={[0, COVER.h / 2, -0.012]} raycast={() => null}>
            <boxGeometry args={[COVER.w, COVER.h, 0.02]} />
            <meshStandardMaterial color="#fffaf0" />
          </mesh>
        </group>
        <mesh
          geometry={holder}
          material={FLAT}
          position={[0, COVER_SHELF_Y, baseZ]}
          raycast={() => null}
        />
      </group>
    </Interactable>
  );
}

/** ゲーム機 1台（体・光る 画面・上の 看板・記録の 札）。 */
function Cabinet({
  spec,
  active,
  low,
}: {
  spec: (typeof CABINETS)[number];
  active: boolean;
  low: boolean;
}) {
  const body = useMemo(
    () => cabinetGeometry(spec.body, spec.trim, spec.buttons),
    [spec.body, spec.trim, spec.buttons],
  );
  useEffect(() => () => body.dispose(), [body]);
  const title = t(spec.title);
  const [blink, setBlink] = useState(true);
  useEffect(() => {
    if (low) return;
    const id = window.setInterval(() => setBlink((b) => !b), 700);
    return () => window.clearInterval(id);
  }, [low]);
  const screen = useDrawnTexture(
    512,
    400,
    (ctx, w, h, imgs) =>
      spec.kind === "kuuki"
        ? drawKuukiAttract(ctx, w, h, title, "KUUKI YOMI : IT EDITION", blink)
        : drawQuestAttract(
            ctx,
            w,
            h,
            title,
            "~ WATERFALL QUEST ~",
            imgs[0] ?? null,
            imgs[1] ?? null,
            blink,
          ),
    {
      fontText: title,
      dotText: spec.kind === "quest" ? `${title}PRESS START~WATERFALLQUEST` : undefined,
      images:
        spec.kind === "quest"
          ? [`${BASE_URL}library/quest/waterfall.png`, `${BASE_URL}library/quest/nexmax/ISTJ.png`]
          : [],
      deps: [title, blink],
    },
  );
  const marquee = useDrawnTexture(
    600,
    150,
    (ctx, w, h) => drawMarquee(ctx, w, h, title, spec.kind),
    {
      fontText: title,
      deps: [title],
    },
  );
  const kuukiDone = useKuukiDone();
  // ゲームから もどった ときに 読み直す
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const quest = useMemo<QuestRecord>(() => questRecord(), [active]);
  const record =
    spec.kind === "kuuki"
      ? t(kuukiDone ? "library.world.record.kuukiDone" : "library.world.record.kuukiNot")
      : quest.kind === "cleared"
        ? t("library.world.record.questClear")
        : quest.kind === "playing"
          ? t("library.world.record.questPhase")
              .replace("%n%", String(quest.phase))
              .replace("%total%", String(quest.total))
          : t("library.world.record.questNone");
  const done = spec.kind === "kuuki" ? kuukiDone : quest.kind === "cleared";
  const plate = useDrawnTexture(
    560,
    130,
    (ctx, w, h) => drawPlate(ctx, w, h, record, done ? "#2f8f5b" : "#5a4b8a"),
    { fontText: record, deps: [record, done] },
  );
  const stand = cabinetStand(spec.x);
  const screenRef = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    const m = screenRef.current?.material as THREE.MeshBasicMaterial | undefined;
    if (!m || low) return;
    // 画面の かすかな ちらつき（ブラウン管の 感じ）
    const k = 0.94 + Math.sin(s.clock.elapsedTime * 9) * 0.03;
    m.color.setScalar(k);
  });

  return (
    <Interactable
      id={LIB_IDS.cabinet(spec.game)}
      approach={stand}
      marker={[spec.x, CABINET.h + 0.18, CABINET_FRONT_Z - 0.2]}
      disabled={active}
    >
      <group position={[spec.x, 0, BACK_Z]}>
        <mesh geometry={body} material={FLAT} />
        <mesh
          ref={screenRef}
          position={[0, SCREEN.y, SCREEN_Z - BACK_Z]}
          rotation={[SCREEN.tilt, 0, 0]}
        >
          <planeGeometry args={[SCREEN.w, SCREEN.h]} />
          <meshBasicMaterial map={screen} toneMapped={false} />
        </mesh>
        {/* 上の 看板（光る） */}
        <mesh position={[0, CABINET.h - 0.2, CABINET.d * 0.62 + 0.003]} raycast={() => null}>
          <planeGeometry args={[CABINET.w - 0.16, 0.2]} />
          <meshBasicMaterial map={marquee} toneMapped={false} />
        </mesh>
        {/* 記録の 札（下の 戸） */}
        <mesh position={[0, 0.66, CABINET.d * 0.875 + 0.004]} raycast={() => null}>
          <planeGeometry args={[CABINET.w - 0.2, 0.17]} />
          <meshBasicMaterial map={plate} toneMapped={false} />
        </mesh>
        {/* 画面の 光が 床に もれる */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.01, CABINET.d + 0.35]}
          raycast={() => null}
        >
          <planeGeometry args={[0.9, 0.7]} />
          <meshBasicMaterial
            color={spec.kind === "kuuki" ? "#ffd6dc" : "#a9c4ff"}
            transparent
            opacity={0.35}
            depthWrite={false}
          />
        </mesh>
      </group>
    </Interactable>
  );
}

/** 案内の 板（押すと 2D の たなの 一覧）。 */
function InfoBoard({ easel }: { easel: THREE.BufferGeometry }) {
  const title = t("library.world.board.title");
  const sub = t("library.world.board.sub");
  const tex = useDrawnTexture(
    560,
    440,
    (ctx, w, h, [art]) => drawBoard(ctx, w, h, title, sub, art ?? null),
    { fontText: title + sub, images: [`${BASE_URL}img/nexmax/book.webp`], deps: [title, sub] },
  );
  return (
    <Interactable
      id={LIB_IDS.board}
      approach={BOARD_STAND}
      marker={[BOARD_POS[0], 1.95, BOARD_POS[2]]}
    >
      <group position={BOARD_POS} rotation={[0, BOARD_YAW, 0]}>
        <mesh geometry={easel} material={FLAT} />
        <mesh position={[0, 1.18, 0.07]} rotation={[-0.08, 0, 0]}>
          <planeGeometry args={[0.98, 0.77]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
      </group>
    </Interactable>
  );
}

/** 出口の ドア（押すと 町へ）。ドアの 上に 緑の「出口」。 */
function ExitDoor({ door }: { door: THREE.BufferGeometry }) {
  const text = t("library.world.sign.exit");
  const tex = useDrawnTexture(360, 140, (ctx, w, h) => drawPlate(ctx, w, h, text, "#2f8f5b"), {
    fontText: text,
    deps: [text],
  });
  return (
    <Interactable
      id={LIB_IDS.exit}
      approach={DOOR_STAND}
      marker={[ROOM.minX + 0.25, DOOR.h + 0.55, DOOR.z]}
    >
      <mesh geometry={door} material={FLAT} />
      <mesh position={[ROOM.minX + 0.14, DOOR.h + 0.28, DOOR.z]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.72, 0.28]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </Interactable>
  );
}

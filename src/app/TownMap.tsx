import { useEffect, useRef, useState } from "react";
import type { Season } from "@/lib/season";
import { t } from "@/lib/t";
import type { TownRow, TownSpot } from "@/three/town-layout";
import { RubyText } from "@/ui/RubyText";
import { IconCheck } from "@/ui/icons";

const BASE = import.meta.env.BASE_URL;

/** クリアした 店の ネクマックス（academy と 同じ 絵。新しい 絵は 作らない。3D の 町と 同じ 順）。 */
const NEXMAX_POSES = ["hello.webp", "cheer.webp", "guide.webp"] as const;

/**
 * 道の 上の 札の 並べ方（px）。札と 道の 線の 位置を、同じ 数から 計算する。
 * 1行に COLS こ。行が ふえても（ステージが ふえても）、下に 行が 足されるだけで くずれない。
 */
const COLS = 5;
const TILE_H = 70;
const GAP_X = 14;
const GAP_Y = 14;
const PAD_TOP = 20;
const PAD_BOTTOM = 12;
/** 見える 高さ = 2行ぶん（1つの エリアが ちょうど 入る。3行より 多い エリアは 中で たてに 動く）。 */
const VIEW_H = PAD_TOP + TILE_H * 2 + GAP_Y + PAD_BOTTOM;
const ROAD = 10;
/**
 * エリアごとの 地の 色（うすい 空色・うすい 草色…）。絵の 地図が 届いたら、ここに 絵を 敷く。
 * 少しだけ すかして おく: すかさない 色で ぬると、たてに 動く 箱の「見えて いない 段」の 分だけ、
 * うしろの 3D の 絵に 四角い 穴が あく ことが ある（Chromium の 重ね方の くせ。1920×1080 で 出た）。
 */
const AREA_BG = [
  "bg-sky-soft/90",
  "bg-leaf-soft/90",
  "bg-amber-soft/90",
  "bg-grape-soft/90",
] as const;

/** 札の 場所（道は 行ごとに 右→左→右…と 折り返す）。 */
function cell(i: number): { row: number; col: number } {
  const row = Math.floor(i / COLS);
  const k = i % COLS;
  return { row, col: row % 2 === 0 ? k : COLS - 1 - k };
}
/** 列 c の 札の まん中（左からの 長さ。CSS の calc）。 */
const colCenter = (c: number) =>
  `calc((100% - ${GAP_X * (COLS - 1)}px) / ${COLS} * ${c + 0.5} + ${GAP_X * c}px)`;
/** 列 c と c+1 の 間の すきまの まん中。 */
const colGap = (c: number) =>
  `calc((100% - ${GAP_X * (COLS - 1)}px) / ${COLS} * ${c + 1} + ${GAP_X * c + GAP_X / 2}px)`;
/** 行 r の 札の まん中（上からの px）。 */
const rowCenter = (r: number) => r * (TILE_H + GAP_Y) + TILE_H / 2;

/** ロック（まだ 開いて いない）の 地の 色。濃い 灰茶に 白い かぎ（うすく して 埋もれさせない）。 */
export const LOCK_BG = "bg-[#65554f]";

/** かぎの 印（線の 絵。キャラクターでは ない）。 */
export function IconLock({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M7 10V8a5 5 0 0 1 10 0v2h1a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 18 21H6a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 6 10zm2.3 0h5.4V8a2.7 2.7 0 0 0-5.4 0z" />
    </svg>
  );
}

/** 道（やわらかい 帯）と、すすむ 向きの 小さい 矢印。札の うしろに 敷く。 */
function Road({ count }: { count: number }) {
  const rows = Math.ceil(count / COLS);
  const bands: React.ReactNode[] = [];
  for (let r = 0; r < rows; r += 1) {
    const n = Math.min(COLS, count - r * COLS);
    const first = r % 2 === 0 ? 0 : COLS - n;
    if (n > 1)
      bands.push(
        <span
          key={`h${r}`}
          className="bg-line-2 absolute rounded-full"
          style={{
            left: colCenter(first),
            width: `calc((100% - ${GAP_X * (COLS - 1)}px) / ${COLS} * ${n - 1} + ${GAP_X * (n - 1)}px)`,
            top: rowCenter(r) - ROAD / 2,
            height: ROAD,
          }}
        />,
      );
    if (r + 1 < rows)
      bands.push(
        <span
          key={`v${r}`}
          className="bg-line-2 absolute -translate-x-1/2 rounded-full"
          style={{
            left: colCenter(r % 2 === 0 ? COLS - 1 : 0),
            width: ROAD,
            top: rowCenter(r),
            height: TILE_H + GAP_Y,
          }}
        />,
      );
  }
  const arrows: React.ReactNode[] = [];
  for (let i = 0; i + 1 < count; i += 1) {
    const a = cell(i);
    const b = cell(i + 1);
    const down = a.row !== b.row;
    arrows.push(
      <span
        key={i}
        className="absolute h-[7px] w-[7px] border-t-[3px] border-r-[3px] border-white"
        style={{
          left: down ? colCenter(a.col) : colGap(Math.min(a.col, b.col)),
          top: down ? a.row * (TILE_H + GAP_Y) + TILE_H + GAP_Y / 2 : rowCenter(a.row),
          transform: `translate(-50%, -50%) rotate(${down ? 135 : b.col > a.col ? 45 : 225}deg)`,
        }}
      />,
    );
  }
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {bands}
      {arrows}
    </span>
  );
}

/**
 * 1つの ステージの 札。様子を 色・印・文字の 全部で 示す:
 * クリア = みどりの 地 ＋ 白い ✓／今 できる = ココアの 地 ＋ 番号／選んで いる = ティールの 地 ＋ 白い 内がわの 線 ＋ 少し 大きい／
 * ロック = 灰茶の 地 ＋ 点線の ふち ＋ 白い かぎ（うすく して 埋もれさせない）。
 */
function Tile<Id extends string | number>({
  spot,
  no,
  index,
  on,
  pose,
  onSelect,
}: {
  spot: TownSpot<Id>;
  no: number;
  index: number;
  on: boolean;
  pose: string | null;
  onSelect: (id: Id) => void;
}) {
  const { row, col } = cell(index);
  const look = spot.locked
    ? `${LOCK_BG} ${on ? "border-teal-btn" : "border-dashed border-white/60 shadow-[inset_0_2px_5px_rgb(0_0_0/0.2)]"}`
    : on
      ? "border-teal-deep bg-teal-btn"
      : spot.cleared
        ? "border-leaf-deep bg-leaf-btn shadow-[inset_0_2px_0_rgb(255_255_255/0.28),0_3px_0_var(--color-leaf-deep)]"
        : "border-cocoa-deep bg-cocoa-btn shadow-[inset_0_2px_0_rgb(255_255_255/0.22),0_3px_0_var(--color-cocoa-deep)]";
  const ring = on
    ? spot.locked
      ? "z-20 scale-[1.06] shadow-[inset_0_0_0_2px_white,inset_0_4px_6px_rgb(0_0_0/0.2)]"
      : "z-20 scale-[1.06] shadow-[inset_0_0_0_2px_white,0_3px_0_var(--color-teal-deep),0_8px_14px_rgb(17_92_101/0.3)]"
    : "z-10 hover:-translate-y-0.5";
  return (
    <button
      type="button"
      role="tab"
      aria-selected={on}
      className={`relative flex flex-col items-center justify-end rounded-[18px] border-2 pb-1.5 text-white transition duration-150 ease-out active:translate-y-0.5 ${look} ${ring}`}
      style={{ gridRow: row + 1, gridColumn: col + 1, height: TILE_H }}
      onClick={() => onSelect(spot.id)}
      data-testid={`stage-tab-${spot.id}`}
      data-cleared={spot.cleared}
      data-locked={spot.locked}
    >
      {/* 左上: 順番の 番号。クリアは ✓、ロックは かぎ */}
      <span
        className={`border-paper absolute -top-2 -left-2 grid h-6 w-6 place-items-center rounded-full border-2 text-xs leading-none font-extrabold text-white ${
          spot.cleared
            ? "bg-leaf-deep"
            : spot.locked
              ? "bg-cocoa-deep"
              : on
                ? "bg-teal-deep"
                : "bg-amber-btn"
        }`}
      >
        {spot.cleared ? (
          <IconCheck className="h-3.5 w-3.5" />
        ) : spot.locked ? (
          <IconLock className="h-3 w-3" />
        ) : (
          no
        )}
      </span>
      {/* 上の 段: 建物の 印と、上級の ある 店の 印（上級を クリアすると ✓） */}
      <span className="absolute top-2 flex items-center gap-1">
        <span
          aria-hidden
          className={`text-xl leading-none ${spot.locked ? "opacity-75 grayscale" : ""}`}
        >
          {spot.icon}
        </span>
        {spot.adv && (
          <span
            className={`flex h-5 items-center gap-px rounded-full border border-white/80 px-1 text-[11px] leading-none font-extrabold ${
              spot.adv.cleared ? "bg-leaf-deep" : "bg-amber-btn"
            }`}
            aria-label={t("select.townAdv")}
            data-testid={`town-adv-${spot.id}`}
            data-cleared={spot.adv.cleared}
          >
            <span aria-hidden>🔥</span>
            {spot.adv.cleared && <span aria-hidden>✓</span>}
          </span>
        )}
      </span>
      <span className="text-sm leading-[1.4] font-extrabold whitespace-nowrap">
        <RubyText text={spot.label} />
      </span>
      {(spot.cleared || spot.locked) && (
        <span className="sr-only">
          <RubyText text={t(spot.cleared ? "select.cleared" : "select.lockTag")} />
        </span>
      )}
      {/* クリアした 店の ネクマックス */}
      {pose && (
        <img
          src={`${BASE}img/nexmax/${pose}`}
          alt=""
          aria-hidden
          className="pointer-events-none absolute -top-5 -right-3 h-8 w-8 drop-shadow-[0_2px_2px_rgb(92_62_38/0.3)]"
          data-testid={`town-nexmax-${spot.id}`}
        />
      )}
      {spot.isNew && (
        <span
          aria-hidden
          className="border-paper bg-coral-btn absolute -top-2 -right-2 grid h-5 w-5 place-items-center rounded-full border-2 text-[11px] leading-none text-white"
        >
          ✦
        </span>
      )}
    </button>
  );
}

/**
 * ステージ選択の「町の 地図」（右上。docs/design/00_全体設計.md §2.1）。
 * 上に エリアの タブ（仕事・生活。クリアした 数つき）、下に その エリアの ステージを 順番に ならべた「道の 上の 札」。
 * 札を 押すと、うしろの 3D の 町（src/three/HubTown.tsx）の 建物と 同じ 動き（カードが 開く）。
 *
 * - 全部の エリアの 札は いつも 画面の 中に ある（たてに 動く 箱の 中に、エリアごとの 段を 並べる）。
 *   タブは その 段まで 動かすだけ。だから、選んで いない エリアの 札も そのまま 押せる（e2e も 同じ）。
 * - 絵の 地図が 届いたら、段の うしろに 絵を 敷くだけで よい（札と 道は データから 作るので、ステージが ふえても 絵を 作り直さない）。
 * - 町の 様子（クリア ✓・かぎ・上級の 🔥・クリアした 店の ネクマックス・夜・季節）は、3D の 町と 同じ データから 出す。
 */
export function TownMap<Id extends string | number>({
  rows,
  selected,
  onSelect,
  night,
  season,
}: {
  rows: readonly TownRow<Id>[];
  selected: Id;
  onSelect: (id: Id) => void;
  /** 全部の 建物を クリアした（3D の 町も 夜）。 */
  night: boolean;
  season: Season;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const selectedArea = Math.max(
    0,
    rows.findIndex((r) => r.spots.some((s) => s.id === selected)),
  );
  const [area, setArea] = useState(selectedArea);
  // 3D の 建物や 札で ステージを 選んだら、その エリアの タブに 切りかえる
  const [seen, setSeen] = useState(selected);
  if (seen !== selected) {
    setSeen(selected);
    setArea(selectedArea);
  }

  const sectionTop = (i: number) =>
    (scroller.current?.children[i] as HTMLElement | undefined)?.offsetTop ?? 0;

  // 選んだ 札が 見える 所まで 動かす（エリアの 段の 先頭。3行目より 下の 札なら その 札まで）
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    let top = sectionTop(selectedArea);
    const tile = box.querySelector<HTMLElement>('[aria-selected="true"]');
    if (tile) {
      const bottom =
        tile.getBoundingClientRect().bottom - box.getBoundingClientRect().top + box.scrollTop;
      top = Math.max(top, bottom + PAD_BOTTOM - box.clientHeight);
    }
    box.scrollTop = top;
  }, [selected, selectedArea]);

  const showArea = (i: number) => {
    setArea(i);
    if (scroller.current) scroller.current.scrollTop = sectionTop(i);
  };
  // 手で 動かした ときは、まん中に 見えて いる エリアの タブを 選んだ 色に する
  const onScroll = () => {
    const box = scroller.current;
    if (!box) return;
    const mid = box.scrollTop + box.clientHeight / 2;
    let idx = 0;
    for (let i = 0; i < box.children.length; i += 1) if (sectionTop(i) <= mid) idx = i;
    setArea(idx);
  };

  let poseIdx = 0;
  return (
    <div
      className="glass relative flex flex-col gap-2 rounded-[24px] p-2.5"
      role="tablist"
      aria-label={t("select.townMap")}
      data-testid="town-map"
      data-night={night}
      data-season={season}
    >
      {/* エリアの タブ（クリアした 数つき） */}
      <div className="flex items-stretch gap-2">
        {rows.map((row, i) => {
          const done = row.spots.filter((s) => s.cleared).length;
          return (
            <button
              key={row.labelKey}
              type="button"
              className={`btn min-h-12 flex-1 rounded-2xl px-3 py-1 text-base ${i === area ? "btn-teal" : "btn-sub"}`}
              aria-pressed={i === area}
              onClick={() => showArea(i)}
              data-testid={`town-area-${i}`}
            >
              <RubyText text={t(row.labelKey)} />
              <span className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-1 text-sm leading-none">
                <IconCheck className="h-3.5 w-3.5" />
                <span className="sr-only">
                  <RubyText text={t("select.areaCleared")} />
                </span>
                {done}/{row.spots.length}
              </span>
            </button>
          );
        })}
        {night && (
          <span
            aria-hidden
            className="bg-grape-btn border-grape-deep grid h-12 w-12 shrink-0 place-items-center rounded-2xl border-2 text-xl leading-none"
            data-testid="town-night"
          >
            🌙
          </span>
        )}
      </div>

      {/* エリアごとの 段（道の 上の 札）。たてに 動く */}
      <div
        ref={scroller}
        className="soft-scroll border-line relative snap-y snap-proximity overflow-y-auto overscroll-contain rounded-2xl border"
        style={{ height: VIEW_H }}
        onScroll={onScroll}
      >
        {rows.map((row, r) => (
          <div
            key={row.labelKey}
            className={`snap-start pr-3 pl-4 ${AREA_BG[r % AREA_BG.length]}`}
            style={{ minHeight: VIEW_H, paddingTop: PAD_TOP, paddingBottom: PAD_BOTTOM }}
          >
            <div
              className="relative grid"
              style={{
                gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
                columnGap: GAP_X,
                rowGap: GAP_Y,
              }}
            >
              <Road count={row.spots.length} />
              {row.spots.map((s, i) => (
                <Tile
                  key={s.id}
                  spot={s}
                  no={i + 1}
                  index={i}
                  on={selected === s.id}
                  pose={s.cleared ? NEXMAX_POSES[poseIdx++ % NEXMAX_POSES.length]! : null}
                  onSelect={(id) => {
                    setArea(r);
                    onSelect(id);
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

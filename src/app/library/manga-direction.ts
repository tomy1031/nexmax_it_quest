import directionJson from "@content/library/direction.json";
import framesJson from "@content/library/frames.json";
import type { LibraryDirection, LibraryFrames, LibraryManga } from "@/content/schema";

/**
 * まんがを アニメで 読む ための 演出（docs/design/11_ネクストメイクライブラリ.md §10）。
 * - コマの 四角は content/library/frames.json（scripts/detect_manga_frames.mjs が 作る）。
 * - どの 行が どの コマかは content/library/direction.json（絵を 見て 書いた 表）。
 * ここは 画面に 依らない 計算だけ（単体テストする）。
 */
export const FRAMES = framesJson as unknown as LibraryFrames;
export const DIRECTION = directionJson as unknown as LibraryDirection;

/** [x, y, 幅, 高さ]（絵の 幅・高さに 対する 割合）。 */
export type Rect = readonly [number, number, number, number];
export const WHOLE: Rect = [0, 0, 1, 1];

export type MangaLine = { speaker: string; text: string };

/** 1つの「ひと間」: どの コマを 映し、どの 行を 出すか（line が null なら 絵だけ 見せる）。 */
export interface Beat {
  frame: number | null;
  line: MangaLine | null;
}

/** 読む 単位（ページ。1コマ 1枚の 絵なら その コマ）。しおりの 番号と 同じ 並び。 */
export interface Unit {
  pageIndex: number;
  /** その ページの 最初の 単位か（ページの 題を 出す）。 */
  firstOfPage: boolean;
  image: string | null;
  /** 絵の 大きさ（px）。 */
  w: number;
  h: number;
  frames: Rect[];
  beats: Beat[];
  /** 1コマ 1枚の 絵（ゆっくり 寄る だけ）。 */
  single: boolean;
}

/**
 * ひと間の 並びを 作る。
 * - 説明の 字（caption）は ページ全体で 最初に 出す。
 * - 行は 台本の 順。行の コマは 演出の 表から（無い ときは ページ全体）。
 * - セリフの 無い コマは、それより 後ろの コマの 行が 始まる 前に「絵だけ」の ひと間を 入れる（とばさない）。
 */
export function buildBeats(
  lines: readonly MangaLine[],
  plan: readonly (number | null)[] | undefined,
  frameCount: number,
  caption?: string,
): Beat[] {
  const beats: Beat[] = [];
  if (caption) beats.push({ frame: null, line: { speaker: "narration", text: caption } });
  const frameOf = (i: number): number | null => {
    const n = plan?.[i];
    return typeof n === "number" && n < frameCount ? n : null;
  };
  const used = new Set<number>();
  lines.forEach((_, i) => {
    const f = frameOf(i);
    if (f !== null) used.add(f);
  });
  const shown = new Set<number>();
  const showSilentBefore = (limit: number) => {
    for (let k = 0; k < limit; k += 1)
      if (!used.has(k) && !shown.has(k)) {
        shown.add(k);
        beats.push({ frame: k, line: null });
      }
  };
  lines.forEach((line, i) => {
    const f = frameOf(i);
    if (f !== null) {
      showSilentBefore(f);
      shown.add(f);
    }
    beats.push({ frame: frameCount > 1 ? f : null, line });
  });
  if (frameCount > 1) showSilentBefore(frameCount);
  if (beats.length === 0) beats.push({ frame: null, line: null });
  return beats;
}

/** まんがの 読む 単位を 全部 作る（ページの 絵 → コマ・演出の 表を 引く）。 */
export function buildUnits(
  manga: LibraryManga,
  frames: LibraryFrames = FRAMES,
  direction: LibraryDirection = DIRECTION,
): Unit[] {
  const plan = direction.manga[manga.id] ?? [];
  const units: Unit[] = [];
  manga.pages.forEach((page, pageIndex) =>
    page.panels.forEach((panel, i) => {
      const found = panel.image ? frames.images[panel.image] : undefined;
      const rects: Rect[] = found ? found.frames.map((r) => [r[0], r[1], r[2], r[3]] as const) : [];
      const list = rects.length > 0 ? rects : [WHOLE];
      units.push({
        pageIndex,
        firstOfPage: i === 0,
        image: panel.image ?? null,
        w: found?.w ?? 1536,
        h: found?.h ?? 1024,
        frames: list,
        beats: buildBeats(panel.lines, plan[units.length], list.length, panel.caption),
        single: panel.size !== "page",
      });
    }),
  );
  return units;
}

/** カメラ（絵の 置き方）。絵を 箱に 収めた 大きさ（bw×bh）を 基に、左上を 原点に translate → scale。 */
export interface Camera {
  /** 絵を 箱に 収めた ときの 大きさ（px）。 */
  bw: number;
  bh: number;
  tx: number;
  ty: number;
  s: number;
}

/**
 * コマを 箱（cw×ch）いっぱいに 映す カメラ。
 * - pad: コマの まわりに 残す 余白（割合）。
 * - たて長の コマ（箱に 収めると 小さすぎる）は、幅に 合わせて 上から 下へ 流す（progress 0〜1）。
 * - 絵の 外（何も 無い 所）が 見えすぎない ように、はしを 止める。
 */
export function cameraFor(
  rect: Rect | null,
  img: { w: number; h: number },
  box: { w: number; h: number },
  opts: { pad?: number; maxScale?: number; progress?: number } = {},
): Camera {
  const cw = Math.max(1, box.w);
  const ch = Math.max(1, box.h);
  const fit = Math.min(cw / img.w, ch / img.h);
  const bw = img.w * fit;
  const bh = img.h * fit;
  const r = rect ?? WHOLE;
  const pad = opts.pad ?? 0.06;
  let rx = r[0] * bw;
  let ry = r[1] * bh;
  const rw = r[2] * bw;
  let rh = r[3] * bh;
  // たて長すぎる コマは、幅に 合わせた 窓を 上から 下へ 動かす
  const boxAspect = cw / ch;
  if (rw / rh < boxAspect * 0.62 && opts.progress !== undefined) {
    const winH = Math.min(rh, (rw / boxAspect) * 1.25);
    ry += (rh - winH) * Math.min(1, Math.max(0, opts.progress));
    rh = winH;
  }
  const s = Math.max(
    1,
    Math.min(opts.maxScale ?? 3.2, cw / (rw * (1 + pad * 2)), ch / (rh * (1 + pad * 2))),
  );
  const cx = rx + rw / 2;
  const cy = ry + rh / 2;
  const clamp = (t: number, size: number, view: number) =>
    size <= view ? (view - size) / 2 : Math.min(0, Math.max(view - size, t));
  rx = clamp(cw / 2 - s * cx, s * bw, cw);
  const ty = clamp(ch / 2 - s * cy, s * bh, ch);
  return { bw, bh, tx: rx, ty, s };
}

/** 2つの 四角を 囲む 四角（コマを 移る とき、いったん 引いて 両方を 見せる）。 */
export function unionRect(a: Rect | null, b: Rect | null): Rect {
  const A = a ?? WHOLE;
  const B = b ?? WHOLE;
  const x = Math.min(A[0], B[0]);
  const y = Math.min(A[1], B[1]);
  return [x, y, Math.max(A[0] + A[2], B[0] + B[2]) - x, Math.max(A[1] + A[3], B[1] + B[3]) - y];
}

/** 字の 長さで 決める 読む 時間（声が 使えない とき）。speed は 1 が ふつう。 */
export function readMs(text: string | null | undefined, speed = 1): number {
  if (!text) return 1700 / speed;
  const chars = text.replace(/\s+/g, "").length;
  return Math.round((1300 + chars * 120) / speed);
}

/** 話す 人ごとの 声（同じ 人は いつも 同じ 高さ・速さ）。 */
export function voiceFor(speaker: string): { pitch: number; rate: number } {
  if (speaker === "narration" || speaker === "gamen") return { pitch: 1, rate: 1 };
  if (speaker === "nexmax") return { pitch: 1.45, rate: 1.05 };
  let h = 2166136261;
  for (const ch of speaker) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pitch = 0.8 + ((h % 1000) / 1000) * 0.5; // 0.8〜1.3
  const rate = 0.93 + (((h >>> 10) % 1000) / 1000) * 0.12; // 0.93〜1.05
  return { pitch: Math.round(pitch * 100) / 100, rate: Math.round(rate * 100) / 100 };
}

/** 人では ない 話し手（説明・画面の 字）。 */
export function isNarrator(speaker: string): boolean {
  return speaker === "narration" || speaker === "gamen";
}

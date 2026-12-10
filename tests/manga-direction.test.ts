import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildBeats,
  buildUnits,
  cameraFor,
  DIRECTION,
  FRAMES,
  readMs,
  unionRect,
} from "@/app/library/manga-direction";
import { SPEAKER_VOICES } from "@/lib/speaker-voices";
import type { LibraryManga } from "@/content/schema";

/**
 * まんがを アニメで 読む 演出（docs/design/11_ネクストメイクライブラリ.md §10）。
 * - 全部の まんがの 全部の 行に コマが あり、番号が コマの 数の 中（lint:content と 同じ 決まりを 画面の 計算で も 見る）。
 * - カメラは コマを 箱の 中に 収める。
 */
const DIR = join("content", "library", "manga");
const ALL = readdirSync(DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(DIR, f), "utf8")) as LibraryManga);

describe("演出の 表", () => {
  it("まんがは 4つ。どの まんがにも 演出が ある", () => {
    expect(ALL.map((m) => m.id).sort()).toEqual(
      ["hajimari_manga", "kuuki_manga", "renraku_manga", "soudan_manga"].sort(),
    );
    for (const m of ALL) expect(DIRECTION.manga[m.id]).toBeDefined();
  });

  it("全部の 行が どこかの ひと間に 出る（とばさない・ふやさない）", () => {
    let pages = 0;
    for (const m of ALL) {
      const units = buildUnits(m);
      const panels = m.pages.flatMap((p) => p.panels);
      expect(units).toHaveLength(panels.length);
      pages += units.length;
      units.forEach((u, i) => {
        const panel = panels[i]!;
        const shown = u.beats.flatMap((b) => (b.line ? [b.line.text] : []));
        expect(shown).toEqual([
          ...(panel.caption ? [panel.caption] : []),
          ...panel.lines.map((l) => l.text),
        ]);
        const plan = DIRECTION.manga[m.id]![i]!;
        expect(plan).toHaveLength(panel.lines.length);
        for (const n of plan) if (n !== null) expect(n).toBeLessThan(u.frames.length);
        // コマは どれも 1回は 映る（セリフの 無い コマも とばさない）
        if (u.frames.length > 1) {
          const seen = new Set(u.beats.map((b) => b.frame));
          for (let k = 0; k < u.frames.length; k += 1) expect(seen.has(k)).toBe(true);
        }
      });
    }
    expect(pages).toBe(87);
  });

  it("コマの 四角は 絵の 中。ページの 絵は 全部 見つけて ある", () => {
    for (const m of ALL)
      for (const p of m.pages)
        for (const c of p.panels) {
          const f = FRAMES.images[c.image!];
          expect(f, c.image).toBeDefined();
          for (const [x, y, w, h] of f!.frames) {
            expect(x + w).toBeLessThanOrEqual(1.0001);
            expect(y + h).toBeLessThanOrEqual(1.0001);
          }
        }
  });
});

describe("ひと間の 並び", () => {
  const lines = [
    { speaker: "a", text: "1" },
    { speaker: "b", text: "2" },
    { speaker: "a", text: "3" },
  ];
  it("セリフの 無い コマは、後ろの コマの 前に 絵だけで 入る", () => {
    const beats = buildBeats(lines, [1, 1, 3], 4);
    expect(beats.map((b) => [b.frame, b.line?.text ?? null])).toEqual([
      [0, null],
      [1, "1"],
      [1, "2"],
      [2, null],
      [3, "3"],
    ]);
  });
  it("説明の 字は ページ全体で 最初に。コマが 1つなら ページ全体", () => {
    const beats = buildBeats(lines.slice(0, 1), [0], 1, "せつめい");
    expect(beats.map((b) => [b.frame, b.line?.speaker])).toEqual([
      [null, "narration"],
      [null, "a"],
    ]);
  });
  it("演出が 無い 行・コマの 外の 番号は ページ全体", () => {
    expect(buildBeats(lines, [null, 9, 0], 2).map((b) => b.frame)).toEqual([null, null, 0, 1]);
  });
});

describe("カメラ", () => {
  const img = { w: 1000, h: 1500 };
  const box = { w: 1200, h: 450 };
  it("ページ全体は 箱に 収まり、真ん中", () => {
    const c = cameraFor(null, img, box);
    expect(c.s).toBe(1);
    expect(c.bh).toBe(450);
    expect(c.tx).toBeCloseTo((1200 - c.bw) / 2);
  });
  it("横長の コマは 箱いっぱいに 寄り、コマが 箱の 中に 入る", () => {
    const r = [0, 0.3, 1, 0.25] as const;
    const c = cameraFor(r, img, box);
    expect(c.s).toBeGreaterThan(1.5);
    const top = c.ty + c.s * r[1] * c.bh;
    const bottom = c.ty + c.s * (r[1] + r[3]) * c.bh;
    const left = c.tx + c.s * r[0] * c.bw;
    const right = c.tx + c.s * (r[0] + r[2]) * c.bw;
    expect(top).toBeGreaterThanOrEqual(-0.5);
    expect(bottom).toBeLessThanOrEqual(450.5);
    expect(left).toBeGreaterThanOrEqual(-0.5);
    expect(right).toBeLessThanOrEqual(1200.5);
  });
  it("たて長の コマは 上から 下へ 流れる", () => {
    const top = cameraFor([0, 0, 1, 1], img, box, { progress: 0 });
    const bottom = cameraFor([0, 0, 1, 1], img, box, { progress: 1 });
    expect(top.s).toBeGreaterThan(1);
    expect(bottom.ty).toBeLessThan(top.ty);
  });
  it("2つの コマを 囲む 四角", () => {
    expect(unionRect([0, 0, 0.5, 0.2], [0.5, 0.5, 0.5, 0.5])).toEqual([0, 0, 1, 1]);
  });
});

describe("声と 時間", () => {
  it("まんがの 話し手は みんな 声が 決まって いる（同じ 人は いつも 同じ 声）", () => {
    const speakers = new Set(
      ALL.flatMap((m) =>
        m.pages.flatMap((p) => p.panels.flatMap((c) => c.lines.map((l) => l.speaker))),
      ),
    );
    for (const s of speakers) expect(SPEAKER_VOICES[s], s).toBeDefined();
  });
  it("長い 文ほど 長く 見せる。はやいと 短い", () => {
    expect(readMs("ながい ながい ながい 文です")).toBeGreaterThan(readMs("はい"));
    expect(readMs("はい", 1.35)).toBeLessThan(readMs("はい", 1));
  });
});

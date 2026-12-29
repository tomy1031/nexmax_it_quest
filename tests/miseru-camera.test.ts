import { describe, expect, it } from "vitest";
import { projectTo } from "@/stages/stage2/miseru-camera";
import { miseruShot, SCREEN, SHACHO_HEAD } from "@/stages/stage2/miseru-state";
import { WALL_POINTS, wallShot } from "@/stages/stage2/miseru-wall";
import type { V3 } from "@/three/layout";

/**
 * ページを 見せる: スクリーンと 山本社長の 顔が、パネルの 外に いっしょに 見える（docs/design/26_ページを見せる.md §4）。
 * パネルの 大きさは src/ui/miseru/Dock.tsx の 決まり（横長 = 右の 列・縦長 = 下の 48%）。
 */
const SIZES = [
  { name: "パソコン 1280x720", w: 1280, h: 720, side: 474 },
  { name: "スマホの 縦 390x844", w: 390, h: 844, side: 0 },
  { name: "スマホの 横 844x390", w: 844, h: 390, side: 330 },
] as const;
const freeOf = (s: (typeof SIZES)[number]) => ({
  left: 0,
  right: s.side ? 1 - s.side / s.w : 1,
  top: 58 / s.h,
  bottom: s.side ? 1 : 0.52,
});

describe.each(SIZES)("$name", (s) => {
  const free = freeOf(s);
  const aspect = s.w / s.h;
  const inside = (p: V3, shot: ReturnType<typeof miseruShot>) => {
    const at = projectTo(shot, aspect, p);
    expect(at.x).toBeGreaterThan(free.left);
    expect(at.x).toBeLessThan(free.right);
    expect(at.y).toBeGreaterThan(free.top);
    expect(at.y).toBeLessThan(free.bottom);
    return at;
  };
  it("スクリーンの 四すみと 山本社長の 頭が 入る。スクリーンは 横 300px 以上・頭は 50px 以上", () => {
    const shot = miseruShot("kaiwa", aspect, free);
    // CameraRig が スマホの ための 直しを もう1回 かけない（板が 3割 小さく なる）
    expect(shot.exact).toBe(true);
    const xs = SCREEN.map((p) => inside(p, shot).x * s.w);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(300);
    const [x, y, z] = SHACHO_HEAD;
    const l = inside([x - 0.36, y, z], shot).x;
    const r = inside([x + 0.36, y, z], shot).x;
    expect((r - l) * s.w).toBeGreaterThan(50);
    // 頭が スクリーンの 大きい 絵に かからない（下の 小さい 絵の 段より 下）
    const top = inside([x, y + 0.36, z], shot).y;
    const page = projectTo(shot, aspect, [x, SCREEN[0]![1] + 0.36, SCREEN[0]![2]]).y;
    expect(top).toBeGreaterThan(page);
  });
  it("顔に 寄る カメラ・帰った あとの カメラも、パネルの 外に 入る", () => {
    inside(SHACHO_HEAD, miseruShot("kao", aspect, free));
    for (const p of SCREEN) inside(p, miseruShot("photo", aspect, free));
  });
  it("会社の かべの 2つの ページと 奥田さんが 入る", () => {
    const shot = wallShot(aspect, free);
    for (const p of WALL_POINTS) {
      inside(p, shot);
      // おくの 列の いす・画面・すわって いる 人（z −1.35〜−0.15・高さ 1.4m まで）に かくれない
      for (const z of [-1.35, -0.15]) {
        const k = (z - shot.pos[2]) / (p[2] - shot.pos[2]);
        if (k > 0) expect(shot.pos[1] + (p[1] - shot.pos[1]) * k).toBeGreaterThan(1.4);
      }
    }
  });
});

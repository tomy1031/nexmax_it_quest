/** 地球儀の 上の 札（エリア・図書館・名所）の 置き方。画面の 座標（px）だけで 決める。 */
export type Box = { x: number; y: number; w: number; h: number };

export function hits(a: Box, b: Box, gap = 0): boolean {
  return (
    a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
  );
}

/**
 * 画面の ボタン（avoid）の 下に 入った 札を、いちばん 近い すき間へ ずらす 量。
 * ずらした 先が ほかの ボタンに かかる ことも あるので、くり返して 直す。どこへも 逃げられない ときは 0。
 */
export function pushOut(
  box: Box,
  avoid: readonly Box[],
  bounds: { w: number; h: number },
  gap = 6,
): { dx: number; dy: number } {
  const keep = (b: Box): Box => ({
    ...b,
    x: Math.min(Math.max(b.x, 4), Math.max(4, bounds.w - b.w - 4)),
    y: Math.min(Math.max(b.y, 4), Math.max(4, bounds.h - b.h - 4)),
  });
  const start = keep(box);
  const clear = (b: Box) => !avoid.some((o) => hits(b, o, gap - 0.5));
  if (clear(start)) return { dx: start.x - box.x, dy: start.y - box.y };
  // 候補: それぞれの ボタンの 右・左・下・上に ぴったり 寄せた 所と、その 組み合わせ
  const xs = [start.x];
  const ys = [start.y];
  for (const o of avoid) {
    xs.push(o.x + o.w + gap, o.x - box.w - gap);
    ys.push(o.y + o.h + gap, o.y - box.h - gap);
  }
  let best: { dx: number; dy: number } | null = null;
  for (const x of xs)
    for (const y of ys) {
      const b = keep({ ...box, x, y });
      if (!clear(b)) continue;
      const dx = b.x - box.x;
      const dy = b.y - box.y;
      if (!best || Math.hypot(dx, dy) < Math.hypot(best.dx, best.dy)) best = { dx, dy };
    }
  return best ?? { dx: 0, dy: 0 };
}

export type Candidate = { id: string; box: Box; facing: number };

/**
 * 名所の 札は、正面に 近い 物から 少しだけ 出す。エリアの 札・ボタン・ほかの 名所の 札とは 重ねない。
 * 今 出て いる 札は 少し 有利に して、回して いる 間に ちらちら 入れかわらない ように する。
 */
export function chooseMarks(
  list: readonly Candidate[],
  taken: readonly Box[],
  bounds: { w: number; h: number },
  shown: ReadonlySet<string>,
  max: number,
): Set<string> {
  const used = [...taken];
  const out = new Set<string>();
  const score = (c: Candidate) => c.facing + (shown.has(c.id) ? 0.12 : 0);
  for (const c of [...list].sort((a, b) => score(b) - score(a))) {
    if (out.size >= max) break;
    const old = shown.has(c.id);
    if (c.facing < (old ? 0.56 : 0.62)) continue;
    const { x, y, w, h } = c.box;
    if (x < 2 || y < 2 || x + w > bounds.w - 2 || y + h > bounds.h - 2) continue;
    if (used.some((u) => hits(c.box, u, old ? 1 : 8))) continue;
    out.add(c.id);
    used.push(c.box);
  }
  return out;
}

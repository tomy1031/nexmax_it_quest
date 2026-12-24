/**
 * Aoba の ページの 描き方（docs/design/26_ページを見せる.md §4）。
 * 3D の スクリーン・パソコンの 画面・第3章の かべの 画面は、全部 ここの 同じ 描き方を 使う。
 * 学生の 言葉は 字として 描くだけ（HTML に しない）。
 *
 * 大きさは 決まった 数（1つの 所は 1000×500）で 描いて、板の 大きさに のばす。
 */
import { loadImage } from "@/app/library/world/textures";
import { drawRuby, measureRuby, roundRect } from "@/factory/text-canvas";
import type { MiseruPage, MiseruSection } from "@/content/schema";
import { BASE_URL } from "@/lib/env";
import { colorOf, MISERU, missingIn, storiesOn, zairyoById } from "@/lib/miseru";

type Ctx = CanvasRenderingContext2D;

export const SECTION_W = 1000;
export const SECTION_H = 500;
/** スクリーン 1まい: 上に 1つの 所、下に 5つの 小さい 絵。 */
export const SCREEN_W = 1000;
export const SCREEN_H = 620;
const THUMB = { w: 186, h: 93, y: 514, gap: 10, x0: 15 };

const img = (name: string) => `${BASE_URL}img/youken/${name}.webp`;
const PHOTO = {
  hero: img("hero"),
  shop: img("shop_image"),
  cafe: img("macha_cafe"),
  latte: img("macha_latte"),
  sado: img("sado"),
  lesson: img("matcha_culture"),
};
/** 「その 日の 写真」: 絵が できるまで 仮に 抹茶の 写真（docs/codex/その日の写真.md）。 */
const DAY_PHOTO = PHOTO.latte;

export type PageImages = Map<string, HTMLImageElement>;
export async function loadPageImages(): Promise<PageImages> {
  const out: PageImages = new Map();
  await Promise.all(
    Object.values(PHOTO).map(async (url) => {
      const got = await loadImage(url);
      if (got) out.set(url, got);
    }),
  );
  return out;
}

/** 先に 読む 字（板の 字体）。 */
export const pageFontText = (page: MiseruPage): string =>
  [
    ...MISERU.zairyo.map((z) => z.page + z.label),
    ...Object.values(MISERU.page).flatMap((v) =>
      typeof v === "string" ? [v] : Array.isArray(v) ? v : Object.values(v),
    ),
    ...MISERU.sections.map((s) => s.label + s.head),
    page.top,
    ...page.send.map((s) => s.text),
  ].join("");

// ── 小さい 道具 ───────────────────────────────────────

/** 幅に 入る 行に 分ける。空白で 切り、空白の 無い 長い 言葉は 字で 切る。 */
export function wrap(ctx: Ctx, text: string, maxW: number, size: number): string[] {
  const width = (s: string) => measureRuby(ctx, s, { size, color: "" });
  const lines: string[] = [];
  let cur = "";
  // 言葉の 間（スペース）と「。」の あとで 切る
  for (const tok of text.match(/[^\s。]+。*[」）]*\s*|\S+\s*/g) ?? []) {
    if (width((cur + tok).trimEnd()) <= maxW) {
      cur += tok;
      continue;
    }
    if (cur) lines.push(cur.trimEnd());
    cur = "";
    for (const ch of tok) {
      if (cur && width(cur + ch) > maxW) {
        lines.push(cur);
        cur = ch;
      } else cur += ch;
    }
  }
  if (cur.trim()) lines.push(cur.trimEnd());
  return lines;
}

interface TextOpts {
  size: number;
  color: string;
  align?: "left" | "center";
  /** 上下の まん中に 置く。 */
  middle?: boolean;
}
/** 四角に 入る まで 字を 小さく して 描く。描いた 高さを 返す。 */
export function text(
  ctx: Ctx,
  s: string,
  x: number,
  y: number,
  w: number,
  h: number,
  { size, color, align = "left", middle = false }: TextOpts,
): number {
  let at = size;
  let lines = wrap(ctx, s, w, at);
  while (at > 18 && lines.length * at * 1.62 > h) {
    at -= 2;
    lines = wrap(ctx, s, w, at);
  }
  const used = lines.length * at * 1.62;
  const top = middle ? y + Math.max(0, (h - used) / 2) : y;
  lines.forEach((l, i) =>
    drawRuby(ctx, l, align === "center" ? x + w / 2 : x, top + at * 1.34 + i * at * 1.62, {
      size: at,
      color,
      align,
    }),
  );
  return used;
}

export function fillRound(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  bg: string,
) {
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
}

/** 四角 いっぱいに 写真（はみ出した 所は 切る）。無ければ 色だけ。 */
function photo(
  ctx: Ctx,
  images: PageImages,
  url: string,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  tint?: string,
) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = "#c9c9c4";
  ctx.fillRect(x, y, w, h);
  const im = images.get(url);
  if (im) {
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    const iw = im.naturalWidth * k;
    const ih = im.naturalHeight * k;
    ctx.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
    if (tint) {
      ctx.globalCompositeOperation = "color";
      ctx.fillStyle = tint;
      ctx.fillRect(x, y, w, h);
    }
  }
  ctx.restore();
}

/** 「まだ 分かりません」（空いた 所）。 */
function emptyBox(ctx: Ctx, x: number, y: number, w: number, h: number, label: string) {
  ctx.save();
  fillRound(ctx, x, y, w, h, 16, "#f3f2ef");
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#8a857c";
  roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 15);
  ctx.stroke();
  ctx.restore();
  text(ctx, label, x + 12, y, w - 24, h, {
    size: 34,
    color: "#5f5a52",
    align: "center",
    middle: true,
  });
}

function pill(ctx: Ctx, s: string, x: number, y: number, h: number, bg: string, maxW = 900) {
  let size = h * 0.52;
  while (size > 16 && measureRuby(ctx, s, { size, color: "" }) + h * 0.8 > maxW) size -= 2;
  const w = measureRuby(ctx, s, { size, color: "" }) + h * 0.8;
  fillRound(ctx, x, y, w, h, h / 2, bg);
  drawRuby(ctx, s, x + h * 0.4, y + h * 0.5 + size * 0.52, { size, color: "#ffffff" });
  return w;
}

// ── 5つの 所 ─────────────────────────────────────────

interface Paint {
  ctx: Ctx;
  page: MiseruPage;
  images: PageImages;
  main: string;
  soft: string;
  ink: string;
  /** 大きく した 所の 字の 倍。 */
  k: number;
}

const P = MISERU.page;
const storyText = (page: MiseruPage) =>
  storiesOn(page)
    // 中身の 話が あれば「思いを 聞いて ください」は 題だけに する
    .filter((id, _i, all) => id !== "heart" || all.length === 1)
    .map((id) => zairyoById(id)!.page);

function heading(p: Paint, section: MiseruSection) {
  const s = MISERU.sections.find((x) => x.id === section)!;
  drawRuby(p.ctx, s.head, 40, 78, { size: 44, color: p.ink });
  p.ctx.fillStyle = p.main;
  p.ctx.fillRect(40, 94, 90, 7);
}

/** 下の 方に 小さく 置いた 思いの 話。 */
function smallStory(p: Paint, y: number, h: number) {
  const { ctx, page } = p;
  const body = storyText(page).join(" ");
  const big = page.storySize === "big";
  if (big) fillRound(ctx, 30, y, 940, h, 14, p.main);
  text(ctx, body, 46, y + 4, 908, h - 8, {
    size: big ? 32 : 24,
    color: big ? "#ffffff" : "#5f5a52",
    middle: true,
  });
}

function top(p: Paint) {
  const { ctx, page, images, main } = p;
  const hai = page.color === "hai";
  const fancy = page.deco.includes("top");
  const dayPhoto = page.photoAt === "top";
  photo(ctx, images, fancy ? PHOTO.shop : PHOTO.hero, 0, 0, 1000, 500, 0, main);
  ctx.fillStyle = main;
  ctx.globalAlpha = hai ? 0.72 : 0.68;
  ctx.fillRect(0, 0, 1000, 500);
  ctx.globalAlpha = 1;
  drawRuby(ctx, P.site, 40, 58, { size: 28, color: "#ffffff" });

  const side = dayPhoto || fancy;
  const w = side ? 560 : 920;
  const story = page.storyAt === "top" ? storyText(page) : [];
  const head = page.top || (story[0] ?? P.boshu);
  const rest = page.top ? story : story.slice(1);
  const size = (page.top ? 64 : story.length ? 50 : 62) * p.k;
  let y = 96;
  const hh = rest.length ? 200 : 260;
  y += text(ctx, head, 40, y, w, hh, { size, color: "#ffffff" });
  if (rest.length) {
    const small = page.storySize === "small";
    text(ctx, rest.join(" "), 40, y + 8, w, 400 - y - 8, {
      size: small ? 26 : 34,
      color: "#ffffff",
    });
  }
  if (head === P.boshu) text(ctx, P.boshuSub, 40, y + 14, w, 100, { size: 34, color: "#ffffff" });
  else pill(ctx, P.boshu, 40, 420, 56, "#00000066", w);
  if (dayPhoto || fancy) {
    fillRound(ctx, 630, 74, 340, 356, 14, "#ffffff");
    photo(ctx, images, dayPhoto ? DAY_PHOTO : PHOTO.latte, 646, 90, 308, 324, 8);
  }
}

function jobs(p: Paint, bottom: number) {
  const { ctx, page, images } = p;
  heading(p, "jobs");
  const fancy = page.deco.includes("jobs");
  const list = [
    { id: "job1", head: P.job1Head, icon: "🍵", photo: PHOTO.lesson },
    { id: "job2", head: P.job2Head, icon: "🏠", photo: PHOTO.cafe },
  ];
  const h = bottom - 122;
  list.forEach((j, i) => {
    const x = 40 + i * 470;
    fillRound(ctx, x, 118, 450, h, 18, "#ffffff");
    ctx.lineWidth = 3;
    ctx.strokeStyle = p.main;
    roundRect(ctx, x, 118, 450, h, 18);
    ctx.stroke();
    if (page.given.includes(j.id)) {
      const pic = fancy ? 170 : 0;
      if (fancy) photo(ctx, images, j.photo, x + 12, 130, 426, pic, 12);
      text(ctx, j.head, x + 24, 124 + pic, 402, 74, { size: 38, color: p.ink });
      text(ctx, zairyoById(j.id)!.page, x + 24, 194 + pic, 402, h - 84 - pic, {
        size: 34 * p.k,
        color: "#3a342c",
      });
    } else {
      text(ctx, j.head, x + 24, 124, 402, 74, { size: 38, color: p.ink });
      emptyBox(ctx, x + 24, 204, 402, h - 106, P.aki);
    }
  });
}

function cond(p: Paint, bottom: number) {
  const { ctx, page } = p;
  heading(p, "cond");
  const rows = ["pay", "cond", "start"] as const;
  const lost = missingIn(page, "cond");
  const weight = { pay: 1.15, cond: 1.3, start: 0.8 };
  const total = rows.reduce((n, r) => n + weight[r], 0);
  const h = bottom - 118 - 16;
  let y = 116;
  for (const id of rows) {
    const rh = (h * weight[id]) / total;
    fillRound(ctx, 40, y, 230, rh, 14, p.main);
    text(ctx, P.rows[id], 52, y, 206, rh, {
      size: 32,
      color: "#ffffff",
      align: "center",
      middle: true,
    });
    if (lost.includes(id)) emptyBox(ctx, 282, y, 678, rh, P.aki);
    else {
      fillRound(ctx, 282, y, 678, rh, 14, "#ffffff");
      text(ctx, zairyoById(id)!.page, 304, y, 636, rh, {
        size: 34 * p.k,
        color: "#3a342c",
        middle: true,
      });
    }
    y += rh + 8;
  }
}

function look(p: Paint, bottom: number) {
  const { ctx, page, images, main } = p;
  heading(p, "look");
  const h = bottom - 122;
  const tint = page.color === "midori" ? undefined : main;
  const fancy = page.deco.includes("look");
  if (page.photoAt === "look") {
    fillRound(ctx, 40, 118, 450, h, 14, "#ffffff");
    photo(ctx, images, DAY_PHOTO, 54, 132, 422, h - 90, 8);
    text(ctx, zairyoById("photo")!.label, 54, 118 + h - 76, 422, 70, {
      size: 32,
      color: p.ink,
      align: "center",
      middle: true,
    });
  } else {
    photo(ctx, images, PHOTO.shop, 40, 118, 450, h, 18, tint);
  }
  if (fancy) {
    photo(ctx, images, PHOTO.sado, 510, 118, 450, h / 2 - 6, 18, tint);
    photo(ctx, images, PHOTO.latte, 510, 118 + h / 2 + 6, 450, h / 2 - 6, 18, tint);
    return;
  }
  // 色を 聞いて 渡して いれば、色の 名前も 出す
  const named = page.color !== "hai";
  photo(ctx, images, PHOTO.sado, 510, 118, 450, named ? h - 96 : h, 18, tint);
  if (!named) return;
  fillRound(ctx, 510, 118 + h - 80, 450, 80, 14, main);
  text(ctx, colorOf(page.color).label, 510, 118 + h - 80, 450, 80, {
    size: 34,
    color: "#ffffff",
    align: "center",
    middle: true,
  });
}

function apply(p: Paint, bottom: number) {
  const { ctx, page } = p;
  heading(p, "apply");
  const h = bottom - 122;
  const wide = !page.given.includes("apply") && page.send.length === 0;
  const w = wide ? 920 : 440;
  P.form.forEach((f, i) => {
    const y = 118 + i * ((h - 92) / 3);
    fillRound(ctx, 40, y, w, (h - 92) / 3 - 10, 12, "#ffffff");
    text(ctx, f, 58, y, w - 36, (h - 92) / 3 - 10, { size: 30, color: "#5f5a52", middle: true });
  });
  fillRound(ctx, 40, 118 + h - 82, w, 78, 39, p.main);
  text(ctx, P.send, 40, 118 + h - 82, w, 78, {
    size: 36,
    color: "#ffffff",
    align: "center",
    middle: true,
  });
  if (wide) return;
  let y = 118;
  if (page.given.includes("apply")) {
    const ah = page.send.length ? h * 0.5 : h;
    fillRound(ctx, 500, y, 460, ah - 8, 14, "#ffffff");
    if (page.deco.includes("apply")) {
      [P.deco.step1, P.deco.step2].forEach((s, i) => {
        const sy = y + 10 + i * ((ah - 28) / 2);
        const sh = (ah - 28) / 2 - 8;
        fillRound(ctx, 516, sy, 62, sh, 12, p.main);
        text(ctx, String(i + 1), 516, sy, 62, sh, {
          size: 38,
          color: "#ffffff",
          align: "center",
          middle: true,
        });
        text(ctx, s, 594, sy, 350, sh, { size: 34, color: "#3a342c", middle: true });
      });
    } else {
      text(ctx, zairyoById("apply")!.page, 520, y + 4, 420, ah - 16, {
        size: 30,
        color: "#3a342c",
        middle: true,
      });
    }
    y += ah;
  }
  const n = page.send.length;
  page.send.forEach((s, i) => {
    const sh = Math.min(76, (118 + h - y) / n - 8);
    // 知らない 名前は「学生さんの 声」として、そのまま 出す
    pill(
      ctx,
      s.id ? s.text : P.sendFrom.replace("%text%", s.text),
      500,
      y + i * (sh + 8),
      sh,
      p.main,
      460,
    );
  });
}

/** 1つの 所を 1000×500 の 大きさで 描く。 */
export function drawSection(
  ctx: Ctx,
  page: MiseruPage,
  section: MiseruSection,
  images: PageImages,
) {
  const c = colorOf(page.color);
  const p: Paint = {
    ctx,
    page,
    images,
    main: c.main,
    soft: c.soft,
    ink: c.ink,
    k: page.big.includes(section) ? 1.25 : 1,
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, SECTION_W, SECTION_H);
  ctx.clip();
  ctx.fillStyle = c.soft;
  ctx.fillRect(0, 0, SECTION_W, SECTION_H);
  if (section === "top") top(p);
  else {
    const here = page.storyAt === section && storiesOn(page).length > 0;
    const sh = page.storySize === "big" ? 112 : 66;
    const bottom = here ? 480 - sh : 482;
    ({ jobs, cond, look, apply })[section](p, bottom);
    if (here) smallStory(p, 490 - sh, sh);
  }
  ctx.restore();
}

export interface ScreenMarks {
  view: MiseruSection;
  /** わくを 付ける 所（社長が 気に した 所・押した 所）。 */
  mark?: MiseruSection | null;
}

/** スクリーン 1まい（1つの 所と、5つの 小さい 絵）。w・h は 板の 大きさ（px）。 */
export function drawScreen(
  ctx: Ctx,
  w: number,
  h: number,
  page: MiseruPage,
  images: PageImages,
  { view, mark }: ScreenMarks,
) {
  ctx.save();
  ctx.scale(w / SCREEN_W, h / SCREEN_H);
  ctx.fillStyle = "#20262c";
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  drawSection(ctx, page, view, images);
  if (mark === view) {
    ctx.lineWidth = 12;
    ctx.strokeStyle = "#ffb02e";
    ctx.strokeRect(6, 6, SECTION_W - 12, SECTION_H - 12);
  }
  page.order.forEach((s, i) => {
    const x = THUMB.x0 + i * (THUMB.w + THUMB.gap);
    ctx.save();
    ctx.translate(x, THUMB.y);
    ctx.scale(THUMB.w / SECTION_W, THUMB.h / SECTION_H);
    drawSection(ctx, page, s, images);
    ctx.restore();
    if (s !== view && s !== mark) {
      ctx.fillStyle = "#20262c66";
      ctx.fillRect(x, THUMB.y, THUMB.w, THUMB.h);
    } else {
      ctx.lineWidth = 7;
      ctx.strokeStyle = s === view ? "#ffffff" : "#ffb02e";
      ctx.strokeRect(x, THUMB.y, THUMB.w, THUMB.h);
    }
  });
  ctx.restore();
}

/** 押した 所（板の px）。上の 大きい 所なら いま 出て いる 所。 */
export function sectionAt(
  x: number,
  y: number,
  w: number,
  h: number,
  page: MiseruPage,
  view: MiseruSection,
): MiseruSection {
  const lx = (x / w) * SCREEN_W;
  const ly = (y / h) * SCREEN_H;
  if (ly < THUMB.y - 6) return view;
  const i = Math.floor((lx - THUMB.x0 + THUMB.gap / 2) / (THUMB.w + THUMB.gap));
  return page.order[Math.max(0, Math.min(page.order.length - 1, i))]!;
}

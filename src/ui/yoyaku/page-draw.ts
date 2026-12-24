/**
 * 予約の ページの 描き方（docs/design/28_予約のページ.md §4）。会議室の スクリーンの 右 半分。
 * 打ち合わせの 間は、聞いた 分だけ 欄が 出る。まだ 聞いて いない 所は、点線の 四角（押すと その 話の 言葉が 出る）。
 */
import { drawRuby, roundRect } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { askById, KOKAI, pageOf, PEOPLE_ROW, UCHIAWASE, type PageView } from "@/lib/yoyaku";
import { hitotsuSaved, kataSaved, knownOf, type YoyakuSave } from "@/lib/yoyaku-store";
import { fillRound, text } from "@/ui/miseru/page-draw";

type Ctx = CanvasRenderingContext2D;

export const PAGE_W = 860;
export const PAGE_H = 930;
const GREEN = "#2f6b45";
const GREY = "#6b7280";
const INK = "#23312a";
const PAGE = UCHIAWASE.page;

export interface PageScreen {
  view: PageView;
  /** 公開の 日を 聞けた。 */
  itsu: boolean;
  /** 押せる（質問して いる 間）。 */
  open: boolean;
  /** 小川店長の スマホ（9人）に 出て いる 言葉。 */
  sumaho?: string | null;
}

/** 保存から、いまの ページ（done = 7月 30日の でき上がった ページ）。 */
export function pageScreen(
  s: YoyakuSave,
  o: { open: boolean; done?: boolean; sumaho?: string | null },
): PageScreen {
  const memo = s.kata || o.done ? { kata: kataSaved(s), label: hitotsuSaved(s) } : null;
  if (!o.done) {
    const known = knownOf(s);
    return { view: pageOf(known, memo), itsu: known.includes("itsu"), open: o.open };
  }
  const view = pageOf(["nani", "jikan", "itsumade", "iro", "ato-page"], memo);
  const people = `${PEOPLE_ROW.limit.answer}${PEOPLE_ROW.limit.unit ?? ""}`;
  view.fields = view.fields.map((f) => (f.id === "people" ? { ...f, limit: people } : f));
  return { view, itsu: true, open: false, sumaho: o.sumaho };
}

interface Row {
  y: number;
  h: number;
  field?: PageView["fields"][number];
  spot?: string;
}
const TOP = 250;
const ROW_H = 78;
const KOKAI_Y = 842;

/** 行の 場所（描く 所と、押した 所を 見る 所で 同じ 物を 使う）。 */
export function rowsOf({ view }: PageScreen): Row[] {
  const rows: Omit<Row, "y">[] = [];
  const at = (id: string) => view.fields.find((f) => f.id === id);
  for (const { id } of PAGE.fields) {
    const field = at(id);
    if (field)
      rows.push({
        h: ROW_H,
        field,
        spot: (id === "date" || id === "people") && !field.limit ? id : undefined,
      });
    else if (id === "name") rows.push({ h: 104, spot: "form" });
    else if (id === "date" || id === "people") rows.push({ h: ROW_H, spot: id });
  }
  const memo = at("memo");
  if (memo) rows.push({ h: ROW_H, field: memo });
  let y = TOP;
  return rows.map((r) => {
    const row = { ...r, y };
    y += r.h + 8;
    return row;
  });
}

/** 押した 所（ページの 中の px）が、どの 話か。 */
export function spotAt(x: number, y: number, screen: PageScreen): string | null {
  if (!screen.open || x < 0 || x > PAGE_W) return null;
  if (!screen.itsu && y >= KOKAI_Y - 6) return "kokai";
  return rowsOf(screen).find((r) => r.spot && y >= r.y && y <= r.y + r.h)?.spot ?? null;
}

/** まだ 聞いて いない 所（画面の ボタンと 同じ 物）。 */
export function openSpots(screen: PageScreen): string[] {
  const open = rowsOf(screen).flatMap((r) => (r.spot ? [r.spot] : []));
  return screen.itsu ? open : [...open, "kokai"];
}

export const PAGE_FONT = [
  PAGE.site,
  PAGE.title,
  PAGE.button,
  PAGE.aki,
  ...PAGE.fields.map((f) => f.label),
  ...PAGE.spots.map((s) => s.chip),
  ...UCHIAWASE.asks.flatMap((a) => (a.page ?? []).map((p) => p.value ?? "")),
  ...KOKAI.yoyaku.miseru.yoyaku.kyunin.kiita.page,
  PEOPLE_ROW.limit.unit ?? "",
  t("yoyaku.kakuninPage"),
].join("");

function dashed(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#c47a14";
  ctx.fillStyle = "#fff6df";
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  drawRuby(ctx, "?", x + w / 2, y + h / 2 + 18, { size: 46, color: "#9a5b06", align: "center" });
}

export function drawPage(ctx: Ctx, screen: PageScreen): void {
  const { view, open, itsu, sumaho } = screen;
  const main = view.green ? GREEN : GREY;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  // ブラウザの 帯
  ctx.fillStyle = "#e5e7eb";
  ctx.fillRect(0, 0, PAGE_W, 62);
  fillRound(
    ctx,
    18,
    12,
    PAGE_W - 36 - (view.kakunin ? 250 : 0) - (view.phone ? 64 : 0),
    40,
    20,
    "#ffffff",
  );
  drawRuby(ctx, `🔒 ${PAGE.url}`, 38, 42, { size: 24, color: "#374151", ruby: false });
  if (view.phone) drawRuby(ctx, "📱", PAGE_W - 60, 44, { size: 34, color: "#111", ruby: false });
  if (view.kakunin) {
    const x = PAGE_W - 262 - (view.phone ? 64 : 0);
    fillRound(ctx, x, 6, 240, 56, 14, "#ffffff");
    text(ctx, `🔎 ${t("yoyaku.kakuninPage")}`, x + 8, 4, 224, 56, {
      size: 26,
      color: INK,
      align: "center",
      middle: true,
    });
  }
  ctx.fillStyle = main;
  ctx.fillRect(0, 62, PAGE_W, 84);
  text(ctx, `🍵 ${PAGE.site}`, 28, 62, PAGE_W - 56, 84, {
    size: 38,
    color: "#ffffff",
    middle: true,
  });
  text(ctx, `📅 ${PAGE.title}`, 28, 156, PAGE_W - 56, 80, { size: 44, color: INK, middle: true });

  for (const r of rowsOf(screen)) {
    if (!r.field) {
      if (open) dashed(ctx, 28, r.y, PAGE_W - 56, r.h);
      else {
        ctx.fillStyle = "#f3f4f6";
        roundRect(ctx, 28, r.y, PAGE_W - 56, r.h, 14);
        ctx.fill();
      }
      continue;
    }
    const memo = r.field.id === "memo";
    const boxX = memo ? 500 : 230;
    text(ctx, r.field.label, 28, r.y, boxX - 40, r.h, { size: 32, color: INK, middle: true });
    if (r.spot && open) dashed(ctx, boxX, r.y, PAGE_W - 28 - boxX, r.h);
    else {
      ctx.strokeStyle = "#9ca3af";
      ctx.lineWidth = 3;
      ctx.fillStyle = "#ffffff";
      roundRect(ctx, boxX, r.y + 6, PAGE_W - 28 - boxX, r.h - 12, 12);
      ctx.fill();
      ctx.stroke();
      if (r.field.limit)
        text(ctx, r.field.limit, boxX + 20, r.y, PAGE_W - 68 - boxX, r.h, {
          size: 32,
          color: "#1f6a4f",
          middle: true,
        });
    }
  }

  if (view.fields.length > 0) {
    fillRound(ctx, PAGE_W / 2 - 170, 764, 340, 68, 34, main);
    text(ctx, PAGE.button, PAGE_W / 2 - 170, 764, 340, 68, {
      size: 34,
      color: "#ffffff",
      align: "center",
      middle: true,
    });
  }
  if (itsu)
    text(ctx, `🚀 ${askById("itsu")?.memo ?? ""}`, 28, KOKAI_Y, PAGE_W - 56, 76, {
      size: 30,
      color: "#7a4a00",
      align: "center",
      middle: true,
    });
  else if (open) {
    drawRuby(ctx, "🚀", 34, KOKAI_Y + 52, { size: 40, color: "#111", ruby: false });
    dashed(ctx, 100, KOKAI_Y, PAGE_W - 128, 76);
  }

  if (sumaho) {
    // 小川店長の スマホ（9人を 入れた ところ）
    ctx.fillStyle = "rgba(20,24,30,0.45)";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    const x = PAGE_W / 2 - 230;
    fillRound(ctx, x, 120, 460, 700, 50, "#22262d");
    fillRound(ctx, x + 18, 142, 424, 656, 34, "#ffffff");
    fillRound(ctx, x + 18, 142, 424, 90, 34, GREEN);
    text(ctx, PAGE.title, x + 18, 142, 424, 90, {
      size: 34,
      color: "#ffffff",
      align: "center",
      middle: true,
    });
    text(ctx, PAGE.fields.find((f) => f.id === "people")!.label, x + 44, 270, 130, 90, {
      size: 34,
      color: INK,
      middle: true,
    });
    ctx.strokeStyle = "#d1242f";
    ctx.lineWidth = 5;
    roundRect(ctx, x + 180, 276, 230, 78, 12);
    ctx.stroke();
    drawRuby(ctx, "9", x + 295, 332, { size: 46, color: INK, align: "center", ruby: false });
    fillRound(ctx, x + 40, 400, 380, 330, 20, "#fff1c9");
    text(ctx, sumaho, x + 60, 410, 340, 310, {
      size: 38,
      color: INK,
      align: "center",
      middle: true,
    });
  }
}

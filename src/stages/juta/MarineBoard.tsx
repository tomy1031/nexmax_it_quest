import { Suspense, useMemo } from "react";
import characters from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { drawRuby, roundRect } from "@/factory/text-canvas";
import {
  barsOf,
  commas,
  gamenList,
  barColor,
  knownPlans,
  MARINE,
  planOf,
  sortStep,
  useMarine,
  useMarineLive,
  yokenDoc,
  type MarineSave,
  type Placed,
  type SortStep,
} from "@/lib/marine";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { CAL_H, CAL_SCREEN, CAL_W, CAL_Y } from "@/stages/stage2/mail-shots";
import { BOARD_H, BOARD_W, drawBlock, emoji, pill } from "@/stages/stage2/Whiteboard";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";

/**
 * 受託（要件定義の 後半・見積もり）の 3D の 板（docs/design/19_案件の構成.md §19・§20）。
 * 画面で して いる ことと 同じ 物（流れの 図・4つに 分けた カード・要件定義書・画面の 一覧・つながり・日数の 棒・案）を、
 * 会議室の ホワイトボードと、オフィスの おくの かべの 画面に 出す（AGENTS.md ルール10）。
 * 出す 物は 場面ごとに 決まる（BOARD_OF）。中身は src/lib/marine.ts の 保存と 今の 様子から 作る。
 */

type BoardKind = "nagare" | "wakeru" | "yoken" | "gamen" | "tsunagari" | "bou" | "an";

/** 場面 → 板に 出す 物（会議室と オフィスの どちらでも 同じ 表を 見る）。 */
const BOARD_OF: Record<string, BoardKind> = {
  "youken:s06-nagare": "nagare",
  "youken:s07-youken": "wakeru",
  "youken:s08-goui": "yoken",
  "mitsumori:s01-yominaosu": "yoken",
  "mitsumori:s02-gamen": "gamen",
  "mitsumori:s03-tsunagu": "tsunagari",
  "mitsumori:s04-mihon": "gamen",
  "mitsumori:s05-tashikameru": "gamen",
  "mitsumori:s06-hani": "gamen",
  "mitsumori:s07-kijun": "gamen",
  "mitsumori:s08-poker": "gamen",
  "mitsumori:s09-kingaku": "bou",
  "mitsumori:s10-koeta": "an",
  "mitsumori:s10b-henji": "an",
  "mitsumori:s11-modoru": "an",
  "mitsumori:s12-okuru": "an",
};
/** この 場面で 出す 物（無ければ null＝いつもの 板）。 */
export function useMarineBoard(): BoardKind | null {
  return usePlay((s) => BOARD_OF[`${s.stageId}:${s.sectionId}`] ?? null);
}

type Ctx = CanvasRenderingContext2D;

const card = (ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, line: string) => {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, Math.min(16, h * 0.2));
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = line;
  ctx.stroke();
};

function head(ctx: Ctx, text: string, w: number, h: number) {
  pill(ctx, text, w * 0.018, h * 0.025, h * 0.1, "#1d3a5f");
}

/** 列に 分けた カード（流れの 図・4つに 分ける）。まだ 置いて いない カードは 出さない。 */
function drawSort(
  ctx: Ctx,
  w: number,
  h: number,
  title: string,
  step: { columns: SortStep["columns"]; cards: { id: string; icon: string; text: string }[] },
  placed: Placed,
  numbered = false,
) {
  head(ctx, title, w, h);
  const n = step.columns.length;
  const pad = w * 0.015;
  const cw = (w - pad * (n + 1)) / n;
  const top = h * 0.16;
  step.columns.forEach((col, i) => {
    const x = pad + i * (cw + pad);
    card(ctx, x, top, cw, h - top - pad, "#f7fafd", "#d9dde3");
    const hh = h * 0.12;
    ctx.fillStyle = col.color;
    roundRect(ctx, x + 6, top + 6, cw - 12, hh, 14);
    ctx.fill();
    drawBlock(ctx, col.label, x + cw / 2, top + 4, cw - 24, hh, h * 0.055, "#ffffff");
    const cards = step.cards.map((c, k) => ({ c, k })).filter(({ c }) => placed[c.id] === col.id);
    const ch = Math.min(h * 0.19, (h - top - hh - pad * 3) / Math.max(1, cards.length));
    cards.forEach(({ c, k }, j) => {
      const y = top + hh + 16 + j * ch;
      card(ctx, x + 8, y, cw - 16, ch - 8, "#fffdf6", "#e2cfae");
      emoji(ctx, c.icon, x + 8 + ch * 0.32, y + ch * 0.46, ch * 0.36);
      drawBlock(
        ctx,
        numbered ? `${k + 1}. ${c.text}` : c.text,
        x + ch * 0.68,
        y - 2,
        cw - ch * 0.72 - 16,
        ch - 8,
        h * 0.05,
        "#33271f",
        "left",
      );
    });
  });
}

function drawYoken(ctx: Ctx, w: number, h: number, save: MarineSave) {
  const y = MARINE.yoken;
  const d = yokenDoc(save);
  head(ctx, y.title, w, h);
  const pad = w * 0.015;
  const cw = (w - pad * 3) / 2;
  const top = h * 0.16;
  const ch = (h - top - pad * 2) / 2;
  const cells: [string, string, string[]][] = [
    [y.mokutekiLabel, "#b5403a", [d.mokuteki]],
    [y.suruLabel, "#2f7a52", [`⭕ ${d.suru[0] ?? ""}`, `❌ ${d.shinai[0] ?? ""}`]],
    [
      y.kinouLabel,
      "#3a64a0",
      (d.kinou[0]?.items ?? []).slice(0, 4).map((x) => t("marine.dot") + x),
    ],
    [
      y.kimariLabel,
      "#7a4a9c",
      [...d.kimari, ...d.mamoru].slice(0, 4).map((x) => t("marine.dot") + x),
    ],
  ];
  cells.forEach(([label, color, lines], i) => {
    const x = pad + (i % 2) * (cw + pad);
    const yy = top + Math.floor(i / 2) * (ch + pad);
    card(ctx, x, yy, cw, ch, "#ffffff", "#c9d6e3");
    pill(ctx, label, x + 8, yy + 8, h * 0.085, color);
    const lh = (ch - h * 0.11) / Math.max(1, lines.length);
    lines.forEach((l, k) =>
      drawBlock(ctx, l, x + 16, yy + h * 0.1 + k * lh, cw - 32, lh, h * 0.05, "#33271f", "left"),
    );
  });
  if (d.agreed) {
    ctx.save();
    ctx.translate(w * 0.86, h * 0.1);
    ctx.rotate(-0.08);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#c0392b";
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, -w * 0.11, -h * 0.075, w * 0.22, h * 0.14, 16);
    ctx.fill();
    ctx.stroke();
    drawRuby(ctx, t("marine.stamp"), 0, h * 0.04, {
      size: h * 0.075,
      color: "#c0392b",
      align: "center",
    });
    ctx.restore();
  }
}

function drawGamen(ctx: Ctx, w: number, h: number, save: MarineSave) {
  const list = gamenList(save);
  head(ctx, t("marine.gamen", { n: list.length }), w, h);
  const pad = w * 0.015;
  const cols = 3;
  const rows = Math.ceil(list.length / cols);
  const top = h * 0.16;
  const cw = (w - pad * (cols + 1)) / cols;
  const ch = (h - top - pad * rows) / rows;
  list.forEach((g, i) => {
    const x = pad + (i % cols) * (cw + pad);
    const y = top + Math.floor(i / cols) * (ch + pad);
    card(ctx, x, y, cw, ch, g.from ? "#fff3dc" : "#ffffff", g.from ? "#e08a1e" : "#2f5f9e");
    emoji(ctx, g.icon, x + ch * 0.36, y + ch * 0.5, ch * 0.4);
    drawBlock(
      ctx,
      `${i + 1}. ${g.label}`,
      x + ch * 0.68,
      y + ch * 0.14,
      cw - ch * 0.75,
      ch * 0.72,
      h * 0.06,
      "#1d3a5f",
      "left",
    );
  });
}

function drawTsunagari(ctx: Ctx, w: number, h: number, placed: readonly string[], hani: boolean) {
  head(ctx, t("marine.tsunagari"), w, h);
  const ids = new Set(gamenList({ got: hani ? ["hani"] : [] }).map((g) => g.id));
  const slots = MARINE.tsunagari.slots.filter((s) => ids.has(s.id));
  const top = h * 0.14;
  const at = (id: string) => {
    const s = slots.find((x) => x.id === id);
    return s ? { x: (s.x / 100) * w, y: top + (s.y / 100) * (h - top) } : null;
  };
  const cw = w * 0.19;
  const ch = (h - top) * 0.18;
  for (const [a, b] of MARINE.tsunagari.lines) {
    const p = at(a);
    const q = at(b);
    if (!p || !q) continue;
    const on = placed.includes(a) && placed.includes(b);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const k = Math.min(
      cw / 2 / Math.max(0.01, Math.abs(dx)),
      ch / 2 / Math.max(0.01, Math.abs(dy)),
    );
    const [ex, ey] = [q.x - dx * k, q.y - dy * k];
    ctx.strokeStyle = on ? "#e08a1e" : "#c3cdd8";
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = on ? 9 : 5;
    ctx.beginPath();
    ctx.moveTo(p.x + dx * k, p.y + dy * k);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    const r = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.cos(r - 0.5) * 26, ey - Math.sin(r - 0.5) * 26);
    ctx.lineTo(ex - Math.cos(r + 0.5) * 26, ey - Math.sin(r + 0.5) * 26);
    ctx.fill();
  }
  for (const s of slots) {
    const p = at(s.id)!;
    const g = MARINE.gamen.find((x) => x.id === s.id)!;
    const on = placed.includes(s.id);
    card(
      ctx,
      p.x - cw / 2,
      p.y - ch / 2,
      cw,
      ch,
      on ? "#ffffff" : "#eef3f8",
      on ? "#2f5f9e" : "#a9b8c8",
    );
    drawBlock(
      ctx,
      on ? g.label : "？",
      p.x,
      p.y - ch * 0.42,
      cw - 12,
      ch * 0.84,
      h * 0.052,
      "#1d3a5f",
    );
  }
}

/** 日数の 棒（計算が できた 分だけ のびる）と 予算の 線。 */
function drawBou(ctx: Ctx, w: number, h: number, bars: readonly string[]) {
  head(ctx, t("marine.bou"), w, h);
  const m = planOf("a");
  const { perDay, yosan, rates } = MARINE.money;
  const parts = [
    { id: "make", days: m.make, label: t("marine.make") },
    ...m.others.map((o) => ({ ...o, label: rates.find((r) => r.id === o.id)!.label })),
  ].filter((p) => bars.includes(p.id));
  const total = parts.reduce((n, p) => n + p.days, 0);
  const line = yosan / perDay;
  const over = total > line;
  const bottom = h * 0.95;
  const unit = (h * 0.76) / 100;
  let y = bottom;
  for (const p of parts) {
    const ph = p.days * unit;
    y -= ph;
    ctx.fillStyle = barColor(p.id, over);
    ctx.fillRect(w * 0.1, y, w * 0.2, ph - 4);
    drawRuby(
      ctx,
      `${p.label} ${t("marine.days", { n: p.days })}`,
      w * 0.36,
      y + ph * 0.5 + h * 0.03,
      {
        size: h * 0.055,
        color: "#33271f",
      },
    );
  }
  ctx.strokeStyle = "#c0392b";
  ctx.lineWidth = 9;
  ctx.setLineDash([26, 16]);
  ctx.beginPath();
  ctx.moveTo(w * 0.05, bottom - line * unit);
  ctx.lineTo(w * 0.95, bottom - line * unit);
  ctx.stroke();
  ctx.setLineDash([]);
  drawRuby(
    ctx,
    t("marine.yosanLine", { n: commas(yosan), d: line }),
    w * 0.95,
    bottom - line * unit - h * 0.03,
    { size: h * 0.055, color: "#a3352c", align: "right" },
  );
}

/** 3つの 案と 予算。 */
function drawAn(ctx: Ctx, w: number, h: number, known: readonly string[]) {
  head(ctx, t("marine.an"), w, h);
  drawRuby(ctx, t("marine.yosanIs", { n: commas(MARINE.money.yosan) }), w * 0.97, h * 0.1, {
    size: h * 0.055,
    color: "#a3352c",
    align: "right",
  });
  const pad = w * 0.015;
  const top = h * 0.17;
  const rh = (h - top - pad) / 3;
  MARINE.money.plans.forEach((p, i) => {
    const m = planOf(p.id);
    const y = top + i * rh;
    const show = known.includes(p.id);
    const ok = show && m.over === 0;
    card(ctx, pad, y, w - pad * 2, rh - 10, ok ? "#eaf7ef" : "#ffffff", ok ? "#1f7a55" : "#c9d6e3");
    drawBlock(ctx, p.label, w * 0.09, y + rh * 0.18, w * 0.13, rh * 0.6, h * 0.075, "#1d3a5f");
    drawBlock(
      ctx,
      p.text,
      w * 0.18,
      y + rh * 0.1,
      w * 0.42,
      rh * 0.76,
      h * 0.055,
      "#33271f",
      "left",
    );
    drawBlock(
      ctx,
      show ? `${t("marine.days", { n: m.all })} ${commas(m.yen)}${t("marine.en")}` : "？",
      w * 0.79,
      y + rh * 0.14,
      w * 0.34,
      rh * 0.7,
      h * 0.07,
      show && m.over > 0 ? "#a3352c" : "#1f7a55",
    );
  });
}

/** 板の 中身（会議室と オフィスで 同じ）。 */
function MarineCanvas({
  kind,
  width,
  height,
  ppm,
  z,
  emissive,
}: {
  kind: BoardKind;
  width: number;
  height: number;
  ppm: number;
  z?: [number, number, number];
  emissive?: boolean;
}) {
  const save = useMarine();
  const live = useMarineLive();
  const fontText = useMemo(
    () =>
      [
        JSON.stringify(MARINE.works.flatMap((w) => w.steps.filter((s) => s.kind === "sort"))),
        JSON.stringify([MARINE.yoken, MARINE.gamen, MARINE.money, MARINE.youkyu]),
        t("marine.nagare"),
        t("marine.wakeru"),
        t("marine.gamen", { n: 7 }),
        t("marine.tsunagari"),
        t("marine.bou"),
        t("marine.make"),
        t("marine.yosanLine", { n: 0, d: 0 }),
        t("marine.yosanIs", { n: 0 }),
        t("marine.an"),
        t("marine.stamp"),
        t("marine.days", { n: 0 }),
        t("marine.en"),
        save.texts["goui:mokuteki"] ?? "",
        "0123456789,.",
      ].join(""),
    [save.texts],
  );
  const sortKey = "youken:wakeru";
  const placed: Placed =
    live.sort?.key === sortKey ? live.sort.placed : (save.sorts[sortKey] ?? {});
  const deps = [
    kind,
    JSON.stringify(placed),
    JSON.stringify(save.sorts["youken:wakeru"] ?? {}),
    save.texts["goui:mokuteki"] ?? "",
    save.got.join(","),
    live.placed.join(","),
    live.bars.join(","),
  ];
  return (
    <CanvasPanel
      width={width}
      height={height}
      ppm={ppm}
      position={z}
      emissive={emissive}
      fontText={fontText}
      deps={deps}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fdfdfb";
        ctx.fillRect(0, 0, w, h);
        if (kind === "nagare")
          drawSort(ctx, w, h, t("marine.nagare"), MARINE.nagare, NAGARE_PLACED, true);
        else if (kind === "wakeru")
          drawSort(ctx, w, h, t("marine.wakeru"), sortStep("youken", "wakeru")!, placed);
        else if (kind === "yoken") drawYoken(ctx, w, h, save);
        else if (kind === "gamen") drawGamen(ctx, w, h, save);
        else if (kind === "tsunagari")
          drawTsunagari(
            ctx,
            w,
            h,
            save.got.includes("tsunagari") ? MARINE.tsunagari.slots.map((s) => s.id) : live.placed,
            save.got.includes("hani"),
          );
        else if (kind === "bou") drawBou(ctx, w, h, barsOf(save.got, live.bars));
        else drawAn(ctx, w, h, knownPlans(save.got));
      }}
    />
  );
}

/** 流れの 図は、はじめから できて いる。 */
const NAGARE_PLACED: Placed = Object.fromEntries(MARINE.nagare.cards.map((c) => [c.id, c.col]));
const BOARD_POS: [number, number, number] = [-0.8, 1.6, -3.47];

/** 会議室の ホワイトボード。 */
export function MarineWhiteboard({ kind }: { kind: BoardKind }) {
  return (
    <>
      <group position={BOARD_POS}>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[BOARD_W + 0.12, BOARD_H + 0.12, 0.04]} />
          <meshStandardMaterial color="#c9ced6" metalness={0.3} roughness={0.5} />
        </mesh>
        <mesh position={[0, -BOARD_H / 2 - 0.06, 0.05]}>
          <boxGeometry args={[BOARD_W * 0.9, 0.04, 0.1]} />
          <meshStandardMaterial color="#b8bec7" />
        </mesh>
        <MarineCanvas kind={kind} width={BOARD_W} height={BOARD_H} ppm={400} />
      </group>
      <BoardTarget />
    </>
  );
}

/** 「ホワイトボードを 見よう」の 間だけ、板の 前に 押せる 箱を 置く。 */
export function BoardTarget() {
  const waiting = usePlay((s) => s.waitingFor === "click:board");
  if (!waiting) return null;
  return (
    <Interactable
      id="board"
      approach={[BOARD_POS[0], -2.4]}
      marker={[BOARD_POS[0], BOARD_POS[1] + BOARD_H / 2 + 0.2, BOARD_POS[2] + 0.1]}
    >
      <mesh position={[BOARD_POS[0], BOARD_POS[1], BOARD_POS[2] + 0.1]}>
        <boxGeometry args={[BOARD_W, BOARD_H, 0.1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </Interactable>
  );
}

/** テーブルの カードの 場所（奥田さん・ヘンディさん・自分の 席の 前）と 向き。 */
const CARD_AT = [
  { who: "okuda", pos: [-0.24, 0.745, -1.45], yaw: Math.PI / 2 },
  { who: "hendy", pos: [0.12, 0.745, -1.5], yaw: -Math.PI / 2 },
  { who: "me", pos: [0.24, 0.745, 0.3], yaw: -Math.PI / 2 },
] as const;

/**
 * 会議の テーブルの 日数の カード（docs/design/19_案件の構成.md §20-3）。画面の カードと 同じ 時に ふせて 出て、
 * 「せーの」で 立って 数字が 見える（見本の 回は 自分の カードを 出さない）。
 */
export function MarineCards() {
  const poker = useMarineLive((s) => s.poker);
  const scene = usePlay((s) => s.sectionId);
  if (!poker || (scene !== "s07-kijun" && scene !== "s08-poker")) return null;
  const round = MARINE.poker.rounds.find((r) => r.id === poker.round);
  if (!round) return null;
  return (
    <>
      {CARD_AT.map(({ who, pos, yaw }) => {
        const days =
          who === "me" ? poker.mine : (round.seniors.find((s) => s.who === who)?.days ?? null);
        if (days === null) return null;
        return (
          <group key={who} position={[pos[0], pos[1], pos[2]]} rotation={[0, yaw, 0]}>
            {/* ふせて いる 間は 机の 上に ねて いる。開くと 立つ */}
            <group
              rotation={[poker.open ? -0.25 : -Math.PI / 2, 0, 0]}
              position={[0, poker.open ? 0.15 : 0.006, 0]}
            >
              <CanvasPanel
                width={0.2}
                height={0.29}
                ppm={700}
                doubleSide
                fontText="0123456789"
                deps={[days, poker.open]}
                draw={(ctx, w, h) => {
                  ctx.fillStyle = poker.open ? "#ffffff" : "#2f5f9e";
                  ctx.fillRect(0, 0, w, h);
                  ctx.lineWidth = w * 0.06;
                  ctx.strokeStyle = poker.open ? "#1d3a5f" : "#ffffff";
                  ctx.strokeRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12);
                  if (!poker.open) return;
                  drawRuby(ctx, String(days), w / 2, h * 0.65, {
                    size: h * 0.42,
                    color: "#1d3a5f",
                    align: "center",
                  });
                }}
              />
            </group>
          </group>
        );
      })}
    </>
  );
}

const OKUDA = {
  ...DEFAULT_AVATAR,
  ...(characters.characters as { id: string; look?: Partial<AvatarConfig> }[]).find(
    (c) => c.id === "okuda",
  )!.look,
} as AvatarConfig;

/** 試作を 見せて くれる 奥田さん（オフィスの かべの 画面の 横。s04 だけ）。 */
function OkudaBySideOfScreen() {
  const talking = usePlay((s) => s.line?.who === "okuda");
  return (
    <group position={[CAL_SCREEN[0] + 1.15, 0, CAL_SCREEN[2] + 0.75]} rotation={[0, -0.35, 0]}>
      <Suspense fallback={null}>
        <Chibi config={OKUDA} motion={talking ? "talking" : "idle"} />
      </Suspense>
    </group>
  );
}

/** オフィスの おくの かべの 画面（日程の メール・整理と 見積もりと 同じ 所。focus は「page-screen」）。 */
export function MarineScreen({ kind }: { kind: BoardKind }) {
  const waiting = usePlay((s) => s.waitingFor === "click:page-screen");
  const okuda = usePlay((s) => s.stageId === "mitsumori" && s.sectionId === "s04-mihon");
  return (
    <>
      {okuda && <OkudaBySideOfScreen />}
      <group position={CAL_SCREEN}>
        <Prop url="office/wall-display" position={[0, 0, 0]} />
        <MarineCanvas
          kind={kind}
          width={CAL_W}
          height={CAL_H}
          ppm={640}
          z={[0, CAL_Y, 0.075]}
          emissive
        />
      </group>
      {waiting && (
        <Interactable
          id="page-screen"
          approach={[CAL_SCREEN[0], -3.4]}
          marker={[CAL_SCREEN[0], CAL_Y + CAL_H / 2 + 0.25, CAL_SCREEN[2] + 0.1]}
        >
          <mesh position={[CAL_SCREEN[0], CAL_Y, CAL_SCREEN[2] + 0.12]}>
            <boxGeometry args={[CAL_W, CAL_H, 0.1]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
    </>
  );
}

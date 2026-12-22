import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import stage2Json from "@content/stages/stage2.json";
import stage3Json from "@content/stages/stage3.json";
import shogaiJson from "@content/stages/shogai.json";
import nippoJson from "@content/stages/nippo.json";
import reviewJson from "@content/stages/review.json";
import denwaJson from "@content/stages/denwa.json";
import mailJson from "@content/stages/mail.json";
import securityJson from "@content/stages/security.json";
import security2Json from "@content/stages/security2.json";
import shitsumonJson from "@content/stages/shitsumon.json";
import yukyuStageJson from "@content/stages/yukyu.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { drawRuby, FONT_FAMILY, measureRuby, roundRect } from "@/factory/text-canvas";
import { gameDate } from "@/lib/season";
import { dayKey, nthWeekday, octToday, useYukyuScene } from "@/lib/yukyu";
import { useGame } from "@/lib/store";
import { usePlay } from "@/stages/play-store";
import { COLUMNS, useKanban, type KanbanCard, type KanbanView } from "@/stages/stage2/kanban";

/**
 * オフィスの おくの かべ（docs/design/00_全体設計.md「オフィスの インテリア」）。
 * カンバン（ホワイトボードに 付せん）・CI の 大きい 画面・カレンダー。
 * 英語の 見出し（To Do・build passed など）は 本物の 開発の 道具の 言い方。チケットの 題は tickets.json の 日本語（ふりがなつき）。
 */

type V3 = [number, number, number];

// ── カンバン ─────────────────────────────

/** ホワイトボード（office/whiteboard。1.6 × 1.2m、下に ペンの 台）の 板の 上に はる 大きさ。 */
const KB_W = 1.48;
const KB_H = 1.08;
const CARD_W = 0.4;
const CARD_H = 0.2;
const COL_W = KB_W / 3;
const colX = (c: number) => -KB_W / 2 + COL_W * (c + 0.5);
/** 付せんを はる 段（上から）。0 段目は 学生の 付せん。 */
const slotY = (i: number) => KB_H / 2 - 0.26 - i * 0.235;

const LABEL_COLOR: Record<string, string> = {
  bug: "#ffc9d2",
  design: "#cde7ff",
  task: "#d6f2c6",
};
const FILLER_COLORS = ["#fff1a8", "#ffd9b0", "#e5d7ff", "#c9f0e6", "#ffd1e3"];
const INK = "#33302b";
const RUBY_ON_LIGHT = "#0a6bd6";

/** 日本語の 題を 2行に 分ける（分かち書きの 空白の うち、まん中に 近い 所で）。 */
function splitTitle(title: string): [string, string] {
  const spaces = [...title.matchAll(/ /g)].map((m) => m.index ?? 0);
  if (spaces.length === 0) return [title, ""];
  const mid = title.length / 2;
  const at = spaces.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));
  return [title.slice(0, at), title.slice(at + 1)];
}

/** 付せん 1まい。x, y は 左上（px）。 */
function drawCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  card: KanbanCard,
  mine: string | null,
) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.18)";
  ctx.shadowBlur = h * 0.06;
  ctx.shadowOffsetY = h * 0.03;
  ctx.fillStyle = mine !== null ? "#ffe27a" : (LABEL_COLOR[card.label] ?? "#fff1a8");
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  // 上の のりの 所（少し こい）
  ctx.fillStyle = "rgba(0,0,0,0.05)";
  ctx.fillRect(x, y, w, h * 0.12);
  ctx.fillStyle = INK;
  ctx.font = `800 ${h * 0.17}px ${FONT_FAMILY}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`${mine !== null ? "★ " : ""}#${card.no}`, x + w * 0.05, y + h * 0.27);
  ctx.textAlign = "right";
  ctx.font = `700 ${h * 0.13}px ${FONT_FAMILY}`;
  ctx.fillStyle = "#6b6258";
  ctx.fillText(mine ? `@${mine}` : card.label, x + w * 0.95, y + h * 0.26);
  ctx.textAlign = "left";
  const lines = splitTitle(card.title);
  lines.forEach((line, i) => {
    if (!line) return;
    let size = h * 0.165;
    const max = w * 0.9;
    const mw = measureRuby(ctx, line, { size, color: INK });
    if (mw > max) size *= max / mw;
    drawRuby(ctx, line, x + w * 0.05, y + h * (0.6 + i * 0.3), {
      size,
      color: INK,
      rubyColor: RUBY_ON_LIGHT,
    });
  });
}

/** 名前の 無い 人の 付せん（字の 代わりに ペンの 線）。 */
function drawFiller(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  i: number,
) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(((i % 3) - 1) * 0.03);
  ctx.shadowColor = "rgba(0,0,0,0.15)";
  ctx.shadowBlur = h * 0.05;
  ctx.shadowOffsetY = h * 0.03;
  ctx.fillStyle = FILLER_COLORS[i % FILLER_COLORS.length]!;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(60,55,50,0.55)";
  ctx.lineWidth = Math.max(1.5, h * 0.035);
  ctx.lineCap = "round";
  for (let k = 0; k < 3; k += 1) {
    const ly = -h * 0.22 + k * h * 0.22;
    const len = w * (0.75 - ((i + k) % 3) * 0.15);
    ctx.beginPath();
    ctx.moveTo(-w * 0.4, ly);
    for (let s = 0; s <= 6; s += 1)
      ctx.lineTo(-w * 0.4 + (len * s) / 6, ly + ((s + k) % 2 ? 1.5 : -1.5));
    ctx.stroke();
  }
  ctx.restore();
}

/** 列ごとの 名前の 無い 付せんの 数（To Do・Doing・Done）。 */
const FILLERS = [2, 1, 2];

function drawBoard(ctx: CanvasRenderingContext2D, w: number, h: number, view: KanbanView) {
  const k = w / KB_W;
  ctx.fillStyle = "#fbfbf8";
  ctx.fillRect(0, 0, w, h);
  // 列の 見出し（ペンで 書いた 字と 線）
  const heads = ["#e25868", "#e3a21a", "#1f9b6c"];
  COLUMNS.forEach((name, c) => {
    const cx = (colX(c) + KB_W / 2) * k;
    const count =
      FILLERS[c]! +
      view.others.filter((o) => o.col === c).length +
      (view.more ?? []).filter((o) => o.col === c).length +
      (view.mine?.col === c ? 1 : 0);
    ctx.fillStyle = heads[c]!;
    ctx.font = `800 ${h * 0.065}px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillText(`${name}  ${count}`, cx, h * 0.1);
    ctx.fillRect(cx - COL_W * k * 0.4, h * 0.125, COL_W * k * 0.8, h * 0.008);
    if (c > 0) {
      ctx.fillStyle = "rgba(80,80,90,0.35)";
      ctx.fillRect(c * COL_W * k - 1, h * 0.04, 2, h * 0.93);
    }
  });
  ctx.textAlign = "left";
  // 付せん（学生の 付せんは 0 段目に 別の 板で 動く ので、ここでは 1 段目から）
  const slots = [1, 1, 1];
  const put = (c: number, f: (x: number, y: number) => void) => {
    const s = slots[c]!;
    slots[c] = s + 1;
    const x = (colX(c) - CARD_W / 2 + KB_W / 2) * k;
    const y = (KB_H / 2 - slotY(s) - CARD_H / 2) * k;
    f(x, y);
  };
  // 学生の ほかの 付せん（★。動かない）を、学生の 付せんの すぐ 下に
  for (const o of view.more ?? [])
    put(o.col, (x, y) => drawCard(ctx, x, y, CARD_W * k, CARD_H * k, o, ""));
  for (const o of view.others)
    put(o.col, (x, y) => drawCard(ctx, x, y, CARD_W * k, CARD_H * k, o, null));
  let n = 0;
  FILLERS.forEach((cnt, c) => {
    for (let i = 0; i < cnt; i += 1) {
      const id = n;
      n += 1;
      put(c, (x, y) => drawFiller(ctx, x, y, CARD_W * k * 0.92, CARD_H * k * 0.92, id));
    }
  });
}

/**
 * かべの カンバン。position は ホワイトボード（office/whiteboard）を 置いた 所。
 * 学生の 付せんは 別の 板に して、列が かわると すべって 動く。
 */
export function KanbanBoard({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  const view = useKanban();
  const nickname = useGame((s) => s.profile.nickname || s.profile.name);
  const viewKey = JSON.stringify(view);
  const fontText = view
    ? [...view.others, ...(view.more ?? []), ...(view.mine ? [view.mine] : [])]
        .map((c) => c.title)
        .join("")
    : "";
  if (!view) return null;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Prop url="office/whiteboard" position={[0, 0, 0]} />
      <CanvasPanel
        width={KB_W}
        height={KB_H}
        ppm={520}
        position={[0, 1.5, 0.068]}
        fontText={fontText}
        deps={[viewKey]}
        draw={(ctx, w, h) => drawBoard(ctx, w, h, view)}
      />
      {view.mine && <MineCard card={view.mine} nickname={nickname} />}
    </group>
  );
}

function MineCard({ card, nickname }: { card: KanbanCard; nickname: string }) {
  const ref = useRef<THREE.Group>(null);
  const placed = useRef(false);
  const tx = colX(card.col);
  const ty = 1.5 + slotY(0);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (!placed.current) {
      g.position.set(tx, ty, 0.074);
      placed.current = true;
      return;
    }
    // 列が かわったら、少し 手前に 浮かせて すべらせる
    const dx = tx - g.position.x;
    const moving = Math.abs(dx) > 0.004;
    g.position.x += dx * Math.min(1, dt * 2.4);
    g.position.z += ((moving ? 0.11 : 0.074) - g.position.z) * Math.min(1, dt * 6);
    g.rotation.z = moving ? Math.sign(dx) * -0.06 : g.rotation.z * 0.9;
  });
  const W = CARD_W * 1.05;
  const H = CARD_H * 1.05;
  return (
    <group ref={ref}>
      <CanvasPanel
        width={W}
        height={H}
        ppm={700}
        fontText={card.title}
        deps={[card.no, card.col, nickname]}
        draw={(ctx, w, h) => drawCard(ctx, 0, 0, w, h, card, nickname)}
      />
    </group>
  );
}

// ── CI の 大きい 画面 ─────────────────────────────

type Run = "passed" | "failed" | "running";

function drawStatus(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, st: Run) {
  const color = st === "passed" ? "#2fbf71" : st === "failed" ? "#ef5a5a" : "#f2b632";
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = r * 0.3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (st === "passed") {
    ctx.moveTo(cx - r * 0.45, cy + r * 0.02);
    ctx.lineTo(cx - r * 0.1, cy + r * 0.38);
    ctx.lineTo(cx + r * 0.5, cy - r * 0.35);
  } else if (st === "failed") {
    ctx.moveTo(cx - r * 0.38, cy - r * 0.38);
    ctx.lineTo(cx + r * 0.38, cy + r * 0.38);
    ctx.moveTo(cx + r * 0.38, cy - r * 0.38);
    ctx.lineTo(cx - r * 0.38, cy + r * 0.38);
  } else {
    ctx.arc(cx, cy, r * 0.45, -Math.PI / 2, Math.PI);
  }
  ctx.stroke();
}

/** CI の 行（ブランチ・状態・かかった 時間）。学生の チケットの ブランチは、付せんと 同じ 進み方で 色が かわる。 */
function ciRuns(view: KanbanView): { branch: string; st: Run; time: string; mine?: boolean }[] {
  const mineRun: Run | null = view.mine ? (view.mine.col === 0 ? "running" : "passed") : null;
  const rows: { branch: string; st: Run; time: string; mine?: boolean }[] = [];
  if (view.repo.endsWith("aoba-site")) {
    // 本番で エラー: 直す ブランチは、プルリクエストを 見ると 通る
    if (view.mine)
      rows.push({
        branch: "fix/reserve-button-mobile",
        st: view.mine.col === 0 ? "running" : "passed",
        time: view.mine.col === 0 ? "…" : "1m 38s",
        mine: true,
      });
    rows.push({ branch: "feature/reserve-page", st: "passed", time: "2m 21s" });
    rows.push({ branch: "main", st: "passed", time: "2m 09s" });
  } else if (view.repo.endsWith("test-shop")) {
    if (mineRun && view.mine)
      rows.push({
        branch: `fix/issue-${view.mine.no}`,
        st: mineRun,
        time: mineRun === "running" ? "…" : "1m 52s",
        mine: true,
      });
    rows.push({ branch: "feature/search", st: "failed", time: "2m 03s" });
    rows.push({ branch: "fix/login-button", st: "passed", time: "1m 47s" });
    rows.push({ branch: "main", st: "passed", time: "2m 14s" });
  } else {
    // 下調べは チケットを 受けてから（Doing に なってから）始まる
    if (view.mine && view.mine.col > 0)
      rows.push({
        branch: `research/issue-${view.mine.no}`,
        st: view.mine.col === 2 ? "passed" : "running",
        time: view.mine.col === 2 ? "0m 48s" : "…",
        mine: true,
      });
    rows.push({ branch: "design/top-page", st: "running", time: "…" });
    rows.push({ branch: "setup/project", st: "passed", time: "1m 05s" });
    rows.push({ branch: "main", st: "passed", time: "1m 31s" });
  }
  return rows.slice(0, 4);
}

function drawCi(ctx: CanvasRenderingContext2D, w: number, h: number, view: KanbanView) {
  ctx.fillStyle = "#162033";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1f2c45";
  ctx.fillRect(0, 0, w, h * 0.12);
  ctx.fillStyle = "#9fb3d1";
  ctx.font = `700 ${h * 0.055}px ${FONT_FAMILY}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`CI  ·  ${view.repo}`, w * 0.03, h * 0.08);
  // 左: main の 大きい 状態（本番で エラーが 出て いる ときは 赤い 知らせ）
  ctx.fillStyle = view.alert ? "#5a1f26" : "#1b3b2f";
  roundRect(ctx, w * 0.03, h * 0.17, w * 0.36, h * 0.5, h * 0.03);
  ctx.fill();
  drawStatus(ctx, w * 0.21, h * 0.33, h * 0.09, view.alert ? "failed" : "passed");
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = `800 ${h * 0.075}px ${FONT_FAMILY}`;
  ctx.fillText(view.alert ? "PROD ALERT" : "build passed", w * 0.21, h * 0.53);
  ctx.fillStyle = view.alert ? "#ffb4b4" : "#9fd8b9";
  ctx.font = `700 ${h * 0.045}px ${FONT_FAMILY}`;
  ctx.fillText(view.alert ? "/reserve  ·  1 error" : "main  ·  2m 14s", w * 0.21, h * 0.61);
  // 右: ブランチの 一覧
  ctx.textAlign = "left";
  ciRuns(view).forEach((r, i) => {
    const y = h * (0.17 + i * 0.125);
    ctx.fillStyle = r.mine ? "#2a3c5e" : "#1c283f";
    roundRect(ctx, w * 0.42, y, w * 0.55, h * 0.105, h * 0.02);
    ctx.fill();
    drawStatus(ctx, w * 0.455, y + h * 0.0525, h * 0.03, r.st);
    ctx.fillStyle = "#e8eef8";
    ctx.font = `700 ${h * 0.045}px ${FONT_FAMILY}`;
    ctx.fillText(r.branch, w * 0.49, y + h * 0.068);
    ctx.fillStyle = "#8fa2c0";
    ctx.textAlign = "right";
    ctx.fillText(r.time, w * 0.95, y + h * 0.068);
    ctx.textAlign = "left";
  });
  // 下: これまでの ビルドの 時間（緑の 棒。1本だけ 赤）
  const n = 16;
  const bw = (w * 0.94) / n;
  for (let i = 0; i < n; i += 1) {
    const v = 0.35 + ((Math.sin(i * 2.7) + 1) / 2) * 0.55;
    const fail = i === 11;
    ctx.fillStyle = fail ? "#ef5a5a" : "#2fbf71";
    const bh = h * 0.2 * v;
    ctx.fillRect(w * 0.03 + i * bw + bw * 0.15, h * 0.95 - bh, bw * 0.7, bh);
  }
  ctx.fillStyle = "#5d6f8c";
  ctx.fillRect(w * 0.03, h * 0.952, w * 0.94, h * 0.004);
}

/** かべの 大きい 画面（office/wall-display）に CI の 結果。position は 画面を 置いた 所（床）。 */
export function CiBoard({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  const view = useKanban();
  const key = JSON.stringify(view);
  if (!view) return null;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Prop url="office/wall-display" position={[0, 0, 0]} />
      <CanvasPanel
        width={1.6}
        height={1.05}
        ppm={400}
        position={[0, 1.265, 0.075]}
        emissive
        deps={[key]}
        draw={(ctx, w, h) => drawCi(ctx, w, h, view)}
      />
    </group>
  );
}

// ── カレンダー ─────────────────────────────

const STAGE_DAY: Record<string, string | undefined> = {
  stage2: (stage2Json as { day?: string }).day,
  stage3: (stage3Json as { day?: string }).day,
  shogai: (shogaiJson as { day?: string }).day,
  nippo: (nippoJson as { day?: string }).day,
  review: (reviewJson as { day?: string }).day,
  denwa: (denwaJson as { day?: string }).day,
  mail: (mailJson as { day?: string }).day,
  security: (securityJson as { day?: string }).day,
  security2: (security2Json as { day?: string }).day,
  shitsumon: (shitsumonJson as { day?: string }).day,
};
const MONTHS = [
  "JANUARY",
  "FEBRUARY",
  "MARCH",
  "APRIL",
  "MAY",
  "JUNE",
  "JULY",
  "AUGUST",
  "SEPTEMBER",
  "OCTOBER",
  "NOVEMBER",
  "DECEMBER",
];

/** かべかけの カレンダー（今日＝台本の day に 赤い 丸）。年は ゲームの 中の 年（src/lib/season.ts）。 */
export function WallCalendar({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  const stageId = usePlay((s) => s.stageId);
  const year = useMemo(() => gameDate().getFullYear(), []);
  // 有給休暇は とちゅうで 半年 進む（10月の 相談と 申請の 日）
  const october = useYukyuScene((s) => s.october);
  const day =
    stageId === "yukyu"
      ? october
        ? dayKey(octToday(year))
        : yukyuStageJson.day
      : stageId === "ticket"
        ? // 「月曜日の 朝」に 始まる。どの 年でも 曜日が 合う ように、4月の 第2月曜日に する
          dayKey(nthWeekday(year, 4, 1, 2))
        : (STAGE_DAY[stageId] ?? "04-01");
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.27, -0.004]}>
        <boxGeometry args={[0.04, 0.02, 0.01]} />
        <meshStandardMaterial color="#8a8f98" />
      </mesh>
      <CanvasPanel
        width={0.36}
        height={0.5}
        ppm={700}
        deps={[day, year]}
        draw={(ctx, w, h) => {
          const [m, d] = day.split("-").map(Number) as [number, number];
          ctx.fillStyle = "#fffdf7";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#f08aa0";
          ctx.fillRect(0, 0, w, h * 0.22);
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.font = `900 ${h * 0.14}px ${FONT_FAMILY}`;
          ctx.fillText(String(m), w * 0.5, h * 0.15);
          ctx.font = `800 ${h * 0.04}px ${FONT_FAMILY}`;
          ctx.fillText(MONTHS[m - 1] ?? "", w * 0.5, h * 0.2);
          const first = new Date(year, m - 1, 1).getDay();
          const days = new Date(year, m, 0).getDate();
          const cw = w / 7;
          const ch = (h * 0.72) / 7;
          ctx.font = `800 ${ch * 0.42}px ${FONT_FAMILY}`;
          ["S", "M", "T", "W", "T", "F", "S"].forEach((s, i) => {
            ctx.fillStyle = i === 0 ? "#e25868" : i === 6 ? "#3b7bd6" : "#6b6258";
            ctx.fillText(s, cw * (i + 0.5), h * 0.27 + ch * 0.4);
          });
          for (let n = 1; n <= days; n += 1) {
            const idx = first + n - 1;
            const col = idx % 7;
            const row = Math.floor(idx / 7);
            const x = cw * (col + 0.5);
            const y = h * 0.27 + ch * (row + 1.45);
            if (n === d) {
              ctx.strokeStyle = "#e25868";
              ctx.lineWidth = ch * 0.1;
              ctx.beginPath();
              ctx.arc(x, y - ch * 0.15, ch * 0.42, 0, Math.PI * 2);
              ctx.stroke();
            } else if (n < d) {
              // すぎた 日に 小さい ✓（ペンで 消して ある）
              ctx.strokeStyle = "rgba(120,120,120,0.45)";
              ctx.lineWidth = ch * 0.06;
              ctx.beginPath();
              ctx.moveTo(x - cw * 0.3, y + ch * 0.05);
              ctx.lineTo(x + cw * 0.3, y - ch * 0.4);
              ctx.stroke();
            }
            ctx.fillStyle = col === 0 ? "#e25868" : col === 6 ? "#3b7bd6" : "#3a332c";
            ctx.fillText(String(n), x, y);
          }
          ctx.textAlign = "left";
        }}
      />
    </group>
  );
}

import { useMemo, useState } from "react";
import type { MarineGamen, MarineViewId } from "@/content/schema";
import {
  barsOf,
  commas,
  gamenList,
  barColor,
  knownPlans,
  MARINE,
  planItems,
  planOf,
  sortModel,
  sortStep,
  useMarine,
  useMarineLive,
  yokenDoc,
  type PlanId,
} from "@/lib/marine";
import { t, type UiKey } from "@/lib/t";
import { useYoukenMemo } from "@/lib/youken";
import { GlossText } from "@/ui/GlossText";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/**
 * 受託 %client% の 資料の 絵（画面の 左・メニュー の 両方で 使う。docs/design/19_案件の構成.md §19・§20）。
 * 学生が 書いた 物・分けた 物（src/lib/marine.ts の 保存）から 作る。保存が 無い 時は content/marine.json の 見本。
 */

const Sheet = ({
  icon,
  title,
  children,
  testId,
}: {
  icon: string;
  title: string;
  children: React.ReactNode;
  testId: string;
}) => (
  <div className="print-sheet px-4 pt-4 pb-3" data-testid={testId} data-hint-target="marine-view">
    <p className="mb-1.5 flex items-center gap-2 text-2xl leading-snug font-black text-[#1a6b76]">
      <span aria-hidden className="shrink-0 leading-none">
        <EmojiText text={icon} />
      </span>
      <span className="pt-1.5">
        <RubyText text={title} />
      </span>
    </p>
    {children}
  </div>
);

/** 紙の 中の 1かたまり（線では なく、うすい 地で 分ける）。 */
const BLOCK = "rounded-[1rem] bg-[#f7f1e2] px-3 pt-2 pb-1.5";

/** 教材の 資料（スライド・話の メモ・返事など）。 */
export function MarineDoc({ id }: { id: string }) {
  const doc = MARINE.docs.find((d) => d.id === id);
  if (!doc) return null;
  return (
    <Sheet icon={doc.icon} title={doc.title} testId={`marine-doc-${id}`}>
      <div className="flex flex-col gap-2.5">
        {doc.rows.map((r) => (
          <div key={r.head} className={BLOCK}>
            <p className="tag tag-teal text-base">
              <RubyText text={r.head} />
            </p>
            {r.lines.map((l) => (
              <p key={l} className="px-1 text-lg leading-[2.1] font-bold">
                <GlossText text={l} />
              </p>
            ))}
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/** 要求カード（いつでも 見なおせる）。 */
export function YoukyuCards() {
  return (
    <Sheet icon="🗂️" title={t("marine.youkyu")} testId="marine-youkyu">
      <div className="grid gap-2">
        {MARINE.youkyu.map((y, i) => (
          <div
            key={y.id}
            className="flex items-center gap-3 rounded-[0.4rem_0.4rem_1.2rem_0.4rem] bg-[#fff0a8] px-3 py-1.5 shadow-[var(--lift-s)]"
          >
            <span className="text-3xl" aria-hidden>
              <EmojiText text={y.icon} />
            </span>
            <span className="text-lg leading-[2.1] font-extrabold">
              {i + 1}. <GlossText text={`「${y.text}」`} />
            </span>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/** 流れの 図（だれが 何を するか。横に 3つの 列）。 */
export function NagareZu() {
  const step = sortStep("nagare", "nagare")!;
  const model = sortModel(step);
  return (
    <Sheet icon="🗺️" title={t("marine.nagare")} testId="marine-nagare">
      <div className="grid grid-cols-3 gap-2">
        {step.columns.map((c) => (
          <div
            key={c.id}
            className="flex flex-col gap-1.5 rounded-[1rem] p-1.5"
            style={{ background: `color-mix(in srgb, ${c.color} 13%, #fffaf0)` }}
          >
            <p
              className="rounded-full px-1 pt-2 text-center text-sm leading-[1.8] font-extrabold text-white"
              style={{ background: c.color }}
            >
              <RubyText text={c.label} />
            </p>
            {step.cards
              .map((x, i) => ({ x, i }))
              .filter(({ x }) => model[x.id] === c.id)
              .map(({ x, i }) => (
                <p
                  key={x.id}
                  className="rounded-[0.8rem] bg-[#fffefa] px-2 pt-1 text-base leading-[1.9] font-bold shadow-[0_2px_4px_rgba(84,66,130,0.12)]"
                >
                  {i + 1}. <EmojiText text={x.icon} /> <RubyText text={x.text} />
                </p>
              ))}
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/** ミーティングの 手もとの「聞く こと」（準備で 書いた 質問）。 */
export function KikuKoto() {
  const memo = useYoukenMemo();
  const lines = [...Object.values(memo.shitsumon), memo.keisanAsk].filter((x) => x.trim());
  return (
    <Sheet icon="📝" title={t("marine.kikukoto")} testId="marine-kikukoto">
      {lines.length === 0 ? (
        <p className="text-lg leading-[2] font-bold">
          <RubyText text={t("marine.kikukotoNone")} />
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {lines.map((l, i) => (
            <li key={i} className="text-lg leading-[2.1] font-bold">
              {t("marine.dot")}
              <RubyText text={l} />
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/** 要件定義書（4つの 欄の 1枚）。 */
export function YokenSheet({ agreed = false }: { agreed?: boolean }) {
  const save = useMarine();
  const doc = useMemo(() => yokenDoc(save), [save]);
  const y = MARINE.yoken;
  const head = "tag mb-1 text-base";
  return (
    <Sheet icon="📋" title={y.title} testId="marine-yoken">
      <div className="relative flex flex-col gap-2 text-base leading-[2] font-bold">
        {(doc.agreed || agreed) && (
          <span
            className="absolute -top-12 right-0 rotate-[-6deg] rounded-xl border-4 border-[#d2453a] bg-[#fffefa] px-3 pt-1.5 text-lg font-black text-[#d2453a]"
            data-testid="marine-stamp"
          >
            <RubyText text={t("marine.stamp")} />
          </span>
        )}
        <div className={BLOCK}>
          <p className={`${head} bg-[#b5403a]`}>
            <RubyText text={y.mokutekiLabel} />
          </p>
          <p className="text-lg leading-[2.1] font-extrabold" data-testid="marine-mokuteki">
            <RubyText text={doc.mokuteki} />
          </p>
        </div>
        <div className={BLOCK}>
          <p className={`${head} bg-[#2f7a52]`}>
            <RubyText text={y.suruLabel} />
          </p>
          {doc.suru.map((x) => (
            <p key={x}>
              <EmojiPic ch="⭕" /> <RubyText text={x} />
            </p>
          ))}
          {doc.shinai.map((x) => (
            <p key={x}>
              <EmojiPic ch="❌" /> <RubyText text={x} />
            </p>
          ))}
        </div>
        <div className={BLOCK}>
          <p className={`${head} bg-[#3a64a0]`}>
            <RubyText text={y.kinouLabel} />
          </p>
          {doc.kinou
            .filter((c) => c.items.length > 0)
            .map((c) => (
              <div key={c.col} className="mb-1">
                <span className="tag mt-1 bg-[#4f79b3] text-sm">
                  <RubyText text={c.label} />
                </span>
                {c.items.map((x) => (
                  <p key={x} className="pl-2">
                    {t("marine.dot")}
                    <RubyText text={x} />
                  </p>
                ))}
              </div>
            ))}
        </div>
        <div className={BLOCK}>
          <p className={`${head} bg-[#7a4a9c]`}>
            <RubyText text={y.kimariLabel} />
          </p>
          {doc.kimari.map((x) => (
            <p key={x}>
              {t("marine.dot")}
              <RubyText text={x} />
            </p>
          ))}
          <div data-testid="marine-mamoru">
            <span className="tag mt-1 bg-[#8d61ad] text-sm">
              <EmojiPic ch="🛡️" /> <RubyText text={y.mamoruLabel} />
            </span>
            {doc.mamoru.map((x) => (
              <p key={x} className="pl-2">
                {t("marine.dot")}
                <RubyText text={x} />
              </p>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

/** 画面の 小さい 絵（線と 箱だけ。字は 入れない）。右下の 印で、どの 画面か 分かる。 */
export function GamenThumb({ g, size = 56 }: { g: MarineGamen; size?: number }) {
  const line = "#a9b9bd";
  const c = "#1f8593";
  const w = 64;
  const h = 44;
  return (
    <span className="relative shrink-0" aria-hidden>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        width={size}
        height={(size * h) / w}
        className="rounded-md shadow-[0_2px_5px_rgba(84,66,130,0.16)]"
      >
        {g.shape === "phone" ? (
          <>
            <rect
              x="20"
              y="1"
              width="24"
              height="42"
              rx="4"
              fill="#fff"
              stroke={c}
              strokeWidth="2"
            />
            <rect x="23" y="7" width="18" height="6" rx="1" fill="#cfe9ec" />
            <rect x="23" y="16" width="18" height="6" rx="1" fill="#cfe9ec" />
            <rect x="23" y="28" width="18" height="8" rx="3" fill="#2f7a52" />
          </>
        ) : (
          <>
            <rect
              x="1"
              y="1"
              width={w - 2}
              height={h - 2}
              rx="4"
              fill="#fff"
              stroke={c}
              strokeWidth="2"
            />
            <rect x="1" y="1" width={w - 2} height="8" rx="3" fill={c} />
            {g.shape === "table" &&
              [0, 1, 2].map((r) =>
                [0, 1, 2, 3, 4].map((k) => (
                  <rect
                    key={`${r}-${k}`}
                    x={6 + k * 11}
                    y={13 + r * 9.5}
                    width="9"
                    height="7.5"
                    rx="1"
                    fill={k === 0 ? "#cfe9ec" : (r + k) % 3 === 0 ? "#f3c969" : "#f3ecdc"}
                  />
                )),
              )}
            {g.shape === "list" &&
              [0, 1, 2].map((r) => (
                <g key={r}>
                  <circle cx="10" cy={17 + r * 9} r="3" fill={line} />
                  <rect x="17" y={14 + r * 9} width="38" height="5" rx="1.5" fill="#cfe9ec" />
                </g>
              ))}
            {g.shape === "form" && (
              <>
                <rect x="8" y="14" width="48" height="6" rx="1.5" fill="none" stroke={line} />
                <rect x="8" y="23" width="48" height="6" rx="1.5" fill="none" stroke={line} />
                <rect x="38" y="33" width="18" height="6" rx="2" fill="#2f7a52" />
              </>
            )}
            {g.shape === "sheet" && (
              <>
                {[0, 1, 2].map((r) => (
                  <rect key={r} x="8" y={14 + r * 7} width="30" height="4" rx="1" fill="#cfe9ec" />
                ))}
                <rect x="42" y="14" width="14" height="18" rx="2" fill="#f3c969" />
              </>
            )}
            {g.shape === "login" && (
              <>
                <circle cx="32" cy="18" r="5" fill={line} />
                <rect x="16" y="26" width="32" height="5" rx="1.5" fill="none" stroke={line} />
                <rect x="16" y="34" width="32" height="5" rx="2" fill={c} />
              </>
            )}
          </>
        )}
      </svg>
      <span
        className={`absolute -right-1.5 grid place-items-center rounded-full bg-white leading-none shadow-[0_2px_4px_rgba(84,66,130,0.22)] ${size < 50 ? "top-1/2 -translate-y-1/2" : "-bottom-1.5"}`}
        style={{ width: size * 0.48, height: size * 0.48, fontSize: size * 0.34 }}
      >
        <EmojiText text={g.icon} />
      </span>
    </span>
  );
}

/** 画面の 一覧（7枚 → お客さまの 返事の あと 9枚）。 */
export function GamenIchiran() {
  const got = useMarine((s) => s.got);
  const list = gamenList({ got });
  return (
    <Sheet icon="🖼️" title={t("marine.gamen", { n: list.length })} testId="marine-gamen">
      <div className="grid grid-cols-2 gap-1.5" data-count={list.length}>
        {list.map((g, i) => (
          <div
            key={g.id}
            className={`flex items-center gap-2.5 rounded-[1rem] px-2.5 py-1.5 ${g.from ? "bg-[#ffe9b8]" : "bg-[#f7f1e2]"}`}
          >
            <GamenThumb g={g} size={48} />
            <span className="text-base leading-[2] font-extrabold">
              {i + 1}. <RubyText text={g.label} />
            </span>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/** 画面の つながりの 図。placed に ある 枠だけ カードを 出す（無い 枠は「？」）。 */
export function TsunagariZu({
  placed,
  onSlot,
  marks,
}: {
  /** 枠の id → 置いた 画面の id。 */
  placed: Record<string, string>;
  onSlot?: (slot: string) => void;
  marks?: Record<string, "ok" | "ng">;
}) {
  const got = useMarine((s) => s.got);
  const hani = got.includes("hani") && !onSlot;
  const ids = new Set(gamenList({ got: hani ? ["hani"] : [] }).map((g) => g.id));
  const slots = MARINE.tsunagari.slots.filter((s) => ids.has(s.id));
  const at = (id: string) => slots.find((s) => s.id === id);
  return (
    <div
      className="relative aspect-[16/10] w-full overflow-hidden rounded-[var(--r-box)] bg-[#fffefa] bg-[radial-gradient(#e8dfc8_1.2px,transparent_1.6px)] bg-[length:18px_18px] shadow-[var(--lift-s)]"
      data-testid="marine-tsunagari"
      data-hint-target="marine-view"
    >
      <svg viewBox="0 0 160 100" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          {["on", "off"].map((k) => (
            <marker
              key={k}
              id={`mg-arrow-${k}`}
              viewBox="0 0 6 6"
              refX="5"
              refY="3"
              markerWidth="4"
              markerHeight="4"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 Z" fill={k === "on" ? "#e08a1e" : "#cdbf9f"} />
            </marker>
          ))}
        </defs>
        {MARINE.tsunagari.lines.map(([a, b]) => {
          const p = at(a);
          const q = at(b);
          if (!p || !q) return null;
          const on = Boolean(placed[a]) && Boolean(placed[b]);
          const [x1, y1, x2, y2] = [p.x * 1.6, p.y, q.x * 1.6, q.y];
          // 枠の ふちで 止める（枠は およそ 32 × 19）
          const dx = x2 - x1;
          const dy = y2 - y1;
          const k = Math.min(
            17.5 / Math.max(0.01, Math.abs(dx)),
            11 / Math.max(0.01, Math.abs(dy)),
          );
          return (
            <line
              key={`${a}-${b}`}
              x1={x1 + dx * k}
              y1={y1 + dy * k}
              x2={x2 - dx * k}
              y2={y2 - dy * k}
              stroke={on ? "#e08a1e" : "#cdbf9f"}
              strokeWidth={on ? 1.3 : 0.9}
              strokeLinecap="round"
              markerEnd={`url(#mg-arrow-${on ? "on" : "off"})`}
            />
          );
        })}
      </svg>
      {slots.map((s) => {
        const g = MARINE.gamen.find((x) => x.id === placed[s.id]);
        const mark = marks?.[s.id];
        const Tag = onSlot && !s.fixed ? "button" : "div";
        return (
          <Tag
            key={s.id}
            {...(Tag === "button" ? { type: "button" as const } : {})}
            className={`absolute flex h-[19%] w-[20%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-[1.1rem] border-[3px] px-0.5 text-center ${mark === "ng" ? "border-[#e0705c] bg-[#ffe9e4]" : g ? "border-white bg-[#d6eef0] shadow-[var(--lift-s)]" : "border-dashed border-[#d3bd8c] bg-[#fbf3df]"}`}
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
            onClick={onSlot && !s.fixed ? () => onSlot(s.id) : undefined}
            data-testid={`marine-slot-${s.id}`}
            data-card={g?.id ?? ""}
          >
            {g ? (
              <span className="text-[0.82rem] leading-[1.9] font-extrabold">
                <EmojiText text={g.icon} /> <RubyText text={g.label} />
              </span>
            ) : (
              <span className="text-2xl font-black text-[#8a7462]">？</span>
            )}
            {s.note && !g && (
              <span className="text-[0.78rem] leading-[1.7] font-bold text-[#6b5a4a]">
                <RubyText text={s.note} />
              </span>
            )}
          </Tag>
        );
      })}
    </div>
  );
}

const allPlaced = () => Object.fromEntries(MARINE.tsunagari.slots.map((s) => [s.id, s.id]));

/** 日数の 表（案ごと）。hideTotal は 合計を「？」に（自分で 足す）。all は 作る 以外の 日数も 出す。 */
export function HyoSheet({
  plan = "a",
  hideTotal = false,
  all = false,
}: {
  plan?: PlanId;
  hideTotal?: boolean;
  all?: boolean;
}) {
  const items = planItems(plan);
  const m = planOf(plan);
  const p = MARINE.money.plans.find((x) => x.id === plan)!;
  return (
    <Sheet icon="🧮" title={t("marine.hyo", { plan: p.label })} testId="marine-hyo">
      <table className="w-full text-base leading-[2] font-bold">
        <tbody>
          {items.map((g) => (
            <tr key={g.id} className="odd:bg-[#fbf3e0]">
              <td className="rounded-l-[0.8rem] px-2.5">
                <EmojiText text={g.icon} /> <RubyText text={g.label} />
              </td>
              <td className="rounded-r-[0.8rem] px-2.5 text-right text-lg font-black whitespace-nowrap">
                <RubyText text={t("marine.days", { n: g[plan] })} />
              </td>
            </tr>
          ))}
          <tr className="bg-[#ffe9a8]">
            <td className="rounded-l-[0.8rem] px-2.5 font-extrabold">
              <RubyText text={t("marine.makeTotal")} />
            </td>
            <td
              className="rounded-r-[0.8rem] px-2.5 text-right text-lg font-black"
              data-testid="marine-hyo-total"
            >
              {hideTotal ? "？" : <RubyText text={t("marine.days", { n: m.make })} />}
            </td>
          </tr>
          {all && (
            <>
              <tr>
                <td className="px-2.5">
                  <RubyText text={t("marine.igai")} />
                </td>
                <td className="rounded-r-[0.8rem] px-2.5 text-right text-lg font-black">
                  <RubyText text={t("marine.days", { n: m.all - m.make })} />
                </td>
              </tr>
              <tr className="bg-[#ffe9a8]">
                <td className="rounded-l-[0.8rem] px-2.5 font-extrabold">
                  <RubyText text={t("marine.zenbu")} />
                </td>
                <td className="rounded-r-[0.8rem] px-2.5 text-right text-lg font-black">
                  <RubyText text={t("marine.days", { n: m.all })} />
                </td>
              </tr>
            </>
          )}
        </tbody>
      </table>
    </Sheet>
  );
}

/** 上へ のびる 棒と、予算の 線（bars に ある 分だけ 積む）。 */
export function Bou({ plan = "a", bars }: { plan?: PlanId; bars?: readonly string[] }) {
  const live = useMarineLive((s) => s.bars);
  const got = useMarine((s) => s.got);
  const shown = bars ?? barsOf(got, live);
  const m = planOf(plan);
  const { perDay, yosan, rates } = MARINE.money;
  const yosanDays = yosan / perDay;
  const max = 100;
  const parts = [
    { id: "make", days: m.make, label: t("marine.make") },
    ...m.others.map((o) => ({
      id: o.id,
      days: o.days,
      label: rates.find((r) => r.id === o.id)!.label,
    })),
  ].filter((x) => shown.includes(x.id));
  const total = parts.reduce((n, x) => n + x.days, 0);
  const over = total > yosanDays;
  return (
    <Sheet icon="📈" title={t("marine.bou")} testId="marine-bou">
      <div className="flex gap-4" data-over={String(over)}>
        <div className="relative h-72 w-32 shrink-0 rounded-[1rem] bg-[#f7f1e2]">
          <div className="absolute inset-x-3 bottom-0 flex flex-col-reverse">
            {parts.map((x) => (
              <div
                key={x.id}
                className="grid place-items-center overflow-hidden border-t-2 border-white text-sm font-extrabold text-white transition-all duration-700 first:rounded-b-md last:rounded-t-xl"
                style={{
                  height: `${(x.days / max) * 17.8}rem`,
                  background: barColor(x.id, over),
                }}
              >
                {x.days}
              </div>
            ))}
          </div>
          <div
            className="absolute inset-x-0 border-t-4 border-dashed border-[#e0705c]"
            style={{ bottom: `${(yosanDays / max) * 17.8}rem` }}
          />
        </div>
        <div className="flex flex-col justify-end gap-1 text-base leading-[2] font-bold">
          <p className="font-extrabold text-[#a3352c]">
            - - <RubyText text={t("marine.yosanLine", { n: commas(yosan), d: yosanDays })} />
          </p>
          {[...parts].reverse().map((x) => (
            <p key={x.id} className="flex items-center gap-2">
              <span
                className="inline-block h-4 w-4 rounded-full"
                style={{ background: barColor(x.id, over) }}
              />
              <RubyText text={`${x.label} ${t("marine.days", { n: x.days })}`} />
            </p>
          ))}
        </div>
      </div>
      {rates.map((r) => (
        <p key={r.id} className="mt-1 text-base leading-[2] font-bold">
          <EmojiText text={r.icon} /> <RubyText text={`${r.label}（${r.pct}%）：${r.what}`} />
        </p>
      ))}
    </Sheet>
  );
}

/** 3つの 案の 表。まだ 計算して いない 案は 金額を「？」に する。 */
export function AnSheet() {
  const got = useMarine((s) => s.got);
  const open = knownPlans(got);
  const { plans, yosan } = MARINE.money;
  return (
    <Sheet icon="💡" title={t("marine.an")} testId="marine-an">
      <p className="mb-1 text-base leading-[2] font-extrabold text-[#a3352c]">
        <RubyText text={t("marine.yosanIs", { n: commas(yosan) })} />
      </p>
      <div className="flex flex-col gap-2">
        {plans.map((p) => {
          const m = planOf(p.id);
          const show = open.includes(p.id);
          return (
            <div
              key={p.id}
              className={`rounded-[1rem] px-3 pt-1.5 pb-2 ${show && m.over === 0 ? "bg-[#dcf2e4]" : "bg-[#f7f1e2]"}`}
              data-testid={`marine-an-${p.id}`}
            >
              <p className="flex flex-wrap items-center gap-x-3 text-lg leading-[2] font-black">
                <RubyText text={p.label} />
                <span className="ml-auto text-base">
                  {show ? (
                    <RubyText
                      text={t("marine.anLine", { make: m.make, all: m.all, yen: commas(m.yen) })}
                    />
                  ) : (
                    "？"
                  )}
                </span>
              </p>
              <p className="text-base leading-[2] font-bold">
                <RubyText text={p.text} />
              </p>
              {p.not && (
                <p className="text-sm leading-[2] font-bold text-[#6b5a4a]">
                  <RubyText text={p.not} />
                </p>
              )}
              {show && (
                <p
                  className={`text-base leading-[2] font-extrabold ${m.over > 0 ? "text-[#a3352c]" : "text-[#1f7a55]"}`}
                >
                  <RubyText
                    text={m.over > 0 ? t("marine.over", { n: commas(m.over) }) : t("marine.within")}
                  />
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

export function MarineView({ id }: { id: MarineViewId }) {
  switch (id) {
    case "kikukoto":
      return <KikuKoto />;
    case "nagare":
      return <NagareZu />;
    case "youkyu":
      return <YoukyuCards />;
    case "yoken":
      return <YokenSheet />;
    case "gamen":
      return <GamenIchiran />;
    case "tsunagari":
      return <TsunagariZu placed={allPlaced()} />;
    case "hyo":
      return <HyoSheet hideTotal />;
    case "hyoB":
      return <HyoSheet plan="b" hideTotal />;
    case "hyoC":
      return <HyoSheet plan="c" all />;
    case "bou":
      return <Bou />;
    case "an":
      return <AnSheet />;
  }
}

type MarineMenuItem = { id: string; icon: string; key: UiKey };
/** メニューに 出す 物（できた 順）。 */
function marineMenu(got: readonly string[]): MarineMenuItem[] {
  const all: (MarineMenuItem & { need: string })[] = [
    { id: "youkyu", icon: "🗂️", key: "marine.youkyu", need: "youkyu" },
    { id: "yoken", icon: "📋", key: "marine.yoken", need: "yoken" },
    { id: "gamen", icon: "🖼️", key: "marine.gamenMenu", need: "gamen" },
    { id: "tsunagari", icon: "🔗", key: "marine.tsunagari", need: "tsunagari" },
    { id: "mitsumori", icon: "🧮", key: "marine.mitsumori", need: "mitsumori" },
  ];
  return all.filter((x) => got.includes(x.need));
}

/** メニューの「お客さまの 資料」。作った 物を いつでも 見なおせる。 */
export function MarineShelf() {
  const got = useMarine((s) => s.got);
  const items = marineMenu(got);
  const [id, setId] = useState(items[items.length - 1]?.id ?? "youkyu");
  return (
    <div className="flex flex-col gap-2" data-testid="marine-shelf">
      <div className="flex flex-wrap gap-2">
        {items.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={id === x.id}
            className="pick-card items-center gap-1.5 rounded-full px-4 pt-2.5 pb-1.5 text-base leading-snug"
            onClick={() => setId(x.id)}
            data-testid={`marine-shelf-${x.id}`}
          >
            <EmojiText text={x.icon} /> <RubyText text={t(x.key)} />
          </button>
        ))}
      </div>
      {id === "youkyu" && <YoukyuCards />}
      {id === "yoken" && <YokenSheet />}
      {id === "gamen" && <GamenIchiran />}
      {id === "tsunagari" && <TsunagariZu placed={allPlaced()} />}
      {id === "mitsumori" &&
        (got.includes("an") ? <AnSheet /> : <Bou bars={["make", "kanri", "sekkei", "test"]} />)}
    </div>
  );
}

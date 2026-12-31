import { useEffect, useMemo, useRef, useState } from "react";
import type { HintLadder as Ladder, TicketFieldId, TicketResultId } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t, type UiKey } from "@/lib/t";
import {
  calcExpr,
  judgeTsutaeru,
  judgeWakeru,
  judgeYomu,
  TICKET,
  ticketResult,
  useTicket,
  wrongRowIds,
  yen,
  type FieldMiss,
  type Kind,
} from "@/lib/ticket";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { MateAsk, PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { GhBranches, GhComment, GhDiffRow, GhFilesHead, GhTopBar } from "@/ui/hud/GitHubParts";
import { HintLadder } from "@/ui/hud/HintLadder";
import { Avatar } from "@/ui/hud/chat-parts";
import { LINE_MARK, type DiffLine } from "@/ui/hud/github-style";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

/** 見出しの 帯（こい 青。字は 白）。先輩の 依頼の 画面と 同じ 色。 */
const RED = "#b03a2e";
const GREEN = "#1f7a4d";
const AMBER = "#8a5a00";

/** 欄の 絵（先輩の 依頼の メモと 同じ: 何を📦・どこ📍・いつまで🕐）。 */
const FIELD_ICON: Record<TicketFieldId, string> = { nani: "📦", doko: "📍", itsu: "🕐" };

type Mode = "yomu" | "genin" | "betsu" | "wakeru" | "tsutaeru" | "naosu" | "review" | "kekka";
const MODES: readonly Mode[] = ["yomu", "genin", "betsu", "wakeru", "tsutaeru", "naosu", "review"];
const TITLE: Record<Mode, UiKey> = {
  yomu: "tkt.title.yomu",
  genin: "tkt.title.genin",
  betsu: "tkt.title.betsu",
  wakeru: "tkt.title.wakeru",
  tsutaeru: "tkt.title.tsutaeru",
  naosu: "tkt.title.naosu",
  review: "tkt.title.review",
  kekka: "tkt.title.kekka",
};
const ICON: Record<Mode, string> = {
  yomu: "🎫",
  genin: "🔍",
  betsu: "🐞",
  wakeru: "🗂️",
  tsutaeru: "💬",
  naosu: "🔧",
  review: "👀",
  kekka: "⏩",
};

/**
 * はじめての チケット（台本の panel "ticket"。docs/design/20_はじめてのチケット.md）。データは content/ticket.json。
 * - yomu: チケット #31 を 読んで、何を 直すか・どの 画面か・いつまでか を 自分で 書く（選択式に しない）。
 * - genin: 画面と 正しい 結果を くらべて ちがう 行を 押す → 電卓で 式を 試して 原因を 見つける（コードは 書かない）。
 * - betsu: 同じ 画面の、チケットに ない バグ（ボタンの 字）を さがす。
 * - wakeru: 札を「見た こと」と「考えた こと」に 分ける（読む 確認）。
 * - tsutaeru: 合計の バグを 伝える 文を、見た こと・考えた ことの 2つに 分けて 自分で 書く。
 * - naosu: 同じ 計算の 行を 1つ 消す（テストが 赤から 緑へ）。
 * - review: 自分の プルリクエストに 来た レビューの コメント 2つを 読む。
 * - kekka-*: 選んだ 結果（確かめずに 始めた・自分で 直した・何も しなかった）を 絵で 見せる。
 */
export function TicketPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const kekka = mode.startsWith("kekka-") ? (mode.slice(6) as TicketResultId) : null;
  const m: Mode = kekka ? "kekka" : MODES.includes(mode as Mode) ? (mode as Mode) : "yomu";
  const help =
    m === "yomu"
      ? t("tkt.help.yomu")
      : m === "genin"
        ? null
        : m === "betsu"
          ? TICKET.betsu.ask
          : m === "wakeru"
            ? TICKET.wakeru.ask
            : m === "tsutaeru"
              ? TICKET.tsutaeru.ask
              : m === "naosu"
                ? TICKET.naosu.ask
                : m === "review"
                  ? TICKET.review.ask
                  : t("tkt.help.kekka");
  return (
    <div
      className="pop text-ink laptop flex max-h-[min(96vh,var(--panel-h))] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="tkt"
      data-mode={mode}
    >
      <PanelHead icon={ICON[m]} title={t(TITLE[m])}>
        <span className="ml-auto rounded-full bg-black/20 px-3 py-0.5 text-sm font-bold text-white">
          {TICKET.repo} #{TICKET.issue.no}
        </span>
      </PanelHead>
      {help && (
        <p className="lead-band px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold">
          <RubyText text={help} />
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-5">
        {m === "yomu" && <Yomu onDone={onDone} />}
        {m === "genin" && <Genin onDone={onDone} />}
        {m === "betsu" && <Betsu onDone={onDone} />}
        {m === "wakeru" && <Wakeru onDone={onDone} />}
        {m === "tsutaeru" && <Tsutaeru onDone={onDone} />}
        {m === "naosu" && <Naosu onDone={onDone} />}
        {m === "review" && <Review onDone={onDone} />}
        {kekka && <Kekka id={kekka} onDone={onDone} />}
      </div>
    </div>
  );
}

// ── 共通の 部品 ──

function NextButton({ onDone, label = "tkt.next" }: { onDone: () => void; label?: UiKey }) {
  return (
    <button
      type="button"
      className="btn btn-primary pop min-h-14 self-end px-8 text-xl"
      onClick={onDone}
      data-testid="tkt-next"
    >
      {label === "tkt.send" && <BtnIcon name="send" />}
      <RubyText text={t(label)} />
    </button>
  );
}

function CheckButton({
  onClick,
  disabled,
  label = "tkt.check",
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: UiKey;
}) {
  return (
    <button
      type="button"
      className="btn btn-primary min-h-14 self-end px-8 text-xl"
      disabled={disabled}
      onClick={onClick}
      data-testid="tkt-check"
    >
      {label === "tkt.send" && <BtnIcon name="send" />}
      <RubyText text={t(label)} />
    </button>
  );
}

function Feedback({ ok, text, lines = [] }: { ok: boolean; text: string; lines?: string[] }) {
  return (
    <div
      className={`pop ${ok ? "say-ok" : "say-ng"}`}
      role="status"
      data-testid="tkt-fb"
      data-ok={ok ? "1" : "0"}
    >
      <p className="text-lg leading-relaxed">
        {ok ? "✓ " : "✕ "}
        <RubyText text={text} />
      </p>
      {lines.map((x) => (
        <p key={x} className="text-base leading-relaxed font-bold">
          <RubyText text={x} />
        </p>
      ))}
    </div>
  );
}

/** 小さな ごほうび（紙ふぶき 1秒ちょっと）。 */
function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        cx: `${Math.round(Math.cos(i * 0.9) * (60 + (i % 4) * 22))}px`,
        cy: `${Math.round(-40 - ((i * 37) % 70))}px`,
        rot: `${(i * 67) % 360}deg`,
        color: ["#f5bf3b", "#66c2e0", "#f39ab8", "#8fd18b", "#b69cf0"][i % 5],
      })),
    [],
  );
  return (
    <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2">
      {bits.map((b, i) => (
        <span
          key={i}
          className="cheer-confetti absolute block h-2.5 w-1.5 rounded-[2px]"
          style={
            {
              background: b.color,
              "--cx": b.cx,
              "--cy": b.cy,
              "--rot": b.rot,
              animationDelay: `${(i % 3) * 60}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

function Ladder({ ladder }: { ladder: Ladder }) {
  return <HintLadder ladder={ladder} />;
}

/** チケット #31（GitHub の イシューの 形。字は 本物と 同じ 英語、題と 本文は やさしい 日本語）。言葉を 押すと 意味が 出る。 */
function IssueCard() {
  const nickname = usePlay((s) => s.vars.nickname);
  const i = TICKET.issue;
  return (
    <div className="paper-card overflow-hidden" data-testid="tkt-issue">
      <div className="flex flex-wrap items-center gap-2 bg-[#fdf6e6] px-3 py-1.5">
        <span className="rounded-full bg-[#1f8258] px-2.5 py-0.5 text-sm font-extrabold text-white">
          ⊙ Open
        </span>
        <span className="rounded-full bg-[#b3261e] px-2.5 py-0.5 text-sm font-extrabold text-white">
          {i.label}
        </span>
        <span className="ml-auto text-base font-bold text-[#6b5a4a]">#{i.no}</span>
      </div>
      <p className="px-3 pt-2 text-xl leading-[2.2] font-extrabold">
        <RubyText text={i.title} />
      </p>
      <div className="flex items-start gap-2 px-3 pb-2">
        <Avatar who="hendy" />
        <div
          className="paper-card min-w-0 flex-1 px-3 py-1"
          data-hint-target="ticket-issue-body"
          data-testid="tkt-issue-body"
        >
          {i.body.map((line) => (
            <p key={line} className="text-xl leading-[2.3] font-bold">
              <GlossText text={line} />
            </p>
          ))}
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-2 bg-[#fdf6e6] px-3 py-1 text-sm font-bold text-[#6b5a4a]">
        Assignees
        <span className="rounded-full bg-[#8f6626] px-2.5 py-0.5 font-extrabold text-white">
          <EmojiPic ch="👤" /> {nickname}
        </span>
      </p>
    </div>
  );
}

type SpotId = "title" | "item" | "qty" | "shokei" | "zei" | "gokei" | "back" | "order";

/**
 * 作り物の 店の「注文の 確認」の 画面。
 * onRow = 金額の 行を 押せる（genin）。onSpot = どこでも 押せる（betsu）。marks = 押した 所の ○✕。
 * fixed = 直した あと（合計が 正しい）。orderFixed = ボタンの 字が 正しい。
 */
function ShopScreen({
  onRow,
  onSpot,
  marks = {},
  fixed = false,
  small = false,
}: {
  onRow?: (id: string) => void;
  onSpot?: (id: SpotId) => void;
  marks?: Partial<Record<string, "ok" | "ng">>;
  fixed?: boolean;
  small?: boolean;
}) {
  const s = TICKET.shop;
  const ring = (id: string) =>
    marks[id] === "ok"
      ? "outline outline-4 outline-[#3fb58a]"
      : marks[id] === "ng"
        ? "outline outline-4 outline-[#e0705c]"
        : "";
  const hover = onSpot || onRow ? "cursor-pointer transition hover:bg-[#fff6d8]" : "";
  /** 押せる 所（betsu では 全部、genin では 金額の 行だけ）。 */
  const spot = (id: SpotId, className: string, children: React.ReactNode) => {
    const row = id === "shokei" || id === "zei" || id === "gokei";
    const click = onSpot ? () => onSpot(id) : row && onRow ? () => onRow(id) : undefined;
    const hint = row ? `ticket-row-${id}` : `ticket-spot-${id}`;
    if (!click)
      return (
        <div className={`${className} ${ring(id)}`} data-hint-target={hint}>
          {children}
        </div>
      );
    return (
      <button
        type="button"
        className={`${className} ${ring(id)} ${hover} text-left`}
        onClick={click}
        data-testid={`tkt-spot-${id}`}
        data-hint-target={hint}
      >
        {children}
      </button>
    );
  };
  const text = small ? "text-base" : "text-lg";
  return (
    <div className="paper-card overflow-hidden rounded-xl" data-testid="tkt-shop">
      <div className="flex items-center gap-1.5 bg-[#f0e6d2] px-2 py-1">
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
          <span key={c} className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
        ))}
        <span className="ml-2 rounded bg-white px-2 text-sm font-bold text-[#6b5a4a]">
          mug-shop.local/order
        </span>
      </div>
      <div className="flex items-center gap-2 bg-[#7a4a2e] px-3 py-2 text-white">
        <span aria-hidden className="text-xl">
          <EmojiPic ch="☕" />
        </span>
        <span className="text-base font-extrabold tracking-wider">{s.name}</span>
        <span aria-hidden className="ml-auto text-lg">
          <EmojiPic ch="🛒" />
        </span>
      </div>
      <div className={`flex flex-col gap-1.5 p-3 ${text}`}>
        {spot(
          "title",
          "self-start rounded-xl px-2 pt-3 pb-1.5 text-xl leading-snug font-extrabold",
          <RubyText text={s.page} />,
        )}
        <div className="flex items-center gap-2 rounded-lg bg-[#fdf6e6] px-2 py-1 font-bold">
          <span
            aria-hidden
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#ffe7c4] text-2xl"
          >
            <EmojiPic ch="☕" />
          </span>
          {spot(
            "item",
            "min-w-0 flex-1 rounded-xl px-2 pt-3 pb-1.5 leading-snug",
            <RubyText text={s.item} />,
          )}
          {spot(
            "qty",
            "shrink-0 rounded-xl px-2 pt-3 pb-1.5 text-right leading-snug",
            <>
              <RubyText text={t("tkt.yen", { n: yen(s.price) })} /> ×{" "}
              <RubyText text={t("tkt.qty", { n: s.qty })} />
            </>,
          )}
        </div>
        <div className="flex flex-col border-t-2 border-dotted border-[#e0cfa8] pt-1">
          {s.rows.map((r) => {
            const n = fixed ? r.right : r.shown;
            const total = r.id === "gokei";
            return (
              <span key={r.id} className="contents">
                {spot(
                  r.id,
                  `flex w-full items-center justify-between rounded-xl px-2 pt-2 pb-0.5 leading-snug ${total ? "text-xl font-extrabold" : "font-bold"}`,
                  <>
                    <span>
                      <RubyText text={r.label} />
                    </span>
                    <span
                      className={total && fixed ? "text-[#1f7a4d]" : ""}
                      data-testid={`tkt-shop-${r.id}`}
                    >
                      <RubyText text={t("tkt.yen", { n: yen(n) })} />
                    </span>
                  </>,
                )}
              </span>
            );
          })}
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          {spot(
            "back",
            "rounded-xl bg-[#f5ead2] px-3 pt-2 pb-1 text-base leading-snug font-bold text-[#5c463a]",
            <RubyText text={s.back} />,
          )}
          {spot(
            "order",
            "rounded-xl bg-[#b8571c] px-4 pt-2.5 pb-1 text-base leading-snug font-extrabold text-white",
            <RubyText text={s.order} />,
          )}
        </div>
      </div>
    </div>
  );
}

/** 「正しい 結果」の 表（仕様の メモ。画面と くらべる）。 */
function Expected() {
  return (
    <div className="cream-box rounded-[1.4rem] p-3" data-testid="tkt-expected">
      <p className="mb-1 text-lg font-extrabold text-[#1f7a4d]">
        <EmojiPic ch="✅" /> <RubyText text={t("tkt.expected")} />
      </p>
      {TICKET.shop.rows.map((r) => (
        <p
          key={r.id}
          className={`flex items-center justify-between px-2 text-lg ${r.id === "gokei" ? "font-extrabold" : "font-bold"}`}
        >
          <span>
            <RubyText text={r.label} />
          </span>
          <span>
            <RubyText text={t("tkt.yen", { n: yen(r.right) })} />
          </span>
        </p>
      ))}
    </div>
  );
}

// ── yomu: チケットから 3つを 書く ──

function Yomu({ onDone }: { onDone: () => void }) {
  const [values, setValues] = useState<Partial<Record<TicketFieldId, string>>>({});
  const [fb, setFb] = useState<{ ok: boolean; misses: FieldMiss[] } | null>(null);
  const ok = fb?.ok === true;
  const filled = TICKET.fields.every((f) => (values[f.id] ?? "").trim().length > 0);
  const check = () => {
    const r = judgeYomu(values);
    for (const f of TICKET.fields)
      logAnswer({
        kind: "write",
        itemId: `hajiticket:yomu:${f.id}`,
        label: f.label,
        answer: values[f.id] ?? "",
        result: r.misses.some((x) => x.field === f.id) ? "ng" : "ok",
      });
    setFb(r);
    playSfx(r.ok ? "ok" : "ng");
    if (r.ok) useTicket.setState({ notes: { ...values } });
  };
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-2">
        <IssueCard />
        <p className="text-base font-bold" style={{ color: AMBER }}>
          <EmojiPic ch="📖" /> <RubyText text={t("tkt.glossTip")} />
        </p>
        {!ok && <Ladder ladder={TICKET.yomu.ladder} />}
      </div>
      <div className="relative flex flex-col gap-3">
        <div className="cream-box relative rounded-[1.4rem] p-3" data-testid="tkt-memo">
          <p className="mb-2 flex items-center gap-2 text-lg font-extrabold text-[#7a5418]">
            <EmojiPic ch="📋" /> <RubyText text={t("tkt.memoTitle")} />
            <span className="text-sm font-bold text-[#8c7a5e]">#{TICKET.issue.no}</span>
          </p>
          <ul className="flex flex-col gap-2">
            {TICKET.fields.map((f) => {
              const miss = fb?.misses.find((x) => x.field === f.id);
              const mark = fb ? (miss ? "ng" : "ok") : null;
              return (
                <li
                  key={f.id}
                  className={`paper-card px-3 pt-2 pb-2.5 ${mark === "ok" ? "border-[#3fb58a]!" : mark === "ng" ? "border-[#e0705c]!" : ""}`}
                >
                  <label className="flex flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-base font-extrabold text-[#7a5418]">
                      <span aria-hidden className="text-2xl">
                        <EmojiText text={FIELD_ICON[f.id]} />
                      </span>
                      <RubyText text={f.label} />
                      <span className="text-sm font-bold text-[#8c7a5e]">
                        <RubyText text={f.frame} />
                      </span>
                      {mark && (
                        <span
                          className="ml-auto text-xl font-extrabold"
                          style={{ color: mark === "ok" ? GREEN : RED }}
                          data-testid={`tkt-mark-${f.id}`}
                        >
                          {mark === "ok" ? "✓" : "✕"}
                        </span>
                      )}
                    </span>
                    <input
                      type="text"
                      className="input min-h-11 w-full text-lg disabled:opacity-80"
                      value={values[f.id] ?? ""}
                      disabled={ok}
                      maxLength={40}
                      onChange={(e) => {
                        setFb(null);
                        setValues((v) => ({ ...v, [f.id]: e.target.value }));
                      }}
                      data-testid={`tkt-input-${f.id}`}
                    />
                  </label>
                  {miss && (
                    <p className="text-base leading-[2.1] font-bold" style={{ color: RED }}>
                      <RubyText text={miss.text} />
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {ok && (
            <span
              className="pop absolute top-2 right-3 rotate-[-8deg] rounded-full px-4 pt-3 pb-1.5 text-xl leading-snug font-black text-white shadow-[var(--lift-s)]"
              style={{ background: GREEN }}
              data-testid="tkt-ready"
            >
              <RubyText text={t("tkt.ready")} />
            </span>
          )}
        </div>
        {fb && <Feedback ok={fb.ok} text={fb.ok ? TICKET.yomu.ok : t("tkt.wrongFields")} />}
        {!ok && <CheckButton onClick={check} disabled={!filled} />}
        {ok && (
          <>
            <Confetti />
            <NextButton onDone={onDone} />
          </>
        )}
      </div>
    </div>
  );
}

// ── genin: 画面と 正しい 結果を くらべる → 電卓で 試す ──

function Genin({ onDone }: { onDone: () => void }) {
  const G = TICKET.genin;
  const [step, setStep] = useState<"row" | "calc" | "done">("row");
  const [marks, setMarks] = useState<Partial<Record<string, "ok" | "ng">>>({});
  const [rowMiss, setRowMiss] = useState(false);
  const [tried, setTried] = useState<string | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  const target = TICKET.shop.rows.find((r) => r.shown !== r.right)!;
  const calc = G.calcs.find((c) => c.id === tried) ?? null;

  const pickRow = (id: string) => {
    if (step !== "row") return;
    const hit = wrongRowIds().includes(id);
    logAnswer({
      kind: "choice",
      itemId: "hajiticket:genin:row",
      label: G.rowAsk,
      answer: TICKET.shop.rows.find((r) => r.id === id)?.label ?? id,
      result: hit ? "ok" : "ng",
    });
    playSfx(hit ? "ok" : "ng");
    setMarks((m) => ({ ...m, [id]: hit ? "ok" : "ng" }));
    setRowMiss(!hit);
    if (hit) setStep("calc");
  };
  // 電卓: 式を 押すと 数字が 回ってから 答えが 出る（小さな 動き）
  const spin = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (spin.current !== null) window.clearInterval(spin.current);
    },
    [],
  );
  const tryCalc = (id: string) => {
    if (step !== "calc") return;
    const c = G.calcs.find((x) => x.id === id)!;
    logAnswer({
      kind: "choice",
      itemId: "hajiticket:genin:calc",
      label: G.calcAsk,
      answer: c.expr,
      result: c.correct ? "ok" : "ng",
    });
    playSfx("click");
    setTried(id);
    setShown(null);
    if (spin.current !== null) window.clearInterval(spin.current);
    let n = 0;
    spin.current = window.setInterval(() => {
      n += 1;
      if (n < 5) {
        setShown(1000 + ((n * 373) % 900));
        return;
      }
      if (spin.current !== null) window.clearInterval(spin.current);
      spin.current = null;
      setShown(calcExpr(c.expr));
      playSfx(c.correct ? "ok" : "ng");
      if (c.correct) {
        setStep("done");
        useTicket.setState({ genin: true });
      }
    }, 90);
  };
  const settled = calc !== null && shown === calcExpr(calc.expr);

  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-xl bg-[#e6f5f2] px-3 py-1 text-lg font-extrabold" data-testid="tkt-ask">
        <EmojiPic ch="👉" /> <RubyText text={step === "row" ? G.rowAsk : G.calcAsk} />
      </p>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="relative flex flex-col gap-2">
          <p className="text-base font-extrabold text-[#6b5a4a]">
            <EmojiPic ch="🖥️" /> <RubyText text={t("tkt.screen")} />
          </p>
          <ShopScreen onRow={step === "row" ? pickRow : undefined} marks={marks} />
          {step === "calc" && <Ladder ladder={G.ladder} />}
          {step !== "row" && settled && calc && (
            <Feedback ok={Boolean(calc.correct)} text={calc.correct ? G.ok : calc.note} />
          )}
          {step === "done" && settled && (
            <>
              <Confetti />
              <NextButton onDone={onDone} />
            </>
          )}
        </div>
        <div className="relative flex flex-col gap-3">
          <Expected />
          {step === "row" && rowMiss && <Feedback ok={false} text={G.rowMiss} />}
          {step !== "row" && (
            <>
              {calc === null && <Feedback ok text={G.rowOk} />}
              <div
                className="rounded-[1.6rem] bg-[#4b5560] p-4 shadow-[var(--lift-s)]"
                data-testid="tkt-calc"
                data-hint-target="ticket-calc"
              >
                <p className="mb-1 flex items-center gap-2 text-base font-extrabold text-white">
                  <EmojiPic ch="🧮" /> <RubyText text={t("tkt.calc")} />
                  <span className="ml-auto text-sm font-bold text-white">
                    <RubyText text={t("tkt.calcTry")} />
                  </span>
                </p>
                <div
                  className="mb-2 flex min-h-14 items-center justify-between rounded-lg bg-[#d8e8c8] px-3 font-mono text-2xl font-extrabold text-[#1f2a14]"
                  data-testid="tkt-calc-display"
                  data-value={settled ? String(shown) : ""}
                >
                  <span className="text-lg">{calc ? `${calc.expr} =` : ""}</span>
                  <span>{shown === null ? "0" : yen(shown)}</span>
                </div>
                <div className="grid gap-2">
                  {G.calcs.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`min-h-12 rounded-2xl px-4 text-left font-mono text-xl font-extrabold transition enabled:hover:brightness-110 ${tried === c.id ? "bg-[#f5bf3b] text-[#2a2e35]" : "bg-[#6b7580] text-white shadow-[0_3px_0_#39424b]"}`}
                      disabled={step === "done"}
                      onClick={() => tryCalc(c.id)}
                      data-testid={`tkt-calc-${c.id}`}
                    >
                      {c.expr}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-base font-extrabold text-white">
                  <EmojiPic ch="🖥️" /> <RubyText text={`${t("tkt.screen")}: ${target.label}`} />{" "}
                  <RubyText text={t("tkt.yen", { n: yen(target.shown) })} />
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── betsu: チケットに ない 別の バグ ──

function Betsu({ onDone }: { onDone: () => void }) {
  const B = TICKET.betsu;
  const [marks, setMarks] = useState<Partial<Record<string, "ok" | "ng">>>({});
  const [found, setFound] = useState(false);
  const [miss, setMiss] = useState(false);
  const pick = (id: SpotId) => {
    if (found) return;
    const hit = id === "order";
    logAnswer({
      kind: "choice",
      itemId: "hajiticket:betsu",
      label: B.ask,
      answer: id,
      result: hit ? "ok" : "ng",
    });
    playSfx(hit ? "ok" : "ng");
    setMarks((m) => ({ ...m, [id]: hit ? "ok" : "ng" }));
    setMiss(!hit);
    if (hit) {
      setFound(true);
      useTicket.setState({ betsu: true });
    }
  };
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-2">
        <ShopScreen onSpot={found ? undefined : pick} marks={marks} />
      </div>
      <div className="relative flex flex-col justify-center gap-3">
        {!found && (
          <div className="max-sm:[&_[data-testid=hint-ladder]>div:first-child]:flex-wrap">
            <MateAsk>
              <Ladder ladder={B.ladder} />
            </MateAsk>
          </div>
        )}
        {!found && miss && <Feedback ok={false} text={B.miss} />}
        {found && (
          <>
            <Feedback ok text={B.ok} />
            <div
              className="pop paper-card flex flex-wrap items-center justify-center gap-3 p-3"
              data-testid="tkt-betsu-found"
            >
              <span className="rounded-xl bg-[#b8571c] px-4 pt-3 pb-1.5 text-lg font-extrabold text-white line-through decoration-[#7a1f14] decoration-[3px]">
                <RubyText text={TICKET.shop.order} />
              </span>
              <span aria-hidden className="text-2xl">
                →
              </span>
              <span className="rounded-xl bg-[#1f7a4d] px-4 pt-3 pb-1.5 text-lg font-extrabold text-white">
                <RubyText text={TICKET.shop.orderRight} />
              </span>
            </div>
            <p
              className="cream-box rounded-[1.4rem] px-3 py-1 text-lg leading-[2.1] font-extrabold"
              style={{ color: AMBER }}
              data-testid="tkt-betsu-note"
            >
              <EmojiPic ch="❗" /> <RubyText text={B.note} />
            </p>
            <Confetti />
            <NextButton onDone={onDone} />
          </>
        )}
      </div>
    </div>
  );
}

// ── kekka: 選んだ 結果 ──

function MiniScreen({ title, tag, bad }: { title: string; tag: string; bad: boolean }) {
  return (
    <div className="paper-card flex min-w-0 flex-1 flex-col overflow-hidden">
      <p className="bg-[#7a4a2e] px-3 pt-2.5 pb-1 text-base leading-snug font-extrabold text-white">
        <RubyText text={title} />
      </p>
      <div className="flex flex-col gap-1.5 p-2">
        <span className="h-3 w-4/5 rounded bg-[#f0e6d2]" />
        <span className="h-3 w-3/5 rounded bg-[#f0e6d2]" />
        <span className="h-3 w-2/3 rounded bg-[#f0e6d2]" />
      </div>
      <p
        className="px-3 pt-2.5 pb-1 text-base leading-snug font-extrabold"
        style={{ color: bad ? RED : AMBER, background: bad ? "#fdecea" : "#fff6d8" }}
      >
        <EmojiText text={bad ? "🔧 ✕ " : "🎫 "} />
        <RubyText text={tag} />
      </p>
    </div>
  );
}

function PrRow({ no, name }: { no: number; name: string }) {
  return (
    <div className="paper-card overflow-hidden">
      <p className="flex flex-wrap items-center gap-2 bg-[#fdf6e6] px-3 py-1 text-base font-extrabold">
        <span className="text-[#6b5a4a]">#{no}</span>
        <RubyText text={name} />
        <span className="ml-auto rounded-full bg-[#b3261e] px-2.5 py-0.5 text-sm font-extrabold text-white">
          Conflict
        </span>
      </p>
      <p className="bg-[#ffdcd5] px-3 font-mono text-base leading-[2.1] font-bold">
        − <RubyText text={TICKET.shop.order} />
      </p>
      <p className="bg-[#d3f0df] px-3 font-mono text-base leading-[2.1] font-bold">
        + <RubyText text={TICKET.shop.orderRight} />
      </p>
    </div>
  );
}

function Kekka({ id, onDone }: { id: TicketResultId; onDone: () => void }) {
  const r = ticketResult(id);
  useEffect(() => {
    playSfx("card");
  }, []);
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-3" data-testid={`tkt-kekka-${id}`}>
      <p className="pop self-center rounded-full bg-[#5b4a7a] px-6 pt-3 pb-1.5 text-xl leading-snug font-extrabold text-white">
        <EmojiPic ch="⏩" /> <RubyText text={r.when} />
      </p>
      {id === "machigai" && (
        <div className="flex gap-3">
          <MiniScreen title={t("tkt.wrongScreen")} tag={t("tkt.fixedHere")} bad />
          <MiniScreen title={t("tkt.rightScreen")} tag={t("tkt.ticketHere")} bad={false} />
        </div>
      )}
      {id === "jibun" && (
        <div className="grid gap-2 sm:grid-cols-2">
          <PrRow no={34} name={t("tkt.myPr")} />
          <PrRow no={35} name={t("tkt.yamadaPr")} />
        </div>
      )}
      <div className="flex items-start gap-3">
        {r.who === "hendy" ? (
          <Avatar who="hendy" />
        ) : (
          <span
            aria-hidden
            className="paper-card grid h-11 w-11 shrink-0 place-items-center bg-[#f5ead2] text-2xl"
          >
            <EmojiPic ch="✉️" />
          </span>
        )}
        <div className="paper-card min-w-0 flex-1 rounded-tl-sm p-3">
          <p className="text-sm font-extrabold text-[#17697a]">
            <RubyText text={r.who === "hendy" ? t("speaker.hendy") : t("tkt.mailTitle")} />
          </p>
          {r.said.map((line) => (
            <p key={line} className="text-xl leading-[2.2] font-extrabold">
              <RubyText text={line} />
            </p>
          ))}
        </div>
      </div>
      <div className="flex items-end gap-3 max-sm:flex-col">
        <div
          className="say-ng min-w-0 flex-1 max-sm:w-full"
          role="status"
          data-testid="tkt-kekka-result"
        >
          <p className="text-xl leading-relaxed">
            ✕ <RubyText text={r.result} />
          </p>
          <p className="text-lg leading-[2.1] font-bold">
            <EmojiPic ch="👉" /> <RubyText text={r.next} />
          </p>
        </div>
        <NextButton onDone={onDone} label="tkt.again" />
      </div>
    </div>
  );
}

// ── wakeru: 見た ことと 考えた ことを 分ける ──

const KIND_ICON: Record<Kind, string> = { mita: "👀", kangaeta: "💭" };
const KIND_LABEL: Record<Kind, UiKey> = { mita: "tkt.mita", kangaeta: "tkt.kangaeta" };
const KIND_COLOR: Record<Kind, string> = { mita: "#1f6f9a", kangaeta: "#8a4fa8" };

function Wakeru({ onDone }: { onDone: () => void }) {
  const W = TICKET.wakeru;
  const [placed, setPlaced] = useState<Record<string, Kind>>({});
  const [fb, setFb] = useState<ReturnType<typeof judgeWakeru> | null>(null);
  const ok = fb?.ok === true;
  const left = W.chips.filter((c) => !placed[c.id]);
  /** 次に 置く 札（いちばん 上）。 */
  const current = left[0] ?? null;
  const put = (kind: Kind) => {
    if (!current || ok) return;
    playSfx("click");
    setFb(null);
    setPlaced((p) => ({ ...p, [current.id]: kind }));
  };
  const takeBack = (id: string) => {
    if (ok) return;
    playSfx("click");
    setFb(null);
    setPlaced((p) => {
      const next = { ...p };
      delete next[id];
      return next;
    });
  };
  const check = () => {
    const r = judgeWakeru(placed);
    for (const c of W.chips)
      logAnswer({
        kind: "choice",
        itemId: `hajiticket:wakeru:${c.id}`,
        label: c.text,
        answer: t(KIND_LABEL[placed[c.id] ?? "mita"]),
        result: placed[c.id] === c.kind ? "ok" : "ng",
      });
    setFb(r);
    playSfx(r.ok ? "ok" : "ng");
  };
  return (
    <div className="relative flex flex-col gap-3">
      <div
        className="cream-box flex min-h-20 items-center justify-center rounded-[1.4rem] px-3 py-2"
        data-testid="tkt-chip-now"
      >
        {current ? (
          <p className="pop text-2xl leading-[2] font-black" key={current.id}>
            <EmojiPic ch="🏷️" /> <RubyText text={current.text} />
          </p>
        ) : (
          <span aria-hidden className="text-2xl">
            ✔️
          </span>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["mita", "kangaeta"] as const).map((kind) => (
          <div
            key={kind}
            className="flex flex-col gap-2 rounded-[1.6rem] p-3"
            style={{ background: `${KIND_COLOR[kind]}24` }}
          >
            <button
              type="button"
              className={`min-h-14 rounded-full px-4 pt-2 text-xl font-extrabold text-white transition enabled:hover:brightness-110 disabled:opacity-70 ${current && !ok ? "animate-pulse" : ""}`}
              style={{ background: KIND_COLOR[kind] }}
              disabled={!current || ok}
              onClick={() => put(kind)}
              data-testid={`tkt-box-${kind}`}
            >
              <EmojiText text={KIND_ICON[kind]} /> <RubyText text={t(KIND_LABEL[kind])} />
            </button>
            <ul className="flex min-h-24 flex-col gap-1.5">
              {W.chips
                .filter((c) => placed[c.id] === kind)
                .map((c) => {
                  const miss = fb?.misses.find((x) => x.id === c.id);
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        className={`pick-card w-full text-left text-lg leading-snug font-bold ${fb ? (miss ? "border-[#e0705c]!" : "border-[#3fb58a]! bg-white!") : ""}`}
                        disabled={ok}
                        onClick={() => takeBack(c.id)}
                        data-testid={`tkt-placed-${c.id}`}
                        data-ok={fb ? (miss ? "0" : "1") : undefined}
                      >
                        {fb && (miss ? "✕ " : "✓ ")}
                        <RubyText text={c.text} />
                      </button>
                      {miss && (
                        <p
                          className="px-1 text-base leading-[2.1] font-bold"
                          style={{ color: RED }}
                        >
                          <RubyText text={miss.text} />
                        </p>
                      )}
                    </li>
                  );
                })}
            </ul>
            <GlossChips texts={W.chips.filter((c) => placed[c.id] === kind).map((c) => c.text)} />
          </div>
        ))}
      </div>
      {fb && <Feedback ok={fb.ok} text={fb.ok ? W.ok : t("tkt.wrong")} />}
      {!ok && <CheckButton onClick={check} disabled={left.length > 0} />}
      {ok && (
        <>
          <Confetti />
          <NextButton onDone={onDone} />
        </>
      )}
    </div>
  );
}

// ── tsutaeru: 伝える 文を 書く ──

function Tsutaeru({ onDone }: { onDone: () => void }) {
  const T = TICKET.tsutaeru;
  const [mita, setMita] = useState("");
  const [kangaeta, setKangaeta] = useState("");
  const [fb, setFb] = useState<ReturnType<typeof judgeTsutaeru> | null>(null);
  const ok = fb?.ok === true;
  const send = () => {
    const r = judgeTsutaeru(mita, kangaeta);
    logAnswer({
      kind: "write",
      itemId: "hajiticket:tsutaeru:mita",
      label: T.mita.label,
      answer: mita,
      result: r.mita ? "ng" : "ok",
    });
    logAnswer({
      kind: "write",
      itemId: "hajiticket:tsutaeru:kangaeta",
      label: T.kangaeta.label,
      answer: kangaeta,
      result: r.kangaeta ? "ng" : "ok",
    });
    setFb(r);
    playSfx(r.ok ? "ok" : "ng");
    if (r.ok) useTicket.setState({ told: { mita: mita.trim(), kangaeta: kangaeta.trim() } });
  };
  const box = (
    kind: Kind,
    label: string,
    frame: string,
    value: string,
    set: (v: string) => void,
    miss: string | null | undefined,
  ) => (
    <div
      className="rounded-[1.6rem] p-4"
      style={{ background: fb && miss ? "#ffe0da" : `${KIND_COLOR[kind]}24` }}
    >
      <label className="flex flex-col gap-1">
        <span
          className="flex flex-wrap items-center gap-2 text-lg font-extrabold"
          style={{ color: KIND_COLOR[kind] }}
        >
          <span aria-hidden className="text-2xl">
            <EmojiText text={KIND_ICON[kind]} />
          </span>
          <RubyText text={label} />
          {fb && (
            <span
              className="ml-auto text-xl"
              style={{ color: miss ? RED : GREEN }}
              data-testid={`tkt-mark-${kind}`}
            >
              {miss ? "✕" : "✓"}
            </span>
          )}
        </span>
        <span className="text-base font-bold text-[#6b5a4a]">
          <RubyText text={frame} />
        </span>
        <textarea
          className="input min-h-16 w-full text-lg disabled:opacity-80"
          rows={2}
          maxLength={80}
          value={value}
          disabled={ok}
          onChange={(e) => {
            setFb(null);
            set(e.target.value);
          }}
          data-testid={`tkt-input-${kind}`}
        />
      </label>
      {miss && (
        <p className="text-base leading-[2.1] font-bold" style={{ color: RED }}>
          <RubyText text={miss} />
        </p>
      )}
    </div>
  );
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col gap-2">
        <ShopScreen small />
        <Expected />
        {!ok && <Ladder ladder={T.ladder} />}
      </div>
      <div className="relative flex flex-col gap-3">
        {box("mita", T.mita.label, T.mita.frame, mita, setMita, fb?.mita)}
        {box("kangaeta", T.kangaeta.label, T.kangaeta.frame, kangaeta, setKangaeta, fb?.kangaeta)}
        {fb && <Feedback ok={fb.ok} text={fb.ok ? T.ok : t("tkt.wrongFields")} />}
        {!ok && (
          <CheckButton
            onClick={send}
            disabled={mita.trim().length === 0 || kangaeta.trim().length === 0}
            label="tkt.send"
          />
        )}
        {ok && (
          <>
            <div className="pop flex items-start gap-2" data-testid="tkt-reply">
              <Avatar who="hendy" />
              <p className="paper-card min-w-0 flex-1 rounded-tl-sm px-3 py-1 text-lg leading-[2.2] font-extrabold">
                <RubyText text={T.reply} />
              </p>
            </div>
            <Confetti />
            <NextButton onDone={onDone} />
          </>
        )}
      </div>
    </div>
  );
}

// ── naosu: いらない 行を 消す ──

function TestLine({ pass }: { pass: boolean }) {
  return (
    <p
      className={`flex flex-wrap items-center gap-2 font-mono text-base ${pass ? "say-ok" : "say-ng"}`}
      data-testid="tkt-test"
      data-pass={pass ? "1" : "0"}
    >
      <span className="font-extrabold">{pass ? "✓ PASS" : "✕ FAIL"}</span>
      <code>{TICKET.naosu.test}</code>
      <span className="font-sans">
        <RubyText text={t(pass ? "tkt.testPass" : "tkt.testFail")} />
      </span>
    </p>
  );
}

function Naosu({ onDone }: { onDone: () => void }) {
  const N = TICKET.naosu;
  const [removed, setRemoved] = useState<number | null>(null);
  const [wrong, setWrong] = useState<number | null>(null);
  const done = removed !== null;
  const pick = (no: number) => {
    if (done) return;
    const line = N.lines.find((l) => l.no === no)!;
    logAnswer({
      kind: "choice",
      itemId: "hajiticket:naosu",
      label: N.ask,
      answer: `${no}: ${line.code.trim()}`,
      result: line.extra ? "ok" : "ng",
    });
    playSfx(line.extra ? "ok" : "ng");
    if (line.extra) {
      setWrong(null);
      setRemoved(no);
      useTicket.setState({ fixed: true });
    } else setWrong(no);
  };
  const diff: DiffLine[] = N.lines.map((l) => ({
    no: l.no,
    sign: l.no === removed ? "-" : " ",
    code: l.code,
  }));
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div className="flex flex-col gap-2">
        <div className="paper-card overflow-hidden">
          <GhFilesHead file={N.file} diff={diff} />
          <div className="overflow-x-auto">
            {diff.map((l) => (
              <GhDiffRow
                key={l.no}
                line={l}
                mark={l.no === removed ? LINE_MARK.ok : l.no === wrong ? LINE_MARK.ng : ""}
                disabled={done}
                onClick={() => pick(l.no)}
                testId={`tkt-line-${l.no}`}
              />
            ))}
          </div>
        </div>
        <TestLine pass={done} />
      </div>
      <div className="relative flex flex-col gap-3">
        <ShopScreen fixed={done} small />
        {wrong !== null && !done && <Feedback ok={false} text={N.miss} />}
        {done && (
          <>
            <Feedback ok text={N.ok} />
            <Confetti />
            <NextButton onDone={onDone} />
          </>
        )}
      </div>
    </div>
  );
}

// ── review: レビューの コメントを 読む ──

function Review({ onDone }: { onDone: () => void }) {
  const R = TICKET.review;
  const nickname = usePlay((s) => s.vars.nickname);
  const [seen, setSeen] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const all = R.comments.every((c) => seen.includes(c.id));
  // 消した 行は、同じ 計算の 2つ目（Files changed では 赤い 行）
  const extra = TICKET.naosu.lines.filter((l) => l.extra);
  const gone = extra[extra.length - 1]?.no;
  const diff: DiffLine[] = TICKET.naosu.lines.map((l) => ({
    no: l.no,
    sign: l.no === gone ? "-" : " ",
    code: l.code,
  }));
  const selLine = R.comments.find((c) => c.id === sel)?.line;
  const open = (id: string) => {
    playSfx("click");
    setSel(id);
    setSeen((s) => (s.includes(id) ? s : [...s, id]));
  };
  return (
    <div className="-mx-4 -mt-3 -mb-5 flex flex-col" data-testid="tkt-review">
      <GhTopBar repo={TICKET.repo} prCount={1} />
      <div className="flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xl leading-[2.1] font-extrabold">
            <RubyText text={R.title} /> <span className="text-[#6b5a4a]">#{R.pr}</span>
          </p>
          <span className="rounded-full bg-[#b3261e] px-2.5 py-0.5 text-sm font-extrabold text-white">
            Changes requested
          </span>
          <span className="flex flex-wrap items-center gap-1 text-sm font-bold">
            <EmojiPic ch="👤" /> {nickname} <GhBranches base="main" branch={R.branch} />
          </span>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <ul className="flex flex-col gap-2">
            {R.comments.map((c, i) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={`w-full rounded-2xl p-1 text-left transition hover:bg-[#e6f5f2] ${sel === c.id ? "bg-[#d6eef7]" : !seen.includes(c.id) && seen.length === i ? "animate-pulse bg-[#fff6d8]" : ""}`}
                  onClick={() => open(c.id)}
                  data-testid={`tkt-comment-${c.id}`}
                  data-seen={seen.includes(c.id) ? "1" : "0"}
                >
                  <GhComment
                    who="hendy"
                    name={t("speaker.hendy")}
                    text={c.text}
                    tag={
                      <span className="rounded-full bg-[#f5ead2] px-2 text-sm font-bold text-[#6b5a4a]">
                        L{c.line} {seen.includes(c.id) ? "✓" : ""}
                      </span>
                    }
                  />
                </button>
              </li>
            ))}
          </ul>
          <div className="paper-card overflow-hidden">
            <GhFilesHead file={TICKET.naosu.file} diff={diff} />
            <div className="overflow-x-auto">
              {diff.map((l) => (
                <GhDiffRow
                  key={l.no}
                  line={l}
                  mark={l.no === selLine ? LINE_MARK.chosen : ""}
                  disabled
                  testId={`tkt-rline-${l.no}`}
                />
              ))}
            </div>
          </div>
        </div>
        {all && (
          <div className="flex flex-col gap-3">
            <Feedback ok text={R.done} />
            <NextButton onDone={onDone} />
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import type { SekkeiLine } from "@/content/schema";
import { judgeShitsumon } from "@/lib/ai/shitsumon-decision";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  codeSummary,
  initialCode,
  judgeAwanai,
  judgeCode,
  judgeYomu,
  SEKKEI,
  pullKinds,
  sekkeiItems,
  sekkeiLines,
  splitLine,
  useSekkei,
  type AwanaiPick,
  type CodeValues,
  type SekkeiMode,
  type SekkeiShownItem,
} from "@/lib/sekkei";
import {
  SHITSUMON_FIELD_MAX,
  shitsumonFixOne,
  type ShitsumonJudgeResult,
  type ShitsumonStatus,
} from "@/lib/shitsumon";
import { useGame, useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { judgeTicketComment } from "@/lib/tickets";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { GhBranches, GhComment, GhTopBar } from "@/ui/hud/GitHubParts";
import { HintLadder } from "@/ui/hud/HintLadder";
import { Avatar } from "@/ui/hud/chat-parts";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

const TITLE: Record<SekkeiMode, UiKey> = {
  yomu: "sekkei.titleYomu",
  awanai: "sekkei.titleAwanai",
  shitsumon: "sekkei.titleShitsumon",
  naosu: "sekkei.titleNaosu",
};
const MARK: Record<ShitsumonStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const MARK_COLOR: Record<ShitsumonStatus, string> = {
  ok: "text-[#1f7a4d]",
  partial: "text-[#8a5a00]",
  missing: "text-[#b03a2e]",
};
/** 光らせる わく（3段目の ヒント・見つけた 所）。 */
const GLOW = "outline outline-4 -outline-offset-4 outline-[#ffb52e] bg-[#fff3c4]!";

/**
 * 設計書を 読む（台本の panel "sekkei"。docs/design/19_案件の構成.md §16）。
 * - yomu:      左に 画面の 図、右に 項目の 表。表を 見て、答えを 1つずつ 入れる（読む 確認 3つ）。
 * - awanai:    左に チケット、右に 表。合わない 所を 自分で 押す（3段目の ヒントで 2つの 人数が 光る）。
 * - shitsumon: 左に くらべた 2つ、右に ヘンディさんとの チャット。3つの 欄に 質問を 書く（ShitsumonPanel と 同じ 判定）。
 * - naosu:     自分の プルリクエスト。左の コードの 行を 押して 値を 直す → Commit → レビューを お願いする 文を 書く。
 * 判定は ぼかさない（正解・不正解・合格・不合格を 書き、次に 見る 所を 1つ 添える）。何回でも やり直せる。
 */
export function SekkeiPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const m = (["yomu", "awanai", "shitsumon", "naosu"] as const).find((x) => x === mode) ?? "yomu";
  if (m === "naosu") return <Naosu onDone={onDone} />;
  return (
    <div
      className="pop laptop text-ink flex max-h-full w-full max-w-6xl flex-col overflow-hidden"
      data-testid="sekkei"
      data-mode={m}
    >
      <PanelHead icon="📐" title={t(TITLE[m])}>
        <span className="text-sm font-bold text-white">
          <RubyText text={SEKKEI.shiryo.version} />
        </span>
      </PanelHead>
      {m === "yomu" && <Yomu onDone={onDone} />}
      {m === "awanai" && <Awanai onDone={onDone} />}
      {m === "shitsumon" && <Shitsumon onDone={onDone} />}
    </div>
  );
}

// ── 共通の 部品 ──

function Lead({ text, done }: { text: string; done?: boolean }) {
  return (
    <p
      className={`lead-band px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold ${done ? "is-done" : ""}`}
      role="status"
      data-testid="sekkei-lead"
    >
      <EmojiText text={done ? "🎉" : "👉"} /> <RubyText text={text} />
    </p>
  );
}

function Verdict({ ok, text, testId }: { ok: boolean; text: string; testId: string }) {
  return (
    <p
      className={`text-lg leading-relaxed ${ok ? "say-ok" : "say-ng"}`}
      role="status"
      data-testid={testId}
      data-ok={String(ok)}
    >
      {ok ? "○ " : "✕ "}
      <RubyText text={text} />
    </p>
  );
}

function NextButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="btn btn-primary min-h-14 px-8 text-xl"
      disabled={disabled}
      onClick={onClick}
      data-testid="sekkei-next"
    >
      <RubyText text={t("hud.next")} />
      <BtnIcon name="next" end />
    </button>
  );
}

function NeedBadge({ hissu, need }: { hissu: boolean; need?: string }) {
  if (need)
    return (
      <span className="inline-block rounded-full bg-[#7a6656] px-2 pt-2.5 pb-1 text-sm leading-tight font-extrabold text-white md:px-2.5 md:text-base">
        <RubyText text={need} />
      </span>
    );
  return (
    <span
      className={`inline-block rounded-full px-2 pt-2.5 pb-1 text-sm leading-tight font-extrabold text-white md:px-2.5 md:text-base md:whitespace-nowrap ${hissu ? "bg-[#c14a38]" : "bg-[#7a6656]"}`}
    >
      <RubyText text={t(hissu ? "sekkei.hissu" : "sekkei.nini")} />{" "}
      <span className="text-sm">{hissu ? "required" : "optional"}</span>
    </span>
  );
}

/** 画面の 図（作り物の サイトの 予約の フォーム。入力は できない）。 */
function Zu() {
  const zu = SEKKEI.shiryo.zu;
  const items = sekkeiItems();
  return (
    <section className="flex min-w-0 flex-col gap-1" data-testid="sekkei-zu">
      <p className="text-lg leading-snug font-black text-[#17697a]">
        <RubyText text={t("sekkei.zu")} />
      </p>
      <div className="paper-card overflow-hidden rounded-xl">
        <p className="flex items-center gap-2 bg-[#f5ead2] px-3 py-1 font-mono text-sm text-[#5c463a]">
          <span aria-hidden>
            <EmojiPic ch="🔒" />
          </span>
          {zu.url}
        </p>
        <p className="bg-[#2f7d4b] px-3 pt-2.5 pb-1 text-lg leading-snug font-extrabold text-white">
          <EmojiPic ch="🍵" /> <RubyText text={zu.site} />
        </p>
        <div className="flex flex-col gap-1 px-4 pt-2 pb-3">
          <p className="text-lg font-extrabold">
            <RubyText text={zu.title} />
          </p>
          {items.map((it) => (
            <div key={it.id} className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-base font-bold">
                <RubyText text={it.label} />
              </span>
              <span
                className={`flex-1 rounded-xl border-2 border-[#ead8b4] bg-[#fffefa] ${it.id === "memo" ? "h-10" : "h-6"}`}
              />
            </div>
          ))}
          <span className="mt-1 self-center rounded-full bg-[#2f7d4b] px-7 pt-2.5 pb-1 text-base leading-snug font-extrabold text-white">
            <RubyText text={zu.button} />
          </span>
        </div>
      </div>
    </section>
  );
}

/** 項目の 表。onPick を 渡すと 行を 押せる。 */
function Hyo({
  onPick,
  glow,
  marks,
  compact,
  only,
}: {
  onPick?: (id: string) => void;
  glow?: ReadonlySet<string>;
  marks?: Record<string, "ok" | "ng">;
  compact?: boolean;
  /** この 項目の 行だけ 出す。 */
  only?: readonly string[];
}) {
  const h = SEKKEI.shiryo.head;
  const cell = compact ? "px-2 pt-1 pb-0.5 text-base" : "px-3 pt-1.5 pb-1 text-lg";
  return (
    <section
      className="flex min-w-0 flex-col gap-1"
      data-testid="sekkei-hyo"
      data-hint-target="sekkei-doc"
    >
      <p className="text-lg leading-snug font-black text-[#17697a]">
        <RubyText
          text={t("sekkei.docTitle", { no: SEKKEI.shiryo.no, title: SEKKEI.shiryo.title })}
        />
        {" · "}
        <RubyText text={t("sekkei.hyo")} />
      </p>
      <table className="paper-card w-full table-fixed border-separate border-spacing-0 overflow-hidden leading-[2]">
        <thead>
          <tr className="bg-[#1d7a86] text-left text-base text-white">
            <th className="w-[17%] px-2 pt-2 pb-0.5 leading-snug font-extrabold">
              <RubyText text={h.item} />
            </th>
            <th
              className="w-[34%] px-2 pt-2 pb-0.5 leading-snug font-extrabold"
              data-hint-target="sekkei-col-need"
            >
              <RubyText text={h.need} />
            </th>
            <th className="w-[22%] px-2 pt-2 pb-0.5 leading-snug font-extrabold">
              <RubyText text={h.limit} />
            </th>
            <th className="px-2 pt-2 pb-0.5 leading-snug font-extrabold">
              <RubyText text={h.ex} />
            </th>
          </tr>
        </thead>
        <tbody>
          {sekkeiItems()
            .filter((it: SekkeiShownItem) => !only || only.includes(it.id))
            .map((it) => {
              const mark = marks?.[it.id];
              const lit = glow?.has(it.id);
              return (
                <tr
                  key={it.id}
                  className={`font-bold odd:bg-[#fbf3e0] ${onPick ? "cursor-pointer hover:bg-[#fff3c4]!" : ""} ${lit ? GLOW : ""} ${mark === "ng" ? "bg-[#ffdcd5]!" : ""}`}
                  onClick={onPick ? () => onPick(it.id) : undefined}
                  data-pressable={onPick ? "" : undefined}
                  data-testid={`sekkei-row-${it.id}`}
                  data-hint-target={`sekkei-row-${it.id}`}
                  data-lit={lit ? "1" : "0"}
                >
                  <td className={`${cell} font-extrabold break-words`}>
                    <RubyText text={it.label} />
                  </td>
                  <td className={cell} data-hint-target="sekkei-col-need">
                    <NeedBadge hissu={it.hissu} need={it.need} />
                  </td>
                  <td className={`${cell} break-words`}>
                    <RubyText text={it.limit} />
                  </td>
                  <td className={`${cell} break-words text-[#5c463a]`}>
                    <RubyText text={it.ex} />
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
    </section>
  );
}

/** チケット（ヘンディさんの コメントの 文）。onPick を 渡すと 文を 押せる。 */
function TicketCard({
  onPick,
  glow,
  marks,
  answered,
}: {
  onPick?: (id: string) => void;
  glow?: ReadonlySet<string>;
  marks?: Record<string, "ok" | "ng">;
  answered?: boolean;
}) {
  const tk = SEKKEI.ticket;
  return (
    <section
      className="paper-card flex min-w-0 flex-col overflow-hidden"
      data-testid="sekkei-ticket"
      data-hint-target="sekkei-ticket"
    >
      <p className="flex flex-wrap items-center gap-2 bg-[#f7ebd0] px-4 pt-2.5 pb-1 text-base leading-snug font-extrabold">
        <span className="rounded-full bg-[#1f8258] px-2.5 text-sm text-white">● Open</span>
        <RubyText text={t("sekkei.ticket", { no: tk.no })} />
        <RubyText text={tk.title} />
      </p>
      <div className="flex items-start gap-2 px-3 py-2">
        <Avatar who="hendy" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-sm font-extrabold text-[#6b5a4a]">
            <RubyText text={t("sekkei.ticketBy")} />
          </p>
          {tk.lines.map((l) => {
            const lit = glow?.has(l.id);
            const mark = marks?.[l.id];
            const fixed = answered && l.id === tk.fixed.id;
            const Tag = onPick ? "button" : "p";
            return (
              <Tag
                key={l.id}
                type={onPick ? "button" : undefined}
                className={`text-left text-lg font-bold ${onPick ? "pick-card min-h-0 pt-3 pb-1 leading-snug" : "rounded-lg px-2 pt-0.5 leading-[2]"} ${lit ? GLOW : ""} ${mark === "ng" ? "bg-[#ffdcd5]!" : ""}`}
                onClick={onPick ? () => onPick(l.id) : undefined}
                data-testid={`sekkei-ticket-line-${l.id}`}
                data-lit={lit ? "1" : "0"}
              >
                {fixed ? (
                  <>
                    <span className="text-[#8c7a5e] line-through">
                      <RubyText text={l.text} />
                    </span>{" "}
                    <span className="text-[#1f7a55]" data-testid="sekkei-ticket-fixed">
                      <RubyText text={tk.fixed.text} />
                    </span>
                  </>
                ) : (
                  <RubyText text={l.text} />
                )}
              </Tag>
            );
          })}
          {answered && (
            <p className="text-sm font-extrabold text-[#1f7a55]">
              ✔ <RubyText text={t("sekkei.fixedNote")} />
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

// ── yomu: 表を 読む ──

function Yomu({ onDone }: { onDone: () => void }) {
  const qs = SEKKEI.yomu;
  const [at, setAt] = useState(0);
  const [text, setText] = useState("");
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const done = at >= qs.length;
  const q = qs[Math.min(at, qs.length - 1)]!;

  const answer = (value: string) => {
    const ok = judgeYomu(q, value);
    logAnswer({
      kind: q.kind === "pick" ? "choice" : "write",
      itemId: `sekkei:yomu:${q.id}`,
      label: q.ask,
      answer: q.kind === "pick" ? t(value === "hissu" ? "sekkei.hissu" : "sekkei.nini") : value,
      result: ok ? "ok" : "ng",
    });
    setVerdict(ok);
    playSfx(ok ? "ok" : "ng");
  };
  const next = () => {
    setVerdict(null);
    setText("");
    setAt((n) => n + 1);
  };

  return (
    <>
      <Lead text={done ? t("sekkei.leadDone") : t("sekkei.leadYomu")} done={done} />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 overflow-y-auto px-5 pt-3 pb-2 max-md:auto-rows-max max-md:grid-cols-1 max-md:overflow-y-auto">
        <Zu />
        <Hyo compact />
      </div>
      <footer className="flex flex-col gap-2 px-5 pt-2 pb-4">
        {!done && (
          <div className="flex flex-wrap items-center gap-3" data-testid={`sekkei-q-${q.id}`}>
            <span className="tag tag-teal">{t("sekkei.qNo", { n: at + 1, all: qs.length })}</span>
            <span className="text-2xl leading-[1.9] font-black" data-testid="sekkei-q-ask">
              <GlossText text={q.ask} />
            </span>
            {q.kind === "number" ? (
              <span className="flex items-center gap-2">
                <input
                  className="input min-h-14 w-28! text-center text-2xl"
                  inputMode="numeric"
                  maxLength={6}
                  value={text}
                  disabled={verdict === true}
                  onChange={(e) => {
                    setText(e.target.value);
                    setVerdict(null);
                  }}
                  data-testid="sekkei-q-input"
                />
                {q.unit && (
                  <span className="text-lg font-extrabold">
                    <RubyText text={q.unit} />
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn-primary min-h-14 px-7 text-xl whitespace-nowrap"
                  disabled={!text.trim() || verdict === true}
                  onClick={() => answer(text)}
                  data-testid="sekkei-q-check"
                >
                  <BtnIcon name="check" />
                  <RubyText text={t("sekkei.check")} />
                </button>
              </span>
            ) : (
              <span className="flex gap-2">
                {(["hissu", "nini"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="pick-card min-h-14 items-center px-4"
                    disabled={verdict === true}
                    onClick={() => answer(v)}
                    data-testid={`sekkei-q-pick-${v}`}
                  >
                    <NeedBadge hissu={v === "hissu"} />
                  </button>
                ))}
              </span>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {/* 💡 は 左に 置く（「ヒントが あります」が 消えても ボタンが 動かない） */}
          {!done && verdict !== true && <HintLadder key={q.id} ladder={q.ladder} />}
          <div className="min-w-0 flex-1">
            {verdict !== null && !done && (
              <Verdict ok={verdict} text={verdict ? q.ok : q.fix} testId="sekkei-q-verdict" />
            )}
          </div>
          {!done && verdict === true && <NextButton onClick={next} />}
          {done && <NextButton onClick={onDone} />}
        </div>
      </footer>
    </>
  );
}

// ── awanai: 合わない 所を さがす ──

function Awanai({ onDone }: { onDone: () => void }) {
  const a = SEKKEI.awanai;
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);
  const [ticketMarks, setTicketMarks] = useState<Record<string, "ok" | "ng">>({});
  const [docMarks, setDocMarks] = useState<Record<string, "ok" | "ng">>({});
  const hintLevel = usePlay((s) => s.hintLevel);
  const found = verdict?.ok === true;
  // 3段目の ヒント・見つけた あとは、2つの 人数を 光らせる
  const lit = found || hintLevel >= 3;
  useEffect(() => useSekkei.setState({ found: false, answered: false }), []);

  const pick = (p: AwanaiPick) => {
    if (found) return;
    const ok = judgeAwanai(p);
    const label =
      p.side === "ticket"
        ? (SEKKEI.ticket.lines.find((l) => l.id === p.id)?.text ?? p.id)
        : (sekkeiItems().find((i) => i.id === p.id)?.label ?? p.id);
    logAnswer({
      kind: "task",
      itemId: "sekkei:awanai",
      label: t("sekkei.leadAwanai"),
      answer: `${t(p.side === "ticket" ? "sekkei.compareTicket" : "sekkei.compareDoc")}: ${label}`,
      result: ok ? "ok" : "ng",
    });
    if (ok) {
      playSfx("ok");
      setVerdict({ ok: true, text: a.ok });
      useSekkei.setState({ found: true });
      return;
    }
    playSfx("ng");
    if (p.side === "ticket") setTicketMarks((m) => ({ ...m, [p.id]: "ng" }));
    else setDocMarks((m) => ({ ...m, [p.id]: "ng" }));
    setVerdict({ ok: false, text: p.side === "ticket" ? a.missTicket : a.missDoc });
  };

  return (
    <>
      <Lead text={found ? t("sekkei.leadDone") : t("sekkei.leadAwanai")} done={found} />
      <div
        className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 overflow-y-auto px-5 pt-3 pb-2 max-md:auto-rows-max max-md:grid-cols-1 max-md:overflow-y-auto"
        data-lit={lit ? "1" : "0"}
        data-testid="sekkei-awanai"
      >
        <TicketCard
          onPick={(id) => pick({ side: "ticket", id })}
          glow={lit ? new Set([a.ticketLine]) : undefined}
          marks={ticketMarks}
        />
        <Hyo
          onPick={(id) => pick({ side: "doc", id })}
          glow={lit ? new Set([a.docItem]) : undefined}
          marks={docMarks}
          compact
        />
        <GlossChips
          className="col-span-full"
          texts={[...SEKKEI.ticket.lines.map((l) => l.text), ...sekkeiItems().map((i) => i.label)]}
        />
      </div>
      <footer className="flex flex-wrap items-center gap-3 px-5 pt-2 pb-4">
        {!found && <HintLadder ladder={a.ladder} />}
        <div className="min-w-0 flex-1">
          {verdict && (
            <Verdict ok={verdict.ok} text={verdict.text} testId="sekkei-awanai-verdict" />
          )}
        </div>
        {found && <NextButton onClick={onDone} />}
      </footer>
    </>
  );
}

// ── shitsumon: チャットで 聞く ──

function Shitsumon({ onDone }: { onDone: () => void }) {
  const q = SEKKEI.shitsumon;
  const fields = q.fields;
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.id, ""])),
  );
  const [phase, setPhase] = useState<"write" | "checking" | "checked" | "passed">("write");
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [replyShown, setReplyShown] = useState(false);
  const answered = useSekkei((s) => s.answered);
  const nickname = useGame((s) => s.profile.nickname || s.profile.name) || t("ticket.you");
  const hendy = t("speaker.hendy");
  const timer = useRef<number | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    useSekkei.setState({ found: true, answered: false });
    return () => window.clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [phase, replyShown]);

  const check = async () => {
    setPhase("checking");
    const res = await judgeShitsumon(useSettings.getState().geminiKey, q.context, fields, texts);
    setResult(res);
    for (const f of fields) {
      const st = res.items[f.id]?.status;
      logAnswer({
        kind: "write",
        itemId: `shitsumon:${q.id}:ask-${f.id}`,
        label: f.label,
        answer: texts[f.id] ?? "",
        result: st === "ok" ? "ok" : st === "partial" ? "part" : "ng",
        ...(res.source === "ai" ? { judge: "ai" as const } : {}),
      });
    }
    if (res.passed) {
      setPhase("passed");
      playSfx("ok");
      timer.current = window.setTimeout(() => {
        setReplyShown(true);
        useSekkei.setState({ answered: true });
      }, 1100);
    } else {
      setPhase("checked");
      playSfx("ng");
    }
  };
  const shown = phase === "checked" || phase === "passed";
  const fix = phase === "checked" && result ? shitsumonFixOne(result, fields) : null;
  const fixText = fix ? (fix.item.impolite ? t("shitsumon.politeFix") : fix.item.fix) : null;
  const canCheck = phase !== "checking" && fields.some((f) => (texts[f.id] ?? "").trim());

  return (
    <>
      <Lead
        text={replyShown ? t("sekkei.leadDone") : t("sekkei.leadShitsumon")}
        done={replyShown}
      />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 overflow-y-auto px-5 pt-3 pb-2 max-md:auto-rows-max max-md:grid-cols-1 max-md:overflow-y-auto">
        <div className="flex min-w-0 flex-col gap-2">
          <TicketCard
            glow={answered ? undefined : new Set([SEKKEI.awanai.ticketLine])}
            answered={answered}
          />
          <Hyo glow={new Set([SEKKEI.awanai.docItem])} only={[SEKKEI.awanai.docItem]} compact />
        </div>
        <section
          className="paper-card flex min-h-[20rem] min-w-0 flex-col overflow-hidden bg-[#fbf3e0]!"
          data-testid="sekkei-chat"
        >
          <header className="flex items-center gap-2 bg-[#1f7a72] px-4 py-2 text-white">
            <span className="font-extrabold">
              @ <RubyText text={hendy} />
            </span>
            <span className="h-2.5 w-2.5 rounded-full bg-[#9ff0c0]" aria-hidden />
            <span className="ml-auto text-sm font-bold">
              NMChat · <RubyText text={t("shitsumon.dm")} />
            </span>
          </header>
          <div ref={box} className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <ChatMsg who="hendy" name={hendy} time="09:30" lines={[q.intro]} />
            {phase === "passed" && (
              <ChatMsg
                who="me"
                name={nickname}
                time={q.time}
                lines={fields.map((f) => (texts[f.id] ?? "").trim()).filter(Boolean)}
                testId="sekkei-sent"
              />
            )}
            {phase === "passed" && !replyShown && (
              <p className="text-cocoa text-sm font-bold">
                <RubyText text={t("shitsumon.typing", { who: hendy })} />
              </p>
            )}
            {replyShown && (
              <ChatMsg
                who="hendy"
                name={hendy}
                time={q.time}
                lines={q.reply}
                testId="sekkei-reply"
              />
            )}
          </div>
          {phase !== "passed" && (
            <div className="mx-3 mb-3 shrink-0 rounded-[1.4rem] bg-white px-4 pt-3 pb-2 shadow-[var(--lift-s)]">
              {fields.map((f) => {
                const status = shown ? result?.items[f.id]?.status : undefined;
                return (
                  <div key={f.id} className="flex items-start gap-2 py-1">
                    <span className="w-[6.5rem] shrink-0 pt-1.5 text-sm font-extrabold text-[#17697a]">
                      <GlossText text={f.label} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <input
                        className="input w-full !bg-white !py-1"
                        maxLength={SHITSUMON_FIELD_MAX}
                        value={texts[f.id] ?? ""}
                        onChange={(e) => {
                          setTexts((p) => ({ ...p, [f.id]: e.target.value }));
                          if (phase === "checked") setPhase("write");
                        }}
                        data-testid={`sekkei-input-${f.id}`}
                      />
                      <span className="text-sm leading-[1.9] font-bold text-[#6b5a4a]">
                        <RubyText text={t("mail.frame")} />
                        {"："}
                        <RubyText text={f.frame} />
                      </span>
                    </span>
                    <span
                      className={`w-8 shrink-0 pt-1 text-center text-2xl font-extrabold ${status ? MARK_COLOR[status] : ""}`}
                      data-testid={`sekkei-item-${f.id}`}
                      data-status={status ?? ""}
                    >
                      {status ? MARK[status] : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <footer className="low:min-h-0 low:pt-1 low:pb-1.5 flex min-h-16 flex-wrap items-center gap-3 px-5 pt-2 pb-4">
        <div className="min-w-0 flex-1">
          {phase === "checking" && (
            <p className="font-extrabold">
              <RubyText text={t("mail.checking")} />
            </p>
          )}
          {shown && result && (
            <p className="font-extrabold">
              <span
                className={`inline-block text-lg ${result.passed ? "say-ok" : "say-ng"}`}
                data-testid="sekkei-ask-verdict"
                data-ok={String(result.passed)}
              >
                <RubyText text={result.passed ? t("shitsumon.pass") : t("shitsumon.fail")} />
              </span>
              {fixText && (
                <span className="block" data-testid="sekkei-ask-fix">
                  <RubyText text={t("mail.fixLabel")} />
                  {"："}
                  <GlossText text={fixText} />
                </span>
              )}
            </p>
          )}
        </div>
        {phase === "passed" ? (
          <NextButton onClick={onDone} disabled={!replyShown} />
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            disabled={!canCheck}
            onClick={() => void check()}
            data-testid="sekkei-send"
          >
            <BtnIcon name="send" />
            <RubyText text={t("shitsumon.send")} />
          </button>
        )}
      </footer>
    </>
  );
}

function ChatMsg({
  who,
  name,
  time,
  lines,
  testId,
}: {
  who: "me" | "hendy";
  name: string;
  time: string;
  lines: readonly string[];
  testId?: string;
}) {
  return (
    <div className="mb-2 flex items-start gap-2" data-testid={testId}>
      <Avatar who={who} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold">
          <RubyText text={name} /> <span className="text-cocoa font-bold">{time}</span>
        </p>
        {lines.map((l, i) => (
          <p
            key={i}
            className={`mt-1 w-fit rounded-2xl rounded-tl-sm px-4 pt-1.5 text-lg leading-[1.9] font-bold break-words shadow-[var(--lift-s)] ${who === "me" ? "bg-[#d3f0df]" : "bg-white"}`}
          >
            <GlossText text={l} />
          </p>
        ))}
      </div>
    </div>
  );
}

// ── naosu: プルリクエストで 直す ──

function Naosu({ onDone }: { onDone: () => void }) {
  const pr = SEKKEI.pull;
  const nickname = useGame((s) => s.profile.nickname || s.profile.name) || t("ticket.you");
  // 決めた 形の コードは、画面を 開いた ときに 1回 読む
  const [lines] = useState(() => sekkeiLines());
  const kinds = pullKinds(lines);
  const [values, setValues] = useState<CodeValues>(() => initialCode(lines));
  const [editing, setEditing] = useState<number | null>(null);
  const [phase, setPhase] = useState<"fix" | "review" | "done">("fix");
  const [commit, setCommit] = useState<{ ok: boolean; fix: string | null } | null>(null);
  const [kindsDone, setKindsDone] = useState<Record<string, boolean>>({});
  const [text, setText] = useState("");
  const [reviewMiss, setReviewMiss] = useState(false);

  const setValue = (no: number, key: string, v: string) => {
    setValues((prev) => ({ ...prev, [no]: { ...prev[no], [key]: v } }));
    setCommit(null);
  };
  const doCommit = () => {
    const j = judgeCode(values, lines);
    logAnswer({
      kind: "task",
      itemId: "sekkei:code",
      label: t("sekkei.leadNaosu"),
      answer: codeSummary(values, lines),
      result: j.ok ? "ok" : "ng",
    });
    setKindsDone(j.done);
    if (j.ok) {
      playSfx("ok");
      setCommit({ ok: true, fix: null });
      setEditing(null);
      setPhase("review");
      return;
    }
    playSfx("ng");
    const first = kinds.find((k) => k.id === j.wrongKinds[0]);
    setCommit({ ok: false, fix: first?.fix ?? null });
  };
  const sendReview = () => {
    const ok = judgeTicketComment(text, pr.review.keywords);
    logAnswer({
      kind: "write",
      itemId: "sekkei:review",
      label: pr.review.ask,
      answer: text,
      result: ok ? "ok" : "ng",
    });
    if (!ok) {
      playSfx("ng");
      setReviewMiss(true);
      return;
    }
    playSfx("ok");
    setReviewMiss(false);
    setPhase("done");
  };

  const lead =
    phase === "fix"
      ? t("sekkei.leadNaosu")
      : phase === "review"
        ? t("sekkei.leadReview")
        : t("sekkei.leadDone");

  return (
    <div
      className="pop laptop text-ink flex max-h-full w-full max-w-6xl flex-col overflow-x-hidden overflow-y-auto md:overflow-hidden max-md:[&>*]:shrink-0"
      data-testid="sekkei"
      data-mode="naosu"
      data-phase={phase}
    >
      <GhTopBar repo={pr.repo} prCount={1} />
      <div className="flex flex-wrap items-center gap-2 px-5 pt-2">
        <span className="text-xl leading-[2.1] font-extrabold">
          <RubyText text={pr.title} /> <span className="text-[#6b5a4a]">#{pr.no}</span>
        </span>
        <span className="rounded-full bg-[#1f8258] px-3 py-0.5 text-sm font-extrabold text-white">
          Open
        </span>
        <span className="rounded-full bg-[#8f6626] px-2.5 pt-1 text-sm leading-[2] font-extrabold text-white">
          <EmojiPic ch="👤" /> <RubyText text={nickname} /> · <RubyText text={t("sekkei.mine")} />
        </span>
        <span className="flex items-center gap-1 text-sm">
          <GhBranches base={pr.base} branch={pr.branch} />
        </span>
      </div>
      <Lead text={lead} done={phase === "done"} />
      <div className="flex flex-wrap items-center gap-2 px-5 pt-2" data-testid="sekkei-kinds">
        <span className="text-base font-extrabold">
          <RubyText text={t("sekkei.toDo")} />
        </span>
        {kinds.map((k) => (
          <span
            key={k.id}
            className={`rounded-full px-4 pt-3 pb-1.5 text-base leading-snug font-extrabold ${kindsDone[k.id] ? "bg-[#1f7a55] text-white" : "bg-[#ffe9a8]"}`}
            data-testid={`sekkei-kind-${k.id}`}
            data-done={kindsDone[k.id] ? "true" : "false"}
          >
            {kindsDone[k.id] ? "✔ " : "□ "}
            <RubyText text={k.label} />
          </span>
        ))}
      </div>
      <div className="flex flex-col gap-4 px-3 pt-3 pb-2 md:grid md:min-h-0 md:flex-1 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:overflow-y-auto md:px-5">
        <section className="paper-card flex min-w-0 shrink-0 flex-col overflow-hidden">
          <p className="flex flex-wrap items-center gap-3 bg-[#fdf6e6] px-3 py-1.5 text-base font-extrabold">
            <span>Files changed</span>
            <code className="font-mono">{pr.file}</code>
            {phase === "fix" && (
              <span className="ml-auto text-sm text-[#6b5a4a]">
                <RubyText
                  text={editing ? t("sekkei.editing", { no: editing }) : t("sekkei.pickLine")}
                />
              </span>
            )}
          </p>
          <div className="font-mono text-[13px] sm:text-[15px]">
            {lines.map((l) => (
              <CodeRow
                key={l.no}
                line={l}
                values={values}
                editing={phase === "fix" && editing === l.no}
                onPick={phase === "fix" && l.start ? () => setEditing(l.no) : undefined}
                onChange={setValue}
              />
            ))}
          </div>
        </section>
        <Hyo compact />
      </div>
      <footer className="flex flex-col gap-2 px-5 pt-2 pb-4">
        {phase === "fix" && (
          <div className="flex flex-wrap items-center gap-3">
            <HintLadder ladder={pr.ladder} />
            <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
              {commit && !commit.ok && (
                <Verdict
                  ok={false}
                  text={`${t("sekkei.commitNg")}${commit.fix ? ` ${commit.fix}` : ""}`}
                  testId="sekkei-commit-verdict"
                />
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary min-h-12 px-6 text-lg"
              onClick={doCommit}
              data-testid="sekkei-commit"
            >
              {t("sekkei.commit")}
            </button>
          </div>
        )}
        {phase !== "fix" && (
          <Verdict ok text={t("sekkei.commitOk")} testId="sekkei-commit-verdict" />
        )}
        {phase === "review" && (
          <div className="paper-card flex flex-col gap-1 rounded-xl p-2">
            <p className="text-base font-bold text-[#6b5a4a]">
              <EmojiPic ch="✏️" /> <RubyText text={pr.review.frame} />
            </p>
            <div className="flex items-start gap-2">
              <textarea
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setReviewMiss(false);
                }}
                rows={2}
                maxLength={120}
                aria-label={t("ticket.write")}
                className="input min-w-0 flex-1 text-lg"
                data-testid="sekkei-review-input"
              />
              <button
                type="button"
                className="btn btn-primary min-h-12 px-5 text-lg"
                disabled={!text.trim()}
                onClick={sendReview}
                data-testid="sekkei-review-send"
              >
                {t("sekkei.requestReview")}
              </button>
            </div>
            {reviewMiss && (
              <Verdict ok={false} text={pr.review.miss} testId="sekkei-review-verdict" />
            )}
          </div>
        )}
        {phase === "done" && (
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-2" data-testid="sekkei-review-done">
              <Verdict ok text={t("sekkei.reviewOk")} testId="sekkei-review-verdict" />
              <GhComment who="me" name={nickname} text={text.trim()} />
              <GhComment who="hendy" name={t("speaker.hendy")} text={pr.review.reply} />
            </div>
            <NextButton onClick={onDone} />
          </div>
        )}
      </footer>
    </div>
  );
}

function CodeRow({
  line,
  values,
  editing,
  onPick,
  onChange,
}: {
  line: SekkeiLine;
  values: CodeValues;
  editing: boolean;
  onPick?: () => void;
  onChange: (no: number, key: string, v: string) => void;
}) {
  const changed =
    line.start && Object.entries(line.start).some(([k, v]) => (values[line.no]?.[k] ?? "") !== v);
  return (
    <div
      className={`flex items-stretch ${editing ? "outline outline-4 -outline-offset-4 outline-[#ffcf4a]" : ""} ${changed ? "bg-[#d3f0df]" : "bg-white"}`}
      data-testid={`sekkei-line-${line.no}`}
      data-editing={editing ? "true" : "false"}
    >
      <span className="w-8 shrink-0 bg-[#fbf3e0] px-1 py-1 text-right text-[#6b5a4a] select-none sm:w-10 sm:px-2">
        {line.no}
      </span>
      {editing ? (
        <span className="flex min-w-0 flex-1 flex-wrap items-center px-2 py-0.5 break-all whitespace-pre-wrap">
          {splitLine(line.code).map((part, i) =>
            "text" in part ? (
              <span key={i}>{part.text}</span>
            ) : (
              <ValueBox
                key={i}
                value={values[line.no]?.[part.key] ?? ""}
                onChange={(v) => onChange(line.no, part.key, v)}
                testId={`sekkei-val-${line.no}-${part.key}`}
              />
            ),
          )}
        </span>
      ) : (
        <button
          type="button"
          className={`min-w-0 flex-1 px-2 py-1 text-left break-words whitespace-pre-wrap ${onPick ? "min-h-11 cursor-pointer hover:bg-[#fff3c4] md:min-h-0" : "cursor-default"}`}
          disabled={!onPick}
          onClick={onPick}
          data-testid={`sekkei-line-btn-${line.no}`}
        >
          {splitLine(line.code).map((part, i) =>
            "text" in part ? (
              <span key={i}>{part.text}</span>
            ) : (
              <span key={i} className="font-bold text-[#0b5f86]">
                {values[line.no]?.[part.key] ?? ""}
              </span>
            ),
          )}
        </button>
      )}
    </div>
  );
}

/** 値を 入れる 所。true／false は 押すと 変わる。数字は 書く。 */
function ValueBox({
  value,
  onChange,
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  testId: string;
}) {
  if (value === "true" || value === "false")
    return (
      <button
        type="button"
        className="mx-0.5 rounded-lg bg-[#d6eef7] px-2 font-bold text-[#0b5f86] shadow-[0_2px_0_#8fc3d6]"
        onClick={() => onChange(value === "true" ? "false" : "true")}
        data-testid={testId}
        data-value={value}
      >
        {value} ⇄
      </button>
    );
  return (
    <input
      className="input mx-0.5 w-16! text-center text-[#0b5f86]"
      inputMode="numeric"
      maxLength={4}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      data-testid={testId}
    />
  );
}

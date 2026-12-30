import { useEffect, useRef, useState, type ReactNode } from "react";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { fill, t } from "@/lib/t";
import {
  askById,
  askOk,
  chatAnswer,
  hits,
  HYO_ROWS,
  judgePeople,
  memoRow,
  okuruFix,
  SEKKEISHO,
  type SekkeishoRow,
} from "@/lib/yoyaku";
import {
  addGiven,
  hitotsuSaved,
  kataSaved,
  knownOf,
  mine,
  riyuSaved,
  saveYoyaku,
  useYoyaku,
} from "@/lib/yoyaku-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { readMs, wait } from "@/ui/miseru/pace";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { RubyText } from "@/ui/RubyText";
import { ChatMsg, Lead, Next, Verdict, Work, type Msg } from "@/ui/yoyaku/Work";

const { hyo: HYO, kakunin: KAKUNIN, ai: AI } = SEKKEISHO;

/**
 * 設計書を 自分で 書く（自分の 席の パソコン。docs/design/28_予約のページ.md §5・§6）。
 * mode: hyo = 表 ／ kakunin = 山本社長に 確かめる ／ ai = AIに わたす ／ ai-kiku = どうして 10人か。
 * ○✕は 数だけ（必須・任意は はじめから 入って いる）。理由・送る 文・AIの 話には 出さない。
 */
export function SekkeishoPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  if (mode === "kakunin") return <Kakunin onDone={onDone} />;
  if (mode === "ai") return <AiWatasu onDone={onDone} />;
  if (mode === "ai-kiku") return <AiKiku onDone={onDone} />;
  return <Hyo onDone={onDone} />;
}

// ── 表 ──────────────────────────────────────

interface Card {
  id: string;
  icon: string;
  label: string;
  text: string;
}
type Fix = { row: string; text: string; who?: string } | null;

/** 聞いた ことから 出来る カード（表の「数」・いちばん 上の「作る 理由」・表の 下）。 */
function cardsOf(known: readonly string[], kyunin: boolean): Card[] {
  const icon = (from: string) => askById(from)?.icon ?? "📌";
  const cards: Card[] = [];
  if (known.includes(HYO.top.from))
    cards.push({
      id: HYO.top.id,
      icon: icon(HYO.top.from),
      label: HYO.top.label,
      text: HYO.top.card,
    });
  for (const r of HYO_ROWS)
    if (r.limit.kind === "card" && known.includes(r.limit.from!))
      cards.push({ id: r.id, icon: icon(r.limit.from!), label: r.label, text: r.limit.text! });
  const mitei = known.map((id) => askById(id)).filter((a) => a?.mitei);
  for (const m of HYO.more) {
    if (m.id === "mitei") {
      if (mitei.length > 0)
        cards.push({
          id: m.id,
          icon: "❔",
          label: m.label,
          text: m.text.replace("%mitei%", mitei.map((a) => a!.memo).join(" / ")),
        });
    } else if (m.from === "kyunin" ? kyunin : known.includes(m.from))
      cards.push({
        id: m.id,
        icon: m.from === "kyunin" ? "👥" : m.from === "kakunin" ? "🔎" : icon(m.from),
        label: m.label,
        text: m.text,
      });
  }
  return cards;
}

function Hyo({ onDone }: { onDone: () => void }) {
  const save = mine(useYoyaku());
  const nickname = useGame((s) => s.profile.nickname);
  const [placed, setPlaced] = useState<string[]>([]);
  const [people, setPeople] = useState("");
  const [riyu, setRiyu] = useState<Record<string, string>>({});
  const [fix, setFix] = useState<Fix>(null);
  const [done, setDone] = useState(false);
  const [chat, setChat] = useState<Msg[] | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const cards = cardsOf(knownOf(save), save.kyunin);
  const tray = cards.filter((c) => !placed.includes(c.id));
  const on = (id: string) => cards.find((c) => c.id === id && placed.includes(id));
  const memo = memoRow(kataSaved(save), hitotsuSaved(save));

  const place = (id: string) => {
    playSfx("card");
    setPlaced((p) => [...p, id]);
    setFix(null);
  };

  /** 上の 行から 見て、はじめの まちがいを 1つだけ 出す。 */
  const firstFix = (): Fix => {
    for (const r of HYO_ROWS) {
      if (r.limit.kind === "kimeta") continue;
      if (r.limit.kind === "number") {
        const j = judgePeople(people);
        if (j === "old") return { row: r.id, text: r.old!.lines.join(" "), who: r.old!.who };
        if (j === "fix") return { row: r.id, text: r.fix! };
      }
      if (r.limit.kind === "card" && !on(r.id)) {
        if (cards.some((c) => c.id === r.id)) return { row: r.id, text: t("yoyaku.cardAsk") };
        if (r.nai) return { row: r.id, text: r.nai.lines.join(" "), who: r.nai.who };
      }
    }
    return null;
  };
  const decide = () => {
    const f = firstFix();
    logAnswer({
      kind: "task",
      itemId: "sekkeisho:hyo",
      label: HYO.title,
      answer: `${HYO_ROWS.map((r) => `${r.label}:${on(r.id)?.text ?? "-"}`).join(" ")} ${people}`,
      result: f ? "ng" : "ok",
    });
    setFix(f);
    playSfx(f ? "ng" : "ok");
    if (!f) {
      setDone(true);
      for (const [id, text] of Object.entries(riyu))
        if (text.trim())
          logInput({
            kind: "write",
            itemId: `sekkeisho:riyu:${id}`,
            label: HYO.cols.riyu,
            answer: text.trim(),
          });
    } else
      box.current
        ?.querySelector(`[data-row="${f.row}"]`)
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  const ask = (text: string) => {
    const a = chatAnswer(text);
    logInput({
      kind: "write",
      itemId: `sekkeisho:chat:${a?.id ?? "nashi"}`,
      label: HYO.chat.place,
      answer: text,
    });
    setChat((c) => [
      ...(c ?? []),
      { who: "me", lines: [text] },
      {
        who: HYO.chat.with,
        lines: a ? [...a.lines, ...HYO.chat.ato] : HYO.chat.mae,
      },
    ]);
    if (!a) return;
    // 打ち合わせで 聞けた ことには しない（あとの 場面の 言葉は、打ち合わせで 決まる）
    if (a.id === "kyunin") saveYoyaku({ kyunin: true });
    else if (askById(a.id)) addGiven([a.id]);
    setFix(null);
  };

  return (
    <Work testid="sekkeisho" mode="hyo">
      <Lead icon="📐" text={HYO.lead} testid="sekkeisho-lead" />
      <div
        className="rounded-2xl border-2 border-dashed border-[#c9a35a] bg-[#fff6d8] px-3 py-2"
        data-testid="sekkeisho-tray"
      >
        <p className="text-base leading-[1.9] font-extrabold">
          📒 <RubyText text={t("yoyaku.cards")} />
        </p>
        <div className="flex min-h-12 flex-wrap gap-2">
          {tray.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => place(c.id)}
              className="flex min-h-12 items-center gap-2 rounded-xl border-2 border-[#c9a35a] bg-white px-3 pt-2.5 pb-1 text-left text-base leading-tight font-extrabold hover:bg-[#ffefbe]"
              data-testid={`sekkeisho-card-${c.id}`}
            >
              <span aria-hidden>{c.icon}</span>
              <span>
                <RubyText text={c.label} />
              </span>
            </button>
          ))}
          {tray.length === 0 && <span className="self-center text-xl">✅</span>}
        </div>
      </div>

      <div
        ref={box}
        className="overflow-hidden rounded-2xl border-2 border-[#9db4cc] bg-white"
        data-hint-target="sekkeisho-hyo"
        data-testid="sekkeisho-hyo"
      >
        <div className="flex flex-wrap items-baseline gap-x-4 bg-[#1d3557] px-3 pt-3 pb-1.5 text-white [&_rt]:text-white">
          <span className="text-xl font-extrabold">
            {HYO.no} <RubyText text={HYO.title} />
          </span>
          <span className="text-sm font-bold">
            <RubyText text={HYO.version} /> {"/"} <RubyText text={fill(HYO.by, { nickname })} />
          </span>
        </div>
        <Row label={HYO.top.label} testid="sekkeisho-top" row="naze">
          <Slot card={on(HYO.top.id)} />
        </Row>
        <div className="hidden grid-cols-[7rem_10.5rem_1fr_1fr] gap-2 border-t-2 border-[#c9d6e3] bg-[#eef4fa] px-3 pt-2.5 pb-1 text-base font-extrabold sm:grid">
          {([HYO.cols.item, HYO.cols.need, HYO.cols.limit, HYO.cols.riyu] as const).map((c) => (
            <span key={c}>
              <RubyText text={c} />
            </span>
          ))}
        </div>
        {HYO_ROWS.map((r) => (
          <HyoRow
            key={r.id}
            row={r}
            memo={memo}
            memoRiyu={riyuSaved(save)}
            bad={fix?.row === r.id}
            done={done}
            card={on(r.id)}
            hasCard={cards.some((c) => c.id === r.id)}
            people={people}
            riyu={riyu[r.id] ?? ""}
            onPeople={(v) => {
              setPeople(v);
              setFix(null);
            }}
            onRiyu={(v) => setRiyu((s) => ({ ...s, [r.id]: v }))}
          />
        ))}
        {HYO.more.some((m) => on(m.id)) && (
          <div className="border-t-2 border-[#c9d6e3]" data-testid="sekkeisho-more">
            <p className="bg-[#eef4fa] px-3 pt-2.5 pb-1 text-base font-extrabold">
              <RubyText text={t("yoyaku.more")} />
            </p>
            {HYO.more
              .filter((m) => on(m.id))
              .map((m) => (
                <Row key={m.id} label={m.label} row={m.id}>
                  <Slot card={on(m.id)} />
                </Row>
              ))}
          </div>
        )}
      </div>
      <p className="text-base leading-[1.9] font-bold">
        <GlossText text={HYO.riyuNote} />
      </p>

      {fix &&
        (fix.who ? (
          <div data-testid="sekkeisho-fix" data-row={fix.row}>
            <ChatMsg msg={{ who: fix.who, lines: [fix.text] }} last />
          </div>
        ) : (
          <Verdict ok={false} text={fix.text} testid="sekkeisho-verdict" />
        ))}

      {!done && (
        <>
          {chat && (
            <div
              className="flex flex-col gap-2 rounded-2xl bg-[#f3ecfa] p-2.5"
              data-testid="sekkeisho-chat"
            >
              {chat.map((m, i) => (
                <ChatMsg key={i} msg={m} last={i === chat.length - 1} />
              ))}
              <TalkInput placeholder={HYO.chat.place} onSend={ask} testid="sekkeisho-ask" />
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {!chat ? (
              <button
                type="button"
                className="btn btn-sub"
                onClick={() => setChat([{ who: HYO.chat.with, lines: HYO.chat.mae }])}
                data-testid="sekkeisho-chat-open"
              >
                <BtnIcon name="chat" /> <RubyText text={HYO.chat.open} />
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={decide}
              data-testid="sekkeisho-decide"
            >
              <BtnIcon name="good" />
              <RubyText text={t("yoyaku.dekita")} />
            </button>
          </div>
          <HintLadder className={HINT_ROW} ladder={HYO.ladder} />
        </>
      )}
      {done && (
        <>
          <Verdict ok text={HYO.ok} testid="sekkeisho-verdict" />
          <Next onClick={onDone} testid="sekkeisho-next" />
        </>
      )}
      <GlossChips texts={[...HYO_ROWS.map((r) => r.label), ...cards.map((c) => c.text)]} />
    </Work>
  );
}

function Slot({ card, empty = HYO.aki }: { card?: Card; empty?: string }) {
  if (card)
    return (
      <span className="text-lg leading-[1.9] font-extrabold text-[#14593a]">
        <GlossText text={card.text} />
      </span>
    );
  return (
    <span className="inline-block rounded-lg border-2 border-dashed border-[#c47a14] bg-[#fff6df] px-2 pt-2 pb-0.5 text-base font-bold text-[#7a4a00]">
      <RubyText text={empty} />
    </span>
  );
}

function Row({
  label,
  row,
  testid,
  children,
}: {
  label: string;
  row: string;
  testid?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#dfe7ef] px-3 pt-2.5 pb-1.5"
      data-row={row}
      data-testid={testid}
    >
      <span className="min-w-28 text-lg leading-[1.8] font-extrabold">
        <GlossText text={label} />
      </span>
      {children}
    </div>
  );
}

function HyoRow({
  row,
  memo,
  memoRiyu,
  bad,
  done,
  card,
  hasCard,
  people,
  riyu,
  onPeople,
  onRiyu,
}: {
  row: SekkeishoRow;
  memo: ReturnType<typeof memoRow>;
  memoRiyu: string;
  bad: boolean;
  done: boolean;
  card?: Card;
  hasCard: boolean;
  people: string;
  riyu: string;
  onPeople: (v: string) => void;
  onRiyu: (v: string) => void;
}) {
  const kimeta = row.limit.kind === "kimeta";
  return (
    <div
      className={`flex flex-col gap-1.5 border-t border-[#dfe7ef] px-3 pt-2.5 pb-2 sm:grid sm:grid-cols-[7rem_10.5rem_1fr_1fr] sm:items-center sm:gap-2 ${bad ? "bg-[#fde8e6]" : kimeta ? "bg-[#f1f8ee]" : ""}`}
      data-row={row.id}
      data-testid={`sekkeisho-row-${row.id}`}
      data-bad={bad}
    >
      <span className="text-lg leading-[1.8] font-extrabold">
        {bad && <span aria-hidden>❌ </span>}
        <GlossText text={kimeta ? memo.item : row.label} />
      </span>
      <span className="text-lg font-extrabold">
        <GlossText
          text={kimeta ? memo.need : t(row.need === "nini" ? "yoyaku.nini" : "yoyaku.hissu")}
        />
      </span>
      <span className="flex items-center gap-2">
        {kimeta ? (
          <span className="text-lg font-bold">
            <GlossText text={memo.limit} />
          </span>
        ) : row.limit.kind === "preset" ? (
          <span className="text-lg font-bold">
            <RubyText text={row.limit.text!} />
          </span>
        ) : row.limit.kind === "number" ? (
          <>
            <input
              className="input !w-20 !py-1 text-center text-lg"
              inputMode="numeric"
              maxLength={3}
              value={people}
              disabled={done}
              aria-label={`${row.label} ${HYO.cols.limit}`}
              onChange={(e) => onPeople(e.target.value)}
              data-testid="sekkeisho-people"
            />
            <span className="text-lg font-bold">
              <RubyText text={row.limit.unit!} />
            </span>
          </>
        ) : (
          <Slot card={card} empty={hasCard ? "?" : (row.limit.nashi ?? HYO.aki)} />
        )}
      </span>
      {kimeta ? (
        <span className="text-base leading-[1.9] font-bold">
          <GlossText text={memoRiyu} />
          <span className="block text-sm text-[#4c6b52]">
            <GlossText text={row.note!} />
          </span>
        </span>
      ) : (
        <input
          className="input !py-1 text-base"
          lang="ja"
          maxLength={40}
          value={riyu}
          disabled={done}
          placeholder={t("yoyaku.niniRiyu")}
          aria-label={`${row.label} ${HYO.cols.riyu}`}
          onChange={(e) => onRiyu(e.target.value)}
          data-testid={`sekkeisho-riyu-${row.id}`}
        />
      )}
    </div>
  );
}

// ── 山本社長に 確かめる ──────────────────────────────────────

function Kakunin({ onDone }: { onDone: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [step, setStep] = useState<"okuru" | "henji" | "kiku" | "ok">("okuru");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [fails, setFails] = useState(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /** 相手の メッセージを 1つずつ 出す。 */
  const add = async (list: Msg[]) => {
    setBusy(true);
    for (const m of list) {
      if (m.who !== "me") await wait(700 + readMs(m.lines[0] ?? "") / 3);
      if (!alive.current) return;
      setMsgs((s) => [...s, m]);
    }
    setBusy(false);
  };
  const send = async (text: string) => {
    const me: Msg = { who: "me", lines: [text] };
    if (step === "okuru") {
      const fix = okuruFix(text);
      logAnswer({
        kind: "write",
        itemId: "sekkeisho:okuru",
        label: KAKUNIN.okuru.lead,
        answer: text,
        result: fix ? "ng" : "ok",
      });
      setNote(fix);
      if (fix) {
        playSfx("ng");
        setFails((n) => n + 1);
        return;
      }
      await add([
        { ...me, attach: KAKUNIN.attach },
        { who: KAKUNIN.with, lines: KAKUNIN.henji },
      ]);
      setFails(0);
      setStep("henji");
      return;
    }
    const r = askOk(text);
    logInput({
      kind: "write",
      itemId: `sekkeisho:kakunin:${r ?? "hoka"}`,
      label: KAKUNIN.kiku.lead,
      answer: text,
    });
    if (r === "ok") {
      // 止められる 前に 自分で 聞けた 学生には、ヘンディさんが 一言
      await add([
        me,
        { who: KAKUNIN.with, lines: KAKUNIN.ok },
        ...(step === "henji" ? [KAKUNIN.jibunDe] : []),
      ]);
      playSfx("ok");
      setStep("ok");
      return;
    }
    setFails((n) => n + 1);
    const b = KAKUNIN.kiku.bonyari;
    await add([me, ...(r === "bonyari" ? [{ who: KAKUNIN.with, lines: b.henji }] : []), b.ato]);
    setStep("kiku");
  };
  const start = async () => {
    logInput({
      kind: "choice",
      itemId: "sekkeisho:kakunin:hajimeru",
      label: KAKUNIN.button,
      answer: KAKUNIN.button,
    });
    await add([KAKUNIN.tomeru]);
    setStep("kiku");
  };

  const lead = step === "okuru" ? KAKUNIN.okuru.lead : step === "kiku" ? KAKUNIN.kiku.lead : null;
  const model = step === "okuru" ? KAKUNIN.okuru.model : KAKUNIN.kiku.model;
  return (
    <Work testid="sekkeisho" mode="kakunin">
      {lead && <Lead icon="💬" text={lead} testid="sekkeisho-lead" />}
      <div className="flex flex-col gap-2" data-testid="sekkeisho-thread" data-busy={busy}>
        {msgs.map((m, i) => (
          <ChatMsg
            key={i}
            msg={m}
            last={i === msgs.length - 1}
            hint={m.who === KAKUNIN.with ? "nmchat-last" : undefined}
          />
        ))}
      </div>
      {step !== "ok" ? (
        <>
          {step === "okuru" && (
            <p className="text-base leading-[1.9] font-bold">
              <RubyText text={t("mail.frame")} />
              {": "}
              <GlossText text={KAKUNIN.okuru.frame} />
            </p>
          )}
          <TalkInput
            placeholder={t("yoyaku.placeOkuru")}
            busy={busy}
            onSend={(text) => void send(text)}
            testid="sekkeisho-say"
          />
          {note && <Verdict ok={false} text={note} testid="sekkeisho-verdict" />}
          {fails >= 3 && (
            <p
              className="cream-box rounded-2xl px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-bold"
              data-testid="sekkeisho-model"
            >
              <RubyText text={t("yoyaku.model")} />
              {": "}
              <GlossText text={model} />
            </p>
          )}
          {step === "henji" && (
            <button
              type="button"
              className="btn btn-primary self-end"
              disabled={busy}
              onClick={() => void start()}
              data-testid="sekkeisho-hajimeru"
            >
              <BtnIcon name="wrench" /> <RubyText text={KAKUNIN.button} />
            </button>
          )}
          {step === "kiku" && <HintLadder className={HINT_ROW} ladder={KAKUNIN.ladder} />}
        </>
      ) : (
        <Next onClick={onDone} testid="sekkeisho-next" />
      )}
      <GlossChips texts={msgs.filter((m) => m.who !== "me").flatMap((m) => m.lines)} />
    </Work>
  );
}

// ── AIに わたす ──────────────────────────────────────

/** AIが 読んだ 物の 一覧（押すと 中が 見える）。 */
function Yonda() {
  const [open, setOpen] = useState<string[]>([]);
  return (
    <div
      className="rounded-2xl border-2 border-[#9dbbe0] bg-[#eef5ff] px-3 py-2"
      data-testid="sekkeisho-yonda"
    >
      <p className="text-lg leading-[1.9] font-extrabold">
        📚 <GlossText text={AI.yonda.title} />
        <span className="ml-2 text-base font-bold">
          <GlossText text={AI.yonda.note} />
        </span>
      </p>
      <ul className="flex flex-col gap-1.5">
        {AI.yonda.items.map((x) => {
          const on = open.includes(x.id);
          return (
            <li key={x.id} className="rounded-xl border-2 border-[#c9d6e3] bg-white">
              <button
                type="button"
                aria-expanded={on}
                className="flex min-h-12 w-full items-center gap-2 px-3 pt-2 pb-1.5 text-left text-lg leading-tight font-extrabold"
                onClick={() => setOpen((s) => (on ? s.filter((id) => id !== x.id) : [...s, x.id]))}
                data-testid={`sekkeisho-yonda-${x.id}`}
              >
                <span aria-hidden>{x.icon}</span>
                <span className="flex-1">
                  <RubyText text={x.label} />
                </span>
                <span aria-hidden>{on ? "▲" : "▼"}</span>
              </button>
              {on && (
                <div className="border-t border-[#dfe7ef] px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-bold">
                  {x.lines.map((l) => (
                    <p key={l}>
                      <GlossText text={l} />
                    </p>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AiWatasu({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<"mae" | "busy" | "done">("mae");
  useEffect(() => {
    if (step !== "busy") return;
    let alive = true;
    void wait(2600).then(() => alive && setStep("done"));
    return () => {
      alive = false;
    };
  }, [step]);
  return (
    <Work testid="sekkeisho" mode="ai">
      <Lead icon="🤖" text={AI.lead} testid="sekkeisho-lead" />
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#9db4cc] bg-white px-3 py-3">
        <span className="text-3xl" aria-hidden>
          📐
        </span>
        <span className="flex-1 text-xl leading-[1.9] font-extrabold">
          <GlossText text={AI.watasu.label} />
        </span>
        <button
          type="button"
          className="btn btn-primary"
          disabled={step !== "mae"}
          onClick={() => {
            playSfx("card");
            setStep("busy");
          }}
          data-testid="sekkeisho-watasu"
        >
          <BtnIcon name="send" /> <RubyText text={AI.watasu.button} />
        </button>
      </div>
      {step !== "mae" && (
        <p
          role="status"
          className={`rounded-2xl border-2 border-[#9dbbe0] bg-[#eef5ff] px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-extrabold ${step === "busy" ? "animate-pulse" : ""}`}
          data-testid="sekkeisho-ai"
          data-step={step}
        >
          🤖 <GlossText text={step === "busy" ? AI.thinking : AI.done.join(" ")} />
        </p>
      )}
      {step === "done" && (
        <>
          <Yonda />
          <Next onClick={onDone} testid="sekkeisho-next" />
        </>
      )}
      <GlossChips texts={[AI.lead, AI.watasu.label]} />
    </Work>
  );
}

function AiKiku({ onDone }: { onDone: () => void }) {
  const K = AI.kiku;
  const [msgs, setMsgs] = useState<Msg[]>([{ who: K.who, lines: K.lines }]);
  const [misses, setMisses] = useState(0);
  const [rei, setRei] = useState(false);
  const [done, setDone] = useState(false);
  const send = (text: string) => {
    const ok = hits(text, K.heard);
    logInput({
      kind: "write",
      itemId: `sekkeisho:ai-kiku:${ok ? "ok" : "hoka"}`,
      label: K.lines.join(" "),
      answer: text,
    });
    const lines = ok ? K.ok : misses === 0 ? K.hoka : K.wakaranai;
    setMsgs((s) => [...s, { who: "me", lines: [text] }, { who: K.who, lines }]);
    setMisses((n) => n + 1);
    if (ok || misses > 0) setDone(true);
  };
  return (
    <Work testid="sekkeisho" mode="ai-kiku">
      <Yonda />
      <div className="flex flex-col gap-2" data-testid="sekkeisho-thread">
        {msgs.map((m, i) => (
          <ChatMsg key={i} msg={m} last={i === msgs.length - 1} />
        ))}
      </div>
      {!done && (
        <>
          <TalkInput placeholder={t("yoyaku.placeKotae")} onSend={send} testid="sekkeisho-say" />
          <button
            type="button"
            className="btn btn-sub self-start"
            aria-expanded={rei}
            onClick={() => setRei((x) => !x)}
            data-testid="sekkeisho-rei"
          >
            <BtnIcon name="eyes" />
            <RubyText text={t("yoyaku.model")} />
          </button>
          {rei && (
            <p className="cream-box rounded-2xl px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-bold">
              <GlossText text={K.rei.join(" ")} />
            </p>
          )}
        </>
      )}
      {/* 答えても、答えなくても 進める */}
      <Next onClick={onDone} testid="sekkeisho-next" />
      <GlossChips texts={msgs.filter((m) => m.who !== "me").flatMap((m) => m.lines)} />
    </Work>
  );
}

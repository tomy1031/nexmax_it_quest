import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { SecurityCheckKind, SecurityMail, ShitsumonField } from "@/content/schema";
import { judgeShitsumon } from "@/lib/ai/shitsumon-decision";
import { BASE_URL } from "@/lib/env";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  inboxDone,
  inboxMails,
  judgePassword,
  judgePromise,
  kindsOf,
  newCode,
  SECURITY,
  SECURITY_MAILS,
  spotAt,
  useSecurity,
  type MailVerdict,
  type PwProblem,
} from "@/lib/security";
import { shitsumonFixOne, type ShitsumonJudgeResult, type ShitsumonStatus } from "@/lib/shitsumon";
import { useGame, useSettings } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { Avatar } from "@/ui/hud/chat-parts";
import { SecurityClickedPractice } from "@/ui/hud/SecurityClickedPractice";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic } from "@/ui/EmojiPic";

/**
 * 情報セキュリティの 研修（台本の panel "security"。docs/design/09_チケットと朝礼.md §14）。
 *   lock:     画面の キーボードで ロックの キーを 押す（Windows ＝ ⊞ ＋ L、Mac ＝ control ＋ command ＋ Q）
 *   inbox:    メール 5通を 本物／怪しいに 分ける。怪しい メールは、怪しい 所を メールの 中で 押して 示す
 *   report:   見つけた メールを NMChat で チームの みんなに 知らせる（欄ごとに 自分で 書く。選択式に しない。
 *             先に ヘンディさんに 声か 書いて 報告する = 台本の panel "talk" sec-hokoku。tomy さん 2026-12-15）
 *   password: NM ポータルの パスワードを 作る（強さの メーター。練習用で 保存しない）
 *   code:     2段階認証の コード（スマホ。3D の 机の スマホにも 同じ コード）
 *   yamada:   架空の 山田さんが すぐ 報告した 記録
 *   promise:  今日の 約束を 1文で 書く
 * 3週目の ステージ security2（docs/design/19_案件の構成.md §4）は、同じ 画面を 中身だけ 変えて 使う:
 *   inbox:security2   全員に 来た メール 1通（差出人の 1字・急がせる 文を 押す）
 *   promise:security2 見つけた あとの 約束を 1文で（答えの 記録に 残す）
 * 判定は どれも キーが 無くても 決まりで 動く（報告と 約束は キーが あれば AI も 見る。決まりの ✕は 変えない）。
 */
export function SecurityPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  switch (mode) {
    case "lock":
      return <LockStep onDone={onDone} />;
    case "inbox":
    case "inbox:security2":
      return <InboxStep mails={inboxMails(mode)} onDone={onDone} />;
    case "report":
      return <ReportStep onDone={onDone} />;
    case "password":
      return <PasswordStep onDone={onDone} />;
    case "code":
      return <CodeStep onDone={onDone} />;
    case "yamada":
      return <YamadaStep onDone={onDone} />;
    case "promise:security2":
      return <PromiseStep later onDone={onDone} />;
    default:
      return <PromiseStep onDone={onDone} />;
  }
}

const MARK: Record<ShitsumonStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const MARK_COLOR: Record<ShitsumonStatus, string> = {
  ok: "text-[#1f7a4d]",
  partial: "text-[#8a5a00]",
  missing: "text-[#b03a2e]",
};

// ── 共通の 枠 ──

function Frame({
  icon,
  title,
  sub,
  testId,
  data,
  wide = true,
  children,
  footer,
}: {
  icon: string;
  title: string;
  sub?: React.ReactNode;
  testId: string;
  data?: Record<string, string>;
  wide?: boolean;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const attrs = Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]));
  return (
    <div
      className={`pop laptop text-ink flex w-full flex-col overflow-hidden ${
        wide
          ? "h-[min(96vh,var(--panel-h),720px)] max-w-6xl"
          : "max-h-[min(96vh,var(--panel-h))] max-w-3xl"
      }`}
      data-testid={testId}
      {...attrs}
    >
      <PanelHead icon={icon} title={title}>
        {sub && <span className="font-bold text-white">{sub}</span>}
      </PanelHead>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      <footer className="low:min-h-0 low:pt-1 low:pb-1.5 flex min-h-16 shrink-0 flex-wrap items-center justify-end gap-3 px-5 pt-2 pb-4">
        {footer}
      </footer>
    </div>
  );
}

/** 判定の 1行（合格・不合格を はっきり 書いて、次に する こと 1つ）。 */
function Verdict({ ok, text, testId }: { ok: boolean; text: string; testId: string }) {
  return (
    <p
      className={`min-w-0 flex-1 text-lg leading-relaxed ${ok ? "say-ok" : "say-ng"}`}
      data-testid={testId}
      data-ok={String(ok)}
      aria-live="polite"
    >
      <GlossText text={text} />
    </p>
  );
}

/** キーの 絵（キーボードの キーの 形）。 */
function KeyCap({ label, small }: { label: string; small?: boolean }) {
  return (
    <kbd
      className={`text-ink inline-grid min-w-[2.4rem] place-items-center rounded-lg border-2 border-b-4 border-[#8c959f] bg-white px-2 font-mono font-extrabold ${
        small ? "py-0 text-sm" : "py-0.5 text-lg"
      }`}
    >
      {label}
    </kbd>
  );
}

/** ロックの キーの 組み合わせ（机の 札・3D の 画面と 同じ）。 */
const LOCK_KEYS = {
  win: { mods: ["win"], key: "L" },
  mac: { mods: ["control", "command"], key: "Q" },
} as const;
const KEY_LABEL: Record<string, string> = {
  win: "⊞",
  ctrl: "Ctrl",
  alt: "Alt",
  shift: "Shift",
  control: "control",
  option: "option",
  command: "⌘ command",
};

function LockCombo({ os, small }: { os: "win" | "mac"; small?: boolean }) {
  const c = LOCK_KEYS[os];
  return (
    <span className="inline-flex items-center gap-1">
      {c.mods.map((m) => (
        <span key={m} className="inline-flex items-center gap-1">
          <KeyCap label={KEY_LABEL[m]!} small={small} />
          <span className="font-extrabold">＋</span>
        </span>
      ))}
      <KeyCap label={c.key} small={small} />
    </span>
  );
}

// ── lock: 画面の キーボードで ロック ──

const LETTER_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const MODS: Record<"win" | "mac", string[]> = {
  win: ["ctrl", "win", "alt"],
  mac: ["control", "option", "command"],
};

function LockStep({ onDone }: { onDone: () => void }) {
  const [os, setOs] = useState<"win" | "mac">("win");
  const [held, setHeld] = useState<string[]>([]);
  const [result, setResult] = useState<{ ok: boolean; key: UiKey } | null>(null);
  const done = result?.ok === true;

  const pressMod = (m: string) => {
    if (done) return;
    setResult(null);
    setHeld((h) => (h.includes(m) ? h.filter((x) => x !== m) : [...h, m]));
  };
  const pressLetter = (k: string) => {
    if (done) return;
    const want = LOCK_KEYS[os];
    const ok =
      k === want.key &&
      held.length === want.mods.length &&
      want.mods.every((m) => held.includes(m));
    if (ok) {
      setResult({ ok: true, key: "sec.lock.ok" });
      playSfx("ok");
      useSecurity.setState({ locked: true });
    } else {
      setResult({ ok: false, key: held.length === 0 ? "sec.lock.noMod" : "sec.lock.wrong" });
      playSfx("ng");
    }
    setHeld([]);
  };
  const switchOs = (o: "win" | "mac") => {
    if (done) return;
    setOs(o);
    setHeld([]);
    setResult(null);
  };

  return (
    <Frame
      icon="🔒"
      title={t("sec.lock.title")}
      testId="sec-lock"
      data={{ done: String(done), os }}
      footer={
        <>
          {result ? (
            <Verdict ok={result.ok} text={t(result.key)} testId="sec-lock-verdict" />
          ) : (
            <p className="min-w-0 flex-1 font-extrabold text-[#6b5a4a]">
              <RubyText text={t("sec.lock.help")} />
            </p>
          )}
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            disabled={!done}
            onClick={onDone}
            data-testid="sec-lock-next"
          >
            <RubyText text={t("hud.next")} />
            <BtnIcon name="next" end />
          </button>
        </>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-5 px-5 pt-4 pb-2 max-md:auto-rows-max max-md:grid-cols-1 max-md:overflow-y-auto">
        {/* 自分の パソコンの 画面（ロックの 前は お客さまの リストが 開いて いる） */}
        <section
          className="relative flex min-h-[260px] flex-col overflow-hidden rounded-[1.6rem] border-[8px] border-[#44525a] bg-[#44525a]"
          data-testid="sec-lock-screen"
          data-locked={String(done)}
        >
          {done ? (
            <div className="grid flex-1 place-items-center bg-[linear-gradient(170deg,#2b8fa3,#7ccbd0_70%,#9ad6b0)] text-white">
              <div className="flex flex-col items-center gap-1">
                <span className="text-5xl font-extrabold">13:00</span>
                <span aria-hidden className="text-4xl">
                  <EmojiPic ch="🔒" />
                </span>
                <span className="text-lg font-extrabold">
                  <RubyText text={t("sec.lock.locked")} />
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col bg-white">
              <p className="bg-[#1f7a4d] px-3 pt-2.5 pb-1 text-base leading-snug font-extrabold text-white">
                <RubyText text={t("sec.lock.file")} />
              </p>
              <table className="w-full text-left text-base">
                <tbody>
                  {(["sec.lock.row1", "sec.lock.row2", "sec.lock.row3"] as const).map((k, i) => (
                    <tr key={k} className={i % 2 ? "bg-[#fdf6e6]" : ""}>
                      <td className="px-3 pt-2 pb-0.5 font-bold">
                        <RubyText text={t(k)} />
                      </td>
                      <td className="px-3 pt-2 pb-0.5 font-mono">
                        06-0000-00{i}
                        {i + 3}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-auto px-3 py-2 text-sm font-extrabold text-[#b03a2e]">
                <RubyText text={t("sec.lock.open")} />
              </p>
            </div>
          )}
        </section>

        <section className="flex min-w-0 flex-col gap-3">
          {/* 机の 札と 同じ 絵 */}
          <div className="cream-box rounded-[1.4rem] p-3">
            <p className="mb-1 font-extrabold">
              <RubyText text={t("sec.lock.sign")} />
            </p>
            <p className="flex flex-wrap items-center gap-2">
              <span className="w-24 font-extrabold">Windows</span>
              <LockCombo os="win" />
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-2">
              <span className="w-24 font-extrabold">Mac</span>
              <LockCombo os="mac" />
            </p>
          </div>
          <div className="flex gap-2" role="tablist">
            {(["win", "mac"] as const).map((o) => (
              <button
                key={o}
                type="button"
                role="tab"
                aria-selected={os === o}
                className="pick-card min-h-11 items-center px-5 py-1 font-extrabold"
                onClick={() => switchOs(o)}
                data-testid={`sec-os-${o}`}
              >
                {o === "win" ? "Windows" : "Mac"}
              </button>
            ))}
          </div>
          {/* 画面の キーボード（左下の キーは 押すと 押したままに なる） */}
          <div
            className="flex flex-col gap-2 self-start rounded-[1.6rem] bg-[#d9cdb4] p-4 shadow-[var(--lift-s)]"
            data-testid="sec-keyboard"
          >
            {LETTER_ROWS.map((row, r) => (
              <div key={row} className="flex gap-1.5" style={{ paddingLeft: `${r * 0.9}rem` }}>
                {[...row].map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="text-ink low:min-h-[2.75rem] h-9 w-9 cursor-pointer rounded-xl bg-[#fffdf6] font-mono font-extrabold shadow-[0_3px_0_#b9a988] hover:bg-[#fff3c4] active:translate-y-0.5 active:shadow-none"
                    onClick={() => pressLetter(k)}
                    data-testid={`sec-key-${k}`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            ))}
            <div className="flex gap-1.5">
              {MODS[os].map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={held.includes(m)}
                  className={`h-9 rounded-md px-3 font-mono font-extrabold shadow ${
                    held.includes(m) ? "text-ink bg-[#ffd23f]" : "text-ink bg-[#c9d1d6]"
                  }`}
                  onClick={() => pressMod(m)}
                  data-testid={`sec-key-${m}`}
                >
                  {KEY_LABEL[m]}
                </button>
              ))}
              <span className="h-9 flex-1 rounded-md bg-[#fbf3e0]" aria-hidden />
            </div>
          </div>
          <p className="text-sm font-bold text-[#6b5a4a]">
            <RubyText text={t("sec.lock.hold")} />
          </p>
        </section>
      </div>
    </Frame>
  );
}

// ── inbox: 怪しい メールを 見分ける ──

type InboxMsg = { ok: boolean; text: string } | null;

function InboxStep({
  mails = SECURITY_MAILS,
  onDone,
}: {
  mails?: readonly SecurityMail[];
  onDone: () => void;
}) {
  const profile = useGame((s) => s.profile);
  const nickname = profile.nickname || profile.name || t("ticket.you");
  const [openId, setOpenId] = useState(mails[0]!.id);
  const [done, setDone] = useState<Record<string, MailVerdict | undefined>>({});
  /** 怪しい メールで 見つけた 点（メールの id → 点）。 */
  const [found, setFound] = useState<Record<string, SecurityCheckKind[]>>({});
  /** 「怪しい」を 押して、怪しい 所を 押して いる メール。 */
  const [marking, setMarking] = useState<string | null>(null);
  const [hoverLink, setHoverLink] = useState(false);
  const [msg, setMsg] = useState<InboxMsg>(null);
  /** 怪しい 所を 見つけた ときの 虫めがねの ぴかっ（メールの 所。少しで 消える）。 */
  const [flash, setFlash] = useState<{ part: string; n: number } | null>(null);
  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 900);
    return () => window.clearTimeout(id);
  }, [flash]);
  const mail = mails.find((m) => m.id === openId)!;
  const all = inboxDone(done, mails);
  // 見分ける 点の 一覧は、この 受信箱の 怪しい メールに ある 点だけ（今の 受信箱は 4つ 全部）
  // 3週目の 受信箱（今の 受信箱で ない とき）は 本番: 何を 見るかを 先に 言わない。見つけた 点だけ 右に 出す
  const later = mails !== SECURITY_MAILS;
  const checks = SECURITY.inbox.checks.filter((c) =>
    later
      ? (found[openId] ?? []).includes(c.id)
      : mails.some((m) => m.spots.some((sp) => sp.kind === c.id)),
  );
  const left = mail.fake ? kindsOf(mail).filter((k) => !(found[mail.id] ?? []).includes(k)) : [];
  const isMarking = marking === mail.id && !done[mail.id];

  const open = (id: string) => {
    setOpenId(id);
    setHoverLink(false);
    setMsg(null);
  };

  const sayOk = (text: string) => {
    setMsg({ ok: true, text });
    playSfx("ok");
  };
  const sayNg = (text: string) => {
    setMsg({ ok: false, text });
    playSfx("ng");
  };

  const judgeSafe = () => {
    if (mail.fake) sayNg(mail.safeWrong ?? t("sec.mail.wrong"));
    else {
      setDone((d) => ({ ...d, [mail.id]: "safe" }));
      sayOk(t("sec.mail.safeOk"));
    }
  };
  const judgeFake = () => {
    if (!mail.fake) {
      sayNg(mail.realNote ?? t("sec.mail.wrong"));
      return;
    }
    setMarking(mail.id);
    setMsg({ ok: true, text: t("sec.mail.markStart", { n: kindsOf(mail).length }) });
    playSfx("pi");
  };

  /** メールの 所を 押した。 */
  const pressPart = (part: string) => {
    if (done[mail.id]) return;
    if (!isMarking) {
      // 調べる 前に リンクや 添付を 押した: 押さない ことを 教える（不正解の 音は 出さない）
      if (part === "link") setMsg({ ok: false, text: t("sec.mail.noClick") });
      else if (part === "attach") setMsg({ ok: false, text: t("sec.mail.noOpen") });
      return;
    }
    const spot = spotAt(mail, part);
    // 怪しい 所で ない リンク・添付は、押さない ことを 教える（3週目の メールの リンク。今の 受信箱の 怪しい メールには 無い）
    if (!spot && (part === "link" || part === "attach")) {
      setMsg({ ok: false, text: t(part === "link" ? "sec.mail.noClick" : "sec.mail.noOpen") });
      return;
    }
    if (!spot) {
      sayNg(t(later ? "sec2.mail.notSpot" : "sec.mail.notSpot"));
      return;
    }
    const have = found[mail.id] ?? [];
    if (have.includes(spot.kind)) {
      setMsg({ ok: true, text: spot.note });
      return;
    }
    const next = [...have, spot.kind];
    setFound((f) => ({ ...f, [mail.id]: next }));
    setFlash((f) => ({ part, n: (f?.n ?? 0) + 1 }));
    if (kindsOf(mail).every((k) => next.includes(k))) {
      setDone((d) => ({ ...d, [mail.id]: "fake" }));
      setMarking(null);
      sayOk(`${spot.note} ${t(later ? "sec2.mail.fakeOk" : "sec.mail.fakeOk")}`);
    } else
      sayOk(`${spot.note} ${t("sec.mail.markLeft", { n: kindsOf(mail).length - next.length })}`);
  };

  const partCls = (part: string) => {
    const spot = mail.fake ? spotAt(mail, part) : null;
    const hit = spot && (found[mail.id] ?? []).includes(spot.kind) && spot;
    return `rounded-md px-1 transition ${
      hit
        ? "bg-[#fdecea] outline outline-2 outline-[#d1242f]"
        : isMarking
          ? "cursor-pointer hover:bg-[#fff3c4] hover:outline hover:outline-2 hover:outline-[#e0a100]"
          : ""
    }`;
  };
  const pp = (part: string) => ({
    part,
    cls: partCls(part),
    marking: isMarking,
    onPress: pressPart,
    flash: flash?.part === part ? flash.n : 0,
  });

  const doneCount = mails.filter((m) => done[m.id] === (m.fake ? "fake" : "safe")).length;
  // 見つけた 怪しい メールの メーター（虫めがねが 1つずつ 色に なる）
  const fakes = mails.filter((m) => m.fake);
  const fakeFound = fakes.filter((m) => done[m.id] === "fake").length;
  const vars = { nickname };

  return (
    <Frame
      icon="✉️"
      title={t("sec.mail.title")}
      sub={<span className="font-mono text-sm">{SECURITY.inbox.owner}</span>}
      testId="sec-inbox"
      data={{ done: String(all) }}
      footer={
        <>
          {msg ? (
            <Verdict ok={msg.ok} text={msg.text} testId="sec-mail-verdict" />
          ) : (
            <p className="min-w-48 flex-1 font-extrabold text-[#6b5a4a]">
              <RubyText text={t("sec.mail.help")} />
            </p>
          )}
          <span
            className="flex shrink-0 items-center gap-0.5"
            data-testid="sec-fake-meter"
            data-found={fakeFound}
            aria-label={`${fakeFound} / ${fakes.length}`}
          >
            {fakes.map((m, i) => (
              <img
                key={m.id}
                src={`${BASE_URL}img/ui/flow/magnifier.webp`}
                alt=""
                className={`h-8 w-8 transition ${i < fakeFound ? "pop" : "opacity-30 grayscale"}`}
              />
            ))}
          </span>
          <span className="shrink-0 font-extrabold" data-testid="sec-inbox-count">
            <RubyText text={t("sec.mail.count", { n: doneCount, all: mails.length })} />
          </span>
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            disabled={!all}
            onClick={onDone}
            data-testid="sec-inbox-next"
          >
            <RubyText text={t("hud.next")} />
            <BtnIcon name="next" end />
          </button>
        </>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,14rem)] max-md:auto-rows-max max-md:grid-cols-1 max-md:overflow-y-auto">
        {/* 受信トレイ */}
        <ul className="flex min-h-0 flex-col gap-2 overflow-y-auto px-3 pt-3 pb-2">
          {mails.map((m) => {
            const v = done[m.id];
            return (
              <li key={m.id}>
                <button
                  type="button"
                  className="pick-card w-full flex-col items-start gap-0.5 px-3 pt-2.5 text-left"
                  data-on={String(m.id === openId)}
                  onClick={() => open(m.id)}
                  data-testid={`sec-mail-item-${m.id}`}
                  data-verdict={v ?? ""}
                >
                  <span className="flex w-full items-center gap-1 text-sm">
                    <span className="min-w-0 flex-1 truncate font-extrabold">
                      <RubyText text={m.fromName} />
                    </span>
                    <span className="font-mono text-sm font-bold text-[#6b5a4a]">{m.time}</span>
                  </span>
                  <span className="line-clamp-1 text-sm font-bold">
                    <RubyText text={m.subject} />
                  </span>
                  {v && (
                    <span
                      className={`rounded-full px-2 text-sm font-extrabold text-white ${
                        v === "fake" ? "bg-[#b03a2e]" : "bg-[#1f7a4d]"
                      }`}
                    >
                      <RubyText
                        text={v === "fake" ? t("sec.mail.tagFake") : t("sec.mail.tagSafe")}
                      />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          <li className="px-2 py-1.5">
            <GlossChips texts={mails.map((m) => m.subject)} />
          </li>
        </ul>

        {/* 読む 所（怪しい 所を 押す） */}
        <article
          className={`paper-card relative my-3 flex min-h-0 flex-col overflow-y-auto px-5 pt-4 pb-12 ${
            isMarking ? "bg-[#fff8dc]!" : ""
          }`}
          data-testid="sec-mail-read"
          data-marking={String(isMarking)}
        >
          {/* 3段の ヒント（はばの ある 読む 所の 上に 置く。右の 列は せまくて 💡 と 知らせが 重なる） */}
          {!all && <HintLadder ladder={SECURITY.inbox.ladder} className="mb-2 items-start" />}
          <MailPart {...pp("subject")}>
            <h3 className="text-xl leading-[2.1] font-extrabold">
              <RubyText text={mail.subject} />
            </h3>
          </MailPart>
          <MailPart {...pp("from")} hintTarget="sec-from">
            <p className="flex flex-wrap items-baseline gap-x-2 text-base leading-[2]">
              <span className="font-extrabold text-[#6b5a4a]">
                <RubyText text={t("sec.mail.from")} />
              </span>
              <span className="font-extrabold">
                <RubyText text={mail.fromName} />
              </span>
              <span className="font-mono font-bold" data-testid="sec-mail-address">
                &lt;{mail.address}&gt;
              </span>
              <span className="ml-auto font-mono text-sm text-[#6b5a4a]">{mail.time}</span>
            </p>
          </MailPart>
          <hr className="my-2 border-t-2 border-dotted border-[#e8d9b8]" />
          {mail.body.map((line, i) => (
            <MailPart key={i} {...pp(`body-${i}`)}>
              <p className="text-lg leading-[2.1] font-bold">
                <GlossText text={fill(line, vars)} />
              </p>
            </MailPart>
          ))}
          {mail.link && (
            <MailPart {...pp("link")}>
              <span
                className="inline-block cursor-pointer py-1 font-mono text-base font-bold break-all text-[#1d7a86] underline"
                onMouseEnter={() => setHoverLink(true)}
                onMouseLeave={() => setHoverLink(false)}
                onFocus={() => setHoverLink(true)}
                onBlur={() => setHoverLink(false)}
                tabIndex={0}
                data-testid="sec-link"
              >
                {mail.link.text}
              </span>
            </MailPart>
          )}
          {mail.attach && (
            <MailPart {...pp("attach")}>
              <span className="cream-box mt-2 inline-flex items-center gap-2 rounded-[1.4rem] px-3 py-1 font-bold">
                <span aria-hidden>
                  <EmojiPic ch="📎" />
                </span>
                <span className="font-mono">{mail.attach.name}</span>
                <span className="text-sm text-[#6b5a4a]">{mail.attach.size}</span>
              </span>
            </MailPart>
          )}
          {/* リンクに マウスを のせると、本当の 行き先が 下に 出る（ブラウザと 同じ） */}
          {mail.link && hoverLink && (
            <p
              className="absolute bottom-0 left-0 max-w-full truncate rounded-tr-2xl bg-[#5c463a] px-3 pt-2 pb-1 font-mono text-sm leading-snug font-bold text-white"
              data-testid="sec-status"
            >
              <RubyText text={t("sec.mail.goes")} /> {mail.link.href}
            </p>
          )}
        </article>

        {/* 見分ける 点と、決める ボタン */}
        <aside className="flex min-h-0 flex-col gap-2 px-3 pt-3 pb-1">
          <p className="text-lg leading-snug font-black">
            <RubyText text={t(later ? "sec2.mail.checks" : "sec.mail.checks")} />
          </p>
          <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-2">
            {checks.map((c, i) => {
              const got = (found[mail.id] ?? []).includes(c.id);
              return (
                <li
                  key={c.id}
                  className={`paper-card px-3 pt-2.5 pb-1.5 ${got ? "border-[#e0705c]! bg-[#ffe9e4]!" : ""}`}
                  data-testid={`sec-found-${c.id}`}
                  data-found={String(got)}
                >
                  <p className="text-sm font-extrabold">
                    {i + 1}. <RubyText text={c.title} /> {got && "✔"}
                  </p>
                  <p className="text-sm leading-[1.9] font-bold text-[#6b5a4a]">
                    <RubyText text={c.text} />
                  </p>
                </li>
              );
            })}
          </ol>
          <div className="flex shrink-0 flex-col gap-2.5">
            {isMarking ? (
              <p
                className="rounded-2xl bg-[#ffe9a8] px-3 pt-2.5 pb-1.5 text-base leading-snug font-extrabold"
                data-testid="sec-mark-left"
              >
                <RubyText text={t("sec.mail.markLeft", { n: left.length })} />
              </p>
            ) : (
              !done[mail.id] && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary min-h-12 text-lg"
                    onClick={judgeSafe}
                    data-testid="sec-safe"
                  >
                    ✓ <RubyText text={t("sec.mail.safe")} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-coral min-h-12 text-lg"
                    onClick={judgeFake}
                    data-testid="sec-fake"
                  >
                    <EmojiPic ch="⚠" /> <RubyText text={t("sec.mail.fake")} />
                  </button>
                </>
              )
            )}
          </div>
        </aside>
      </div>
    </Frame>
  );
}

/** メールの 押せる 所（怪しい 所を 押す ときは ボタンに なる）。 */
function MailPart({
  part,
  cls,
  marking,
  onPress,
  flash,
  hintTarget,
  children,
}: {
  part: string;
  cls: string;
  marking: boolean;
  onPress: (part: string) => void;
  /** 0 で なければ、虫めがねが ぴかっと 出る（数が 変わる たびに 出直す）。 */
  flash: number;
  /** 3段の ヒントの 2段目で 光らせる 名前（data-hint-target）。 */
  hintTarget?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role={marking ? "button" : undefined}
      tabIndex={marking ? 0 : undefined}
      className={`relative ${cls}`}
      data-hint-target={hintTarget}
      onClick={() => onPress(part)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && marking) onPress(part);
      }}
      data-testid={`sec-part-${part}`}
    >
      {/* ボタンに なったら 作り直す（中の ことばを 押せる 形に するかは、出た ときに 決まる） */}
      <Fragment key={String(marking)}>{children}</Fragment>
      {flash > 0 && (
        <img
          key={flash}
          src={`${BASE_URL}img/ui/flow/magnifier.webp`}
          alt=""
          className="sec-pika pointer-events-none absolute -top-3 -right-1 h-12 w-12"
          data-testid="sec-pika"
        />
      )}
    </div>
  );
}

// ── report: ヘンディさんに 報告を 書く ──

type WritePhase = "write" | "checking" | "checked" | "passed";

function ReportStep({ onDone }: { onDone: () => void }) {
  const { fields, reply, context, time } = SECURITY.report;
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.id, ""])),
  );
  const [phase, setPhase] = useState<WritePhase>("write");
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [sent, setSent] = useState<Record<string, string> | null>(null);
  const [replyShown, setReplyShown] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const nickname = useGame((s) => s.profile.nickname || s.profile.name) || t("ticket.you");
  const hendy = t("speaker.hendy");
  const fakes = SECURITY_MAILS.filter((m) => m.fake);
  const address = fakes[0]!.address;

  const check = async () => {
    setPhase("checking");
    const res = await judgeShitsumon(useSettings.getState().geminiKey, context, fields, texts);
    setResult(res);
    if (res.passed) {
      setSent(texts);
      setPhase("passed");
      playSfx("ok");
      timer.current = window.setTimeout(() => setReplyShown(true), 1100);
    } else {
      setPhase("checked");
      playSfx("ng");
    }
  };
  const edit = (id: string, v: string) => {
    setTexts((p) => ({ ...p, [id]: v }));
    if (phase === "checked") setPhase("write");
  };
  const copy = () => {
    setCopied(true);
    void navigator.clipboard?.writeText(address).catch(() => undefined);
  };
  const paste = (id: string) =>
    edit(id, `${(texts[id] ?? "").replace(/\s+$/, "")}${texts[id] ? " " : ""}${address}`);

  const shown = phase === "checked" || phase === "passed";
  const fix = phase === "checked" && result ? shitsumonFixOne(result, fields) : null;
  const fixText = fix ? (fix.item.impolite ? t("shitsumon.politeFix") : fix.item.fix) : null;

  if (practiceOpen) {
    return (
      <Frame
        icon="💬"
        title={t("sec.clicked.title")}
        testId="sec-clicked-frame"
        wide={false}
        footer={
          <>
            <button
              type="button"
              className="btn btn-sub min-h-11 px-3 text-base sm:px-6"
              onClick={() => setPracticeOpen(false)}
              data-testid="sec-clicked-back"
            >
              <BtnIcon name="back" />
              <RubyText text={t("sec.clicked.back")} />
            </button>
            <button
              type="button"
              className="btn btn-primary min-h-11 px-3 text-base whitespace-nowrap sm:px-6"
              onClick={onDone}
              data-testid="sec-clicked-next"
            >
              <RubyText text={t("hud.next")} />
              <BtnIcon name="next" end />
            </button>
          </>
        }
      >
        <SecurityClickedPractice />
      </Frame>
    );
  }

  return (
    <Frame
      icon="💬"
      title={t("sec.report.title")}
      testId="sec-report"
      data={{ phase }}
      footer={
        <>
          <div className="min-w-0 flex-1">
            {phase === "checking" && (
              <p className="font-extrabold">
                <RubyText text={t("mail.checking")} />
              </p>
            )}
            {shown && result && (
              <div className="flex flex-col">
                <p className="font-extrabold">
                  <span
                    className={`inline-block text-lg ${result.passed ? "say-ok" : "say-ng"}`}
                    data-testid="sec-report-verdict"
                    data-ok={String(result.passed)}
                  >
                    <RubyText text={result.passed ? t("shitsumon.pass") : t("shitsumon.fail")} />
                  </span>{" "}
                  <span hidden data-testid="sec-report-source" data-source={result.source} />
                </p>
                {fixText && (
                  <p className="font-extrabold" data-testid="sec-report-fix">
                    <RubyText text={t("mail.fixLabel")} />
                    {"："}
                    <GlossText text={fixText} />
                  </p>
                )}
              </div>
            )}
          </div>
          {phase === "passed" ? (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              disabled={!replyShown}
              onClick={onDone}
              data-testid="sec-report-next"
            >
              <RubyText text={t("hud.next")} />
              <BtnIcon name="next" end />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              disabled={phase === "checking" || !Object.values(texts).some((v) => v.trim())}
              onClick={() => void check()}
              data-testid="sec-report-send"
            >
              <BtnIcon name="send" />
              <RubyText text={t("shitsumon.send")} />
            </button>
          )}
        </>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] max-md:auto-rows-max max-md:grid-cols-1 max-md:overflow-y-auto">
        {/* 見つけた 怪しい メール（開かない。アドレスだけ コピー できる） */}
        <section className="flex min-h-0 flex-col gap-3 overflow-y-auto px-4 pt-3 pb-3">
          <p className="text-lg leading-snug font-black">
            <RubyText text={t("sec.report.found")} />
          </p>
          {fakes.map((m) => (
            <div
              key={m.id}
              className="paper-card px-4 pt-3 pb-2"
              data-testid={`sec-report-mail-${m.id}`}
            >
              <p className="text-sm font-extrabold text-[#b03a2e]">
                <EmojiPic ch="⚠" /> <RubyText text={m.subject} />
              </p>
              <p className="font-mono text-sm font-bold break-all">{m.address}</p>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-sub self-start"
            onClick={copy}
            data-testid="sec-copy"
          >
            <BtnIcon name={copied ? "good" : "copy"} />
            <RubyText text={copied ? t("sec.report.copied") : t("sec.report.copy")} />
          </button>
          <p className="text-sm leading-[1.9] font-bold text-[#6b5a4a]">
            <RubyText text={t("sec.report.hint")} />
          </p>
        </section>

        {/* NMChat の チームの チャンネル（ヘンディさんに 報告した あと、メンバーに 知らせる） */}
        <section className="paper-card mt-3 mr-4 mb-1 flex min-h-0 flex-col overflow-hidden bg-[#fbf3e0]!">
          <header className="flex items-center gap-2 bg-[#1f7a72] px-4 py-2 text-white">
            <span className="font-extrabold" data-testid="sec-report-channel">
              {t("sec.report.channel")}
            </span>
            <span className="ml-auto text-sm font-bold">NMChat</span>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3">
            {sent && (
              <ChatMsg who="me" name={nickname} time={time} testId="sec-report-sent">
                {fields.map(
                  (f) =>
                    (sent[f.id] ?? "").trim() && (
                      <p key={f.id} className="text-lg leading-[2] font-bold">
                        <GlossText text={sent[f.id]!.trim()} />
                      </p>
                    ),
                )}
              </ChatMsg>
            )}
            {sent && !replyShown && (
              <p className="text-cocoa mb-2 text-sm font-bold">
                <RubyText text={t("shitsumon.typing", { who: hendy })} />
              </p>
            )}
            {replyShown && (
              <ChatMsg who="hendy" name={hendy} time={time} testId="sec-report-reply">
                {reply.map((l, i) => (
                  <p key={i} className="text-lg leading-[2] font-bold">
                    <GlossText text={l} />
                  </p>
                ))}
              </ChatMsg>
            )}
          </div>
          {phase !== "passed" && (
            <div className="mx-3 mb-3 max-h-[75%] shrink-0 overflow-y-auto rounded-[1.4rem] bg-white px-4 pt-3 pb-2 shadow-[var(--lift-s)]">
              {fields.map((f) => (
                <WriteRow
                  key={f.id}
                  field={f}
                  value={texts[f.id] ?? ""}
                  onChange={(v) => edit(f.id, v)}
                  status={shown ? result?.items[f.id]?.status : undefined}
                  paste={f.id === "sashidashi" ? () => paste(f.id) : undefined}
                  pasteOn={copied}
                />
              ))}
            </div>
          )}
        </section>
      </div>
      {replyShown && (
        <div className="mx-3 mb-3 flex shrink-0 flex-wrap items-center gap-2 rounded-[1.4rem] bg-white px-4 pt-3 pb-2 shadow-[var(--lift-s)]">
          <button
            type="button"
            className="btn btn-sub"
            onClick={() => setPracticeOpen(true)}
            data-testid="sec-clicked-open"
          >
            <BtnIcon name="play" />
            <RubyText text={t("sec.clicked.open")} />
          </button>
          <span className="font-bold">
            <RubyText text={t("sec.clicked.optional")} />
          </span>
        </div>
      )}
    </Frame>
  );
}

function ChatMsg({
  who,
  name,
  time,
  testId,
  children,
}: {
  who: string;
  name: string;
  time: string;
  testId?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex gap-3" data-testid={testId}>
      {who === "yamada" ? (
        <span className="paper-card grid h-11 w-11 shrink-0 place-items-center bg-[#7a6656] text-lg font-extrabold text-white">
          <RubyText text={t("sec.yamada.initial")} />
        </span>
      ) : (
        <Avatar who={who} />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <span className="font-extrabold">
            <RubyText text={name} />
          </span>
          <span className="text-cocoa/70 text-sm font-bold">{time}</span>
        </p>
        <div
          className={`inline-block max-w-full rounded-2xl rounded-tl-sm px-4 pt-1.5 shadow-[var(--lift-s)] ${who === "me" ? "bg-[#d3f0df]" : "bg-white"}`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function WriteRow({
  field,
  value,
  onChange,
  status,
  paste,
  pasteOn,
  multiline,
}: {
  field: ShitsumonField;
  value: string;
  onChange: (v: string) => void;
  status?: ShitsumonStatus;
  paste?: () => void;
  pasteOn?: boolean;
  multiline?: boolean;
}) {
  const Input = multiline ? "textarea" : "input";
  return (
    <div className="flex items-start gap-2 py-1">
      <span className="w-[6.5rem] shrink-0 pt-1.5 text-sm font-extrabold text-[#17697a]">
        <GlossText text={field.label} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-start gap-1">
          <Input
            className="input w-full !bg-white !py-1"
            maxLength={200}
            rows={multiline ? 2 : undefined}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            data-testid={`sec-input-${field.id}`}
          />
          {paste && (
            <button
              type="button"
              className="btn btn-sub shrink-0 !px-2 !py-1 text-sm"
              disabled={!pasteOn}
              onClick={paste}
              data-testid={`sec-paste-${field.id}`}
            >
              <BtnIcon name="copy" />
              <RubyText text={t("shitsumon.paste")} />
            </button>
          )}
        </span>
        <span className="text-sm leading-[1.9] font-bold text-[#6b5a4a]">
          <RubyText text={t("mail.frame")} />
          {"："}
          <RubyText text={field.frame} />
        </span>
      </span>
      <span
        className={`w-8 shrink-0 pt-1 text-center font-extrabold ${status ? MARK_COLOR[status] : ""}`}
        data-testid={`sec-item-${field.id}`}
        data-status={status ?? ""}
      >
        {status && <span className="text-2xl">{MARK[status]}</span>}
      </span>
    </div>
  );
}

// ── password: パスワードを 作る（練習用。保存しない） ──

const PW_FIX: Record<PwProblem, UiKey> = {
  empty: "sec.pw.fixEmpty",
  bad: "sec.pw.fixBad",
  repeat: "sec.pw.fixRepeat",
  short: "sec.pw.fixShort",
  kinds: "sec.pw.fixKinds",
};
const LEVEL: { key: UiKey; color: string }[] = [
  { key: "sec.pw.level0", color: "#d1242f" },
  { key: "sec.pw.level1", color: "#e0a100" },
  { key: "sec.pw.level2", color: "#1f9b6c" },
  { key: "sec.pw.level3", color: "#1f7a4d" },
];

function PasswordStep({ onDone }: { onDone: () => void }) {
  const { service, user, min } = SECURITY.password;
  // 打った パスワードは この 画面の 中だけ（保存しない・送らない・ログに 出さない）
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [unique, setUnique] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [done, setDone] = useState(false);
  const nick = useGame((s) => s.profile.nickname);
  const extra = useMemo(() => (/^[A-Za-z]+$/.test(nick ?? "") ? [nick!] : []), [nick]);
  const res = judgePassword(pw, min, extra);
  const kinds = [res.lower, res.upper, res.digit, res.symbol].filter(Boolean).length;
  const level = pw ? LEVEL[res.level]! : null;

  const submit = () => {
    if (!res.passed) {
      setMsg({
        ok: false,
        text: `${t("sec.pw.fail")} ${t(PW_FIX[res.problem!], { n: min, word: res.bad ?? "" })}`,
      });
      playSfx("ng");
      return;
    }
    if (again !== pw) {
      setMsg({ ok: false, text: `${t("sec.pw.fail")} ${t("sec.pw.fixAgain")}` });
      playSfx("ng");
      return;
    }
    if (!unique) {
      setMsg({ ok: false, text: `${t("sec.pw.fail")} ${t("sec.pw.fixUnique")}` });
      playSfx("ng");
      return;
    }
    setMsg({ ok: true, text: t("sec.pw.ok") });
    setDone(true);
    setPw("");
    setAgain("");
    playSfx("ok");
    // スマホに 2段階認証の コードが 届く（3D の 机の スマホにも 出る）
    useSecurity.setState({ code: newCode() });
  };

  const rules: { ok: boolean; key: UiKey }[] = [
    { ok: res.length >= min, key: "sec.pw.ruleLen" },
    { ok: kinds >= 3, key: "sec.pw.ruleKinds" },
    { ok: pw.length > 0 && !res.bad && res.problem !== "repeat", key: "sec.pw.ruleBad" },
  ];

  return (
    <Frame
      icon="🔑"
      title={t("sec.pw.title", { service })}
      testId="sec-pw"
      data={{ done: String(done) }}
      wide={false}
      footer={
        <>
          {msg ? (
            <Verdict ok={msg.ok} text={msg.text} testId="sec-pw-verdict" />
          ) : (
            <p className="min-w-0 flex-1 text-sm font-extrabold text-[#6b5a4a]">
              <RubyText text={t("sec.pw.practice")} />
            </p>
          )}
          {done ? (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              onClick={onDone}
              data-testid="sec-pw-next"
            >
              <RubyText text={t("hud.next")} />
              <BtnIcon name="next" end />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              disabled={!pw}
              onClick={submit}
              data-testid="sec-pw-submit"
            >
              <RubyText text={t("sec.pw.submit")} />
            </button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3 px-5 pt-4 pb-2">
        <p
          className="lead-band rounded-2xl px-4 pt-3 pb-1.5 leading-snug font-extrabold"
          data-testid="sec-pw-practice"
        >
          <EmojiPic ch="⚠" /> <RubyText text={t("sec.pw.practice")} />
        </p>
        <label className="flex items-center gap-3">
          <span className="w-36 shrink-0 font-extrabold">
            <RubyText text={t("sec.pw.user")} />
          </span>
          <span className="font-mono font-bold">{user}</span>
        </label>
        {!done && (
          <>
            <label className="flex items-center gap-3">
              <span className="w-36 shrink-0 font-extrabold">
                <RubyText text={t("sec.pw.new")} />
              </span>
              <input
                className="input min-w-0 flex-1 font-mono"
                type={show ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                value={pw}
                onChange={(e) => {
                  setPw(e.target.value);
                  setMsg(null);
                }}
                data-testid="sec-pw-input"
              />
              <button
                type="button"
                className="btn btn-sub shrink-0 !px-3"
                onClick={() => setShow((s) => !s)}
                data-testid="sec-pw-show"
              >
                <RubyText text={show ? t("sec.pw.hide") : t("sec.pw.show")} />
              </button>
            </label>
            {/* 強さの メーター */}
            <div
              className="flex items-center gap-3"
              data-testid="sec-pw-meter"
              data-level={pw ? String(res.level) : ""}
            >
              <span className="w-36 shrink-0 font-extrabold">
                <RubyText text={t("sec.pw.meter")} />
              </span>
              <span className="grid flex-1 grid-cols-4 gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className="h-4 rounded-full"
                    style={{ background: level && i <= res.level ? level.color : "#ecdfc4" }}
                  />
                ))}
              </span>
              <span
                className="w-28 shrink-0 font-extrabold"
                style={{ color: level?.color ?? "#6b5a4a" }}
              >
                {level && <RubyText text={t(level.key)} />}
              </span>
            </div>
            <ul className="cream-box flex flex-col gap-0.5 rounded-[1.4rem] px-3 py-2">
              {rules.map((r) => (
                <li
                  key={r.key}
                  className={`font-bold ${r.ok ? "text-[#1f7a4d]" : "text-[#6b5a4a]"}`}
                  data-testid={`sec-pw-rule-${r.key.split(".").pop()}`}
                  data-ok={String(r.ok)}
                >
                  {r.ok ? "✔" : t("nittei.bullet")} <RubyText text={t(r.key, { n: min })} />
                </li>
              ))}
            </ul>
            <label className="flex items-center gap-3">
              <span className="w-36 shrink-0 font-extrabold">
                <RubyText text={t("sec.pw.again")} />
              </span>
              <input
                className="input min-w-0 flex-1 font-mono"
                type={show ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                value={again}
                onChange={(e) => {
                  setAgain(e.target.value);
                  setMsg(null);
                }}
                data-testid="sec-pw-again"
              />
            </label>
            <label className="flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                className="h-6 w-6 accent-[#2aa06a]"
                checked={unique}
                onChange={(e) => {
                  setUnique(e.target.checked);
                  setMsg(null);
                }}
                data-testid="sec-pw-unique"
              />
              <RubyText text={t("sec.pw.unique")} />
            </label>
          </>
        )}
        {done && (
          <p className="say-ok text-center text-lg">
            <RubyText text={t("sec.pw.sentCode")} />
          </p>
        )}
      </div>
    </Frame>
  );
}

// ── code: 2段階認証 ──

function CodeStep({ onDone }: { onDone: () => void }) {
  const code = useSecurity((s) => s.code);
  const [value, setValue] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; key: UiKey } | null>(null);
  const done = msg?.ok === true;
  // 途中から 始めた ときは コードが まだ 無いので、ここで 届く
  useEffect(() => {
    if (!useSecurity.getState().code) useSecurity.setState({ code: newCode() });
  }, []);

  const submit = () => {
    if (value.replace(/\s/g, "") === code) {
      setMsg({ ok: true, key: "sec.code.ok" });
      playSfx("ok");
    } else {
      setMsg({ ok: false, key: "sec.code.wrong" });
      playSfx("ng");
    }
  };

  return (
    <Frame
      icon="📱"
      title={t("sec.code.title")}
      testId="sec-code"
      data={{ done: String(done) }}
      wide={false}
      footer={
        <>
          {msg ? (
            <Verdict ok={msg.ok} text={t(msg.key)} testId="sec-code-verdict" />
          ) : (
            <p className="min-w-0 flex-1 font-extrabold text-[#6b5a4a]">
              <RubyText text={t("sec.code.help")} />
            </p>
          )}
          {done ? (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              onClick={onDone}
              data-testid="sec-code-next"
            >
              <RubyText text={t("hud.next")} />
              <BtnIcon name="next" end />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              disabled={value.length < 6}
              onClick={submit}
              data-testid="sec-code-submit"
            >
              <RubyText text={t("sec.code.submit")} />
            </button>
          )}
        </>
      }
    >
      <div className="flex items-center justify-center gap-8 p-5">
        <div className="flex flex-col gap-2">
          <p className="font-extrabold">
            <RubyText text={t("sec.code.label")} />
          </p>
          <input
            className="input w-56! text-center font-mono text-3xl tracking-[0.3em]"
            inputMode="numeric"
            maxLength={6}
            value={value}
            disabled={done}
            onChange={(e) => {
              setValue(e.target.value.replace(/[^0-9]/g, ""));
              setMsg(null);
            }}
            data-testid="sec-code-input"
          />
        </div>
        {/* スマホ（机の 上の スマホと 同じ コード） */}
        <div
          className="phone-body flex h-80 w-48 flex-col items-center gap-1 px-3 pt-10"
          data-testid="sec-code-phone"
        >
          <p className="rounded-2xl bg-white px-3 pt-3 pb-1.5 text-center text-sm leading-snug font-extrabold shadow-[var(--lift-s)]">
            <RubyText text={t("sec.code.sms", { service: SECURITY.password.service })} />
          </p>
          <p
            className="mt-3 font-mono text-3xl font-extrabold tracking-widest text-[#17697a]"
            data-testid="sec-code-value"
          >
            {code}
          </p>
          <p className="mt-2 text-center text-sm leading-[1.8] font-bold text-[#4b3a2e]">
            <RubyText text={t("sec.code.never")} />
          </p>
        </div>
      </div>
    </Frame>
  );
}

// ── yamada: 架空の 山田さんが すぐ 報告した 記録 ──

function YamadaStep({ onDone }: { onDone: () => void }) {
  const { log, steps } = SECURITY.yamada;
  const name = (who: "yamada" | "hendy") =>
    who === "hendy" ? t("speaker.hendy") : t("sec.yamada.name");
  return (
    <Frame
      icon="⏱️"
      title={t("sec.yamada.title")}
      testId="sec-yamada"
      wide={false}
      footer={
        <>
          <p className="say-ok min-w-0 flex-1 text-lg">
            <RubyText text={t("sec.yamada.point")} />
          </p>
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            onClick={onDone}
            data-testid="sec-yamada-next"
          >
            <RubyText text={t("hud.next")} />
            <BtnIcon name="next" end />
          </button>
        </>
      }
    >
      <ol className="flex items-stretch gap-2 px-5 pt-4 pb-1">
        {steps.map((s, i) => (
          <li key={s.time} className="flex flex-1 items-center gap-2">
            <span
              className={`flex-1 rounded-[1.4rem] px-3 pt-2 pb-2 text-center text-lg leading-snug shadow-[var(--lift-s)] ${i === 1 ? "bg-[#1f7a4d] text-white" : "bg-white"}`}
            >
              <span className="block font-mono font-extrabold">{s.time}</span>
              <span className="font-extrabold">
                <RubyText text={s.text} />
              </span>
            </span>
            {i < steps.length - 1 && (
              <span aria-hidden className="text-xl font-extrabold">
                →
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="px-5 pt-4" data-testid="sec-yamada-log">
        {log.map((l, i) => (
          <ChatMsg key={i} who={l.who} name={name(l.who)} time={l.time}>
            <p className="text-lg leading-[2] font-bold">
              <GlossText text={l.text} />
            </p>
          </ChatMsg>
        ))}
      </div>
    </Frame>
  );
}

// ── promise: 今日の 約束を 1文で ──

/** later = 3週目の security2（約束の 中身と 案内が ちがう。書いた 文を 答えの 記録に 残す）。 */
function PromiseStep({ later = false, onDone }: { later?: boolean; onDone: () => void }) {
  const second = later ? SECURITY.security2?.promise : undefined;
  const { field, context } = second ?? SECURITY.promise;
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<WritePhase>("write");
  const [res, setRes] = useState<{
    status: ShitsumonStatus;
    fix: string | null;
    source: "ai" | "rule";
  } | null>(null);

  const check = async () => {
    setPhase("checking");
    const rule = judgePromise(text, field);
    let out: { status: ShitsumonStatus; fix: string | null; source: "ai" | "rule" };
    if (rule.status === "missing")
      out = {
        status: "missing",
        fix: rule.many ? t("sec.promise.one") : rule.impolite ? t("shitsumon.politeFix") : rule.fix,
        source: "rule",
      };
    else {
      const ai = await judgeShitsumon(useSettings.getState().geminiKey, context, [field], {
        [field.id]: text,
      });
      const item = ai.items[field.id]!;
      out = { status: item.status, fix: item.fix, source: ai.source };
    }
    setRes(out);
    if (second)
      logAnswer({
        kind: "write",
        itemId: "security2:promise",
        label: t("sec.promise.title"),
        answer: text,
        result: out.status === "missing" ? "ng" : "ok",
        judge: out.source,
      });
    if (out.status !== "missing") {
      setPhase("passed");
      playSfx("ok");
    } else {
      setPhase("checked");
      playSfx("ng");
    }
  };

  const passed = phase === "passed";
  return (
    <Frame
      icon="✍️"
      title={t("sec.promise.title")}
      testId="sec-promise"
      data={{ phase }}
      wide={false}
      footer={
        <>
          <div className="min-w-0 flex-1">
            {phase === "checking" && (
              <p className="font-extrabold">
                <RubyText text={t("mail.checking")} />
              </p>
            )}
            {res && phase !== "checking" && phase !== "write" && (
              <>
                <p className="font-extrabold">
                  <span
                    className={`inline-block text-lg ${passed ? "say-ok" : "say-ng"}`}
                    data-testid="sec-promise-verdict"
                    data-ok={String(passed)}
                  >
                    <RubyText text={passed ? t("sec.promise.pass") : t("shitsumon.fail")} />
                  </span>
                </p>
                {res.fix && (
                  <p className="font-extrabold" data-testid="sec-promise-fix">
                    <RubyText text={t("mail.fixLabel")} />
                    {"："}
                    <GlossText text={res.fix} />
                  </p>
                )}
              </>
            )}
          </div>
          {passed ? (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              onClick={onDone}
              data-testid="sec-promise-next"
            >
              <RubyText text={t("hud.next")} />
              <BtnIcon name="next" end />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              disabled={phase === "checking" || !text.trim()}
              onClick={() => void check()}
              data-testid="sec-promise-send"
            >
              <BtnIcon name="good" />
              <RubyText text={t("sec.promise.send")} />
            </button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3 px-5 pt-4 pb-2">
        <p className="text-lg leading-[2] font-extrabold">
          <RubyText text={second ? second.help : t("sec.promise.help")} />
        </p>
        <ul className="cream-box grid grid-cols-2 gap-1 rounded-[1.4rem] px-3 py-2 text-sm font-bold">
          {(second
            ? second.hints
            : (
                [
                  "sec.promise.h1",
                  "sec.promise.h2",
                  "sec.promise.h3",
                  "sec.promise.h4",
                  "sec.promise.h5",
                  "sec.promise.h6",
                ] as const
              ).map((k) => t(k))
          ).map((h) => (
            <li key={h}>
              {t("nittei.bullet")}
              <RubyText text={h} />
            </li>
          ))}
        </ul>
        <WriteRow
          field={field}
          value={text}
          onChange={(v) => {
            setText(v);
            if (phase === "checked") setPhase("write");
          }}
          status={res && phase !== "write" && phase !== "checking" ? res.status : undefined}
          multiline
        />
        {passed && (
          <ChatMsg who="hendy" name={t("speaker.hendy")} time="17:30" testId="sec-promise-reply">
            <p className="text-lg leading-[2] font-bold">
              <GlossText text={t("sec.promise.reply")} />
            </p>
          </ChatMsg>
        )}
      </div>
    </Frame>
  );
}

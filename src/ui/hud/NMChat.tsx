import { useEffect, useRef, useState } from "react";
import chatJson from "@content/nmchat.json";
import type { ChatFile } from "@/content/schema";
import { stopSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { usePlay } from "@/stages/play-store";
import { dateJa, fill, t, type UiKey } from "@/lib/t";
import { gameDate } from "@/lib/season";
import { questEvents } from "@/stages/events";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { useAvatarPortrait } from "@/ui/use-photo";
import { RenrakuPostBox } from "@/ui/hud/RenrakuPost";
import { renrakuItem, useRenraku } from "@/lib/renraku";
import { useIssueNotices } from "@/lib/issue-notices";

const CHAT = chatJson as ChatFile;
const BASE = import.meta.env.BASE_URL;

/**
 * NMChat（Slack のような会社のチャット。企画メモ）。
 * mode="onboarding" のときは、読む チャンネル（channel。無ければ #onboarding）を開くまで「とじる」を出さない（読まずに先へ進まない）。
 * 仕事の チャンネルは、その ステージに 入ってから 出す（先の 話を 見せない）。
 * post（content/renraku.json の id。台本の mode「post:<id>」）が ある ときは、その チャンネルを 開いて、
 * 下に 自分で 書く 欄を 出す。送って 合格すると、自分の 文・メンバーの 返事・リアクションが 出て「とじる」が 出る
 * （docs/design/19_案件の構成.md §3）。
 */
export function NMChat({
  mode,
  onDone,
  channel: mustChannel = "onboarding",
  post,
}: {
  mode: "onboarding" | "view";
  onDone: () => void;
  channel?: string;
  post?: string;
}) {
  const postItem = post ? renrakuItem(post).post : null;
  const must = postItem?.channel ?? mustChannel;
  const [channel, setChannel] = useState<string | null>(mode === "view" || postItem ? must : null);
  /** 送った 文（合格の あと）と、出て きた 返事の 数・リアクションが 出たか。 */
  const [sent, setSent] = useState<string[] | null>(null);
  const [shownReplies, setShownReplies] = useState(0);
  const [reacted, setReacted] = useState(false);
  useEffect(() => () => stopSpeak(), [channel]);
  const stage2 = useGame((s) => Boolean(s.stages.stage2));
  const stage3 = useGame((s) => Boolean(s.stages.stage3));
  const shogai = useGame((s) => Boolean(s.stages.shogai));
  const card = useGame((s) => Boolean(s.stages.card));
  const youken = useGame((s) => Boolean(s.stages.youken));
  const idoRelease = useGame((s) => Boolean(s.stages["ido-release"]));
  const stageId = usePlay((s) => s.stageId);
  const sectionId = usePlay((s) => s.sectionId);
  const channels = CHAT.channels.filter((c) => {
    if (c.id === "tester-project") return stage2 || stageId === "stage2" || must === c.id;
    if (c.id === "aoba-project") return stage3 || stageId === "stage3" || must === c.id;
    // 本番の エラー（docs/design/09 §8）の 山本社長からの 連絡は、その ステージに 入ってから 出す
    if (c.id === "aoba-support") return shogai || stageId === "shogai" || must === c.id;
    // SES の 現場からの 連絡（カードが ない！。docs/design/19_案件の構成.md §13）は、その ステージに 入ってから 出す
    if (c.id === "ses-neon") return card || stageId === "card" || must === c.id;
    // 受託 %client% の 案件の 連絡（docs/design/19_案件の構成.md §18）は、要件定義の ステージに 入ってから 出す
    if (c.id === "mg-project") return youken || stageId === "youken" || must === c.id;
    // IDOの 連絡（docs/design/19_案件の構成.md §27）は、リリースの あとの ステージに 入ってから 出す
    if (c.id === "ido-project") return idoRelease || stageId === "ido-release" || must === c.id;
    return true;
  });
  const [moreBelow, setMoreBelow] = useState<boolean | null>(null);
  const issueNotices = useIssueNotices((s) => s.items);
  const nickname = useGame((s) => s.profile.nickname);
  const [read, setRead] = useState(mode === "view");
  const scroller = useRef<HTMLDivElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusMessage = useRef(false);
  const isNightFocus =
    mode === "onboarding" && channel === "onboarding" && sectionId === "s00-yoru";
  const isMorningFocus =
    mode === "onboarding" && channel === "onboarding" && sectionId === "s02-nmchat";

  useEffect(() => {
    if (focusMessage.current) {
      heading.current?.focus();
      focusMessage.current = false;
    }
    const el = scroller.current;
    if (!el) return;
    if (isNightFocus) {
      // 前夜は 21:00 の開始時間・15分前メッセージが見えるように下へ合わせる
      el.scrollTo({ top: el.scrollHeight, behavior: "instant" as ScrollBehavior });
    } else if (isMorningFocus) {
      // 翌朝は「入社式のお知らせ」の先頭へ合わせる
      el.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [channel, isNightFocus, isMorningFocus]);
  // 送った あと、返事を 1つずつ 出し、最後に リアクションを 付けて「とじる」を 出す
  useEffect(() => {
    if (!sent || !postItem || !post) return;
    const fast = new URLSearchParams(window.location.search).get("fast") === "1";
    const gap = fast ? 250 : 1200;
    const n = postItem.replies.length;
    const timers = postItem.replies.map((_, i) =>
      window.setTimeout(() => setShownReplies(i + 1), gap * (i + 1)),
    );
    timers.push(
      window.setTimeout(
        () => {
          setReacted(true);
          setRead(true);
          questEvents.emit(`renraku:posted-${post}`);
        },
        gap * (n + 1),
      ),
    );
    return () => timers.forEach((x) => window.clearTimeout(x));
  }, [sent, postItem, post]);
  // 新しい 文が 出たら、下まで 動かす
  useEffect(() => {
    const el = scroller.current;
    if (el && sent) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [sent, shownReplies, reacted]);
  const current = channels.find((c) => c.id === channel);
  const mustName = channels.find((c) => c.id === must)?.name ?? must;
  const showReadHint = mode === "onboarding" && !postItem && !read;
  const vars = { nickname, date: dateJa(gameDate()) };

  const open = (id: string) => {
    setChannel(id);
    setMoreBelow(null);
    if (id === must && !postItem) {
      setRead(true);
      questEvents.emit(`nmchat:read-${id}`);
    }
  };

  return (
    <div
      className="text-ink flex h-[min(84dvh,var(--panel-h),700px)] w-full flex-col overflow-hidden rounded-[28px] border-[3px] border-[#e6d2ae] bg-[#fffef8] shadow-[0_18px_44px_rgba(74,52,38,0.2)] sm:flex-row"
      data-testid="nmchat"
    >
      {/* 見本準拠の パステルティール左サイドバー */}
      <aside className="flex min-h-0 shrink-0 flex-col gap-1 bg-[linear-gradient(180deg,#427d86_0%,#30636f_100%)] p-2 text-white shadow-[inset_-1px_0_0_rgba(255,255,255,0.28)] sm:w-60 sm:gap-1.5 sm:p-3.5">
        <div className="flex items-center justify-between sm:mb-1 sm:border-b sm:border-white/25 sm:pb-2.5">
          <p className="flex items-center gap-2 text-lg font-black tracking-wide [text-shadow:0_1px_2px_rgba(20,76,84,0.28)]">
            <img
              src={`${BASE}img/ui/menu-chat.webp`}
              alt=""
              className="h-7 w-7 object-contain drop-shadow-xs"
            />
            <RubyText text={t("chat.title")} />
          </p>
          <span
            aria-hidden
            className="grid h-7 w-7 place-items-center rounded-lg bg-white/20 text-sm font-bold"
          >
            ✎
          </span>
        </div>
        <p className="hidden px-2 pt-1 text-xs font-extrabold tracking-wider text-white/90 sm:block">
          <RubyText text={t("chat.channels")} />
        </p>
        <nav
          className="pretty-scroll flex gap-2 overflow-x-auto px-1 py-1 sm:min-h-0 sm:flex-col sm:gap-1.5 sm:overflow-x-hidden sm:overflow-y-auto"
          aria-label={t("chat.channels")}
        >
          {channels.map((c) => {
            const unread = (mode === "onboarding" || postItem) && c.id === must && !read;
            const active = channel === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => open(c.id)}
                aria-current={active ? "true" : undefined}
                className={`flex min-h-11 shrink-0 items-center justify-between gap-1.5 rounded-2xl px-3 py-2 text-left text-sm font-extrabold text-white transition sm:text-base ${
                  active
                    ? "bg-white/30 shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] ring-1 ring-white/55"
                    : "hover:bg-white/16"
                } ${unread ? "ring-2 ring-[#ffe37a]" : ""}`}
                data-testid={`channel-${c.id}`}
              >
                <span className="truncate [text-shadow:0_1px_1px_rgba(18,74,82,0.25)]">
                  # {c.name}
                </span>
                {unread && (
                  <span className="shrink-0 rounded-full bg-[#a63249] px-2.5 py-0.5 text-xs font-extrabold text-white shadow-xs">
                    <RubyText text={t("chat.unread")} />
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>
      <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#fffef9]">
        {mode === "view" && issueNotices.length > 0 && (
          <ul
            className="flex shrink-0 flex-col gap-1 border-b-2 border-[#efdba1] bg-[#fff7db] px-3 py-2 sm:px-5"
            data-testid="nmchat-issue-notice"
          >
            {issueNotices.map((n) => (
              <li
                key={n.id}
                className="flex flex-wrap items-center gap-2 font-extrabold text-[#61431c]"
              >
                <span aria-hidden>🔔</span>
                <span className="min-w-0 break-words" role="status">
                  <RubyText
                    text={t("chat.issueNotice", {
                      no: n.no,
                      who: t(`speaker.${n.who}` as UiKey),
                    })}
                  />
                </span>
              </li>
            ))}
            <button
              type="button"
              onClick={() => useIssueNotices.getState().clear()}
              className="min-h-11 self-start rounded-xl bg-[#285c66] px-4 py-2 text-sm text-white hover:bg-[#1f4750]"
              data-testid="nmchat-issue-notice-read"
            >
              <RubyText text={t("chat.issueNoticeRead")} />
            </button>
          </ul>
        )}
        {showReadHint && (
          <div
            className={`flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-[#fff7db] px-3 py-2 text-center font-extrabold text-[#61431c] sm:px-5 ${current ? "border-b-2 border-[#efdba1]" : "flex-1 content-center"}`}
            data-testid="nmchat-read-hint"
          >
            <p className="min-w-0 break-words" role="status">
              <GlossText text={t("chat.readHint", { channel: mustName })} />
            </p>
            <button
              type="button"
              onClick={() => {
                focusMessage.current = true;
                open(must);
              }}
              className="min-h-11 rounded-xl bg-[#285c66] px-4 py-2 text-sm text-white hover:bg-[#1f4750]"
              data-testid="nmchat-open-required"
            >
              <RubyText text={t("chat.openRequired")} />
            </button>
          </div>
        )}
        {current ? (
          <>
            <header className="flex items-center justify-between gap-3 border-b-2 border-[#f0e3ca] bg-[linear-gradient(90deg,#f5fcfd,#fffaf0)] px-3 py-2 sm:px-5 sm:py-3.5">
              <div className="min-w-0">
                <h3
                  ref={heading}
                  tabIndex={-1}
                  className="flex items-center gap-2 text-base font-extrabold text-[#2e6c78] sm:text-lg"
                >
                  <span aria-hidden className="text-xl">
                    💬
                  </span>
                  <span>
                    <RubyText text={t("chat.title")} /> — #{current.name}
                  </span>
                </h3>
                <p className="text-cocoa truncate text-sm font-bold">
                  <RubyText text={fill(current.topic, vars)} />
                </p>
              </div>
            </header>
            {/* 文が多いときは、この中だけが動く。下につづきがあるときは「▼」を出す */}
            <div
              key={current.id}
              className="pretty-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#fffef9] px-3 pt-3 pb-6 sm:px-5 sm:pt-4"
              onScroll={(e) => {
                const el = e.currentTarget;
                setMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 8);
              }}
              ref={(el) => {
                scroller.current = el;
                if (el && moreBelow === null) setMoreBelow(el.scrollHeight > el.clientHeight + 8);
              }}
            >
              {current.messages.map((m, i) => {
                const isMe = m.from === "me";
                const filledLines = m.lines.map((l) => fill(l, vars));
                const fullText = filledLines.join(" ");
                const isNoticeMsg = current.id === "onboarding" && m.time === "18:30";
                const isNightMsg = current.id === "onboarding" && m.time === "21:00";
                const focused = (isNightFocus && isNightMsg) || (isMorningFocus && isNoticeMsg);
                const tonedDown = (isNightFocus && isNoticeMsg) || (isMorningFocus && isNightMsg);
                return (
                  <div
                    key={i}
                    className={`mb-4 flex items-start gap-3 transition-opacity ${isMe ? "flex-row-reverse" : ""} ${tonedDown ? "opacity-45" : ""}`}
                    data-focused={focused ? "true" : undefined}
                    data-toned-down={tonedDown ? "true" : undefined}
                  >
                    <Avatar who={m.from} />
                    <div
                      className={`max-w-[84%] min-w-0 rounded-[22px] px-4 py-2.5 shadow-[0_2px_8px_rgba(74,52,38,0.06)] ${
                        isMe
                          ? "rounded-tr-md border border-[#bce9e4] bg-[#dcf7f3]"
                          : focused
                            ? "rounded-tl-md border-2 border-[#235d6e] bg-[#fffdf7] shadow-[0_4px_14px_rgba(35,93,110,0.16)]"
                            : "rounded-tl-md border border-[#ecdcc0] bg-[#f7efe0]"
                      }`}
                    >
                      <div className="mb-0.5 flex items-center justify-between gap-2">
                        <p className="flex items-baseline gap-2">
                          <span className="text-sm font-extrabold text-[#2e6c78]">
                            <RubyText text={chatName(m.from)} />
                          </span>
                          <span className="text-cocoa/65 text-xs font-bold">{m.time}</span>
                        </p>
                        <SpeakButton
                          text={fullText}
                          who={m.from}
                          variant="icon"
                          testid={`nmchat-speak-${i}`}
                        />
                      </div>
                      {filledLines.map((l, j) => {
                        const is15MinLine = isNightFocus && isNightMsg && j === 1;
                        const isNoticeHeading = isMorningFocus && isNoticeMsg && j === 1;
                        const mutedInFocusedNight = isNightFocus && isNightMsg && !is15MinLine;
                        // お知らせの 大事な こと（■ の 行: 日時・場所・駅・服・定期券）は 色を つける
                        const isKeyPoint = isNoticeMsg && l.startsWith("■");
                        return (
                          <p
                            key={j}
                            data-testid={
                              is15MinLine
                                ? "nmchat-important-line"
                                : isNoticeHeading
                                  ? "nmchat-focus-notice"
                                  : undefined
                            }
                            className={`leading-[2.05] break-words ${
                              is15MinLine
                                ? "my-1.5 rounded-xl border-2 border-[#d9534f] bg-[#fff1ee] px-3 py-1 text-lg font-black text-[#9b1c1c] sm:text-xl"
                                : isNoticeHeading
                                  ? "my-1 inline-block rounded-lg bg-[#e6f4f7] px-2.5 py-0.5 text-lg font-black text-[#174b57] sm:text-xl"
                                  : isKeyPoint
                                    ? "my-1 rounded-lg border-l-4 border-[#e0892b] bg-[#fff1d6] px-2.5 text-base font-extrabold text-[#8a3b0c] sm:text-lg"
                                    : mutedInFocusedNight
                                      ? "text-cocoa/75 text-base font-medium sm:text-lg"
                                      : "text-base font-medium sm:text-lg"
                            }`}
                          >
                            <GlossText text={l} />
                          </p>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {postItem && current.id === postItem.channel && sent && (
                <PostedThread
                  lines={sent}
                  time={postItem.time}
                  name={nickname || t("ticket.you")}
                  replies={postItem.replies.slice(0, shownReplies)}
                  reactions={reacted ? postItem.reactions : []}
                  typing={
                    shownReplies < postItem.replies.length
                      ? postItem.replies[shownReplies]!.who
                      : null
                  }
                />
              )}
            </div>
            {moreBelow && (
              <div className="pointer-events-none relative -mt-10 h-10 bg-gradient-to-t from-[#fffef9] to-transparent text-center text-xl leading-10 text-[#39b59a]">
                ▼
              </div>
            )}
          </>
        ) : null}
        {postItem && post && !sent && current?.id === postItem.channel && (
          <RenrakuPostBox
            id={post}
            channelName={current.name}
            onSent={(lines) => {
              setSent(lines);
              useRenraku.setState((s) => ({ posted: { ...s.posted, [post]: lines } }));
            }}
          />
        )}
        {read && (
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t-2 border-[#f0e3ca] bg-[#fcf6e8] px-3 py-2 sm:px-5 sm:py-3">
            <span className="text-sm font-extrabold text-[#176348]">
              {postItem ? (
                <span data-testid="renraku-post-done">
                  <RubyText text={t("renraku.post.sent")} />
                </span>
              ) : (
                mode === "onboarding" && <RubyText text={t("chat.readDone")} />
              )}
            </span>
            <button
              type="button"
              className="btn btn-primary min-h-11 shrink-0 rounded-full px-6 py-2"
              onClick={onDone}
              data-testid="nmchat-close"
            >
              <RubyText text={t("hud.close")} />
            </button>
          </footer>
        )}
      </section>
    </div>
  );
}

/** 話す 人の 名前（ヘンディさん・山本社長・山田さん・田中さん・奥田さん・りささん・松井社長・木村さん。ほかは ネクマックス）。 */
const NAMED = new Set([
  "hendy",
  "yamamoto",
  "yamada",
  "tanaka",
  "okuda",
  "risa",
  "matsui",
  "kimura",
  "ogawa",
]);
function chatName(from: string): string {
  if (NAMED.has(from)) return t(`speaker.${from}` as UiKey);
  return t("speaker.nexmax");
}
/** 顔の 絵が まだ 無い 人は、名前の 1字の 札（奥田さん・りささん・木村さん）。 */
const INITIAL: Record<string, { key: UiKey; bg: string }> = {
  okuda: { key: "renraku.initial.okuda", bg: "#2E4034" },
  risa: { key: "renraku.initial.risa", bg: "#c4577a" },
  kimura: { key: "renraku.initial.kimura", bg: "#3f5a8a" },
  ogawa: { key: "renraku.initial.ogawa", bg: "#7a4a8a" },
};
const PORTRAIT: Record<string, string> = {
  hendy: "hendy.webp",
  yamamoto: "yamamoto.webp",
  matsui: "matsui-3d.webp",
};

export function Avatar({ who, small = false }: { who: string; small?: boolean }) {
  // 自分の アイコンは アバターの 顔の 絵（写真は 使わない。tomy さん 2026-12-15）
  const face = useAvatarPortrait();
  const me = who === "me";
  const size = small ? "h-6 w-6 rounded-md text-xs" : "h-11 w-11 rounded-xl text-lg";
  const initial = INITIAL[who];
  if (initial)
    return (
      <span
        className={`${size} grid shrink-0 place-items-center border border-[#e6d4b3] font-extrabold text-white`}
        style={{ background: initial.bg }}
        aria-hidden
      >
        {t(initial.key)}
      </span>
    );
  const src = PORTRAIT[who]
    ? `${BASE}img/people/${PORTRAIT[who]}`
    : me
      ? (face ?? `${BASE}img/nexmax/hello.webp`)
      : `${BASE}img/nexmax/guide.webp`;
  return (
    <img
      src={src}
      alt=""
      className={`${size} shrink-0 border border-[#e6d4b3] object-cover ${
        me ? "bg-[#fde8f0]" : "bg-[#e9f7ef]"
      }`}
    />
  );
}

/** 送った 自分の 文と、メンバーの 返事・リアクション（NMChat の 吹き出しと 同じ 見た目）。 */
function PostedThread({
  lines,
  time,
  name,
  replies,
  reactions,
  typing,
}: {
  lines: string[];
  time: string;
  name: string;
  replies: { who: string; time: string; text: string }[];
  reactions: { emoji: string; who: string[] }[];
  typing: string | null;
}) {
  return (
    <>
      <div className="mb-4 flex flex-row-reverse items-start gap-3" data-testid="renraku-post-mine">
        <Avatar who="me" />
        <div className="flex max-w-[84%] min-w-0 flex-col items-end">
          <div className="w-full rounded-[22px] rounded-tr-md border border-[#bce9e4] bg-[#dcf7f3] px-4 py-2.5 shadow-[0_2px_8px_rgba(74,52,38,0.06)]">
            <p className="mb-0.5 flex items-baseline gap-2">
              <span className="text-sm font-extrabold text-[#2e6c78]">
                <RubyText text={name} />
              </span>
              <span className="text-cocoa/65 text-xs font-bold">{time}</span>
            </p>
            {lines.map((l, j) => (
              <p key={j} className="text-lg leading-[2.05] font-medium break-words">
                <GlossText text={l} />
              </p>
            ))}
          </div>
          {reactions.length > 0 && (
            <div
              className="pop mt-1 flex flex-wrap justify-end gap-1.5"
              data-testid="renraku-reactions"
            >
              {reactions.map((r) => (
                <span
                  key={r.emoji}
                  className="inline-flex items-center gap-1 rounded-full border border-[#bce9e4] bg-white px-2 py-0.5 text-sm font-extrabold text-[#2e6c78] shadow-xs"
                >
                  <span aria-hidden className="text-base">
                    {r.emoji}
                  </span>
                  {r.who.length}
                  <span className="flex -space-x-1.5">
                    {r.who.map((w) => (
                      <Avatar key={w} who={w} small />
                    ))}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      {replies.map((m, i) => (
        <div key={i} className="pop mb-4 flex items-start gap-3" data-testid="renraku-post-reply">
          <Avatar who={m.who} />
          <div className="max-w-[84%] min-w-0 rounded-[22px] rounded-tl-md border border-[#ecdcc0] bg-[#f7efe0] px-4 py-2.5 shadow-[0_2px_8px_rgba(74,52,38,0.06)]">
            <div className="mb-0.5 flex items-center justify-between gap-2">
              <p className="flex items-baseline gap-2">
                <span className="text-sm font-extrabold text-[#2e6c78]">
                  <RubyText text={chatName(m.who)} />
                </span>
                <span className="text-cocoa/65 text-xs font-bold">{m.time}</span>
              </p>
              <SpeakButton text={m.text} who={m.who} variant="icon" />
            </div>
            <p className="text-lg leading-[2.05] font-medium break-words">
              <GlossText text={m.text} />
            </p>
          </div>
        </div>
      ))}
      {typing && (
        <p className="text-cocoa mb-2 text-sm font-bold">
          <RubyText text={t("shitsumon.typing", { who: chatName(typing) })} />
        </p>
      )}
    </>
  );
}

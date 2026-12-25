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
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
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
      // メニューの 中では、外の わくが もう あるので、ふちと かげを 付けない
      className={`text-ink flex w-full max-w-full min-w-0 flex-col overflow-hidden rounded-[var(--r-card)] sm:flex-row ${mode === "view" ? "h-[min(calc(84dvh-4.5rem),640px)] bg-[#fffef9]" : "h-[min(84dvh,var(--panel-h),700px)] border-4 border-white bg-[var(--paper)] shadow-[var(--lift)]"}`}
      data-testid="nmchat"
    >
      {/* 左の 部屋の 列（明るい ミント。いまの 部屋だけ 濃い 札） */}
      <aside className="flex min-h-0 min-w-0 shrink-0 flex-col gap-1 p-2 text-[#17545f] [background:radial-gradient(rgb(255_255_255/0.55)_2px,transparent_2.6px)_0_0/22px_22px,#cfeae4] sm:w-60 sm:gap-1.5 sm:p-3.5">
        <div className="flex items-center justify-between sm:mb-1 sm:pb-2.5">
          <p className="flex items-center gap-2 text-lg font-black tracking-wide">
            <img
              src={`${BASE}img/ui/menu-chat.webp`}
              alt=""
              className="h-7 w-7 object-contain drop-shadow-xs"
            />
            <RubyText text={t("chat.title")} />
          </p>
          <span
            aria-hidden
            className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-lg"
          >
            <EmojiPic ch="✏️" />
          </span>
        </div>
        <p className="hidden px-2 pt-1 text-xs font-extrabold tracking-wider text-[#17545f] sm:block">
          <RubyText text={t("chat.channels")} />
        </p>
        {/* せまい 画面: 部屋が 少ない 間は 折って 全部 見せる。多い ときは 横に 動かす */}
        <nav
          className={`pretty-scroll flex gap-1.5 px-1 py-1 sm:min-h-0 sm:flex-col sm:flex-nowrap sm:gap-1.5 sm:overflow-x-hidden sm:overflow-y-auto ${channels.length <= 4 ? "flex-wrap" : "overflow-x-auto"}`}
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
                className={`flex min-h-11 shrink-0 items-center justify-between gap-1.5 rounded-full px-3 py-2 text-left text-sm font-extrabold transition sm:px-3.5 sm:text-[1.0625rem] ${
                  active
                    ? "bg-[var(--c-teal)] text-white shadow-[0_3px_0_rgb(20_84_94/0.35)]"
                    : "bg-white/55 hover:bg-white"
                } ${unread ? "outline-3 outline-[#f2c14e]" : ""}`}
                data-testid={`channel-${c.id}`}
              >
                <span className="truncate"># {c.name}</span>
                {unread && (
                  <span className="tag tag-coral shrink-0">
                    <RubyText text={t("chat.unread")} />
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>
      <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[#fffef9]">
        {mode === "view" && issueNotices.length > 0 && (
          <ul
            className="flex shrink-0 flex-col gap-1 bg-[#fff0bd] px-3 py-2 sm:px-5"
            data-testid="nmchat-issue-notice"
          >
            {issueNotices.map((n) => (
              <li
                key={n.id}
                className="flex flex-wrap items-center gap-2 font-extrabold text-[#61431c]"
              >
                <span aria-hidden>
                  <EmojiPic ch="🔔" />
                </span>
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
              className="btn btn-sky min-h-11 self-start px-5 pt-2 pb-1.5 text-sm"
              data-testid="nmchat-issue-notice-read"
            >
              <RubyText text={t("chat.issueNoticeRead")} />
            </button>
          </ul>
        )}
        {showReadHint && (
          // 部屋を まだ 開いて いない ときは、右の 面の まん中に、ネクマックスの 案内を 大きく 出す
          <div
            className={
              current
                ? "flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-[#fff0bd] px-3 py-2 text-center text-lg font-extrabold text-[#61431c] sm:px-5"
                : `flex min-h-0 flex-1 flex-col items-center justify-center gap-5 p-4 text-xl font-extrabold sm:text-2xl ${ROOM_BG}`
            }
            data-testid="nmchat-read-hint"
          >
            {current ? (
              <p className="min-w-0 break-words" role="status">
                <GlossText text={t("chat.readHint", { channel: mustName })} />
              </p>
            ) : (
              <NexmaxSays role="status">
                <GlossText text={t("chat.readHint", { channel: mustName })} />
              </NexmaxSays>
            )}
            <button
              type="button"
              onClick={() => {
                focusMessage.current = true;
                open(must);
              }}
              className={`btn btn-sky ${current ? "min-h-11 px-5 pt-2 pb-1.5 text-base" : "min-h-14 px-8 pt-3 pb-2 text-xl"}`}
              data-testid="nmchat-open-required"
            >
              <RubyText text={t("chat.openRequired")} />
            </button>
          </div>
        )}
        {current ? (
          <>
            <header className="flex items-center justify-between gap-3 bg-[var(--paper)] px-3 py-2 shadow-[0_3px_10px_rgb(84_66_130/0.08)] sm:px-5 sm:py-2.5">
              <div className="min-w-0">
                <h3
                  ref={heading}
                  tabIndex={-1}
                  className="flex items-center gap-2 text-lg font-black text-[#1a6b76] sm:text-2xl"
                >
                  <span aria-hidden className="text-3xl leading-none">
                    <EmojiPic ch="💬" />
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
              className="pretty-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#fffef9] px-3 pt-3 pb-14 sm:px-5 sm:pt-4"
              onScroll={(e) => {
                const el = e.currentTarget;
                setMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 8);
              }}
              ref={(el) => {
                scroller.current = el;
                if (el && moreBelow === null) setMoreBelow(el.scrollHeight > el.clientHeight + 8);
              }}
            >
              {/* まだ 話が 無い 部屋は、まん中に ネクマックスの 案内を 出す（空の 面に しない） */}
              {current.messages.length === 0 && !postItem && (
                <div className="grid h-full place-items-center text-lg font-extrabold">
                  <NexmaxSays>
                    <RubyText text={t("chat.empty")} />
                  </NexmaxSays>
                </div>
              )}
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
                      className={`max-w-[84%] min-w-0 rounded-[1.4rem] px-5 py-3 ${
                        isMe
                          ? "rounded-tr-md bg-[#d3f0e4]"
                          : focused
                            ? "rounded-tl-md bg-[#fff6d3] outline-3 outline-[#f2c14e]"
                            : "rounded-tl-md bg-[#f7eedb]"
                      }`}
                    >
                      <div className="mb-0.5 flex items-center justify-between gap-2">
                        <p className="flex items-baseline gap-2">
                          <span className="text-base font-extrabold text-[#1a6b76]">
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
                                ? "my-1.5 rounded-xl bg-[#fde3e6] px-4 pt-1.5 text-lg font-black text-[#9b1c1c] sm:text-xl"
                                : isNoticeHeading
                                  ? "my-1 inline-block rounded-lg bg-[#e6f4f7] px-2.5 py-0.5 text-lg font-black text-[#174b57] sm:text-xl"
                                  : isKeyPoint
                                    ? "my-1 rounded-[0.8rem] bg-[#fff0bd] px-3 pt-2 text-base font-extrabold text-[#8a3b0c] sm:text-lg"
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
              <div className="pointer-events-none relative -mt-12 flex h-12 shrink-0 items-end justify-end bg-gradient-to-t from-[#fffef9] from-30% to-transparent pr-4">
                <span className="bob grid h-10 w-10 place-items-center rounded-full bg-[var(--c-green)] text-base text-white shadow-[var(--lift-s)]">
                  ▼
                </span>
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
          <footer className="flex shrink-0 items-center justify-between gap-3 bg-[var(--paper)] px-3 py-2 shadow-[0_-4px_12px_rgb(84_66_130/0.08)] sm:px-5 sm:py-3">
            <span className="text-lg font-extrabold text-[#176348]">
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

/** 話が 無い ときの 右の 面の 地（明るい 紙に、うすい 点の 模様）。 */
const ROOM_BG =
  "bg-[#fff8e6] bg-[radial-gradient(#fbe9bf_2.5px,transparent_3.1px)] bg-[length:24px_24px]";

/** 右の 面の まん中の 案内: ネクマックスと ふきだし。 */
function NexmaxSays({ role, children }: { role?: "status"; children: React.ReactNode }) {
  return (
    <div className="flex max-w-full items-end justify-center">
      <img
        src={`${BASE}img/nexmax/guide.webp`}
        alt=""
        className="h-28 w-28 shrink-0 object-contain sm:h-44 sm:w-44"
      />
      <p
        role={role}
        className="mb-8 min-w-0 rounded-[1.6rem] rounded-bl-md bg-white px-5 pt-5 pb-3 leading-relaxed break-words shadow-[var(--lift-s)] sm:mb-16 sm:px-7"
      >
        {children}
      </p>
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
  matsui: "matsui.webp",
};

export function Avatar({ who, small = false }: { who: string; small?: boolean }) {
  // 自分の アイコンは アバターの 顔の 絵（写真は 使わない。tomy さん 2026-12-15）
  const face = useAvatarPortrait();
  const me = who === "me";
  const size = small ? "h-7 w-7 text-xs" : "h-14 w-14 text-2xl";
  const initial = INITIAL[who];
  if (initial)
    return (
      <span
        className={`${size} grid shrink-0 place-items-center rounded-full border-[3px] border-white font-extrabold text-white shadow-[var(--lift-s)]`}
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
      className={`${size} shrink-0 rounded-full border-[3px] border-white object-cover object-top shadow-[var(--lift-s)] ${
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
          <div className="w-full rounded-[1.4rem] rounded-tr-md bg-[#d3f0e4] px-5 py-3">
            <p className="mb-0.5 flex items-baseline gap-2">
              <span className="text-base font-extrabold text-[#1a6b76]">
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
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-base font-extrabold text-[#1a6b76] shadow-[var(--lift-s)]"
                >
                  <EmojiText text={r.emoji} />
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
          <div className="max-w-[84%] min-w-0 rounded-[1.4rem] rounded-tl-md bg-[#f7eedb] px-5 py-3">
            <div className="mb-0.5 flex items-center justify-between gap-2">
              <p className="flex items-baseline gap-2">
                <span className="text-base font-extrabold text-[#1a6b76]">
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

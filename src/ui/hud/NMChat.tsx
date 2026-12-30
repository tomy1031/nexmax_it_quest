import { Fragment, useEffect, useRef, useState } from "react";
import chatJson from "@content/nmchat.json";
import type { ChatFile } from "@/content/schema";
import { stopSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { usePlay } from "@/stages/play-store";
import { dateJa, fill, t, type UiKey } from "@/lib/t";
import { gameDate } from "@/lib/season";
import { useView } from "@/lib/viewport";
import { questEvents } from "@/stages/events";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { Avatar, ChatLine, ChatRow, ChatSide, Stamps } from "@/ui/hud/chat-parts";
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

  useEffect(() => {
    if (focusMessage.current) {
      heading.current?.focus();
      focusMessage.current = false;
    }
  }, [channel]);
  // チャンネルの 列が 長い ときは、開いて いる（まだなら 読む）チャンネルが 見える 所まで 動かす（画面の 向きを 変えた ときも）
  const nav = useRef<HTMLElement>(null);
  const shown = channel ?? must;
  const { shape } = useView();
  useEffect(() => {
    const box = nav.current;
    const b = box?.querySelector<HTMLElement>(`[data-testid="channel-${shown}"]`);
    if (!box || !b) return;
    const [at, all] = [b.getBoundingClientRect(), box.getBoundingClientRect()];
    if (at.left < all.left || at.right > all.right)
      box.scrollLeft += at.left - all.left - (all.width - at.width) / 2;
    if (at.top < all.top || at.bottom > all.bottom)
      box.scrollTop += at.top - all.top - (all.height - at.height) / 2;
  }, [shown, shape]);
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
    if (!el || !sent) return;
    // スマホで 書く ときは、外の section が 動く
    for (const box of [el, el.parentElement])
      box?.scrollTo?.({ top: box.scrollHeight, behavior: "smooth" });
  }, [sent, shownReplies, reacted]);
  const current = channels.find((c) => c.id === channel);
  /** はじめて 読む お知らせ（上に「未読」の 線を 出す）。 */
  const fresh = mode === "onboarding" && !postItem;
  // 送った あとに 返事や スタンプを する 人も、はじめから 数に 入れる
  const answering =
    postItem && postItem.channel === channel
      ? [...postItem.replies.map((r) => r.who), ...postItem.reactions.flatMap((r) => r.who)]
      : [];
  const talked = (current?.messages ?? []).map((m) => m.from);
  const members = [...new Set(["hendy", ...talked, ...answering, "me"])];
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
      // contain: チャンネルが 多い ときも、折り返さない 列の 長さで 板が 画面より 広く ならない ように
      className={`text-ink low:flex-row flex w-full max-w-full min-w-0 flex-col overflow-hidden rounded-[1.25rem] bg-white contain-inline-size sm:flex-row ${mode === "view" ? "phone:h-[calc(var(--app-h)-8rem)] low:h-[calc(var(--app-h)-5rem)] h-[min(calc(84dvh-4.5rem),640px)]" : "phone:h-[min(var(--panel-h),700px)] h-[min(84dvh,var(--panel-h),700px)] shadow-[var(--lift)]"}`}
      data-testid="nmchat"
    >
      {/* いちばん 左の 細い 列: 会社の 印と、自分（オンラインの 点）。広い 画面だけ */}
      <div
        aria-hidden
        className="low:hidden hidden w-[4.25rem] shrink-0 flex-col items-center justify-between bg-[#174650] py-3.5 sm:flex"
      >
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white">
          <img src={`${BASE}img/ui/menu-chat.webp`} alt="" className="h-8 w-8 object-contain" />
        </span>
        <span className="relative">
          <Avatar who="me" square />
          <span className="absolute -right-1 -bottom-1 h-4 w-4 rounded-full border-[3px] border-[#174650] bg-[#5fd08f]" />
        </span>
      </div>
      {/* 左の 列（濃い 地に「# チャンネル」。いま 開いて いる 所だけ 白い 札） */}
      <ChatSide className="low:w-[15rem] low:p-2 flex min-h-0 min-w-0 shrink-0 flex-col gap-1 p-2 sm:w-60 sm:gap-1.5 sm:px-2.5 sm:py-3.5">
        <div className="flex items-center gap-2 px-2 sm:mb-1 sm:border-b-2 sm:border-white/15 sm:pb-2.5">
          <img
            src={`${BASE}img/ui/menu-chat.webp`}
            alt=""
            className="low:block h-7 w-7 object-contain sm:hidden"
          />
          <p className="text-lg font-black tracking-wide sm:text-xl">
            <RubyText text={t("chat.title")} />
          </p>
        </div>
        <p className="hidden px-2 pt-1 text-sm font-bold text-white/85 sm:block">
          <RubyText text={t("chat.channels")} />
        </p>
        {/* せまい 画面: 部屋が 少ない 間は 折って 全部 見せる。多い ときは 横に 動かす */}
        <nav
          ref={nav}
          className={`pretty-scroll low:min-h-0 low:flex-col low:flex-nowrap low:overflow-x-hidden low:overflow-y-auto flex gap-1.5 px-1 py-1 sm:min-h-0 sm:flex-col sm:flex-nowrap sm:gap-0.5 sm:overflow-x-hidden sm:overflow-y-auto ${channels.length <= 4 ? "flex-wrap" : "overflow-x-auto"}`}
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
                className={`low:text-base flex min-h-11 shrink-0 items-center justify-between gap-1.5 rounded-lg px-3 py-1.5 text-left text-sm transition sm:text-[1.0625rem] ${
                  active
                    ? "bg-white font-extrabold text-[#17414a]"
                    : `${unread ? "font-black" : "font-bold text-white/90"} hover:bg-white/15`
                } ${unread ? "outline-3 -outline-offset-3 outline-[#f2c14e]" : ""}`}
                data-testid={`channel-${c.id}`}
              >
                <span className="truncate">
                  <span className="mr-1.5 opacity-75">#</span>
                  {c.name}
                </span>
                {unread && (
                  <span className="tag tag-coral shrink-0">
                    <RubyText text={t("chat.unread")} />
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </ChatSide>
      {/* スマホで 書く ときは、読む 文と 書く 所を 1まいの 紙として 動かす（2つに 分けると、読む 文が 1行も 見えない） */}
      <section
        className={`relative flex min-h-0 min-w-0 flex-1 flex-col bg-white ${postItem ? "phone:overflow-y-auto" : ""}`}
      >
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
              className="btn btn-sub min-h-11 self-start px-5 pt-2 pb-1.5 text-sm"
              data-testid="nmchat-issue-notice-read"
            >
              <BtnIcon name="eyes" />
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
                : `flex min-h-0 flex-1 flex-col items-center justify-center gap-5 p-4 text-xl font-extrabold sm:text-2xl`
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
              className={`btn btn-primary ${current ? "min-h-11 px-5 pt-2 pb-1.5 text-base" : "min-h-14 px-8 pt-3 pb-2 text-xl"}`}
              data-testid="nmchat-open-required"
            >
              <BtnIcon name="chat" />
              <RubyText text={t("chat.openRequired")} />
            </button>
          </div>
        )}
        {current ? (
          <>
            <header className="flex items-center justify-between gap-3 border-b-2 border-[#ece6d8] px-3 py-2 sm:px-5">
              <div className="min-w-0">
                <h3
                  ref={heading}
                  tabIndex={-1}
                  className="truncate text-xl font-black outline-none sm:text-2xl"
                >
                  <span className="mr-1 opacity-60">#</span>
                  {current.name}
                </h3>
                <p className="text-cocoa truncate text-sm font-bold">
                  <RubyText text={fill(current.topic, vars)} />
                </p>
              </div>
              {/* この チャンネルに いる 人 */}
              <span
                aria-hidden
                className="low:hidden flex shrink-0 items-center gap-1.5 rounded-lg border-2 border-[#ece6d8] px-2 py-1 text-base font-extrabold"
              >
                <span className="flex -space-x-1.5">
                  {members.slice(0, 3).map((who) => (
                    <Avatar key={who} who={who} small square />
                  ))}
                </span>
                {members.length}
              </span>
            </header>
            {/* 文が多いときは、この中だけが動く。下につづきがあるときは「▼」を出す */}
            <div
              key={current.id}
              className={`pretty-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-2 pb-14 sm:px-5 ${postItem ? "phone:flex-none phone:overflow-visible phone:pb-2" : ""}`}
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
              {fresh && current.id === must && current.messages.length > 0 && (
                <ChatLine kind="new">
                  <RubyText text={t("chat.unread")} />
                </ChatLine>
              )}
              {current.messages.map((m, i) => {
                const filledLines = m.lines.map((l) => fill(l, vars));
                // 「8/2 10:40」の ように 日が 付いて いる ときは、日が かわる 所に 線を 出す
                const [time, day] = m.time.split(" ").reverse() as [string, string?];
                const newDay = day && !current.messages[i - 1]?.time.startsWith(`${day} `);
                const [month, date] = (day ?? "").split("/");
                return (
                  <Fragment key={i}>
                    {newDay && (
                      <ChatLine kind="day">
                        <RubyText text={t("nittei.md", { m: month!, d: date! })} />
                      </ChatLine>
                    )}
                    <ChatRow
                      who={m.from}
                      name={m.from === "me" ? nickname || t("ticket.you") : chatName(m.from)}
                      time={time}
                      speak={filledLines.join(" ")}
                      speakTestid={`nmchat-speak-${i}`}
                      foot={<Stamps id={`${current.id}:${i}`} />}
                    >
                      {filledLines.map((l, j) => (
                        // 大事な こと（■ の 行: 日時・場所・駅・服・着く 時間）は 色を つける
                        <p
                          key={j}
                          className={`leading-[2.05] break-words ${
                            l.startsWith("■")
                              ? "my-1 rounded-r-lg border-l-4 border-[#e0a02b] bg-[#fff3d2] px-3 pt-1 text-base font-extrabold text-[#8a3b0c] sm:text-lg"
                              : "text-base font-medium sm:text-lg"
                          }`}
                        >
                          <GlossText text={l} />
                        </p>
                      ))}
                    </ChatRow>
                  </Fragment>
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
              <div className="pointer-events-none relative -mt-12 flex h-12 shrink-0 items-end justify-end bg-gradient-to-t from-white from-30% to-transparent pr-4">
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
          <footer className="low:py-1 flex shrink-0 items-center justify-between gap-3 border-t-2 border-[#ece6d8] px-3 py-2 sm:px-5">
            <span className="text-base font-extrabold text-[#176348] sm:text-lg">
              {postItem ? (
                <span data-testid="renraku-post-done">
                  <RubyText text={t("renraku.post.sent")} />
                </span>
              ) : (
                mode === "onboarding" && (
                  // スマホの 横は 高さが ない ので、読む 所を 広く する
                  <span className="low:hidden">
                    <RubyText text={t("chat.readDone")} />
                  </span>
                )
              )}
            </span>
            <button
              type="button"
              className="btn btn-primary min-h-11 shrink-0 rounded-full px-6 py-2"
              onClick={onDone}
              data-testid="nmchat-close"
            >
              <BtnIcon name="close" />
              <RubyText text={t("hud.close")} />
            </button>
          </footer>
        )}
      </section>
    </div>
  );
}

/** 右の 面の まん中の 案内: ネクマックスと ふきだし。 */
function NexmaxSays({ role, children }: { role?: "status"; children: React.ReactNode }) {
  return (
    <div className="flex max-w-full items-end justify-center">
      <img
        src={`${BASE}img/nexmax/guide.webp`}
        alt=""
        className="low:h-28 low:w-28 h-28 w-28 shrink-0 object-contain sm:h-44 sm:w-44"
      />
      <p
        role={role}
        className="low:mb-8 mb-8 min-w-0 rounded-[1.6rem] rounded-bl-md bg-[#eaf6f3] px-5 pt-5 pb-3 leading-relaxed break-words sm:mb-16 sm:px-7"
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
/** 送った 自分の 文と、メンバーの 返事・スタンプ（ほかの 発言と 同じ 見た目）。 */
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
      <ChatRow
        who="me"
        name={name}
        time={time}
        testid="renraku-post-mine"
        foot={
          reactions.length > 0 && (
            <Stamps id={`post:${time}`} others={reactions} testid="renraku-reactions" />
          )
        }
      >
        {lines.map((l, j) => (
          <p key={j} className="text-lg leading-[2.05] font-medium break-words">
            <GlossText text={l} />
          </p>
        ))}
      </ChatRow>
      {replies.map((m, i) => (
        <ChatRow
          key={i}
          who={m.who}
          name={chatName(m.who)}
          time={m.time}
          speak={m.text}
          testid="renraku-post-reply"
          pop
        >
          <p className="text-lg leading-[2.05] font-medium break-words">
            <GlossText text={m.text} />
          </p>
        </ChatRow>
      ))}
      {typing && (
        <p className="text-cocoa mb-2 text-sm font-bold">
          <RubyText text={t("shitsumon.typing", { who: chatName(typing) })} />
        </p>
      )}
    </>
  );
}

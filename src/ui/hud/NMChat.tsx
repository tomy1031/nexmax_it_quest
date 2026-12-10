import { useEffect, useState } from "react";
import chatJson from "@content/nmchat.json";
import type { ChatFile } from "@/content/schema";
import { stopSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { usePlay } from "@/stages/play-store";
import { dateJa, fill, t } from "@/lib/t";
import { gameDate } from "@/lib/season";
import { questEvents } from "@/stages/events";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { useMyFace } from "@/ui/use-photo";

const CHAT = chatJson as ChatFile;
const BASE = import.meta.env.BASE_URL;

/**
 * NMChat（Slack のような会社のチャット。企画メモ）。
 * mode="onboarding" のときは、読む チャンネル（channel。無ければ #onboarding）を開くまで「とじる」を出さない（読まずに先へ進まない）。
 * ステージ2の #aoba-project は、ステージ2に 入ってから 出す（ステージ1で 先の 話を 見せない）。
 */
export function NMChat({
  mode,
  onDone,
  channel: must = "onboarding",
}: {
  mode: "onboarding" | "view";
  onDone: () => void;
  channel?: string;
}) {
  const [channel, setChannel] = useState<string | null>(mode === "view" ? must : null);
  useEffect(() => () => stopSpeak(), [channel]);
  const stage2 = useGame((s) => Boolean(s.stages.stage2));
  const stage3 = useGame((s) => Boolean(s.stages.stage3));
  const shogai = useGame((s) => Boolean(s.stages.shogai));
  const stageId = usePlay((s) => s.stageId);
  const channels = CHAT.channels.filter((c) => {
    if (c.id === "tester-project") return stage2 || stageId === "stage2" || must === c.id;
    if (c.id === "aoba-project") return stage3 || stageId === "stage3" || must === c.id;
    // 本番の エラー（docs/design/09 §8）の 山本社長からの 連絡は、その ステージに 入ってから 出す
    if (c.id === "aoba-support") return shogai || stageId === "shogai" || must === c.id;
    return true;
  });
  const [moreBelow, setMoreBelow] = useState<boolean | null>(null);
  const nickname = useGame((s) => s.profile.nickname);
  const [read, setRead] = useState(mode === "view");
  const current = CHAT.channels.find((c) => c.id === channel);
  const vars = { nickname, date: dateJa(gameDate()) };

  const open = (id: string) => {
    setChannel(id);
    setMoreBelow(null);
    if (id === must) {
      setRead(true);
      questEvents.emit(`nmchat:read-${id}`);
    }
  };

  return (
    <div
      className="text-ink flex h-[min(84vh,700px)] w-full overflow-hidden rounded-[28px] border-[3px] border-[#e6d2ae] bg-[#fffef8] shadow-[0_18px_44px_rgba(74,52,38,0.2)]"
      data-testid="nmchat"
    >
      {/* 見本準拠の パステルティール左サイドバー */}
      <aside className="flex w-48 shrink-0 flex-col gap-1.5 bg-[linear-gradient(180deg,#70c1c9_0%,#58acb6_100%)] p-3.5 text-white shadow-[inset_-1px_0_0_rgba(255,255,255,0.28)] sm:w-60">
        <div className="mb-1 flex items-center justify-between border-b border-white/25 pb-2.5">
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
        <p className="px-2 pt-1 text-xs font-extrabold tracking-wider text-white/90">
          <RubyText text={t("chat.channels")} />
        </p>
        {channels.map((c) => {
          const unread = mode === "onboarding" && c.id === must && !read;
          const active = channel === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => open(c.id)}
              className={`flex items-center justify-between rounded-2xl px-3 py-2.5 text-left text-sm font-extrabold text-white transition sm:text-base ${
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
                <span className="shrink-0 rounded-full bg-[#f26476] px-2.5 py-0.5 text-xs font-extrabold text-white shadow-xs">
                  <RubyText text={t("chat.unread")} />
                </span>
              )}
            </button>
          );
        })}
      </aside>
      <section className="flex min-w-0 flex-1 flex-col bg-[#fffef9]">
        {current ? (
          <>
            <header className="flex items-center justify-between gap-3 border-b-2 border-[#f0e3ca] bg-[linear-gradient(90deg,#f5fcfd,#fffaf0)] px-5 py-3.5">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-lg font-extrabold text-[#2e6c78]">
                  <span aria-hidden className="text-xl">
                    💬
                  </span>
                  <span>
                    <RubyText text={t("chat.title")} /> — #{current.name}
                  </span>
                </p>
                <p className="text-cocoa truncate text-sm font-bold">
                  <RubyText text={current.topic} />
                </p>
              </div>
            </header>
            {/* 文が多いときは、この中だけが動く。下につづきがあるときは「▼」を出す */}
            <div
              className="pretty-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#fffef9] px-5 pt-4 pb-6"
              onScroll={(e) => {
                const el = e.currentTarget;
                setMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 8);
              }}
              ref={(el) => {
                if (el && moreBelow === null) setMoreBelow(el.scrollHeight > el.clientHeight + 8);
              }}
            >
              {current.messages.map((m, i) => {
                const isMe = m.from === "me";
                const filledLines = m.lines.map((l) => fill(l, vars));
                const fullText = filledLines.join(" ");
                return (
                  <div
                    key={i}
                    className={`mb-4 flex items-start gap-3 ${isMe ? "flex-row-reverse" : ""}`}
                  >
                    <Avatar who={m.from} />
                    <div
                      className={`max-w-[84%] min-w-0 rounded-[22px] border px-4 py-2.5 shadow-[0_2px_8px_rgba(74,52,38,0.06)] ${
                        isMe
                          ? "rounded-tr-md border-[#bce9e4] bg-[#dcf7f3]"
                          : "rounded-tl-md border-[#ecdcc0] bg-[#f7efe0]"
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
                      {filledLines.map((l, j) => (
                        <p key={j} className="text-lg leading-[2.05] font-medium break-words">
                          <GlossText text={l} />
                        </p>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {moreBelow && (
              <div className="pointer-events-none relative -mt-10 h-10 bg-gradient-to-t from-[#fffef9] to-transparent text-center text-xl leading-10 text-[#39b59a]">
                ▼
              </div>
            )}
          </>
        ) : (
          <div className="text-cocoa grid flex-1 place-items-center bg-[#fffef9] p-6 text-center text-xl font-extrabold">
            <RubyText text={t("chat.readHint")} />
          </div>
        )}
        <footer className="flex items-center justify-between gap-3 border-t-2 border-[#f0e3ca] bg-[#fcf6e8] px-5 py-3">
          <span className="text-sm font-extrabold text-[#1c8a5e]">
            {mode === "onboarding" && read && <RubyText text={t("chat.readDone")} />}
          </span>
          {read && (
            <button
              type="button"
              className="btn btn-primary rounded-full px-6 py-2"
              onClick={onDone}
              data-testid="nmchat-close"
            >
              <RubyText text={t("hud.close")} />
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}

/** 話す 人の 名前（ヘンディさん・山本社長・山田さん・田中さん。ほかは ネクマックス）。 */
function chatName(from: string): string {
  if (from === "hendy" || from === "yamamoto" || from === "yamada" || from === "tanaka")
    return t(`speaker.${from}`);
  return t("speaker.nexmax");
}

export function Avatar({ who }: { who: string }) {
  // 自分の アイコンは 設定の「自分の 顔」に したがう（はじめは アバターの 顔）
  const face = useMyFace();
  const me = who === "me";
  const src =
    who === "hendy" || who === "yamamoto"
      ? `${BASE}img/people/${who}.webp`
      : me
        ? (face.url ?? `${BASE}img/nexmax/hello.webp`)
        : `${BASE}img/nexmax/guide.webp`;
  return (
    <img
      src={src}
      alt=""
      data-face={me ? face.kind : undefined}
      className={`h-11 w-11 shrink-0 rounded-xl border border-[#e6d4b3] object-cover ${
        me ? "bg-[#fde8f0]" : "bg-[#e9f7ef]"
      }`}
    />
  );
}

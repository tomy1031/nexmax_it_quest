import { useState } from "react";
import chatJson from "@content/nmchat.json";
import type { ChatFile } from "@/content/schema";
import { useGame } from "@/lib/store";
import { usePlay } from "@/stages/play-store";
import { dateJa, fill, t } from "@/lib/t";
import { gameDate } from "@/lib/season";
import { questEvents } from "@/stages/events";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { usePhotoUrl } from "@/ui/use-photo";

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
      className="glass-light pop text-ink flex h-[min(84vh,700px)] w-full overflow-hidden rounded-[28px]"
      data-testid="nmchat"
    >
      <aside className="bg-teal-btn border-teal-deep flex w-44 shrink-0 flex-col gap-1.5 border-r-2 p-4 text-white sm:w-56">
        <p className="mb-2 text-xl font-black tracking-wide">
          <RubyText text={t("chat.title")} />
        </p>
        <p className="text-sm font-bold text-white/90">
          <RubyText text={t("chat.channels")} />
        </p>
        {channels.map((c) => {
          const unread = mode === "onboarding" && c.id === must && !read;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => open(c.id)}
              className={`flex min-h-11 items-center justify-between rounded-2xl px-3 py-2 text-left font-extrabold text-white transition ${channel === c.id ? "bg-teal-deep shadow-[inset_0_0_0_2px_rgb(255_255_255/0.55)]" : "hover:bg-white/15"} ${unread ? "ring-sun ring-[3px]" : ""}`}
              data-testid={`channel-${c.id}`}
            >
              <span># {c.name}</span>
              {unread && (
                <span className="pill pill-coral text-sm">
                  <RubyText text={t("chat.unread")} />
                </span>
              )}
            </button>
          );
        })}
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        {current ? (
          <>
            <header className="bg-paper-2 border-line border-b-2 px-5 py-3">
              <p className="text-xl font-extrabold"># {current.name}</p>
              <p className="text-cocoa text-sm font-bold">
                <RubyText text={current.topic} />
              </p>
            </header>
            {/* 文が多いときは、この中だけが動く。下につづきがあるときは「▼」を出す */}
            <div
              className="soft-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6"
              onScroll={(e) => {
                const el = e.currentTarget;
                setMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 8);
              }}
              ref={(el) => {
                if (el && moreBelow === null) setMoreBelow(el.scrollHeight > el.clientHeight + 8);
              }}
            >
              {current.messages.map((m, i) => (
                <div key={i} className="mb-4 flex gap-3">
                  <Avatar who={m.from} />
                  <div className="max-w-[85%] min-w-0">
                    <p className="mb-1 flex items-baseline gap-2">
                      <span className="font-extrabold">
                        <RubyText text={chatName(m.from)} />
                      </span>
                      <span className="text-cocoa text-sm font-bold">{m.time}</span>
                    </p>
                    <div className="bg-paper-3 border-line rounded-2xl rounded-tl-sm border-2 px-4 py-2">
                      {m.lines.map((l, j) => (
                        <p key={j} className="text-ink text-lg leading-[2.05] break-words">
                          <GlossText text={fill(l, vars)} />
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {moreBelow && (
              <div className="from-paper text-teal-btn pointer-events-none relative -mt-10 h-10 bg-gradient-to-t to-transparent text-center text-xl leading-10">
                <span className="bob inline-block">▼</span>
              </div>
            )}
          </>
        ) : (
          <div className="text-cocoa grid flex-1 place-items-center p-6 text-center text-xl font-extrabold">
            <RubyText text={t("chat.readHint")} />
          </div>
        )}
        <footer className="bg-paper-2 border-line flex items-center justify-between gap-2 border-t-2 px-5 py-3">
          <span className="text-leaf-deep text-base font-extrabold">
            {mode === "onboarding" && read && <RubyText text={t("chat.readDone")} />}
          </span>
          {read && (
            <button
              type="button"
              className="btn btn-primary min-h-[52px] px-7 text-lg"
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
  const photo = usePhotoUrl();
  const src =
    who === "hendy" || who === "yamamoto"
      ? `${BASE}img/people/${who}.webp`
      : who === "me"
        ? (photo ?? `${BASE}img/nexmax/hello.webp`)
        : `${BASE}img/nexmax/guide.webp`;
  return (
    <img
      src={src}
      alt=""
      className="border-line bg-leaf-soft h-11 w-11 shrink-0 rounded-xl border-2 object-cover"
    />
  );
}

import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { ANPI_MISS_KEY, anpiMiss, type AnpiMiss } from "@/lib/anpi";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { Avatar } from "@/ui/hud/NMChat";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;
/** メッセージの 時こく（3D の スマホの 時こく 14:05 の あと）。 */
const BOT_TIME = "14:18";
const ME_TIME = "14:21";

/**
 * 会社の 安否確認に 返事を 書く（台本の panel "anpi"。docs/design/08_ランチと飲み会.md §5-6）。
 * NMChat（会社の チャット）の 形。総務部から「無事ですか。いま どこに いますか。」が 来て、
 * 学生が「無事です。いま ○○に います。」の 形を 自分で 書く（選択式に しない。必ず守るルール3）。
 * 足りない ときは 足りない こと 1つ（src/lib/anpi.ts）。送ると 総務部から「確認しました」が 来る。
 */
export function AnpiPanel({ onDone }: { onDone: () => void }) {
  const nickname = useGame((s) => s.profile.nickname);
  const [text, setText] = useState("");
  const [miss, setMiss] = useState<AnpiMiss | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [hint, setHint] = useState(false);

  const send = () => {
    const m = anpiMiss(text);
    setMiss(m);
    logAnswer({
      kind: "write",
      itemId: "anpi:safety:reply",
      label: t("anpi.help"),
      answer: text,
      result: m ? "ng" : "ok",
    });
    if (m) {
      playSfx("ng");
      return;
    }
    setSent(text.trim());
    playSfx("ok");
  };

  return (
    <div
      className="laptop pop text-ink flex h-[min(88vh,var(--panel-h),640px)] w-full max-w-4xl overflow-hidden"
      data-testid="anpi"
      data-state={sent ? "sent" : "write"}
    >
      {/* NMChat と 同じ ティールの 横の 帯 */}
      <aside className="hidden w-52 shrink-0 flex-col gap-1.5 bg-[linear-gradient(180deg,#2f8f9b_0%,#1f7a86_100%)] p-3.5 text-white sm:flex">
        <p className="mb-1 flex items-center gap-2 pb-2.5 text-lg font-black tracking-wide">
          <img
            src={`${BASE}img/ui/menu-chat.webp`}
            alt=""
            className="h-7 w-7 object-contain drop-shadow-[var(--lift-s)]"
          />
          <RubyText text={t("chat.title")} />
        </p>
        <p className="px-2 pt-1 text-sm font-extrabold tracking-wider text-white/90">
          <RubyText text={t("chat.channels")} />
        </p>
        <p className="flex items-center justify-between rounded-2xl bg-white/30 px-3 py-2.5 text-base font-extrabold shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] ring-1 ring-white/55">
          <span>
            # <RubyText text={t("anpi.channel")} />
          </span>
          {!sent && <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[#f26476]" />}
        </p>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 bg-[#dcefe4] px-5 pt-3 pb-2">
          <span
            aria-hidden
            className="grid h-10 w-10 place-items-center rounded-2xl bg-[#2f7d5b] text-xl text-white"
          >
            ✓
          </span>
          <p className="text-xl font-extrabold text-[#24624a]">
            <RubyText text={t("anpi.title")} />
          </p>
        </header>

        <div className="pretty-scroll min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-4">
          {/* 総務部からの 安否確認 */}
          <Bubble name={t("anpi.bot")} time={BOT_TIME} icon="bot">
            <p className="font-extrabold text-[#b03a2e]">
              <RubyText text={t("anpi.botMsg1")} />
            </p>
            <p>
              <RubyText text={t("anpi.botMsg2")} />
            </p>
          </Bubble>
          {sent && (
            <>
              <Bubble name={nickname} time={ME_TIME} icon="me" mine>
                <p data-testid="anpi-sent">
                  <RubyText text={sent} />
                </p>
              </Bubble>
              <Bubble name={t("anpi.bot")} time={ME_TIME} icon="bot">
                <p>
                  <RubyText text={t("anpi.reply")} />
                </p>
              </Bubble>
            </>
          )}
        </div>

        <footer className="flex flex-col gap-2 px-5 pt-2 pb-4">
          {sent ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="say-ok text-lg" data-testid="anpi-ok">
                <RubyText text={t("anpi.ok")} />
              </p>
              <button
                type="button"
                className="btn btn-primary ml-auto rounded-full px-8 text-xl"
                onClick={onDone}
                data-testid="anpi-close"
              >
                <RubyText text={t("anpi.close")} />
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-cocoa text-base font-extrabold">
                  <RubyText text={t("anpi.help")} />
                </span>
                <button
                  type="button"
                  className="btn btn-ghost min-h-11 px-4 text-base"
                  onClick={() => setHint((h) => !h)}
                  data-testid="anpi-hint"
                >
                  <RubyText text={t("anpi.hint")} />
                </button>
                {hint && (
                  <span className="text-lg font-bold" data-testid="anpi-hint-text">
                    <RubyText text={t("anpi.hintText")} />
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  lang="ja"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setMiss(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing && text.trim()) send();
                  }}
                  className="input min-h-14 min-w-0 flex-1 text-xl"
                  aria-label={t("anpi.title")}
                  data-testid="anpi-input"
                />
                <button
                  type="button"
                  className="btn btn-primary min-h-14 rounded-full px-8 text-xl"
                  disabled={!text.trim()}
                  onClick={send}
                  data-testid="anpi-send"
                >
                  <RubyText text={t("anpi.send")} />
                </button>
              </div>
              {miss && (
                <p role="status" className="say-ng text-lg" data-testid="anpi-miss">
                  <RubyText text={t(ANPI_MISS_KEY[miss])} />
                </p>
              )}
            </>
          )}
        </footer>
      </section>
    </div>
  );
}

function Bubble({
  name,
  time,
  icon,
  mine = false,
  children,
}: {
  name: string;
  time: string;
  icon: "bot" | "me";
  mine?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`mb-4 flex items-start gap-3 ${mine ? "flex-row-reverse" : ""}`}>
      {icon === "me" ? (
        <Avatar who="me" />
      ) : (
        <span
          aria-hidden
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#2f7d5b] text-xl font-black text-white"
        >
          ✓
        </span>
      )}
      <div
        className={`max-w-[84%] min-w-0 rounded-[1.5rem] px-5 py-2.5 text-xl leading-[2] font-bold shadow-[var(--lift-s)] ${
          mine ? "rounded-tr-md bg-[#d3f0df]" : "rounded-tl-md bg-white"
        }`}
      >
        <p className="mb-0.5 flex items-baseline gap-2">
          <span className="text-sm font-extrabold text-[#2e6c78]">
            <RubyText text={name} />
          </span>
          <span className="text-cocoa/65 text-sm font-bold">{time}</span>
        </p>
        {children}
      </div>
    </div>
  );
}

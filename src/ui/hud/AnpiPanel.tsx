import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { ANPI_MISS_KEY, anpiMiss, type AnpiMiss } from "@/lib/anpi";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { ChatRow, ChatSide } from "@/ui/hud/chat-parts";
import { RubyText } from "@/ui/RubyText";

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
      {/* NMChat と 同じ 左の 列 */}
      <ChatSide className="hidden w-52 shrink-0 flex-col gap-1.5 px-2.5 py-3.5 sm:flex">
        <p className="mb-1 border-b-2 border-white/15 px-2 pb-2.5 text-xl font-black tracking-wide">
          <RubyText text={t("chat.title")} />
        </p>
        <p className="px-2 pt-1 text-sm font-bold text-white/85">
          <RubyText text={t("chat.channels")} />
        </p>
        <p className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-base font-extrabold text-[#17414a]">
          <span>
            # <RubyText text={t("anpi.channel")} />
          </span>
          {!sent && <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[#d9485a]" />}
        </p>
      </ChatSide>

      <section className="flex min-w-0 flex-1 flex-col bg-white">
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
          <ChatRow who="bot" icon={BOT_ICON} name={t("anpi.bot")} time={BOT_TIME}>
            <p className="text-xl leading-[2] font-extrabold text-[#b03a2e]">
              <RubyText text={t("anpi.botMsg1")} />
            </p>
            <p className="text-xl leading-[2] font-bold">
              <RubyText text={t("anpi.botMsg2")} />
            </p>
          </ChatRow>
          {sent && (
            <>
              <ChatRow who="me" name={nickname} time={ME_TIME}>
                <p className="text-xl leading-[2] font-bold" data-testid="anpi-sent">
                  <RubyText text={sent} />
                </p>
              </ChatRow>
              <ChatRow who="bot" icon={BOT_ICON} name={t("anpi.bot")} time={ME_TIME} pop>
                <p className="text-xl leading-[2] font-bold">
                  <RubyText text={t("anpi.reply")} />
                </p>
              </ChatRow>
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
                <BtnIcon name="close" />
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
                  className="btn btn-sub min-h-11 px-4 text-base"
                  onClick={() => setHint((h) => !h)}
                  data-testid="anpi-hint"
                >
                  <BtnIcon name="eyes" />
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
                  <BtnIcon name="send" />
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

/** 総務部の お知らせの 印（顔の 絵の 代わり）。 */
const BOT_ICON = (
  <span
    aria-hidden
    className="phone:h-10 phone:w-10 grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#2f7d5b] text-xl font-black text-white"
  >
    ✓
  </span>
);

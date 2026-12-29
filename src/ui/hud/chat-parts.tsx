import { useState } from "react";
import { create } from "zustand";
import { t, type UiKey } from "@/lib/t";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { useAvatarPortrait } from "@/ui/use-photo";

/**
 * NMChat の 部品（会社の チャット。NMChat・安否確認・質問の チャットが 使う）。
 * 日本の 会社で 毎日 使う 仕事の チャットを 体験する 画面なので、形も それに 合わせる（tomy さん 2026-12-28）:
 * 左は 濃い 列に「# チャンネル」、右は 白い 面に 発言が 上から 平らに ならぶ（ふきだしに しない・自分の 文も 左）、
 * 顔の 絵は 角の 丸い 四角、文の 下に スタンプ。本物の 名前や 印は まねない。
 */

const BASE = import.meta.env.BASE_URL;

/** 左の 濃い 列（チャンネルの 一覧）。 */
export function ChatSide({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return <aside className={`bg-[#1d5560] text-white ${className}`}>{children}</aside>;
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

/** square = 仕事の チャットの 中（角の 丸い 四角）。ほかの 画面は 丸。 */
export function Avatar({
  who,
  small = false,
  square = false,
}: {
  who: string;
  small?: boolean;
  square?: boolean;
}) {
  // 自分の アイコンは アバターの 顔の 絵（写真は 使わない。tomy さん 2026-12-15）
  const face = useAvatarPortrait();
  const me = who === "me";
  const size = small
    ? "h-7 w-7 text-xs"
    : square
      ? "h-12 w-12 text-xl phone:h-10 phone:w-10 phone:text-lg"
      : "h-14 w-14 text-2xl phone:h-10 phone:w-10 phone:text-lg";
  const shape = square
    ? small
      ? "rounded-lg border-2 border-white"
      : "rounded-xl"
    : "rounded-full border-[3px] border-white shadow-[var(--lift-s)]";
  const initial = INITIAL[who];
  if (initial)
    return (
      <span
        className={`${size} ${shape} grid shrink-0 place-items-center font-extrabold text-white`}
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
      className={`${size} ${shape} shrink-0 object-cover object-top ${
        me ? "bg-[#fde8f0]" : "bg-[#e9f7ef]"
      }`}
    />
  );
}

/** 1つの 発言: 四角い 顔・太い 名前・時刻・文。文は 地の 上に そのまま 置く。 */
export function ChatRow({
  who,
  icon,
  name,
  time,
  speak,
  speakTestid,
  testid,
  pop = false,
  foot,
  children,
}: {
  who: string;
  /** 顔の 代わりに 出す 印（安否確認の お知らせなど）。 */
  icon?: React.ReactNode;
  name: string;
  time?: string;
  /** 🔊 で 読む 文（無ければ ボタンを 出さない）。 */
  speak?: string;
  speakTestid?: string;
  testid?: string;
  pop?: boolean;
  /** 文の 下（スタンプ）。 */
  foot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`-mx-3 flex items-start gap-3 px-3 py-2 hover:bg-[#f6f3ea] ${pop ? "pop" : ""}`}
      data-testid={testid}
    >
      {icon ?? <Avatar who={who} square />}
      <div className="min-w-0 flex-1">
        <div className="flex min-h-9 items-center gap-2">
          <span className="text-ink text-lg font-black">
            <RubyText text={name} />
          </span>
          {time && <span className="text-cocoa/75 text-sm font-bold">{time}</span>}
          {speak && (
            <span className="ml-auto">
              <SpeakButton text={speak} who={who} variant="icon" testid={speakTestid} />
            </span>
          )}
        </div>
        {children}
        {foot}
      </div>
    </div>
  );
}

/** 自分が 付けた スタンプ（その 日の 間だけ。点や 進み方には 使わない）。 */
const useStamps = create<{
  mine: Record<string, string[]>;
  toggle: (id: string, emoji: string) => void;
}>((set) => ({
  mine: {},
  toggle: (id, emoji) =>
    set(({ mine }) => {
      const now = mine[id] ?? [];
      const next = now.includes(emoji) ? now.filter((e) => e !== emoji) : [...now, emoji];
      return { mine: { ...mine, [id]: next } };
    }),
}));
const showWhole = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: "nearest" });
const STAMPS = ["👍", "🙏", "👀", "✅"] as const;

/** 発言の 下の スタンプ。「＋」を 押すと 4つから 選べて、もう 一度 押すと 消える。 */
export function Stamps({
  id,
  others = [],
  testid,
}: {
  id: string;
  others?: readonly { emoji: string; who: readonly string[] }[];
  testid?: string;
}) {
  const mine = useStamps((s) => s.mine[id]) ?? [];
  const toggle = useStamps((s) => s.toggle);
  const [open, setOpen] = useState(false);
  const shown = [...others.map((o) => o.emoji), ...mine].filter((e, i, l) => l.indexOf(e) === i);
  const chip =
    "inline-flex min-h-[2.75rem] items-center gap-1.5 rounded-full border-2 px-2.5 text-base font-extrabold";
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-testid={testid}>
      {shown.map((e) => {
        const who = others.find((o) => o.emoji === e)?.who ?? [];
        const on = mine.includes(e);
        return (
          <button
            key={e}
            type="button"
            className={`pop ${chip} ${on ? "border-[#1d7a86] bg-[#e2f3f1] text-[#17545f]" : "border-transparent bg-[#f1ece0]"}`}
            aria-pressed={on}
            aria-label={`${t("chat.stamp")} ${e}`}
            onClick={() => toggle(id, e)}
            data-testid="chat-stamp"
          >
            <EmojiText text={e} />
            {who.length + (on ? 1 : 0)}
            {who.length > 0 && (
              <span className="flex -space-x-1.5">
                {who.map((w) => (
                  <Avatar key={w} who={w} small square />
                ))}
              </span>
            )}
          </button>
        );
      })}
      <button
        type="button"
        className={`${chip} border-transparent bg-[#f1ece0] hover:bg-[#e8e1d0]`}
        aria-label={t("chat.stamp")}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="chat-stamp-add"
      >
        <EmojiPic ch="🙂" />
        <span aria-hidden className="text-cocoa leading-none">
          ＋
        </span>
      </button>
      {open && (
        // 読む 所の いちばん 下で 押した ときも、選ぶ 列が 見える 所まで 動かす
        <span
          ref={showWhole}
          className="pop inline-flex scroll-mb-14 gap-1 rounded-full bg-white px-1.5 py-0.5 shadow-[var(--lift-s)]"
        >
          {STAMPS.map((e) => (
            <button
              key={e}
              type="button"
              className="grid h-11 w-11 place-items-center rounded-full text-2xl hover:bg-[#f1ece0]"
              aria-label={`${t("chat.stamp")} ${e}`}
              onClick={() => {
                toggle(id, e);
                setOpen(false);
              }}
              data-testid="chat-stamp-pick"
            >
              <EmojiPic ch={e} />
            </button>
          ))}
        </span>
      )}
    </div>
  );
}

/** 日が かわる 所・まだ 読んで いない 所の 線（まん中か 右に 小さい 字）。 */
export function ChatLine({ kind, children }: { kind: "day" | "new"; children: React.ReactNode }) {
  const color = kind === "new" ? "bg-[#c4404f]" : "bg-[#e6dfce]";
  return (
    <div className="my-1.5 flex items-center gap-2" data-testid={`chat-line-${kind}`}>
      <span aria-hidden className={`h-0.5 flex-1 ${color}`} />
      <span
        className={`rounded-full px-3 pt-1 text-sm font-extrabold ${kind === "new" ? "text-[#b0303f]" : "border-2 border-[#e6dfce] bg-white"}`}
      >
        {children}
      </span>
      {kind === "day" && <span aria-hidden className={`h-0.5 flex-1 ${color}`} />}
    </div>
  );
}

import type { ReactNode } from "react";
import { useGame } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { Avatar } from "@/ui/hud/chat-parts";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

/** 自分の パソコンの 作業の 画面（画面 いっぱい。上の ボタンの 段は あける）。 */
export function Work({
  testid,
  mode,
  children,
}: {
  testid: string;
  mode: string;
  children: ReactNode;
}) {
  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-start justify-center bg-[#3b2c23]/45 px-1 pt-[var(--hud-bar)] pb-1 sm:px-3 sm:pb-3">
      <div
        className="pop text-ink flex max-h-full w-full max-w-5xl flex-col gap-3 overflow-y-auto overscroll-contain rounded-[24px] border-[3px] border-[#d9cbb3] bg-[#fffdf7] p-3 shadow-2xl sm:p-5 [&>*]:shrink-0"
        data-testid={testid}
        data-mode={mode}
      >
        {children}
      </div>
    </div>
  );
}

/** 画面の いちばん 上の「今 する こと」。 */
export function Lead({ icon, text, testid }: { icon: string; text: string; testid?: string }) {
  return (
    <p className="text-xl leading-[2] font-extrabold" data-testid={testid}>
      <span aria-hidden>{icon}</span> <GlossText text={text} />
    </p>
  );
}

export interface Msg {
  who: string;
  lines: readonly string[];
  time?: string;
  /** 付けた ファイル。 */
  attach?: readonly string[];
}

/** チャットの 1つの メッセージ（NMChat と 同じ 顔の 絵）。 */
export function ChatMsg({ msg, last = false, hint }: { msg: Msg; last?: boolean; hint?: string }) {
  const nickname = useGame((s) => s.profile.nickname);
  const lines = msg.lines.map((l) => fill(l, { nickname }));
  const me = msg.who === "me";
  return (
    <div
      className="flex items-start gap-2"
      data-testid="yoyaku-msg"
      data-who={msg.who}
      data-last={last}
      data-hint-target={hint}
    >
      <Avatar who={msg.who} small />
      <div
        className={`flex min-w-0 flex-1 flex-col gap-1 rounded-2xl border-2 px-3 pt-2 pb-1.5 ${me ? "border-[#cfe0c9] bg-[#f1f8ee]" : "border-[#e6d4b3] bg-white"}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm leading-[1.8] font-extrabold">
            {me ? nickname : <RubyText text={t(`speaker.${msg.who}` as UiKey)} />}
            {msg.time && <span className="ml-2 font-bold text-[#6e5648]">{msg.time}</span>}
          </span>
          {!me && <SpeakButton text={lines.join(" ")} who={msg.who} variant="icon" />}
        </div>
        <p className="text-lg leading-[1.9] font-bold">
          {lines.map((l, i) => (
            <span key={i} className="block">
              {me ? <RubyText text={l} /> : <GlossText text={l} />}
            </span>
          ))}
        </p>
        {msg.attach?.map((a) => (
          <p
            key={a}
            className="rounded-xl border border-[#c9d6e3] bg-[#f4f8fc] px-2.5 pt-2 pb-1 text-base leading-tight font-bold"
          >
            📎 <RubyText text={a} />
          </p>
        ))}
      </div>
    </div>
  );
}

/** 正解・不正解の 1行（色だけでは なく、しるしも 付ける）。 */
export function Verdict({ ok, text, testid }: { ok: boolean; text: string; testid: string }) {
  return (
    <p
      role="status"
      className={`rounded-2xl border-2 px-3 pt-2.5 pb-1.5 text-lg leading-[1.9] font-extrabold ${ok ? "border-[#1f7a4d] bg-[#e6f6ec] text-[#14593a]" : "border-[#b03a2e] bg-[#fde8e6] text-[#8f2d23]"}`}
      data-testid={testid}
      data-ok={ok}
    >
      <span aria-hidden>{ok ? "⭕" : "❌"}</span> <GlossText text={text} />
    </p>
  );
}

export function Next({
  onClick,
  testid,
  label = "hud.next",
}: {
  onClick: () => void;
  testid: string;
  label?: UiKey;
}) {
  return (
    <button
      type="button"
      ref={(el) => el?.scrollIntoView({ block: "nearest" })}
      className="btn btn-primary self-end"
      onClick={onClick}
      data-testid={testid}
    >
      <RubyText text={t(label)} /> <BtnIcon name="next" end />
    </button>
  );
}

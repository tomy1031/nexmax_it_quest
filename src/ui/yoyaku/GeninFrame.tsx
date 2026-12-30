/** 原因さがし・表に 足す・もう 一度 テストする の 画面の わく（本番の エラーの 画面と 同じ 見た目）。 */
import { useState, type ReactNode } from "react";
import type { Serifu } from "@/lib/yoyaku";
import { t, type UiKey } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

export function GeninFrame({
  testid,
  app,
  step,
  lead,
  done,
  children,
}: {
  testid: string;
  app: string;
  step: UiKey;
  lead: string;
  done: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#3b2c23]/45 px-1 pt-[var(--hud-bar)] pb-1 sm:px-2 sm:pb-2"
      data-testid={testid}
      data-done={done}
    >
      <div className="glass pop text-ink flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-[20px] border-[3px] border-[#e6d4b3] bg-[#fffdf7] shadow-2xl">
        <header className="flex flex-wrap items-center gap-2.5 border-b-2 border-[#efe2c6] bg-[#235d6e] px-4 py-1.5 text-white [&_rt]:text-white">
          <span className="rounded-full bg-[#8a2a22] px-3 pt-2 pb-0.5 text-sm font-extrabold text-white">
            <RubyText text={app} />
          </span>
          <span className="rounded-full bg-[#3b2c23]/55 px-3 pt-2 pb-0.5 text-sm font-extrabold text-white">
            <RubyText text={t(step)} />
          </span>
        </header>
        <p
          className={`px-4 py-1 text-lg leading-[2] font-extrabold text-white [&_rt]:text-white ${done ? "bg-[#1f7a55]" : "bg-[#8f6626]"}`}
          role="status"
          data-testid={`${testid}-lead`}
        >
          {done ? "🎉" : "👉"} <RubyText text={lead} />
        </p>
        {children}
      </div>
    </div>
  );
}

/** だれかの 一言（名前と 文）。 */
export function Hitokoto({ say, testid }: { say: Serifu; testid?: string }) {
  return (
    <div className="rounded-xl border-2 border-[#efe2c6] bg-white px-3 py-1" data-testid={testid}>
      <p className="text-sm font-extrabold text-[#235d6e]">
        <RubyText text={t(`speaker.${say.who}` as UiKey)} />
      </p>
      {say.lines.map((l, i) => (
        <p key={i} className="text-lg leading-[2] font-bold">
          <GlossText text={l} />
        </p>
      ))}
    </div>
  );
}

/** 「つぎへ」。出たら 見える 所まで 動かす。 */
export function GeninNext({ onClick, testid }: { onClick: () => void; testid: string }) {
  const [seen] = useState(() => new WeakSet<Element>());
  return (
    <button
      type="button"
      ref={(el) => {
        if (el && !seen.has(el)) {
          seen.add(el);
          el.scrollIntoView({ block: "nearest" });
        }
      }}
      className="btn btn-primary min-h-12 shrink-0 self-end px-8 text-lg"
      onClick={onClick}
      data-testid={testid}
    >
      <RubyText text={t("hud.next")} />
      <BtnIcon name="next" end />
    </button>
  );
}

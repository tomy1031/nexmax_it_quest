import { useState } from "react";
import type { Incident } from "@/content/schema";
import { BASE_URL } from "@/lib/env";
import type { KaetaState } from "@/lib/yoyaku";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/**
 * 作り物の 本番の サイト。narrow（スマホの 幅）で 直す 前は、クーポンの 帯の すきとおった 所が ボタンに 重なる。
 * kaeta を わたすと 原因さがし: 昨日 変えた 物（予約の ページ・お店の 写真・クーポンの 帯）を 出したり 消したり でき、
 * 帯には うすい 色が 付いて、ボタンに 重なって いるのが 見える（strong は 原因が 分かった あと）。
 */
export function ProdSite({
  incident,
  narrow,
  fixed,
  onPress,
  kaeta,
  strong,
}: {
  incident: Incident;
  narrow: boolean;
  fixed: boolean;
  onPress: (ok: boolean) => void;
  kaeta?: KaetaState;
  strong?: boolean;
}) {
  const site = incident.site;
  const [open, setOpen] = useState(false);
  const button = kaeta?.kokai ?? true;
  const coupon = kaeta?.coupon ?? true;
  const reserve = button && (
    <button
      type="button"
      className={`min-h-11 rounded-full bg-[#2f7d4b] font-extrabold text-white shadow-[0_4px_0_#1f5a35] transition-transform hover:scale-[1.03] ${narrow ? "w-full py-2.5 text-lg" : "px-8 py-3 text-xl"}`}
      onClick={() => {
        if (!kaeta) setOpen(true);
        onPress(true);
      }}
      data-testid="prod-reserve"
    >
      <EmojiPic ch="📅" /> <RubyText text={site.button} />
    </button>
  );
  return (
    <div
      className="relative flex h-full flex-col overflow-hidden bg-[#f6fbf3] text-[#23412e]"
      data-testid="prod-site"
      data-fixed={fixed}
    >
      <div className="flex items-center justify-between gap-2 bg-[#2f7d4b] px-4 py-2 text-white">
        <p className="text-lg font-extrabold">
          <EmojiPic ch="🍵" /> <RubyText text={site.name} />
        </p>
        {narrow ? (
          <span aria-hidden className="text-2xl">
            <EmojiPic ch="☰" />
          </span>
        ) : (
          <nav className="flex gap-3 text-base font-bold">
            {site.nav.map((n, i) => (
              <span key={i} className={i === site.nav.length - 1 ? "underline" : ""}>
                <RubyText text={n} />
              </span>
            ))}
          </nav>
        )}
      </div>
      {!narrow && kaeta?.coupon && (
        <p
          className="bg-[#c9405a] px-4 pt-2 pb-0.5 text-center text-sm leading-snug font-extrabold text-white"
          data-testid="genin-coupon-top"
        >
          <EmojiPic ch="🎟️" /> <RubyText text={site.coupon} />
        </p>
      )}
      <div
        className={`flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4 ${narrow ? "pb-28" : ""}`}
      >
        <div className="overflow-hidden rounded-[1.6rem] bg-[#dcefd2] pb-3 text-center">
          {/* 上の 写真。原因さがしでは、昨日 変えた「お店の 写真」なので、出したり 消したり できる */}
          {(kaeta?.shashin ?? true) && (
            <img
              src={`${BASE_URL}img/ui/site-aoba.webp`}
              alt=""
              className={`w-full object-cover ${narrow ? `h-28 ${kaeta ? "object-[30%_60%]" : "object-[86%_60%]"}` : "h-40 object-[50%_55%]"}`}
              data-testid={kaeta ? "genin-photo" : undefined}
            />
          )}
          <p className={`px-3 pt-2 leading-[1.9] font-black ${narrow ? "text-lg" : "text-2xl"}`}>
            <RubyText text={site.hero} />
          </p>
          <p className="px-3 text-base leading-[1.9] font-bold">
            <RubyText text={site.lead} />
          </p>
          {!narrow && button && <div className="mt-2">{reserve}</div>}
        </div>
        <div className="flex items-center gap-3 rounded-[1.4rem] bg-white px-5 py-2.5 shadow-[var(--lift-s)]">
          <span className="text-3xl" aria-hidden>
            <EmojiPic ch="📍" />
          </span>
          <p className="text-base leading-[2] font-bold">
            <RubyText text={site.shop} />
            <br />
            <RubyText text={site.hours} />
          </p>
        </div>
        <p className="mt-auto text-right text-sm font-bold text-[#5c7a64]">
          © Aoba · {fixed ? site.version.after : site.version.before}
        </p>
      </div>

      {/* スマホの 幅: 下に はりつく 予約の 帯と、クーポンの 帯 */}
      {narrow && (
        <>
          {button && (
            <div className="absolute inset-x-0 bottom-0 z-10 bg-white/95 p-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]">
              {reserve}
            </div>
          )}
          {coupon && (
            <div
              className={`absolute inset-x-0 z-20 flex h-28 flex-col items-center ${fixed ? "pointer-events-none bottom-[72px] h-auto" : "bottom-0"} ${!kaeta ? "" : strong ? "border-4 border-dashed border-[#c14a38] bg-[#d9566b]/50" : "border-2 border-dashed border-[#d9566b] bg-[#d9566b]/20"}`}
              onClick={(e) => {
                // すきとおった 所を 押した とき（ボタンを 押した つもり）だけ。クーポンの 字は 押しても 何も しない
                // 原因さがしでは、帯の どこを 押しても 同じ
                if (!fixed && (kaeta || e.target === e.currentTarget)) onPress(false);
              }}
              data-testid="prod-coupon"
            >
              <span className="pointer-events-auto mt-1 rounded-full bg-[#c9405a] px-4 pt-2 pb-0.5 text-sm leading-snug font-extrabold text-white shadow">
                <EmojiPic ch="🎟️" /> <RubyText text={site.coupon} />
              </span>
            </div>
          )}
        </>
      )}

      {open && (
        <div
          className="absolute inset-0 z-30 grid place-items-center bg-[#47352b]/45 p-3"
          data-testid="prod-form"
        >
          <div className="pop w-full max-w-xs rounded-2xl bg-white p-4 shadow-[var(--lift-s)]">
            <p className="text-xl font-extrabold">
              <EmojiPic ch="📅" /> <RubyText text={site.form.title} />
            </p>
            <ul className="mt-1 text-base leading-[2] font-bold">
              {site.form.lines.map((l, i) => (
                <li key={i}>
                  <RubyText text={l} />
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="mt-2 min-h-11 w-full rounded-full bg-[#2f7d4b] pt-3 pb-1.5 text-lg leading-snug font-extrabold text-white"
              onClick={() => setOpen(false)}
              data-testid="prod-form-close"
            >
              <RubyText text={site.form.close} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import type { Incident } from "@/content/schema";
import type { KaetaState } from "@/lib/yoyaku";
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
      className={`min-h-11 rounded-full bg-[#2f6b45] font-extrabold text-white shadow-md hover:bg-[#245737] ${narrow ? "w-full py-2.5 text-lg" : "px-8 py-3 text-xl"}`}
      onClick={() => {
        if (!kaeta) setOpen(true);
        onPress(true);
      }}
      data-testid="prod-reserve"
    >
      📅 <RubyText text={site.button} />
    </button>
  );
  return (
    <div
      className="relative flex h-full flex-col overflow-hidden bg-[#f6fbf3] text-[#23412e]"
      data-testid="prod-site"
      data-fixed={fixed}
    >
      <div className="flex items-center justify-between gap-2 bg-[#2f6b45] px-4 py-2 text-white">
        <p className="text-lg font-extrabold">
          🍵 <RubyText text={site.name} />
        </p>
        {narrow ? (
          <span aria-hidden className="text-2xl">
            ☰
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
          className="bg-[#e25868] px-4 py-1 text-center text-sm font-extrabold text-white [&_rt]:text-white"
          data-testid="genin-coupon-top"
        >
          🎟️ <RubyText text={site.coupon} />
        </p>
      )}
      <div
        className={`flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4 ${narrow ? "pb-28" : ""}`}
      >
        <div className="rounded-2xl bg-gradient-to-br from-[#cfe8c4] to-[#9ccf9a] p-4 text-center">
          {!kaeta && (
            <p className="text-5xl" aria-hidden>
              🍵
            </p>
          )}
          {kaeta?.shashin && (
            <p
              className="mx-auto grid h-20 w-full max-w-[220px] place-items-center rounded-xl border-4 border-white bg-gradient-to-b from-[#bfe3f2] to-[#8dbb72] text-4xl shadow"
              aria-hidden
              data-testid="genin-photo"
            >
              🏡🌳
            </p>
          )}
          <p className="mt-1 text-xl leading-[2] font-extrabold">
            <RubyText text={site.hero} />
          </p>
          <p className="text-base leading-[2] font-bold">
            <RubyText text={site.lead} />
          </p>
          {!narrow && button && <div className="mt-2">{reserve}</div>}
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
          <span className="text-3xl" aria-hidden>
            📍
          </span>
          <p className="text-base leading-[2] font-bold">
            <RubyText text={site.shop} />
            <br />
            <RubyText text={site.hours} />
          </p>
        </div>
        <p className="mt-auto text-right text-xs font-bold text-[#5c7a64]">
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
              className={`absolute inset-x-0 z-20 flex h-28 flex-col items-center ${fixed ? "pointer-events-none bottom-[72px] h-auto" : "bottom-0"} ${!kaeta ? "" : strong ? "border-4 border-dashed border-[#b3261e] bg-[#e25868]/50" : "border-2 border-dashed border-[#e25868] bg-[#e25868]/20"}`}
              onClick={(e) => {
                // すきとおった 所を 押した とき（ボタンを 押した つもり）だけ。クーポンの 字は 押しても 何も しない
                // 原因さがしでは、帯の どこを 押しても 同じ
                if (!fixed && (kaeta || e.target === e.currentTarget)) onPress(false);
              }}
              data-testid="prod-coupon"
            >
              <span className="pointer-events-auto mt-1 rounded-full bg-[#e25868] px-4 py-1 text-sm font-extrabold text-white shadow">
                🎟️ <RubyText text={site.coupon} />
              </span>
            </div>
          )}
        </>
      )}

      {open && (
        <div
          className="absolute inset-0 z-30 grid place-items-center bg-black/35 p-3"
          data-testid="prod-form"
        >
          <div className="pop w-full max-w-xs rounded-2xl bg-white p-4 shadow-xl">
            <p className="text-xl font-extrabold">
              📅 <RubyText text={site.form.title} />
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
              className="mt-2 w-full rounded-full bg-[#2f6b45] py-2 font-extrabold text-white"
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

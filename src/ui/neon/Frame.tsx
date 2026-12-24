import type { ReactNode } from "react";
import { RubyText } from "@/ui/RubyText";

/** ネオンモールの 仕事の 画面の 入れ物（暗い 幕の 上に 1まい。Panels.tsx の 共通の 幕の 中で 使う）。 */
export function Frame({
  icon,
  title,
  testid,
  children,
  footer,
}: {
  icon: string;
  title: string;
  testid: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div
      className="pop text-ink flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-[26px] border-[3px] border-[#c9d3e0] bg-[#f5f8fc] shadow-2xl"
      data-testid={testid}
    >
      <header className="flex items-center gap-3 bg-[#2f4a6b] px-4 pt-2 pb-1 text-white">
        <span aria-hidden className="text-2xl">
          {icon}
        </span>
        <h3 className="text-xl font-extrabold">
          <RubyText text={title} />
        </h3>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3 sm:p-4 [&>*]:shrink-0">
        {children}
      </div>
      {footer && (
        <footer className="flex flex-wrap items-center justify-end gap-3 border-t-2 border-[#dbe3ee] bg-white p-3">
          {footer}
        </footer>
      )}
    </div>
  );
}

/** 3D を 見ながら 使う 画面の 入れ物（下に 出す。画面を 暗く しない）。 */
export function Sheet({ testid, children }: { testid: string; children: ReactNode }) {
  return (
    <div
      className="pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center p-2 sm:p-5"
      data-testid={testid}
    >
      <div className="glass-rainbow pop text-ink flex max-h-[min(70dvh,var(--panel-h))] w-full max-w-3xl flex-col gap-3 overflow-y-auto overscroll-contain rounded-[26px] p-3.5 sm:p-5 [&>*]:shrink-0">
        {children}
      </div>
    </div>
  );
}

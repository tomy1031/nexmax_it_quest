import { useEffect, useId, useRef } from "react";
import { BASE_URL } from "@/lib/env";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { IconClose } from "@/ui/icons";

/**
 * クレジット（タイトルの 右下の 小さい 文字から 開く）。
 * OtoLogic（CC BY 4.0）は、名前・ライセンス・直した ことを 書くのが 使う 条件。全部の 一覧は credits.txt。
 */
const SOUND = { name: "OtoLogic", url: "https://otologic.jp", note: "CC BY 4.0 / edited" };
const MODELS = [
  { name: "Polyfork", url: "https://polyfork.dev", note: "CC BY 4.0" },
  { name: "Free Game 3D Assets", url: "https://3d.freegameui.net", note: "CC0" },
];

export function CreditsDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="veil absolute inset-0 z-50 grid place-items-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="pop text-ink relative w-full max-w-md rounded-[var(--r-card)] border-4 border-white bg-[var(--paper)] px-7 py-6 shadow-[var(--lift)]"
        onClick={(e) => e.stopPropagation()}
        data-testid="credits-dialog"
      >
        <h2 id={titleId} className="mb-4 text-2xl font-black">
          <RubyText text={t("title.credits")} />
        </h2>
        <button
          ref={closeRef}
          type="button"
          className="close-round absolute -top-4 -right-4"
          onClick={onClose}
          aria-label={t("hud.close")}
          title={t("hud.close")}
          data-testid="credits-close"
        >
          <IconClose className="h-5 w-5" />
        </button>
        <div className="flex flex-col gap-4">
          <Group title={t("title.creditsSound")} rows={[SOUND]} />
          <Group title={t("title.creditsModel")} rows={MODELS} />
          <a
            href={`${BASE_URL}credits.txt`}
            target="_blank"
            rel="noreferrer"
            className="text-cocoa self-start text-sm font-bold underline"
          >
            <RubyText text={t("title.creditsAll")} />
          </a>
        </div>
      </div>
    </div>
  );
}

function Group({
  title,
  rows,
}: {
  title: string;
  rows: { name: string; url: string; note: string }[];
}) {
  return (
    <section>
      <h3 className="text-cocoa mb-1 text-base font-extrabold">
        <RubyText text={title} />
      </h3>
      <ul className="flex flex-col gap-1">
        {rows.map((r) => (
          <li key={r.name} className="text-base">
            <a href={r.url} target="_blank" rel="noreferrer" className="font-bold underline">
              {r.name}
            </a>{" "}
            <span className="text-cocoa text-sm">（{r.note}）</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

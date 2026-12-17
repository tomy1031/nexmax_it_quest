import { useLayoutEffect, useRef, useState } from "react";
import { GUIDED_PASS, GUIDED_RIDES, OSAKA_RAIL_EXAMPLES } from "@/lib/guided-commute";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { RouteMap } from "@/ui/hud/RouteMap";

export function CommuteGuide({ onDone }: { onDone: () => void }) {
  const dialog = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"guide" | "local" | "osaka">("guide");
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const overlay = dialog.current?.closest<HTMLElement>("[data-route-quiz-overlay]");
    const toolbar = overlay?.parentElement?.querySelector<HTMLElement>("[data-stage-toolbar]");
    if (!overlay || !toolbar) return;
    const measure = () => {
      const bottom = toolbar.getBoundingClientRect().bottom - overlay.getBoundingClientRect().top;
      overlay.style.setProperty("--route-toolbar-gap", `${Math.ceil(bottom) + 6}px`);
    };
    measure();
    const size = new ResizeObserver(measure);
    size.observe(toolbar);
    return () => size.disconnect();
  }, []);

  const switchView = (next: typeof view) => {
    setView(next);
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  };

  const basic = view === "guide";
  return (
    <div
      ref={dialog}
      className="it-route-quiz glass-rainbow pop text-ink flex max-h-[94dvh] w-full max-w-4xl flex-col gap-2 overflow-hidden rounded-[30px] p-4 sm:p-5"
      data-testid="commute-guide"
    >
      <h2
        ref={heading}
        tabIndex={-1}
        className="it-route-quiz__title text-xl font-extrabold focus:outline-none"
      >
        <RubyText
          text={t(basic ? "guide.title" : view === "local" ? "menu.routemap" : "guide.osaka")}
        />
      </h2>
      {basic ? (
        <div className="min-h-0 overflow-auto" data-testid="commute-summary">
          <p className="mb-2 rounded-2xl bg-[#1d5d70] px-3 py-2 font-extrabold text-white">
            <RubyText text={t("guide.dest", { station: GUIDED_PASS.to.name })} />
          </p>
          <ol className="grid gap-1.5 sm:grid-cols-2" aria-label={t("guide.title")}>
            {GUIDED_RIDES.map(({ line, from, to }, i) => (
              <li
                key={line.id}
                className="cream-box flex items-center gap-2 rounded-2xl px-2.5 py-1.5 font-bold"
              >
                <span
                  className="shrink-0 rounded-full bg-white px-2 py-0.5 font-black"
                  style={{ border: `2px solid ${line.color}` }}
                >
                  {line.letter}
                </span>
                <div>
                  <p>
                    <RubyText text={line.name} />
                  </p>
                  <p>
                    <RubyText
                      text={t(
                        i < GUIDED_RIDES.length - 1 ? "guide.rideTransfer" : "guide.rideEnd",
                        { from: from.name, to: to.name },
                      )}
                    />
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : view === "local" ? (
        <div
          className="it-route-quiz__board rounded-2xl border-2 border-[#e6d4b3] bg-white"
          data-testid="routemap-box"
        >
          <RouteMap here={GUIDED_PASS.from.id} fit initialStation={GUIDED_PASS.from.id} />
        </div>
      ) : (
        <OsakaRailOverview />
      )}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        {basic ? (
          <>
            <button
              className="btn btn-primary"
              type="button"
              onClick={onDone}
              data-testid="commute-to-ticket"
            >
              <RubyText text={t("guide.ticket")} />
            </button>
            <button
              className="btn btn-sub"
              type="button"
              onClick={() => switchView("local")}
              data-testid="commute-open-map"
            >
              <RubyText text={t("guide.openMap")} />
            </button>
          </>
        ) : (
          <>
            <button
              className="btn btn-sub"
              type="button"
              onClick={() => switchView("guide")}
              data-testid="commute-back"
            >
              <RubyText text={t("guide.back")} />
            </button>
            {view === "local" && (
              <button
                className="btn btn-sub"
                type="button"
                onClick={() => switchView("osaka")}
                data-testid="commute-open-osaka"
              >
                <RubyText text={t("guide.osaka")} />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function OsakaRailOverview() {
  return (
    <div
      className="min-h-0 overflow-auto rounded-2xl border border-[#e6d4b3] bg-white p-2.5"
      data-testid="osaka-rail-overview"
    >
      <p className="mb-2 text-xs font-bold text-slate-700">
        <RubyText text={t("guide.osakaNote")} />
      </p>
      <ul className="grid gap-2">
        {OSAKA_RAIL_EXAMPLES.map((line) => (
          <li key={line.short} className="rounded-xl bg-[#f5f5f2] px-2.5 py-2">
            <p className="flex items-center gap-2 text-sm font-black">
              <span
                className="rounded-full px-2 text-white"
                style={{ backgroundColor: line.color }}
              >
                {line.short}
              </span>
              <RubyText text={line.label} />
              <span className="text-xs font-bold">
                <RubyText text={line.operator} />
              </span>
            </p>
            <ol className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-2 text-xs font-bold">
              {line.stops.map((station, i) => (
                <li key={`${station}-${i}`} className="inline-flex items-center gap-1">
                  {i > 0 && (
                    <span
                      className="block w-2.5 border-t-2"
                      style={{ borderColor: line.color }}
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className="h-2 w-2 rounded-full border-2 bg-white"
                    style={{ borderColor: line.color }}
                    aria-hidden="true"
                  />
                  <RubyText text={station} />
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
    </div>
  );
}

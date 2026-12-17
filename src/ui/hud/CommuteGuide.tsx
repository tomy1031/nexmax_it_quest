import { useLayoutEffect, useRef, useState } from "react";
import { BASE_URL } from "@/lib/env";
import { OSAKA_RAIL_EXAMPLES } from "@/lib/guided-commute";
import {
  findPracticeRoute,
  getPracticeRoute,
  matchesPracticeDestination,
  PRACTICE_ROUTE,
  type PracticeRoute,
} from "@/lib/navigation-practice";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { NavigationMap } from "@/ui/hud/NavigationMap";
import { RouteMap } from "@/ui/hud/RouteMap";
import "./CommuteGuide.css";

type Step = "place" | "mode" | "routes";
type Info = "area" | "osaka";

export function CommuteGuide({
  onDone,
  referenceOnly = false,
}: {
  onDone: () => void;
  referenceOnly?: boolean;
}) {
  const priorRoute = useGame((s) => s.commuteRoute);
  const remember = useGame((s) => s.setCommuteRoute);
  const saved = getPracticeRoute(priorRoute);
  const [step, setStep] = useState<Step>(saved ? "routes" : "place");
  const [query, setQuery] = useState(saved ? saved.pass.to.name : "");
  const [destinationPicked, setDestinationPicked] = useState(Boolean(saved));
  const [route, setRoute] = useState<PracticeRoute | undefined>(saved);
  const [details, setDetails] = useState(Boolean(saved));
  const [wrongMode, setWrongMode] = useState(false);
  const [reference, setReference] = useState<Info | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const primaryScroll = useRef<HTMLDivElement>(null);
  const scrollBeforeReference = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const routeButton = useRef<HTMLButtonElement>(null);
  const trainButton = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLButtonElement>(null);
  const referenceTitle = useRef<HTMLHeadingElement>(null);
  const refButton = useRef<HTMLButtonElement>(null);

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

  const pick = () => {
    setDestinationPicked(true);
    setQuery(PRACTICE_ROUTE.pass.to.name);
    requestAnimationFrame(() => routeButton.current?.focus({ preventScroll: true }));
  };
  const edit = () => {
    setStep("place");
    setDestinationPicked(false);
    setRoute(undefined);
    setDetails(false);
    setWrongMode(false);
    requestAnimationFrame(() => input.current?.focus());
  };
  const showModes = () => {
    setStep("mode");
    requestAnimationFrame(() => trainButton.current?.focus({ preventScroll: true }));
  };
  const train = () => {
    setWrongMode(false);
    const found = findPracticeRoute(
      PRACTICE_ROUTE.pass.from.id,
      PRACTICE_ROUTE.pass.to.id,
      "train",
    );
    if (found) {
      setRoute(found);
      setDetails(false);
      setStep("routes");
      requestAnimationFrame(() => {
        if (primaryScroll.current) primaryScroll.current.scrollTop = 0;
        result.current?.focus({ preventScroll: true });
      });
    }
  };
  const openReference = () => {
    scrollBeforeReference.current = primaryScroll.current?.scrollTop ?? 0;
    setReference("osaka");
    requestAnimationFrame(() => referenceTitle.current?.focus({ preventScroll: true }));
  };
  const closeReference = () => {
    setReference(null);
    requestAnimationFrame(() => {
      if (primaryScroll.current) primaryScroll.current.scrollTop = scrollBeforeReference.current;
      refButton.current?.focus({ preventScroll: true });
    });
  };
  const useRoute = () => {
    if (!route || !details) return;
    if (!referenceOnly) remember(route.id);
    onDone();
  };

  const suggested = matchesPracticeDestination(query);
  return (
    <div
      ref={dialog}
      className={
        referenceOnly ? "it-route-quiz nav-panel nav-panel--embed" : "it-route-quiz nav-panel"
      }
      data-testid="commute-guide"
      aria-label={t("nav.app")}
      onKeyDown={(event) => {
        if (reference && event.key === "Escape") {
          event.stopPropagation();
          closeReference();
        }
      }}
    >
      <div className="nav-primary" hidden={Boolean(reference)}>
        <header className="nav-top">
          <span className="nav-brand">
            <i aria-hidden="true">◆</i>
            {t("nav.app")}
          </span>
          <span className="nav-training">
            <RubyText text={t("nav.practice")} />
          </span>
        </header>
        <div ref={primaryScroll} className="nav-layout" data-testid="navigation-layout">
          <div className="nav-sheet" data-testid="navigation-sheet">
            {step === "place" && (
              <>
                <h2>
                  <RubyText text={t("nav.findDestination")} />
                </h2>
                <p className="nav-note">
                  <RubyText text={t("nav.companyTask")} />
                </p>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (suggested) pick();
                  }}
                >
                  <label htmlFor="nav-destination">
                    <RubyText text={t("nav.destination")} />
                  </label>
                  <input
                    ref={input}
                    id="nav-destination"
                    maxLength={80}
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setDestinationPicked(false);
                    }}
                    placeholder={t("nav.placeholder")}
                    autoComplete="off"
                    data-testid="nav-destination"
                  />
                </form>
                {!destinationPicked && suggested && (
                  <button
                    type="button"
                    className="nav-place"
                    data-testid="nav-place"
                    onClick={pick}
                  >
                    <span aria-hidden="true" className="nav-place-dot">
                      ●
                    </span>
                    <span>
                      <strong>
                        <RubyText
                          text={t("nav.companyPlace", { station: PRACTICE_ROUTE.pass.to.name })}
                        />
                      </strong>
                      <small>
                        <RubyText text={t("nav.companyStation")} />
                      </small>
                    </span>
                  </button>
                )}
                {!suggested && (
                  <p role="status" className="nav-note" data-testid="nav-empty">
                    <RubyText text={t("nav.noPlace")} />
                  </p>
                )}
                {destinationPicked && (
                  <button
                    ref={routeButton}
                    type="button"
                    className="nav-action"
                    onClick={showModes}
                    data-testid="nav-directions"
                  >
                    <RubyText text={t("nav.directions")} />
                  </button>
                )}
              </>
            )}
            {step !== "place" && (
              <>
                <h2>
                  <RubyText text={t(step === "mode" ? "nav.chooseMode" : "nav.results")} />
                </h2>
                <div className="nav-endpoints">
                  <div>
                    <i aria-hidden="true">●</i>
                    <span>
                      <RubyText text={t("nav.origin")} />
                    </span>
                    <strong>
                      <RubyText
                        text={t("nav.stationNamed", { station: PRACTICE_ROUTE.pass.from.name })}
                      />
                    </strong>
                  </div>
                  <div>
                    <i aria-hidden="true">◆</i>
                    <span>
                      <RubyText text={t("nav.destination")} />
                    </span>
                    <strong>
                      <RubyText
                        text={t("nav.stationNamed", { station: PRACTICE_ROUTE.pass.to.name })}
                      />
                    </strong>
                  </div>
                </div>
                {step === "mode" ? (
                  <>
                    <div className="nav-modes">
                      <button
                        ref={trainButton}
                        type="button"
                        className="nav-action"
                        data-testid="nav-train"
                        onClick={train}
                      >
                        <RubyText text={t("nav.trainSearch")} />
                      </button>
                      <button
                        type="button"
                        className="nav-secondary"
                        onClick={() => setWrongMode(true)}
                        data-testid="nav-walk"
                      >
                        <RubyText text={t("nav.walk")} />
                      </button>
                    </div>
                    {wrongMode && (
                      <p role="status" className="nav-note">
                        <RubyText text={t("nav.onlyTrain")} />
                      </p>
                    )}
                  </>
                ) : (
                  route && (
                    <>
                      <button
                        type="button"
                        ref={result}
                        className="nav-result"
                        data-testid="nav-result"
                        aria-expanded={details}
                        onClick={() => setDetails(!details)}
                      >
                        <span className="nav-result-meta">
                          <strong>
                            <RubyText text={t("nav.practiceResult")} />
                          </strong>
                          <span>
                            <RubyText
                              text={t("nav.transferCount", { count: route.pass.via.length })}
                            />
                          </span>
                        </span>
                        <span className="nav-result-lines">
                          {route.rides.map(({ line }) => (
                            <LineChip key={line.id} line={line} />
                          ))}
                        </span>
                        <small>
                          <RubyText text={t(details ? "nav.hideDetails" : "nav.details")} />
                        </small>
                      </button>
                      {details && <RouteDetails route={route} />}
                    </>
                  )
                )}
                <button type="button" className="nav-link" onClick={edit} data-testid="nav-edit">
                  <RubyText text={t("nav.edit")} />
                </button>
              </>
            )}
          </div>
          <NavigationMap route={route} referenceOnly={referenceOnly} />
        </div>
        <footer className="nav-bottom">
          <button
            ref={refButton}
            type="button"
            className="nav-link"
            onClick={openReference}
            data-testid="nav-reference"
          >
            <RubyText text={t("nav.otherLines")} />
          </button>
          {!referenceOnly && route && details && (
            <button
              type="button"
              className="nav-action"
              onClick={useRoute}
              data-testid="commute-to-ticket"
            >
              <RubyText text={t("nav.toMachine")} />
            </button>
          )}
          {referenceOnly && (
            <button
              type="button"
              className="nav-secondary"
              onClick={onDone}
              data-testid="nav-close"
            >
              <RubyText text={t("hud.close")} />
            </button>
          )}
        </footer>
      </div>
      {reference && (
        <div className="nav-reference" data-testid="nav-reference-panel">
          <header className="nav-top">
            <h2 ref={referenceTitle} tabIndex={-1}>
              <RubyText text={t("nav.referenceTitle")} />
            </h2>
            <button
              type="button"
              className="nav-secondary"
              onClick={closeReference}
              data-testid="nav-reference-close"
            >
              <RubyText text={t("nav.referenceBack")} />
            </button>
          </header>
          <div role="group" className="nav-reference-tabs" aria-label={t("nav.referenceTitle")}>
            <button
              type="button"
              className="nav-secondary"
              aria-pressed={reference === "osaka"}
              onClick={() => setReference("osaka")}
              data-testid="nav-reference-osaka"
            >
              <RubyText text={t("guide.osaka")} />
            </button>
            <button
              type="button"
              className="nav-secondary"
              aria-pressed={reference === "area"}
              onClick={() => setReference("area")}
              data-testid="nav-reference-local"
            >
              <RubyText text={t("menu.routemap")} />
            </button>
          </div>
          {reference === "osaka" ? (
            <OsakaRailOverview />
          ) : (
            <div className="it-route-quiz__board nav-local-map" data-testid="routemap-box">
              <RouteMap
                here={PRACTICE_ROUTE.pass.from.id}
                fit
                initialStation={PRACTICE_ROUTE.pass.from.id}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LineChip({ line }: { line: PracticeRoute["rides"][number]["line"] }) {
  return (
    <span className="nav-line-chip">
      <b style={{ borderColor: line.color }}>{line.letter}</b>
      <RubyText text={line.name} />
    </span>
  );
}

function RouteDetails({ route }: { route: PracticeRoute }) {
  return (
    <div className="nav-details" data-testid="nav-details">
      <ol>
        {route.rides.map(({ line, from, to, stations }, index) => (
          <li key={line.id}>
            <LineChip line={line} />
            <p>
              <RubyText text={t("nav.fromTo", { from: from.name, to: to.name })} />
            </p>
            <details>
              <summary>
                <RubyText text={t("nav.stops", { count: stations.length - 1 })} />
              </summary>
              <ol>
                {stations.map((station) => (
                  <li key={station.id}>
                    <RubyText text={station.name} />
                  </li>
                ))}
              </ol>
            </details>
            {index < route.rides.length - 1 && (
              <p className="nav-transfer">
                <RubyText text={t("nav.transferAt", { station: to.name })} />
              </p>
            )}
          </li>
        ))}
        {route.walkOffice && (
          <li className="nav-walking">
            <RubyText text={t("nav.walkLast", { station: route.pass.to.name })} />
          </li>
        )}
      </ol>
      <p className="nav-note">
        <RubyText text={t("nav.schematic")} />
      </p>
    </div>
  );
}

export function OsakaRailOverview() {
  return (
    <div className="nav-reference-scroll" data-testid="osaka-rail-overview">
      <p className="nav-note">
        <RubyText text={t("guide.osakaNote")} />
      </p>
      <p className="nav-note nav-reference-swipe">
        <RubyText text={t("nav.swipeMap")} />
      </p>
      <div className="nav-reference-image" tabIndex={0} aria-label={t("nav.referenceAlt")}>
        <img
          src={`${BASE_URL}img/ui/osaka-rail-study.svg`}
          alt={t("nav.referenceAlt")}
          loading="lazy"
          decoding="async"
        />
      </div>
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

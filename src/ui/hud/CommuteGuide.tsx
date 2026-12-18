import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { BASE_URL } from "@/lib/env";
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
import "./CommuteGuide.css";

type Step = "place" | "mode" | "routes";

export function CommuteGuide({
  onDone,
  referenceOnly = false,
  evening = false,
}: {
  onDone: () => void;
  referenceOnly?: boolean;
  evening?: boolean;
}) {
  const priorRoute = useGame((s) => s.commuteRoute);
  const remember = useGame((s) => s.setCommuteRoute);
  const saved = evening ? undefined : getPracticeRoute(priorRoute);
  const [step, setStep] = useState<Step>(saved ? "routes" : "place");
  const [query, setQuery] = useState(saved ? saved.pass.to.name : "");
  const [destinationPicked, setDestinationPicked] = useState(Boolean(saved));
  const [route, setRoute] = useState<PracticeRoute | undefined>(saved);
  const [selected, setSelected] = useState(Boolean(saved));
  const [wrongMode, setWrongMode] = useState(false);
  const [reference, setReference] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const primaryScroll = useRef<HTMLDivElement>(null);
  const itineraryScroll = useRef<HTMLDivElement>(null);
  const scrollBeforeReference = useRef({ layout: 0, sheet: 0 });
  const input = useRef<HTMLInputElement>(null);
  const routeButton = useRef<HTMLButtonElement>(null);
  const trainButton = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLButtonElement>(null);
  const ticket = useRef<HTMLButtonElement>(null);
  const referenceClose = useRef<HTMLButtonElement>(null);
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
    setSelected(false);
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
      setSelected(false);
      setStep("routes");
      requestAnimationFrame(() => {
        if (primaryScroll.current) primaryScroll.current.scrollTop = 0;
        if (itineraryScroll.current) itineraryScroll.current.scrollTop = 0;
        result.current?.focus({ preventScroll: true });
      });
    }
  };
  const openReference = () => {
    scrollBeforeReference.current = {
      layout: primaryScroll.current?.scrollTop ?? 0,
      sheet: itineraryScroll.current?.scrollTop ?? 0,
    };
    setReference(true);
    requestAnimationFrame(() => referenceClose.current?.focus({ preventScroll: true }));
  };
  const closeReference = () => {
    setReference(false);
    requestAnimationFrame(() => {
      if (primaryScroll.current)
        primaryScroll.current.scrollTop = scrollBeforeReference.current.layout;
      if (itineraryScroll.current)
        itineraryScroll.current.scrollTop = scrollBeforeReference.current.sheet;
      refButton.current?.focus({ preventScroll: true });
    });
  };
  const selectRoute = () => {
    setSelected(true);
    requestAnimationFrame(() => ticket.current?.focus({ preventScroll: true }));
  };
  const useRoute = () => {
    if (!route || !selected) return;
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
      <div className="nav-primary" hidden={reference}>
        <header className="nav-top">
          <span className="nav-brand">
            <i aria-hidden="true">◆</i>
            {t("nav.app")}
          </span>
          <span className="nav-training">
            <RubyText text={t("nav.practice")} />
          </span>
        </header>
        <div
          ref={primaryScroll}
          className="nav-layout"
          data-testid="navigation-layout"
          data-nav-step={step}
        >
          <div ref={itineraryScroll} className="nav-sheet" data-testid="navigation-sheet">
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
                <div className="nav-step-heading">
                  <h2>
                    <RubyText text={t(step === "mode" ? "nav.chooseMode" : "nav.results")} />
                  </h2>
                  {route && (
                    <span className="nav-result-count">
                      <RubyText text={t("nav.transferCount", { count: route.pass.via.length })} />
                    </span>
                  )}
                </div>
                {step === "mode" && (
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
                )}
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
                  route && <RouteDetails route={route} />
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
          {!referenceOnly &&
            route &&
            (selected ? (
              <button
                ref={ticket}
                type="button"
                className="nav-action"
                onClick={useRoute}
                data-testid="commute-to-ticket"
              >
                <RubyText text={t("nav.toMachine")} />
              </button>
            ) : (
              <button
                ref={result}
                type="button"
                className="nav-action"
                onClick={selectRoute}
                data-testid="nav-result"
              >
                <RubyText text={t("nav.selectRoute")} />
              </button>
            ))}
          {referenceOnly && (
            <button
              type="button"
              className="nav-secondary"
              onClick={onDone}
              data-testid="nav-close"
            >
              <RubyText
                text={t(evening ? (route ? "nav.eveningDone" : "nav.eveningSkip") : "hud.close")}
              />
            </button>
          )}
        </footer>
      </div>
      {reference && (
        <div
          className="nav-reference"
          data-testid="nav-reference-panel"
          role="region"
          aria-label={t("nav.referenceTitle")}
        >
          <OsakaRailOverview closeRef={referenceClose} onClose={closeReference} />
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

type Ride = PracticeRoute["rides"][number];
type Station = Ride["from"];

function railColors(before?: string, after?: string): CSSProperties {
  return { "--rail-before": before, "--rail-after": after } as CSSProperties;
}

function StationName({ station, lines = [] }: { station: Station; lines?: Ride["line"][] }) {
  return (
    <span className="nav-station-name">
      <strong>
        <RubyText text={t("nav.stationNamed", { station: station.name })} />
      </strong>
      {lines.map((line) => {
        const code = station.numbers.find((number) => number.startsWith(line.letter));
        return (
          code && (
            <span key={code} className="nav-station-code" style={{ borderColor: line.color }}>
              {code}
            </span>
          )
        );
      })}
    </span>
  );
}

function RouteDetails({ route }: { route: PracticeRoute }) {
  const last = route.rides.at(-1);
  return (
    <section className="nav-details" data-testid="nav-details" aria-label={t("nav.results")}>
      <ol className="nav-itinerary">
        {route.rides.map(({ line, from, stations }, index) => {
          const previous = route.rides[index - 1];
          return (
            <Fragment key={line.id + from.id}>
              <li
                className="nav-itinerary-point"
                style={railColors(previous?.line.color, line.color)}
                data-step={previous ? "transfer" : "departure"}
              >
                <StationName station={from} />
                <span className="nav-itinerary-role">
                  <RubyText text={t(previous ? "nav.transferLabel" : "nav.origin")} />
                </span>
              </li>
              <li
                className="nav-itinerary-ride"
                style={railColors(line.color, line.color)}
                data-line={line.id}
              >
                <div className="nav-itinerary-line">
                  <LineChip line={line} />
                  <span className="nav-itinerary-count">
                    <RubyText text={t("nav.stationCount", { count: stations.length - 1 })} />
                  </span>
                </div>
              </li>
            </Fragment>
          );
        })}
        {last && (
          <li
            className={
              route.walkOffice
                ? "nav-itinerary-point nav-itinerary-arrival-walk"
                : "nav-itinerary-point"
            }
            style={railColors(last.line.color)}
            data-step="arrival"
          >
            <StationName station={last.to} />
            <span className="nav-itinerary-role">
              <RubyText text={t("nav.getOff")} />
            </span>
          </li>
        )}
        {route.walkOffice && (
          <>
            <li className="nav-itinerary-walk" data-step="walk">
              <RubyText text={t("nav.walkToOffice")} />
            </li>
            <li className="nav-itinerary-point nav-itinerary-destination" data-step="destination">
              <strong>
                <RubyText text={t("nav.office")} />
              </strong>
              <span className="nav-itinerary-role">
                <RubyText text={t("nav.destination")} />
              </span>
            </li>
          </>
        )}
      </ol>
      <details className="nav-station-details" data-testid="nav-station-details">
        <summary>
          <RubyText text={t("nav.stationDetails")} />
        </summary>
        {route.rides.map(({ line, stations, track }, index) => {
          const previous = route.rides[index - 1];
          return (
            <div key={line.id} className="nav-station-leg" data-testid={`nav-stops-${line.id}`}>
              <LineChip line={line} />
              <p className="nav-itinerary-direction">
                <RubyText text={track.direction} />
              </p>
              {previous && (
                <p className="nav-itinerary-direction">
                  <RubyText
                    text={t("nav.changeLines", { from: previous.line.name, to: line.name })}
                  />
                </p>
              )}
              <ol>
                {stations.map((station) => (
                  <li key={station.id}>
                    <StationName station={station} lines={[line]} />
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </details>
      <p className="nav-note nav-itinerary-note">
        <RubyText text={t("nav.schematic")} />
      </p>
    </section>
  );
}

const OSAKA_IMAGE = { width: 2758, height: 2219 };
const OSAKA_RAIL_SOURCE =
  "https://www.mlit.go.jp/sogoseisaku/transport/content/002011013.pdf#page=59";
const OSAKA_RAIL_LICENSE = "https://www.digital.go.jp/resources/open_data/public_data_license_v1.0";

function OsakaRailOverview({
  closeRef,
  onClose,
}: {
  closeRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [fitWidth, setFitWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const measure = () =>
      setFitWidth(
        Math.floor(
          Math.min(box.clientWidth, (box.clientHeight * OSAKA_IMAGE.width) / OSAKA_IMAGE.height),
        ),
      );
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(box);
    return () => resize.disconnect();
  }, []);
  const zoomBy = (multiplier: number) => {
    const box = scroller.current;
    if (!box) return;
    const x = (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth;
    const y = (box.scrollTop + box.clientHeight / 2) / box.scrollHeight;
    setZoom(Math.max(1, Math.min(6, zoom * multiplier)));
    requestAnimationFrame(() => {
      box.scrollTo(
        box.scrollWidth * x - box.clientWidth / 2,
        box.scrollHeight * y - box.clientHeight / 2,
      );
    });
  };
  return (
    <>
      <header className="nav-top nav-reference-top">
        <div className="nav-reference-controls">
          <button
            type="button"
            className="nav-secondary"
            aria-label={t("nav.zoomOut")}
            disabled={zoom === 1}
            onClick={() => zoomBy(1 / 1.5)}
            data-testid="osaka-zoom-out"
          >
            −
          </button>
          <button
            type="button"
            className="nav-secondary"
            aria-label={t("nav.zoomIn")}
            disabled={zoom === 6}
            onClick={() => zoomBy(1.5)}
            data-testid="osaka-zoom-in"
          >
            +
          </button>
        </div>
        <button
          ref={closeRef}
          type="button"
          className="nav-secondary"
          onClick={onClose}
          data-testid="nav-reference-close"
        >
          <RubyText text={t("hud.close")} />
        </button>
      </header>
      <div
        ref={scroller}
        className="nav-reference-image"
        data-testid="osaka-rail-overview"
        tabIndex={0}
        role="region"
        aria-label={t("nav.referenceTitle")}
      >
        <div className="nav-reference-art">
          <img
            src={`${BASE_URL}img/ui/osaka-rail-network-2026.webp`}
            alt={t("nav.referenceAlt")}
            decoding="async"
            width={OSAKA_IMAGE.width}
            height={OSAKA_IMAGE.height}
            style={fitWidth ? { width: Math.round(fitWidth * zoom) } : undefined}
          />
        </div>
      </div>
      <footer className="nav-reference-credit">
        <a href={OSAKA_RAIL_SOURCE} target="_blank" rel="noreferrer">
          <RubyText text={t("nav.referenceCredit")} />
        </a>
        <a href={OSAKA_RAIL_LICENSE} target="_blank" rel="noreferrer">
          PDL1.0
        </a>
        <span>
          <RubyText text={t("nav.referenceEdited")} />
        </span>
      </footer>
    </>
  );
}

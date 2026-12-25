import {
  useEffect,
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { BASE_URL } from "@/lib/env";
import { COMMUTE, fmt, planTrip, toMin, type Trip } from "@/lib/commute";
import { RECOMMENDED_LEAVE } from "@/lib/guided-commute";
import {
  findPracticeRoute,
  getPracticeRoute,
  matchesPracticeDestination,
  normalizePlace,
  PRACTICE_ROUTE,
  type PracticeRoute,
} from "@/lib/navigation-practice";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { NavigationMap } from "@/ui/hud/NavigationMap";
import "./CommuteGuide.css";
import { EmojiPic } from "@/ui/EmojiPic";

type TravelMode = "train" | "car" | "walk" | "bike";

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
  // 次の 朝の 駅では、調べ直さない。経路が 出た ところから 始めて、たしかめて 選ぶ（tomy さん 2026-12-22）
  const chosen = evening ? undefined : getPracticeRoute(priorRoute);
  const saved = evening || referenceOnly ? chosen : PRACTICE_ROUTE;
  const [query, setQuery] = useState(saved ? t("nav.placeholder") : "");
  const [mode, setMode] = useState<TravelMode>("train");
  const [route, setRoute] = useState<PracticeRoute | undefined>(saved);
  const [selected, setSelected] = useState(Boolean(chosen));
  const [hintOpen, setHintOpen] = useState(false);
  const [reference, setReference] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const primaryScroll = useRef<HTMLDivElement>(null);
  const itineraryScroll = useRef<HTMLDivElement>(null);
  const scrollBeforeReference = useRef({ layout: 0, sheet: 0 });
  const input = useRef<HTMLInputElement>(null);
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

  const searchTrain = (nextQuery = t("nav.placeholder")) => {
    setQuery(nextQuery);
    setMode("train");
    const found = findPracticeRoute(
      PRACTICE_ROUTE.pass.from.id,
      PRACTICE_ROUTE.pass.to.id,
      "train",
    );
    if (found) {
      setRoute(found);
      setSelected(false);
      requestAnimationFrame(() => {
        result.current?.focus({ preventScroll: true });
      });
    }
  };

  // 経路が 出たら、乗る → 乗りかえる → 降りる が はじめから 見える 所まで 送る。
  // 移動手段の ボタンと 入力の 欄が 上に あるので、送らないと 横に 広い 画面では 最初の 1駅しか 見えない。
  const shownRouteId = mode === "train" ? route?.id : undefined;
  useEffect(() => {
    const layout = primaryScroll.current;
    if (!shownRouteId || !layout) return;
    if (itineraryScroll.current) itineraryScroll.current.scrollTop = 0;
    const heading = layout.querySelector(".nav-step-heading");
    // せまい 画面（地図が 上・経路が 下）は、地図が 見える 先頭の まま
    const wide = window.matchMedia("(min-width: 39.01rem)").matches;
    layout.scrollTop =
      wide && heading
        ? layout.scrollTop +
          heading.getBoundingClientRect().top -
          layout.getBoundingClientRect().top -
          8
        : 0;
  }, [shownRouteId]);

  const pick = () => {
    searchTrain(t("nav.placeholder"));
  };

  const edit = () => {
    setQuery("");
    setRoute(undefined);
    setSelected(false);
    setMode("train");
    requestAnimationFrame(() => input.current?.focus());
  };

  const chooseMode = (nextMode: TravelMode) => {
    setMode(nextMode);
    if (nextMode === "train") {
      if (query.trim() && matchesPracticeDestination(query)) {
        searchTrain(query);
      } else if (route) {
        setRoute(PRACTICE_ROUTE);
      }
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
  const wrongMode = mode !== "train";
  const activeRoute = mode === "train" ? route : undefined;
  // 出発する 所。前の 日の 夜は 自宅（天王寺駅まで 歩く）。朝は 天王寺駅。
  // メニューから 開いた 地図は どこで 開くか 分からないので「現在地」と 言わない。
  const originAt = evening ? "home" : referenceOnly ? "reference" : "station";
  const originLabel = t(
    originAt === "home"
      ? "nav.originHome"
      : originAt === "station"
        ? "nav.originCurrent"
        : "nav.stationNamed",
    { station: PRACTICE_ROUTE.pass.from.name },
  );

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
            <i aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none">
                <path
                  d="M12 2.5C8.4 2.5 5.5 5.4 5.5 9c0 4.9 6.5 12.5 6.5 12.5S18.5 13.9 18.5 9c0-3.6-2.9-6.5-6.5-6.5z"
                  fill="#d9583b"
                />
                <circle cx="12" cy="9" r="2.7" fill="#ffffff" />
              </svg>
            </i>
            {t("nav.app")}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="nav-hint-btn"
              onClick={() => setHintOpen((v) => !v)}
              aria-expanded={hintOpen}
              data-testid="nav-hint-toggle"
            >
              <span aria-hidden="true">
                <EmojiPic ch="💡" />
              </span>
              <RubyText text={t(hintOpen ? "nav.hintHide" : "nav.hintToggle")} />
            </button>
            <span className="nav-training">
              <RubyText text={t("nav.practice")} />
            </span>
          </div>
        </header>
        <div
          ref={primaryScroll}
          className="nav-layout"
          data-testid="navigation-layout"
          data-nav-step={activeRoute ? "routes" : "place"}
        >
          <div ref={itineraryScroll} className="nav-sheet" data-testid="navigation-sheet">
            {/* Google マップ風の移動手段アイコンバー（電車を分かりやすく誘導） */}
            <div className="nav-mode-bar" role="tablist" aria-label={t("nav.chooseMode")}>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "train"}
                className={`nav-mode-tab nav-mode-tab--train ${mode === "train" ? "is-active" : "is-nudge"}`}
                data-testid="nav-train"
                onClick={() => chooseMode("train")}
              >
                <span className="nav-mode-icon" aria-hidden="true">
                  <EmojiPic ch="🚆" />
                </span>
                <span className="nav-mode-label">
                  <RubyText text={t("nav.train")} />
                </span>
                <span className="nav-mode-rec">
                  <RubyText text={t("nav.trainRecommended")} />
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "car"}
                className={`nav-mode-tab ${mode === "car" ? "is-active" : ""}`}
                data-testid="nav-car"
                onClick={() => chooseMode("car")}
              >
                <span className="nav-mode-icon" aria-hidden="true">
                  <EmojiPic ch="🚗" />
                </span>
                <span className="nav-mode-label">
                  <RubyText text={t("nav.car")} />
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "walk"}
                className={`nav-mode-tab ${mode === "walk" ? "is-active" : ""}`}
                data-testid="nav-walk"
                onClick={() => chooseMode("walk")}
              >
                <span className="nav-mode-icon" aria-hidden="true">
                  <EmojiPic ch="🚶" />
                </span>
                <span className="nav-mode-label">
                  <RubyText text={t("nav.walk")} />
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "bike"}
                className={`nav-mode-tab ${mode === "bike" ? "is-active" : ""}`}
                data-testid="nav-bike"
                onClick={() => chooseMode("bike")}
              >
                <span className="nav-mode-icon" aria-hidden="true">
                  <EmojiPic ch="🚲" />
                </span>
                <span className="nav-mode-label">
                  <RubyText text={t("nav.bike")} />
                </span>
              </button>
            </div>

            {/* Google マップ風の2段経路ボックス（現在地は自動認識・目的地入力のみで検索） */}
            <form
              className="nav-gmaps-box"
              onSubmit={(event) => {
                event.preventDefault();
                if (query.trim() && suggested) pick();
              }}
            >
              <div className="nav-gmaps-rail" aria-hidden="true">
                <span className="nav-gmaps-dot" />
                <span className="nav-gmaps-dots" />
                <span className="nav-gmaps-pin" />
              </div>
              <div className="nav-gmaps-fields">
                <div className="nav-origin-auto" data-testid="nav-origin-auto">
                  <strong>
                    <RubyText text={originLabel} />
                  </strong>
                  <small>
                    <RubyText
                      text={t(originAt === "reference" ? "nav.origin" : "nav.autoOrigin")}
                    />
                  </small>
                </div>
                <div className="nav-dest-row">
                  <label htmlFor="nav-destination" className="sr-only">
                    <RubyText text={t("nav.destination")} />
                  </label>
                  <input
                    ref={input}
                    id="nav-destination"
                    maxLength={80}
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      if (route) {
                        setRoute(undefined);
                        setSelected(false);
                      }
                    }}
                    placeholder={t("nav.placeholder")}
                    autoComplete="off"
                    data-testid="nav-destination"
                  />
                  {query && (
                    <button
                      type="button"
                      className="nav-clear-btn"
                      onClick={edit}
                      aria-label={t("nav.edit")}
                      data-testid="nav-edit"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            </form>

            {/* 打った 字に 合う 候補（入力の 欄の すぐ 下に 出る 一覧） */}
            {!activeRoute && !wrongMode && query.trim() && suggested && (
              <DestinationSuggestions query={query} onPick={pick} />
            )}

            {/* ヒントパネル（検索欄のすぐ下に展開＋ワンタップ入力補助） */}
            {hintOpen && (
              <div className="nav-hint-box" data-testid="nav-hint-box">
                <p>
                  <RubyText text={t("nav.hintBody")} />
                </p>
                <button
                  type="button"
                  className="nav-hint-fill"
                  onClick={pick}
                  data-testid="nav-hint-fill"
                >
                  <RubyText text={t("nav.hintFill")} />
                </button>
              </div>
            )}

            {/* 電車以外の移動手段を選んだときの誘導ナビゲーション */}
            {wrongMode && (
              <div className="nav-mode-alert" role="status" data-testid="nav-mode-alert">
                <p>
                  <RubyText text={t("nav.onlyTrain")} />
                </p>
                <button
                  type="button"
                  className="nav-action"
                  onClick={() => {
                    if (route || (query.trim() && suggested))
                      searchTrain(query || t("nav.placeholder"));
                    else setMode("train");
                  }}
                  data-testid="nav-switch-train"
                >
                  <span aria-hidden="true">
                    <EmojiPic ch="🚆" />{" "}
                  </span>
                  <RubyText text={t("nav.switchToTrain")} />
                </button>
              </div>
            )}

            {/* 候補カード（目的地を入力または空のときにワンタップで経路検索） */}
            {!activeRoute && !wrongMode && (
              <>
                {!query.trim() ? (
                  <button
                    type="button"
                    className="nav-place"
                    data-testid="nav-place"
                    onClick={pick}
                  >
                    <span aria-hidden="true" className="nav-place-pin">
                      <EmojiPic ch="📍" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong>
                        <RubyText
                          text={t("nav.companyPlace", { station: PRACTICE_ROUTE.pass.to.name })}
                        />
                      </strong>
                      <small>
                        <RubyText text={t("nav.companyStation")} />
                      </small>
                    </span>
                    <span className="nav-place-go">
                      <RubyText text={t("nav.directions")} /> →
                    </span>
                  </button>
                ) : (
                  !suggested && (
                    <p role="status" className="nav-note" data-testid="nav-empty">
                      <RubyText text={t("nav.noPlace")} />
                    </p>
                  )
                )}
              </>
            )}

            {/* 経路結果 */}
            {activeRoute && (
              <>
                <div className="nav-step-heading">
                  <h2>
                    <RubyText text={t("nav.results")} />
                  </h2>
                  <span className="nav-result-count">
                    <RubyText
                      text={t("nav.transferCount", { count: activeRoute.pass.via.length })}
                    />
                  </span>
                </div>
                <RouteDetails
                  route={activeRoute}
                  fromHome={originAt === "home"}
                  // メニューから 開いた 地図は、いつ 出るか 分からないので 時刻を 出さない
                  trip={originAt === "reference" ? undefined : planTrip(RECOMMENDED_LEAVE)}
                />
              </>
            )}
          </div>
          <NavigationMap route={activeRoute} originAt={originAt} />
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
            activeRoute &&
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
                text={t(
                  evening ? (activeRoute ? "nav.eveningDone" : "nav.eveningSkip") : "hud.close",
                )}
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

/** 打った 字に 合う 行き先の 一覧。打った 字の 所は 色を 変える。 */
function DestinationSuggestions({ query, onPick }: { query: string; onPick: () => void }) {
  const typed = normalizePlace(query);
  const station = PRACTICE_ROUTE.pass.to;
  const stationNames = [station.name, station.en, t("nav.stationKana")];
  const byStation = stationNames.some((name) => normalizePlace(name).startsWith(typed));
  const company = t("nav.office");
  const hit = normalizePlace(company).startsWith(typed) ? query.trim().length : 0;
  return (
    <ul className="nav-suggest" data-testid="nav-suggest" aria-label={t("nav.destination")}>
      <li>
        <button type="button" className="nav-suggest-item" data-testid="nav-place" onClick={onPick}>
          <span aria-hidden="true">
            <EmojiPic ch="📍" />
          </span>
          <span className="min-w-0 flex-1">
            <strong>
              {hit > 0 ? (
                <>
                  <mark>{company.slice(0, hit)}</mark>
                  {company.slice(hit)}
                </>
              ) : (
                <RubyText text={company} />
              )}
            </strong>
            <small>
              <RubyText text={t("nav.companyNear", { station: station.name })} />
            </small>
          </span>
        </button>
      </li>
      {byStation && (
        <li>
          <button
            type="button"
            className="nav-suggest-item"
            data-testid="nav-suggest-station"
            onClick={onPick}
          >
            <span aria-hidden="true">
              <EmojiPic ch="🚇" />
            </span>
            <span className="min-w-0 flex-1">
              <strong>
                <RubyText text={t("nav.stationNamed", { station: station.name })} />
              </strong>
              <small>
                <RubyText text={t("nav.stationOfCompany")} />
              </small>
            </span>
          </button>
        </li>
      )}
    </ul>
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

function TimeTag({ label, at }: { label: UiKey; at: number | undefined }) {
  if (at === undefined) return null;
  return (
    <b className="nav-time">
      <RubyText text={t(label, { time: fmt(at) })} />
    </b>
  );
}

function RouteDetails({
  route,
  fromHome,
  trip,
}: {
  route: PracticeRoute;
  fromHome: boolean;
  trip: Trip | undefined;
}) {
  const last = route.rides.at(-1);
  return (
    <section className="nav-details" data-testid="nav-details" aria-label={t("nav.results")}>
      {trip && (
        <p className="nav-summary" data-testid="nav-times">
          <RubyText
            text={t(fromHome ? "nav.summaryHome" : "nav.summaryStation", {
              leave: fmt(trip.leave),
              train: fmt(trip.rides[0]?.depart ?? trip.atStation),
              arrive: fmt(trip.arrive),
            })}
          />{" "}
          <RubyText text={t("nav.early", { n: toMin(COMMUTE.start) - trip.arrive })} />
        </p>
      )}
      <ol className="nav-itinerary">
        {fromHome && route.rides[0] && (
          <>
            <li className="nav-itinerary-point nav-itinerary-home" data-step="home">
              <strong>
                <RubyText text={t("nav.home")} />
              </strong>
              <TimeTag label="nav.leaveTime" at={trip?.leave} />
              <span className="nav-itinerary-role">
                <RubyText text={t("nav.origin")} />
              </span>
            </li>
            <li className="nav-itinerary-walk" data-step="walk-home">
              <RubyText text={t("nav.walkToStation", { station: route.rides[0].from.name })} />
            </li>
          </>
        )}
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
                {previous && <TimeTag label="nav.arriveTime" at={trip?.rides[index - 1]?.arrive} />}
                <TimeTag label="nav.departTime" at={trip?.rides[index]?.depart} />
                <span className="nav-itinerary-role">
                  <RubyText
                    text={t(
                      previous ? "nav.transferLabel" : fromHome ? "nav.getOnHere" : "nav.origin",
                    )}
                  />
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
            <TimeTag label="nav.arriveTime" at={trip?.rides.at(-1)?.arrive} />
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
              <TimeTag label="nav.arriveTime" at={trip?.arrive} />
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

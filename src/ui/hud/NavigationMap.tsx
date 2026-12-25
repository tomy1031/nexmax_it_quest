import { mapPoint, PRACTICE_ROUTE, type PracticeRoute } from "@/lib/navigation-practice";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { useId } from "react";

const W = 620;
const H = 390;

type Label = {
  x: number;
  y: number;
  text: string;
  type: "current" | "boarding" | "transfer" | "station" | "office";
};

/** 自作の案内図。検索前は今いる駅だけ、検索後は使う線と移動する駅だけ表示。 */
export function NavigationMap({
  route,
  originAt,
}: {
  route?: PracticeRoute;
  /** home = 自宅（天王寺駅まで 歩く）／station = いま 天王寺駅／reference = 見るだけの 地図。 */
  originAt: "home" | "station" | "reference";
}) {
  const grid = useId();
  const start = mapPoint(PRACTICE_ROUTE.pass.from);
  const end = mapPoint(PRACTICE_ROUTE.pass.to);
  const office = { x: end.x - 86, y: end.y - 24 };
  // 自宅は 天王寺駅の 少し 外（歩いて 行く）
  const home = { x: start.x + 40, y: start.y - 40 };
  const labels: Label[] = [
    originAt === "home"
      ? { ...home, type: "current", text: PRACTICE_ROUTE.pass.from.name }
      : { ...start, type: "current", text: PRACTICE_ROUTE.pass.from.name },
  ];
  if (route) {
    if (originAt === "home")
      labels.push({ ...start, type: "boarding", text: PRACTICE_ROUTE.pass.from.name });
    labels.push(
      ...route.pass.via.map((station): Label => ({
        ...mapPoint(station),
        text: t("nav.transferMap", { station: station.name }),
        type: "transfer",
      })),
      { ...end, type: "station", text: route.pass.to.name },
    );
    if (route.walkOffice) labels.push({ ...office, type: "office", text: t("nav.office") });
  }
  return (
    <figure className={route ? "nav-map" : "nav-map nav-map--locator"} data-testid="navigation-map">
      <div className="nav-map-art">
        <svg viewBox={`0 0 ${W} ${H}`} className="nav-map-svg" aria-hidden="true">
          <defs>
            <pattern
              id={grid}
              width="64"
              height="47"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-9)"
            >
              <rect width="64" height="47" fill="#eef1e7" />
              <path d="M0 0H64M0 0V47" stroke="#dde3d7" strokeWidth="10" />
              <path d="M0 0H64M0 0V47" stroke="#fff" strokeWidth="7" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill={`url(#${grid})`} />
          <path
            d="M-12 239 Q130 212 212 237T376 244T638 211"
            fill="none"
            stroke="#b7dfed"
            strokeWidth="25"
          />
          <path
            d="M-12 221 Q130 194 212 219T376 226T638 193 M40 480L612 -32"
            fill="none"
            stroke="#fff"
            strokeWidth="8"
          />
          <path
            d="M32 322L86 305L113 340L63 356Z M478 62L523 50L552 89L503 101Z M492 280L566 264L580 297L509 309Z"
            fill="#d9eacd"
          />
          {route?.rides.map(({ line, stations }) => {
            const points = stations.map(mapPoint);
            const path = points.map(({ x, y }) => `${x},${y}`).join(" ");
            return (
              <g key={line.id} data-testid={`navigation-line-${line.id}`}>
                <polyline
                  points={path}
                  fill="none"
                  stroke="#fff"
                  strokeWidth="19"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={path}
                  fill="none"
                  stroke={line.color}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {points.slice(1, -1).map(({ x, y }) => (
                  <circle key={`${x}-${y}`} cx={x} cy={y} r="3.7" fill="#fff" />
                ))}
              </g>
            );
          })}
          {route && originAt === "home" && (
            <path
              data-testid="navigation-walk-home"
              d={`M ${home.x} ${home.y} V ${start.y} H ${start.x}`}
              fill="none"
              stroke="#5a463a"
              strokeWidth="5"
              strokeDasharray="1 8"
              strokeLinecap="round"
            />
          )}
          {route?.walkOffice && (
            <path
              data-testid="navigation-walk"
              d={`M ${end.x} ${end.y} h -35 V ${office.y} H ${office.x}`}
              fill="none"
              stroke="#5a463a"
              strokeWidth="5"
              strokeDasharray="1 8"
              strokeLinecap="round"
            />
          )}
          {labels.map(({ type, x, y }) =>
            type === "current" ? (
              <g key={type}>
                <circle cx={x} cy={y} r="18" fill="#2f7fc4" fillOpacity="0.2" />
                <circle cx={x} cy={y} r="9" fill="#2f7fc4" stroke="#fff" strokeWidth="3.5" />
              </g>
            ) : type === "office" ? (
              <g key={type} transform={`translate(${x}, ${y})`}>
                <path
                  d="M0 0 C-7 -9 -11 -14 -11 -20 A11 11 0 1 1 11 -20 C11 -14 7 -9 0 0 Z"
                  fill="#d9583b"
                  stroke="#fff"
                  strokeWidth="2.2"
                />
                <circle cx="0" cy="-20" r="4" fill="#fff" />
              </g>
            ) : (
              <circle
                key={type}
                cx={x}
                cy={y}
                r="8"
                fill="#fff"
                stroke="#2f7fc4"
                strokeWidth="3.5"
              />
            ),
          )}
        </svg>
        {labels.map(({ text, type, x, y }) => (
          <span
            key={`${type}-${text}`}
            className={`nav-map-label nav-map-label--${type}`}
            style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}
          >
            <RubyText
              text={
                type === "current"
                  ? t(
                      originAt === "home"
                        ? "nav.homeMap"
                        : originAt === "station"
                          ? "nav.currentMap"
                          : "nav.originMap",
                      { station: text },
                    )
                  : text
              }
            />
          </span>
        ))}
      </div>
      <figcaption className="nav-map-caption">
        {route ? (
          <>
            {route.rides.map(({ line }) => (
              <span key={line.id}>
                <i aria-hidden="true" style={{ backgroundColor: line.color }} />
                {line.letter} <RubyText text={line.name} />
              </span>
            ))}
            {route.walkOffice && (
              <span>
                <i className="nav-map-walk" aria-hidden="true" />
                <RubyText text={t("nav.walk")} />
              </span>
            )}
          </>
        ) : (
          <RubyText text={t("nav.mapBefore")} />
        )}
      </figcaption>
    </figure>
  );
}

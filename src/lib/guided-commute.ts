import metroJson from "@content/metro.json";
import placesJson from "@content/places.json";
import type { MetroFile, PlacesFile } from "@/content/schema";
import { COMMUTE } from "@/lib/commute";
import { t } from "@/lib/t";

const metro = metroJson as MetroFile;
const places = placesJson as PlacesFile;

/** この場面の推奨ルート。実際の時刻表で最短を調べる機能ではない。 */
export const RECOMMENDED_LEAVE = "8:00";

export const GUIDED_RIDES = COMMUTE.legs.map((leg) => {
  const line = metro.lines.find((entry) => entry.id === leg.line);
  const from = metro.stations.find((station) => station.id === leg.from);
  const to = metro.stations.find((station) => station.id === leg.to);
  const platform = places.platforms.find(
    (entry) => entry.station === leg.from && entry.line === leg.line,
  );
  const track = platform?.tracks.find((entry) => entry.direction === leg.direction);
  if (
    !line ||
    !from ||
    !to ||
    !track ||
    !line.stations.includes(from.id) ||
    !line.stations.includes(to.id)
  )
    throw new Error(`Invalid guided commute leg: ${leg.from} – ${leg.to} (${leg.line})`);
  return { line, from, to, track };
});

const first = GUIDED_RIDES[0]!;
const last = GUIDED_RIDES.at(-1)!;

export const GUIDED_PASS = {
  from: first.from,
  fromLine: first.line,
  via: GUIDED_RIDES.slice(0, -1).map((leg) => leg.to),
  to: last.to,
  toLine: last.line,
};

/** 追加の路線は学習用の抜粋。ゲーム内のルート・時刻・定期券は変えない。 */
export const OSAKA_RAIL_EXAMPLES = [
  {
    label: t("guide.rail.lineY"),
    operator: "Osaka Metro",
    short: "Y",
    color: "#0078ba",
    stops: [
      t("guide.rail.nishiUmeda"),
      t("guide.rail.hommachi"),
      t("guide.rail.namba"),
      t("guide.rail.daikokucho"),
      t("guide.rail.suminoekoen"),
    ],
  },
  {
    label: t("guide.rail.lineS"),
    operator: "Osaka Metro",
    short: "S",
    color: "#b61362",
    stops: [
      t("guide.rail.nodaHanshin"),
      t("guide.rail.awaza"),
      t("guide.rail.namba"),
      t("guide.rail.tsuruhashi"),
      t("guide.rail.minamiTatsumi"),
    ],
  },
  {
    label: t("guide.rail.loop"),
    operator: t("guide.rail.jrWest"),
    short: "O",
    color: "#a1372d",
    stops: [
      t("guide.rail.osaka"),
      t("guide.rail.kyobashi"),
      t("guide.rail.tsuruhashi"),
      t("guide.rail.tennoji"),
      t("guide.rail.bentencho"),
      t("guide.rail.nishikujo"),
      t("guide.rail.osaka"),
    ],
  },
  {
    label: t("guide.rail.nankaiLine"),
    operator: t("guide.rail.nankai"),
    short: "NK",
    color: "#1c5677",
    stops: [
      t("guide.rail.namba"),
      t("guide.rail.shinImamiya"),
      t("guide.rail.tengachaya"),
      t("guide.rail.sakai"),
      t("guide.rail.kishiwada"),
      t("guide.rail.izumisano"),
      t("guide.rail.wakayamashi"),
    ],
  },
];

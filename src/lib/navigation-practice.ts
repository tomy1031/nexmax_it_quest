import metroFile from "@content/metro.json";
import type { MetroFile } from "@/content/schema";
import { COMMUTE } from "@/lib/commute";
import { GUIDED_PASS, GUIDED_RIDES } from "@/lib/guided-commute";
import navigation from "@content/navigation-practice.json";

const metro = metroFile as MetroFile;
type Station = MetroFile["stations"][number];

/** 教材で案内→券売機→ホームまで確認済みの経路だけを返す。 */
export const PRACTICE_ROUTE = {
  id: "tennoji-hommachi-awaza",
  pass: GUIDED_PASS,
  rides: GUIDED_RIDES.map((ride) => {
    const stationIds = ride.line.stations;
    const start = stationIds.indexOf(ride.from.id);
    const end = stationIds.indexOf(ride.to.id);
    const ids = stationIds.slice(Math.min(start, end), Math.max(start, end) + 1);
    if (start > end) ids.reverse();
    const stations = ids.map((id) => metro.stations.find((station) => station.id === id)!);
    return { ...ride, stations };
  }),
  walkOffice: COMMUTE.walkOffice > 0,
} as const;
export type PracticeRoute = typeof PRACTICE_ROUTE;

export function getPracticeRoute(id: string | undefined) {
  return id === PRACTICE_ROUTE.id ? PRACTICE_ROUTE : undefined;
}

/** 全角・ひらがな・カタカナ・英字を区別せず、場所の候補を絞る。 */
export function normalizePlace(text: string): string {
  return text
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))
    .replace(/[\s・]+/g, "");
}

export function matchesPracticeDestination(text: string): boolean {
  const search = normalizePlace(text);
  return (
    !search ||
    [PRACTICE_ROUTE.pass.to.name, PRACTICE_ROUTE.pass.to.en, ...navigation.destinationAliases].some(
      (name) => normalizePlace(name).includes(search),
    )
  );
}

export function findPracticeRoute(origin: string, destination: string, mode: "train" | "walk") {
  if (
    origin === PRACTICE_ROUTE.pass.from.id &&
    destination === PRACTICE_ROUTE.pass.to.id &&
    mode === "train"
  )
    return PRACTICE_ROUTE;
  return undefined;
}

/** 学習用の図。公式の地図・地理座標・歩行ルートではない。 */
export const mapPoint = ({ x, y }: Station) => ({
  x: 178 + (x - 38) * 13.8,
  y: 118 + (y - 40) * 3.7,
});

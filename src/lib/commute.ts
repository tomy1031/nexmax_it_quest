import commuteJson from "@content/commute.json";
import type { CommuteData } from "@/content/schema";

/**
 * 家から 会社までの 行き方の 計算（前の 日の 夜の 地図の 画面と、次の 日の 入社式の 分かれ道。docs/design/18_行き方を調べる.md）。
 * 画面も 3D も 使わない 計算だけ。時刻・分の 数は content/commute.json（アプリの 中の 作り物）。
 */
export const COMMUTE = commuteJson as CommuteData;

/** 「8:05」→ 485（0時からの 分）。形が ちがう ときは NaN。 */
export function toMin(hm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!m) return Number.NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 485 →「8:05」。 */
export function fmt(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

/** first から every 分 ごとに 出る 電車で、at より 前でない いちばん 早い 時刻。 */
export function nextTrain(at: number, first: number, every: number): number {
  if (at <= first) return first;
  return first + Math.ceil((at - first) / every) * every;
}

/** 行き方の 1つ（電車に 乗る 所）。 */
export interface RideStep {
  line: string;
  from: string;
  to: string;
  direction: string;
  /** 駅を 出る 時刻・着く 時刻（分）。 */
  depart: number;
  arrive: number;
}

/** 家を 出る 時刻から 決まる 行き方の ぜんぶ。 */
export interface Trip {
  leave: number;
  /** 乗る 駅の ホームに 着く 時刻。 */
  atStation: number;
  rides: RideStep[];
  /** 会社（7階の 会場）に 着く 時刻。 */
  arrive: number;
  /** 家を 出てから 着くまでの 分。 */
  total: number;
  /** 着きたい 時刻（target）より おそい。 */
  late: boolean;
}

/** 家を 出る 時刻（「8:00」）→ 乗る 電車と 着く 時刻。 */
export function planTrip(leaveHm: string, data: CommuteData = COMMUTE): Trip {
  const leave = toMin(leaveHm);
  const atStation = leave + data.walkHome;
  let now = atStation;
  const rides: RideStep[] = [];
  data.legs.forEach((leg, i) => {
    if (i > 0) now += data.transfer;
    const depart = nextTrain(now, toMin(leg.first), leg.every);
    const arrive = depart + leg.ride;
    rides.push({
      line: leg.line,
      from: leg.from,
      to: leg.to,
      direction: leg.direction,
      depart,
      arrive,
    });
    now = arrive;
  });
  const arrive = now + data.walkOffice;
  return {
    leave,
    atStation,
    rides,
    arrive,
    total: arrive - leave,
    late: isLate(arrive, data),
  };
}

/** 着いた 時刻（分）が 着きたい 時刻（8:45）より おそいか。8:45 ちょうどは 間に 合う。 */
export function isLate(arrive: number, data: CommuteData = COMMUTE): boolean {
  return arrive > toMin(data.target);
}

/** 入社式が もう 始まって いるか（9:00 ちょうど から）。 */
export function afterStart(arrive: number, data: CommuteData = COMMUTE): boolean {
  return arrive >= toMin(data.start);
}

/** 台本の 変数（%leave%・%train%・%arrive%）。 */
export function tripVars(leaveHm: string, data: CommuteData = COMMUTE): Record<string, string> {
  const trip = planTrip(leaveHm, data);
  return {
    leave: fmt(trip.leave),
    train: fmt(trip.rides[0]?.depart ?? trip.atStation),
    arrive: fmt(trip.arrive),
  };
}

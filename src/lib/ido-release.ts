import { create } from "zustand";
import type { IdoPlan } from "@/content/schema";
import { idoPassers, type IdoGround } from "@/lib/ido";
import { COMPE_PLACE } from "@/lib/ido-happyo";
import { looksJapanese, normalizeJa } from "@/lib/voice-check";

/**
 * リリースの あと（ido-release。docs/design/19_案件の構成.md §27）の 画面に よらない 計算（tests/ido-release.test.ts）。
 * - 自分の 企画シート（立て札の 場所・値段）から、1日の 数を 決まった 式で 出す（全部 作り物）。
 * - 直し方を 1つ 選ぶと、次の 週の 数が 変わる。どの 直し方も 正解・不正解は ない（よく ふえる 物と、あまり 変わらない 物が ある）。
 */

/** 1日に 見る 時間（1時間の 人数 × 8）。 */
const HOURS = 8;
/** 前を 通った 人の うち、QR を 読む 人。 */
const QR_RATE = 0.05;
/** QR を 読んだ 人の うち、日本に 住む 人（日本語が 読める 人）。のこりは ほかの 国から 来た 人。 */
const HOME_RATE = 0.4;
const HOME_READ = 0.9;
const AWAY_READ = 0.3;
/** 英語の 文を 付けた あと、ほかの 国から 来た 人が 最後まで 読む 割合。 */
const AWAY_READ_EN = 0.8;
/** 買う 人の 割合は、10代・20代は 全体の 0.4倍、30代から 上は 1.6倍（学生には 高い）。 */
const YOUNG = 0.4;
const OLDER = 1.6;
/** 学生の 値段を 半分に した あとの 10代・20代。 */
const YOUNG_HALF = 1.2;
/** 立て札を 置いて いない スポットの 1時間の 人数。 */
const NO_SIGN = 40;

/** 直し方: 立て札を 動かす・英語の 文を 付ける・学生の 値段を 安く する。 */
export const FIX_IDS = ["fuda", "eigo", "gakusei"] as const;
export type FixId = (typeof FIX_IDS)[number];

export interface WeekSpot {
  id: string;
  name: string;
  /** 1日に 立て札の 前を 通った 人。 */
  passers: number;
}
export interface ReleaseWeek {
  spots: WeekSpot[];
  /** 前を 通った 人（合計）・QR を 読んだ 人・最後まで 読んだ 人・買った 人。 */
  passers: number;
  qr: number;
  read: number;
  buy: number;
  yen: number;
  /** どこから 来たか（QR を 読んだ 人 → 最後まで 読んだ 人）。 */
  home: { qr: number; read: number };
  away: { qr: number; read: number };
  /** 年（最後まで 読んだ 人 → 買った 人）。 */
  young: { read: number; buy: number };
  older: { read: number; buy: number };
}

/** 値段に 近い 行の「100人の うち 買う 人」。 */
function buyRate(price: number): number {
  const rows = COMPE_PLACE.kikaku!.prices;
  const row = rows.reduce((a, b) =>
    Math.abs(b.price - price) < Math.abs(a.price - price) ? b : a,
  );
  return row.buyers / 100;
}

function spotWeeks(ground: IdoGround, plan: IdoPlan): WeekSpot[] {
  return plan.spots.map((s) => ({
    id: s.id,
    name: s.name,
    // 人が ほとんど 通らない 所に 置いても 0には しない（1人も 来ない 店の 画面に しない）
    passers: Math.max(10, s.qr ? idoPassers(ground, s.qr.x, s.qr.z) : NO_SIGN) * HOURS,
  }));
}

/** 人が いちばん 少ない スポット・多い スポット（同じなら 先の 物）。 */
export const worstSpot = (w: ReleaseWeek): WeekSpot =>
  w.spots.reduce((a, b) => (b.passers < a.passers ? b : a));
export const bestSpot = (w: ReleaseWeek): WeekSpot =>
  w.spots.reduce((a, b) => (b.passers > a.passers ? b : a));

/** 1日の 数。fix を 渡すと、その 直し方の あとの 週。 */
export function releaseWeek(ground: IdoGround, plan: IdoPlan, fix: FixId | null): ReleaseWeek {
  let spots = spotWeeks(ground, plan);
  if (fix === "fuda") {
    const most = Math.max(...spots.map((s) => s.passers));
    const least = spots.reduce((a, b) => (b.passers < a.passers ? b : a));
    // 人が 多い 道の そばへ 動かす（いちばん 多い 所の 9割）
    const moved = Math.max(least.passers, Math.round((most * 0.9) / 10) * 10);
    spots = spots.map((s) => (s.id === least.id ? { ...s, passers: moved } : s));
  }
  const passers = spots.reduce((n, s) => n + s.passers, 0);
  const qr = Math.max(20, Math.round((passers * QR_RATE) / 10) * 10);
  const homeQr = Math.round(qr * HOME_RATE);
  const awayQr = qr - homeQr;
  const home = { qr: homeQr, read: Math.round(homeQr * HOME_READ) };
  const away = {
    qr: awayQr,
    read: Math.round(awayQr * (fix === "eigo" ? AWAY_READ_EN : AWAY_READ)),
  };
  const read = home.read + away.read;
  const rate = buyRate(plan.price);
  const youngRead = Math.round(read / 2);
  const olderRead = read - youngRead;
  const young = {
    read: youngRead,
    buy: Math.round(youngRead * rate * (fix === "gakusei" ? YOUNG_HALF : YOUNG)),
  };
  const older = { read: olderRead, buy: Math.round(olderRead * rate * OLDER) };
  const youngPrice = fix === "gakusei" ? Math.round(plan.price / 2) : plan.price;
  return {
    spots,
    passers,
    qr,
    read,
    buy: young.buy + older.buy,
    yen: young.buy * youngPrice + older.buy * plan.price,
    home,
    away,
    young,
    older,
  };
}

/** 買った 人の 変わり方（1.2倍より 多く ふえたら「よく ふえた」）。 */
export function fixEffect(before: ReleaseWeek, after: ReleaseWeek): "big" | "small" {
  return after.buy >= before.buy * 1.2 && after.buy - before.buy >= 2 ? "big" : "small";
}

// ── 理由の 1文の 見かた ──

export type FixMiss = "empty" | "reason" | "mato" | "flip";

const REASON = /から|ので|ため|理由|りゆう|たい(?:です)?$|と思|とおも/;

/** 直し方ごとの、数字の 話を して いる ことば（どれか 1つ）。 */
const MATO: Record<FixId, RegExp> = {
  fuda: /人|ひと|札|ふだ|通|とお|見え|みえ|見つ|みつ|場所|ばしょ|所|少な|すくな|道|みち/,
  eigo: /英語|えいご|日本語|にほんご|言葉|ことば|言語|国|くに|外|海外|かいがい|読|よ[まみめむん]|分か|わか|観光客|かんこうきゃく/,
  gakusei:
    /高|たか|安|やす|学生|がくせい|若|わか|\d0代|十代|値段|ねだん|円|金|かね|買|か(?:い|わ|う|え)|子ども|子供|こども/,
};

/** 意味が 反対の 理由。 */
function flipped(fix: FixId, s: string, worst: string): boolean {
  switch (fix) {
    case "fuda": {
      const w = normalizeJa(worst);
      const at = s.indexOf(w);
      // 「(少ない スポット)は 人が 多いから」
      return (
        at >= 0 &&
        /^(?:に|で|の前|のまえ|の所|の立て札|の人|の方)?(?:は|が|を|も)?(?:通る|とおる)?(?:人|ひと)?(?:が|は)?(?:多い|おおい|多かった|おおかった)/.test(
          s.slice(at + w.length),
        )
      );
    }
    case "eigo":
      return (
        /日本の?(?:人|ひと)(?:が|は|も)(?:最後まで|さいごまで|あまり)?(?:読|よ)(?:ま|め)(?:な|ませ)/.test(
          s,
        ) ||
        /(?:ほかの国|外国|海外)(?:の|から来た|からきた)?(?:人|ひと)(?:が|は|も)(?:みんな|全部|最後まで|さいごまで|たくさん)*(?:読みました|よみました|読んだ|よんだ)(?:から|ので)/.test(
          s,
        ) ||
        /(?:英語|えいご)(?:が|は|を)?(?:分から|わから|読め|よめ|読ま|よま)(?:な|ませ)/.test(s)
      );
    case "gakusei":
      return (
        /(?:学生|がくせい|若い人|わかいひと|\d0代)(?:が|は|も)(?:たくさん|多く|おおく|よく)*(?:買いました|かいました|買った|かった)(?:から|ので)/.test(
          s,
        ) ||
        /(?:学生|がくせい|若い人|わかいひと|\d0代)(?:が|は)(?:お金|おかね)(?:が|を)(?:多い|おおい|たくさん)/.test(
          s,
        ) ||
        /^(?:今の|いまの)?(?:値段|ねだん|ちけっと)(?:が|は)(?:安い|やすい)(?:です)?(?:から|ので)/.test(
          s,
        )
      );
  }
}

/** 「なぜ、そこを 直しますか。」の 1文。worst = 人が いちばん 少ない スポットの 名前。 */
export function judgeFixReason(fix: FixId, text: string, worst: string): FixMiss | null {
  if (!looksJapanese(text)) return "empty";
  const s = normalizeJa(text);
  if (flipped(fix, s, worst)) return "flip";
  if (!REASON.test(s) || [...s].length < 5) return "reason";
  return MATO[fix].test(s) ? null : "mato";
}

// ── 画面と 3D の かべの 画面が 分け合う 様子（保存しない） ──

interface ReleaseState {
  /** 選んだ 直し方（次の 週の 数に なる）。 */
  fix: FixId | null;
  /** 次の 週の 数を 出して いる。 */
  after: boolean;
}
export const useRelease = create<ReleaseState>(() => ({ fix: null, after: false }));

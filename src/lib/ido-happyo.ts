import type { IdoData, IdoPlace, IdoPlan } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { withDefaultSpots, withStory } from "@/lib/ido-plan";
import { tellsSource } from "@/lib/komaru-replies";
import { looksJapanese, matchedGroups, normalizeJa, writtenGroups } from "@/lib/voice-check";
import idoJson from "@content/ido.json";

/**
 * 社内コンペ（ido-compe。docs/design/19_案件の構成.md §26）の 画面に よらない 計算（tests/ido-happyo.test.ts）。
 * - 企画シート（ido-kikaku で 書いた 物）から、発表の 紙と スライドを 作る。空の 所は 見本で 補う。
 * - 「だれに 来て ほしいか」「値段の 理由」と、発表・社長の 質問の 答えの 見かた。
 * 判定は 正しい 答えを 落とさない ことを 先に し、意味が 反対の 文（来て ほしくない・ちがう 値段）だけ 止める。
 */

const IDO = idoJson as IdoData;
export const COMPE_PLACE: IdoPlace = IDO.places.find((p) => p.id === "osaka-castle")!;
export const COMPE_SAMPLE = COMPE_PLACE.kikaku!.happyo!;

/** 発表の 順（はじめ → だれに → 物語 → 値段と 理由 → ごほうび → おわり）。content/talks.json の ido-compe-happyo と 同じ 順。 */
export const HAPPYO_STEPS = ["open", "who", "story", "price", "reward", "close"] as const;
export type HappyoStep = (typeof HAPPYO_STEPS)[number];

/** 企画シートの 空の 所を 見本で 補う（前の ステージを とばした・端末を 替えた 人も 発表できる）。 */
export function planForHappyo(raw: IdoPlan): { plan: IdoPlan; sampled: boolean } {
  const s = COMPE_SAMPLE;
  let sampled = raw.placeId !== COMPE_PLACE.id || raw.spots.length === 0;
  let plan = withDefaultSpots(raw, COMPE_PLACE.id, COMPE_PLACE.spots ?? []);
  if (!plan.spots.some((x) => x.story.some((l) => l.trim()))) {
    sampled = true;
    const at = plan.spots.find((x) => x.id === s.spotId);
    if (at) plan = withStory(plan, at.id, s.story);
    else
      plan = {
        ...plan,
        spots: [
          {
            id: s.spotId,
            name: COMPE_PLACE.spots!.find((x) => x.id === s.spotId)!.name,
            story: [...s.story],
            qr: null,
          },
          ...plan.spots.slice(0, 4),
        ],
      };
  }
  const told = plan.spots.filter((x) => x.story.some((l) => l.trim()));
  if (!told.some((x) => x.id === plan.freeSpotId)) plan = { ...plan, freeSpotId: told[0]!.id };
  if (plan.price <= 0) {
    sampled = true;
    plan = { ...plan, price: s.price };
  }
  if (plan.shops.length === 0) plan = { ...plan, shops: [...s.shops] };
  if (!plan.reward.trim()) {
    sampled = true;
    plan = { ...plan, reward: s.reward };
  }
  return { plan, sampled };
}

/** 発表で 話す スポット（無料で 見せる 1本）。 */
export function talkSpot(plan: IdoPlan): { name: string; story: string[]; icon: string } {
  const spot = plan.spots.find((x) => x.id === plan.freeSpotId) ?? plan.spots[0]!;
  return {
    name: spot.name,
    story: spot.story.filter((l) => l.trim()),
    icon: COMPE_PLACE.spots?.find((x) => x.id === spot.id)?.icon ?? "📍",
  };
}

export const yen = (n: number): string => n.toLocaleString("en-US");

// ── 書いた 文・言った 文の 見かた ──

/** 人を さす ことば（「人気」「一つ」は 人では ない）。normalizeJa の あとの 文字で 見る。 */
const AUDIENCE =
  /人(?!気|形)|ひと(?!つ)|客|きゃく|つりすと|家族|かぞく|子ども|子供|こども|学生|がくせい|生徒|せいと|友だち|友達|ともだち|年寄り|としより|大人|おとな|女性|じょせい|男性|だんせい|女の子|男の子|みんな|みなさん|皆|先生|せんせい|両親|りょうしん|お母さん|お父さん|おかあさん|おとうさん|かっぷる|夫婦|ふうふ|ふぁん|方に|じん(?:に|が|の|です)/;
const NOBODY =
  /(?:だれも|誰も|一人も|ひとりも)|(?:来て|きて|見て|みて|買って|かって)ほしく(?:ない|ありません)|(?:来|き|買い|かい|買わ|かわ)(?:ません|ない)(?:です)?$/;

export type WriteMiss = "empty" | "who" | "flip" | "reason" | "price";

/** 「だれに 来て ほしいですか。」 */
export function judgeWho(text: string): WriteMiss | null {
  if (!looksJapanese(text)) return "empty";
  const s = normalizeJa(text);
  if (NOBODY.test(s)) return "flip";
  return AUDIENCE.test(s) ? null : "who";
}

/** 理由の 形（から・ので・ため・〜たい・「安いと、〜」）。 */
const REASON =
  /から|ので|ため|理由|りゆう|たい(?:です)?|と思|とおも|(?:い|る|う|く)と.{3,}|(?:けれ|れ|え)ば.{3,}/;

/** 文の 中の 値段（1,000円・千円・せんえん を 数に する）。 */
export function pricesIn(text: string): number[] {
  const s = normalizeJa(text)
    .replace(/千五百|せんごひゃく/g, "1500")
    .replace(/五百|ごひゃく/g, "500")
    .replace(/千(?=円)|せんえん/g, "1000");
  return [...s.matchAll(/\d+/g)].map((m) => Number(m[0])).filter((n) => n >= 100);
}

/** 値段の 理由。値段と 反対の 理由（500円で「高いから」・1500円で「安いから」）は 止める。 */
export function judgeReason(text: string, price: number): WriteMiss | null {
  if (!looksJapanese(text)) return "empty";
  const all = COMPE_PLACE.kikaku!.prices.map((p) => p.price);
  const low = price <= Math.min(...all);
  const high = price >= Math.max(...all);
  const said = pricesIn(text);
  if (
    said.length > 0 &&
    !said.includes(price) &&
    /円(?:です|にし|に決め|にきめ)/.test(normalizeJa(text))
  )
    return "price";
  // 値段の 文は 先に 取って、理由の 文だけを 見る（「値段は 1,000円です。みんなが 買えるからです。」）
  const s = normalizeJa(text)
    .replace(/^(?:値段|ねだん|ちけっと)(?:の値段)?は?\d*円(?:です|にしました|にします)?/, "")
    .replace(/^(?:理由|りゆう)は/, "");
  // 「1500円は 高いから、500円に」は よい（ほかの 値段の 話は 見ない）
  const m = s.match(
    /^(?:値段が|ねだんが|(\d+)円は)?(高い|たかい|安い|やすい)(?:です)?(?:から|ので)/,
  );
  if (m && (!m[1] || Number(m[1]) === price)) {
    const saysHigh = /高い|たかい/.test(m[2]!);
    if ((low && saysHigh) || (high && !saysHigh)) return "flip";
  }
  if (
    high &&
    /(?:安い|やすい)と.*(?:多|おお|増え|ふえ)/.test(s) &&
    !/(?:高い|たかい|お金|おかね)/.test(s)
  )
    return "flip";
  if (
    /^(?:買う|かう|来る|くる)?(?:人|ひと|お客さん)が(?:少ない|すくない|少なくなる|いない)(?:です)?(?:から|ので)/.test(
      s,
    )
  )
    return "flip";
  if ([...s].length < 4) return "reason";
  return REASON.test(s) ? null : "reason";
}

/** 学生が 書いた 文の ことばが、いくつか 入って いるか。 */
const hits = (said: string, own: string) => matchedGroups(said, writtenGroups(own, FURIGANA));

/** 発表の 1つの 所を 言えたか（step は HAPPYO_STEPS の 番号）。 */
export function judgeHappyo(plan: IdoPlan, step: number, text: string): boolean {
  if (!looksJapanese(text)) return false;
  const s = normalizeJa(text);
  switch (HAPPYO_STEPS[step]) {
    case "open":
      return (
        /大阪城|大坂城|おおさかじょう|お城|おしろ/.test(s) &&
        /発表|はっぴょう|紹介|しょうかい|説明|せつめい|企画|きかく|提案|ていあん|話し|はなし|案|始め|はじめ|ido|あいでぃお|あいど/.test(
          s,
        ) &&
        !/(?:発表|はっぴょう|紹介|しょうかい|説明|せつめい)(?:は|を)?(?:しません|しない|できません)/.test(
          s,
        )
      );
    case "who":
      return judgeWho(text) === null;
    case "story": {
      if (/物語(?:は|が)(?:ありません|ない)|ものがたり(?:は|が)(?:ありません|ない)/.test(s))
        return false;
      return plan.spots.some(
        (x) =>
          matchedGroups(text, [[x.name, readingOf(x.name)]]) > 0 ||
          x.story.some((l) => l.trim() && hits(text, l) >= 2),
      );
    }
    case "price": {
      const said = pricesIn(text);
      if (!said.includes(plan.price)) return false;
      const denied = s.match(/(\d+)円(?:では|じゃ)(?:ない|ありません)/);
      if (denied && Number(denied[1]) === plan.price) return false;
      return judgeReason(text, plan.price) === null;
    }
    case "reward": {
      if (
        /(?:あげ|もらえ|出し|だし)(?:ません|ない)|(?:何も|なにも)|ごほうびは?(?:ありません|ない)/.test(
          s,
        )
      )
        return false;
      if (hits(text, plan.reward) > 0 || s.includes(normalizeJa(plan.reward))) return true;
      return /(?:あげ|もらえ|ぷれぜんと|渡し|わたし)/.test(s) && [...s].length >= 8;
    }
    case "close":
      return (
        /以上|いじょう|終わり|おわり|ありがとう|終了/.test(s) &&
        !/(?:終わり|おわり)ません|以上(?:では|じゃ)(?:ない|ありません)|まだ/.test(s)
      );
    default:
      return false;
  }
}

function readingOf(word: string): string {
  return writtenGroups(word, FURIGANA)
    .map((g) => g[g.length - 1]!)
    .join("");
}

/** 松井社長の 質問 4つの 答え（だれが 買いますか・なぜ この 場所ですか・お客さんが 少ない 時は・どこで 調べましたか）。 */
export function judgeShitsumon(step: number, text: string): boolean {
  if (!looksJapanese(text)) return false;
  const s = normalizeJa(text);
  if (/^(?:分かりません|わかりません|知りません|しりません)$/.test(s)) return false;
  if (step === 3) return tellsSource(text);
  if (step === 0) return judgeWho(text) === null;
  if (step === 1) {
    const minus =
      /(?:少ない|すくない|少なく|来ない|こない|来ません|つまらない|(?:有名|ゆうめい|好き|すき|きれい)(?:では|じゃ)(?:ない|ありません)|(?:多|おお)く(?:ない|ありません)|人気(?:が|は)(?:ない|ありません))/;
    if (minus.test(s) && !/ほしい|まだ|たい(?:です)?/.test(s)) return false;
    return (
      (/から|ので|ため|理由|りゆう|たい/.test(s) && [...s].length >= 6) ||
      /多|おおい|有名|ゆうめい|人気|にんき|歴史|れきし|好き|すき|きれい|桜|さくら|近|ちかい|古い|ふるい|大きい|おおきい|おもしろ|面白|楽し|たのし|写真|しゃしん|すごい|物語|ものがたり/.test(
        s,
      )
    );
  }
  if (
    /(?:何も|なにも)|(?:直し|なおし|変え|かえ|見|み|調べ|しらべ|聞き|きき|し|やり|相談し)ません(?:でした)?$/.test(
      s,
    ) ||
    /(?:値段|ねだん)(?:を|も)?(?:高く|たかく|上げ|あげ)/.test(s)
  )
    return false;
  return /直|なお|変え|かえ|増や|ふや|下げ|さげ|安く|やすく|作|つく|調べ|しらべ|見て|見ます|みて|みます|確かめ|たしかめ|聞|きき|きいて|相談|そうだん|考え|かんがえ|貼|はり|はって|置|おき|おいて|宣伝|せんでん|ぽすた|sns|出し|だし|教え|おしえ|頼|たのみ|書|かき|かいて|足し|たし|減ら|へら|探|さがし|話し|はなし|がんばり|頑張|します/.test(
    s,
  );
}

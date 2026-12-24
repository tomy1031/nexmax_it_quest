import { normalizeJa } from "@/lib/voice-check";

/**
 * 練習の 相手が 困らせる 3つ（面接・ミーティング・社内コンペ）の「もう 1回」と 本番の 答えの 見かた
 * （docs/design/24_レクチャーの時間.md §11）。正しい 言いかえを 落とさない ことを 先に する。
 * 止めるのは、反対の 意味の 文・聞かれた ことと ちがう 文だけ。
 */

const sentences = (text: string) =>
  text
    .split(/(?<=[。．！？!?\n])/)
    .map((raw) => ({ raw: raw.trim(), s: normalizeJa(raw) }))
    .filter((x) => x.s.length > 0);

const DONT_KNOW =
  /(?:(?:分か|わか)り|(?:知|し)り|(?:覚え|おぼえ)て(?:い)?|(?:言え|いえ))ません|(?:分か|わか|知|し)らない|(?:忘れ|わすれ)(?:ました|た)/;

/** 「当社の ことを 知って いますか。」: サイトに あった ことを 1つ 言えば よい。会社の 名前だけは 答えに しない。 */
function knowsCompany(text: string): boolean {
  const fact =
    /(?:もる|しょっぴんぐ|せんた|店|みせ|買い物|かいもの|買物|あぷり|ぽいんと|大阪|おおさか|梅田|うめだ|本社|ほんしゃ|ぷのんぺん|かんぼじあ)/;
  return sentences(text).some(({ raw, s }) => {
    // 「よく 知りませんが、店が…」は、後ろを 見る
    const said = s
      .replace(/ねおんもる/g, "")
      .replace(/^.*(?:(?:知|し)り|(?:分か|わか)り)ませんが/, "");
    return (
      fact.test(said) &&
      !DONT_KNOW.test(said) &&
      !/(?:ありません|では(?:ない|ありません)|じゃ(?:ない|ありません)|(?:見|み|調べ|しらべ)(?:て(?:い)?)?ません(?:でした)?)$/.test(
        said,
      ) &&
      !/(?:か|かな|でしょう)[。?？\s]*$/.test(raw)
    );
  });
}

/** 質問の 形（「〜か」「〜ください」「〜たいです」「？」）。 */
export function asksSomething(text: string): boolean {
  return sentences(text).some(
    ({ raw, s }) =>
      s.length >= 3 &&
      !/^(?:そう|それ|何|なに|なん)?(?:ですか|ますか)$/.test(s) &&
      (/[?？]$/.test(raw) ||
        /(?:か|(?:教えて|おしえて|聞かせて|きかせて)(?:ください|下さい)?|(?:知り|しり|聞き|きき)たい(?:です)?|(?:お願い|おねがい)(?:します)?)$/.test(
          s,
        )),
  );
}

const MONEY =
  /(?:予算|よさん|お金|おかね|いくら|費用|ひよう|値段|ねだん|金額|きんがく|何円|なんえん)/;

/** 「どこで 調べましたか。」: 見た 物・行った 所・聞いた 人が あれば よい。 */
export function tellsSource(text: string): boolean {
  const source =
    /(?:かど|さいと|ぺじ|ねっと|本(?!当|社|日)|ほんで|資料|しりょう|看板|かんばん|案内|あんない|立て札|たてふだ|ぱんふ|地図|ちず|現地|げんち|図書館|としょかん|博物館|はくぶつかん|先生|せんせい|ぐぐる|google|wiki|うぃき|あぷり|てれび|ゆちゅぶ|youtube|chatgpt|gemini|ai|(?:大阪城|おおさかじょう|お城|おしろ)(?:で|に|へ))/;
  const how =
    /(?:見|み|読|よ|聞|き|調べ|しらべ|行|い|書いて|かいて)(?:き|いて|て|んで|って|っ)?(?:ました|あります|ありました|た(?:こと|もの)?です)/;
  return sentences(text).some(({ s }) => {
    if (DONT_KNOW.test(s)) return false;
    if (/(?:調べ|しらべ|見|み|読み|よみ|聞き|きき)(?:て(?:い)?)?ません(?:でした)?$/.test(s))
      return false;
    if (/(?:自分|じぶん)で(?:考え|かんがえ|作り|つくり)/.test(s)) return false;
    return source.test(s) || (/で/.test(s) && how.test(s) && !/^どこで/.test(s));
  });
}

/** 「あなたは、どう 思いますか。」: 自分の 気持ち・考え。「分かりません」だけは もう 1回。 */
function tellsThought(text: string): boolean {
  const all = normalizeJa(text);
  if (/(?:何|なに)も(?:思い|おもい)ません/.test(all)) return false;
  return sentences(text).some(
    ({ raw, s }) =>
      s.length >= 5 &&
      !DONT_KNOW.test(s) &&
      !/^(?:(?:私|わたし)は)?(?:そう)?と?(?:思い|おもい)ます$/.test(s) &&
      !/か[。?？\s]*$/.test(raw) &&
      /(?:思|おも|考え|かんがえ|感じ|かんじ|好き|すき|ほしい|欲しい|たいです|きれい|すごい|すばらし|素晴らし|大切|たいせつ|楽し|たのし|面白|おもしろ|いいです|感動|かんどう)/.test(
        s,
      ),
  );
}

/** 「今度の 仕事は、どの タイプですか。」: SESと 言えば よい。ほかの タイプだと 言って いる 文は もう 1回（docs/design/24 §12-2）。 */
function saysSes(text: string): boolean {
  const all = normalizeJa(text);
  return (
    /(?:ses|えすいえす)/.test(all) &&
    !/(?:ses|えすいえす)(?:では|じゃ)(?:ない|ありません)/.test(all) &&
    !/(?:受託|じゅたく|自社|じしゃ)(?:開発|かいはつ)?です/.test(all)
  );
}

/** この 会話だけ 見る。undefined は、いつもの 見かたの まま。 */
export function judgeKomaruReply(id: string, step: number, text: string): boolean | undefined {
  switch (id) {
    case "mensetsu-renshu-mou":
    case "mensetsu-kaisha":
      return knowsCompany(text);
    case "mtg-renshu":
      return asksSomething(text) && (step === 0 || MONEY.test(normalizeJa(text)));
    case "mtg-renshu-mou":
      return (
        asksSomething(text) &&
        MONEY.test(normalizeJa(text)) &&
        /(?:沢田|さわだ|部長|ぶちょう)/.test(normalizeJa(text))
      );
    case "compe-renshu-mou":
      return step === 0 ? tellsSource(text) : tellsThought(text);
    case "ses-doushite":
      return /(?:どうして(?!も)|なぜ|何故|なんで|何で|理由|りゆう)/.test(normalizeJa(text));
    case "ses-dore":
      return saysSes(text);
    default:
      return undefined;
  }
}

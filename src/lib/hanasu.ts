import type { SkillLevel } from "@/content/schema";
import type { HanasuBeat, HanasuId } from "@/lib/hanasu-keys";
import { SKILLSHEET, useSkillSheet, type SkillSheet } from "@/lib/skillsheet";
import { looksJapanese, normalizeJa } from "@/lib/voice-check";

/**
 * 学生が 自分の ことばで 答える 所（台本の hanasu）で、答えの 中身から 返事を 1つ 決める。
 * docs/design/29_ネオンモールの仕事.md §2。
 *
 * - 正しいか どうかは 見ない。「何を 言ったか」だけを 見て、相手の 次の ことばを かえる。
 * - 見るのは 決まりだけ（AI は 使わない）。キーが 無い 人も、同じ 返事が 来る。
 * - 正しい 答えを 落とさない ことを 先に する。分からない ときは other（もう 一度 聞く）。
 * - 字の くらべ方は 声の 会話と 同じ（空白・記号・のばす 音を 取って、ひらがなに そろえる）。
 */

/** 答える 欄が 返す 物（無ければ「つぎへ 進む」を 押した）。 */
export interface HanasuAnswer {
  text: string;
  /** 声で 話した。 */
  voice: boolean;
}

type Vars = Readonly<Record<string, string>>;
/** 比べやすい 形に した 文から、返事の 名前（src/lib/hanasu-keys.ts に ある 物）を 決める。 */
type Judge = (s: string, vars: Vars) => string;

/** 「できません・話せない」など、断る 形。 */
const KOTOWARU =
  /(?:すみません|すいません|ごめん|申し訳|もうしわけ|いいえ|だめ|できません|できない|(?:話|はな)せ(?:ません|ない)|(?:言|い)え(?:ません|ない)|(?:答え|こたえ)られ(?:ません|ない)|(?:入|はい)れ(?:ません|ない)|(?:入|はい)(?:って|る)は?いけません|(?:秘密|ひみつ)|ないしょ|内緒|(?:1|一)人(?:ずつ|だけ|で)|ひとりずつ|むり|無理)/;
/** 仕事の 中身（お客さまの 秘密）。 */
const NAKAMI =
  /(?:ぽいんと|計算|けいさん|割引|わりびき|半額|はんがく|2倍|にばい|仕様書|しようしょ|(?:新し|あたらし)い(?:機能|きのう)|(?:機能|きのう)を|買い物の|かいものの)/;
const TABEMONO =
  /(?:からあげ|唐揚|空揚|から揚|かれ|うどん|定食|ていしょく|日替|ひがわり|料理|りょうり|食べ|たべ|おいし|美味|らめん|そば|ごはん|ご飯|昼ごはん|めにゅ|好き|すき|辛い|からい|甘い|あまい)/;
const RIYUU =
  /(?:から|ので|ため|んです|理由|りゆう|おなじ|同じ|(?:得|とく)|わかりやす|分かりやす|正し|ただし|ほんとう|本当|れしと|うれし|喜|よろこ|公平|こうへい|(?:損|そん)し|簡単|かんたん|便利|べんり)/;

/** 「分かりません」「はい」だけの 文（質問の 答えに なって いない）。 */
const isNoAnswer = (s: string): boolean =>
  /^(?:すみません|すいません)?(?:まだ|よく)?(?:(?:分か|わか)り(?:ません|ませんでした)|(?:分か|わか)らない(?:です)?|はい|ええ|うん)$/.test(
    s,
  );

const JUDGES: Record<HanasuId, Judge> = {
  tsukutta,
  tsukuru: tsukutta,
  muzukashi: (s) => {
    if (isNoAnswer(s)) return "other";
    if (/^(?:簡単|かんたん)(?:です|でした)?$/.test(s)) return "nai";
    if (
      /(?:難し|むずかし)くな(?:い|かった)|(?:難し|むずかし)い(?:所|ところ)?は?(?:ありません|ない)|(?:簡単|かんたん)でした|^(?:ありません|ないです|なかったです)/.test(
        s,
      )
    )
      return "nai";
    if (/(?:えら|ばぐ|bug|error|(?:動|うご)(?:かな|きません)|とまり|止まり)/.test(s))
      return "error";
    if (/(?:英語|えいご|日本語|にほんご|言葉|ことば|漢字|かんじ|単語|たんご)/.test(s))
      return "kotoba";
    return "aru";
  },
  gate,
  uketsuke: (s) => (ANNAI.test(s) ? "annai" : "other"),
  riyuu: (s) => (RIYUU.test(s) ? "ari" : "nashi"),
  miseru: (s, vars) => {
    const nums = [...s.matchAll(/\d+/g)].map((m) => Number(m[0]));
    const pt = Number(vars.rejipt ?? "");
    const yen = Number(vars.rejiyen ?? "");
    const zero = pt === 0 && /(?:ぜろ|0ぽ|ぽいんと(?:は|が)?(?:あり|つき|付き)ません)/.test(s);
    if (nums.length === 0) return zero ? "ok" : "other";
    if (zero || nums.includes(pt)) return "ok";
    return nums.every((n) => n === yen) ? "kin" : "chigau";
  },
  hanashi: (s) => {
    if (/(?:あと|後|もう)(?:20|二十|少し|すこし)|20円(?:買|か|で)/.test(s)) return "ato";
    if (/200/.test(s)) return "kara";
    if (/(?:決まり|きまり|るる|仕様書|しようしょ)/.test(s)) return "kimari";
    if (KOTOWARU.test(s) || /(?:つき|付き|ぽいんと(?:は|が)?あり)ません|0ぽいんと/.test(s))
      return "ayamaru";
    return "other";
  },
  tonari: (s) => {
    const no = KOTOWARU.test(s) || SHIRANAI.test(s);
    // となりの 人が 先に 言った、今 使って いる ポイントを ほめた だけ
    if (
      /^(?:新しい|あたらしい)?ぽいんと(?:は|が|も)?、?(?:便利|べんり|分かりやすい|わかりやすい|いい)(?:です)?(?:よ|ね|よね)?$/.test(
        s,
      )
    )
      return "other";
    if (!no && (NAKAMI.test(s) || /(?:出ます|でます|つくって|作って|できます)/.test(s)))
      return "moreta";
    if (TABEMONO.test(s) || /(?:天気|てんき|景色|けしき)/.test(s)) return "wadai";
    // 「楽しみに して ください」は、中身を 話して いない 時だけ 断った ことに する
    const yawaraka =
      /(?:楽しみ|たのしみ)に(?:して|待って|まって)|(?:決|き)まって(?:い)?(?:ません|ない)/.test(s);
    return no || yawaraka ? "kotowaru" : "other";
  },
  doko: (s) => {
    if (/(?:食堂|しょくどう|れじ|32階)/.test(s) && !/(?:食堂|れじ)(?:では|じゃ)な/.test(s))
      return /(?:12時|20分|55分|間|あいだ)/.test(s) ? "jikan" : "shokudo";
    if (/12時(?:2|3|4|5)/.test(s)) return "jikan";
    if (/(?:げと|どあ|1階|30階|入口|いりぐち|えれべ|といれ|机|つくえ|外|そと)/.test(s))
      return "hoka";
    // 「外で ご飯を 食べました」「昼ご飯の あと、トイレです」を 先に 分けてから、ご飯の 所を 食堂と 見る
    if (/昼ごはん|昼ご飯|ひるごはん|(?:ごはん|ご飯).*(?:食べ|たべ)/.test(s)) return "shokudo";
    return "other";
  },
  tanaka: (s) => {
    const no = KOTOWARU.test(s);
    const ok =
      /(?:30階|景色|けしき|町|まち|窓|まど|9時|食堂|しょくどう|昼ごはん|からあげ|かれ|楽し|たのし|忙し|いそがし|会社で(?:働|はたら)|ぷろぐら|みんな|奥田|おくだ|梅田|うめだ|大阪|おおさか|毎日|まいにち|べんきょう|勉強|こど)/.test(
        s,
      );
    if (no) return ok ? "ryouhou" : "kotowaru";
    if (NAKAMI.test(s) || (/あぷり/.test(s) && /(?:作|つく)/.test(s))) return "moreta";
    if (/(?:れじ|お店)の(?:しすてむ|あぷり)/.test(s)) return "moreta";
    return ok ? "daijoubu" : "other";
  },
  // 理由は 何でも よい。店の 人が 答えられる 3つ（駅・お金・広さ）だけ 分けて、ほかは「分かりました」
  heyariyuu: (s) => {
    const yasui = /(?:安い|安く|安かっ|やすい|やすく|やすかっ|家賃|やちん|お金|おかね|\d円)/.test(
      s,
    );
    // 「駅から 遠いですが、安いからです。」の 理由は お金
    if (yasui && /(?:遠い|とおい|遠く|とおく)/.test(s)) return "yasui";
    if (
      /(?:駅|えき|近い|近く|ちかい|ちかく|歩いて|あるいて|会社|かいしゃ|電車|便利|べんり)/.test(s)
    )
      return "eki";
    if (yasui) return "yasui";
    return /(?:広い|広く|ひろい|ひろく|大きい|大きな|おおき|台所|だいどころ|居間|食堂|しょくどう|料理|りょうり|友達|ともだち|家族|かぞく)/.test(
      s,
    )
      ? "hiroi"
      : "aru";
  },
};

const SHIRANAI = /(?:わかり|分かり|知り|しり)ません|(?:わから|分から|知ら|しら)ない/;
const ANNAI =
  /(?:受付|うけつけ|うけ付|(?:電話|でんわ)(?:を)?(?:して|し)|(?:聞|き)いて|あちら|そちら|あっち|(?:行|い)って(?:くだ|下)|あそこ|かうんた)/;

function tsukutta(s: string): string {
  if (isNoAnswer(s)) return "other";
  if (
    /(?:作|つく)(?:って|りま|った)(?:い)?ま?せん|(?:作|つく)ったことが?(?:ない|ありません)|まだ(?:です|何も|なにも|ありません|ないです)?$|(?:何も|なにも)|^(?:ありません|ないです)/.test(
      s,
    )
  )
    return "nai";
  if (/(?:げむ|game)/.test(s)) return "game";
  if (/(?:さいと|ほむぺじ|うぇぶ|web|ぺじ|ぶろぐ)/.test(s)) return "site";
  if (/(?:あぷり|app)/.test(s)) return "app";
  return "tsukuru";
}

function gate(s: string): string {
  if (ANNAI.test(s)) return "annai";
  if (isNoAnswer(s) && !/^(?:はい|ええ|うん)$/.test(s)) return "other";
  if (
    /(?:いいですよ|いいよ|どうぞ|はい(?:いいです)?$|おけ|ok|(?:一緒|いっしょ)に(?:入り|はいり|行き|いき)ましょう|(?:大丈夫|だいじょうぶ)です)/.test(
      s,
    ) &&
    !/(?:だめ|ません|1人|一人|ひとり)/.test(s)
  )
    return "ok";
  return KOTOWARU.test(s) || /(?:ません|ない|ちょっと$|るる)/.test(s) ? "kotowaru" : "other";
}

/** 理由を 言って いるか（木村さんへの 質問の「案」の 欄でも 同じ 見かた）。 */
export const hasRiyuu = (text: string): boolean => RIYUU.test(normalizeJa(text));

/**
 * 前に 考えた 自分の 案を、質問の 欄に 入れて おく（template の %名前% が 全部 決まって いる ときだけ）。
 * 理由を 言って いない 人の 文（riyuutext）は 入れない。
 */
export function prefillOf(template: string | undefined, vars: Vars): string {
  if (!template) return "";
  const own: Vars = { ...vars, riyuutext: vars.riyuu === "ari" ? (vars.riyuutext ?? "") : "" };
  const names = [...template.matchAll(/%([a-z]+)%/g)].map((m) => m[1]!);
  if (names.some((n) => own[n] === undefined)) return "";
  return template.replace(/%([a-z]+)%/g, (_, n: string) => own[n]!).trim();
}

/** 型の「〇〇」が 残って いる 文は、まだ 自分の 文に なって いない。 */
const unfilled = (text: string) => /[〇○]{2}/.test(text);

/** 日本語が 2字も 無い 文は、数や 英語の 名前だけ 通す（「git」「6ポイント」など）。 */
const readable = (text: string) => looksJapanese(text) || /[0-9０-９]/.test(text);

/** 学生の 文から、返事の 名前を 1つ 決める。台本に 無い 名前なら other。 */
export function replyKey(beat: HanasuBeat, text: string, vars: Vars): string {
  const judge = (JUDGES as Record<string, Judge | undefined>)[beat.id];
  const key =
    !judge || !readable(text) || unfilled(text) ? "other" : judge(normalizeJa(text), vars);
  return beat.replies[key] ? key : "other";
}

// ── 自分の スキルシートから 聞く スキル 1つ ──

export interface AskedSkill {
  name: string;
  /** 「できます」と 書いた。 */
  can: boolean;
  /** 作る 物では ない（ツール。「何に 使いましたか。」と 聞く）。 */
  tool: boolean;
}

/**
 * 木村さんが 聞く スキル。できます（言語 → ツール → 自分で 足した 札）→ 勉強して います（同じ 順）。
 * 「作る」に つながらない 札（ことば・仕事）は 聞かない。何も 無ければ null。
 */
export function askedSkill(sheet: Pick<SkillSheet, "skills" | "custom">): AskedSkill | null {
  const kinds = SKILLSHEET.skills.kinds;
  const pick = (level: SkillLevel): AskedSkill | null => {
    for (const [kind, tool] of [
      ["gengo", false],
      ["tool", true],
    ] as const) {
      const item = kinds
        .find((k) => k.id === kind)
        ?.items.find((i) => sheet.skills[kind]?.[i.id] === level);
      if (item) return { name: item.name, can: level === 3, tool };
    }
    const own = sheet.custom.find((c) => c.level === level);
    return own ? { name: own.name, can: level === 3, tool: true } : null;
  };
  return pick(3) ?? pick(1);
}

/** 台本の 変数（vars from: skill）。スキルシートが 無い ときは「IT」を 勉強して いる 人として 聞く。 */
export function skillVars(
  sheet: SkillSheet = useSkillSheet.getState().sheet,
): Record<string, string> {
  const s = askedSkill(sheet);
  return {
    waza: s?.name ?? "IT",
    wazacan: s?.can ? "1" : "",
    wazatool: s?.tool ? "1" : "",
    wazasheet: s ? "1" : "",
  };
}

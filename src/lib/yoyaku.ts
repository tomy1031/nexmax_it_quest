/**
 * Aoba の 予約の ページ（docs/design/28_予約のページ.md）の 決まり。計算だけ（画面に よらない）。
 * - 打ち合わせ: 学生の 質問が どの 話か を 見つけて、お客さまの 答えを 決める（content/uchiawase.json）。
 * - 仮の ページ: 聞けた ことから、ページに 出る 欄を 決める。
 * - 設計書・公開・原因さがし・ビデオの 判定（content/sekkeisho.json・kokai.json・genin.json・video.json）。
 * ○✕を 出すのは「数」と「必須・任意」など、答えが 1つの 所だけ。質問と、学生が 決めた ことには 出さない。
 */
import geninJson from "@content/genin.json";
import kokaiJson from "@content/kokai.json";
import sekkeishoJson from "@content/sekkeisho.json";
import uchiawaseJson from "@content/uchiawase.json";
import videoJson from "@content/video.json";
import type {
  GeninData,
  KokaiData,
  SekkeishoData,
  UchiawaseData,
  VideoData,
} from "@/content/schema";

export const UCHIAWASE = uchiawaseJson as unknown as UchiawaseData;
export const SEKKEISHO = sekkeishoJson as unknown as SekkeishoData;
export const KOKAI = kokaiJson as unknown as KokaiData;
export const GENIN = geninJson as unknown as GeninData;
export const VIDEO = videoJson as unknown as VideoData;

export type Serifu = UchiawaseData["asks"][number]["answer"][number];
export type Ask = UchiawaseData["asks"][number];
export type Kangae = UchiawaseData["iken"]["kangae"][number];
/** 学生が 決めた 形（jibun = 自分の 考え。メモの 欄は「書かなくても 予約できますか」の 答えで nini か hitotsu に する）。 */
export type KangaeId = "nini" | "hitotsu" | "ato" | "jibun";
export type KataId = Exclude<KangaeId, "jibun">;

// ── 言葉を 当てる ──────────────────────────────────────

/** 空白・句読点・大文字と 小文字・全角の ちがいを 見ない 形に する。 */
export const key = (s: string): string =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s。、，．,.!?！？「」『』・…〜~"'()（）]/g, "");

const has = (k: string, words: readonly string[]) => words.some((w) => k.includes(key(w)));

/** 外側 = どれか、中 = 全部、いちばん 中 = どれか 1つ。 */
export function hits(
  text: string,
  heard: readonly (readonly (readonly string[])[])[],
  not: readonly string[] = [],
): boolean {
  const k = key(text);
  return !!k && !has(k, not) && heard.some((group) => group.every((words) => has(k, words)));
}

/** 1段だけの 言葉（どれか 1つ）。 */
export const hitsAny = (text: string, words: readonly string[]): boolean => {
  const k = key(text);
  return !!k && has(k, words);
};

// ── 打ち合わせ ──────────────────────────────────────

const ASKS = new Map(UCHIAWASE.asks.map((a) => [a.id, a]));
export const askById = (id: string): Ask | undefined => ASKS.get(id);

/** 学生の 質問が どの 話か（order の 上から。はじめに 当たった 1つ）。 */
export function askOf(text: string): Ask | null {
  for (const id of UCHIAWASE.order) {
    const a = ASKS.get(id);
    if (a && hits(text, a.heard, a.not)) return a;
  }
  return null;
}

export interface Reply {
  /** 先生の 記録に 残す 名前（質問の id・naze:<id>・hoka など）。 */
  id: string;
  say: readonly Serifu[];
  /** 学生が 自分で 聞けた 話（あとの 場面で 言葉が 変わる）。 */
  asked: string[];
  /** 次の 画面（2人の 意見）へ 行く。 */
  iken?: boolean;
  /** 何の 話か 分からなかった。 */
  miss?: boolean;
}

export interface TalkState {
  /** 学生が 聞けた 話（質問の id と、答えで 分かった 印）。 */
  asked: readonly string[];
  /** すぐ 前に 答えた 質問の id。 */
  last: string | null;
  /** すぐ 前に 言った 言葉（「もう 一度」で もう 一度 言う）。 */
  before: readonly Serifu[];
  /** 続けて 分からなかった 回数。 */
  misses: number;
}

const setsOf = (say: readonly Serifu[]) => say.flatMap((s) => (s.sets ? [s.sets] : []));

/** 質問の 言葉が 1つも 入って いない 質問か（決めて いない ことを 聞いた。入って いれば「もう 一度」）。 */
const VOCAB = UCHIAWASE.asks
  .flatMap((a) => a.heard.flatMap((group) => group[0] ?? []).map(key))
  .filter((w) => [...w].length >= 2);
const isNewQuestion = (text: string) => {
  const k = key(text);
  const question = /[?？]$/.test(text.trim()) || /か$/.test(k);
  return question && [...k].length >= 5 && !VOCAB.some((w) => k.includes(w));
};

/** 「ペットは 大丈夫ですか」の ように、ページで ない 物を 聞いたか（「いいと 思います」と 答えない）。 */
const isOtherTopic = (text: string) => {
  const topic = /^(.+?)[はも](?:大丈夫|いい)ですか$/.exec(key(text))?.[1];
  return !!topic && !/ページ|これ|この|形|デザイン|ほか|他|全部/.test(topic);
};

/** 「どうしてですか」だけの 短い 質問か（「どうして 予約の ページを 作りますか」は 1つの 質問）。 */
const isWhyOnly = (text: string) => {
  const k = key(text);
  return hitsAny(text, UCHIAWASE.tsuzuki.heard) && [...k].length <= 10;
};

/**
 * 学生の 言葉への 答え。told は 声の AI が「この 話を した」と 知らせた 質問の id（言葉で 当たらない ときだけ 使う）。
 */
export function respond(text: string, st: TalkState, told: readonly string[] = []): Reply {
  const { hoka, tsuzuki } = UCHIAWASE;
  const last = st.last ? ASKS.get(st.last) : undefined;
  const direct = askOf(text);
  // 答えの すぐ あとの「どうしてですか」は、その 答えの 理由
  if (last && isWhyOnly(text) && (!direct || direct.id === "naze")) {
    if (last.naze) return { id: `naze:${last.id}`, say: last.naze, asked: setsOf(last.naze) };
    if (last.id !== "naze") return { id: "naze:nashi", say: tsuzuki.nashi, asked: [] };
  }
  if (!direct && st.before.length > 0 && hitsAny(text, hoka.heardMouichido))
    return { id: "mouichido", say: st.before, asked: [] };
  // まだ 何も 聞いて いない 時の「どうしてですか」は、ページを 作る 理由
  const ask =
    direct ??
    told.map((id) => ASKS.get(id)).find((a) => a !== undefined) ??
    (!last && isWhyOnly(text) ? ASKS.get("naze") : undefined);
  if (ask) {
    const again = st.asked.includes(ask.id);
    return {
      id: ask.id,
      say: again ? ask.again : ask.answer,
      asked: [ask.id, ...setsOf(ask.answer)],
      iken: ask.goto === "iken" && !again,
    };
  }
  if (hitsAny(text, hoka.heardAisatsu)) return { id: "aisatsu", say: hoka.aisatsu, asked: [] };
  if (hitsAny(text, hoka.heardOrei)) return { id: "orei", say: hoka.orei, asked: [] };
  if (hitsAny(text, hoka.heardBonyari) && !(isOtherTopic(text) && isNewQuestion(text)))
    return { id: "bonyari", say: hoka.bonyari, asked: [] };
  if (isNewQuestion(text)) return { id: "mitei", say: hoka.mitei, asked: [] };
  return {
    id: "kikoenai",
    say: st.misses > 0 ? hoka.kikoenai2 : hoka.kikoenai,
    asked: [],
    miss: true,
  };
}

/** 「2人の 意見」に 進む 時か（はじめの 4つの 欄が 出て、3つ 以上 聞いた）。 */
export const readyForIken = (asked: readonly string[]): boolean =>
  asked.includes("nani") && asked.filter((id) => ASKS.has(id)).length >= 3;

/** おわりに、聞いて いない ことを お客さまから 言って もらう。 */
export function volunteered(known: readonly string[]): { say: Serifu[]; gives: string[] } {
  const { tarinai, kakunin } = UCHIAWASE.owari;
  const rest = [...tarinai, kakunin].filter((x) => !known.includes(x.unless));
  return { say: rest.flatMap((x) => x.lines), gives: rest.map((x) => x.gives) };
}

/** ページを 見て 言った ことの 数（名前・日・人数・電話・時間）。2つ 以上で よい。 */
export function yomuCount(text: string): number {
  // 「日」は「何日」、「電話」は「電話番号」の ように 重なるので、当たった 所を 消しながら 数える
  let k = key(text);
  let n = 0;
  for (const words of UCHIAWASE.owari.yomu.heard) {
    const w = words.map(key).find((x) => k.includes(x));
    if (!w) continue;
    n += 1;
    k = k.replace(w, "|");
  }
  return n;
}
export const yomuOk = (text: string): boolean => yomuCount(text) >= UCHIAWASE.owari.yomu.need;

// ── 2人の 意見 ──────────────────────────────────────

export const kangaeById = (id: string): Kangae =>
  UCHIAWASE.iken.kangae.find((k) => k.id === id) ?? UCHIAWASE.iken.kangae[0]!;

/** 「分かりません」のように、まだ 考えが 無いか（「おもしろい 考えですね」と 言わない）。 */
const isNoIdea = (text: string) =>
  /^(?:すみません)?(?:まだ)?(?:よく)?(?:分かりません|わかりません|分からない|わからない|知りません|しりません|ありません)(?:です)?$/.test(
    key(text),
  );

/** 学生の 考えが どの 形か。短すぎて 分からない ときは null。 */
export function kangaeOf(text: string): KangaeId | null {
  if (isNoIdea(text)) return null;
  const hit = UCHIAWASE.iken.kangae.find((k) => k.heard.length > 0 && hits(text, k.heard));
  if (hit) return hit.id as KangaeId;
  return [...key(text)].length >= 5 ? "jibun" : null;
}

/** 「書かなくても、予約できますか。」への 答え。 */
export function haiIie(text: string): "hai" | "iie" | "nashi" {
  const k = key(text);
  if (/いいえ|できません|だめ|必ず|かならず|書いてほしい|必要/.test(k)) return "iie";
  if (/はい|できます|ええ|うん|大丈夫|だいじょうぶ|書かなくても|なくても/.test(k)) return "hai";
  return "nashi";
}

/** 自分の 考えの メモの 欄を、任意の 欄か 1つだけの 欄に する。 */
export function kataOf(id: KangaeId, answer: "hai" | "iie" | "nashi" = "nashi"): KataId {
  if (id !== "jibun") return id;
  const to = kangaeById("jibun").wakeru?.[answer] ?? "nini";
  return to === "hitotsu" ? "hitotsu" : "nini";
}

/** 「何を 聞きますか。」への 答えから、欄の 名前（「席の 希望を 聞きます。」→「席の 希望」）。 */
export function hitotsuLabelOf(text: string): string {
  const spec = kangaeById("hitotsu").hitotsuLabel!;
  const s = text
    .trim()
    .replace(/[。、.!?！？]+$/g, "")
    .replace(/(?:を|が)?\s*(?:聞きます|ききます|聞きたいです|書いて もらいます|いいです)$/, "")
    .replace(/\s*(?:です|ですね|だけ)$/, "")
    .trim();
  const cut = [...s].slice(0, spec.max).join("").trim();
  return cut || spec.nashi;
}

/** 理由が 短すぎないか（○✕では ない。もう 少し 聞くだけ）。 */
export const longEnough = (text: string, min = 4): boolean => [...key(text)].length >= min;

// ── 仮の ページ ──────────────────────────────────────

export interface PageField {
  id: string;
  label: string;
  /** 入れられる 数や 時間（「10人まで」「明日から」）。 */
  limit?: string;
}
export interface PageView {
  fields: PageField[];
  /** 採用ページと 同じ 緑に する。 */
  green: boolean;
  /** スマホで 見る 人が 多い と 聞いた。 */
  phone: boolean;
  /** 予約の 確認ページも 作る。 */
  kakunin: boolean;
}

/** 聞けた こと（先方が 言って くれた ことも）から、仮の ページを 作る。 */
export function pageOf(
  known: readonly string[],
  memo: { kata: KataId; label: string } | null = null,
): PageView {
  const on = new Set<string>();
  const limit = new Map<string, string>();
  const view: PageView = { fields: [], green: false, phone: false, kakunin: false };
  for (const id of known)
    for (const p of ASKS.get(id)?.page ?? []) {
      if (p.op === "add") on.add(p.field);
      else if (p.op === "limit" && p.value) {
        on.add(p.field);
        limit.set(p.field, p.value);
      } else if (p.op === "device") view.phone = true;
      else if (p.op === "color") view.green = true;
      else if (p.op === "add-page") view.kakunin = true;
    }
  if (known.includes("kakunin")) view.kakunin = true;
  view.fields = UCHIAWASE.page.fields
    .filter((f) => on.has(f.id))
    .map((f) => {
      const l = limit.get(f.id);
      return {
        id: f.id,
        label: f.label,
        limit: f.id === "people" && l ? `${l}${PEOPLE_ROW.limit.unit ?? ""}` : l,
      };
    });
  const form = memo ? kangaeById(memo.kata).form : null;
  if (memo && form)
    view.fields.push({ id: "memo", label: form.label.replace("%hitotsu%", memo.label) });
  return view;
}

// ── 設計書 ──────────────────────────────────────

export type SekkeishoRow = SekkeishoData["hyo"]["rows"][number];
export const HYO_ROWS = SEKKEISHO.hyo.rows;
export const PEOPLE_ROW = HYO_ROWS.find((r) => r.limit.kind === "number")!;

/** 設計書に 書く メモの 行（学生が 決めた 形）。 */
export function memoRow(kata: KataId, label: string) {
  const s = kangaeById(kata).sekkei!;
  return { ...s, item: s.item.replace("%hitotsu%", label) };
}

/** はじめの「聞いた カード」（表の 行の id → 置ける か）。時間は 聞いて いないと 無い。 */
export const cardReady = (row: SekkeishoRow, known: readonly string[]): boolean =>
  row.limit.kind === "card" && !!row.limit.from && known.includes(row.limit.from);

/** 数の 欄の 判定。old = 前の 数（10）を 入れた。 */
export function judgePeople(text: string): "ok" | "old" | "fix" {
  const nums = text.normalize("NFKC").match(/\d+/g) ?? [];
  const n = nums.length > 0 ? Number(nums[nums.length - 1]) : NaN;
  if (n === PEOPLE_ROW.limit.answer) return "ok";
  return n === PEOPLE_ROW.old?.value ? "old" : "fix";
}

/** 小川店長に チャットで 聞いた ことへの 答え（設計書の 日）。ほかの ことは 打ち合わせと 同じ 答え。 */
export function chatAnswer(text: string): { id: string; lines: readonly string[] } | null {
  const a = SEKKEISHO.hyo.chat.answers;
  if (/9人|9名|九人|大勢|団体/.test(key(text))) return { id: "kyunin", lines: a.kyunin };
  const ask = askOf(text);
  if (!ask) return null;
  if (ask.id === "ninzu") return { id: "ninzu", lines: a.ninzu };
  if (ask.id === "jikan" || ask.id === "mise-jikan") return { id: "jikan", lines: a.jikan };
  return { id: ask.id, lines: ask.again.flatMap((s) => s.lines) };
}

/** 送る 文の 足りない 所（1つ）。よければ null。 */
export function okuruFix(text: string): string | null {
  return SEKKEISHO.kakunin.okuru.need.find((n) => !hitsAny(text, n.anyOf))?.fix ?? null;
}

/** はっきり 聞けたか（ok = はっきり・bonyari =「どうですか」・null = ほか）。 */
export function askOk(text: string): "ok" | "bonyari" | null {
  const k = SEKKEISHO.kakunin.kiku;
  if (hits(text, k.heard)) return "ok";
  return hitsAny(text, k.bonyari.heard) ? "bonyari" : null;
}

// ── 公開 ──────────────────────────────────────

/** 「何を 使って 見ますか。」への 答えに 合う 言葉。 */
export function channelReply(text: string): readonly string[] {
  const k = KOKAI.saiyo.miru.kiku;
  return k.kotae.find((x) => hitsAny(text, x.heard))?.lines ?? k.hoka;
}

export function judgeKekkaSay(text: string): "ok" | "oksugi" | "fix" {
  const k = KOKAI.yoyaku.miseru.kekka;
  if (hits(text, k.heard)) return "ok";
  return hitsAny(text, k.oksugi.heard) ? "oksugi" : "fix";
}
export const asksKokai = (text: string): boolean => hits(text, KOKAI.yoyaku.miseru.ok.heard);

/** 9人の お客さまに、次に する ことが 書いて あるか。 */
export const kyuninOk = (text: string): boolean =>
  /電話|でんわ|れんらく|連絡|テーブル|てーぶる|席|分け|わけ|2つ|二つ|店|みせ|相談|そうだん/.test(
    key(text),
  );

// ── 原因さがし ──────────────────────────────────────

export type Kaeta = "kokai" | "shashin" | "coupon";
export type KaetaState = Record<Kaeta, boolean>;
export const KAETA_ON: KaetaState = { kokai: true, shashin: true, coupon: true };

const same = (when: Partial<Record<Kaeta, boolean>>, s: KaetaState) =>
  (Object.entries(when) as [Kaeta, boolean][]).every(([k, v]) => s[k] === v);

export function pressKekka(s: KaetaState, device: "pc" | "sp") {
  return GENIN.genin.kekka.find((k) => (!k.device || k.device === device) && same(k.when, s))!;
}
/** 押せた 時に 何が 分かったか（done = 原因が 1つに 決まった・mada = まだ 2つ 消えて いる）。 */
export function geninState(s: KaetaState): "done" | "mada" | null {
  if (same(GENIN.genin.done.when, s)) return "done";
  return same(GENIN.genin.mada.when, s) ? "mada" : null;
}

export const ruleOk = (text: string): boolean =>
  hits(text, GENIN.tasu.heard) && longEnough(text, 6);

/** もう 一度 テストする 行の えらび方。 */
export function judgeSaitest(picked: readonly number[]): "ok" | "nai" | "dake" | "nokori" {
  const { naoshita, all } = GENIN.saitest;
  if (!naoshita.every((n) => picked.includes(n))) return "nai";
  if (picked.length === all) return "ok";
  return picked.length === naoshita.length ? "dake" : "nokori";
}

// ── ビデオ ──────────────────────────────────────

export const videoById = (id: string) => VIDEO.videos.find((v) => v.id === id) ?? VIDEO.videos[0]!;

/** 山本社長の「次は、何を 足したら いいですか。」への 言葉（どんな 考えでも「いいですね」で 終わる）。 */
export function tsugiReply(text: string, kata: KataId): readonly string[] {
  const k = videoById("aoba-tsugi").kotae!;
  const extra = k.aikotoba.find(
    (a) => hitsAny(text, a.heard) && !(a.unlessMemo ?? []).includes(kata),
  );
  return [...(extra?.lines ?? []), ...k.itsumo];
}

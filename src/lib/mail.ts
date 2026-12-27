/**
 * お客さまへの メールの 判定（決まりで 見る。計算だけ。docs/design/09_チケットと朝礼.md §6）。
 * AI で 見る ときも、キーが 無い・失敗した ときは ここに 切りかえる（src/lib/ai/decisions.ts の judgeMail）。
 */
import mailsJson from "@content/mails.json";
import {
  MAIL_FIELD_IDS,
  type MailField,
  type MailFieldId,
  type MailTask,
  type NitteiCell,
} from "@/content/schema";
import { withClient } from "@/lib/clients";
import { gameYear, judgeSlots, nitteiById } from "@/lib/nittei";

export const MAILS = withClient((mailsJson as unknown as { mails: MailTask[] }).mails);

export type MailStatus = "ok" | "partial" | "missing";
export type MailTexts = Record<MailFieldId, string>;

export interface MailJudgeResult {
  items: Record<MailFieldId, MailStatus>;
  /** 文の 終わりが です・ます で、くだけた 言葉が 無いか。 */
  polite: boolean;
  /** 見つけた くだけた 言葉（無ければ null）。 */
  casual: string | null;
  passed: boolean;
  source: "ai" | "rule";
  /** 欄ごとの 直す こと（候補日の 欄。無い 欄は その 欄の fix を 出す）。 */
  notes?: Partial<Record<MailFieldId, string>>;
  /** 候補日の 欄で 読めた こま（書いた 順。合格した ときに 予定の 表に 使う）。 */
  cells?: NitteiCell[];
}

export const MAIL_FIELD_MAX = 60;
export const EMPTY_MAIL: MailTexts = {
  subject: "",
  atena: "",
  nanori: "",
  owabi: "",
  hokoku: "",
  korekara: "",
  orei: "",
  yotei: "",
  kouho1: "",
  kouho2: "",
  kouho3: "",
  musubi: "",
};

/**
 * はじめの 欄の 中身。given の ある 欄は その 文（%name% は 学生の 名前。学生は 書かない）。prefill の ある 欄は、保存した 学生の 文を 入れて おく（学生は 直せる）。
 * 「これから」で はじまって いない ときは、形（frame）の「〜」より 前の 言葉を つける。です・ますには 直さない。
 */
export function initialMailTexts(
  mail: Pick<MailTask, "fields">,
  saved: (name: string) => string,
  name = "",
): MailTexts {
  const texts = { ...EMPTY_MAIL };
  for (const f of mail.fields) {
    if (f.given) {
      texts[f.id] = f.given.replaceAll("%name%", name);
      continue;
    }
    const text = f.prefill ? saved(f.prefill).trim() : "";
    if (text) texts[f.id] = /^これから/.test(text) ? text : `${f.frame.split("〜")[0]}${text}`;
  }
  return texts;
}

/** 文の 終わりを 見る 欄（件名と 宛名は 文で ないので 見ない）。 */
const SENTENCE_FIELDS: readonly MailFieldId[] = [
  "nanori",
  "owabi",
  "hokoku",
  "korekara",
  "orei",
  "yotei",
  "musubi",
];

const strip = (s: string) => s.replace(/\s+/g, "");
const bare = (s: string) => strip(s).replace(/[。、！？!?,.「」]/g, "");

/** 1つの 欄の 判定。 */
export function judgeMailField(text: string, field: MailField): MailStatus {
  return judgeMailFieldWhy(text, field).status;
}

/** 1つの 欄の 判定と、✕の ときの 直す こと（must・forbid の 組ごとの fix。無ければ null）。 */
export function judgeMailFieldWhy(
  text: string,
  field: MailField,
): { status: MailStatus; fix: string | null } {
  const s = strip(text);
  if ([...bare(text)].length < field.min) return { status: "missing", fix: null };
  if (field.reject?.some((w) => s.includes(strip(w)))) return { status: "missing", fix: null };
  if (field.must.length > 0 && !field.must.some((w) => s.includes(w)))
    return { status: "missing", fix: null };
  const wrong = field.forbid?.find((f) => f.words.some((w) => s.includes(strip(w))));
  if (wrong) return { status: "missing", fix: wrong.fix };
  const lack = field.mustAlso?.find((g) => !g.anyOf.some((w) => s.includes(strip(w))));
  if (lack) return { status: "missing", fix: lack.fix };
  const ok = field.good.every((group) => group.some((w) => s.includes(w)));
  return { status: ok ? "ok" : "partial", fix: null };
}

/** あとに お礼・おわびが 続く「どうも」は ていねいな 言い方（くだけた 言葉に 数えない）。 */
export const DOUMO_POLITE = /どうも[、,]?(?=ありがとう|申し訳|すみません|お世話|恐れ入)/g;

/** くだけた 言葉を さがす（最初に 見つかった もの）。 */
export function findCasual(texts: MailTexts, casual: readonly string[]): string | null {
  const all = MAIL_FIELD_IDS.map((id) => strip(texts[id] ?? ""))
    .join("\n")
    .replace(DOUMO_POLITE, "");
  return casual.find((w) => all.includes(w)) ?? null;
}

const POLITE_END =
  /(です|ます|ました|ません|ませんでした|でした|ございます|ございました|ください|ましょう|でしょう)[ねよか]?$/;

/** ていねいさ: 文の 欄を「。！？」で 切り、空で ない 文が 全部 です・ます などで 終わるか。 */
export function judgeMailPolite(texts: MailTexts): boolean {
  const sentences = SENTENCE_FIELDS.flatMap((id) => strip(texts[id] ?? "").split(/[。！？!?]/))
    .map((x) => x.replace(/[、,]+$/, ""))
    .filter((x) => x.length > 0);
  if (sentences.length === 0) return false;
  return sentences.every((x) => POLITE_END.test(x));
}

/** 合格の 決まり: ✕が 1つも 無く、ていねいで、くだけた 言葉が 無い。 */
export function mailPassed(items: Record<MailFieldId, MailStatus>, polite: boolean): boolean {
  return polite && MAIL_FIELD_IDS.every((id) => items[id] !== "missing");
}

/** その メールで 使わない 欄は ○に して おく（✕に 数えない）。 */
const UNUSED_ITEMS: Record<MailFieldId, MailStatus> = {
  subject: "ok",
  atena: "ok",
  nanori: "ok",
  owabi: "ok",
  hokoku: "ok",
  korekara: "ok",
  orei: "ok",
  yotei: "ok",
  kouho1: "ok",
  kouho2: "ok",
  kouho3: "ok",
  musubi: "ok",
};

/** メールを 決まりで 見る。候補日の 欄（kind slot）は 予定の 表（calendar）で 見る（year は ゲームの 中の 年）。 */
export function judgeMailRule(
  texts: MailTexts,
  mail: Pick<MailTask, "fields" | "casual" | "calendar">,
  year: number = gameYear(),
): MailJudgeResult {
  const items = { ...UNUSED_ITEMS };
  const notes: Partial<Record<MailFieldId, string>> = {};
  const slotFields = mail.fields.filter((f) => f.kind === "slot");
  for (const field of mail.fields)
    if (field.kind !== "slot") {
      const r = judgeMailFieldWhy(texts[field.id] ?? "", field);
      items[field.id] = r.status;
      if (r.status === "missing" && r.fix) notes[field.id] = r.fix;
    }
  const task = nitteiById(mail.calendar);
  const cells: NitteiCell[] = [];
  if (task && slotFields.length > 0) {
    const res = judgeSlots(
      slotFields.map((f) => texts[f.id] ?? ""),
      task,
      year,
    );
    slotFields.forEach((f, i) => {
      const r = res[i]!;
      items[f.id] = r.status;
      if (r.note) notes[f.id] = r.note;
      if (r.cell && r.status !== "missing") cells.push(r.cell);
    });
  } else for (const f of slotFields) items[f.id] = "missing";
  const casual = findCasual(texts, mail.casual);
  const polite = !casual && judgeMailPolite(texts);
  return {
    items,
    polite,
    casual,
    passed: mailPassed(items, polite),
    source: "rule",
    ...(slotFields.length > 0 ? { notes, cells } : Object.keys(notes).length > 0 ? { notes } : {}),
  };
}

/** 不合格の ときに 出す「直す こと」1つ（✕の 欄 → くだけた 言葉 → 文の 終わり の 順）。 */
export type MailFix =
  { kind: "field"; id: MailFieldId } | { kind: "casual"; word: string } | { kind: "polite" } | null;

export function mailFixOne(
  res: MailJudgeResult,
  order: readonly MailFieldId[] = MAIL_FIELD_IDS,
): MailFix {
  const miss = order.find((id) => res.items[id] === "missing");
  if (miss) return { kind: "field", id: miss };
  if (res.casual) return { kind: "casual", word: res.casual };
  if (!res.polite) return { kind: "polite" };
  return null;
}

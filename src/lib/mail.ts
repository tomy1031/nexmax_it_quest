/**
 * お客さまへの メールの 判定（決まりで 見る。計算だけ。docs/design/09_チケットと朝礼.md §6）。
 * AI で 見る ときも、キーが 無い・失敗した ときは ここに 切りかえる（src/lib/ai/decisions.ts の judgeMail）。
 */
import mailsJson from "@content/mails.json";
import { MAIL_FIELD_IDS, type MailField, type MailFieldId, type MailTask } from "@/content/schema";

export const MAILS = (mailsJson as unknown as { mails: MailTask[] }).mails;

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
}

export const MAIL_FIELD_MAX = 60;
export const EMPTY_MAIL: MailTexts = {
  subject: "",
  atena: "",
  nanori: "",
  owabi: "",
  hokoku: "",
  orei: "",
  yotei: "",
  musubi: "",
};

/** 文の 終わりを 見る 欄（件名と 宛名は 文で ないので 見ない）。 */
const SENTENCE_FIELDS: readonly MailFieldId[] = [
  "nanori",
  "owabi",
  "hokoku",
  "orei",
  "yotei",
  "musubi",
];

const strip = (s: string) => s.replace(/\s+/g, "");
const bare = (s: string) => strip(s).replace(/[。、！？!?,.「」]/g, "");

/** 1つの 欄の 判定。 */
export function judgeMailField(text: string, field: MailField): MailStatus {
  const s = strip(text);
  if ([...bare(text)].length < field.min) return "missing";
  if (field.must.length > 0 && !field.must.some((w) => s.includes(w))) return "missing";
  return field.good.every((group) => group.some((w) => s.includes(w))) ? "ok" : "partial";
}

/** くだけた 言葉を さがす（最初に 見つかった もの）。 */
export function findCasual(texts: MailTexts, casual: readonly string[]): string | null {
  const all = MAIL_FIELD_IDS.map((id) => strip(texts[id] ?? "")).join("\n");
  return casual.find((w) => all.includes(w)) ?? null;
}

const POLITE_END =
  /(です|ます|ました|ません|ませんでした|でした|ございます|ございました|ください|ましょう)[ねよ]?$/;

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
  orei: "ok",
  yotei: "ok",
  musubi: "ok",
};

/** メールを 決まりで 見る。 */
export function judgeMailRule(
  texts: MailTexts,
  mail: Pick<MailTask, "fields" | "casual">,
): MailJudgeResult {
  const items = { ...UNUSED_ITEMS };
  for (const field of mail.fields) items[field.id] = judgeMailField(texts[field.id] ?? "", field);
  const casual = findCasual(texts, mail.casual);
  const polite = !casual && judgeMailPolite(texts);
  return { items, polite, casual, passed: mailPassed(items, polite), source: "rule" };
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

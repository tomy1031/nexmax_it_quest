/**
 * 情報セキュリティの 研修（ステージ security。docs/design/09_チケットと朝礼.md §14）の 計算と 3D の 状態。
 * ・メールの 怪しい 所（どの 所が どの 見分ける 点か）
 * ・パスワードの 強さ（練習用。打った パスワードは 保存しない・ログに 出さない）
 * ・2段階認証の コード
 * ・3D の オフィスの 状態（画面の ロック・紙・USB）。台本の fx で 変わる。
 */
import { create } from "zustand";
import securityJson from "@content/security.json";
import type {
  SecurityCheckKind,
  SecurityData,
  SecurityMail,
  ShitsumonField,
} from "@/content/schema";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { judgeShitsumonField, type ShitsumonItem } from "@/lib/shitsumon";

export const SECURITY = securityJson as unknown as SecurityData;
export const SECURITY_MAILS: readonly SecurityMail[] = SECURITY.inbox.mails;

/**
 * 受信箱の 画面の mode（"inbox" か "inbox:<組>"）で 出す メール。
 * "inbox:security2" は 3週目の ステージの、全員に 来た メールだけ（docs/design/19_案件の構成.md §4）。
 */
export function inboxMails(mode: string): readonly SecurityMail[] {
  if (mode === "inbox:security2" && SECURITY.security2) return SECURITY.security2.mails;
  return SECURITY_MAILS;
}

// ── メール ──

/** その 所を 押した とき: 怪しい 所なら その 点（kind）と 説明、ちがえば null。 */
export function spotAt(
  mail: SecurityMail,
  part: string,
): { kind: SecurityCheckKind; note: string } | null {
  const s = mail.spots.find((x) => x.part === part);
  return s ? { kind: s.kind, note: s.note } : null;
}

/** その メールで 見つける 点（重ならない）。 */
export function kindsOf(mail: SecurityMail): SecurityCheckKind[] {
  return [...new Set(mail.spots.map((s) => s.kind))];
}

/** 1通の 判定の 結果。safe = 本物と した、fake = 怪しい 所を 全部 見つけた。 */
export type MailVerdict = "safe" | "fake";

/** 全部の メールを 正しく 分けたか（怪しい メールは 全部の 点を 見つけた）。 */
export function inboxDone(
  done: Record<string, MailVerdict | undefined>,
  mails: readonly SecurityMail[] = SECURITY_MAILS,
): boolean {
  return mails.every((m) => done[m.id] === (m.fake ? "fake" : "safe"));
}

// ── パスワード（練習用） ──

export type PwProblem = "empty" | "bad" | "repeat" | "short" | "kinds";
export interface PwResult {
  /** 0 = 弱い・1 = まだ 弱い・2 = 強い・3 = とても 強い。 */
  level: 0 | 1 | 2 | 3;
  length: number;
  lower: boolean;
  upper: boolean;
  digit: boolean;
  symbol: boolean;
  /** 入って いた 弱い 言葉（無ければ null）。 */
  bad: string | null;
  /** いちばん 先に 直す こと（無ければ null）。 */
  problem: PwProblem | null;
  passed: boolean;
}

/**
 * パスワードの 強さ。合格は「min 文字 以上・字の 種類が 3つ 以上・弱い 言葉が 無い・同じ 字が 4つ 続かない」。
 * extraBad は 使う 人の 名前など（英字だけ 見る）。
 */
export function judgePassword(
  pw: string,
  min: number = SECURITY.password.min,
  extraBad: readonly string[] = [],
): PwResult {
  const length = [...pw].length;
  const lower = /[a-z]/.test(pw);
  const upper = /[A-Z]/.test(pw);
  const digit = /[0-9]/.test(pw);
  const symbol = /[^A-Za-z0-9]/.test(pw);
  const kinds = [lower, upper, digit, symbol].filter(Boolean).length;
  const low = pw.toLowerCase();
  const words = [...SECURITY.password.bad, ...extraBad.map((w) => w.toLowerCase())].filter((w) =>
    /^[a-z0-9]{3,}$/.test(w),
  );
  const bad = words.find((w) => low.includes(w)) ?? null;
  const repeat = /(.)\1{3,}/.test(pw);
  const problem: PwProblem | null =
    length === 0
      ? "empty"
      : bad
        ? "bad"
        : repeat
          ? "repeat"
          : length < min
            ? "short"
            : kinds < 3
              ? "kinds"
              : null;
  const passed = problem === null;
  const level: PwResult["level"] = passed
    ? length >= min + 4 && kinds === 4
      ? 3
      : 2
    : problem === "short" || problem === "kinds"
      ? length >= min - 4 && kinds >= 2
        ? 1
        : 0
      : 0;
  return { level, length, lower, upper, digit, symbol, bad, problem, passed };
}

/** 2段階認証の 6けたの コード（スマホに 届く。作り物）。 */
export function newCode(rand: () => number = Math.random): string {
  return Array.from({ length: 6 }, () => Math.floor(rand() * 10)).join("");
}

// ── 約束の 1文 ──

/** 約束を 決まりで 見る（要る ことば・です・ます・1文）。 */
export function judgePromise(
  text: string,
  field: ShitsumonField,
): ShitsumonItem & { many?: boolean } {
  const sentences = text
    .split(/[。．.!！?？\n]+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
  if (sentences.length > 1) return { status: "missing", fix: null, many: true };
  return judgeShitsumonField(text, field);
}

// ── 3D の オフィスの 状態 ──

export type PaperState = "desk" | "hand" | "drawer";
export type UsbState = "none" | "floor" | "taken";
/**
 * 3週目（security2）: ほかの 席の 画面の 怪しい メールと「！」の 印。
 * none = 無い・all = 全員の 画面に 出て いる・safe = NMチャットで 知らせて、印が 消えた。
 */
export type AlertState = "none" | "all" | "safe";
export interface SecurityScene {
  /** 自分の パソコンの 画面が ロック されて いるか。 */
  locked: boolean;
  paper: PaperState;
  usb: UsbState;
  /** スマホに 届いた コード（無ければ ""）。 */
  code: string;
  alert: AlertState;
  /** 山田さんと 田中さんの 前の 話（となりの 席の 画面が 赤く なる）を 見せて いる。 */
  kako: boolean;
}

export const INITIAL_SECURITY: SecurityScene = {
  locked: false,
  paper: "desk",
  usb: "none",
  code: "",
  alert: "none",
  kako: false,
};

/** この 状態を 使う ステージ（security と、3週目の security2）。 */
export const SECURITY_STAGES: readonly string[] = ["security", "security2"];

/** 台本の fx（fx:<id>）で 状態を 変える。知らない id は そのまま。 */
export function applySecurityFx(s: SecurityScene, id: string): SecurityScene {
  switch (id) {
    case "reset":
      return { ...INITIAL_SECURITY };
    case "lock":
      return { ...s, locked: true };
    case "unlock":
      return { ...s, locked: false };
    case "paper-hold":
      return { ...s, paper: "hand" };
    case "paper-away":
      return { ...s, paper: "drawer" };
    // 席に もどった あと: 紙は 引き出しの 中、画面は ロックの まま（席を 押すと 開く）
    case "back":
      return { ...s, locked: true, paper: "drawer", usb: "none" };
    case "usb":
      return { ...s, usb: "floor" };
    case "usb-taken":
      return { ...s, usb: "taken" };
    // 3週目（security2）
    case "mail-all":
      return { ...s, alert: "all" };
    case "safe":
      return { ...s, alert: "safe" };
    case "kako":
      return { ...s, kako: true };
    case "ima":
      return { ...s, kako: false };
    default:
      return s;
  }
}

export const useSecurity = create<SecurityScene>(() => ({ ...INITIAL_SECURITY }));

// 台本の fx は、3D が まだ 読みこみ中でも 受け取る（この ステージの 間だけ）
questEvents.on((name) => {
  if (!name.startsWith("fx:") || !SECURITY_STAGES.includes(usePlay.getState().stageId)) return;
  useSecurity.setState((s) => applySecurityFx(s, name.slice(3)));
});

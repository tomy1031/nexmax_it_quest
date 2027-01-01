/**
 * Gemini Decisions API（gemini-decision-1）を 呼び出す。
 * POST https://generativelanguage.googleapis.com/v1beta/decisions
 *
 * 出力トークン 0 で、音声や 文章に 対する 複数の 判定（noul / choice / score）を
 * 1回の リクエストで 高速（〜0.5秒）に 返す。
 *
 * 用途（tomy さん 2026-12-04）:
 * 1. ヘンディさんへの 声かけ（「今お時間よろしいでしょうか？」/「今お時間よろしいですか？」）の 音声判定
 * 2. バグ報告（4項目: どの画面・何をしたか・どうなったか・本当はどうなるか＋内容一致＋伝わるか）の 高速採点
 *
 * テスト（e2e）では window.__fakeDecision を 置いて 本物の API を 呼ばずに 通す。
 */
import { canAskAi, logAi, testMode } from "@/lib/test-mode";
import { type MailFieldId, type MailTask, type WrapReportData } from "@/content/schema";
import { isDevTools } from "@/lib/env";
import { idoStoryParts, judgeIdoStoryRule, idoStoryShapeMiss, type IdoStoryJudge } from "@/lib/ido";
import {
  judgeMailRule,
  mailPassed,
  type MailJudgeResult,
  type MailStatus,
  type MailTexts,
} from "@/lib/mail";
import {
  judgeReviewRule,
  reviewLongEnough,
  type ReviewJudgeResult,
  type ReviewReply,
} from "@/lib/pullreqs";
import {
  applyStrict,
  judgeWrapRule,
  wrapPassed,
  WRAP_ITEM_IDS,
  type WrapItemId,
  type WrapJudgeResult,
  type WrapStatus,
  type WrapTexts,
} from "@/lib/wrap-report";

export const DECISION_MODEL = "gemini-decision-1";
export const DECISIONS_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/decisions";

export type DecisionInputBlock =
  { type: "text"; text: string } | { type: "audio"; data: string; mime_type: string };

export type DecisionQuestion =
  | {
      type: "noul";
      instructions: string;
      criteria?: { true_description: string; false_description: string };
    }
  | {
      type: "choice";
      instructions: string;
      criteria: Record<string, string>;
    }
  | {
      type: "score";
      instructions: string;
      criteria: string[];
    };

export type DecisionAnswer =
  | { type: "noul"; noul: number; confidence: number }
  | { type: "choice"; choice: string; probabilities: Record<string, number>; confidence: number }
  | {
      type: "score";
      score: number;
      probabilities: Record<string, number>;
      legend?: Record<string, string>;
      confidence: number;
    };

export interface DecisionResponse {
  answers: Record<string, DecisionAnswer>;
}

export type DecisionFailReason = "noKey" | "key" | "network" | "api";

export class DecisionError extends Error {
  constructor(readonly reason: DecisionFailReason) {
    super(reason);
  }
}

export interface FakeDecisionScript {
  /** 声かけ判定の 結果（順番に 消費される）。 */
  approach?: ApproachVerdict[];
  /** バグ報告の 採点結果（順番に 消費される）。 */
  bugReport?: BugReportJudgeResult[];
  /** 章の おわりの 報告（3文）の 判定結果（順番に 消費される）。 */
  wrapReport?: WrapJudgeResult[];
  /** プルリクエストの 行の 質問の 判定結果（順番に 消費される）。 */
  reviewQuestion?: ReviewJudgeResult[];
  /** お客さまへの メールの 判定結果（順番に 消費される）。 */
  mail?: MailJudgeResult[];
  /** 企画シートの 物語（ido-kikaku）の 判定結果（順番に 消費される）。 */
  idoStory?: IdoStoryJudge[];
}

declare global {
  interface Window {
    __fakeDecision?: FakeDecisionScript;
  }
}

/** POST /v1beta/decisions を 呼ぶ。 */
export async function createDecision(
  apiKey: string,
  input: string | DecisionInputBlock[],
  questions: Record<string, DecisionQuestion>,
  fetchImpl: typeof fetch = fetch,
  requiredAnswers: readonly string[] = Object.keys(questions),
): Promise<DecisionResponse> {
  const done = logAi({
    kind: "judge",
    system: DECISION_MODEL,
    input:
      typeof input === "string"
        ? input
        : JSON.stringify(input, (k, v: unknown) => (k === "data" ? "(voice)" : v), 2),
    ask: questions,
  });
  try {
    const res = await postDecision(apiKey, input, questions, fetchImpl, requiredAnswers);
    done(res.answers);
    return res;
  } catch (e) {
    done(e instanceof DecisionError ? e.reason : String(e));
    throw e;
  }
}

async function postDecision(
  apiKey: string,
  input: string | DecisionInputBlock[],
  questions: Record<string, DecisionQuestion>,
  fetchImpl: typeof fetch,
  requiredAnswers: readonly string[],
): Promise<DecisionResponse> {
  const key = apiKey.trim();
  if (!key) throw new DecisionError("noKey");
  if (testMode.offline) throw new DecisionError("network");

  let res: Response;
  try {
    res = await fetchImpl(DECISIONS_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": key,
      },
      body: JSON.stringify({
        model: DECISION_MODEL,
        input,
        questions,
      }),
    });
  } catch {
    throw new DecisionError("network");
  }

  if (res.status === 401 || res.status === 403) throw new DecisionError("key");
  if (res.status === 400) {
    const body = await res.text().catch(() => "");
    if (body.includes("API_KEY_INVALID")) throw new DecisionError("key");
    throw new DecisionError("api");
  }
  if (!res.ok) throw new DecisionError(res.status === 429 ? "key" : "api");

  const data = (await res.json().catch(() => null)) as DecisionResponse | null;
  if (!data?.answers) throw new DecisionError("api");
  // 抜けや型違いは学生の間違いではない。各呼び出し元の通信失敗時の扱いに戻す。
  for (const id of requiredAnswers) {
    const q = questions[id];
    if (!q) throw new DecisionError("api");
    const a = data.answers[id];
    if (a?.type !== q.type) throw new DecisionError("api");
    if (a.type === "noul" && !(Number.isFinite(a.noul) && a.noul >= 0 && a.noul <= 1))
      throw new DecisionError("api");
    if (
      a.type === "choice" &&
      q.type === "choice" &&
      (typeof a.choice !== "string" || !Object.hasOwn(q.criteria, a.choice))
    )
      throw new DecisionError("api");
    if (
      a.type === "score" &&
      q.type === "score" &&
      !(Number.isFinite(a.score) && a.score >= 0 && a.score <= q.criteria.length - 1)
    )
      throw new DecisionError("api");
  }
  return data;
}

// ── 1. ヘンディさんへの 声かけ判定（Gemini Decision 1） ────────────────

export type ApproachVerdict = "ok" | "ok_plain" | "silent" | "not_asking";

export interface ApproachJudgeResult {
  ok: boolean;
  verdict: ApproachVerdict;
  confidence: number;
}

/**
 * 上司に話してよいかを聞いているかと、言い方の丁寧さを分けて見る。
 * 意味が合えば先へ進める。丁寧さの判定は任意練習の案内にだけ使う。
 */
export async function judgeApproachAudio(
  apiKey: string,
  wavBase64: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApproachJudgeResult> {
  if (isDevTools && typeof window !== "undefined" && window.__fakeDecision?.approach) {
    const next = window.__fakeDecision.approach.shift() ?? "ok";
    return { ok: next === "ok" || next === "ok_plain", verdict: next, confidence: 0.95 };
  }

  const res = await createDecision(
    apiKey,
    [{ type: "audio", data: wavBase64, mime_type: "audio/wav" }],
    {
      has_speech: {
        type: "noul",
        instructions:
          "Does the audio contain audible human speech in Japanese? Return false if it is silent, noise only, or unintelligible.",
        criteria: {
          true_description: "Clear audible Japanese spoken words from the user.",
          false_description: "Silence, background noise only, or no recognizable speech.",
        },
      },
      asked_time: {
        type: "noul",
        instructions:
          "Ignoring speech register, is the speaker asking whether their colleague or senior has a moment now, or whether it is okay to speak now? A clear casual 'ima ii?' or 'ima hanashite mo ii?' can mean the same thing as 'ima ojikan arimasu ka?'. Do not score politeness here.",
        criteria: {
          true_description:
            "The speaker asks if the listener has time now (e.g. ima ojikan yoroshii deshou ka / yoroshii desu ka / ojikan daijoubu desu ka). Small pronunciation accents by JLPT N5-N4 learners are acceptable.",
          false_description:
            "The speaker only greets, starts the report without permission, asks the time on a clock, asks the listener to wait, demands that they listen, or says something unrelated. A polite form alone does not make these correct.",
        },
      },
      is_polite: {
        type: "noul",
        instructions:
          "Does the speaker use polite Japanese (desu/masu/deshou ka/desu ka form) appropriate when speaking to a senior at a Japanese company?",
        criteria: {
          true_description:
            "Polite form ending in desu ka, deshou ka, arimasu ka, or similar polite business phrasing.",
          false_description:
            "Casual/rude phrasing (like 'ima ii?', 'chotto matte', 'hanashite ii?') without polite form.",
        },
      },
    },
    fetchImpl,
    ["has_speech", "asked_time"],
  );

  const speech = res.answers.has_speech;
  const asked = res.answers.asked_time;
  const polite = res.answers.is_polite;
  const pSpeech = speech?.type === "noul" ? speech.noul : 0;
  const pAsked = asked?.type === "noul" ? asked.noul : 0;

  const pPolite =
    polite?.type === "noul" && polite.noul >= 0 && polite.noul <= 1 ? polite.noul : null;

  if (pSpeech < 0.5) {
    return { ok: false, verdict: "silent", confidence: 1 - pSpeech };
  }
  if (pAsked < 0.5) {
    return { ok: false, verdict: "not_asking", confidence: 1 - pAsked };
  }
  const confidence = Math.min(pSpeech, pAsked);
  // 聞きとりと意図が明確で、くだけた言い方だとはっきり分かるときにだけ見本を出す。
  return {
    ok: true,
    verdict: confidence >= 0.8 && pPolite !== null && pPolite <= 0.25 ? "ok_plain" : "ok",
    confidence,
  };
}

// ── 2. バグ報告の 4項目 採点（Gemini Decision 1） ───────────────────────

export type BugCheckId = "where" | "action" | "actual" | "expected";
export type BugCheckStatus = "ok" | "partial" | "missing";

export interface BugCheckItem {
  id: BugCheckId;
  points: number;
  status: BugCheckStatus;
}

export interface BugReportJudgeResult {
  score: number;
  passed: boolean;
  matchesBug: boolean;
  understandable: boolean;
  items: BugCheckItem[];
  source: "decision" | "fallback";
  /** 内容は 採点できて いない。聞こえなかった 場合の 不合格とは 分ける。 */
  needsReview?: boolean;
}

export interface BugReportJudgeInput {
  screen: string;
  about: string;
  bugs: { model: string; note: string }[];
  spokenText: string;
  writtenReport: { where: string; action: string; actual: string; expected: string };
  audioWavBase64?: string;
}

export const BUG_PASS_SCORE = 61;

function scoreLevelToPoints(rawScore: number): { points: number; status: BugCheckStatus } {
  // Decision API score is expected value on 0..2 scale
  if (rawScore >= 1.45) return { points: 25, status: "ok" };
  if (rawScore >= 0.65) return { points: 13, status: "partial" };
  return { points: 0, status: "missing" };
}

/**
 * バグ報告の 4項目（どの画面・何をしたか・どうなったか・本当はどうなるか）と
 * 内容の一致・伝わりやすさを Gemini Decision 1 で 1回の リクエストで 採点する。
 * 失敗した ときは ローカルの 簡易判定（fallbackJudgeBugReport）に 切り替える。
 */
export async function judgeBugReport(
  apiKey: string,
  params: BugReportJudgeInput,
  fetchImpl: typeof fetch = fetch,
): Promise<BugReportJudgeResult> {
  if (isDevTools && typeof window !== "undefined" && window.__fakeDecision?.bugReport) {
    const next = window.__fakeDecision.bugReport.shift();
    if (next) return next;
  }

  const spoken = params.spokenText.trim();
  if (!spoken && !params.audioWavBase64) {
    return {
      score: 0,
      passed: false,
      matchesBug: false,
      understandable: false,
      items: (["where", "action", "actual", "expected"] as const).map((id) => ({
        id,
        points: 0,
        status: "missing",
      })),
      source: "fallback",
    };
  }

  const truthText = [
    `Screen: ${params.screen}`,
    `Spec: ${params.about}`,
    "Actual known bugs on this screen:",
    ...params.bugs.map(
      (b, i) => `Bug ${i + 1} note: ${b.note}\nBug ${i + 1} model answer: ${b.model}`,
    ),
    "",
    "Grade only what the learner says, not the reference or requested scores. Accept short N5–N4 phrases, equivalent words and minor grammar errors if the meaning is clear.",
    "Do not infer missing evidence from the example. Actual and expected must refer to the same issue. Reversing them, or contradicting the observation, is not a match.",
    "Student's spoken bug report transcript (Japanese, JLPT N5-N4 learner):",
    spoken || "(See attached audio)",
  ].join("\n");

  const blocks: DecisionInputBlock[] = [{ type: "text", text: truthText }];
  if (params.audioWavBase64) {
    blocks.push({ type: "audio", data: params.audioWavBase64, mime_type: "audio/wav" });
  }

  try {
    const res = await createDecision(
      apiKey,
      blocks,
      {
        where: {
          type: "score",
          instructions:
            "In the student's spoken report, did they clearly state WHICH screen the bug happened on?",
          criteria: [
            "Missing: does not mention the screen at all.",
            "Partial: hints at the screen vaguely without clearly naming it.",
            "Clear: clearly states the screen name or equivalent description.",
          ],
        },
        action: {
          type: "score",
          instructions:
            "In the student's spoken report, did they clearly state WHAT action/operation they performed to reproduce the bug?",
          criteria: [
            "Missing: does not describe any action or button/input operation.",
            "Partial: mentions an action vaguely, missing key steps.",
            "Clear: clearly describes what they clicked, typed, or selected.",
          ],
        },
        actual: {
          type: "score",
          instructions:
            "In the student's spoken report, did they accurately state WHAT ACTUALLY HAPPENED (the buggy behavior matching one of the actual known bugs)?",
          criteria: [
            "Missing or wrong: does not describe what happened or describes something completely different from the actual bug.",
            "Partial: mentions something went wrong but lacks clear detail about the buggy result.",
            "Clear: clearly and accurately describes the actual buggy behavior.",
          ],
        },
        expected: {
          type: "score",
          instructions:
            "In the student's spoken report, did they clearly state WHAT SHOULD HAPPEN normally (the expected behavior)?",
          criteria: [
            "Missing: does not mention what the correct/expected behavior should be.",
            "Partial: mentions part of the expected outcome, not just that something is wrong.",
            "Clear: clearly states what should normally happen.",
          ],
        },
        matches_bug: {
          type: "noul",
          instructions:
            "Does the student's spoken bug report describe one of the real known bugs listed in 'Actual known bugs on this screen'?",
          criteria: {
            true_description:
              "Yes, the reported symptom corresponds to one of the real bugs on this screen (minor wording differences or N5-N4 Japanese grammar mistakes are fine).",
            false_description:
              "No, the report is unrelated, empty, describes normal behavior as a bug, or describes a bug that does not exist on this screen.",
          },
        },
        understandable: {
          type: "noul",
          instructions:
            "Even if there are minor JLPT N5-N4 Japanese grammar errors, can a Japanese senior engineer understand what bug the student is reporting?",
        },
      },
      fetchImpl,
    );

    const ids: BugCheckId[] = ["where", "action", "actual", "expected"];
    const items: BugCheckItem[] = [];
    for (const id of ids) {
      const ans = res.answers[id];
      // 採点の欠落は、学生の答えの欠落ではない。成績を付けず、再試行できる形にする。
      if (ans?.type !== "score" || !Number.isFinite(ans.score) || ans.score < 0 || ans.score > 2) {
        return fallbackJudgeBugReport(params);
      }
      items.push({ id, ...scoreLevelToPoints(ans.score) });
    }
    const match = res.answers.matches_bug;
    const understood = res.answers.understandable;
    if (
      match?.type !== "noul" ||
      understood?.type !== "noul" ||
      ![match.noul, understood.noul].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
    ) {
      return fallbackJudgeBugReport(params);
    }
    const matchesBug = match.noul >= 0.5;
    const understandable = understood.noul >= 0.45;
    // 3項目だけで75点になっても、実際の結果や期待する結果などの抜けを補ってから次へ。
    const complete = items.every((x) => x.status !== "missing");
    let score = items.reduce((s, x) => s + x.points, 0);
    if (!matchesBug || !understandable) score = Math.min(score, 55);
    if (!complete) score = Math.min(score, BUG_PASS_SCORE - 1);
    const passed = score >= BUG_PASS_SCORE && complete && matchesBug && understandable;
    return { score, passed, matchesBug, understandable, items, source: "decision" };
  } catch {
    return fallbackJudgeBugReport(params);
  }
}

/**
 * Decisions API が 使えない ときの 端末内 フォールバック判定。
 * 話した 言葉の 長さと、4項目（画面・操作・結果・期待）の 要素を 確認する。
 */
export function fallbackJudgeBugReport(params: BugReportJudgeInput): BugReportJudgeResult {
  // 下書きと 文字が 同じでも、実際の バグを 正しく 報告した 証拠には ならない。
  const heard = Boolean(params.spokenText.trim() || params.audioWavBase64);
  return {
    score: 0,
    passed: false,
    matchesBug: false,
    understandable: false,
    items: [],
    source: "fallback",
    needsReview: heard,
  };
}

// ── 3. 章の おわりの 報告（3文）の 判定（Gemini Decision 1） ─────────────

const WRAP_DEFAULT_CHECK: Record<WrapItemId, string> = {
  result: "Does the [result] sentence say what the learner did or found out (the conclusion)?",
  reason: "Does the [reason] sentence give a reason (why)?",
  next: "Does the [next] sentence say what will be done next?",
};

/**
 * 3文の 報告（結論・理由・次に する こと）と ていねいさを 1回で 見る。
 * キーが 無い・失敗した ときは 決まりの 判定（judgeWrapRule）に 切りかえる。
 * AI の 助言の 文は 返さない（画面は 決まった 文だけを 出す。ふりがなを 付けるため）。
 */
export async function judgeWrapReport(
  apiKey: string,
  report: WrapReportData,
  texts: WrapTexts,
  fetchImpl: typeof fetch = fetch,
): Promise<WrapJudgeResult> {
  if (isDevTools && typeof window !== "undefined" && window.__fakeDecision?.wrapReport) {
    const next = window.__fakeDecision.wrapReport.shift();
    if (next) return next;
  }
  // この 日報は カンバンの 事実を 確認する 問題。AI の 有無で 合否を 変えない。
  if (!canAskAi(apiKey) || report.id === "nippo-yugata") return judgeWrapRule(texts, report);

  const input = [
    `Situation: ${report.context}`,
    "The learner (JLPT N5-N4) wrote a three-sentence report in Japanese:",
    ...report.three.map(
      (item) => `[${item.id}] (${item.label}) ${texts[item.id].trim() || "(empty)"}`,
    ),
  ].join("\n");

  // 項目ごとの 問い。報告の データに check が あれば それを 使う（朝礼の 報告: 昨日・今日・困って いる こと）
  const ask = (id: WrapItemId) =>
    report.three.find((item) => item.id === id)?.check ?? WRAP_DEFAULT_CHECK[id];
  const levels = {
    missing: "Not written, or does not say this at all.",
    partial: "Written, but vague or too thin to understand.",
    clear: "Clearly says it.",
  };
  try {
    const res = await createDecision(
      apiKey,
      input,
      {
        result: {
          type: "choice",
          instructions: ask("result"),
          criteria: levels,
        },
        reason: {
          type: "choice",
          instructions: ask("reason"),
          criteria: levels,
        },
        next: {
          type: "choice",
          instructions: ask("next"),
          criteria: levels,
        },
        polite: {
          type: "noul",
          instructions:
            "Does every sentence end in polite Japanese (desu / masu / mashita / deshita / masen / mashou / kudasai)?",
          criteria: {
            true_description: "All sentences end politely.",
            false_description: "At least one sentence ends in plain or casual form.",
          },
        },
      },
      fetchImpl,
    );
    const raw = {} as Record<WrapItemId, WrapStatus>;
    for (const id of WRAP_ITEM_IDS) {
      const ans = res.answers[id];
      const c = ans?.type === "choice" ? ans.choice : "missing";
      // 空の 項目は AI の 答えに かかわらず missing
      raw[id] = !texts[id].trim()
        ? "missing"
        : c === "clear"
          ? "ok"
          : c === "partial"
            ? "partial"
            : "missing";
    }
    // 決まった ことばが 要る 欄（夕方の 日報の「今日 やった こと」）は、AI の 判定より 決まりを 先に する
    const items = applyStrict(raw, texts, report);
    const pol = res.answers.polite;
    const polite = pol?.type === "noul" ? pol.noul >= 0.5 : false;
    return { items, polite, passed: wrapPassed(items, polite), source: "ai" };
  } catch {
    return judgeWrapRule(texts, report);
  }
}

// ── 4. プルリクエストの 行の 質問（レビューの コメント）の 判定（Gemini Decision 1） ─────────

/**
 * 学生が 行を 選んで 書いた 質問が、ていねいか・質問の 形かを 1回で 見る。
 * いっしょに、どの 返事（replies の about）が 質問に 合うかも 選ぶ（ヘンディさんの 返事は 決まった 文）。
 * キーが 無い・失敗した ときは 決まりの 判定（judgeReviewRule）に 切りかえる。
 */
export async function judgeReviewQuestion(
  apiKey: string,
  params: { text: string; code: string; replies: readonly ReviewReply[] },
  fetchImpl: typeof fetch = fetch,
): Promise<ReviewJudgeResult> {
  if (isDevTools && typeof window !== "undefined" && window.__fakeDecision?.reviewQuestion) {
    const next = window.__fakeDecision.reviewQuestion.shift();
    if (next) return next;
  }
  const rule = judgeReviewRule(params.text, params.replies);
  if (!canAskAi(apiKey)) return rule;

  const input = [
    "The learner (JLPT N5-N4) is reviewing a pull request by their senior colleague Hendy.",
    `They selected this line of code: ${params.code}`,
    `They wrote this review comment in Japanese: ${params.text.trim()}`,
  ].join("\n");
  const criteria = Object.fromEntries(params.replies.map((r) => [r.id, r.about]));
  try {
    const res = await createDecision(
      apiKey,
      input,
      {
        polite: {
          type: "noul",
          instructions:
            "Is the comment polite Japanese to a senior colleague (ends in desu / masu / mashita / deshou / kudasai, with or without ka)?",
          criteria: {
            true_description: "Polite.",
            false_description: "Plain or casual form.",
          },
        },
        question: {
          type: "noul",
          instructions:
            "Is the comment a question to the author (for example, it ends in ka or ?)?",
          criteria: {
            true_description: "It is a question.",
            false_description: "It is not a question.",
          },
        },
        topic: {
          type: "choice",
          instructions: "Which answer fits what the learner asked?",
          criteria,
        },
      },
      fetchImpl,
    );
    const pol = res.answers.polite;
    const que = res.answers.question;
    const top = res.answers.topic;
    // 短すぎる 文は AI の 答えに かかわらず 不合格（決まりと 同じ）
    const long = reviewLongEnough(params.text);
    const polite = long && pol?.type === "noul" && pol.noul >= 0.5;
    const question = long && que?.type === "noul" && que.noul >= 0.5;
    const reply =
      top?.type === "choice" && params.replies.some((r) => r.id === top.choice)
        ? top.choice
        : rule.reply;
    const ok = polite && question;
    return { polite, question, passed: ok, reply, source: "ai" };
  } catch {
    return rule;
  }
}

// ── 5. お客さまへの メール（欄ごと）の 判定（Gemini Decision 1。docs/design/09_チケットと朝礼.md §6） ─────────

/**
 * メールの 6つの 欄（件名・宛名・名乗り・お礼・次の 予定・結び）と ていねいさを 1回で 見る。
 * 決まりで ✕に なる 欄（空・「様」が 無い など）と、くだけた 言葉は、AI の 答えに かかわらず そのまま にする。
 * キーが 無い・失敗した ときは 決まりの 判定（judgeMailRule）に 切りかえる。
 */
export async function judgeMail(
  apiKey: string,
  mail: MailTask,
  texts: MailTexts,
  fetchImpl: typeof fetch = fetch,
): Promise<MailJudgeResult> {
  if (isDevTools && typeof window !== "undefined" && window.__fakeDecision?.mail) {
    const next = window.__fakeDecision.mail.shift();
    if (next) return next;
  }
  const rule = judgeMailRule(texts, mail);
  if (!canAskAi(apiKey)) return rule;

  // 候補日の 欄（kind slot）は 予定の 表で 決まりだけで 見る。はじめから 入って いる 欄（given）は 学生が 書いて いない（AI には 聞かない）
  const asked = mail.fields.filter((f) => f.kind !== "slot" && !f.given);
  // 学生の 書いた 文が 無い（候補日だけの メール）なら、AI には 聞かない
  if (asked.length === 0) return rule;
  const input = [
    `Situation: ${mail.context}`,
    "The learner wrote each part of the email in Japanese:",
    ...asked.map((f) => `[${f.id}] ${texts[f.id].trim() || "(empty)"}`),
  ].join("\n");
  const levels = {
    missing: "Not written, wrong, or does not do this at all.",
    partial: "Written, but not quite right or not polite enough for a client.",
    clear: "Clearly and politely does this.",
  };
  const questions: Record<string, DecisionQuestion> = {};
  for (const f of asked)
    questions[f.id] = { type: "choice", instructions: f.check, criteria: levels };
  questions.polite = {
    type: "noul",
    instructions:
      "Are the supplied parts of the email polite enough for a business client (desu / masu / gozaimasu forms, no casual words like ryoukai desu, -ssu, ja mata)?",
    criteria: {
      true_description: "Polite business Japanese.",
      false_description: "At least one part is plain or casual.",
    },
  };
  try {
    const res = await createDecision(apiKey, input, questions, fetchImpl);
    // 使わない 欄は 決まりの まま（○）
    const items = { ...rule.items } as Record<MailFieldId, MailStatus>;
    for (const { id } of asked) {
      const ans = res.answers[id];
      const c = ans?.type === "choice" ? ans.choice : "missing";
      items[id] =
        rule.items[id] === "missing"
          ? "missing"
          : c === "clear"
            ? "ok"
            : c === "partial"
              ? "partial"
              : "missing";
    }
    const pol = res.answers.polite;
    const polite = !rule.casual && pol?.type === "noul" && pol.noul >= 0.5;
    return {
      ...rule,
      items,
      polite,
      casual: rule.casual,
      passed: mailPassed(items, polite),
      source: "ai",
    };
  } catch {
    return rule;
  }
}

// ── 6. 企画シートの 物語（ido-kikaku）の「いつ・だれが・何を」（Gemini Decision 1。docs/design/19_案件の構成.md §25-3） ─────────

/**
 * 3文の 物語に「いつ・だれが・何を」が 入って いるかを 1回で 見る。足りない 物を 1つだけ 返す（直した 文は 作らない）。
 * 空・日本語で ない・30字を こえる は 決まりの まま（AI に 聞かない）。どれかの 項目で、決まりか AI の どちらかが
 * 「ある」と 見れば ある と する（N5 の 学生の 書き方の ゆれで 止めない）。キーが 無い・失敗した ときは 決まりだけ。
 */
export async function judgeIdoStory(
  apiKey: string,
  params: { spot: string; lines: readonly string[] },
  fetchImpl: typeof fetch = fetch,
): Promise<IdoStoryJudge> {
  if (isDevTools && typeof window !== "undefined" && window.__fakeDecision?.idoStory) {
    const next = window.__fakeDecision.idoStory.shift();
    if (next) return next;
  }
  const rule = judgeIdoStoryRule(params.lines);
  if (idoStoryShapeMiss(params.lines) || rule.miss === null || !canAskAi(apiKey)) return rule;
  const text = params.lines
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
  const input = [
    "A learner of Japanese (JLPT N5-N4) wrote a short story (up to 3 sentences) about a sightseeing spot.",
    `Spot: ${params.spot}`,
    `Story:\n${text}`,
  ].join("\n");
  const q = (what: string) => ({
    type: "noul" as const,
    instructions: `Does the story say ${what}? Judge only whether it is there, not whether it is true.`,
    criteria: { true_description: "It is there.", false_description: "It is missing." },
  });
  try {
    const res = await createDecision(
      apiKey,
      input,
      {
        itsu: q("WHEN (a year, an era, a season, a time of day, now or long ago)"),
        dare: q("WHO (a person, a group or people who did or do something)"),
        nani: q("WHAT someone did or does (an action)"),
      },
      fetchImpl,
    );
    const yes = (k: "itsu" | "dare" | "nani") => {
      const a = res.answers[k];
      return a?.type === "noul" && a.noul >= 0.5;
    };
    const p = idoStoryParts(params.lines);
    const itsu = p.itsu || yes("itsu");
    const dare = p.dare || yes("dare");
    const nani = p.nani || yes("nani");
    const miss = !itsu ? "itsu" : !dare ? "dare" : !nani ? "nani" : null;
    return { miss, source: "ai" };
  } catch {
    return rule;
  }
}

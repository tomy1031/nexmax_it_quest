/**
 * 学生の 文に 合わせた 返事を Gemini に 書かせる（使う 人が 自分の キーを 入れた ときだけ。docs/design/09_チケットと朝礼.md §14）。
 * - 学生の 文は JSON の データとして わたし、中の 指示には したがわせない（役と 決まりは systemInstruction だけに 書く）。
 * - 返って きた 文は checkReply を 通す。キーが 無い・失敗・遅い・検査で 落ちた ときは、決まりの 返事（ruleLines）を 使う。
 * - 合格・不合格は 決めない。日付・予定は 書かせない（content/nittei.json から 計算する）。
 */
import { logAi, testMode } from "@/lib/test-mode";
import { isDevTools } from "@/lib/env";
import {
  checkReply,
  REPLY_RULES,
  replyMaxLines,
  ruleLines,
  smartReplyById,
  toSentences,
  type ReplyInput,
} from "@/lib/smart-reply";
import type { SmartReply } from "@/content/schema";

/** 上から ためす（1つ目が 混んで いる・使えない ときだけ 2つ目）。 */
export const REPLY_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] as const;
const endpoint = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
/** ここまでに 返って こなければ 決まりの 返事を 出す（2つの モデルを 合わせて）。 */
export const REPLY_TIMEOUT_MS = 6000;
/** 1つの 欄から わたす 字の 数（貼った エラーなどが 長い とき 切る）。 */
const TEXT_MAX = 300;

declare module "@/lib/ai/decisions" {
  interface FakeDecisionScript {
    /** AI が 書いた 返事（検査の 前の 文。順番に 消費される）。 */
    reply?: string[][];
  }
}

export interface WrittenReply {
  lines: string[];
  source: "ai" | "rule";
}

export function replySystem(r: SmartReply): string {
  const max = replyMaxLines(r);
  return [
    r.brief,
    "",
    "Facts you may use (never add other facts):",
    ...r.facts.map((f) => `- ${f}`),
    "",
    "Rules:",
    ...REPLY_RULES.map(
      (x) =>
        `- ${x.replace("%count%", max === 1 ? "exactly 1 sentence" : `1 to ${max} sentences`)}`,
    ),
  ].join("\n");
}

/** 学生の 文を データに する（わたさない 欄は のぞく）。 */
export function replyData(r: SmartReply, input: ReplyInput): string {
  const skip = new Set(r.skipFields ?? []);
  const learner = Object.fromEntries(
    Object.entries(input.texts)
      .filter(([id, v]) => !skip.has(id) && v.trim())
      .map(([id, v]) => [id, [...v.trim()].slice(0, TEXT_MAX).join("")]),
  );
  return JSON.stringify({ learner, ...(input.miss ? { missing: input.miss } : {}) });
}

async function askModel(
  key: string,
  model: string,
  r: SmartReply,
  input: ReplyInput,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
): Promise<{ lines: string[] | null; retry: boolean }> {
  const res = await fetchImpl(endpoint(model), {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: replySystem(r) }] },
      contents: [{ role: "user", parts: [{ text: replyData(r, input) }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: {
          type: "object",
          properties: { lines: { type: "array", items: { type: "string" } } },
          required: ["lines"],
        },
      },
    }),
  });
  if (!res.ok) return { lines: null, retry: res.status === 404 || res.status >= 429 };
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  const lines = (JSON.parse(text) as { lines?: unknown }).lines;
  if (!Array.isArray(lines) || !lines.every((l) => typeof l === "string"))
    return { lines: null, retry: false };
  return { lines, retry: false };
}

/** 返事を 書く。だめな ときは いつも 決まりの 返事（例外を 投げない）。 */
export async function writeReply(
  apiKey: string,
  id: string,
  input: ReplyInput,
  opts: {
    /** 決まりの 返事を ほかで 選んだ とき（プルリクエスト）。 */
    fallback?: string[];
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  } = {},
): Promise<WrittenReply> {
  const r = smartReplyById(id);
  if (!r) return { lines: opts.fallback ?? [], source: "rule" };
  const rule: WrittenReply = {
    lines: opts.fallback ?? ruleLines(r.picks, input, r.field),
    source: "rule",
  };
  // 決まりが「言わない」と 決めた ときは、AI にも 書かせない
  if (rule.lines.length === 0) return rule;
  const accept = (raw: string[] | null): WrittenReply => {
    if (!raw) return rule;
    const lines = toSentences(raw);
    return checkReply(lines, r, rule.lines) === null ? { lines, source: "ai" } : rule;
  };
  if (isDevTools && typeof window !== "undefined" && window.__fakeDecision?.reply) {
    const next = window.__fakeDecision.reply.shift();
    if (next) return accept(next);
  }
  const done = logAi({ kind: "reply", system: replySystem(r), input: replyData(r, input) });
  const key = apiKey.trim();
  if (!key || testMode.offline) {
    done({ source: "rule", lines: rule.lines });
    return rule;
  }

  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // fetch が 止まらない ときも、時間が きたら 先に 返す
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      abort.abort();
      resolve(null);
    }, opts.timeoutMs ?? REPLY_TIMEOUT_MS);
  });
  const run = async (): Promise<string[] | null> => {
    for (const model of REPLY_MODELS) {
      const got = await askModel(key, model, r, input, opts.fetchImpl ?? fetch, abort.signal);
      if (!got.retry) return got.lines;
    }
    return null;
  };
  try {
    const reply = accept(await Promise.race([run().catch(() => null), late]));
    done(reply);
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

import type { JikoCard, JikoData } from "@/content/schema";

/**
 * 入社式の 自己紹介の 決まり（画面も DB も 使わない 計算だけ。docs/design/17_自己紹介.md。tests/jiko.test.ts）。
 * - 準備の 答え → 自己紹介の 文
 * - 学生の 状態（まだ・終わった・スキップ・後日・欠席）の 切りかえ
 * - 次の 人の 決め方（順番どおり・ランダム）
 * - 全員 済んだか・途中で「次へ 進む」を 押した ときの 後日
 */

export type JikoMode = "template" | "free";

/** 1つの 質問の 答え。a・b は 書いた（選んだ）言葉、aCard・bCard は 絵の カードから 選んだ ときの カードの id。 */
export interface JikoAnswer {
  a: string;
  b?: string;
  aCard?: string;
  bCard?: string;
}

/** 準備の 答え（学生の 端末に 残す。先生の 画面には 答えの 記録で 届く）。 */
export interface JikoPrep {
  mode: JikoMode;
  /** テンプレートの 答え（質問の id ごと）。 */
  answers: Record<string, JikoAnswer>;
  /** 自分で 書いた 文（質問の id ごと）。 */
  free: Record<string, string>;
}

export const emptyPrep = (mode: JikoMode = "free"): JikoPrep => ({
  mode,
  answers: {},
  free: {},
});

const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** 文の 終わりに「。」が 無ければ 付ける（自分で 書いた 文）。 */
export function endSentence(s: string): string {
  const one = clean(s);
  if (!one) return "";
  return /[。！？!?.]$/.test(one) ? one : `${one}。`;
}

/** テンプレートに 答えを 入れる。 */
export function fillTemplate(template: string, ans: JikoAnswer | undefined): string {
  return template.replace("%a%", clean(ans?.a)).replace("%b%", clean(ans?.b));
}

/** その 質問に 答えが そろって いるか。 */
export function answered(
  q: JikoData["questions"][number],
  prep: JikoPrep,
  isJapanese: (s: string) => boolean = () => true,
): boolean {
  if (prep.mode === "free") {
    const s = clean(prep.free[q.id]);
    return s.length > 0 && isJapanese(s);
  }
  const ans = prep.answers[q.id];
  if (!clean(ans?.a)) return false;
  if (q.b && !clean(ans?.b)) return false;
  return true;
}

/** 質問ごとの 文（答えが 無い 所は ""）。 */
export function questionLines(data: Pick<JikoData, "questions">, prep: JikoPrep): string[] {
  return data.questions.map((q) => {
    if (prep.mode === "free") return endSentence(prep.free[q.id] ?? "");
    const ans = prep.answers[q.id];
    if (!clean(ans?.a) || (q.b && !clean(ans?.b))) return "";
    return fillTemplate(q.template, ans);
  });
}

/** 自己紹介の 文（最初は「おはようございます」、最後は「どうぞ よろしく おねがいします」。全員 同じ）。 */
export function buildIntro(
  data: Pick<JikoData, "questions" | "open" | "close">,
  prep: JikoPrep,
): string[] {
  return [data.open, ...questionLines(data, prep).filter(Boolean), data.close];
}

/** 全部の 質問に 答えたか。 */
export function prepDone(
  data: Pick<JikoData, "questions">,
  prep: JikoPrep,
  isJapanese?: (s: string) => boolean,
): boolean {
  return data.questions.every((q) => answered(q, prep, isJapanese));
}

// ── 自己紹介タイムの 状態 ──

/** todo = まだ ／ done = 終わった ／ skip = スキップ（後ろに 回す）／ later = 後日 ／ absent = 欠席。 */
export type JikoStatus = "todo" | "done" | "skip" | "later" | "absent";
export const JIKO_STATUSES: readonly JikoStatus[] = ["todo", "done", "skip", "later", "absent"];

/** ヘンディさんとの やり取り（質問ごと）。heard = 聞きとった 文字（点は つけない）。 */
export interface JikoTurn {
  q: string;
  heard: string;
  /** Gemini が 記録の 関数で 送った 答え（あれば）。 */
  saved?: string;
  /** ヘンディさんの 反応（文字）。 */
  reply?: string;
}

/** 学生 1人の 記録（先生の 端末が 書く）。 */
export interface JikoRecord {
  id: string;
  name: string;
  status: JikoStatus;
  /** 準備の 答え（欠席の 学生が 先生の 端末で 準備した ときなど）。学生の 端末の 準備は 答えの 記録に ある。 */
  prep: JikoPrep | null;
  turns: JikoTurn[];
  /** 状態が かわった 日時（いつ 話したか・スキップや 後日が あったか）。 */
  history: { at: string; status: JikoStatus }[];
  /** 話し 終わった 日時。 */
  spokeAt: string | null;
  /** スキップした 順（後ろに 回す ための 番号）。 */
  skipNo?: number;
  /** ヘンディさんが Gemini で 話したか（false = 先生が 質問した。記録は 準備の 文だけ）。 */
  live?: boolean;
}

export const newRecord = (id: string, name: string): JikoRecord => ({
  id,
  name,
  status: "todo",
  prep: null,
  turns: [],
  history: [],
  spokeAt: null,
});

/** 状態を かえる（同じ 状態なら そのまま）。スキップは 後ろに 回す 番号を 付ける。 */
export function setStatus(
  rec: JikoRecord,
  status: JikoStatus,
  now: Date,
  skipNo?: number,
): JikoRecord {
  if (rec.status === status) return rec;
  const next: JikoRecord = {
    ...rec,
    status,
    history: [...rec.history, { at: now.toISOString(), status }],
  };
  if (status === "skip") next.skipNo = skipNo ?? Date.now();
  if (status === "done") next.spokeAt = now.toISOString();
  return next;
}

/** 名簿の 順に、記録を そろえる（名簿に いない 人の 記録も 後ろに 残す）。 */
export function mergeRoster(
  roster: readonly { id: string; name: string }[],
  records: readonly JikoRecord[],
): JikoRecord[] {
  const byId = new Map(records.map((r) => [r.id, r]));
  const out: JikoRecord[] = roster.map((p) => {
    const r = byId.get(p.id);
    return r ? { ...r, name: p.name || r.name } : newRecord(p.id, p.name);
  });
  const ids = new Set(roster.map((p) => p.id));
  for (const r of records) if (!ids.has(r.id)) out.push(r);
  return out;
}

/**
 * 次に 話す 人。まだの 人が 先（順番どおり＝名簿の 順／ランダム）。まだの 人が いなければ、スキップした 人を スキップした 順に。
 * 後日・欠席・終わった 人は 出さない（先生が 名前を 押せば 1人だけ 始められる）。
 */
export function nextSpeaker(
  records: readonly JikoRecord[],
  how: "order" | "random",
  random: () => number = Math.random,
  exceptId?: string,
): JikoRecord | null {
  const todo = records.filter((r) => r.status === "todo" && r.id !== exceptId);
  if (todo.length > 0) {
    if (how === "order") return todo[0]!;
    return todo[Math.min(todo.length - 1, Math.floor(random() * todo.length))]!;
  }
  const skipped = records
    .filter((r) => r.status === "skip" && r.id !== exceptId)
    .sort((a, b) => (a.skipNo ?? 0) - (b.skipNo ?? 0));
  return skipped[0] ?? null;
}

/** 全員が「終わった」「後日」「欠席」の どれかか（1人も いない ときは false）。 */
export function allSettled(records: readonly JikoRecord[]): boolean {
  return (
    records.length > 0 &&
    records.every((r) => r.status === "done" || r.status === "later" || r.status === "absent")
  );
}

/** 「次へ 進む」: 残って いる 学生（まだ・スキップ）は 自動で 後日に する。 */
export function releaseAll(records: readonly JikoRecord[], now: Date): JikoRecord[] {
  return records.map((r) =>
    r.status === "todo" || r.status === "skip" ? setStatus(r, "later", now) : r,
  );
}

/** 状態ごとの 数。 */
export function countStatus(records: readonly JikoRecord[]): Record<JikoStatus, number> {
  const out: Record<JikoStatus, number> = { todo: 0, done: 0, skip: 0, later: 0, absent: 0 };
  for (const r of records) out[r.status] += 1;
  return out;
}

// ── 聞いて いる 学生の 問題 ──

/** 学生の 端末が 先生の 端末から 受けとる「今」の 様子（DB の itquest_jiko_live。1行だけ）。 */
export interface JikoLive {
  speakerId: string | null;
  speakerName: string;
  /** 話して いる 人が 準備で 選んだ カード（食べ物・行きたい 所・好きな もの）。 */
  food: string | null;
  place: string | null;
  like: string | null;
  /** 自己紹介タイムを 始めた 日時と、「次へ 進む」を 押した 日時。 */
  startedAt: string | null;
  releasedAt: string | null;
}

/** 「次へ 進む」が 有効か（6時間 より 前の 合図・始める 前の 合図は 見ない）。 */
export const RELEASE_TTL_MS = 6 * 60 * 60 * 1000;
/**
 * 合図の 時刻は 先生の 端末の 時計で 入る。学生の 端末の 時計が 遅れて いても 進める よう、
 * 「先の 時刻」は 30分 までは 受けとる（前は 1分。先生の 時計が 1分 以上 進んで いると 学生の 画面が 進まなかった）。
 */
export const RELEASE_CLOCK_SKEW_MS = 30 * 60 * 1000;
export function isReleased(live: JikoLive | null, now: number): boolean {
  if (!live?.releasedAt) return false;
  const rel = Date.parse(live.releasedAt);
  if (!Number.isFinite(rel) || now - rel > RELEASE_TTL_MS || rel > now + RELEASE_CLOCK_SKEW_MS)
    return false;
  const start = live.startedAt ? Date.parse(live.startedAt) : NaN;
  return !Number.isFinite(start) || rel >= start;
}

/** 今、教室で 自己紹介タイムを して いるか。前の 授業の 記録（6時間 より 前に 始めた 分）は 数えない。 */
export function isClassRunning(live: JikoLive | null, now: number): boolean {
  if (!live) return false;
  const start = live.startedAt ? Date.parse(live.startedAt) : NaN;
  if (!Number.isFinite(start)) return live.speakerName !== "";
  return now - start <= RELEASE_TTL_MS && start <= now + RELEASE_CLOCK_SKEW_MS;
}

/** 決まった 数から 作る 0〜1 の 数（同じ 人には、どの 端末でも 同じ 問題に する）。 */
export function seeded(seed: string): () => number {
  let h = 0x811c9dc5;
  for (const ch of seed) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return () => {
    h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    return h / 0x100000000;
  };
}

export interface ListenQuiz {
  kind: "food" | "place" | "like";
  correct: string;
  options: JikoCard[];
}

/**
 * 聞いて いる 学生の 問題（3枚の 絵から 選ぶ）。話して いる 人が 選んだ カードの 中から、食べ物 → 行きたい 所 → 好きな もの の 順に 使う。
 * どれも 無い（自分で 書いた）ときは null（聞こえた 言葉を 書く 問題に する）。
 */
export function listenQuiz(
  live: JikoLive,
  cards: Readonly<Record<string, readonly JikoCard[]>>,
): ListenQuiz | null {
  for (const kind of ["food", "place", "like"] as const) {
    const id = live[kind];
    const group = cards[kind] ?? [];
    const hit = group.find((c) => c.id === id);
    if (!hit) continue;
    const rnd = seeded(`${live.speakerId ?? ""}:${kind}`);
    const others = group.filter((c) => c.id !== hit.id);
    const picks: JikoCard[] = [];
    while (picks.length < 2 && others.length > 0) {
      picks.push(others.splice(Math.floor(rnd() * others.length), 1)[0]!);
    }
    const options = [hit, ...picks];
    // 正解の 位置を まぜる
    for (let i = options.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rnd() * (i + 1));
      [options[i], options[j]] = [options[j]!, options[i]!];
    }
    return { kind, correct: hit.id, options };
  }
  return null;
}

/**
 * 準備の 答えから、聞いて いる 学生の 問題に 使う カードを 取り出す。
 * 自分で 書く 形でも、ヒントの 絵を 押して 入れた 言葉が 文に 残って いれば カードが ある
 * （文から 消えた カードは 準備の 画面が 外す。JikoPrepForm の syncFreeCards）。
 */
export function prepCards(prep: JikoPrep | null): Pick<JikoLive, "food" | "place" | "like"> {
  if (!prep) return { food: null, place: null, like: null };
  return {
    food: prep.answers.food?.aCard ?? null,
    place: prep.answers.place?.aCard ?? null,
    like: prep.answers.like?.aCard ?? null,
  };
}

/**
 * 「えーと」「あの」「うーん」だけの 答え（答えに なって いない）か。
 * 本物の ヘンディさん（Gemini Live）は、これだけの ときに 何も 言わない ことが ある（scripts/hendy_probe.ts）ので、
 * 画面の 方で 聞きなおす。
 */
export function isFiller(text: string): boolean {
  const core = text.replace(/[\s、。，．,.…!！?？ー〜~っッ]/g, "");
  return /^(?:え+と?|あ+の?|う+ん?|ん+|エ+ト?|ア+ノ?)?$/.test(core);
}

/** 同じ 文の くり返し（記録の 呼び出しが 2回 来た ときに、反応も 2回 言う ことが ある）を 1つに する。 */
export function dedupeReply(text: string): string {
  const parts = text.trim().match(/[^。！？!?]+[。！？!?]?/g) ?? [];
  return parts
    .map((p) => p.trim())
    .filter((p, i, all) => p && p.replace(/\s/g, "") !== all[i - 1]?.replace(/\s/g, ""))
    .join("");
}

import { create } from "zustand";
import { ADMIN_STAGES, sectionTitle } from "@/app/admin/stages";
import { lastAnswer } from "@/lib/answers";
import {
  dbAll,
  dbDelete,
  dbDeleteUnder,
  dbGet,
  dbKeysUnder,
  dbPut,
  dbUnder,
} from "@/lib/offline/db";
import { useSettings } from "@/lib/store";
import { fill } from "@/lib/t";
import { screenText, takePicture, type Picture } from "@/lib/test-memo/picture";
import { usePlay } from "@/stages/play-store";

/**
 * 遊びながら 取る メモ（docs/design/35_オフラインの確認.md §4）。
 * 1つの メモ ＝ 画面の 絵（1枚から 6枚）・声・字・「いま どの 画面か」。取る たびに すぐ 端末に 残す
 * （電池が 切れても・アプリが 止まっても、そこまでの 分は 残る）。外へは 送らない。
 */

/** いま どの 画面に いるか。 */
export interface Where {
  path: string;
  stageId?: string;
  stage?: string;
  sectionId?: string;
  section?: string;
  chapter?: number;
  scene?: string | null;
  panel?: string;
  /** いまの セリフ。 */
  line?: string;
  objective?: string;
  choice?: string;
  waitingFor?: string;
  verdict?: string;
  /** さいごの 自分の 答えと 判定。 */
  answer?: { item: string; label: string; answer: string; result: string };
}

export type Priority = "high" | "mid" | "low";
export interface Memo {
  id: string;
  no: number;
  at: number;
  where: Where;
  screen: string;
  /** 声の 長さ（ミリ秒。無ければ 0）。 */
  ms: number;
  audioType: string;
  shots: { at: number; kind: Picture["kind"]; where: string }[];
  /** 書いた 文。 */
  note: string;
  /** 話した とおりの 文字（聞き直して 直せる）。 */
  heard: string;
  priority: Priority;
  /** 録音の とちゅう（止まって 残った 物も この ままに なる）。 */
  open: boolean;
  device: { ua: string; width: number; height: number; dpr: number; touch: boolean };
  app: string;
  settings: { quality: string; textScale: number; furigana: boolean };
  /** 声と 絵が 端末から 消えて、文だけ もどした 物。 */
  lost?: boolean;
  /** 絵に 印を 付けた 時（絵を 読み直す 合図）。 */
  marked?: number;
  /** まとめて 保存した 時。 */
  savedAt: number | null;
  /** やること・終わった・やらない（前の 版の メモには 無い。無ければ やること）。 */
  state?: MemoState;
  /** 最後に かえた 時（ミリ秒）。DB と 新しい 方を 比べる。 */
  rev?: number;
  /** DB に 送った 時の rev。 */
  sent?: number;
  /** 直した 人が 書いた「何を 直したか」。 */
  reply?: string;
  /** 声を 読めなくて、文字に できなかった。 */
  unreadable?: boolean;
}
export type MemoState = "todo" | "done" | "gone";
export const stateOf = (m: Memo): MemoState => m.state ?? "todo";
export const revOf = (m: Memo): number => m.rev ?? m.at;
/** 1つの 文に する（ことばの ボタンと 書いた 文・声を 文字に した 物）。 */
export const wordsOf = (m: Memo) => [m.note, m.heard].filter(Boolean).join(" ");
/** いま 録音して いる・書いて いる メモ（まだ 送らない）。 */
export const busyMemos = new Set<string>();

interface StoredFile {
  type: string;
  data: ArrayBuffer;
}

export const useMemos = create<{ list: Memo[]; loaded: boolean; failed: boolean }>(() => ({
  list: [],
  loaded: false,
  failed: false,
}));

const upsert = (m: Memo) =>
  useMemos.setState((s) => ({
    list: [...s.list.filter((x) => x.id !== m.id), m].sort((a, b) => a.at - b.at),
  }));

/**
 * 文だけの 写し。端末の 空きが 少なく なると、ブラウザが 声・絵・メモを まとめて 消す ことが ある
 * （2027-01-02 に 確かめた）。この 置き場（localStorage）は その とき 残るので、場所と 文は もどせる。
 */
const COPY_KEY = "nexmax-it-quest:test-memo-copy";
type Copies = Record<string, Memo>;
function readCopies(): Copies {
  try {
    return (JSON.parse(localStorage.getItem(COPY_KEY) ?? "{}") as Copies | null) ?? {};
  } catch {
    return {};
  }
}
function writeCopy(id: string, m: Memo | null): void {
  try {
    const { [id]: _, ...all } = readCopies();
    if (m) all[id] = { ...m, screen: "", shots: [] };
    localStorage.setItem(COPY_KEY, JSON.stringify(all));
  } catch {
    /* いっぱいの ときは、写しなしで 続ける */
  }
}
/** DB に 無い メモを 写しから もどす（声と 絵は 無い）。 */
export function withCopies(list: readonly Memo[], copies: Copies): Memo[] {
  const has = new Set(list.map((m) => m.id));
  const back = Object.values(copies)
    .filter((m) => !has.has(m.id))
    .map((m): Memo => ({ ...m, audioType: "", open: false, lost: true }));
  return [...list, ...back];
}

export async function loadMemos(): Promise<void> {
  try {
    const kept = await dbAll<Memo>("memos");
    const list = withCopies(kept, readCopies());
    for (const m of list.slice(kept.length)) await dbPut("memos", m.id, m);
    useMemos.setState({ list: list.sort((a, b) => a.at - b.at), loaded: true, failed: false });
  } catch {
    useMemos.setState({ loaded: true, failed: true });
  }
}

/** アプリの 版（ビルドで できた 入口の ファイルの 名前）。 */
const appVersion = () =>
  (document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? "")
    .split("/")
    .pop() ?? "";

export function whereNow(): Where {
  const path = window.location.pathname + window.location.search;
  const s = usePlay.getState();
  const where: Where = { path };
  if (!/\/stage\//.test(window.location.pathname) || !s.stageId) return where;
  const st = ADMIN_STAGES.find((x) => x.id === s.stageId);
  const a = lastAnswer();
  return {
    ...where,
    stageId: s.stageId,
    stage: st ? [st.label, st.title].filter(Boolean).join(" ") : s.stageId,
    sectionId: s.sectionId,
    section: sectionTitle(s.stageId, s.sectionId),
    chapter: s.chapter,
    scene: s.scene,
    panel: s.panel ? [s.panel.id, s.panel.mode].filter(Boolean).join(":") : undefined,
    line: s.line ? `${s.line.who}: ${fill(s.line.text, s.vars)}` : undefined,
    objective: s.objective ? fill(s.objective.text, s.vars) : undefined,
    choice: s.choice?.prompt,
    waitingFor: s.waitingFor ?? undefined,
    verdict: s.verdict ? `${s.verdict.ok ? "ok" : "ng"}: ${s.verdict.text}` : undefined,
    answer: a ? { item: a.itemId, label: a.label, answer: a.answer, result: a.result } : undefined,
  };
}

/** 画面が かわったかを 見る 鍵（録音の 間に かわったら、もう 1枚 とる）。 */
export const whereKey = (w: Where) =>
  [w.path, w.sectionId, w.scene, w.panel, w.line, w.choice].join("|");

export const whereShort = (w: Where) =>
  [w.stage, w.section, w.panel].filter(Boolean).join(" / ") || w.path;

async function saveMemo(m: Memo): Promise<void> {
  await dbPut("memos", m.id, m);
  writeCopy(m.id, m);
  upsert(m);
}

/** 絵を 足すのと 声を 止めるのが 重なっても、片方が 消えない ように 1つずつ 書く。 */
let turn: Promise<unknown> = Promise.resolve();
export function patchMemo(
  id: string,
  patch: Partial<Memo> | ((m: Memo) => Partial<Memo>),
): Promise<void> {
  const mine = turn.then(async () => {
    const now =
      (await dbGet<Memo>("memos", id)) ?? useMemos.getState().list.find((m) => m.id === id);
    if (!now) return;
    const add = typeof patch === "function" ? patch(now) : patch;
    // 送った しるしだけの ときは、かえた ことに しない
    const own = Object.keys(add).some((k) => !["sent", "rev", "savedAt"].includes(k));
    const rev = add.rev ?? (own ? Math.max(Date.now(), revOf(now) + 1) : revOf(now));
    await saveMemo({ ...now, ...add, rev });
  });
  turn = mine.catch(() => undefined);
  return mine;
}

/** DB から 届いた メモを 入れる（絵は、この 端末に 無い ときだけ）。 */
export async function putMemo(m: Memo, shots: readonly Blob[]): Promise<void> {
  if (shots.length && !(await dbKeysUnder("files", `${m.id}:shot`)).length)
    for (const [i, b] of shots.entries())
      await dbPut("files", `${m.id}:shot:${pad(i)}`, {
        type: b.type,
        data: await b.arrayBuffer(),
      } satisfies StoredFile);
  await saveMemo(m);
}

export async function deleteMemo(id: string): Promise<void> {
  writeCopy(id, null);
  await dbDelete("memos", id);
  await dbDeleteUnder("files", id);
  useMemos.setState((s) => ({ list: s.list.filter((m) => m.id !== id) }));
}

const pad = (n: number) => String(n).padStart(4, "0");

export const newMemoId = (at = Date.now()) => `m${at}`;

/** メモを 1つ 始める（この ときの 画面を すぐ 撮る）。where は 押した ときの 場所。 */
export async function startMemo({
  id = newMemoId(),
  where = whereNow(),
  audioType = "",
}: { id?: string; where?: Where; audioType?: string } = {}): Promise<{
  memo: Memo;
  shot: Promise<void>;
}> {
  // 絵は、ほかの 処理を 待たずに いちばん 先に 撮る
  const first = takePicture();
  const text = screenText();
  const { quality, textScale, furigana } = useSettings.getState();
  const list = useMemos.getState().list;
  const at = Date.now();
  const memo: Memo = {
    id,
    no: list.reduce((n, m) => Math.max(n, m.no), 0) + 1,
    at,
    where,
    screen: text,
    ms: 0,
    audioType,
    shots: [],
    note: "",
    heard: "",
    priority: "mid",
    open: true,
    device: {
      ua: navigator.userAgent,
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: window.devicePixelRatio,
      touch: navigator.maxTouchPoints > 0,
    },
    app: appVersion(),
    settings: { quality, textScale, furigana },
    savedAt: null,
  };
  await saveMemo(memo);
  void navigator.storage?.persist?.().catch(() => false);
  return { memo, shot: addShot(memo.id, where, first) };
}

/** 絵を 1枚 足す。撮るのは すぐ、しまうのは 1枚ずつ（番号が 重ならない ように）。 */
let shelf: Promise<unknown> = Promise.resolve();
export function addShot(id: string, where = whereNow(), picture = takePicture()): Promise<void> {
  const mine = Promise.all([picture, shelf]).then(async ([p]) => {
    const m = await dbGet<Memo>("memos", id);
    if (!m) return;
    if (p.blob)
      await dbPut("files", `${id}:shot:${pad(m.shots.length)}`, {
        type: p.blob.type,
        data: await p.blob.arrayBuffer(),
      } satisfies StoredFile);
    await patchMemo(id, (now) => ({
      shots: [...now.shots, { at: Date.now(), kind: p.kind, where: whereShort(where) }],
    }));
  });
  shelf = mine.catch(() => undefined);
  return mine;
}

/** 絵に 印を 付けた 物で 置きかえる（n 枚目。0 から）。 */
export async function putShot(id: string, n: number, blob: Blob): Promise<void> {
  const keys = await dbKeysUnder("files", `${id}:shot`);
  const key = keys[n];
  if (!key) return;
  await dbPut("files", key, {
    type: blob.type,
    data: await blob.arrayBuffer(),
  } satisfies StoredFile);
  await patchMemo(id, { marked: Date.now() });
}

/** 録音の かけらを 1つ 足す（2秒ごと）。 */
export async function addAudio(id: string, n: number, part: Blob): Promise<void> {
  await dbPut("files", `${id}:voice:${pad(n)}`, {
    type: part.type,
    data: await part.arrayBuffer(),
  } satisfies StoredFile);
}

/** 番号の 順に 読む（鍵は「id:voice:0001」）。 */
const filesOf = (id: string, kind: "voice" | "shot") =>
  dbUnder<StoredFile>("files", `${id}:${kind}`);

export async function memoVoice(m: Memo): Promise<Blob | null> {
  const parts = await filesOf(m.id, "voice");
  if (!parts.length) return null;
  return new Blob(
    parts.map((p) => p.data),
    { type: m.audioType || parts[0]!.type || "audio/webm" },
  );
}

export async function memoShots(m: Pick<Memo, "id">): Promise<Blob[]> {
  return (await filesOf(m.id, "shot")).map((p) => new Blob([p.data], { type: p.type }));
}

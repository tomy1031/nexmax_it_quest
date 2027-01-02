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
  /** そのまま 開ける 住所（読む 人・AI が すぐ 同じ 画面を 見られる）。 */
  url?: string;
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
  /** 話から AI が 1件ずつに 分けた ときの、見出しと「どう したいか」（本人の 言葉は heard）。 */
  title?: string;
  want?: string;
  /** 1回の 録音から できた 物: 声の ある メモの id と、その 何ミリ秒目か。 */
  tape?: string;
  tapeAt?: number;
  /** 録音の もと（1件ずつに 分けた あとは、一覧に 出さない）。 */
  split?: boolean;
  /** つけっぱなしの 間に、自動で 区切った 録音。 */
  auto?: boolean;
  /** 録音を どこまで 聞きおわったか（ミリ秒）。 */
  heardTo?: number;
  /** そこまでに 聞いた 文（1件も できなかった とき、話した 文として 残す）。 */
  said?: string;
  /** 録音の 間に 見て いた 画面。 */
  spots?: Spot[];
}
export interface Spot {
  ms: number;
  where: Where;
  screen: string;
  /** 何枚目の 絵か。 */
  shot: number;
}
export type MemoState = "todo" | "done" | "gone";
export const stateOf = (m: Memo): MemoState => m.state ?? "todo";
export const revOf = (m: Memo): number => m.rev ?? m.at;
/** 一覧に 出す 物（録音の もとは 出さない）。 */
export const visible = (list: readonly Memo[]) =>
  list.filter((m) => !m.split && !(m.open && m.audioType && busyMemos.has(m.id)));
/** まだ 聞いて いない 声が あるか。 */
export function unheard(m: Memo): boolean {
  if (!m.audioType || m.tape || m.unreadable || stateOf(m) !== "todo") return false;
  return m.heardTo === undefined ? !m.heard : m.heardTo < (m.ms || Infinity) - 1500;
}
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
    if (m && !m.split) all[id] = { ...m, screen: "", shots: [], spots: undefined };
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
  const where: Where = { path, url: window.location.origin + path };
  if (!/\/stage\//.test(window.location.pathname) || !s.stageId) return where;
  const st = ADMIN_STAGES.find((x) => x.id === s.stageId);
  const a = lastAnswer();
  return {
    ...where,
    url: `${window.location.origin}${window.location.pathname}${s.sectionId ? `?from=${s.sectionId}` : ""}`,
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

/** 何も 書いて いない メモ（番号は 一覧の つぎ）。 */
function blank(id: string, where: Where, screen: string, at: number): Memo {
  const { quality, textScale, furigana } = useSettings.getState();
  return {
    id,
    no: useMemos.getState().list.reduce((n, m) => Math.max(n, m.no), 0) + 1,
    at,
    where,
    screen,
    ms: 0,
    audioType: "",
    shots: [],
    note: "",
    heard: "",
    priority: "mid",
    open: false,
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
}

/** 画面を 共有しながら 話した 1件（/admin/live-review）を、同じ 一覧に 入れる。 */
export function addReviewed(
  p: Pick<Memo, "id" | "at" | "where" | "screen" | "priority"> & { title: string; want: string },
  shot: Blob | null,
): Promise<void> {
  const mine = points.then(async () => {
    if (useMemos.getState().list.some((m) => m.id === p.id)) return;
    const shots: Memo["shots"] = shot
      ? [{ at: p.at, kind: "full", where: whereShort(p.where) }]
      : [];
    await putMemo(
      { ...blank(p.id, p.where, p.screen, p.at), ...p, shots, rev: Date.now() },
      shot ? [shot] : [],
    );
  });
  points = mine.catch(() => undefined);
  return mine;
}

/** メモを 1つ 始める（この ときの 画面を すぐ 撮る）。where は 押した ときの 場所。 */
export async function startMemo({
  id = newMemoId(),
  where = whereNow(),
  audioType = "",
  auto,
}: { id?: string; where?: Where; audioType?: string; auto?: boolean } = {}): Promise<{
  memo: Memo;
  shot: Promise<void>;
}> {
  // 絵は、ほかの 処理を 待たずに いちばん 先に 撮る
  const first = takePicture();
  const text = screenText();
  const memo: Memo = {
    ...blank(id, where, text, Date.now()),
    audioType,
    open: true,
    ...(auto ? { auto } : {}),
  };
  await saveMemo(memo);
  void navigator.storage?.persist?.().catch(() => false);
  return { memo, shot: addShot(memo.id, where, first) };
}

/** 絵を 1枚 足す。撮るのは すぐ、しまうのは 1枚ずつ（番号が 重ならない ように）。 */
let shelf: Promise<unknown> = Promise.resolve();
export function addShot(id: string, where = whereNow(), picture = takePicture()): Promise<void> {
  const at = Date.now();
  const screen = screenText();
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
      spots: [
        ...(now.spots ?? []),
        { ms: Math.max(0, at - now.at), where, screen, shot: p.blob ? now.shots.length : -1 },
      ],
    }));
  });
  shelf = mine.catch(() => undefined);
  return mine;
}

/** 話し始めた ときに 見て いた 画面（文字が 届いて から 撮るので、少し あとの 絵まで 見る）。 */
const SPOT_LATE_MS = 2500;
export const spotAt = (spots: readonly Spot[], ms: number): Spot | undefined =>
  spots.filter((x) => x.ms <= ms + SPOT_LATE_MS).at(-1) ?? spots[0];

/** 録音の 中の 1件を、1つの メモに する（場所・絵は 話し始めた ときの 物）。できた メモを 返す。 */
let points: Promise<unknown> = Promise.resolve();
export function addPoint(
  tape: string,
  p: { ms: number; title: string; want: string; level: Priority },
): Promise<Memo | null> {
  const mine = points.then(async () => {
    await shelf;
    const from = await dbGet<Memo>("memos", tape);
    if (!from) return null;
    const { list } = useMemos.getState();
    const spot = spotAt(from.spots ?? [], p.ms);
    // 録音の 方に 自分で 書いた 文が あれば、録音も 一覧に 残す
    const own = !from.split && !from.note && !from.heard;
    const shot = spot && spot.shot >= 0 ? await shotFile(tape, spot.shot) : undefined;
    let at = from.at + Math.round(p.ms);
    while (list.some((m) => m.id === newMemoId(at))) at += 1;
    const { spots: _s, heardTo: _h, said: _t, rev: _r, sent: _n, auto: _a, ...rest } = from;
    const memo: Memo = {
      ...rest,
      id: newMemoId(at),
      // 1件目は、録音の 番号を そのまま 使う
      no: own ? from.no : list.reduce((n, m) => Math.max(n, m.no), 0) + 1,
      at,
      where: spot?.where ?? from.where,
      screen: spot?.screen ?? from.screen,
      shots: shot
        ? [{ at, kind: from.shots[spot!.shot]!.kind, where: whereShort(spot!.where) }]
        : [],
      note: "",
      heard: "",
      title: p.title,
      want: p.want,
      priority: p.level,
      open: false,
      split: false,
      tape,
      tapeAt: Math.round(p.ms),
      rev: Date.now(),
    };
    await putMemo(memo, shot ? [new Blob([shot.data], { type: shot.type })] : []);
    if (own) await patchMemo(tape, { split: true });
    return memo;
  });
  points = mine.catch(() => undefined);
  return mine;
}
const shotFile = (id: string, n: number) =>
  dbGet<StoredFile>("files", `${id}:shot:${pad(n)}`).catch(() => undefined);

/** 聞きおわった 録音の 片付け。絵は 1件ずつの 方に あるので 消し、だれも 使わない 声も 消す。 */
export async function tidyTapes(): Promise<void> {
  const { list } = useMemos.getState();
  const used = new Set(list.map((m) => m.tape));
  for (const m of list) {
    if (!m.split || busyMemos.has(m.id) || unheard(m)) continue;
    // DB に「やらない」が とどく 前に 消すと、つぎの 回に DB から もどって くる
    if (!used.has(m.id)) {
      if (!m.sent || m.sent >= revOf(m)) await deleteMemo(m.id);
    } else if (m.shots.length) {
      await dbDeleteUnder("files", `${m.id}:shot`);
      await patchMemo(m.id, { shots: [], spots: [] });
    }
  }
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
  const parts = await filesOf(m.tape ?? m.id, "voice");
  if (!parts.length) return null;
  return new Blob(
    parts.map((p) => p.data),
    { type: m.audioType || parts[0]!.type || "audio/webm" },
  );
}

export async function memoShots(m: Pick<Memo, "id">): Promise<Blob[]> {
  return (await filesOf(m.id, "shot")).map((p) => new Blob([p.data], { type: p.type }));
}

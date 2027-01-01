import { create } from "zustand";
import { ADMIN_STAGES, sectionTitle } from "@/app/admin/stages";
import { lastAnswer } from "@/lib/answers";
import { dbAll, dbDelete, dbDeleteUnder, dbGet, dbPut, dbUnder } from "@/lib/offline/db";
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
/** 声を 文字に した あとの「直す 所」1つ。 */
export interface FixPoint {
  screen: string;
  summary: string;
  detail: string;
  priority: Priority;
}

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
  /** 文字に した 声。 */
  heard: string;
  points: FixPoint[];
  priority: Priority;
  /** 録音の とちゅう（止まって 残った 物も この ままに なる）。 */
  open: boolean;
  device: { ua: string; width: number; height: number; dpr: number; touch: boolean };
  app: string;
  settings: { quality: string; textScale: number; furigana: boolean };
  /** まとめて 保存した 時。 */
  savedAt: number | null;
}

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

export async function loadMemos(): Promise<void> {
  try {
    const list = await dbAll<Memo>("memos");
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
  upsert(m);
}

export async function patchMemo(id: string, patch: Partial<Memo>): Promise<void> {
  const now = (await dbGet<Memo>("memos", id)) ?? useMemos.getState().list.find((m) => m.id === id);
  if (now) await saveMemo({ ...now, ...patch });
}

export async function deleteMemo(id: string): Promise<void> {
  await dbDelete("memos", id);
  await dbDeleteUnder("files", id);
  useMemos.setState((s) => ({ list: s.list.filter((m) => m.id !== id) }));
}

const pad = (n: number) => String(n).padStart(4, "0");

/** メモを 1つ 始める（この ときの 画面を すぐ 撮る）。 */
export async function startMemo(audioType = ""): Promise<{ memo: Memo; shot: Promise<void> }> {
  const where = whereNow();
  // 絵は、ほかの 処理を 待たずに いちばん 先に 撮る
  const first = takePicture();
  const text = screenText();
  const { quality, textScale, furigana } = useSettings.getState();
  const list = useMemos.getState().list;
  const at = Date.now();
  const memo: Memo = {
    id: `m${at}`,
    no: list.reduce((n, m) => Math.max(n, m.no), 0) + 1,
    at,
    where,
    screen: text,
    ms: 0,
    audioType,
    shots: [],
    note: "",
    heard: "",
    points: [],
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

/** 絵を 1枚 足す。 */
export async function addShot(
  id: string,
  where = whereNow(),
  picture = takePicture(),
): Promise<void> {
  const p = await picture;
  const m = await dbGet<Memo>("memos", id);
  if (!m) return;
  const n = m.shots.length;
  if (p.blob)
    await dbPut("files", `${id}:shot:${pad(n)}`, {
      type: p.blob.type,
      data: await p.blob.arrayBuffer(),
    } satisfies StoredFile);
  await patchMemo(id, {
    shots: [...m.shots, { at: Date.now(), kind: p.kind, where: whereShort(where) }],
  });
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

export async function memoShots(m: Memo): Promise<Blob[]> {
  return (await filesOf(m.id, "shot")).map((p) => new Blob([p.data], { type: p.type }));
}

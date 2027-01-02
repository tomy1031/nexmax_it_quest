import { create } from "zustand";
import { startMicCapture } from "@/lib/ai/live";
import { canHear, termsOf } from "@/lib/ai/live-hear";
import { openLister, type Lister } from "@/lib/ai/live-list";
import { useSettings } from "@/lib/store";
import { shrink } from "@/lib/test-memo/export";
import {
  addAudio,
  addShot,
  busyMemos,
  memoShots,
  newMemoId,
  patchMemo,
  startMemo,
  useMemos,
  whereKey,
  whereNow,
  type Memo,
} from "@/lib/test-memo/memo";
import { screenText, takePicture } from "@/lib/test-memo/picture";
import { closeTape, collect, type Got } from "@/lib/test-memo/points";
import { openMic, startVoice, type VoiceRecorder } from "@/lib/test-memo/recorder";
import { syncMemos } from "@/lib/test-memo/sync";

/**
 * 声の メモ（管理者だけ。docs/design/35_オフラインの確認.md §5）。1回 押すと 始まり、もう 1回 押すまで 続く。
 * - 声は いつも 端末に 残す（ネットが 切れても なくならない）。
 * - ネットが あれば、Gemini Live が 聞きながら 1件ずつ 一覧に 入れる。つけっぱなしで よい。
 * - 長く なったら、話の 切れ目で 録音と つなぎを 新しく する。切れた 分は、あとで 録音から 聞く（sync.ts）。
 */
export interface Note {
  id: string;
  no: number;
  /** 一覧に 入った 見出し・話した 文。 */
  text: string;
  /** now = 聞いて いる とちゅう、later = ネットに つながったら。 */
  wait: "now" | "later" | null;
}
export const useTalk = create<{
  step: "idle" | "starting" | "recording";
  since: number;
  /** いま 話して いる 文字。 */
  text: string;
  /** Live が 聞いて いる（つけっぱなしで よい）。 */
  live: boolean;
  /** 始めてから 一覧に 入った 数。 */
  count: number;
  note: Note | null;
}>(() => ({ step: "idle", since: 0, text: "", live: false, count: 0, note: null }));
const set = useTalk.setState;

/** 絵を 撮る 前に、マイクが 開くのを 待つ 長さ。 */
const MIC_FIRST_MS = 500;
/** 1つの 録音の 長さ。すぎたら 話の 切れ目で、MAX なら とちゅうでも 新しく する。 */
const PIECE_MS = 5 * 60_000;
const PIECE_MAX_MS = 8 * 60_000;
/** 聞き取りが 切れた とき、つなぎ直すまで（だめな たびに のばす）。 */
const AGAIN_MS = [3000, 15_000, 60_000];
/** 1つの 録音で 撮る 絵の 数と、つぎを 撮るまでの 間（絵を 作る 間は 画面が 重い）。 */
const SHOT_MAX = 20;
const SHOT_GAP_MS = 4000;
/** これより 短い 1回の 録音は、1件も できなくても 話した 文を メモに 残す。 */
const SHORT_MS = 2 * 60_000;
const ON_KEY = "nexmax-it-quest:test-memo-listening";

interface Piece {
  id: string;
  began: number;
  voice: VoiceRecorder;
  ear: Lister | null;
  got: Got;
  seen: string;
  shots: number;
  shotAt: number;
}
interface Run {
  stream: MediaStream;
  capture: { stop: () => void } | null;
  piece: Piece;
  /** 1回 押して、1回で 止めた 録音か（長く なって 区切った・開き直した 物では ない）。 */
  alone: boolean;
  fails: number;
  /** 声の 波が 届いて いるか。 */
  flowing: boolean;
  timer: number;
}
let run: Run | null = null;
let starting = false;

const noteListening = (on: boolean) => {
  try {
    if (on) sessionStorage.setItem(ON_KEY, "1");
    else sessionStorage.removeItem(ON_KEY);
  } catch {
    /* 覚えられなくても 使える */
  }
};
/** 場面を 開き直す 前に、つけっぱなしだったか。 */
export const wasListening = () => {
  try {
    return sessionStorage.getItem(ON_KEY) === "1";
  } catch {
    return false;
  }
};

function makePiece(id: string, stream: MediaStream): Piece {
  const got = collect(id, {
    onText: (text) => run?.piece.id === id && set({ text }),
    onSpeech: () => void look(id),
    onNew: (m) => {
      if (run) run.fails = 0;
      set((s) => ({
        text: "",
        count: s.count + 1,
        note: { id: m.id, no: m.no, text: m.title ?? "", wait: null },
      }));
    },
  });
  const key = useSettings.getState().geminiKey;
  let ear: Lister | null = null;
  try {
    if (canHear(key)) ear = openLister(key.trim(), got.events, termsOf(screenText()));
  } catch {
    ear = null;
  }
  return {
    id,
    began: Date.now(),
    voice: startVoice(stream, (n, part) => addAudio(id, n, part)),
    ear,
    got,
    seen: whereKey(whereNow()),
    shots: 1,
    shotAt: Date.now(),
  };
}

const show = async (piece: Piece, blob: Blob | null | undefined) => {
  if (blob && piece.ear) piece.ear.see(await shrink(blob));
};

/** 話し始めた ときに、前の 絵と ちがう 画面なら もう 1枚 撮る。 */
async function look(id: string): Promise<void> {
  const piece = run?.piece;
  if (!piece || piece.id !== id || piece.shots >= SHOT_MAX) return;
  const where = whereNow();
  if (whereKey(where) === piece.seen || Date.now() - piece.shotAt < SHOT_GAP_MS) return;
  piece.shotAt = Date.now();
  piece.seen = whereKey(where);
  piece.shots += 1;
  const picture = takePicture();
  await addShot(id, where, picture).catch(() => undefined);
  await show(piece, (await picture).blob).catch(() => undefined);
}

const begun = (piece: Piece, shot: Promise<void>) =>
  void shot
    .then(() => memoShots({ id: piece.id }))
    .then(([first]) => show(piece, first))
    .catch(() => undefined);

async function endPiece(piece: Piece, keep: boolean, alone: boolean): Promise<void> {
  try {
    const ms = await piece.voice.stop(keep);
    const whole = piece.ear ? await piece.ear.finish().catch(() => false) : false;
    await piece.got.settled();
    await patchMemo(piece.id, { ms, open: false, auto: !alone });
    await closeTape(piece.id, piece.got, { whole, ms, quiet: !alone || ms > SHORT_MS });
  } finally {
    busyMemos.delete(piece.id);
    void syncMemos();
  }
}

/** 録音と つなぎを 新しく する（マイクは 開いた まま）。 */
async function renew(r: Run): Promise<void> {
  const old = r.piece;
  const id = newMemoId();
  const where = whereNow();
  busyMemos.add(id);
  const piece = makePiece(id, r.stream);
  r.piece = piece;
  r.alone = false;
  set({ live: Boolean(piece.ear) });
  try {
    const { shot } = await startMemo({ id, where, audioType: piece.voice.type, auto: true });
    begun(piece, shot);
  } finally {
    void endPiece(old, true, false).catch(() => undefined);
  }
}

function tick(r: Run): void {
  if (run !== r) return;
  const { piece } = r;
  const age = Date.now() - piece.began;
  if (r.stream.getAudioTracks().every((x) => x.readyState === "ended")) {
    // 端末が マイクを 止めた（電話・ほかの アプリ）。見えて いれば 開き直す
    if (document.visibilityState !== "visible") return;
    void stopTalk().then(() => startTalk(true));
    return;
  }
  if (!r.flowing && piece.ear && age > 4000) {
    // 波が 来ない（画面を 1回も 押して いない）。録音は できて いるので、あとで 聞く
    piece.ear.close();
    piece.ear = null;
    set({ live: false });
  }
  const can = canHear(useSettings.getState().geminiKey) && r.flowing;
  const broken = !piece.ear || piece.ear.dead();
  if (broken && can && age > AGAIN_MS[Math.min(r.fails, AGAIN_MS.length - 1)]!) {
    r.fails += 1;
    void renew(r);
  } else if (age > PIECE_MAX_MS || (age > PIECE_MS && !piece.ear?.talking())) void renew(r);
  else if (broken && useTalk.getState().live) set({ live: false, text: "" });
}

async function listenTo(r: Run): Promise<void> {
  r.capture?.stop();
  r.capture = null;
  const c = await startMicCapture(r.stream, (pcm) => {
    r.flowing = true;
    if (run === r) r.piece.ear?.push(pcm);
  }).catch(() => null);
  if (run === r) r.capture = c;
  else c?.stop();
}
// 場面を 開き直した あとは、1回 押すまで 波が 来ない 端末が ある
const wake = () => {
  if (run && !run.flowing) void listenTo(run);
};

/** 始める（again = 場面を 開き直した あとの 続き）。マイクが 使えなければ、字で 書く ための メモを 返す。 */
export async function startTalk(
  again = false,
): Promise<{ memo: Memo; shot: Promise<void> } | null> {
  if (starting || run) return null;
  starting = true;
  set({ step: "starting", text: "", note: null, count: 0, live: false });
  const id = newMemoId();
  const where = whereNow();
  busyMemos.add(id);
  let made = null as Run | null;
  try {
    // 絵を 作る 間は 機械が いそがしい。先に 録り始めないと、話し始めの ことばが 切れる
    const mic = openMic().then((stream) => {
      const r: Run = {
        stream,
        capture: null,
        piece: makePiece(id, stream),
        alone: !again,
        fails: 0,
        flowing: false,
        timer: 0,
      };
      made = run = r;
      void listenTo(r);
      return r;
    });
    const first = await Promise.race([
      mic.catch(() => null),
      // マイクを 使って よいかを 聞かれて いる 間に、画面が かわらない ように
      new Promise<"late">((ok) => window.setTimeout(() => ok("late"), MIC_FIRST_MS)),
    ]);
    const on = (r: Run) =>
      set({ step: "recording", since: r.piece.began, live: Boolean(r.piece.ear) });
    if (first && first !== "late") {
      on(first);
      await new Promise((ok) => window.setTimeout(ok, 40));
    }
    const { memo, shot } = await startMemo({ id, where });
    let r: Run;
    try {
      r = await mic;
    } catch {
      set({ step: "idle" });
      noteListening(false);
      return { memo, shot };
    }
    // とちゅうで 場面が 開き直された ときも、つけっぱなしの 分と 分かる ように 先に しるしを 付ける
    await patchMemo(id, { audioType: r.piece.voice.type, auto: Boolean(r.piece.ear) });
    begun(r.piece, shot);
    on(r);
    noteListening(Boolean(r.piece.ear));
    r.timer = window.setInterval(() => tick(r), 1000);
    window.addEventListener("pointerdown", wake, true);
    return null;
  } catch (e) {
    // 端末に 残せない（空きが 無い など）
    drop(made);
    busyMemos.delete(id);
    set({ step: "idle" });
    throw e;
  } finally {
    starting = false;
  }
}

function drop(r: Run | null): void {
  if (!r) return;
  if (run === r) run = null;
  window.clearInterval(r.timer);
  window.removeEventListener("pointerdown", wake, true);
  r.capture?.stop();
  r.piece.ear?.close();
  void r.piece.voice.stop();
}

/** おわる。録音は すぐ 残り、さいごの 1件は うしろで 聞きおわる。 */
export async function stopTalk(): Promise<void> {
  const r = run;
  if (!r || starting) return;
  run = null;
  noteListening(false);
  window.clearInterval(r.timer);
  window.removeEventListener("pointerdown", wake, true);
  r.capture?.stop();
  const { piece } = r;
  const { count } = useTalk.getState();
  const find = () => useMemos.getState().list.find((m) => m.id === piece.id);
  const heard = Boolean(piece.ear && !piece.ear.dead());
  // 1件も 入って いなければ、録音を 1つ 残した ことを 知らせる
  if (!count)
    set({ note: { id: piece.id, no: find()?.no ?? 0, text: "", wait: heard ? "now" : "later" } });
  const ending = endPiece(piece, false, r.alone);
  set({ step: "idle", text: "", live: false });
  await ending.catch(() => undefined);
  const last = find();
  set((s) =>
    s.note?.id !== piece.id
      ? {}
      : last && !last.split && (last.state ?? "todo") === "todo"
        ? { note: { ...s.note, text: last.heard, wait: last.heard ? null : "later" } }
        : { note: null },
  );
}

/** メモの 道具を とじる とき。録音した 分は 残る。 */
export function quitTalk(): void {
  const r = run;
  if (!r) return;
  drop(r);
  busyMemos.delete(r.piece.id);
  set({ step: "idle", text: "", live: false, note: null });
}

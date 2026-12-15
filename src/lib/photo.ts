/**
 * 顔写真の保存（IndexedDB）。localStorage は 5MB ほどで、写真を入れると他の保存がこわれるため。
 * 元の写真（512px）はこの端末に置く。ログインしている生徒が撮った・選んだときだけ、小さくした写しを先生に見せる置き場
 * （Supabase Storage の非公開のバケット。本人と先生だけが見られる）へ送る（src/lib/photo-sync.ts・docs/design/05_先生の画面.md §13。
 * tomy さん 2026-12-15「この置き場を作ってよい」）。Gemini には送らない。
 */

const DB = "nexmax-it-quest";
const STORE = "blobs";
const KEY = "face-photo";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePhoto(blob: Blob): Promise<void> {
  await tx("readwrite", (s) => s.put(blob, KEY));
}

export async function loadPhoto(): Promise<Blob | undefined> {
  try {
    return (await tx("readonly", (s) => s.get(KEY))) as Blob | undefined;
  } catch {
    return undefined;
  }
}

export async function deletePhoto(): Promise<void> {
  await tx("readwrite", (s) => s.delete(KEY));
}

/** 写真を正方形にして小さくする（512px・JPEG）。顔が真ん中に来るように中央で切る。 */
export async function shrinkToSquare(
  source: CanvasImageSource,
  w: number,
  h: number,
): Promise<Blob> {
  const size = 512;
  const side = Math.min(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/jpeg", 0.85),
  );
}

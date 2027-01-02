/** 確かめる ための 保存（IndexedDB）。メモ（字・絵・声）と、オフラインの 準備の 進み具合を 置く。 */
const DB = "nexmax-it-quest-test";
export type TestStore = "memos" | "files" | "state";

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      for (const s of ["memos", "files", "state"]) req.result.createObjectStore(s);
    };
    req.onsuccess = () => {
      const db = req.result;
      // iPad の Safari は、後ろに 回った 間に つなぎを 切る ことが ある。次に 使う とき 開き直す
      db.onclose = () => (opening = null);
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  }).catch((e: unknown) => {
    opening = null;
    throw e;
  });
  return opening;
}

async function run<T>(
  store: TestStore,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const once = async () => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      // 書く ときは、端末に 残った あと（complete）で 返す
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? req.error);
      tx.onabort = () => reject(tx.error ?? req.error);
    });
  };
  try {
    return await once();
  } catch (e) {
    // iPad は、別の アプリから もどると つなぎが 切れて いる ことが ある（名前は 版で ちがう）。1回 開き直す
    if ((e as { name?: string } | null)?.name === "QuotaExceededError") throw e;
    opening = null;
    return once();
  }
}

export const dbGet = <T>(store: TestStore, key: string): Promise<T | undefined> =>
  run<T | undefined>(store, "readonly", (s) => s.get(key) as IDBRequest<T | undefined>);
export const dbAll = <T>(store: TestStore): Promise<T[]> =>
  run<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>);
export const dbPut = (store: TestStore, key: string, value: unknown): Promise<unknown> =>
  run(store, "readwrite", (s) => s.put(value, key));
export const dbDelete = (store: TestStore, key: string): Promise<unknown> =>
  run(store, "readwrite", (s) => s.delete(key));
/** id で 始まる 物を 全部（絵と 声の かけら。id + ":" + 番号）。 */
const under = (id: string) => IDBKeyRange.bound(`${id}:`, `${id}:\uffff`);
export const dbUnder = <T>(store: TestStore, id: string): Promise<T[]> =>
  run<T[]>(store, "readonly", (s) => s.getAll(under(id)) as IDBRequest<T[]>);
export const dbKeysUnder = async (store: TestStore, id: string): Promise<string[]> =>
  (await run<IDBValidKey[]>(store, "readonly", (s) => s.getAllKeys(under(id)))).map(String);
export const dbDeleteUnder = (store: TestStore, id: string): Promise<unknown> =>
  run(store, "readwrite", (s) => s.delete(under(id)));

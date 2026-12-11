import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import indexJson from "@content/library/index.json";
import type { LibraryArticle, LibraryIndex, LibraryManga } from "@/content/schema";

/**
 * ネクストメイクライブラリの データと 記録（docs/design/11_ネクストメイクライブラリ.md）。
 * まんが・読みものは academy から 写した もの（scripts/sync_academy.mjs）。中身は 開いた ときに 読む（棚は index.json だけ）。
 */
export const LIBRARY: LibraryIndex = indexJson as LibraryIndex;

const mangaFiles = import.meta.glob<LibraryManga>("../../content/library/manga/*.json", {
  import: "default",
});
const articleFiles = import.meta.glob<LibraryArticle>("../../content/library/articles/*.json", {
  import: "default",
});

export function loadManga(id: string): Promise<LibraryManga | null> {
  const load = mangaFiles[`../../content/library/manga/${id}.json`];
  return load ? load() : Promise.resolve(null);
}
export function loadArticle(id: string): Promise<LibraryArticle | null> {
  const load = articleFiles[`../../content/library/articles/${id}.json`];
  return load ? load() : Promise.resolve(null);
}

/**
 * 教材を 読みこむ。読みこみ中は undefined、無い id は null。
 * 読みこんだ id と いまの id が ちがう 間は「読みこみ中」と みなす（id が 変わっても 古い 中身を 出さない）。
 */
export function useLibraryContent<T>(
  id: string,
  load: (id: string) => Promise<T | null>,
): T | null | undefined {
  const [state, setState] = useState<{ id: string; data: T | null } | null>(null);
  useEffect(() => {
    let alive = true;
    void load(id).then((data) => {
      if (alive) setState({ id, data });
    });
    return () => {
      alive = false;
    };
  }, [id, load]);
  return state && state.id === id ? state.data : undefined;
}

/** 写した 絵の 場所（library/img/...）に、公開の 頭（GitHub Pages の リポジトリ名）を 付ける。 */
export function libraryImg(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

/** 記録の 鍵（manga:<id>・article:<id>・game:<id>）。 */
export type LibraryKey = `${"manga" | "article" | "game"}:${string}`;

interface LibraryState {
  /** 読んだ・遊んだ もの。 */
  done: Partial<Record<LibraryKey, true>>;
  /** まんがの しおり（いちばん 先まで 見た コマ）。 */
  bookmark: Record<string, number>;
  markDone: (key: LibraryKey) => void;
  setBookmark: (id: string, panel: number) => void;
}

/** 端末にだけ 残す（DB には 送らない。先生の 画面は ステージの 進み具合だけ）。 */
export const useLibrary = create<LibraryState>()(
  persist(
    (set) => ({
      done: {},
      bookmark: {},
      markDone: (key) => set((s) => (s.done[key] ? s : { done: { ...s.done, [key]: true } })),
      setBookmark: (id, panel) =>
        set((s) =>
          (s.bookmark[id] ?? -1) >= panel ? s : { bookmark: { ...s.bookmark, [id]: panel } },
        ),
    }),
    {
      name: "nexmax-it-quest:library",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

/** ライブラリを 出た ときの 戻り先（入口で ?from= を わたす。知らない 値は タイトルへ）。 */
const BACK_KEY = "nexmax-it-quest:library-back";
const BACK_OK = new Set(["/", "/stages"]);
export function rememberLibraryBack(from: string | null): void {
  if (from && BACK_OK.has(from)) sessionStorage.setItem(BACK_KEY, from);
}
export function libraryBack(): string {
  const v = sessionStorage.getItem(BACK_KEY);
  return v && BACK_OK.has(v) ? v : "/";
}

/**
 * 開いた ときの コマ。しおりから 続ける。しおりが 最後の コマなら（読み終えて いたら）1コマ目から
 * （academy の startPanel と 同じ 決まり）。
 */
export function startPanel(saved: number | undefined, count: number): number {
  return typeof saved === "number" && saved >= 0 && saved < count - 1 ? saved : 0;
}

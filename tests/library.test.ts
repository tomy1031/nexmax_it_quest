import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FURIGANA } from "@/lib/furigana-index";
import { LIBRARY, loadArticle, loadManga, startPanel } from "@/lib/library";
import { buildFuriganaIndex, kanaOf, mergeFuriganaEntries } from "@/lib/text/furigana";

/**
 * ネクストメイクライブラリ（docs/design/11_ネクストメイクライブラリ.md）。
 * academy から 写した 教材が そろって いるか、入れない ものが 入って いないか、しおりの 決まり。
 */
const ROOT = join(import.meta.dirname, "..");
const SOURCE = JSON.parse(readFileSync(join(ROOT, "content/library/SOURCE.json"), "utf8")) as {
  commit: string;
  manga: string[];
  articles: string[];
  skipped: { kind: string; id: string; reason: string }[];
};

describe("写した 教材", () => {
  it("棚の 一覧と 写した ファイルが 同じ", () => {
    expect(LIBRARY.manga.map((m) => m.id).sort()).toEqual([...SOURCE.manga].sort());
    expect(LIBRARY.articles.map((a) => a.id).sort()).toEqual([...SOURCE.articles].sort());
    expect(SOURCE.commit).toMatch(/^[0-9a-f]{40}$/);
  });

  it("まんがの 絵が ぜんぶ ある（webp だけ）", async () => {
    for (const { id } of LIBRARY.manga) {
      const m = await loadManga(id);
      expect(m).not.toBeNull();
      for (const page of m!.pages)
        for (const panel of page.panels) {
          if (!panel.image) continue;
          expect(panel.image).toMatch(/^library\/img\/.+\.webp$/);
          expect(existsSync(join(ROOT, "public", panel.image))).toBe(true);
        }
    }
  });

  it("読みものに academy だけの ブロック（書きこみ・AI判定・動画）が 無い", async () => {
    for (const { id } of LIBRARY.articles) {
      const a = await loadArticle(id);
      const kinds = new Set(a!.blocks.map((b) => b.kind as string));
      for (const bad of ["form", "aiImageCheck", "video"]) expect(kinds.has(bad)).toBe(false);
    }
  });

  it("シナリオの 答えの ページは 写さない（academy のルール6）", () => {
    const skipped = new Set(SOURCE.skipped.map((s) => s.id));
    for (const id of ["youken_kotae", "youkenweb_doc", "youken2_doc"]) {
      expect(skipped.has(id)).toBe(true);
      expect(SOURCE.articles).not.toContain(id);
    }
  });

  // public/library/quest は ゲームの ドット絵（png。scripts/sync_quest.mjs）なので、まんがと 読みものの 絵の 置き場だけを 見る
  it("写した 絵は webp だけで、写真（jpg・png・reference）が 無い", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
      );
    for (const f of walk(join(ROOT, "public/library/img"))) {
      expect(f).toMatch(/\.webp$/);
      expect(f).not.toMatch(/reference|photo/);
    }
  });

  it("まんが4冊・読みもの18冊の 表紙と、ライブラリの 飾りの 絵が ぜんぶ ある", () => {
    for (const { id } of [...LIBRARY.manga, ...LIBRARY.articles]) {
      expect(existsSync(join(ROOT, "public/library/covers", `${id}.webp`))).toBe(true);
    }
    for (const name of [
      "lib-lamp",
      "lib-plant",
      "lib-bookend",
      "lib-note-ornament",
      "lib-arcade-kuuki",
      "lib-arcade-quest",
      "lib-game-noren",
      "lib-open-book",
      "lib-game-sign",
      "lib-article-header",
    ]) {
      expect(existsSync(join(ROOT, "public/img/ui", `${name}.webp`))).toBe(true);
    }
  });
});

describe("ふりがな（教材の 読みが 先）", () => {
  it("同じ 字は 教材の 読みが 勝つ・無い 字は 読み方のデータ", () => {
    const index = buildFuriganaIndex(
      mergeFuriganaEntries(FURIGANA.entries, [["日本", "にっぽん"]]),
    );
    expect(kanaOf("日本の 会社", index)).toBe("にっぽんの かいしゃ");
  });
});

describe("しおり", () => {
  it("前に 見た コマから 続ける。最後まで 読んで いたら 1コマ目から", () => {
    expect(startPanel(undefined, 10)).toBe(0);
    expect(startPanel(4, 10)).toBe(4);
    expect(startPanel(9, 10)).toBe(0);
    expect(startPanel(-1, 10)).toBe(0);
  });
});

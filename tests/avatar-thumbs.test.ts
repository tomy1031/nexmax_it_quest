import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/** 着がえの カードに 絵が ある こと（足した 部品の 撮り忘れを 止める。npm run shots:avatar）。 */
const root = path.resolve(__dirname, "..");
const store = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
const panel = fs.readFileSync(path.join(root, "src/ui/hud/AvatarPanel.tsx"), "utf8");
/** AvatarPanel の 選ぶ 表（[id, 名前]の ならび）から id を 読む。 */
const idsOf = (table: string) => {
  const body = panel.slice(panel.indexOf(`const ${table}:`));
  const rows = body.slice(0, body.indexOf("\n];"));
  return [...rows.matchAll(/^ {2}\["(\w+)"/gm)].map((m) => m[1]!);
};

describe("着がえの カードの 絵", () => {
  for (const [table, kind, least] of [
    ["HAIR_STYLES", "hair", 39],
    ["HATS", "hat", 9],
    ["GLASSES_LIST", "glasses", 6],
    ["NECKWEARS", "neck", 5],
    ["ACCESSORIES", "acc", 6],
    ["BAGS", "bag", 5],
    ["SHOE_TYPES", "shoe", 3],
    ["CASUAL_STYLES", "casual", 4],
    ["KIGURUMI", "kig", 6],
  ] as const)
    it(`${kind} は 全部 絵が ある`, () => {
      const ids = idsOf(table);
      expect(ids.length).toBeGreaterThanOrEqual(least);
      for (const id of ids)
        expect(fs.existsSync(path.join(root, `public/img/avatar/${kind}-${id}.webp`)), id).toBe(
          true,
        );
    });

  it("服の 種類は 全部 絵が ある", () => {
    const union = store.match(/type Outfit =([^;]+);/)![1]!;
    const kinds = [...union.matchAll(/"(\w+)"/g)].map((m) => m[1]!);
    expect(kinds).toContain("suit");
    for (const id of kinds)
      expect(fs.existsSync(path.join(root, `public/img/avatar/outfit-${id}.webp`)), id).toBe(true);
  });
});

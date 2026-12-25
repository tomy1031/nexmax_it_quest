import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PARTS, idsOf, type PartKind } from "../src/three/avatar/catalog";
import { FREE_PRESETS, SUIT_PRESETS, presetPicture } from "../src/three/avatar-presets";
import { PICTURE, partPicture, type PictureKind } from "../src/ui/avatar/pictures";
import { TABS } from "../src/ui/avatar/tabs";

/** 着がえの カードに 絵が ある こと（足した 部品の 撮り忘れを 止める。npm run shots:avatar）。 */
const root = path.resolve(__dirname, "..");
const store = fs.readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
const folder = path.join(root, "public/img/avatar");
const has = (name: string) => fs.existsSync(path.join(folder, `${name}.webp`));
const kinds = Object.keys(PICTURE) as PictureKind[];
/** 学生の 色を かける カード（色の 所だけの 絵 -tint も 要る）。 */
const DYED = ["hair", "tip", "casual", "ss", "sn", "mk", "outfit"];

describe("着がえの カードの 絵", () => {
  for (const [kind, least] of [
    ["hairStyle", 39],
    ["hat", 9],
    ["glassesStyle", 6],
    ["neckwear", 5],
    ["accessory", 6],
    ["bagStyle", 5],
    ["shoeType", 3],
    ["casualStyle", 4],
    ["kigurumi", 6],
  ] as const)
    it(`${PICTURE[kind]} は たくさん 選べる`, () => {
      expect(idsOf(kind).length).toBeGreaterThanOrEqual(least);
    });

  for (const kind of kinds)
    it(`${PICTURE[kind]} は 全部 絵が ある`, () => {
      for (const id of idsOf(kind)) expect(has(partPicture(kind, id)), `${kind} ${id}`).toBe(true);
    });

  it("一覧（catalog.ts）の 種類は 全部 着がえの 画面に ある", () => {
    const shown = new Set(TABS.map((x) => x.kind));
    for (const k of Object.keys(PARTS) as PartKind[]) expect(shown.has(k), k).toBe(true);
  });

  it("服の 種類は 全部 絵が ある", () => {
    const union = store.match(/type Outfit =([^;]+);/)![1]!;
    const ids = [...union.matchAll(/"(\w+)"/g)].map((m) => m[1]!);
    expect(ids).toContain("suit");
    for (const id of ids) expect(has(`outfit-${id}`), id).toBe(true);
  });

  it("使って いない 絵が 残って いない・1まい 12KB まで", () => {
    const used = new Set([
      ...kinds.flatMap((k) => idsOf(k).map((id) => partPicture(k, id))),
      ...["suit", "casual", "pajama", "kigurumi", "aloha", "santa", "yukata"].map(
        (o) => `outfit-${o}`,
      ),
      ...["m", "f", "fp"].map((f) => `figure-${f}`),
      ...[...SUIT_PRESETS, ...FREE_PRESETS].map((p) => path.basename(presetPicture(p.id), ".webp")),
    ]);
    for (const file of fs.readdirSync(folder)) {
      const name = path.basename(file, ".webp");
      const tint = name.endsWith("-tint");
      const own = tint ? name.slice(0, -"-tint".length) : name;
      expect(used.has(own), file).toBe(true);
      if (tint) expect(DYED, file).toContain(own.split("-")[0]);
      expect(fs.statSync(path.join(folder, file)).size, file).toBeLessThan(12 * 1024);
    }
  });
});

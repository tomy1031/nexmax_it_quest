/**
 * いまの 画面の 教材の データを さがす（管理者だけ。docs/design/35_オフラインの確認.md §6）。
 * 役の 指示文・判定の 決まり・答えの 見本は、教材（content/）に ある。画面の 名前（panel の mode）と
 * 同じ id の 物を 出す。ファイルは、見る ときだけ 読む。
 */
const FILES = import.meta.glob<string>(
  [
    "../../../content/*.json",
    "../../../content/{listenings,meetings,seikatsu,stages}/*.json",
    "!**/{dict,furigana,ui,words}.json",
  ],
  { query: "?url", import: "default", eager: true },
);

export interface Found {
  file: string;
  value: unknown;
}

/** AIに わたす 決まり・わけ。 */
const RULE_KEYS = new Set([
  "persona",
  "brief",
  "context",
  "check",
  "instructions",
  "facts",
  "system",
]);
/** 答えの 見本。 */
const MODEL_KEYS = new Set([
  "model",
  "models",
  "sample",
  "samples",
  "answer",
  "answers",
  "example",
  "examples",
  "ideal",
]);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** id（または 鍵の 名前・場面の mode）が 合う 物。 */
export function findById(root: unknown, ids: ReadonlySet<string>, out: unknown[] = []): unknown[] {
  if (out.length >= 8) return out;
  if (Array.isArray(root)) for (const x of root) findById(x, ids, out);
  else if (isObj(root)) {
    if (
      (typeof root.id === "string" && ids.has(root.id)) ||
      (typeof root.mode === "string" && ids.has(root.mode))
    )
      out.push(root);
    else
      for (const [k, v] of Object.entries(root)) {
        if (ids.has(k) && typeof v === "object") out.push(v);
        else findById(v, ids, out);
      }
  }
  return out;
}

/** 決まりと 見本だけを 抜き出す（長い データの 中から さがさなくて よい ように）。 */
export function pickTexts(root: unknown, keys: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  const texts = (v: unknown) => {
    if (typeof v === "string") out.add(v);
    else if (Array.isArray(v)) v.forEach(texts);
    else if (isObj(v)) Object.values(v).forEach(texts);
  };
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (isObj(v)) for (const [k, x] of Object.entries(v)) (keys.has(k) ? texts : walk)(x);
  };
  walk(root);
  return [...out];
}

export const rulesOf = (found: Found[]) =>
  pickTexts(
    found.map((f) => f.value),
    RULE_KEYS,
  );
export const modelsOf = (found: Found[]) =>
  pickTexts(
    found.map((f) => f.value),
    MODEL_KEYS,
  );

export async function findInside(panel: { id: string; mode?: string } | null): Promise<Found[]> {
  const mode = panel?.mode ?? "";
  const ids = new Set([mode, ...mode.split(":")].filter((x) => x.length > 2));
  if (!ids.size && panel) ids.add(panel.id);
  if (!ids.size) return [];
  const all = await Promise.all(
    Object.entries(FILES).map(async ([path, url]) => {
      try {
        const root = (await (await fetch(url)).json()) as unknown;
        const file = path.replace(/^.*content\//, "");
        const whole = isObj(root) && typeof root.id === "string" && ids.has(root.id);
        return (whole ? [root] : findById(root, ids)).map((value) => ({ file, value }));
      } catch {
        return [];
      }
    }),
  );
  // 台本（stages）は 後ろに する
  return all
    .flat()
    .sort((a, b) => Number(a.file.startsWith("stages/")) - Number(b.file.startsWith("stages/")));
}

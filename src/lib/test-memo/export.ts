import { ADMIN_STAGES } from "@/app/admin/stages";
import { seenKey, useSeen } from "@/app/test-memo/seen";
import { memoShots, memoVoice, whereShort, type Memo, type Priority } from "@/lib/test-memo/memo";
import { makeZip } from "@/lib/test-memo/zip";
import { t } from "@/lib/t";

/**
 * メモを まとめて zip に する（review.md・memos.json・絵）。Claude の チャットに 貼れる 大きさ（30MB）で 分ける。
 * 元の 声は 別の zip に する（docs/design/35_オフラインの確認.md §5）。
 */
export const priorityText = (p: Priority) => t(`tmemo.${p}`);
/** 貼れるのは 1つ 30MB まで。少し あまらせる。 */
export const PART_MAX = 28_000_000;
const SHOT_MAX = 100_000;

const ext = (type: string) =>
  type.includes("mp4")
    ? "m4a"
    : type.includes("ogg")
      ? "ogg"
      : type.includes("png")
        ? "png"
        : type.includes("jpeg")
          ? "jpg"
          : type.includes("wav")
            ? "wav"
            : "webm";
const name = (m: Memo) => String(m.no).padStart(3, "0");
const clock = (at: number) => new Date(at).toLocaleString("ja-JP");
/** 一覧の 中で 改行が 形を こわさない ように。 */
const flat = (s: string) => s.replaceAll(/\s*\n\s*/g, " ");
const device = (m: Memo) =>
  `${m.device.width}×${m.device.height} (${m.device.dpr}x${m.device.touch ? " touch" : ""}) ${m.device.ua}`.trim();

/** ステージ・場面の 順（同じ 場面の 中は 取った 順）。ステージの 外は さいご。 */
export function inStageOrder(memos: readonly Memo[]): Memo[] {
  const place = (m: Memo): [number, number] => {
    const s = ADMIN_STAGES.findIndex((x) => x.id === m.where.stageId);
    if (s < 0) return [ADMIN_STAGES.length, 0];
    return [s, ADMIN_STAGES[s]!.sections.findIndex((x) => x.id === m.where.sectionId)];
  };
  return [...memos].sort((a, b) => {
    const [x, y] = [place(a), place(b)];
    return x[0] - y[0] || x[1] - y[1] || a.at - b.at;
  });
}

/** 1つの メモの 文。本人の 言葉（声・書いた 文）を そのまま 先に 出す。 */
export function memoMarkdown(m: Memo, shots: readonly string[]): string {
  const w = m.where;
  const said = m.heard || (m.audioType && !m.title ? t("tmemo.mdVoiceOnly") : "");
  const facts: [string, string | undefined][] = [
    [t("tmemo.mdUrl"), w.url ?? (w.sectionId ? `/stage/${w.stageId}?from=${w.sectionId}` : w.path)],
    [t("tmemo.mdPanel"), w.panel],
    [t("tmemo.mdLine"), w.line],
    [t("tmemo.mdObjective"), w.objective],
    [t("tmemo.mdChoice"), w.choice],
    [t("tmemo.mdAnswer"), w.answer && `${w.answer.answer} (${w.answer.result} / ${w.answer.item})`],
    [t("tmemo.mdVerdict"), w.verdict],
    [t("tmemo.mdWait"), w.waitingFor],
    [t("tmemo.mdTime"), clock(m.at)],
  ];
  return [
    `## ${m.no}. [${priorityText(m.priority)}] ${flat(whereShort(w))}`,
    "",
    ...(m.title ? [`**${t("tmemo.mdPoint")}**: ${flat(m.title)}`, ""] : []),
    ...(m.want ? [`**${t("tmemo.mdWant")}**: ${flat(m.want)}`, ""] : []),
    ...(said ? [`**${t("tmemo.mdHeard")}**: ${flat(said)}`, ""] : []),
    ...(m.note ? [`**${t("tmemo.mdNote")}**: ${flat(m.note)}`, ""] : []),
    ...facts.filter(([, v]) => v).map(([k, v]) => `- ${k}: ${flat(v!)}`),
    "",
    ...shots.map((s, i) => `![${m.no}-${i + 1}](${s})`),
    "",
    `<details><summary>${t("tmemo.mdScreen")}</summary>`,
    "",
    "```",
    m.screen.replaceAll("```", "'''"),
    "```",
    "",
    "</details>",
    "",
  ].join("\n");
}

/** 貼りつける 用の 文（絵と、画面に 出て いた 文は 入れない）。 */
export const memosText = (memos: readonly Memo[]): string =>
  [
    `# ${t("tmemo.mdTitle", { n: memos.length })}`,
    "",
    ...inStageOrder(memos).map((m) => memoMarkdown(m, []).split("<details>")[0]!.trim() + "\n"),
  ].join("\n");

/** 絵を 100KB くらいまで 小さく する（できなければ そのまま）。 */
export async function shrink(blob: Blob): Promise<Blob> {
  if (blob.size <= SHOT_MAX) return blob;
  try {
    const img = await createImageBitmap(blob);
    let best = blob;
    for (const [side, quality] of [
      [1400, 0.72],
      [1200, 0.62],
      [1000, 0.55],
    ] as const) {
      const s = Math.min(1, side / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", quality));
      if (out && out.size < best.size) best = out;
      if (best.size <= SHOT_MAX) break;
    }
    img.close();
    return best;
  } catch {
    return blob;
  }
}

/** 大きさの 合計が max を こえない ように、順番の まま 分ける（1つで こえる 物は 1つだけで 出す）。 */
export function splitBySize<T>(items: readonly T[], size: (x: T) => number, max: number): T[][] {
  const out: T[][] = [];
  let sum = 0;
  for (const x of items) {
    const n = size(x);
    if (!out.length || sum + n > max) {
      out.push([]);
      sum = 0;
    }
    out.at(-1)!.push(x);
    sum += n;
  }
  return out;
}

/** どこまで 確かめたか（場面の 一覧の しるしの 数）。 */
function seenLine(): string {
  const { seen } = useSeen.getState();
  const all = ADMIN_STAGES.flatMap((s) => s.sections.map((x) => seenKey(s.id, x.id)));
  return t("tmemo.seen", { n: all.filter((k) => seen[k]).length, total: all.length });
}

export interface Part {
  zip: Blob;
  ids: string[];
}

export async function exportMemos(memos: readonly Memo[]): Promise<Part[]> {
  const rows: { memo: Memo; files: { name: string; data: Blob }[]; size: number }[] = [];
  for (const memo of inStageOrder(memos)) {
    const files: { name: string; data: Blob }[] = [];
    for (const [i, b] of (await memoShots(memo)).entries()) {
      const small = await shrink(b);
      files.push({ name: `shots/${name(memo)}-${i + 1}.${ext(small.type)}`, data: small });
    }
    const words = new Blob([JSON.stringify(memo)]).size * 2;
    rows.push({ memo, files, size: files.reduce((n, f) => n + f.data.size, words) });
  }
  const parts = splitBySize(rows, (r) => r.size, PART_MAX);
  return Promise.all(
    parts.map(async (part, i) => {
      const unique = (list: string[]) => [...new Set(list)].join(" / ");
      const head = [
        `# ${t("tmemo.mdTitle", { n: memos.length })}`,
        "",
        ...(parts.length > 1 ? [`- ${t("tmemo.mdPart")}: ${i + 1} / ${parts.length}`] : []),
        `- ${t("tmemo.mdCount")}: ${part.length}`,
        `- ${seenLine()}`,
        `- ${t("tmemo.mdApp")}: ${unique(part.map((r) => r.memo.app))}`,
        `- ${t("tmemo.mdDevice")}: ${unique(part.map((r) => device(r.memo)))}`,
        "",
        t("tmemo.mdAsk"),
        t("tmemo.mdAbout"),
        "",
      ].join("\n");
      const body = part.map((r) =>
        memoMarkdown(
          r.memo,
          r.files.map((f) => f.name),
        ),
      );
      const json = part.map((r) => ({ ...r.memo, files: r.files.map((f) => f.name) }));
      return {
        zip: await makeZip([
          { name: "review.md", data: head + "\n" + body.join("\n") },
          { name: "memos.json", data: JSON.stringify(json, null, 2) },
          ...part.flatMap((r) => r.files),
        ]),
        ids: part.map((r) => r.memo.id),
      };
    }),
  );
}

/** 元の 声だけ（番号は review.md と 同じ）。 */
export async function exportVoices(memos: readonly Memo[]): Promise<Part[]> {
  const rows: { id: string; name: string; data: Blob }[] = [];
  const taken = new Set<string>();
  for (const m of inStageOrder(memos)) {
    // 1回の 録音から できた 物は、録音を 1つだけ 入れる
    if (m.tape && taken.has(m.tape)) continue;
    if (m.tape) taken.add(m.tape);
    const voice = await memoVoice(m);
    if (voice) rows.push({ id: m.id, name: `voice/${name(m)}.${ext(voice.type)}`, data: voice });
  }
  return Promise.all(
    splitBySize(rows, (r) => r.data.size, PART_MAX).map(async (part) => ({
      zip: await makeZip(part),
      ids: part.map((r) => r.id),
    })),
  );
}

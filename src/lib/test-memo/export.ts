import { memoShots, memoVoice, whereShort, type Memo, type Priority } from "@/lib/test-memo/memo";
import { makeZip } from "@/lib/test-memo/zip";
import { t } from "@/lib/t";

/**
 * メモを まとめて 1つの zip に する（review.md・memos.json・絵・声）。
 * Claude Code に 渡すと、直す 所が 全部 読める 形（docs/design/35_オフラインの確認.md §5）。
 */
export const priorityText = (p: Priority) => t(`tmemo.${p}`);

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
/** 表の 中で 改行と「|」が 形を こわさない ように。 */
const flat = (s: string) => s.replaceAll(/\s*\n\s*/g, " ");

export interface MemoFiles {
  shots: string[];
  voice: string | null;
}

/** 1つの メモの 文。直す 所が あれば 1つずつ、無ければ 書いた 文を 出す。 */
export function memoMarkdown(m: Memo, files: MemoFiles): string {
  const w = m.where;
  const facts: [string, string | undefined][] = [
    [t("tmemo.mdWhere"), whereShort(w)],
    [t("tmemo.mdUrl"), w.sectionId ? `/stage/${w.stageId}?from=${w.sectionId}` : w.path],
    [t("tmemo.mdLine"), w.line],
    [t("tmemo.mdObjective"), w.objective],
    [t("tmemo.mdChoice"), w.choice],
    [t("tmemo.mdAnswer"), w.answer && `${w.answer.answer} (${w.answer.result} / ${w.answer.item})`],
    [t("tmemo.mdVerdict"), w.verdict],
    [t("tmemo.mdWait"), w.waitingFor],
    [t("tmemo.mdTime"), clock(m.at)],
    [
      t("tmemo.mdDevice"),
      `${m.device.width}×${m.device.height} (${m.device.dpr}x${m.device.touch ? " touch" : ""}) ${m.app}`,
    ],
  ];
  const points = m.points.length
    ? m.points
    : [
        {
          screen: whereShort(w),
          summary: m.note || t("tmemo.mdVoiceOnly"),
          detail: "",
          priority: m.priority,
        },
      ];
  return [
    ...points.flatMap((p, i) => [
      `## ${m.no}${points.length > 1 ? `-${i + 1}` : ""}. [${priorityText(p.priority)}] ${flat(p.screen)} — ${flat(p.summary)}`,
      ...(p.detail ? ["", p.detail] : []),
      "",
    ]),
    ...facts.filter(([, v]) => v).map(([k, v]) => `- ${k}: ${flat(v!)}`),
    ...(m.note && m.points.length ? [`- ${t("tmemo.mdNote")}: ${flat(m.note)}`] : []),
    ...(m.heard ? [`- ${t("tmemo.mdHeard")}: ${flat(m.heard)}`] : []),
    ...(files.voice ? [`- ${t("tmemo.mdVoice")}: [${files.voice}](${files.voice})`] : []),
    "",
    ...files.shots.map((s, i) => `![${m.no}-${i + 1}](${s})`),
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

export async function exportMemos(memos: Memo[]): Promise<Blob> {
  const files: { name: string; data: Blob | string }[] = [];
  const body: string[] = [];
  const json: unknown[] = [];
  for (const m of memos) {
    const got: MemoFiles = { shots: [], voice: null };
    for (const [i, b] of (await memoShots(m)).entries()) {
      const path = `shots/${name(m)}-${i + 1}.${ext(b.type)}`;
      files.push({ name: path, data: b });
      got.shots.push(path);
    }
    const voice = await memoVoice(m);
    if (voice) {
      got.voice = `voice/${name(m)}.${ext(voice.type)}`;
      files.push({ name: got.voice, data: voice });
    }
    body.push(memoMarkdown(m, got));
    json.push({ ...m, files: got });
  }
  const head = [
    `# ${t("tmemo.mdTitle", { n: memos.length })}`,
    "",
    t("tmemo.mdAsk"),
    "",
    t("tmemo.mdAbout"),
    "",
  ].join("\n");
  return makeZip([
    { name: "review.md", data: head + "\n" + body.join("\n") },
    { name: "memos.json", data: JSON.stringify(json, null, 2) },
    ...files,
  ]);
}

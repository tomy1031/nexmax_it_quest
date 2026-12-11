/** 音声づくりの 報告（Actions の 画面と、Antigravity の エージェントが 読む）。 */
import type { Skipped } from "./lines.ts";

interface Brief {
  id: string;
  where: string;
  who: string;
  voice: string;
  text: string;
  kana: string | null;
}

export interface Report {
  target: string;
  mode: "make" | "check";
  /** 教材に ある 文の 数。 */
  total: number;
  /** そのうち 音が そろって いる 数。 */
  ready: number;
  passed: (Brief & { heard: string; tries: number })[];
  failed: (Brief & { reasons: string[]; heard?: string })[];
  left: Brief[];
  skipped: Skipped[];
  stopped?: string;
}

const cell = (s: string) => s.replace(/\|/g, "｜").replace(/\s*\n\s*/g, " ");

export function reportMarkdown(r: Report): string {
  const out = [
    `## ${r.target} の音声${r.mode === "make" ? "づくり" : "チェック"}`,
    "",
    `- 音がそろっている文: ${r.ready} / ${r.total}`,
    `- 今回合格: ${r.passed.length}文（うち作り直して合格: ${r.passed.filter((p) => p.tries > 1).length}文）`,
    `- 不合格: ${r.failed.length}文${r.mode === "make" && r.failed.length ? "（アプリには入れていません。音は成果物の ng/ にあります）" : ""}`,
  ];
  if (r.stopped)
    out.push(
      `- 途中で止まりました: ${cell(r.stopped)}。残り ${r.left.length}文は、もう一度動かすと続きから進みます`,
    );
  if (r.failed.length) {
    out.push(
      "",
      "### 不合格の文",
      "",
      "| id | 場所 | 話す人 | 文 | 理由 |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const f of r.failed)
      out.push(
        `| ${f.id} | ${cell(f.where)} | ${f.who} | ${cell(f.text)} | ${cell(f.reasons.join("・"))} |`,
      );
  }
  if (r.skipped.length) {
    out.push(
      "",
      "### 作らない文",
      "",
      "| 場所 | 話す人 | 文 | 理由 |",
      "| --- | --- | --- | --- |",
    );
    for (const s of r.skipped)
      out.push(`| ${cell(s.where)} | ${s.who} | ${cell(s.text)} | ${cell(s.why)} |`);
  }
  return `${out.join("\n")}\n`;
}

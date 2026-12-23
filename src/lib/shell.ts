import shitsumonJson from "@content/shitsumon.json";
import type { ShellHints, ShitsumonTask } from "@/content/schema";

/**
 * 自分で 打つ ターミナル（docs/design/09_チケットと朝礼.md §12-9）。
 * **コマンドは 動かさない。** 打った 文字を データの コマンドと くらべて、決まった 出力を 返すだけ。
 * 知らない コマンドには、本物の zsh・npm と 同じ 形の 英語の エラーと、次に する こと 1つを 返す。
 */

const HINTS = (shitsumonJson as unknown as { shell: ShellHints }).shell;

export interface ShellReply {
  /** 出す 行（頭の ! は エラー、+ は うまく いった）。 */
  out: readonly string[];
  /** ok = この step の 正しい コマンド、ng = ちがう、look = 見る だけの コマンド（まちがいに 数えない）、empty = 何も 打って いない。 */
  result: "ok" | "ng" | "look" | "empty";
  hint: string;
  /** 画面を 消す（clear）。 */
  clear?: boolean;
}

export interface ShellGoal {
  /** 今 打つのが npm run … か（はじめて・もう 一度）、調べる・直す コマンドか。 */
  phase: "run" | "choose";
  /** choose の ときの step（fix か setup）。 */
  spec?: Pick<ShitsumonTask["fix"], "options" | "typed"> | null;
  /** 今 npm run … を 打つと 出る もの（choose の 間に 打った とき。同じ エラー）。 */
  runOut: readonly string[];
}

/** 頭の「$ 」を 取り、空白を 1つに する（写した ときの ちがいは 気に しない）。 */
export function tidyCommand(raw: string): string {
  return raw
    .trim()
    .replace(/^[$%]\s+/, "")
    .replace(/\s+/g, " ")
    .replace(/\s*;$/, "");
}

/** 2つの 文字の ちがい（となりの 入れかえも 1つと 数える）。つづりの まちがいを 見つける。 */
export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) d[0]![j] = j;
  for (let i = 1; i <= a.length; i += 1)
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  return d[a.length]![b.length]!;
}

/** ほかの 人の 仕事を こわす ことが ある コマンド。動いた ことにも しない。 */
const DANGER =
  /^(?:sudo|kill|killall|pkill|rm|rmdir|dd|mkfs|shutdown|reboot|halt|chmod|chown)\b|^git (?:push|reset|clean)\b/;
/** 本物には あるが、この 練習では 出力を 用意して いない コマンド（「無い」とは 言わない）。 */
const UNUSED = new Set(
  "cat cd echo open man git curl less more grep find which touch mkdir cp mv history exit top date vim vi nano node npx nvm ps lsof netstat sh bash zsh head tail tree export env sleep ping ssh code corepack".split(
    " ",
  ),
);
const NPM_KNOWN = new Set(
  "install i ci add test t start stop restart run run-script build exec x ls list outdated update up uninstall remove rm audit cache config init help version view info doctor fund prune publish pack link login logout whoami root prefix rebuild dedupe explain docs repo search".split(
    " ",
  ),
);

/** npm 10 からは「npm error」、その 前は「npm ERR!」。 */
const npmTag = (version: string) =>
  Number(version.split(".")[0]) >= 10 ? "npm error" : "npm ERR!";

function missingScript(name: string, npm: string): string[] {
  const tag = npmTag(npm);
  return [
    `!${tag} Missing script: "${name}"`,
    `${tag}`,
    `${tag} To see a list of scripts, run:`,
    `${tag}   npm run`,
  ];
}

/** 決まった コマンド（npm run …・調べる・直す）に 当たるか。 */
function known(cmd: string, task: ShitsumonTask, goal: ShellGoal): ShellReply | null {
  const isRun = cmd === task.run.cmd || cmd === task.run.cmd.replace("npm run ", "npm run-script ");
  if (isRun)
    return goal.phase === "run"
      ? { out: goal.runOut, result: "ok", hint: "" }
      : { out: goal.runOut, result: "ng", hint: HINTS.same };
  const spec = goal.spec;
  if (!spec) return null;
  const opt = spec.options.find((o) => o.cmd === cmd || o.accept?.includes(cmd));
  const typed = spec.typed?.find((c) =>
    c.cmd.endsWith("*") ? cmd.startsWith(c.cmd.slice(0, -1)) : c.cmd === cmd,
  );
  const hit = opt ?? typed;
  if (!hit) return null;
  if (goal.phase === "run")
    return {
      out: hit.out,
      result: "look",
      hint: HINTS.rerun.replace("%cmd%", task.run.cmd),
    };
  return { out: hit.out, result: hit.ok ? "ok" : "ng", hint: hit.hint ?? "" };
}

/** 見る だけの コマンド（今 いる 場所・名前・バージョン・ファイルの 一覧）。まちがいに 数えない。 */
function look(cmd: string, { shell, repo }: ShitsumonTask): ShellReply | null {
  const done = (out: string[], hint = HINTS.harmless): ShellReply => ({
    out,
    result: "look",
    hint,
  });
  if (cmd === "pwd") return done([`/Users/you/work/${repo}`]);
  if (cmd === "whoami") return done(["you"]);
  if (cmd === "node -v" || cmd === "node --version") return done([shell.node]);
  if (cmd === "npm -v" || cmd === "npm --version") return done([shell.npm]);
  if (cmd === "ls") return done([shell.ls]);
  if (cmd === "npm run" || cmd === "npm run-script")
    return done(
      [
        `Scripts available in ${repo}@${shell.version} via \`npm run-script\`:`,
        ...Object.entries(shell.scripts).flatMap(([name, body]) => [`  ${name}`, `    ${body}`]),
      ],
      HINTS.scripts,
    );
  return null;
}

/** つづり・空白の まちがい（正しい コマンドに とても 近い）。 */
function nearHint(cmd: string, task: ShitsumonTask, goal: ShellGoal): string | null {
  const right =
    goal.phase === "run"
      ? [task.run.cmd]
      : [
          ...(goal.spec?.options ?? []).flatMap((o) => (o.ok ? [o.cmd, ...(o.accept ?? [])] : [])),
          ...(goal.spec?.typed ?? []).flatMap((c) => (c.ok ? [c.cmd] : [])),
        ];
  const pack = (s: string) => s.replace(/ /g, "");
  if (right.some((r) => pack(r) === pack(cmd))) return HINTS.space;
  const max = cmd.length >= 8 ? 2 : 1;
  return right.some((r) => editDistance(r.toLowerCase(), cmd.toLowerCase()) <= max)
    ? HINTS.near
    : null;
}

/** 打った 1行に 答える。 */
export function runTyped(raw: string, task: ShitsumonTask, goal: ShellGoal): ShellReply {
  const cmd = tidyCommand(raw);
  if (!cmd) return { out: [], result: "empty", hint: "" };
  const first = cmd.split(" ")[0]!;
  // 全角の 文字・全角の 空白（本物の ターミナルでも 動かない）
  if (/[^\x20-\x7e]/.test(raw.trim())) {
    const head = raw.trim().split(/ /)[0]!;
    return { out: [`!zsh: command not found: ${head}`], result: "ng", hint: HINTS.fullwidth };
  }
  if (cmd === "clear") return { out: [], result: "look", hint: "", clear: true };
  // こわす ことが ある コマンド（選ぶ ときの まちがいの 例に ある ものは、その 説明を 出す）
  const listed = goal.spec?.options.some((o) => o.cmd === cmd);
  if (!listed && (DANGER.test(cmd) || /\|\s*(?:xargs\s+)?(?:sudo\s+)?kill\b/.test(cmd)))
    return { out: [], result: "ng", hint: HINTS.danger };
  const hit = known(cmd, task, goal);
  if (hit) return hit;
  if (/&&|\|\||;/.test(cmd)) return { out: [], result: "ng", hint: HINTS.multi };
  const seen = look(cmd, task);
  if (seen) return seen;
  const near = nearHint(cmd, task, goal);
  if (first === "npm") {
    const [, sub = "", name] = cmd.split(" ");
    if ((sub === "run" || sub === "run-script") && name && !(name in task.shell.scripts))
      return {
        out: missingScript(name, task.shell.npm),
        result: "ng",
        hint: near ?? HINTS.noScript,
      };
    if ((sub === "start" || sub === "test") && !(sub in task.shell.scripts))
      return { out: missingScript(sub, task.shell.npm), result: "ng", hint: HINTS.noScript };
    if (sub && !sub.startsWith("-") && !NPM_KNOWN.has(sub))
      return {
        out: [
          `!Unknown command: "${sub}"`,
          "",
          "To see a list of supported npm commands, run:",
          "  npm help",
        ],
        result: "ng",
        hint: near ?? HINTS.npmUnknown,
      };
    return { out: [], result: "ng", hint: near ?? HINTS.unused };
  }
  if (UNUSED.has(first)) return { out: [], result: "ng", hint: near ?? HINTS.unused };
  return {
    out: [`!zsh: command not found: ${first}`],
    result: "ng",
    hint: near ?? HINTS.notFound,
  };
}

import { describe, expect, it } from "vitest";
import { SHITSUMON_TASKS } from "@/lib/shitsumon";
import { editDistance, runTyped, tidyCommand, type ShellGoal } from "@/lib/shell";

const dev = SHITSUMON_TASKS.find((x) => x.id === "aoba-dev")!;
const port = SHITSUMON_TASKS.find((x) => x.id === "aoba-port")!;
const run = (task: typeof dev): ShellGoal => ({ phase: "run", runOut: task.run.out });
const fix = (task: typeof dev): ShellGoal => ({
  phase: "choose",
  spec: task.fix,
  runOut: task.run.out,
});
const setup = (task: typeof dev): ShellGoal => ({
  phase: "choose",
  spec: task.setup,
  runOut: task.fix.rerun,
});
const freed: ShellGoal = { phase: "choose", spec: port.setup.then, runOut: port.fix.rerun };

describe("自分で 打つ ターミナル（docs/design/09_チケットと朝礼.md §12-9）", () => {
  it("写した ときの ちがい（頭の $・空白・おわりの ;）は 気に しない", () => {
    expect(tidyCommand("  $ npm   run  api ; ")).toBe("npm run api");
    expect(runTyped("$ npm  run api", port, run(port)).result).toBe("ok");
    expect(runTyped("   ", port, run(port)).result).toBe("empty");
  });

  it.each([
    ["npm run api", port, run(port)],
    ["npm run-script api", port, run(port)],
    ["lsof -nP -i :3000", port, fix(port)],
    ["lsof -i:3000", port, fix(port)],
    ["lsof -nP -iTCP:3000", port, fix(port)],
    ["ps -p 48213 -o user,command", port, setup(port)],
    ["ps aux | grep 48213", port, setup(port)],
    ["lsof -i :3000", port, freed],
    ["npm install", dev, fix(dev)],
    ["npm i", dev, fix(dev)],
    ["nvm install 20", dev, setup(dev)],
    ["nvm install v20.19.5", dev, setup(dev)],
  ] as const)("通る: %s", (cmd, task, goal) => {
    expect(runTyped(cmd, task, goal).result).toBe("ok");
  });

  it("知らない コマンドは 本物と 同じ 形の 英語の エラーと、次に する こと 1つ", () => {
    const r = runTyped("foo --bar", port, fix(port));
    expect(r.out).toEqual(["!zsh: command not found: foo"]);
    expect(r.result).toBe("ng");
    expect(r.hint).toContain("つづり");
    expect(runTyped("npm run apii", port, run(port)).out[0]).toBe(
      '!npm error Missing script: "apii"',
    );
    // npm 8 は 書き方が ちがう
    expect(runTyped("npm run devv", dev, run(dev)).out[0]).toBe('!npm ERR! Missing script: "devv"');
    expect(runTyped("npm instal", dev, fix(dev)).out[0]).toBe('!Unknown command: "instal"');
    expect(runTyped("npm start", port, run(port)).out[0]).toContain('Missing script: "start"');
  });

  it("つづり・空白・全角の まちがいは、直す 所を 分けて 言う", () => {
    expect(runTyped("lsfo -nP -i :3000", port, fix(port)).hint).toContain("つづりが 少し");
    expect(runTyped("npmrun api", port, run(port)).hint).toContain("空白");
    const wide = runTyped("ｎｐｍ run api", port, run(port));
    expect(wide.out).toEqual(["!zsh: command not found: ｎｐｍ"]);
    expect(wide.hint).toContain("半角");
    expect(runTyped("npm　run　api", port, run(port)).result).toBe("ng");
    expect(editDistance("lsfo", "lsof")).toBe(1);
  });

  it("ポートの 番号が ちがう・形が ちがう ときは、その 理由を 言う", () => {
    expect(runTyped("lsof -i :5173", port, fix(port)).hint).toContain("番号が ちがいます");
    expect(runTyped("lsof", port, fix(port)).hint).toContain("-i");
    expect(runTyped("ps -p 48213", port, setup(port)).hint).toContain("だれの");
  });

  it.each([
    "sudo lsof -i :3000",
    "kill 48213",
    "kill -9 48213",
    "rm -rf node_modules",
    "lsof -ti :3000 | xargs kill",
  ])("ほかの 人の 仕事を こわす ことが ある コマンドは 動かさない: %s", (cmd) => {
    for (const goal of [run(port), setup(port)]) {
      const r = runTyped(cmd, port, goal);
      expect(r.result).toBe("ng");
      expect(r.out).toEqual([]);
      expect(r.hint).toContain("先輩");
    }
  });

  it("見る だけの コマンドは 答えが 出て、まちがいに 数えない", () => {
    expect(runTyped("pwd", port, run(port)).out).toEqual(["/Users/you/work/aoba-reserve"]);
    expect(runTyped("npm run", port, run(port))).toMatchObject({ result: "look" });
    expect(runTyped("npm run", port, run(port)).out.join("\n")).toContain("api");
    expect(runTyped("clear", port, run(port)).clear).toBe(true);
  });

  it("直す 前に もう 一度 動かすと 同じ エラー、直した あとに 別の コマンドなら npm run へ もどす", () => {
    const again = runTyped("npm run api", port, fix(port));
    expect(again.out).toEqual(port.run.out);
    expect(again.result).toBe("ng");
    const after = runTyped("lsof -nP -i :3000", port, {
      phase: "run",
      spec: port.setup.then,
      runOut: port.setup.rerun,
    });
    expect(after.result).toBe("look");
    expect(after.hint).toContain("npm run api");
  });

  it("打つ ときの ヒントは 答えの 全文を 出さない。見本は 決まりを 通る", () => {
    for (const task of [dev, port])
      for (const spec of [task.fix, task.setup, task.setup.then]) {
        if (!spec) continue;
        const right = spec.options.find((o) => o.ok)!;
        expect(spec.tips?.length).toBeGreaterThan(0);
        for (const tip of spec.tips!) expect(tip).not.toContain(right.cmd);
        expect(runTyped(right.cmd, task, { phase: "choose", spec, runOut: [] }).result).toBe("ok");
      }
  });
});

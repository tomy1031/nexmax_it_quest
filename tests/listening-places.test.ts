/** 各所の 聞く 練習（docs/design/16_社長の話.md §11・§12）の 教材と 置き場。中心は「聞こえた 言葉を 打つ」こと。 */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STAGE_ORDER } from "../src/app/stage-order";
import { LISTENINGS } from "../src/lib/listening/content";
import { canOpenQuestions, lineFull, linePercent, startLine } from "../src/lib/listening/lines";
import { canPractice, lineBests, PRACTICES, practiceWeeks } from "../src/lib/listening/practice";
import { voiceProfileFor } from "../src/lib/speaker-voices";
import { LISTEN_SPOTS, listenBoard, listenIdOf, listenShot } from "../src/stages/listen-spots";
import { submitHeard } from "./listening-one";

type Beat = { t: string; id?: string; mode?: string; target?: string };
/** ステージの 流れには 置かず、「聞く 練習」の 一覧にだけ ある 物。 */
const LIST_ONLY = [
  "security-yakusoku",
  "horenso-point",
  "chorei-sekkei",
  "kisha-shacho",
  "chorei-houkoku",
];
const stageOf = (id: string) =>
  JSON.parse(readFileSync(`content/stages/${id}.json`, "utf8")) as {
    sections: { beats: Beat[] }[];
  };

describe("各所の 聞く 練習の 教材", () => {
  it("一覧に 社長の 話と 20本が ある", () => {
    expect(PRACTICES).toHaveLength(21);
  });

  it.each(PRACTICES.map((f) => [f.id, f] as const))(
    "%s: どの 文も 打って 100％に できる",
    (_, f) => {
      f.script.forEach((l, i) => {
        const fresh = startLine(f, i);
        // 打つ 前は 半分より 下（選ぶだけで 進めない）
        expect(canOpenQuestions(linePercent(fresh), f.lines.unlockRate, false)).toBe(false);
        const { state } = submitHeard(fresh, l.text);
        expect(lineFull(state), l.text).toBe(true);
      });
    },
  );

  it.each(PRACTICES.filter((f) => f.id !== "shacho-speech").map((f) => [f.id, f] as const))(
    "%s: 5〜8文・30字まで・問題は 仕事に 使う ことだけ（合わせて 0〜3問）・「どうする？」は 2問まで",
    (_, f) => {
      expect(f.script.length).toBeGreaterThanOrEqual(5);
      expect(f.script.length).toBeLessThanOrEqual(8);
      for (const l of f.script) expect([...l.text].length, l.text).toBeLessThanOrEqual(30);
      expect(f.lines.actions.length).toBeLessThanOrEqual(2);
      expect(f.lines.questions.length + f.lines.actions.length).toBeLessThanOrEqual(3);
    },
  );

  it("正解の 絵だけ 見た目の 種類（本物の 絵・絵文字）が ちがう ことは 無い（聞かないで 当てられない）", () => {
    for (const f of PRACTICES.filter((x) => x.id !== "shacho-speech"))
      f.lines.questions.forEach((w, i) => {
        const kind = (o: { image?: string }) => (o.image ? "image" : "icon");
        const answer = w.picture.options.find((o) => o.id === w.picture.answer)!;
        const same = w.picture.options.filter((o) => kind(o) === kind(answer));
        expect(same.length, `${f.id} の ${i + 1}問目`).toBeGreaterThan(1);
      });
  });

  it("声は 話す 人の 割り当てと 同じ（前もって 作った 音声が 見つかる）", () => {
    for (const f of PRACTICES)
      for (const p of f.participants)
        expect(p.voice, `${f.id} の ${p.id}`).toBe(voiceProfileFor(p.id).geminiVoice);
  });

  it("書いて ある ステージの 台本に その 練習が あり、直前に 見せ方（focus）が ある", () => {
    for (const f of PRACTICES) {
      expect(STAGE_ORDER.some((s) => s.save === f.place.stage)).toBe(true);
      const beats = stageOf(f.place.stage).sections.flatMap((s) => s.beats);
      const at = beats.findIndex((b) => b.t === "panel" && b.mode === f.id);
      // ステージの 流れから 外した 練習（「聞く 練習」の 一覧で だけ 聞く）
      if (LIST_ONLY.includes(f.id)) {
        expect(at, f.id).toBe(-1);
        expect(LISTEN_SPOTS[f.id], f.id).toBeDefined();
        continue;
      }
      expect(at, f.id).toBeGreaterThan(0);
      if (f.id === "shacho-speech") continue;
      expect(beats[at - 1]).toEqual({ t: "focus", target: `listen-${f.id}` });
      expect(LISTEN_SPOTS[f.id], f.id).toBeDefined();
    }
  });

  it("台本の listening-lines は 全部 一覧に 出る（置き場を 書き忘れない）", () => {
    const ids = readdirSync("content/stages").flatMap((n) =>
      stageOf(n.replace(".json", ""))
        .sections.flatMap((s) => s.beats)
        .filter((b) => b.t === "panel" && b.id === "listening-lines")
        .map((b) => b.mode!),
    );
    for (const id of ids) expect(LISTENINGS[id]?.place, id).toBeDefined();
  });
});

describe("聞く 練習は ITの 仕事の 話だけ（tomy さん 2026-12-23）", () => {
  it("町の 生活の ステージには 置かない", () => {
    for (const f of PRACTICES) {
      const area = STAGE_ORDER.find((s) => s.save === f.place.stage)!;
      expect(area.road, f.id).toBe("work");
    }
  });
  // 2026-12-25 に「やりたい ことを 聞く（irai）」も よい ことに なったので、irai は 同じ 数まで
  it("ステージの 流れでは、朝礼・ミーティングの 話が 中心", () => {
    const count = (k: string) =>
      PRACTICES.filter((f) => !LIST_ONLY.includes(f.id) && f.place.kind === k).length;
    for (const k of new Set(PRACTICES.map((f) => f.place.kind)))
      expect(count("kaigi"), k).toBeGreaterThanOrEqual(count(k) + (/kaigi|irai/.test(k) ? 0 : 1));
  });
});

describe("朝礼は 本物の 朝礼（だれが 何を した・自分の 仕事。tomy さん 2026-12-25）", () => {
  const chorei = PRACTICES.filter((f) => f.id.startsWith("chorei-"));
  it("2人 以上が 話し、昨日・今日などの 言葉と、「だれが」か「あなたの 仕事」の 問題が ある", () => {
    expect(chorei.length).toBeGreaterThanOrEqual(5);
    for (const f of chorei) {
      expect(new Set(f.script.map((l) => l.speaker)).size, f.id).toBeGreaterThan(1);
      const text = f.script.map((l) => l.text).join("");
      expect(text, f.id).toMatch(/昨日|先週/);
      expect(text, f.id).toMatch(/今日|今週/);
      // 自分の 仕事が 分かったか、聞いた ことで 次に 何を するかを 聞く（2026-12-28）
      const asks = [...f.lines.questions, ...f.lines.actions].map((q) => q.question).join("");
      expect(asks, f.id).toMatch(/あなたは、|あなたの|何を しますか|どう しますか/);
    }
  });
  it("配属の 日の 手本の ほかは、自分（あなた）の 仕事が 出る", () => {
    for (const f of chorei.filter((x) => x.id !== "chorei-houkoku"))
      expect(f.script.map((l) => l.text).join(""), f.id).toMatch(/新人さん/);
  });
});

describe("一覧の 計算", () => {
  const f = PRACTICES.find((x) => x.id === "security-yakusoku")!;
  it("ステージを 終えたか、一度でも 打ったら 聞ける", () => {
    expect(canPractice(f, {}, {})).toBe(false);
    expect(canPractice(f, { security: { cleared: true } }, {})).toBe(true);
    expect(canPractice(f, {}, { "security-yakusoku": { 0: { best: 20 } } })).toBe(true);
  });
  it("文ごとの ％は、まだの 文が 0", () => {
    expect(lineBests(f, { 1: { best: 80 } })).toEqual([0, 80, 0, 0, 0, 0]);
  });
  it("週の 順に まとまる", () => {
    const weeks = practiceWeeks().map((w) => w.week);
    expect(weeks).toEqual([...weeks].sort((a, b) => a - b));
    expect(new Set(weeks).size).toBe(weeks.length);
  });
});

describe("3D の 見せ方", () => {
  const base = {
    pos: [0, 1.5, 4] as [number, number, number],
    look: [0, 1.5, 0] as [number, number, number],
    fov: 50,
  };
  it("focus の 名前から id を 取る", () => {
    expect(listenIdOf("listen-security-yakusoku")).toBe("security-yakusoku");
    expect(listenIdOf("hendy")).toBeNull();
  });
  it("見る 所を 下げて 話す 人を 上へ よせ、板は カメラの 前に 立つ", () => {
    const shots = { hendy: base };
    const shot = listenShot("listen-security-yakusoku", shots)!;
    expect(shot.pos).toEqual(base.pos);
    expect(shot.look[1]).toBeLessThan(1.5);
    const board = listenBoard("security-yakusoku", shots)!;
    expect(board.pos[2]).toBeLessThan(4);
    expect(board.pos[1] - board.height / 2).toBeGreaterThan(0);
    // もとの アップが 無い 場面では 出さない
    expect(listenShot("listen-security-yakusoku", {})).toBeUndefined();
    expect(listenBoard("security-yakusoku", {})).toBeNull();
  });
});

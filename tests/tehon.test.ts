import { describe, expect, it } from "vitest";
import charactersJson from "@content/characters.json";
import hajimeteJson from "@content/stages/hajimete.json";
import horensoJson from "@content/stages/horenso.json";
import kishaJson from "@content/stages/kisha.json";
import skillsheetJson from "@content/stages/skillsheet.json";
import stage3Json from "@content/stages/stage3.json";
import reportsJson from "@content/reports.json";
import researchJson from "@content/research.json";
import { canOpenLater, judgeSort, MARINE, sortModel, sortStep, yokenDoc } from "@/lib/marine";
import { judgeKomaruReply } from "@/lib/komaru-replies";
import { SHIGOTO, shigotoTypeOf } from "@/lib/shigoto";
import { LISTENINGS } from "@/lib/listening/content";
import { useMarine } from "@/lib/marine";

/** 手本と、仕事の 物の 中に 入れた 物（docs/design/24_レクチャーの時間.md §12）。 */

type Beat = { t: string; id?: string; mode?: string; who?: string; text?: string; event?: string };
const beatsOf = (stage: unknown, section: string) =>
  (stage as { sections: { id: string; beats: Beat[] }[] }).sections.find((s) => s.id === section)!
    .beats;
/** 会話・聞く 練習・作業・報告の 順番。 */
const flow = (beats: Beat[]) =>
  beats.filter((b) => b.t === "panel").map((b) => `${b.id}:${b.mode ?? ""}`);

describe("仕事の 3つの タイプ（第5週）", () => {
  it("学生が「どうして」と 聞いてから、地図の 話を 聞いて 打つ", () => {
    expect(flow(beatsOf(skillsheetJson, "s01-ticket")).slice(-2)).toEqual([
      "talk:ses-doushite",
      "listening-lines:ses-shigoto",
    ]);
  });

  it("「どうして」の 答えの 見かた", () => {
    for (const ok of [
      "どうして ほかの 会社へ 行きますか。",
      "なぜですか。",
      "なんで お客さまの 会社に 行くんですか。",
      "理由を 教えて ください。",
    ])
      expect(judgeKomaruReply("ses-doushite", 0, ok), ok).toBe(true);
    for (const ng of ["分かりました。", "行きます。", "どうしても 行きます。"])
      expect(judgeKomaruReply("ses-doushite", 0, ng), ng).toBe(false);
  });

  it("地図の 札は、案件が かわると 動く。地図を 見る 前の ステージには 出ない", () => {
    expect(SHIGOTO.types.map((x) => x.id)).toEqual(["ses", "jutaku", "jisha"]);
    expect(shigotoTypeOf("skillsheet")).toBe("ses");
    expect(shigotoTypeOf("stage3")).toBe("jutaku");
    expect(shigotoTypeOf("ido-shiru")).toBe("jisha");
    for (const before of ["stage1", "stage2", "horenso", null])
      expect(shigotoTypeOf(before)).toBeNull();
  });
});

describe("会社の ポジション（第6週）", () => {
  it("紙を 読んでから 受付へ 行き、30階で 先に あいさつする 人を 押す", () => {
    expect(flow(beatsOf(hajimeteJson, "s01-tsuku"))[0]).toBe("marine:neon-hito");
    const mado = beatsOf(hajimeteJson, "s04-mado");
    const wait = mado.findIndex((b) => b.event === "click:harada");
    expect(wait).toBeGreaterThan(0);
    expect(Object.keys((mado[wait] as unknown as { else: object }).else)).toEqual(["click:kimura"]);
    expect(flow(mado)).toEqual(["neon:shashin", "talk:harada-aisatsu"]);
    expect(charactersJson.characters.some((c) => c.id === "harada")).toBe(true);
  });

  it("あいさつの 順番を、言い切らない（「〜ことが 多いです」）", () => {
    const step = MARINE.works.find((w) => w.id === "neon-hito")!.steps[0]!;
    expect(step.kind === "show" && step.text).toContain("ことが 多いです");
  });
});

describe("報告の コツ（第9週）", () => {
  it("短く 言えない → 手本を 聞いて 打つ → 自分の 報告", () => {
    expect(flow(beatsOf(kishaJson, "s01-modoru"))).toEqual(["talk:kisha-ev"]);
    expect(flow(beatsOf(kishaJson, "s02-hokoku")).slice(0, 2)).toEqual([
      "listening-lines:houkoku-tehon",
      "wrap-report:kisha-day",
    ]);
  });

  it("話の 順番は、手本の 問いで 考える。書く 報告も 同じ 順番", () => {
    const { actions } = LISTENINGS["houkoku-tehon"]!.lines!;
    expect(actions).toHaveLength(1);
    expect(actions[0]!.options.find((o) => o.correct)!.text).toBe(
      "何の 話か → 結果 → くわしい こと",
    );
    const day = reportsJson.reports.find((r) => r.id === "kisha-day")!;
    expect(day.three.map((x) => x.id)).toEqual(["result", "reason", "next"]);
  });
});

describe("朝礼で 報告（第10週）", () => {
  it("困った ことを 先輩が 言って 助けて もらってから、自分の 番に なる", () => {
    const beats = beatsOf(stage3Json, "s01-haizoku");
    const asked = beats.findIndex(
      (b) => b.who === "risa" && /部屋が ありません/.test(b.text ?? ""),
    );
    expect(asked).toBeGreaterThanOrEqual(0);
    expect(beats[asked + 1]!.text).toBe("わたしが さがします。");
    expect(flow(beats.slice(asked))).toEqual(["wrap-report:chorei-standup", "talk:chorei-standup"]);
    // 聞く 練習は「聞く 練習」の 一覧で する
    expect(LISTENINGS["chorei-houkoku"]).toBeDefined();
  });
});

describe("抹茶の 話（第10週）", () => {
  it("Aoba の サイトに ページが あり、質問は その ページの 文で 答える", () => {
    const text = JSON.stringify(researchJson);
    for (const id of ['"id":"matcha"', '"id":"q-matcha"']) expect(text).toContain(id);
  });
});

describe("する ことと 守る こと（第18週）", () => {
  const step = sortStep("goui", "mamoru")!;
  it("画面に 置ける カードが 残って いる 間は、箱が 出ない", () => {
    expect(canOpenLater(step, {})).toBe(false);
    expect(canOpenLater(step, { tsukuru: "shift", kiroku: "jisseki" })).toBe(false);
    expect(canOpenLater(step, { tsukuru: "shift", kiroku: "jisseki", kyuryo: "kyuyo" })).toBe(true);
    // まちがって 全部 置いた 人も、箱を 出せる（行き止まりに しない）
    expect(canOpenLater(step, Object.fromEntries(step.cards.map((c) => [c.id, "shift"])))).toBe(
      true,
    );
  });

  it("箱に 入る カードは 2枚。要件定義書の「守る こと」にも 同じ 2つが ある", () => {
    const model = sortModel(step);
    expect(judgeSort(step, model).ok).toBe(true);
    expect(Object.values(model).filter((c) => c === "mamoru")).toHaveLength(2);
    expect(yokenDoc(useMarine.getState()).mamoru).toHaveLength(2);
  });

  it("後から 出る 列が ある 作業は これだけ", () => {
    const later = MARINE.works.flatMap((w) =>
      w.steps.filter((s) => s.kind === "sort" && s.columns.some((c) => c.later)).map((s) => s.id),
    );
    expect(later).toEqual(["mamoru"]);
  });
});

it("第4週の おわりの 1枚より 前の ステージの 台本に「報連相」は 出ない。新しい 所に「レクチャー」と 書かない", () => {
  expect(JSON.stringify(horensoJson.sections[0])).not.toContain("報連相");
  for (const x of [skillsheetJson, hajimeteJson, kishaJson, stage3Json, SHIGOTO])
    expect(JSON.stringify(x).replace(/"\$comment":"[^"]*"/g, "")).not.toContain("レクチャー");
});

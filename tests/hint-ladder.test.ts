import { describe, expect, it } from "vitest";
import { hintLadder, type HintLadder } from "@/content/schema";
import {
  IDLE_NUDGE_MS,
  initialLadder,
  ladderTarget,
  ladderTiming,
  objectiveAutomaticHintCount,
  objectiveHintLevel,
  pressLadder,
  shouldNudge,
  STEP_GAP_MS,
  touchLadder,
  waitLeft,
} from "@/lib/hint-ladder";
import { KYURYO, slipOf, totals } from "@/lib/kyuryo";
import {
  answersIn,
  checkLadder,
  findLadders,
  isDayOne,
  nearGivesAnswer,
} from "@/lib/text/hint-ladder-checks";
import { wordById } from "@/lib/words";
import { hintTargetOf } from "@/stages/play-store";

const T = ladderTiming(false);
const ladder: HintLadder = {
  words: ["kojo"],
  look: { target: "rows", text: "表の 3行目を 見ましょう。" },
  near: "数を 変えたら、合計も 変わる はずです。",
};

describe("3段の ヒントの 進み方（docs/design/12_1日目の流れ.md §3-1）", () => {
  it("押した ときだけ 1段ずつ 上がり、次の 段は 10秒 たってから", () => {
    let s = initialLadder(0);
    expect(s.level).toBe(0);
    expect(waitLeft(s, 0, T)).toBe(0);
    s = pressLadder(s, 1000, T);
    expect(s.level).toBe(1);
    // 連打しても 上がらない
    expect(pressLadder(s, 1001, T)).toBe(s);
    expect(pressLadder(s, 1000 + STEP_GAP_MS - 1, T).level).toBe(1);
    expect(waitLeft(s, 1000 + 4000, T)).toBe(STEP_GAP_MS - 4000);
    s = pressLadder(s, 1000 + STEP_GAP_MS, T);
    expect(s.level).toBe(2);
    s = pressLadder(s, 1000 + STEP_GAP_MS * 2, T);
    expect(s.level).toBe(3);
    // 3段で おわり
    expect(waitLeft(s, 1e9, T)).toBe(Infinity);
    expect(pressLadder(s, 1e9, T)).toBe(s);
  });

  it("25秒 止まると 💡 が ゆれる（自動では 開かない）。何か すると 止まる", () => {
    let s = initialLadder(0);
    expect(shouldNudge(s, IDLE_NUDGE_MS - 1, T)).toBe(false);
    expect(shouldNudge(s, IDLE_NUDGE_MS, T)).toBe(true);
    expect(s.level).toBe(0);
    s = touchLadder(s, IDLE_NUDGE_MS);
    expect(shouldNudge(s, IDLE_NUDGE_MS + 1000, T)).toBe(false);
    // 3段 全部 出たら ゆれない
    s = { level: 3, openedAt: 0, activeAt: 0 };
    expect(shouldNudge(s, 1e9, T)).toBe(false);
  });

  it("テスト（?fast=1）では 時間が 縮む", () => {
    const f = ladderTiming(true);
    expect(f.gapMs).toBeLessThan(STEP_GAP_MS / 10);
    expect(f.idleMs).toBeLessThan(IDLE_NUDGE_MS / 10);
  });

  it("2段目から 見る 所を 光らせる", () => {
    expect(ladderTarget(ladder, 1)).toBeNull();
    expect(ladderTarget(ladder, 2)).toBe("rows");
    expect(ladderTarget(undefined, 3)).toBeNull();
  });

  it("目当ての ladder は hintLevel で 光り、パネルが 開いて いる 間は パネルの 物だけ", () => {
    const objective = { text: "x", arrow: true, hints: [], lines: [], ladder };
    expect(hintTargetOf({ panel: null, hintTarget: null, objective, hintLevel: 1 })).toBeNull();
    expect(hintTargetOf({ panel: null, hintTarget: null, objective, hintLevel: 2 })).toBe("rows");
    expect(
      hintTargetOf({ panel: { id: "meisai" }, hintTarget: null, objective, hintLevel: 3 }),
    ).toBeNull();
    expect(
      hintTargetOf({
        panel: { id: "meisai" },
        hintTarget: "kyuryo-totals",
        objective,
        hintLevel: 3,
      }),
    ).toBe("kyuryo-totals");
  });
});

describe("ladder の 検査（npm run lint:content）", () => {
  const wordIds = new Set(["kojo", "tedori"]);

  it("words の id が words.json に 無いと エラー", () => {
    expect(checkLadder(ladder, "x", { wordIds, answers: [] })).toEqual([]);
    const bad = { ...ladder, words: ["kojo", "nai-kotoba"] };
    expect(checkLadder(bad, "x", { wordIds, answers: [] })[0]).toContain("nai-kotoba");
  });

  it("near が 正解の 文・見本と 同じだと エラー（空白・句読点・全角の ちがいは 見ない）", () => {
    expect(nearGivesAnswer("総支給額 − 控除合計 ＝ 差引支給額", "205894")).toBe(false);
    expect(nearGivesAnswer("答えは 205894 です", "２０５８９４")).toBe(true);
    expect(nearGivesAnswer("ヘンディさんに 聞きます。", "ヘンディさんに 聞きます")).toBe(true);
    // 短い 答えは、ふくむ だけ では 弾かない
    expect(nearGivesAnswer("はい、の あとに 名前を 言います。", "はい")).toBe(false);
    const errs = checkLadder({ ...ladder, near: "ヘンディさんに 聞きます。" }, "x", {
      wordIds,
      answers: ["ヘンディさんに　聞きます"],
    });
    expect(errs).toHaveLength(1);
  });

  it("答えは 正解の 選択肢と 見本から 集める", () => {
    const data = {
      options: [{ text: "ちがう" }, { text: "正しい 文", correct: true }],
      sample: "見本の 文",
      ladder,
    };
    expect(answersIn(data)).toEqual(["正しい 文", "見本の 文"]);
    expect(findLadders({ a: [data] }, "f").map((f) => f.where)).toEqual(["f.a[0].ladder"]);
  });

  it("1日目は 下見（3月31日）と 4月1日", () => {
    expect(isDayOne("04-01")).toBe(true);
    expect(isDayOne("03-31")).toBe(true);
    expect(isDayOne("04-02")).toBe(false);
    expect(isDayOne(undefined)).toBe(false);
  });
});

describe("見本: 給料明細の 計算の ヒント（§3-3）", () => {
  it("形が 合い、ことばが あり、3段目に 手取りの 数を 書かない", () => {
    const l = KYURYO.keisan.ladder;
    expect(hintLadder.safeParse(l).success).toBe(true);
    for (const id of l.words) expect(wordById(id), id).toBeTruthy();
    expect(l.words).toContain("soshikyu");
    expect(l.look.target).toBe("kyuryo-totals");
    const tedori = totals(slipOf(KYURYO.keisan.slip)).tedori;
    expect(nearGivesAnswer(l.near, String(tedori))).toBe(false);
    expect(nearGivesAnswer(l.near, tedori.toLocaleString("en-US"))).toBe(false);
  });
});

describe("3D の 目当ての 自動の 段（runner と TesterController で 同じ）", () => {
  it("25・45・70秒で 1段ずつ。段の 数より 上には ならない", () => {
    expect(objectiveHintLevel(24, 3, false)).toBe(0);
    expect(objectiveHintLevel(25, 3, false)).toBe(1);
    expect(objectiveHintLevel(45, 3, false)).toBe(2);
    expect(objectiveHintLevel(70, 3, false)).toBe(3);
    expect(objectiveHintLevel(999, 1, false)).toBe(1);
  });
  it("自分で 判断する 場面だけ 3段目を 自動で 開かず、操作の 助けは 変えない", () => {
    const ladder = hintLadder.parse({
      words: ["bansen"],
      look: { target: "led-boards", text: "電光掲示板を 見ましょう。" },
      near: "北へ 行く 方面を 選びます。",
      nearOnRequest: true,
    });
    expect(objectiveAutomaticHintCount(ladder, 1)).toBe(2);
    expect(objectiveHintLevel(999, objectiveAutomaticHintCount(ladder, 1), false)).toBe(2);
    expect(objectiveAutomaticHintCount({ ...ladder, nearOnRequest: false }, 1)).toBe(3);
    expect(objectiveAutomaticHintCount(undefined, 1)).toBe(1);
  });

  it("テスト（?fast=1）では 100分の1", () => {
    expect(objectiveHintLevel(0.25, 3, true)).toBe(1);
    expect(objectiveHintLevel(0.71, 3, true)).toBe(3);
  });
});

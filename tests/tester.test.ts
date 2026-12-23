import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import stage2Json from "../content/stages/stage2.json";
import { bugReportLine } from "../src/lib/bug-report";
import bugTasksJson from "../content/bug-tasks.json";
import chatJson from "../content/nmchat.json";
import tipsJson from "../content/tips.json";
import talksJson from "../content/talks.json";
import { bugTasksFile, stageFile, type Beat } from "../src/content/schema";
import { judgeFixCheck } from "../src/lib/fix-check";
import { encodeWavBase64 } from "../src/lib/ai/audio-recorder";
import {
  DECISION_MODEL,
  DecisionError,
  fallbackJudgeBugReport,
  judgeApproachAudio,
  judgeBugReport,
} from "../src/lib/ai/decisions";
import { LIVE_MODELS } from "../src/lib/ai/live";
import { initialHendyState, nextHendyStateAfterWait } from "../src/stages/stage2/tester-store";

describe("ステージ2（テスター業務）の 台本と 教材データ", () => {
  const stage = stageFile.parse(stage2Json);
  const bugs = bugTasksFile.parse(bugTasksJson);
  const beats: Beat[] = stage.sections.flatMap((s) => s.beats);

  it("2つの 章（テスターの仕事・バグを見つけて報告しよう）が ある", () => {
    expect(stage.id).toBe("stage2");
    expect(stage.sections.map((s) => s.id)).toEqual(["s01-tester-start", "s02-bug-work"]);
  });

  it("NMChat #tester-project・豆知識 tester / report-timing・talk morning が ある", () => {
    expect(chatJson.channels.some((c) => c.id === "tester-project")).toBe(true);
    const tipIds = new Set(tipsJson.tips.map((x) => x.id));
    expect(tipIds.has("tester")).toBe(true);
    expect(tipIds.has("report-timing")).toBe(true);
    expect(talksJson.talks.some((x) => x.id === "morning")).toBe(true);
    expect(beats.some((b) => b.t === "panel" && b.id === "tester")).toBe(true);
  });

  it("1日目の 午後の なぞ解き: 日報と 次の 朝の お礼は 無い・今日の なぞは 2つ（docs/design/12 §1-5）", () => {
    expect(stage.day).toBe("04-01");
    const panels = beats.flatMap((b) => (b.t === "panel" ? [`${b.id}:${b.mode ?? ""}`] : []));
    expect(panels.some((x) => x.startsWith("wrap-report"))).toBe(false);
    expect(panels).not.toContain("talk:morning-thanks");
    expect(beats.some((b) => b.t === "tip" && b.id === "yokujitsu-orei")).toBe(false);
    // 直した 画面を 自分で さわって 確かめて から、イシューで 伝える。コード（PR）は おまけの 選択の 中
    expect(panels.indexOf("fix-check:")).toBeGreaterThan(panels.indexOf("tester:"));
    expect(panels.indexOf("tickets:stage2-bug")).toBeGreaterThan(panels.indexOf("fix-check:"));
    expect(panels).not.toContain("pullreq:stage2-fix");
    expect(panels).toContain("tickets:stage2-bug");
    expect(bugs.tasks.slice(0, bugs.requiredCount).map((x) => x.id)).toEqual(["food", "login"]);
  });

  it("どの なぞにも 3段の ヒントが あり、2段目の 光る 所が テスト画面に ある", () => {
    for (const task of bugs.tasks) {
      expect(task.ladder.look.target).toBe(`bug-${task.id}`);
      const html = readFileSync(
        join("src/ui/hud/tester-sites", task.site.replace(/^tools\/bug_report\//, "")),
        "utf8",
      );
      for (const sel of task.lookAt.split(",").map((x) => x.trim())) {
        // #id か .class だけを 使う（テスト画面の HTML に その 名前が ある）
        const m = /^([#.])([\w-]+)$/.exec(sel);
        expect(m, sel).not.toBeNull();
        const re =
          m![1] === "#"
            ? new RegExp(`id="${m![2]}"`)
            : new RegExp(`class="[^"]*\\b${m![2]}\\b[^"]*"`);
        expect(re.test(html), `${task.id}: ${sel}`).toBe(true);
      }
    }
  });

  it("はじめの 1問だけ、ほかの 画面の 例が ある（この 画面の 答えの 言葉は 入れない）", () => {
    expect(bugs.tasks.map((x) => Boolean(x.report.example))).toEqual([
      true,
      ...bugs.tasks.slice(1).map(() => false),
    ]);
    const ex = JSON.stringify(bugs.tasks[0]!.report.example);
    for (const w of ["合計", "カート", "金額", "＋"]) expect(ex).not.toContain(w);
  });

  it("直した 画面の 確認: 画面の 合計の とおりに 書いたら 正解。＋を 押す まえは まだ", () => {
    for (const s of [
      "11",
      "11.00",
      "$11.00",
      "＄１１．００",
      "11ドル",
      "合計は $11.00です。",
      " 11.0 ",
    ])
      expect(judgeFixCheck(s, 2, "$11.00"), s).toBe("ok");
    for (const s of ["5.50", "$5.50", "2", "はい", "2つで 11", "1100", "直って います"])
      expect(judgeFixCheck(s, 2, "$11.00"), s).toBe("miss");
    expect(judgeFixCheck("5.50", 1, "$5.50")).toBe("not-yet");
    expect(judgeFixCheck("0", 0, "$0.00")).toBe("not-yet");
    // 見本の 数字は 直した 画面の 計算（5.5 × 2）と 同じ
    expect(bugs.fixCheck.task).toBe("food");
    expect(bugs.fixCheck.model).toContain("$11.00");
    const html = readFileSync("src/ui/hud/tester-sites/site1-food-order/app.html", "utf8");
    expect(html).toContain("if(fixed)renderAll();else renderItems();");
  });

  it("8つの バグ報告 テスト画面が そろって いる", () => {
    expect(bugs.tasks).toHaveLength(8);
    expect(bugs.requiredCount).toBe(2);
    expect(bugs.tasks.map((t) => t.id)).toEqual([
      "food",
      "login",
      "notice",
      "contact",
      "task",
      "profile",
      "search",
      "booking",
    ]);
  });
});

describe("ヘンディさんの タイミング状態（待つ・暗転の 切り替わり）", () => {
  it("1回目は 電話中 → 待つ → 話し中 → 待つ → 話しかけOK", () => {
    const s0 = initialHendyState(0);
    expect(s0).toBe("phone");
    const s1 = nextHendyStateAfterWait(s0, 0);
    expect(s1).toBe("talking");
    const s2 = nextHendyStateAfterWait(s1, 0);
    expect(s2).toBe("free");
  });

  it("2回目は いそがしい → 5分待つと 必ず 話しかけOK に なる", () => {
    const s0 = initialHendyState(1);
    expect(s0).toBe("busy");
    expect(nextHendyStateAfterWait(s0, 1)).toBe("free");
    // どの 回数でも busy から 待てば 必ず free
    for (let i = 0; i < 8; i += 1) {
      expect(nextHendyStateAfterWait("busy", i)).toBe("free");
    }
  });

  it("3回目は いきなり 話しかけて OK", () => {
    expect(initialHendyState(2)).toBe("free");
  });
});

describe("Gemini 4 Live と WAV 録音", () => {
  it("Gemini Live の 先頭モデルは gemini-4-live", () => {
    expect(LIVE_MODELS[0]).toBe("gemini-4-live");
  });

  it("encodeWavBase64 は 有効な RIFF/WAVE ヘッダを 持つ base64 を 返す", () => {
    const b64 = encodeWavBase64([new Float32Array(4800)], 48_000);
    const bytes = Buffer.from(b64, "base64");
    expect(bytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString("ascii")).toBe("WAVE");
    expect(bytes.length).toBeGreaterThan(44);
  });
});

describe("Gemini Decision 1（声かけ判定・バグ報告採点）", () => {
  function mockFetch(answers: Record<string, unknown>, status = 200): typeof fetch {
    return (async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
      expect(body.model).toBe(DECISION_MODEL);
      return new Response(JSON.stringify({ answers }), {
        status,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;
  }

  it("声かけ判定: 丁寧な『今お時間よろしいでしょうか？』で ok を 返す", async () => {
    const res = await judgeApproachAudio(
      "test-key",
      "UklGRg==",
      mockFetch({
        has_speech: { type: "noul", noul: 0.96, confidence: 0.96 },
        asked_time: { type: "noul", noul: 0.94, confidence: 0.94 },
        is_polite: { type: "noul", noul: 0.95, confidence: 0.95 },
      }),
    );
    expect(res.ok).toBe(true);
    expect(res.verdict).toBe("ok");
  });

  it("声かけ判定: 無音・意図が違う声は不通過、意味が通る普通体は通過", async () => {
    const silent = await judgeApproachAudio(
      "test-key",
      "UklGRg==",
      mockFetch({
        has_speech: { type: "noul", noul: 0.1, confidence: 0.9 },
        asked_time: { type: "noul", noul: 0.2, confidence: 0.8 },
        is_polite: { type: "noul", noul: 0.2, confidence: 0.8 },
      }),
    );
    expect(silent.ok).toBe(false);
    expect(silent.verdict).toBe("silent");

    const wrong = await judgeApproachAudio(
      "test-key",
      "UklGRg==",
      mockFetch({
        has_speech: { type: "noul", noul: 0.95, confidence: 0.95 },
        asked_time: { type: "noul", noul: 0.12, confidence: 0.88 },
        is_polite: { type: "noul", noul: 0.9, confidence: 0.9 },
      }),
    );
    expect(wrong.ok).toBe(false);
    expect(wrong.verdict).toBe("not_asking");

    const casual = await judgeApproachAudio(
      "test-key",
      "UklGRg==",
      mockFetch({
        has_speech: { type: "noul", noul: 0.92, confidence: 0.92 },
        asked_time: { type: "noul", noul: 0.88, confidence: 0.88 },
        is_polite: { type: "noul", noul: 0.15, confidence: 0.85 },
      }),
    );
    expect(casual.ok).toBe(true);
    expect(casual.verdict).toBe("ok_plain");

    const unclearRegister = await judgeApproachAudio(
      "test-key",
      "UklGRg==",
      mockFetch({
        has_speech: { type: "noul", noul: 0.92, confidence: 0.92 },
        asked_time: { type: "noul", noul: 0.85, confidence: 0.88 },
        is_polite: { type: "noul", noul: 0.49, confidence: 0.48 },
      }),
    );
    expect(unclearRegister.ok).toBe(true);
    expect(unclearRegister.verdict).toBe("ok");
    const missingRegister = await judgeApproachAudio(
      "test-key",
      "UklGRg==",
      mockFetch({
        has_speech: { type: "noul", noul: 0.93, confidence: 0.93 },
        asked_time: { type: "noul", noul: 0.88, confidence: 0.89 },
      }),
    );
    expect(missingRegister).toEqual({ ok: true, verdict: "ok", confidence: 0.88 });
  });

  it("キーが無いときは DecisionError(noKey) を 投げる", async () => {
    await expect(judgeApproachAudio("", "UklGRg==")).rejects.toThrow(DecisionError);
  });

  it("バグ報告採点: 4項目そろい＋内容一致で 合格（100点）", async () => {
    const res = await judgeBugReport(
      "test-key",
      {
        screen: "フード注文画面",
        about: "カートに 商品を 入れて 合計を 確認する 画面",
        bugs: [{ model: "合計が変わらない", note: "＋で数を変えても合計が変わらない" }],
        spokenText:
          "フード注文画面で商品をカートに入れてプラスを押しました。すると合計の金額が変わりませんでした。本当は合計も変わるはずです。",
        writtenReport: {
          where: "フード注文画面",
          action: "カートに入れて＋を押した",
          actual: "合計が変わらなかった",
          expected: "合計も変わるはず",
        },
      },
      mockFetch({
        where: { type: "score", score: 1.9, probabilities: {}, confidence: 0.9 },
        action: { type: "score", score: 1.85, probabilities: {}, confidence: 0.85 },
        actual: { type: "score", score: 1.95, probabilities: {}, confidence: 0.95 },
        expected: { type: "score", score: 1.8, probabilities: {}, confidence: 0.8 },
        matches_bug: { type: "noul", noul: 0.96, confidence: 0.96 },
        understandable: { type: "noul", noul: 0.95, confidence: 0.95 },
      }),
    );
    expect(res.source).toBe("decision");
    expect(res.passed).toBe(true);
    expect(res.score).toBe(100);
  });

  it("バグ報告採点: 内容が 実在バグと 合わないときは 60点以下に 抑えて 不合格", async () => {
    const res = await judgeBugReport(
      "test-key",
      {
        screen: "フード注文画面",
        about: "合計を 確認する 画面",
        bugs: [{ model: "合計が変わらない", note: "＋で数を変えても合計が変わらない" }],
        spokenText: "フード注文画面でボタンを押しました。色が赤くなりました。本当は青いはずです。",
        writtenReport: {
          where: "フード注文画面",
          action: "ボタンを押した",
          actual: "赤くなった",
          expected: "青いはず",
        },
      },
      mockFetch({
        where: { type: "score", score: 1.9, probabilities: {}, confidence: 0.9 },
        action: { type: "score", score: 1.6, probabilities: {}, confidence: 0.8 },
        actual: { type: "score", score: 1.6, probabilities: {}, confidence: 0.8 },
        expected: { type: "score", score: 1.6, probabilities: {}, confidence: 0.8 },
        matches_bug: { type: "noul", noul: 0.08, confidence: 0.92 },
        understandable: { type: "noul", noul: 0.85, confidence: 0.85 },
      }),
    );
    expect(res.passed).toBe(false);
    expect(res.score).toBeLessThanOrEqual(55);
  });

  it("フォールバック判定: 4項目らしい発話でも、内容を未確認とする", () => {
    const shortRes = fallbackJudgeBugReport({
      screen: "フード注文画面",
      about: "",
      bugs: [{ model: "", note: "" }],
      spokenText: "バグです",
      writtenReport: {
        where: "フード注文画面",
        action: "＋を押す",
        actual: "合計が変わらない",
        expected: "合計が変わる",
      },
    });
    expect(shortRes.passed).toBe(false);

    const fullRes = fallbackJudgeBugReport({
      screen: "フード注文画面",
      about: "",
      bugs: [{ model: "", note: "" }],
      spokenText: "フード注文画面で＋を押すと合計が変わらないです。本当は合計が変わるはずです。",
      writtenReport: {
        where: "フード注文画面",
        action: "＋を押す",
        actual: "合計が変わらない",
        expected: "合計が変わる",
      },
    });
    expect(fullRes).toMatchObject({ passed: false, needsReview: true, score: 0, items: [] });
  });
});

describe("バグ報告の 文の 形（問題ごと）", () => {
  const tasks = bugTasksFile.parse(bugTasksJson).tasks;

  it("お手本は 全部「画面で、した こと。すると、起きた こと。本当は、〜はずです。」の 形", () => {
    for (const task of tasks)
      for (const bug of task.bugs) {
        expect(bug.model.startsWith(`${task.screen}で、`), bug.model).toBe(true);
        expect(bug.model, bug.model).toMatch(/^[^。]+。すると、.+。本当は、.+はずです。$/);
      }
  });

  it("どの 画面にも、報告の 大事な こと 1つと、3つの 欄の 文の 型が ある", () => {
    for (const task of tasks) {
      expect(task.report.point.length, task.id).toBeGreaterThan(5);
      expect(task.report.action, task.id).toMatch(/ました$/);
      expect(task.report.expected, task.id).toMatch(/はずです$/);
      for (const f of [task.report.action, task.report.actual, task.report.expected])
        expect(f, task.id).toContain("＿");
    }
  });

  it("欄の 終わりに「。」を 書いても、まとめた 文で「。。」に ならない", () => {
    const line = bugReportLine({
      where: "ログイン画面",
      action: "「ログイン」を 押しました。",
      actual: "何も 起きませんでした。 ",
      expected: "ログインできる はずです",
    });
    expect(line).not.toContain("。。");
    expect(line).toBe(
      "ログイン画面で、「ログイン」を 押しました。すると、何も 起きませんでした。本当は、ログインできる はずです。",
    );
  });
});

describe("声かけの採点エラーと学習者の答えを区別する", () => {
  it.each([undefined, null, "1", -1, 1.1])(
    "不正な採点値 %s は合格にも無音にもしない",
    async (value) => {
      const yes = { type: "noul", noul: 1 };
      const answers = {
        has_speech: yes,
        is_polite: yes,
        asked_time: { type: "noul", noul: value },
      };
      await expect(
        judgeApproachAudio("k", "mock", async () => Response.json({ answers })),
      ).rejects.toMatchObject({ reason: "api" });
    },
  );
  it("項目の欠落・型違いも通信の失敗として扱う", async () => {
    for (const answers of [{}, { has_speech: { type: "choice", choice: "yes" } }]) {
      await expect(
        judgeApproachAudio("k", "mock", async () => Response.json({ answers })),
      ).rejects.toMatchObject({ reason: "api" });
    }
  });
});

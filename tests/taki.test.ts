import { readdirSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import {
  isEnd,
  issuesOf,
  linesOf,
  markOf,
  newGame,
  optionsOf,
  planOf,
  recapOf,
  resultOf,
  sceneOf,
  step,
  TAKI,
  TAKI_CODE_ID,
  turnOf,
  type TakiGame,
} from "@/lib/taki";
import { useTaki } from "@/lib/taki-store";
import { codeMatches, testCode } from "@/lib/test-code";

interface StageJson {
  id: string;
  sections: { id: string; scene: string }[];
}
/** 配属より 前に 遊ぶ ステージ（地図は まだ 無い）。 */
const BEFORE =
  "stage1 hanami stage2 ticket security security2 irai ame shitsumon shitsumon-adv nippo kintai horenso skillsheet kisha kyoto".split(
    " ",
  );

/** 答えを 順番に 選んで 最後まで 進める。 */
const run = (picks: string[], names = ["ソピア"]): TakiGame =>
  picks.reduce(
    (g, option) => step(step(g, { type: "pick", option }), { type: "next" }),
    newGame(names),
  );

const GOOD = [
  "s1-mise",
  "s2-dare",
  "s3-komaru",
  "s4-urikire",
  "s5-50",
  "s6-miseru",
  "s7-tsugi",
  "s8-zenbu",
  "s9-hanasu",
  "s10-tsugi",
];
const ROUGH = [
  "s1-sugu",
  "s2-hai",
  "s3-zenbu",
  "s4-ato",
  "s5-30",
  "s6-sugu",
  "s7-hai",
  "s8-zenbu",
  "s9-sugu",
  "s10-miru",
];

describe("ウォーターフォールの 時間（授業用の 10の 場面）", () => {
  it("どの 選び方でも、最後まで 進める（全部の 道）", () => {
    let games = [newGame(["ソピア"])];
    for (let i = 0; i < TAKI.scenes.length; i += 1) {
      const next = new Map<string, TakiGame>();
      for (const g of games) {
        expect(linesOf(g).length).toBeGreaterThan(0);
        const options = optionsOf(g);
        expect(options.length, `${sceneOf(g)?.id}`).toBeGreaterThanOrEqual(2);
        for (const o of options) {
          const picked = step(g, { type: "pick", option: o.id });
          const result = resultOf(picked);
          expect(result.length, o.id).toBeGreaterThan(0);
          for (const l of [...linesOf(g), ...result]) {
            const text = "text" in l ? l.text : "";
            expect(text).not.toMatch(/%/);
            expect([...text].length, text).toBeLessThanOrEqual(30);
          }
          const after = step(picked, { type: "next" });
          next.set(JSON.stringify(after.picks), after);
        }
      }
      games = [...next.values()];
    }
    expect(games.length).toBeGreaterThan(1000);
    expect(games.every(isEnd)).toBe(true);
  }, 120_000);

  it("先に 決めた 人は 困った ことが 少なく、決めなかった 人は まとめて 出て くる", () => {
    const good = run(GOOD);
    const rough = run(ROUGH);
    expect(issuesOf(good)).toHaveLength(1);
    expect(planOf(good).late).toBe(0);
    expect(issuesOf(rough).length).toBeGreaterThanOrEqual(6);
    expect(planOf(rough).late).toBeGreaterThan(0);
    // まとめでは、もどる 段の 行に 困った ことが つく
    const rows = recapOf(rough);
    expect(rows.flatMap((r) => r.issues)).toHaveLength(issuesOf(rough).length);
  });

  it("番の 人は 1つの 場面で 1回だけ 選ぶ。4人なら 順番に 回る", () => {
    let g = newGame(["ソピア", "ダラ", "チャンナ", "リナ"]);
    expect(turnOf(g)).toBe(0);
    expect(step(g, { type: "next" })).toBe(g);
    g = step(g, { type: "pick", option: "s1-mise" });
    expect(step(g, { type: "pick", option: "s1-sugu" })).toBe(g);
    expect(turnOf(step(g, { type: "next" }))).toBe(1);
  });

  it("番号は その 日だけ 使える", () => {
    const code = testCode(TAKI_CODE_ID, "2026-12-23");
    expect(codeMatches(` ${code} `, TAKI_CODE_ID, "2026-12-23")).toBe(true);
    expect(codeMatches(code, TAKI_CODE_ID, "2026-12-24")).toBe(false);
  });
});

describe("記録（端末だけ）", () => {
  beforeEach(() => useTaki.setState({ game: null, team: [] }));
  it("途中で 閉じても 続きから。終わると、名前だけ 地図に 残る", () => {
    const s = useTaki.getState();
    s.start(["ソピア", "ダラ"]);
    s.act({ type: "pick", option: "s1-mise" });
    // 記録の 形（端末に そのまま 書く。開きなおした ときは ここから 続ける）
    const saved = JSON.parse(JSON.stringify(useTaki.getState().game)) as TakiGame;
    expect(resultOf(saved).length).toBeGreaterThan(0);
    expect(step(saved, { type: "next" }).scene).toBe(1);
    s.finish();
    expect(useTaki.getState()).toMatchObject({ game: null, team: ["ソピア", "ダラ"] });
  });
});

describe("かべの 滝の 地図", () => {
  const id = (i: number | null | undefined) => (i == null ? null : TAKI.steps[i]!.id);
  it("地図を はる 前と、ゲームの 中には 出ない", () => {
    expect(markOf("stage3", "s01-haizoku")).toBeNull();
    expect(markOf("stage3", "s01-taki")).toBeNull();
    expect(markOf("stage1", "s01-hotel")).toBeNull();
  });
  it("進むと 下の 段へ、第13週と 第16週で 上に もどる", () => {
    expect(id(markOf("stage3", "s01-chizu")?.at)).toBe("kimeru");
    expect(id(markOf("sekkei", "s01-ticket")?.at)).toBe("sekkei");
    // 2つ目の 仕事（予約の ページ）で、印は 上に もどる
    expect(id(markOf("mail", "s00-kokai")?.at)).toBe("tsukau");
    expect(id(markOf("mail", "s01-yotei")?.at)).toBe("kimeru");
    expect(id(markOf("test", "s01-koumoku")?.at)).toBe("test");
    const shogai = markOf("shogai", "s01-renraku");
    expect([id(shogai?.at), id(shogai?.from)]).toEqual(["tsukuru", "tsukau"]);
    expect(id(markOf("shogai", "s05-owabi")?.at)).toBe("tsukau");
  });
  it("どの 仕事の 段か（page）を 地図に 出す。仕事の 無い ステージには 出さない", () => {
    expect(markOf("mail", "s00-kokai")?.page).toBe("採用ページ");
    expect(markOf("mail", "s01-yotei")?.page).toBe("予約の ページ");
    expect(markOf("sekkei", "s01-ticket")?.page).toBe("予約の ページ");
    expect(markOf("yukyu", "s01-x")).not.toHaveProperty("page");
  });
  it("stage3 より あとの 会社の 場面には、どこかの 段が 決まって いる", () => {
    // 配属より 前の ステージ（SES まで）は、地図が まだ 無い
    const later = readdirSync("content/stages")
      .map((f) => JSON.parse(readFileSync(`content/stages/${f}`, "utf8")) as StageJson)
      // 取り次ぎは 2026-12-24 に 道から 外した（src/app/stage-order.ts の LEGACY_TORITSUGI）
      .filter((s) => !BEFORE.includes(s.id) && s.id !== "toritsugi");
    const none = later.flatMap((s) =>
      s.sections
        .filter((x) => x.scene === "office-floor" && !markOf(s.id, x.id))
        .map((x) => `${s.id}/${x.id}`),
    );
    expect(none).toEqual(["stage3/s01-haizoku"]);
  });
});

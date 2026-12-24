import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STAGE_ORDER } from "@/app/stage-order";
import { dateOfDay, GAME_YEAR } from "@/lib/season";

/**
 * 台本の日付（day）と、遊ぶ順番・曜日を合わせる（docs/design/13_週ごとの並び.md §7）。
 * 日付や並びを変えたら、ここが先に知らせる。
 */
interface Beat {
  t: string;
  day?: number;
  lead?: string;
}
interface Stage {
  id: string;
  day: string;
  sections: { id: string; beats: Beat[] }[];
}
const DIR = join(process.cwd(), "content");
const stages = new Map(
  readdirSync(join(DIR, "stages")).map((f) => {
    const s = JSON.parse(readFileSync(join(DIR, "stages", f), "utf8")) as Stage;
    return [s.id, s] as const;
  }),
);
const at = (id: string) => dateOfDay(stages.get(id)!.day).getTime();
const week = (id: string, plus = 0) => {
  const d = dateOfDay(stages.get(id)!.day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getDay();
};
/** 「会社に 入る 前の 話です。」のように、始めの札で前の話だと言うステージ。 */
const isPast = (id: string) => {
  const b = stages.get(id)!.sections[0]!.beats[0]!;
  return b.t === "time-card" && Boolean(b.lead);
};
/** 2027年4月〜12月の、土曜日・日曜日でない祝日。 */
const HOLIDAYS = [
  ["04-29", "05-03", "05-04", "05-05", "07-19", "08-11"],
  ["09-20", "09-23", "10-11", "11-03", "11-23"],
].flat();

describe("台本の日付と遊ぶ順番", () => {
  it("仕事の道は、遊ぶ順に日付が進む（前に戻らない）", () => {
    const work = STAGE_ORDER.filter((n) => n.road === "work").map((n) => n.save);
    for (let i = 1; i < work.length; i += 1)
      expect(at(work[i]!), `${work[i - 1]} → ${work[i]}`).toBeGreaterThanOrEqual(at(work[i - 1]!));
  });

  it("町の生活は、開く合図の仕事より前の日にしない。前の話は、始めの札で言う", () => {
    for (const n of STAGE_ORDER) {
      if (!n.gate) continue;
      const gate = STAGE_ORDER.find((x) => x.tab === n.gate)!.save;
      if (at(n.save) < at(gate)) expect(isPast(n.save), `${gate} → ${n.save}`).toBe(true);
      else expect(isPast(n.save), n.save).toBe(false);
    }
  });

  it("上級は、もとのステージより前の日にしない", () => {
    for (const n of STAGE_ORDER)
      if (n.adv) expect(at(n.adv), n.adv).toBeGreaterThanOrEqual(at(n.save));
  });

  it("話がつながるステージの日が合う", () => {
    expect((at("byoin") - at("kusuri")) / 86_400_000).toBe(2);
    expect(at("yakusho")).toBeLessThan(at("ginko"));
    expect(at("ginko")).toBeLessThan(at("yubin"));
    expect(stages.get("kyuryo")!.day).toBe("05-25");
  });

  it("文の中の曜日と、日付の曜日が合う", () => {
    const [sun, mon, tue, wed, fri, sat] = [0, 1, 2, 3, 5, 6];
    for (const id of ["ticket", "sekkei", "kusuri", "youken", "ido-shiru", "ido-kikaku", "shucho"])
      expect(week(id), id).toBe(mon);
    for (const id of ["kyoto", "nara", "kobe", "heya", "hanami", "hyakkin", "hanko"])
      expect(week(id), id).toBe(sat);
    for (const id of ["supermarket", "ems", "taifu"]) expect(week(id), id).toBe(sun);
    for (const id of ["horenso", "nomikai", "kaerimichi", "nomikai-adv"])
      expect(week(id), id).toBe(fri);
    for (const id of ["gomi", "yubin"]) expect(week(id), id).toBe(tue);
    // 夏祭りは 木曜日に さそわれて 土曜日に 行く。忘年会は 次の 週の 金曜日（12月24日）
    expect(week("matsuri", 2)).toBe(sat);
    expect(week("bonenkai", 8)).toBe(fri);
    expect(week("byoin")).toBe(wed);
    expect(week("test", 2)).toBe(wed);
    expect(week("bosai", 2)).toBe(sun);
    expect(week("nenmatsu", 1)).toBe(sat);
  });

  it("会社や役所へ行くステージは、休みの日にしない", () => {
    const off = new Set(
      "kyoto nara kobe supermarket ems taifu heya hanami hyakkin hanko hatsumode".split(" "),
    );
    for (const [id, s] of stages) {
      if (off.has(id)) continue;
      expect([0, 6], id).not.toContain(week(id));
      expect(HOLIDAYS, id).not.toContain(s.day);
    }
  });

  it("教材の「〇月〇日（〇）」の曜日は、ゲームの中の年の曜日と同じ", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? files(join(dir, e.name))
          : e.name.endsWith(".json")
            ? [join(dir, e.name)]
            : [],
      );
    let n = 0;
    for (const f of files(DIR)) {
      for (const line of readFileSync(f, "utf8").split("\n")) {
        if (line.includes("$comment")) continue;
        for (const m of line.matchAll(
          /(\d{1,2})月 ?(\d{1,2})日(?:（|、| )([日月火水木金土])(?:曜日|）)/g,
        )) {
          const d = new Date(GAME_YEAR, Number(m[1]) - 1, Number(m[2]));
          expect("日月火水木金土"[d.getDay()], `${f} ${m[0]}`).toBe(m[3]);
          n += 1;
        }
      }
    }
    expect(n).toBeGreaterThan(10);
  });
});

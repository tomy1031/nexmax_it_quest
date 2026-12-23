import { describe, expect, it } from "vitest";
import { CREWS, decorOf, officeDay, STARTS } from "@/stages/stage2/office-day";

const stages = Object.values(
  import.meta.glob<{ id: string; day?: string; sections: { id: string; scene: string }[] }>(
    "../content/stages/*.json",
    { eager: true, import: "default" },
  ),
).flatMap((s) => {
  const first = s.sections.find((q) => q.scene === "office-floor");
  return first ? [{ id: s.id, day: s.day ?? "04-01", sections: s.sections, first }] : [];
});

describe("オフィスの その日の ようす", () => {
  it("同じ ステージは いつも 同じ ようすに なる", () => {
    for (const s of stages) {
      const a = officeDay(s.id, s.first.id, s.day);
      expect(officeDay(s.id, s.first.id, s.day)).toEqual(a);
      expect(a.crew).toBeGreaterThanOrEqual(0);
      expect(a.crew).toBeLessThan(CREWS);
      expect(a.start).toBeGreaterThanOrEqual(0);
      expect(a.start).toBeLessThan(STARTS);
    }
  });

  it("大雨の 日は 雨、退勤の 日報は 夕やけ、朝礼の 日は 朝の 光", () => {
    expect(officeDay("ame", "a05-office", "04-10").sky).toBe("rain");
    expect(officeDay("nippo", "s01-teiji", "04-02").sky).toBe("sunset");
    expect(officeDay("ticket", "t01-chorei", "04-10").sky).toBe("morning");
    // 会社の 電話（上級）: ヘンディさんが もどるのは 5時
    expect(officeDay("denwa-adv", "s01-denwa", "04-21").sky).toBe("afternoon");
    expect(officeDay("denwa-adv", "s03-modoru", "04-21").sky).toBe("sunset");
    // 次の 日の 午後 2時
    expect(officeDay("denwa-adv", "s04-orikaeshi", "04-21").sky).toBe("afternoon");
  });

  it("どの ステージも、同じ ようすの ステージが 3つ までしか 無い", () => {
    const count = new Map<string, number>();
    for (const s of stages) {
      const { desk, ...d } = officeDay(s.id, s.first.id, s.day);
      const key = JSON.stringify([d, desk.length]);
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    expect(stages.length).toBeGreaterThan(20);
    expect(Math.max(...count.values())).toBeLessThanOrEqual(3);
  });

  it("季節の かざりが 日で 変わる", () => {
    expect(decorOf("04-01")).toBe("sakura");
    expect(decorOf("04-27")).toBe("koinobori");
    expect(decorOf("05-20")).toBe("wakaba");
    expect(decorOf("06-02")).toBe("ajisai");
    expect(decorOf("11-12")).toBe("momiji");
    expect(decorOf("12-24")).toBe("tree");
    expect(decorOf("12-26")).toBeNull();
    expect(decorOf("01-15")).toBeNull();
  });

  it("自分の 机の 物は ふえる だけで、へらない", () => {
    const days = ["04-01", "04-14", "05-17", "07-05", "09-29", "11-12", "02-01"];
    const n = days.map((d) => officeDay("mail", "s01-yotei", d).desk.length);
    expect(n).toEqual([0, 1, 2, 3, 4, 5, 5]);
  });

  it("京都の おみやげは、京都へ 行く 前の 日には 無い", () => {
    for (const s of stages.filter((x) => x.day <= "05-15"))
      expect(officeDay(s.id, s.first.id, s.day).sweets).not.toBe("yatsuhashi");
  });
});

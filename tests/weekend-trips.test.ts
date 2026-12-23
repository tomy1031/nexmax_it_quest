import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LISTEN_SPOTS, listenIdOf } from "../src/stages/listen-spots";

/**
 * 週末の 奈良・神戸・花見（docs/design/13_週ごとの並び.md §15〜§17）。
 * 台本が 使う 地点・アップ・押せる 物・演出が 3D の 場面の プログラムに あるか と、
 * tomy さんの 決まり（聞く 練習は 1つ・震災の 場面は クイズに しない・確かめて いない 数字を 書かない）を 見る。
 */
interface Beat {
  t: string;
  event?: string;
  else?: Record<string, Beat[]>;
  target?: string;
  id?: string;
  mode?: string;
  text?: string;
  ok?: boolean;
  pose?: string;
}
interface Section {
  id: string;
  scene: string;
  spawn: string;
  beats: Beat[];
}
const stage = (id: string) =>
  JSON.parse(readFileSync(`content/stages/${id}.json`, "utf8")) as { sections: Section[] };
const SRC: Record<string, string> = {
  "nara-eki": "NaraEkiScene",
  "nara-koen": "NaraKoenScene",
  "hanami-koen": "HanamiScene",
  daibutsu: "DaibutsuScene",
  "kobe-eki": "KobeEkiScene",
  kitano: "KitanoScene",
  nankinmachi: "NankinmachiScene",
  meriken: "MerikenScene",
};
const source = (scene: string) => readFileSync(`src/stages/life/${SRC[scene]}.tsx`, "utf8");

/** id が プログラムの 中に あるか（`hako-${s.id}` の ような 組み立ては、前半と 後半を べつに 見る）。 */
function has(src: string, id: string): boolean {
  if (new RegExp(`["\`\\s]${id}["\`:]`, "u").test(src) || src.includes(`\n      ${id}: {`))
    return true;
  const cut = id.lastIndexOf("-");
  if (cut < 0) return false;
  const head = id.slice(0, cut + 1);
  const tail = id.slice(cut + 1);
  return src.includes(`\`${head}\${`) && (/^\d$/u.test(tail) || src.includes(`"${tail}"`));
}

describe.each(["nara", "kobe", "hanami"])("週末の %s", (id) => {
  const data = stage(id);
  const trips = data.sections.filter((s) => SRC[s.scene]);

  it("台本の 地点・アップ・押せる 物が 3D の 場面に ある", () => {
    const missing: string[] = [];
    for (const s of trips) {
      const src = source(s.scene);
      const need = [s.spawn];
      for (const b of s.beats) {
        if (b.t === "focus") need.push(b.target!);
        if (b.t === "wait") need.push(b.event!, ...Object.keys(b.else ?? {}));
      }
      for (const n of need) {
        if (n.startsWith("emote:")) continue;
        // 聞く 練習の カメラ（listen-…）は、もとに する アップが 場面に あれば よい
        const spot = LISTEN_SPOTS[listenIdOf(n) ?? ""];
        const name = typeof spot?.base === "string" ? spot.base : n.replace(/^click:/u, "");
        if (!has(src, name)) missing.push(`${s.id}: ${name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("台本の 演出（fx）を、3D の 場面が 受け取る", () => {
    const missing: string[] = [];
    for (const s of trips)
      for (const b of s.beats)
        if (
          b.t === "fx" &&
          !/^(feed|hirou)-\d$/u.test(b.id!) &&
          !source(s.scene).includes(`"${b.id}"`)
        )
          missing.push(`${s.id}: ${b.id}`);
    expect(missing).toEqual([]);
  });

  it("聞く 練習（打って 入れる）が 1つ、先輩に 話す 所が 1つ ある。「どう する？」は 2問まで", () => {
    const beats = data.sections.flatMap((s) => s.beats);
    expect(beats.filter((b) => b.t === "panel" && b.id === "listening-lines")).toHaveLength(1);
    expect(beats.filter((b) => b.t === "panel" && b.id === "talk")).toHaveLength(1);
    expect(beats.filter((b) => b.t === "choice").length).toBeLessThanOrEqual(2);
    const mode = beats.find((b) => b.id === "listening-lines")!.mode!;
    expect(readdirSync("content/listenings")).toContain(`${mode}.json`);
  });
});

describe("神戸の 震災の 記録", () => {
  const s = stage("kobe").sections.find((x) => x.scene === "meriken")!;
  it("静かに 読む 場面に、質問・判定・豆知識・演出を 置かない", () => {
    expect(s.beats.map((b) => b.t).filter((t) => /choice|verdict|tip|fx|card/u.test(t))).toEqual(
      [],
    );
    expect(s.beats.some((b) => b.t === "wait" && b.else)).toBe(false);
    // ネクマックスは 静かな 顔だけ
    for (const b of s.beats) if (b.pose) expect(b.pose).toBe("listen");
  });
  it("場面の プログラムも 音を 鳴らさない", () => {
    expect(source("meriken")).not.toContain("playSfx");
  });
});

describe("確かめて いない 事を 書かない", () => {
  it("柱の 穴・のりばの 番号・電車の ねだんが 台本に ない", () => {
    for (const id of ["nara", "kobe"]) {
      const text = JSON.stringify(stage(id));
      expect(text).not.toMatch(/柱|くぐ|番のりば|番線/u);
      const yen = [...text.matchAll(/(\d[\d,]*)円/gu)].map((m) => m[1]);
      expect(yen.filter((y) => y !== "800" && y !== "400")).toEqual([]);
    }
  });
});

describe("花見", () => {
  const text = JSON.stringify(stage("hanami"));
  it("本物の 公園の 名前・お酒・確かめて いない 事（600℃の 計算・カンボジアの 花）を 書かない", () => {
    expect(text).not.toMatch(/大阪城|毛馬|造幣|酒|ビール|600|ロムドゥオル/u);
  });
  it("曜日は 年で かわるので、日付の 札を 使わない", () => {
    expect(text).not.toContain('"time-card"');
  });
  it("座った まま かたづけない（通しで 遊んで いる とき、座った 形が 次の 場面に 残る）", () => {
    const poses = stage("hanami")
      .sections.at(-1)!
      .beats.filter((b) => b.t === "pose");
    expect(poses[0]!.pose).toBe("stand");
  });
  it("ヒントの 矢印は 答えの 物を 指さない（えらぶ 所）", () => {
    for (const s of stage("hanami").sections)
      s.beats.forEach((b, i) => {
        if (b.t !== "wait" || !b.else) return;
        const o = s.beats[i - 1] as unknown as {
          target?: string;
          ladder: { look: { target: string } };
        };
        const answer = b.event!.replace("click:", "");
        expect(o.ladder.look.target).not.toBe(answer);
        expect(o.target).not.toBe(answer);
      });
  });
});

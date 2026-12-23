import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LISTEN_SPOTS, listenIdOf } from "../src/stages/listen-spots";

/**
 * 週末の 奈良・神戸・花見と、季節の 行事（docs/design/13_週ごとの並び.md §15〜§22）。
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
  "matsuri-hiroba": "MatsuriScene",
  "hatsumode-jinja": "JinjaScene",
  izakaya: "IzakayaScene",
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

describe.each(["matsuri", "bonenkai", "hatsumode"])("季節の 行事 %s", (id) => {
  const data = stage(id);
  type Any = Beat & { options?: { correct?: boolean; then?: Beat[] }[]; prompt?: string };
  /** 選んだ あとの 台本（then）も ふくめた 全部。 */
  const deep = (bs: Beat[]): Any[] =>
    bs.flatMap((b) => [
      b as Any,
      ...((b as Any).options ?? []).flatMap((o) => deep(o.then ?? [])),
      ...Object.values(b.else ?? {}).flatMap((x) => deep(x)),
    ]);
  const all = data.sections.flatMap((s) => deep(s.beats));

  it("台本の 地点・アップ・押せる 物・演出が 3D の 場面に ある", () => {
    const missing: string[] = [];
    for (const s of data.sections.filter((x) => SRC[x.scene])) {
      const src =
        source(s.scene) +
        (s.scene === "izakaya" ? readFileSync("src/stages/life/BonenkaiTable.tsx", "utf8") : "");
      const need = [s.spawn];
      for (const b of deep(s.beats)) {
        if (b.t === "focus") need.push(b.target!);
        if (b.t === "wait") need.push(b.event!, ...Object.keys(b.else ?? {}));
        if (b.t === "fx") need.push(b.id!);
      }
      for (const n of new Set(need)) {
        if (n.startsWith("emote:") || /^(click:bingo|ana)-\d+$/u.test(n)) continue;
        const spot = LISTEN_SPOTS[listenIdOf(n) ?? ""];
        const name = typeof spot?.base === "string" ? spot.base : n.replace(/^click:/u, "");
        const head = name.replace(/\d+$/u, "");
        if (!has(src, name) && !src.includes(`\`${head}\${`) && !src.includes(`/^${head}(`))
          missing.push(`${s.id}: ${name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("聞く 練習が 1つ、話す 所が 1つ、自分で 書く 所が 1つ 以上 ある", () => {
    const panels = all.filter((b) => b.t === "panel");
    expect(panels.filter((b) => b.id === "listening-lines")).toHaveLength(1);
    expect(panels.filter((b) => b.id === "talk")).toHaveLength(1);
    expect(panels.filter((b) => b.id === "kurashi").length).toBeGreaterThan(0);
  });

  it("日付の 札は、前の 話（夏祭り）の 始めだけ。同じ 文の 質問が 2つ ない。お酒を すすめない", () => {
    // 開く 合図の 仕事（8月30日）より 前の 日なので「8月の 話です。」と 言う（§7。tests/stage-dates.test.ts）
    const cards = all.filter((b) => b.t === "time-card");
    expect(cards).toHaveLength(id === "matsuri" ? 1 : 0);
    if (cards[0]) expect(all[0]).toMatchObject({ t: "time-card", lead: "8月の 話です。" });
    const prompts = all.filter((b) => b.t === "choice").map((b) => b.prompt);
    expect(new Set(prompts).size).toBe(prompts.length);
    expect(JSON.stringify(data)).not.toMatch(/ビール|日本酒|ワイン/u);
  });

  it("ヒントの 矢印は 答えの 物を 指さない（えらぶ 所）", () => {
    for (const s of data.sections)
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

describe("行事に 出るか 出ないかは、自分で 決める", () => {
  const free = (id: string, prompt: string) => {
    const c = stage(id)
      .sections.flatMap((s) => s.beats)
      .find((b) => (b as unknown as { prompt?: string }).prompt === prompt) as unknown as {
      options: { text: string; correct?: boolean }[];
    };
    return c.options;
  };
  it("盆踊り・お参り・おみくじの 紙は、どれを えらんでも まちがいに しない", () => {
    for (const [id, prompt] of [
      ["matsuri", "どれを 借りますか。"],
      ["matsuri", "どう しますか。"],
      ["hatsumode", "どう しますか。"],
      ["hatsumode", "おみくじの 紙を どう しますか。"],
    ] as const)
      expect(
        free(id, prompt).every((o) => o.correct),
        `${id} ${prompt}`,
      ).toBe(true);
  });
  it("忘年会は 休んでも よく、理由を 聞かない", () => {
    expect(JSON.stringify(stage("bonenkai"))).toContain("休んでも いいです。理由は 聞きません。");
  });
  it("漢字の 番号と、カードの 数字が 合って いる", () => {
    const N = "〇一二三四五六七八九";
    const kanji = (n: number) => {
      const [a, b] = [Math.floor(n / 10), n % 10];
      return `${a > 1 ? N[a] : ""}${a ? "十" : ""}${b ? N[b] : ""}`;
    };
    const waits = stage("bonenkai")
      .sections.flatMap((s) => s.beats)
      .filter((b) => b.t === "wait" && b.event!.startsWith("click:bingo-"));
    expect(waits).toHaveLength(5);
    const table = readFileSync("src/stages/life/BonenkaiTable.tsx", "utf8");
    for (const w of waits) {
      const n = Number(w.event!.split("-")[1]);
      expect(table).toMatch(new RegExp(`\\b${n}\\b`, "u"));
      const others = Object.entries(w.else!);
      expect(others).toHaveLength(23);
      for (const [k, [b]] of others) {
        const m = Number(k.split("-")[1]);
        expect(b!.text).toContain(`${m}は「${kanji(m)}」です`);
      }
    }
  });
});

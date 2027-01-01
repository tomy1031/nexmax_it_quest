import { describe, expect, it } from "vitest";
import dict from "@content/dict.json";
import words from "@content/words.json";
import json from "@content/junbi.json";
import { junbiFile } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { gameConfig, gameWord } from "@/lib/junbi/data";
import {
  resultOf,
  betterResult,
  CLEAR_MS,
  SHIELD,
  TypingGame,
  type GameEvent,
} from "@/lib/junbi/game";
import { acceptsKey, typingKana, typingView } from "@/lib/junbi/typing";
import { kanaOf } from "@/lib/text/furigana";

const J = junbiFile.parse(json);
const kana = (w: { text: string; kana?: string }) =>
  typingKana(w.kana ?? kanaOf(w.text, FURIGANA) ?? w.text);

describe("あかさたな（習った 字だけで できる 言葉）", () => {
  it("言葉は、その 行までに 習った 字だけで できて いて、その 行の 字を 使う", () => {
    let learned = "";
    for (const r of J.rows) {
      learned += r.kana;
      for (const w of r.words) {
        const k = kana(w);
        expect(
          [...k].filter((c) => !learned.includes(c)),
          `${r.id}: ${w.text}（${k}）`,
        ).toEqual([]);
        expect(
          [...k].some((c) => r.kana.includes(c)),
          `${r.id}: ${w.text}`,
        ).toBe(true);
      }
    }
  });

  it("例外の 言葉は、あかさたなと、そこまでの 例外だけで できて いる", () => {
    const row = J.rows.map((r) => r.kana).join("");
    const adds: Record<string, string> = {
      nn: "ん",
      daku: "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ",
      yoon: "ゃゅょ",
      tsu: "っ",
      bou: "ー",
      gairai: "ぁぃ",
    };
    let learned = row;
    for (const x of J.reigai) {
      learned += adds[x.id]!;
      for (const w of x.words) {
        const k = kana(w);
        expect(
          [...k].filter((c) => !learned.includes(c)),
          `${x.id}: ${w.text}（${k}）`,
        ).toEqual([]);
        expect(
          [...k].some((c) => adds[x.id]!.includes(c)),
          `${x.id}: ${w.text}`,
        ).toBe(true);
      }
    }
  });

  it("打つ 物は 全部、光る キーの とおりに 打つと さいごまで 行ける", () => {
    const all = [
      ...J.check,
      ...J.rows.flatMap((r) => [...r.words, ...[...r.kana].map((text) => ({ text }))]),
      ...J.reigai.flatMap((x) => [...x.words, ...x.demo.map((text) => ({ text }))]),
      ...J.chat.map((c) => ({ text: c.type })),
      ...Object.values(J.game.words).map((w) => ({ text: w.word })),
    ];
    for (const w of all) {
      const k = kana(w);
      expect(k, w.text).toMatch(/^[ぁ-んー]+$/);
      let raw = "";
      for (let i = 0; i < 80 && !typingView(k, raw).done; i += 1) raw += typingView(k, raw).next;
      expect(typingView(k, raw).done, w.text).toBe(true);
    }
  });

  it("shi と si・tsu と tu・chi と ti・fu と hu は どちらも 正しい", () => {
    for (const [k, spells] of [
      ["し", ["shi", "si"]],
      ["つ", ["tsu", "tu"]],
      ["ち", ["chi", "ti"]],
      ["ふ", ["fu", "hu"]],
    ] as const)
      for (const s of spells) {
        let raw = "";
        for (const c of s) {
          expect(acceptsKey(k, raw, c), `${k}=${s}`).toBe(true);
          raw += c;
        }
        expect(typingView(k, raw).done, `${k}=${s}`).toBe(true);
      }
  });
});

describe("シューティング", () => {
  it("言葉は 辞書と 同じ id・同じ 言葉", () => {
    const all = new Map([...words.words, ...dict.words].map((w) => [w.id, w.word]));
    for (const [id, w] of Object.entries(J.game.words)) expect(all.get(id), id).toBe(w.word);
    const used = [
      ...J.game.levels.flatMap((l) => [...l.words, ...(l.listen ?? [])]),
      ...J.game.boss,
    ];
    for (const id of used) expect(J.game.words[id], id).toBeTruthy();
  });

  it("段が 上がる ほど、言葉が 少しずつ 長く なる（字を 見て 打つ 言葉。長すぎない）", () => {
    const stages = [
      ...J.game.levels.map((l) => l.words.filter((id) => !l.listen?.includes(id))),
      J.game.boss,
    ].map((ids) => ids.map((id) => typingKana(J.game.words[id]!.word).length));
    const mean = stages.map((n) => n.reduce((a, b) => a + b, 0) / n.length);
    for (let i = 1; i < mean.length; i += 1) expect(mean[i]! - mean[i - 1]!).toBeGreaterThan(0.5);
    expect(Math.max(...stages.flat())).toBeLessThanOrEqual(7);
    // 大きい 岩は、後の もの ほど 長い
    const boss = stages.at(-1)!;
    expect(boss).toEqual([...boss].sort((a, b) => a - b));
  });

  /** 1つずつ 打って 答える 人。wrong = 1回だけ 違う 意味を 選ぶ。 */
  const play = (o: { listenOnly?: boolean; wrong?: boolean; idle?: boolean }) => {
    const seen: GameEvent[] = [];
    const g = new TypingGame(
      gameConfig({ listenOnly: o.listenOnly ?? false, voice: true }),
      (e) => seen.push(e),
      () => 0.4,
    );
    g.start();
    let wrong = o.wrong ?? false;
    for (let t = 0; t < 1_200_000 && g.phase !== "end"; t += 50) {
      g.tick(50);
      if (o.idle || t % 200) continue;
      if (g.choices) {
        const right = g.choices.findIndex((c) => c.id === g.aimed!.word.id);
        g.answer(wrong ? (right + 1) % 4 : right);
        wrong = false;
        continue;
      }
      const r = g.aimed ?? g.rocks[0];
      if (r) g.key(typingView(r.word.word, r.raw).next!);
    }
    return { g, seen, r: resultOf(g.stats) };
  };

  it("打つ ＋ 意味を 選ぶ、の 両方で こわれる。全部 こわすと クリア", () => {
    const { g, r, seen } = play({});
    expect(g.phase).toBe("end");
    expect(r.cleared).toBe(true);
    expect(r.grade).toBe("S");
    expect(r.accuracy).toBe(100);
    const all = J.game.levels.reduce((n, l) => n + l.words.length, 0) + J.game.boss.length;
    expect(seen.filter((e) => e.t === "hit")).toHaveLength(all);
    expect(r.maxCombo).toBe(all);
  });

  it("同じ 字で 始まる 岩が 2つ ある とき、分かれた 字で 合う 方に ねらいが 移る", () => {
    const g = new TypingGame(
      {
        ...gameConfig({ listenOnly: false, voice: false }),
        levels: [{ words: [gameWord("login"), gameWord("link")], rocks: 2 }],
      },
      () => undefined,
      () => 0.4,
    );
    g.start();
    for (let t = 0; t < 20_000 && g.rocks.length < 2; t += 50) g.tick(50);
    expect(g.rocks).toHaveLength(2);
    for (const word of ["rink", "rogu"]) {
      for (const k of word) g.key(k);
      expect(g.aimed!.word.id).toBe(word === "rink" ? "link" : "login");
      expect(g.aimed!.raw).toBe(word);
      g.release();
    }
    expect(g.stats.keysNg).toBe(0);
  });

  it("こわした 所には、少しの 間 つぎの 岩を 出さない（前の 意味が 重なって 見えない）", () => {
    for (let seed = 0; seed < 8; seed += 1) {
      let now = 0;
      let hit: { lane: number; at: number } | null = null;
      let n = seed;
      const g = new TypingGame(
        gameConfig({ listenOnly: seed % 2 === 1, voice: true }),
        (e) => {
          if (e.t === "hit") hit = { lane: e.rock.lane, at: now };
          if (e.t === "spawn" && hit && e.rock.lane === hit.lane)
            expect(now - hit.at).toBeGreaterThanOrEqual(CLEAR_MS);
        },
        () => ((n = (n * 7 + 3) % 97), n / 97),
      );
      g.start();
      for (; now < 1_200_000 && g.phase !== "end"; now += 50) {
        g.tick(50);
        // 4択を 少し 見てから 選ぶ（その 間に、つぎの 岩の 時間に なる）
        if (now % 400) continue;
        if (g.choices) g.answer(g.choices.findIndex((c) => c.id === g.aimed!.word.id));
        else {
          const r = g.aimed ?? g.rocks[0];
          if (r) g.key(typingView(r.word.word, r.raw).next!);
        }
      }
      expect(g.phase).toBe("end");
    }
  });

  it("4択に、意味が 近くて 迷う 組（bug と error など）を いっしょに 出さない", () => {
    for (let n = 0; n < 40; n += 1) {
      const g = new TypingGame(
        {
          ...gameConfig({ listenOnly: false, voice: false }),
          levels: [{ words: [gameWord("bug")], rocks: 1 }],
        },
        () => undefined,
        () => ((n * 7 + 3) % 40) / 40,
      );
      g.start();
      for (let t = 0; t < 20_000 && !g.rocks.length; t += 50) g.tick(50);
      for (const k of "bagu") g.key(k);
      expect(g.choices).toHaveLength(4);
      expect(g.choices!.map((c) => c.id)).not.toContain("error");
    }
  });

  it("違う 意味を 選ぶと シールドが 減り、その 言葉が もう一度 来る", () => {
    const { g, r, seen } = play({ wrong: true });
    expect(g.shield).toBeLessThan(SHIELD);
    expect(r.cleared).toBe(true);
    const miss = seen.find((e) => e.t === "wrong");
    const id = miss?.t === "wrong" ? miss.rock.word.id : "";
    expect(
      seen.filter((e) => e.t === "spawn" && e.rock.word.id === id).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("何も しなくても 終わって、成績が 出る（止まらない）", () => {
    const { g, r } = play({ idle: true });
    expect(g.phase).toBe("end");
    expect(r.cleared).toBe(false);
    expect(r.grade).toBe("C");
  });

  it("音だけモードは、はじめ 字が 見えない", () => {
    const { seen } = play({ listenOnly: true });
    const first = seen.find((e) => e.t === "spawn");
    expect(first?.t === "spawn" && first.rock.listen).toBe(true);
  });

  it("修了証には 一番 よい 記録が 残る", () => {
    const a = play({}).r;
    const b = play({ idle: true }).r;
    expect(betterResult(a, b)).toEqual(a);
    expect(betterResult(b, a)).toEqual(a);
    expect(betterResult(null, b)).toEqual(b);
  });
});

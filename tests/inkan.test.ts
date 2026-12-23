import { beforeEach, describe, expect, it } from "vitest";
import {
  cleanInkanName,
  fallbackInkan,
  inkanCells,
  inkanNameError,
  judgePress,
  PRESS_MS,
  similarInkan,
} from "@/lib/inkan";
import { useGame } from "@/lib/store";

describe("注文書の 名前", () => {
  it("カタカナ 6字まで。半角カタカナと 空白は そろえる", () => {
    for (const ok of ["ソク", "ピセット", "ダーラー", "チャンタラ", "ﾋﾟｾｯﾄ", " ソ ク "])
      expect(inkanNameError(ok), ok).toBeNull();
    expect(cleanInkanName("ﾋﾟｾｯﾄ")).toBe("ピセット");
    expect(cleanInkanName("ダ-ラ-")).toBe("ダーラー");
  });
  it("だめな ときは 理由が 分かる", () => {
    expect(inkanNameError("  ")).toBe("empty");
    for (const x of ["Sok", "そく", "山田", "ソク1", "ーソク"])
      expect(inkanNameError(x), x).toBe("kana");
    for (const x of ["ソク ピセットダラ", "ソク・ピセ"]) expect(inkanNameError(x), x).toBe("long");
  });
  it("注文して いない 人は、名前の 使える 部分か 見本", () => {
    expect(fallbackInkan(["Sok", "ソク ピセット"], "ミナ")).toEqual({ text: "ソク", tate: true });
    expect(fallbackInkan(["", "SOK PISETH"], "ミナ").text).toBe("ミナ");
  });
});

describe("字を 確かめる 3つ", () => {
  it("にせ物は 2つとも ちがい、長さは 同じで、1字だけ ちがう", () => {
    for (const name of [
      "ソク",
      "ン",
      "ア",
      "アリン",
      "ピセット",
      "ダーラー",
      "チャンタラ",
      "ヴォー",
    ]) {
      const [a, b] = similarInkan(name);
      expect(new Set([name, a, b]).size, name).toBe(3);
      for (const x of [a, b]) {
        expect([...x]).toHaveLength([...name].length);
        expect([...x].filter((c, i) => c !== [...name][i])).toHaveLength(1);
      }
    }
    expect(similarInkan("ソク")[0]).toBe("ンク");
  });
});

describe("押し方", () => {
  it("朱肉なし・うすい・ずれた・よい", () => {
    expect(judgePress({ ink: false, ms: 900, dist: 0 })).toBe("nashi");
    expect(judgePress({ ink: true, ms: PRESS_MS - 1, dist: 0 })).toBe("usui");
    expect(judgePress({ ink: true, ms: 900, dist: 0.9 })).toBe("zure");
    expect(judgePress({ ink: true, ms: PRESS_MS, dist: 0.5 })).toBe("ok");
  });
});

describe("字の ならべ方", () => {
  const show = (text: string, tate: boolean) =>
    inkanCells({ text, tate }).map((c) => `${c.ch}${c.col}${c.row}`);
  it("縦は 右の 列から 下へ、横は 上の 行から 右へ。3字までは 1列", () => {
    expect(show("ソク", true)).toEqual(["ソ00", "ク01"]);
    expect(show("ソク", false)).toEqual(["ソ00", "ク10"]);
    expect(show("ピセット", true)).toEqual(["ピ10", "セ11", "ッ00", "ト01"]);
    expect(show("チャンタラ", false)).toEqual(["チ00", "ャ10", "ン20", "タ01", "ラ11"]);
  });
});

describe("保存", () => {
  beforeEach(() => useGame.setState({ inkan: undefined, certInkan: undefined }));
  it("印鑑を 持って いなければ 修了証に 押せない。押した 印は、作り直しても 変わらない", () => {
    const { stampCert, setInkan, resetRun } = useGame.getState();
    stampCert("stage1");
    expect(useGame.getState().certInkan).toBeUndefined();
    setInkan({ text: "ソク", tate: true });
    stampCert("stage1");
    setInkan({ text: "ピセット", tate: false });
    stampCert("ginko");
    resetRun();
    expect(useGame.getState().certInkan).toEqual({
      stage1: { text: "ソク", tate: true },
      ginko: { text: "ピセット", tate: false },
    });
    expect(useGame.getState().inkan?.text).toBe("ピセット");
  });
});

import { describe, expect, it } from "vitest";
import { pickQuality, slowFor } from "@/lib/quality-auto";

describe("pickQuality（はじめの 画質）", () => {
  it("ソフトウェアの 描画なら low", () => {
    expect(
      pickQuality({ renderer: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader)" }),
    ).toBe("low");
    expect(pickQuality({ renderer: "llvmpipe (LLVM 15.0.7, 256 bits)" })).toBe("low");
    expect(pickQuality({ renderer: "Microsoft Basic Render Driver" })).toBe("low");
    expect(pickQuality({ renderer: "Software Rasterizer" })).toBe("low");
  });
  it("GPU が あり、メモリと CPU が 多ければ normal", () => {
    expect(
      pickQuality({ renderer: "ANGLE (NVIDIA GeForce RTX 3060)", deviceMemory: 8, cores: 8 }),
    ).toBe("normal");
  });
  it("メモリ 4 GB 以下・CPU 4 コア以下なら low", () => {
    expect(pickQuality({ deviceMemory: 4, cores: 8 })).toBe("low");
    expect(pickQuality({ deviceMemory: 2 })).toBe("low");
    expect(pickQuality({ deviceMemory: 8, cores: 4 })).toBe("low");
    expect(pickQuality({ cores: 2 })).toBe("low");
    expect(pickQuality({ deviceMemory: 8, cores: 6 })).toBe("normal");
  });
  it("分からない 値は 判定に 使わない", () => {
    expect(pickQuality({})).toBe("normal");
    expect(pickQuality({ renderer: undefined, deviceMemory: undefined, cores: 12 })).toBe("normal");
  });
});

describe("slowFor（おそい 状態が 続いた か）", () => {
  it("最後の 5 秒が すべて 24 より 少なければ true", () => {
    expect(slowFor([60, 20, 18, 22, 23, 15])).toBe(true);
    expect(slowFor([10, 10, 10, 10, 10])).toBe(true);
  });
  it("記録が 足りない・とちゅうで 速く なった ときは false", () => {
    expect(slowFor([10, 10, 10, 10])).toBe(false);
    expect(slowFor([10, 10, 30, 10, 10])).toBe(false);
    expect(slowFor([10, 10, 10, 10, 24])).toBe(false);
    expect(slowFor([])).toBe(false);
  });
  it("しきいと 秒を 変えられる", () => {
    expect(slowFor([25, 25, 25], 30, 3)).toBe(true);
    expect(slowFor([25, 25, 25], 24, 3)).toBe(false);
    expect(slowFor([10], 24, 0)).toBe(false);
  });
});

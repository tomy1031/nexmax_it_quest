import { describe, expect, it } from "vitest";
import { freezes3D, initialPlay } from "@/stages/play-store";

describe("うしろの 3D を 止める 画面", () => {
  it("ことばの 予告と ことば チェックの 間は 止める", () => {
    expect(freezes3D(initialPlay)).toBe(false);
    expect(freezes3D({ ...initialPlay, wordPreview: ["kaisha"] })).toBe(true);
    expect(freezes3D({ ...initialPlay, wordCheck: ["kaisha"] })).toBe(true);
  });

  it("豆知識の カードの 間は 止める", () => {
    expect(freezes3D({ ...initialPlay, tip: "shisaku-yamada" })).toBe(true);
  });

  it("3D を 見ながら 使う パネルの 間は 止めない", () => {
    expect(freezes3D({ ...initialPlay, panel: { id: "talk" } })).toBe(false);
    expect(freezes3D({ ...initialPlay, panel: { id: "wrap-report" } })).toBe(true);
  });
});

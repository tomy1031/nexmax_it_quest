/** ページを 直す AI（文字の Gemini。本物は 呼ばない）と、端末の 保存。 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { planEdit, sanitizeOps } from "@/lib/ai/page-editor";
import { shachoSystem } from "@/lib/ai/shacho-live";
import { emptyPage, MISERU } from "@/lib/miseru";
import { heardFrom } from "@/lib/miseru-store";

const ctx = { current: "top" as const, page: emptyPage(), heard: ["design"] };
const answer = (calls: unknown[]) =>
  vi.fn(async () =>
    Response.json({
      candidates: [{ content: { parts: calls.map((functionCall) => ({ functionCall })) } }],
    }),
  ) as unknown as typeof fetch;

afterEach(() => vi.useRealTimers());

describe("ページを 直す AI", () => {
  it("決まった 操作だけ 使う。知らない 関数・所・色は 落とす", () => {
    expect(
      sanitizeOps(
        [
          { name: "move", args: { target: "jobs", to: "top" } },
          { name: "move", args: { target: "header", to: "top" } },
          { name: "set_color", args: { color: "<b>" } },
          { name: "write_html", args: { html: "<script>" } },
        ],
        "仕事を 上に",
      ),
    ).toEqual({ ops: [{ op: "move", target: "jobs", to: "top" }], ask: null });
  });
  it("いちばん 上の 言葉は、学生の 文に ある 字だけ", () => {
    const words = (w: string) =>
      sanitizeOps([{ name: "set_top_words", args: { words: w } }], "上に また 会おう と 書いて");
    expect(words("また 会おう")?.ops).toEqual([{ op: "top-text", text: "また 会おう" }]);
    expect(words("すばらしい 未来へ")).toBeNull();
  });
  it("キーが 無ければ 決まりの 読み方", async () => {
    const fetchImpl = answer([]);
    const r = await planEdit("", "給料を 下に して", ctx, { fetchImpl });
    expect([r.source, r.ops]).toEqual(["rule", [{ op: "move", target: "cond", to: "bottom" }]]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("キーが あれば AI の 操作。使えない 返事なら 決まりの 読み方", async () => {
    const ok = await planEdit("k", "しごと うえ", ctx, {
      fetchImpl: answer([{ name: "move", args: { target: "jobs", to: "top" } }]),
    });
    expect(ok.source).toBe("ai");
    const bad = await planEdit("k", "給料を 下に して", ctx, { fetchImpl: answer([]) });
    expect(bad.source).toBe("rule");
  });
  it("遅い ときは 待たない", async () => {
    const never = vi.fn(() => new Promise<Response>(() => {})) as unknown as typeof fetch;
    const r = await planEdit("k", "色を 緑に して", ctx, { fetchImpl: never, timeoutMs: 20 });
    expect([r.source, r.ops]).toEqual(["rule", [{ op: "color", color: "midori" }]]);
  });
});

describe("材料", () => {
  it("stage3 で 開いた カードと 色だけ", () => {
    expect(heardFrom(null)).toEqual(["design"]);
    const by = { by: "x", q: "" };
    expect(heardFrom({ opened: { pay: by, budget: by, why: by } })).toEqual([
      "pay",
      "design",
      "why",
    ]);
  });
  it("声の 社長に 渡す 事実は 台本の 材料だけ（その 日の 話は 聞く 練習で 出る）", () => {
    const s = shachoSystem(emptyPage(), [], "top");
    expect(s).toContain("笑顔");
    expect(s).not.toContain(MISERU.zairyo.find((z) => z.id === "mata")!.tell[0]);
  });
});

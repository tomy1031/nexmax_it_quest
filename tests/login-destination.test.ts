import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getLoginDestination,
  readLoginReturn,
  safeLoginDestination,
  storeLoginDestination,
} from "@/lib/login-return";

describe("learning-links after authentication", () => {
  it("retains only known learning URLs and their supported section parameter", () => {
    expect(safeLoginDestination("/stage/stage1", "?from=s14-reception&fast=1")).toEqual({
      path: "/stage/stage1?from=s14-reception",
      kind: "student",
    });
    expect(safeLoginDestination("/stage/stage1", "?from=s14-not-real")).toEqual({
      path: "/stage/stage1",
      kind: "student",
    });
    expect(safeLoginDestination("/words/w1/test")).toEqual({
      path: "/words/w1/test",
      kind: "student",
    });
    expect(safeLoginDestination("/words/m1/test")).toEqual({
      path: "/words/m1/test",
      kind: "student",
    });
    expect(safeLoginDestination("/library/game/kuuki-yomi", "from=%2Fstages")).toEqual({
      path: "/library/game/kuuki-yomi?from=%2Fstages",
      kind: "student",
    });
    for (const path of [
      "/library",
      "/library/shelf",
      "/library/manga/hajimari_manga",
      "/library/article/asakai_lecture",
    ])
      expect(safeLoginDestination(path)).toEqual({ path, kind: "student" });
    expect(safeLoginDestination("/admin/jiko")).toEqual({ path: "/admin/jiko", kind: "teacher" });
  });

  it("rejects unknown, external or noncanonical destinations", () => {
    for (const path of [
      "https://elsewhere.example/",
      "//elsewhere.example/",
      "/stage/not-a-stage",
      "/stage/%73tage1",
      "/stage/stage1\n",
      "/words/unlisted/test",
      "/library/game/unlisted",
      "/library/manga/unlisted",
      "/library/article/unlisted",
      "/admin/unknown",
      "/settings",
    ])
      expect(safeLoginDestination(path)).toBeNull();
    expect(safeLoginDestination("/library/game/kuuki-yomi", "from=//elsewhere.example")).toEqual({
      path: "/library/game/kuuki-yomi",
      kind: "student",
    });
  });

  it("distinguishes known cancellation from failure on the registered callback only", () => {
    expect(
      readLoginReturn({ pathname: "/settings", search: "", hash: "#error=access_denied" }, ""),
    ).toBe("cancelled");
    expect(
      readLoginReturn({ pathname: "/settings", search: "?error_code=server_error", hash: "" }, ""),
    ).toBe("failed");
    expect(
      readLoginReturn(
        { pathname: "/nexmax_it_quest/settings", search: "?code=test", hash: "" },
        "/nexmax_it_quest",
      ),
    ).toBe("success");
  });

  afterEach(() => vi.unstubAllGlobals());

  it("revalidates stored routes and forgets expired intent", () => {
    let stored: string | null = null;
    vi.stubGlobal("sessionStorage", {
      setItem: (_: string, v: string) => {
        stored = v;
      },
      removeItem: () => {
        stored = null;
      },
      getItem: () => stored,
    });
    storeLoginDestination("/stage/stage1", "from=s14-reception");
    expect(getLoginDestination()?.path).toBe("/stage/stage1?from=s14-reception");
    stored = JSON.stringify({ path: "//elsewhere.example/", at: Date.now() });
    expect(getLoginDestination()).toBeNull();
    stored = JSON.stringify({ path: "/stage/stage1", at: Date.now() - 60 * 60 * 1000 });
    expect(getLoginDestination()).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { isLoginReturn, safeLoginDestination } from "@/lib/login-return";

describe("Google ログインから戻る", () => {
  it("GitHub Pages とサイト直下の許可済みURLを識別する", () => {
    expect(
      isLoginReturn(
        { pathname: "/nexmax_it_quest/settings", search: "?code=example", hash: "" },
        "/nexmax_it_quest",
      ),
    ).toBe(true);
    expect(isLoginReturn({ pathname: "/settings", search: "?code=example", hash: "" }, "")).toBe(
      true,
    );
  });

  it("キャンセルなどの戻りも識別する", () => {
    expect(
      isLoginReturn({ pathname: "/settings", search: "?error=access_denied", hash: "" }, ""),
    ).toBe(true);
    expect(
      isLoginReturn({ pathname: "/settings", search: "", hash: "#error_code=access_denied" }, ""),
    ).toBe(true);
  });

  it("普通に設定を開いた場合や許可済みURL以外では処理しない", () => {
    expect(isLoginReturn({ pathname: "/settings", search: "?view=audio", hash: "" }, "")).toBe(
      false,
    );
    expect(isLoginReturn({ pathname: "/stages", search: "?code=example", hash: "" }, "")).toBe(
      false,
    );
  });

  it("管理者専用の画面共有レビュー URL を教師向けの戻り先として許可する", () => {
    expect(safeLoginDestination("/admin/live-review")).toEqual({
      path: "/admin/live-review",
      kind: "teacher",
    });
  });
});

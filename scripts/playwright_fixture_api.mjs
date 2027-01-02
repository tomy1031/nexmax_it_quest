/** テストにだけ 使う、Supabase の 応答（playwright_fixture_server と offline_fixture_server が 使う）。 */
import { fixtureSession, fixtureToken, fixtureUser } from "./playwright_auth_fixture.mjs";

/** 管理者の メモ（itquest_test_memos）。テストが 中を 見る・直した ことに する。null なら 表が まだ 無い DB。 */
export const fixtureMemos = { rows: /** @type {Map<string, any> | null} */ (null) };

function answerMemos(req, res, url, json) {
  const rows = fixtureMemos.rows;
  if (!rows) return json({ code: "PGRST205", message: "no table" }, 404);
  if (req.method === "POST") {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      for (const row of [JSON.parse(body)].flat())
        rows.set(row.id, { ...rows.get(row.id), ...row });
      json(null, 201);
    });
    return true;
  }
  const id = url.searchParams.get("id")?.replace(/^eq\./, "");
  return json([...rows.values()].filter((r) => !id || r.id === id));
}

/**
 * url が テストの Supabase あてなら 答えて true を 返す。
 * prefix: テストの Supabase を 置く 所（/_test-supabase）。home: アプリを 置く 所（/ か /nexmax_it_quest/）。
 */
export function answerFixtureApi(req, res, { origin, prefix, home = "/" }) {
  const url = new URL(req.url, origin);
  if (!url.pathname.startsWith(prefix + "/")) return false;
  const path = url.pathname.slice(prefix.length);
  const json = (value, code = 200) => {
    res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(value));
    return true;
  };
  const offline = req.headers.cookie?.includes("fixture-auth-offline=1");
  if (path === "/auth/v1/settings") return offline ? json({}, 503) : json({});
  if (path === "/auth/v1/authorize") {
    const to = new URL(url.searchParams.get("redirect_to"), origin);
    if (to.origin !== origin || to.pathname !== `${home}settings`) return json({}, 400);
    to.searchParams.set("code", "playwright-fixture");
    res.writeHead(302, { Location: to.href });
    res.end();
    return true;
  }
  if (path === "/auth/v1/token") return json(fixtureSession);
  if (req.headers.authorization !== `Bearer ${fixtureToken}`)
    return json({ code: "bad_jwt", msg: "Invalid test session" }, 401);
  if (path === "/auth/v1/user") return offline ? json({}, 503) : json(fixtureUser);
  if (path === "/auth/v1/logout") {
    res.writeHead(204);
    res.end();
    return true;
  }
  if (path === "/rest/v1/profiles" && url.searchParams.get("select") === "is_admin")
    return json([{ is_admin: req.headers.cookie?.includes("fixture-instructor=1") ?? false }]);
  if (path === "/rest/v1/itquest_test_memos") return answerMemos(req, res, url, json);
  return json([]);
}

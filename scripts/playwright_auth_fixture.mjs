/** Playwright専用。既存教材の通しテストは有効な模擬アカウントから始める。 */
export const fixtureAuthPath = "/_test-supabase";

const id = "00000000-0000-4000-8000-000000000001";
const expiresAt = 4102444800;
export const fixtureUser = {
  id,
  email: "student@example.test",
  aud: "authenticated",
  app_metadata: {},
  user_metadata: {},
};
export const fixtureToken = [
  Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
  Buffer.from(JSON.stringify({ sub: id, exp: expiresAt })).toString("base64url"),
  "playwright-fixture",
].join(".");
export const fixtureSession = {
  access_token: fixtureToken,
  refresh_token: "playwright-fixture",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: expiresAt,
  user: fixtureUser,
};

export function fixtureStorageState(port) {
  return {
    cookies: [],
    origins: [
      {
        origin: `http://localhost:${port}`,
        localStorage: [{ name: "sb-localhost-auth-token", value: JSON.stringify(fixtureSession) }],
      },
    ],
  };
}

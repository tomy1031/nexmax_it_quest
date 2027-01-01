import { afterEach, expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";
import { initAuth, useAuth, verifiedTeacherId } from "@/lib/auth";
import { dialogueAudioEnabled } from "@/lib/dialogue-audio";

const db = vi.hoisted(() => ({
  found: new Map<string, () => Promise<{ data?: { is_admin: boolean }; error?: unknown }>>(),
  listener: null as ((event: string, session: Session | null) => void) | null,
}));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: true,
  SUPABASE_URL: "https://supabase.test",
  SUPABASE_ANON_KEY: "not-a-real-key",
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      getUser: async (token: string) => ({
        data: { user: session(token.replace("test-", "")).user },
        error: null,
      }),
      onAuthStateChange: (change: typeof db.listener) => {
        db.listener = change;
      },
    },
    from: () => ({
      select: () => ({
        eq: (_: string, id: string) => ({ maybeSingle: db.found.get(id) }),
      }),
    }),
  }),
}));

const session = (id: string): Session => ({
  access_token: `test-${id}`,
  refresh_token: "fake",
  token_type: "bearer",
  expires_in: 3600,
  user: {
    id,
    email: `${id}@example.test`,
    user_metadata: { is_admin: true },
    app_metadata: {},
    aud: "authenticated",
    created_at: "2026-12-16T00:00:00Z",
  },
});

const settle = async () => {
  await vi.runAllTimersAsync();
  await Promise.resolve();
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("講師は初めからON、学生とゲストはOFF。明示設定を役割より優先し、別の人には引き継がない", () => {
  expect(dialogueAudioEnabled("teacher-a", true, {})).toBe(true);
  expect(dialogueAudioEnabled("student-a", false, {})).toBe(false);
  expect(dialogueAudioEnabled(null, false, {})).toBe(false);
  const choices = { "teacher-a": false, "student-a": true, "": true };
  expect(dialogueAudioEnabled("teacher-a", true, choices)).toBe(false);
  expect(dialogueAudioEnabled("teacher-b", true, choices)).toBe(true);
  expect(dialogueAudioEnabled("student-a", false, choices)).toBe(true);
  expect(dialogueAudioEnabled("student-b", false, choices)).toBe(false);
  expect(dialogueAudioEnabled(null, false, choices)).toBe(true);
});

it("役割を読み終えるまではOFF、DBだけを信頼し、アカウントが変われば古い結果は捨てる", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", async () => ({ ok: true }));
  vi.stubGlobal("window", { setTimeout, clearTimeout, addEventListener: () => undefined });
  const current = () => verifiedTeacherId(useAuth.getState());
  db.found.set("teacher-a", async () => ({ data: { is_admin: true } }));
  db.found.set("student", async () => ({ data: { is_admin: false } }));
  await initAuth();
  expect(current()).toBeNull();
  db.listener?.("SIGNED_IN", session("teacher-a"));
  expect(current()).toBeNull();
  await settle();
  expect(current()).toBe("teacher-a");
  db.listener?.("SIGNED_IN", session("student"));
  expect(current()).toBeNull();
  await settle();
  expect(current()).toBeNull(); // user_metadata.is_admin は無視する

  let complete: (x: { data: { is_admin: boolean } }) => void = () => undefined;
  db.found.set(
    "teacher-a",
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  db.listener?.("SIGNED_IN", session("teacher-a"));
  await settle();
  db.listener?.("SIGNED_OUT", null);
  expect(current()).toBeNull();
  complete({ data: { is_admin: true } });
  await settle();
  expect(current()).toBeNull();

  // 古い照会の失敗でも、新しく確認されたアカウントの設定を消さない。
  let fail: (error: Error) => void = () => undefined;
  db.found.set(
    "teacher-a",
    () =>
      new Promise((_, reject) => {
        fail = reject;
      }),
  );
  db.found.set("teacher-b", async () => ({ data: { is_admin: true } }));
  db.listener?.("SIGNED_IN", session("teacher-a"));
  await settle();
  db.listener?.("SIGNED_IN", session("teacher-b"));
  await settle();
  expect(current()).toBe("teacher-b");
  fail(new Error("old lookup"));
  await settle();
  expect(current()).toBe("teacher-b");
});

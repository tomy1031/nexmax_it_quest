import type { BrowserContext } from "@playwright/test";
import type { Session, User } from "@supabase/supabase-js";

export const fixtureAuthPath: string;
export const fixtureUser: User;
export const fixtureToken: string;
export const fixtureSession: Session;
export function fixtureStorageState(
  port: number,
): Awaited<ReturnType<BrowserContext["storageState"]>>;

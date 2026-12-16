import { useAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";

export type ExperienceAccess = "open" | "checking" | "login" | "unavailable" | "unconfigured";

export function decideExperienceAccess({
  configured,
  ready,
  signedIn,
  problem,
}: {
  configured: boolean;
  ready: boolean;
  signedIn: boolean;
  problem: boolean;
}): ExperienceAccess {
  if (!configured) return "unconfigured";
  if (ready && signedIn) return "open";
  if (problem) return "unavailable";
  if (!ready) return "checking";
  return "login";
}

export function useExperienceAccess(): ExperienceAccess {
  const ready = useAuth((s) => s.ready);
  const signedIn = useAuth((s) => Boolean(s.session));
  const problem = useAuth((s) => Boolean(s.problem));
  return decideExperienceAccess({ configured: isSupabaseConfigured, ready, signedIn, problem });
}

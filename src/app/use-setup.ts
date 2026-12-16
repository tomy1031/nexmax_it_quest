import { useExperienceAccess } from "@/lib/experience-access";
import { isSetupComplete, useGame } from "@/lib/store";

export function useSetupComplete(): boolean {
  const profile = useGame((s) => s.profile);
  const access = useExperienceAccess();
  return isSetupComplete(profile, { loginRequired: true, loggedIn: access === "open" });
}

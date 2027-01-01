import { useAuth } from "@/lib/auth";
import { givePass } from "@/lib/offline/pass";
import { prepareOffline } from "@/lib/offline/prepare";

/** 「ネットの 無い 所で 開いて よい 印」を 出す。いま DB で 管理者だと 確かめた 人にだけ。 */
export function grantPass(): void {
  const s = useAuth.getState();
  if (s.isAdmin && !s.offline && s.session) givePass(s.session.user.id);
}

/** オフラインの 準備を 始める（続きから・読み直した あとも 同じ）。 */
export const startPrepare = () => prepareOffline(grantPass);

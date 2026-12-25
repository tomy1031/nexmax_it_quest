import { Erabu } from "@/ui/neon/Erabu";
import { Ichipun } from "@/ui/neon/Ichipun";
import { Point } from "@/ui/neon/Point";
import { Shashin } from "@/ui/neon/Shashin";
import { Tokei, Tomatta } from "@/ui/neon/Tokei";
import { Toosu } from "@/ui/neon/Toosu";
import { Wakeru } from "@/ui/neon/Wakeru";

/** 3D を 見ながら 使う（暗い 幕を 出さない）画面。mode の 「:」の 前（play-store.ts の NEON_LIVE_MODES と 同じ）。 */
const LIVE = ["toosu", "point", "ichipun"];

/** ネオンモールの 仕事の 画面（台本の panel neon。docs/design/29_ネオンモールの仕事.md）。 */
export function NeonPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const [id = "", slot = ""] = mode.split(":");
  const screen = () => {
    switch (id) {
      case "shashin":
        return <Shashin onDone={onDone} />;
      case "wakeru":
        return <Wakeru onDone={onDone} />;
      case "erabu":
        return <Erabu onDone={onDone} />;
      case "toosu":
        return <Toosu slot={slot} onDone={onDone} />;
      case "point":
        return <Point onDone={onDone} />;
      case "tokei":
        return <Tokei onDone={onDone} />;
      case "tomatta":
        return <Tomatta onDone={onDone} />;
      case "ichipun":
        return <Ichipun onDone={onDone} />;
      default:
        return null;
    }
  };
  if (LIVE.includes(id)) return screen();
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-[#3a2a1c]/45 px-3 pt-[var(--hud-bar)] pb-3">
      {screen()}
    </div>
  );
}

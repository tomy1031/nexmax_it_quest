import { createRoot } from "react-dom/client";
import { AdvancedStageCard } from "../../src/app/AdvancedStageCard";
import "../../src/styles/app.css";

const ids = ["lunch-adv", "nomikai-adv", "denwa-adv", "shitsumon-adv", "stage3-adv"] as const;
const params = new URLSearchParams(location.search);
const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <div className="grid max-w-2xl gap-3 p-2">
      {ids.map((id) => (
        <AdvancedStageCard
          key={id}
          id={id}
          unlocked={params.get("locked") !== id}
          cleared={params.get("cleared") === id}
        />
      ))}
    </div>,
  );
}

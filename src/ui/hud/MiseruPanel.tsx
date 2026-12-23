import { Kaiwa } from "@/ui/miseru/Kaiwa";
import { Kurabe } from "@/ui/miseru/Kurabe";
import { TsutaeruAi } from "@/ui/miseru/TsutaeruAi";

/**
 * ページを 見せる（台本の panel "miseru"。docs/design/26_ページを見せる.md）。
 * - tsutaeru: 自分の メモを AI に 渡して ページを 作る（作業の 画面なので 画面 いっぱい）
 * - miseru ／ naosu: 山本社長に 見せながら 聞いて、その場で 直す（3D の スクリーンと 顔を 見ながら）
 * - kurabe: 奥田さんの ページと 見くらべる（3D の かべの 画面を 見ながら）
 */
export function MiseruPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  if (mode === "tsutaeru") return <TsutaeruAi onDone={onDone} />;
  if (mode === "kurabe") return <Kurabe onDone={onDone} />;
  return <Kaiwa mode={mode === "naosu" ? "naosu" : "miseru"} onDone={onDone} />;
}

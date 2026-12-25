import type { ListeningState } from "../src/lib/listening/checks";
import { submitWhole } from "../src/lib/listening/lines";

/** テスト用: 1つの 文だけに 書いて 入れる。 */
export function submitHeard(s: ListeningState, text: string) {
  const r = submitWhole([s], text);
  return { state: r.states[0]!, accepted: r.accepted[0] ?? [] };
}

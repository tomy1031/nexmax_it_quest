import clientsJson from "@content/clients.json";
import type { ClientsFile } from "@/content/schema";

/**
 * お客さまの 会社（仮の 名前。docs/design/19_案件の構成.md §18）。会社の 名前は content/clients.json の name の 1か所に だけ 書く。
 * 台本・画面・NMチャット・サイトの 文は「%client%」と 書き、表示の ときに ここで 置きかえる（t()・fill() も 使う）。
 */
export const CLIENTS = (clientsJson as ClientsFile).clients;
/** 受託 本編の お客さま（今は 1社）。 */
export const CLIENT = CLIENTS[0]!;
export const CLIENT_NAME = CLIENT.name;

/** 文の 中の %client% を 会社の 名前に する。 */
export function withClientText(s: string): string {
  return s.replaceAll("%client%", CLIENT_NAME);
}

/** データの 中の 文を 全部 置きかえる（教材の JSON を 読む ときに 1回）。 */
export function withClient<T>(data: T): T {
  if (typeof data === "string") return withClientText(data) as T;
  if (Array.isArray(data)) return data.map((x) => withClient(x)) as T;
  if (data && typeof data === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) out[k] = withClient(v);
    return out as T;
  }
  return data;
}

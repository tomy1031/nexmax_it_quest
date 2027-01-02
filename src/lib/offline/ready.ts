import { countKept } from "@/lib/offline/prepare";
import { readPass } from "@/lib/offline/pass";
import { openMic } from "@/lib/test-memo/recorder";
import { takePicture } from "@/lib/test-memo/picture";

/** 出発の 前の 確かめ（docs/design/35_オフラインの確認.md §2）。1つずつ 本当に ためす。 */
export interface ReadyItem {
  id: "files" | "fresh" | "pass" | "keep" | "memo" | "mic" | "picture";
  ok: boolean;
}

/** ブラウザが「この サイトの 物は 勝手に 消さない」と 約束して いるか（まだなら 頼む）。 */
export async function askKeep(): Promise<boolean> {
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

async function micOk(): Promise<boolean> {
  try {
    const stream = await openMic();
    stream.getTracks().forEach((x) => x.stop());
    return true;
  } catch {
    return false;
  }
}

export async function checkReady(now: { offline: boolean; debug: boolean }): Promise<ReadyItem[]> {
  const kept = await countKept(!now.offline);
  return [
    { id: "files", ok: kept.all },
    // ネットの 無い 所では、新しい 版が あるかは 分からない
    ...(kept.fresh === null ? [] : [{ id: "fresh" as const, ok: kept.fresh }]),
    { id: "pass", ok: Boolean(readPass()) },
    { id: "keep", ok: await askKeep() },
    { id: "memo", ok: now.debug },
    { id: "mic", ok: await micOk() },
    { id: "picture", ok: (await takePicture()).kind === "full" },
  ];
}

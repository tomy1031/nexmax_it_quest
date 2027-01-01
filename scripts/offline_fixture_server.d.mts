export function startOfflineServer(o: { dir: string; port: number; base: string }): Promise<{
  /** 聞かれた 物の 名前（学生に 何を 読ませたかを 確かめる）。 */
  asked: string[];
  stop: () => Promise<void>;
}>;
